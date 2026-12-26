import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasAdminWorkspaceAccess, hasPermission } from "@/server/governance/permissions";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  try {
    if (!(await hasAdminWorkspaceAccess(session.user.id))) {
      return NextResponse.json({ error: "You do not have permission to view the administration overview." }, { status: 403 });
    }

    const now = new Date();
    const assignments = await prisma.positionAssignment.findMany({
      where: {
        userId: session.user.id, revokedAt: null, startsAt: { lte: now },
        AND: [{ OR: [{ endsAt: null }, { endsAt: { gt: now } }] }],
        position: { isActive: true },
      },
      select: {
        scopeType: true, scopeId: true,
        position: { select: { name: true, code: true, permissions: { select: { permission: { select: { key: true } } } } } },
      },
    });
    const assignedKeys = new Set(assignments.flatMap(item => item.position.permissions.map(entry => entry.permission.key)));
    const setIdsFor = (key: string) => [...new Set(assignments.filter(item => item.scopeType === "SET" && item.scopeId && item.position.permissions.some(entry => entry.permission.key === key)).map(item => item.scopeId!))];
    const association = async (key: string) => hasPermission({ userId: session.user.id, permission: key, scopeType: "ASSOCIATION" });
    const associationChecks = await Promise.all([...assignedKeys].map(async key => [key, await association(key)] as const));
    const associationKeys = new Set(associationChecks.filter(([, allowed]) => allowed).map(([key]) => key));
    const can = (key: string) => associationKeys.has(key) || setIdsFor(key).length > 0;
    const memberScope = associationKeys.has("members.read") || associationKeys.has("members.manage") ? null : setIdsFor("members.read").length ? setIdsFor("members.read") : setIdsFor("members.manage");
    const attendanceScope = associationKeys.has("meetings.manage") || associationKeys.has("meetings.attendance.manage") ? null : setIdsFor("meetings.manage").length ? setIdsFor("meetings.manage") : setIdsFor("meetings.attendance.manage");
    const financeScope = associationKeys.has("finance.read") || associationKeys.has("finance.manage") || associationKeys.has("finance.payments.verify") ? null : setIdsFor("finance.read").length ? setIdsFor("finance.read") : setIdsFor("finance.manage").length ? setIdsFor("finance.manage") : setIdsFor("finance.payments.verify");
    const canSeeMembers = can("members.read") || can("members.manage");
    const canSeeAttendance = can("meetings.manage") || can("meetings.attendance.manage");
    const canSeeFinance = can("finance.read") || can("finance.manage") || can("finance.payments.verify");
    const canSeeApprovals = associationKeys.has("finance.withdrawals.manage") || associationKeys.has("finance.withdrawals.approve") || associationKeys.has("governance.manage");
    const [members, pendingMembers, attendance, verifiedPayments, pendingPayments, pendingApprovals, recentActivity] = await Promise.all([
      canSeeMembers ? prisma.memberProfile.count({ where: memberScope ? { graduatingSetId: { in: memberScope } } : {} }) : Promise.resolve(null),
      associationKeys.has("members.manage") ? prisma.memberProfile.count({ where: { approvedAt: null } }) : setIdsFor("members.manage").length ? prisma.memberProfile.count({ where: { approvedAt: null, graduatingSetId: { in: setIdsFor("members.manage") } } }) : Promise.resolve(null),
      canSeeAttendance ? prisma.attendanceRecord.count({ where: attendanceScope ? { meeting: { graduatingSetId: { in: attendanceScope } } } : {} }) : Promise.resolve(null),
      canSeeFinance ? prisma.payment.aggregate({ where: { status: "VERIFIED", ...(financeScope ? { member: { graduatingSetId: { in: financeScope } } } : {}) }, _sum: { amountMinor: true }, _count: { _all: true } }) : Promise.resolve(null),
      canSeeFinance ? prisma.payment.count({ where: { status: { in: ["UNDER_REVIEW", "PENDING"] }, ...(financeScope ? { member: { graduatingSetId: { in: financeScope } } } : {}) } }) : Promise.resolve(null),
      canSeeApprovals ? prisma.approvalRequest.count({ where: { status: "PENDING" } }) : Promise.resolve(null),
      associationKeys.has("reports.read") || associationKeys.has("governance.manage") ? prisma.auditLog.findMany({ take: 8, orderBy: { createdAt: "desc" }, include: { actor: { select: { name: true } } } }) : Promise.resolve([]),
    ]);

    return NextResponse.json({
      officer: { name: session.user.name, positions: assignments.map(item => item.position.name), scopes: [...new Set(assignments.map(item => item.scopeType))] },
      permissions: Object.fromEntries([...assignedKeys].map(key => [key, can(key)])),
      metrics: {
        registeredMembers: members,
        awaitingReview: pendingMembers,
        attendanceRecords: attendance,
        verifiedPaymentsMinor: verifiedPayments?._sum.amountMinor?.toString() ?? null,
        verifiedPaymentCount: verifiedPayments?._count._all ?? null,
        pendingPayments,
        pendingApprovals,
      },
      recentActivity: recentActivity.map(event => ({ id: event.id, action: event.action, entityType: event.entityType, actor: event.actor?.name ?? "System", createdAt: event.createdAt })),
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Administration overview could not be loaded." }, { status: 500 });
  }
}
