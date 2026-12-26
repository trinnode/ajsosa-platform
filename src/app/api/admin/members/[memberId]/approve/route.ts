import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/server/governance/permissions";
import { createNotifications } from "@/server/notifications/create";

const schema = z.object({ note: z.string().trim().max(500).optional() });

export async function POST(request: Request, context: { params: Promise<{ memberId: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Invalid approval note." }, { status: 400 });

  try {
    await requirePermission({ userId: session.user.id, permission: "members.manage" });
    const { memberId } = await context.params;
    const member = await prisma.$transaction(async (tx) => {
      const current = await tx.memberProfile.findUnique({ where: { id: memberId }, include: { user: { select: { emailVerified: true } } } });
      if (!current) throw new Error("MEMBER_NOT_FOUND");
      if (current.approvedAt) throw new Error("ALREADY_APPROVED");
      if (current.status !== "PENDING") throw new Error("APPLICATION_NOT_PENDING");
      if (!current.user.emailVerified) throw new Error("EMAIL_NOT_VERIFIED");
      const approval = await tx.memberProfile.updateMany({
        where: { id: memberId, approvedAt: null, status: "PENDING" },
        data: { approvedAt: new Date() },
      });
      if (approval.count !== 1) throw new Error("ALREADY_APPROVED");
      const updated = await tx.memberProfile.findUniqueOrThrow({
        where: { id: memberId },
        select: { id: true, approvedAt: true, status: true },
      });
      await tx.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "MEMBERSHIP_APPLICATION_APPROVED",
          entityType: "MemberProfile",
          entityId: memberId,
          metadata: { note: parsed.data.note ?? null },
        },
      });
      await createNotifications(tx, [current.userId], {
        type: "MEMBERSHIP",
        title: "Your membership application has been approved",
        body: "Your application has been approved. Complete any outstanding registration payment to activate your membership.",
        href: "/portal",
        dedupeKey: "membership-approval:" + memberId,
      });
      return updated;
    });
    return NextResponse.json({ success: true, member });
  } catch (error) {
    const code = error instanceof Error ? error.message : "APPROVAL_FAILED";
    if (code === "FORBIDDEN") return NextResponse.json({ error: "You do not have permission to approve members." }, { status: 403 });
    if (code === "MEMBER_NOT_FOUND") return NextResponse.json({ error: "Member application not found." }, { status: 404 });
    if (code === "ALREADY_APPROVED") return NextResponse.json({ error: "This application has already been approved." }, { status: 409 });
    if (code === "APPLICATION_NOT_PENDING") return NextResponse.json({ error: "Only pending membership applications can be approved." }, { status: 409 });
    if (code === "EMAIL_NOT_VERIFIED") return NextResponse.json({ error: "The applicant must verify their email address before approval." }, { status: 409 });
    return NextResponse.json({ error: "Membership approval failed." }, { status: 500 });
  }
}
