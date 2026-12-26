import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/redis";
import { prisma } from "@/lib/prisma";
import { inspectPrivateObject, scanPrivateObject, quarantinePrivateObject, promotePrivateObject } from "@/lib/storage";

const schema = z.object({
  obligationId: z.string().min(1),
  destinationId: z.string().min(1),
  amountMinor: z.number().int().positive().max(1_000_000_000_000),
  receiptObjectKey: z.string().min(1).max(500),
});

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  try {
    const allowed = await enforceRateLimit({ key: "payment:manual:" + session.user.id, limit: 8, windowSeconds: 3600 });
    if (!allowed) return NextResponse.json({ error: "You have submitted several receipts recently. Try again later." }, { status: 429 });
  } catch {
    return NextResponse.json({ error: "Payment protection is temporarily unavailable." }, { status: 503 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the payment amount and receipt details." }, { status: 400 });

  const member = await prisma.memberProfile.findUnique({
    where: { userId: session.user.id },
    select: { id: true, status: true },
  });
  if (!member) return NextResponse.json({ error: "Complete your membership application first." }, { status: 404 });
  if (member.status !== "ACTIVE") return NextResponse.json({ error: "An approved active membership is required to submit a payment." }, { status: 403 });

  const expectedPrefix = `staging/receipts/${member.id}/`;
  if (!parsed.data.receiptObjectKey.startsWith(expectedPrefix)) {
    return NextResponse.json({ error: "The receipt does not belong to this member account." }, { status: 403 });
  }

  let approvedReceiptObjectKey: string;
  try {
    const object = await inspectPrivateObject(parsed.data.receiptObjectKey);
    if (!["image/jpeg","image/png","application/pdf"].includes(object.contentType || "") || object.contentLength > 5 * 1024 * 1024 || object.contentLength === 0 || !object.signatureValid) {
      const quarantineKey = await quarantinePrivateObject(parsed.data.receiptObjectKey, member.id).catch(() => null);
      await prisma.auditLog.create({ data: {
        actorId: session.user.id, action: "PAYMENT_RECEIPT_QUARANTINED", entityType: "PaymentReceipt", entityId: parsed.data.receiptObjectKey,
        metadata: { memberId: member.id, reason: "signature_or_metadata_mismatch", quarantineKey },
      } });
      return NextResponse.json({ error: "The uploaded receipt is invalid or exceeds the permitted size. The file has been quarantined." }, { status: 400 });
    }
    const scan = await scanPrivateObject(parsed.data.receiptObjectKey);
    if (scan === "INFECTED") {
      const quarantineKey = await quarantinePrivateObject(parsed.data.receiptObjectKey, member.id);
      await prisma.auditLog.create({ data: {
        actorId: session.user.id, action: "PAYMENT_RECEIPT_QUARANTINED", entityType: "PaymentReceipt", entityId: parsed.data.receiptObjectKey,
        metadata: { memberId: member.id, reason: "clamav_detected", quarantineKey },
      } });
      return NextResponse.json({ error: "The receipt was detected as malicious and moved to private quarantine." }, { status: 422 });
    }
    approvedReceiptObjectKey = await promotePrivateObject(parsed.data.receiptObjectKey, member.id);
  } catch (error) {
    if (error instanceof Error && ["MALWARE_SCANNER_UNAVAILABLE", "MALWARE_SCANNER_TIMEOUT", "MALWARE_SCANNER_ERROR"].includes(error.message)) {
      return NextResponse.json({ error: "Malware scanning is unavailable. Receipts cannot be submitted until the scanner is healthy." }, { status: 503 });
    }
    if (error instanceof Error && error.message === "INVALID_MEDIA_OWNER") return NextResponse.json({ error: "The receipt does not belong to this member account." }, { status: 403 });
    return NextResponse.json({ error: "The uploaded receipt could not be verified." }, { status: 400 });
  }

  try {
    const payment = await prisma.$transaction(async (tx) => {
      const activeMember = await tx.memberProfile.findUnique({ where: { id: member.id }, select: { status: true } });
      if (!activeMember || activeMember.status !== "ACTIVE") throw new Error("MEMBER_INACTIVE");
      const destination = await tx.bankTransferDestination.findFirst({where:{id:parsed.data.destinationId,isActive:true}});
      if (!destination) throw new Error("BANK_DESTINATION_NOT_FOUND");
      const existingReceipt = await tx.payment.findFirst({ where: { receiptObjectKey: approvedReceiptObjectKey }, select: { id: true } });
      if (existingReceipt) throw new Error("RECEIPT_ALREADY_SUBMITTED");
      const obligation = await tx.duesObligation.findFirst({
        where: { id: parsed.data.obligationId, memberId: member.id },
        include: {
          allocations: {
            where: { payment: { status: { notIn: ["REJECTED","FAILED","REFUNDED"] } } },
            select: { amountMinor: true },
          },
        },
      });
      if (!obligation) throw new Error("OBLIGATION_NOT_FOUND");
      if (destination.currency !== obligation.currency) throw new Error("BANK_DESTINATION_CURRENCY_MISMATCH");
      const allocated = obligation.allocations.reduce((sum,row)=>sum+row.amountMinor,0n);
      const outstanding = obligation.amountMinor-allocated;
      const amount = BigInt(parsed.data.amountMinor);
      if (amount > outstanding) throw new Error("AMOUNT_EXCEEDS_OUTSTANDING");
      if (amount <= 0n) throw new Error("NO_OUTSTANDING_BALANCE");

      const created = await tx.payment.create({
        data: {
          memberId: member.id,
          amountMinor: amount,
          currency: obligation.currency,
          category: obligation.category,
          status: "UNDER_REVIEW",
          method: "BANK_TRANSFER",
          provider: "MANUAL_BANK_TRANSFER",
          receiptObjectKey: approvedReceiptObjectKey,
          bankTransferDestinationId: destination.id,
          allocations: {
            create: { obligationId: obligation.id, amountMinor: amount },
          },
        },
        select: { id: true, amountMinor: true, currency: true, category: true, status: true, submittedAt: true },
      });
      await tx.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "MANUAL_PAYMENT_SUBMITTED",
          entityType: "Payment",
          entityId: created.id,
          metadata: { category: created.category, amountMinor: created.amountMinor.toString() },
        },
      });
      return created;
    });

    return NextResponse.json({
      success: true,
      payment: { ...payment, amountMinor: payment.amountMinor.toString() },
      message: "Your transfer receipt has been submitted for association verification.",
    }, { status: 201 });
  } catch (error) {
    const code = error instanceof Error ? error.message : "PAYMENT_SUBMISSION_FAILED";\n    if (error && typeof error === "object" && "code" in error && error.code === "P2034") return NextResponse.json({ error: "Another payment submission changed the outstanding balance. Refresh and try again." }, { status: 409 });
    if (code === "MEMBER_INACTIVE") return NextResponse.json({ error: "An active membership is required to submit a payment." }, { status: 403 });
    if (code === "BANK_DESTINATION_NOT_FOUND") return NextResponse.json({ error: "The selected association bank destination is unavailable." }, { status: 400 });
    if (code === "BANK_DESTINATION_CURRENCY_MISMATCH") return NextResponse.json({ error: "The selected bank destination cannot receive this payment currency." }, { status: 400 });
    if (code === "RECEIPT_ALREADY_SUBMITTED") return NextResponse.json({ error: "This receipt has already been submitted for review." }, { status: 409 });
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return NextResponse.json({ error: "This receipt has already been submitted for review." }, { status: 409 });
    if (code === "OBLIGATION_NOT_FOUND") return NextResponse.json({ error: "The selected payment obligation was not found." }, { status: 404 });
    if (code === "AMOUNT_EXCEEDS_OUTSTANDING") return NextResponse.json({ error: "The amount is greater than the outstanding balance." }, { status: 409 });
    if (code === "NO_OUTSTANDING_BALANCE") return NextResponse.json({ error: "This obligation has no outstanding balance." }, { status: 409 });
    return NextResponse.json({ error: "The receipt could not be submitted. Check your storage configuration and try again." }, { status: 503 });
  }
}
