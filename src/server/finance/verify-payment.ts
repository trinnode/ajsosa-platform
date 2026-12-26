import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createNotifications } from "@/server/notifications/create";

export async function verifyManualPayment(paymentId: string, verifierUserId: string) {
  return prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({
      where: { id: paymentId },
      include: { allocations: true, bankTransferDestination: true, member: { select: { userId: true } } },
    });
    if (!payment) throw new Error("PAYMENT_NOT_FOUND");
    if (payment.status !== "UNDER_REVIEW") throw new Error("PAYMENT_NOT_AWAITING_REVIEW");
    if (payment.method !== "BANK_TRANSFER" || !payment.receiptObjectKey) {
      throw new Error("MANUAL_RECEIPT_REQUIRED");
    }

    if (!payment.bankTransferDestination) throw new Error("BANK_DESTINATION_NOT_FOUND");

    const allocated = payment.allocations.reduce((sum,row)=>sum+row.amountMinor,0n);
    if (allocated !== payment.amountMinor) throw new Error("PAYMENT_ALLOCATION_MISMATCH");

    const existingTransaction = await tx.financialTransaction.findFirst({
      where: { sourceType: "PAYMENT", sourceId: payment.id },
      select: { id: true },
    });
    if (existingTransaction) throw new Error("PAYMENT_ALREADY_POSTED");

    const bankCode = "BANK_TRANSFER_" + payment.bankTransferDestination.id.replace(/[^a-zA-Z0-9]/g, "").slice(-12).toUpperCase();
    const bankAccount = await tx.ledgerAccount.upsert({
      where: { code: bankCode },
      update: {},
      create: {
        code: bankCode,
        name: payment.bankTransferDestination.bankName + " · " + payment.bankTransferDestination.accountName,
        accountType: "ASSET",
        currency: payment.currency,
      },
    });

    const incomeCode = payment.category === "REGISTRATION"
      ? "MEMBERSHIP_FEES"
      : payment.category === "ANNUAL_DUES" || payment.category === "MONTHLY_DUES"
        ? "ASSOCIATION_DUES"
        : "ASSOCIATION_CONTRIBUTIONS";

    const incomeAccount = await tx.ledgerAccount.upsert({
      where: { code: incomeCode },
      update: {},
      create: {
        code: incomeCode,
        name: incomeCode === "MEMBERSHIP_FEES" ? "Membership Fees" : incomeCode === "ASSOCIATION_DUES" ? "Association Dues" : "Association Contributions",
        accountType: "INCOME",
        currency: payment.currency,
      },
    });

    const financialTransaction = await tx.financialTransaction.create({
      data: {
        reference: "AJSOSA-FIN-" + randomUUID().replaceAll("-","").slice(0,16).toUpperCase(),
        description: "Verified member payment: " + payment.category,
        sourceType: "PAYMENT",
        sourceId: payment.id,
        currency: payment.currency,
        createdById: verifierUserId,
        entries: {
          create: [
            { accountId: bankAccount.id, direction: "DEBIT", amountMinor: payment.amountMinor, currency: payment.currency, memo: "Funds received into " + payment.bankTransferDestination.bankName },
            { accountId: incomeAccount.id, direction: "CREDIT", amountMinor: payment.amountMinor, currency: payment.currency, memo: payment.category },
          ],
        },
      },
      select: { id: true, reference: true },
    });

    const updatedPayment = await tx.payment.updateMany({
      where: { id: payment.id, status: "UNDER_REVIEW" },
      data: { status: "VERIFIED", verifiedAt: new Date(), verifiedById: verifierUserId },
    });
    if (updatedPayment.count !== 1) throw new Error("PAYMENT_STATE_CHANGED");

    await tx.auditLog.create({
      data: {
        actorId: verifierUserId,
        action: "MANUAL_PAYMENT_VERIFIED_AND_POSTED",
        entityType: "Payment",
        entityId: payment.id,
        metadata: { financialTransactionId: financialTransaction.id, reference: financialTransaction.reference },
      },
    });
    await createNotifications(tx, [payment.member.userId], {
      type: "PAYMENT",
      title: "Your payment has been verified",
      body: "Your " + payment.category.toLowerCase().replaceAll("_", " ") + " payment has been verified and posted to the association ledger.",
      href: "/portal",
      dedupeKey: "payment-verified:" + payment.id,
    });

    return financialTransaction;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
