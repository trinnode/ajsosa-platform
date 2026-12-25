import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/server/governance/permissions";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  try {
    await requirePermission({ userId: session.user.id, permission: "admin.access" });
    const [members, pendingMembers, attendance, verifiedPayments, pendingPayments, pendingApprovals, recentActivity] = await Promise.all([
      prisma.memberProfile.count(),
      prisma.memberProfile.count({ where: { approvedAt: null } }),
      prisma.attendanceRecord.count(),
      prisma.payment.findMany({ where: { status: "VERIFIED" }, select: { amountMinor: true } }),
      prisma.payment.count({ where: { status: { in: ["UNDER_REVIEW","PENDING"] } } }),
      prisma.approvalRequest.count({ where: { status: "PENDING" } }),
      prisma.auditLog.findMany({
        take: 6,
        orderBy: { createdAt: "desc" },
        include: { actor: { select: { name: true } } },
      }),
    ]);
    const verifiedTotal = verifiedPayments.reduce((sum, payment) => sum + payment.amountMinor, 0n);
    return NextResponse.json({
      metrics: {
        registeredMembers: members,
        awaitingReview: pendingMembers,
        attendanceRecords: attendance,
        verifiedPaymentsMinor: verifiedTotal.toString(),
        pendingApprovals: pendingPayments + pendingApprovals,
      },
      recentActivity: recentActivity.map((event) => ({
        id: event.id,
        action: event.action,
        entityType: event.entityType,
        actor: event.actor?.name ?? "System",
        createdAt: event.createdAt,
      })),
    });
  } catch (error) {
    if (error instanceof Error && error.message === "FORBIDDEN") {
      return NextResponse.json({ error: "You do not have permission to view the administration overview." }, { status: 403 });
    }
    return NextResponse.json({ error: "Administration overview could not be loaded." }, { status: 500 });
  }
}
