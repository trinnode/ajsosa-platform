import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasAdminWorkspaceAccess, hasPermissionInAnyScope } from "@/server/governance/permissions";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  try {
    if (!(await hasAdminWorkspaceAccess(session.user.id))) {
      return NextResponse.json({ error: "You do not have permission to view the administration overview." }, { status: 403 });
    }

    const keys = ["members.read", "members.manage", "meetings.manage", "meetings.attendance.manage", "finance.read", "finance.manage", "finance.payments.verify", "finance.withdrawals.manage", "finance.withdrawals.approve", "governance.manage", "reports.read", "elections.manage", "announcements.manage"];
    const grants = await Promise.all(keys.map(async key => [key, await hasPermissionInAnyScope(session.user.id, key)] as const));
    const can = Object.fromEntries(grants) as Record<string, boolean>;
    const canSeeMembers = can["members.read"] || can["members.manage"];
    const canSeeAttendance = can["meetings.manage"] || can["meetings.attendance.manage"];
    const canSeeFinance = can["finance.read"] || can["finance.manage"] || can["finance.payments.verify"];
    const canSeeApprovals = can["finance.withdrawals.manage"] || can["finance.withdrawals.approve"] || can["governance.manage"];

    const [members, pendingMembers, attendance, verifiedPayments, pendingPayments, pendingApprovals, recentActivity, positions] = await Promise.all([
      canSeeMembers ? prisma.memberProfile.count() : Promise.resolve(null),
      can["members.manage"] ? prisma.memberProfile.count({ where: { approvedAt: null } }) : Promise.resolve(null),
      canSeeAttendance ? prisma.attendanceRecord.count() : Promise.resolve(null),
      canSeeFinance ? prisma.payment.aggregate({ where: { status: "VERIFIED" }, _sum: { amountMinor: true }, _count: { _all: true } }) : Promise.resolve(null),
      canSeeFinance ? prisma.payment.count({ where: { status: { in: ["UNDER_REVIEW", "PENDING"] } } }) : Promise.resolve(null),
      canSeeApprovals ? prisma.approvalRequest.count({ where: { status: "PENDING" } }) : Promise.resolve(null),
      can["reports.read"] || can["governance.manage"] ? prisma.auditLog.findMany({
        take: 8, orderBy: { createdAt: "desc" },
        include: { actor: { select: { name: true } } },
      }) : Promise.resolve([]),
      prisma.positionAssignment.findMany({
        where: { userId: session.user.id, revokedAt: null, startsAt: { lte: new Date() }, AND: [{ OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }] }], position: { isActive: true } },
        select: { position: { select: { name: true, code: true } }, scopeType: true },
        orderBy: { startsAt: "desc" },
      }),
    ]);

    return NextResponse.json({
      officer: { name: session.user.name, positions: positions.map(item => item.position.name), scopes: [...new Set(positions.map(item => item.scopeType))] },
      permissions: can,
      metrics: {
        registeredMembers: members,
        awaitingReview: pendingMembers,
        attendanceRecords: attendance,
        verifiedPaymentsMinor: verifiedPayments?._sum.amountMinor?.toString() ?? null,
        verifiedPaymentCount: verifiedPayments?._count._all ?? null,
        pendingPayments: pendingPayments,
        pendingApprovals,
      },
      recentActivity: recentActivity.map(event => ({
        id: event.id, action: event.action, entityType: event.entityType,
        actor: event.actor?.name ?? "System", createdAt: event.createdAt,
      })),
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Administration overview could not be loaded." }, { status: 500 });
  }
}
