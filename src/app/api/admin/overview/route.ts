import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  try {
    const now = new Date();
    const assignments = await prisma.positionAssignment.findMany({
      where: {
        userId: session.user.id, revokedAt: null, startsAt: { lte: now },
        AND: [{ OR: [{ endsAt: null }, { endsAt: { gt: now } }] }],
        position: { isActive: true },
      },
      include: { position: { select: { name: true, code: true, permissions: { select: { permission: { select: { key: true } } } } } } },
    });
    const roles = assignments.map(item => ({
      name: item.position.name,
      code: item.position.code,
      scopeType: item.scopeType,
      scopeId: item.scopeId,
      permissions: item.position.permissions.map(row => row.permission.key),
    }));
    const associationPermissions = new Set(roles.filter(role => role.scopeType === "ASSOCIATION" && !role.scopeId).flatMap(role => role.permissions));
    const scopedPermissionSetIds = (key: string) => [...new Set(roles.filter(role => role.scopeType === "SET" && role.scopeId && role.permissions.includes(key)).map(role => role.scopeId as string))];
    const isAdmin = associationPermissions.has("admin.access");
    const hasAssociation = (key: string) => isAdmin || associationPermissions.has(key);
    const canMembers = hasAssociation("reports.read") || hasAssociation("members.read") || scopedPermissionSetIds("members.read").length > 0 || scopedPermissionSetIds("members.manage").length > 0;
    const canFinance = hasAssociation("reports.read") || hasAssociation("reports.export") || hasAssociation("finance.read") || hasAssociation("finance.manage") || hasAssociation("dues.manage") || hasAssociation("finance.payments.verify") || scopedPermissionSetIds("finance.read").length > 0 || scopedPermissionSetIds("finance.manage").length > 0 || scopedPermissionSetIds("dues.manage").length > 0 || scopedPermissionSetIds("finance.payments.verify").length > 0;
    const canMeetings = hasAssociation("meetings.manage") || hasAssociation("meetings.attendance.manage") || scopedPermissionSetIds("meetings.manage").length > 0 || scopedPermissionSetIds("meetings.attendance.manage").length > 0;
    const canAnnouncements = hasAssociation("announcements.manage") || scopedPermissionSetIds("announcements.manage").length > 0;
    const canWithdrawals = hasAssociation("finance.withdrawals.manage") || hasAssociation("finance.withdrawals.approve");
    const canReports = hasAssociation("reports.read") || hasAssociation("reports.export");
    if (!roles.length || (!isAdmin && !canMembers && !canFinance && !canMeetings && !canAnnouncements && !canWithdrawals && !canReports && !hasAssociation("governance.manage"))) {
      return NextResponse.json({ error: "No active officer permissions are assigned to this account." }, { status: 403 });
    }

    const memberSetIds = [...new Set([...scopedPermissionSetIds("members.read"), ...scopedPermissionSetIds("members.manage")])];
    const financeSetIds = [...new Set([...scopedPermissionSetIds("finance.read"), ...scopedPermissionSetIds("finance.manage"), ...scopedPermissionSetIds("dues.manage"), ...scopedPermissionSetIds("finance.payments.verify")])];
    const meetingSetIds = [...new Set([...scopedPermissionSetIds("meetings.manage"), ...scopedPermissionSetIds("meetings.attendance.manage")])];
    const memberWhere = isAdmin || hasAssociation("reports.read") || hasAssociation("reports.export") || hasAssociation("members.read") || hasAssociation("members.manage")
      ? {}
      : memberSetIds.length ? { graduatingSetId: { in: memberSetIds } } : { id: "__no_access__" };
    const paymentWhere = isAdmin || hasAssociation("reports.read") || hasAssociation("reports.export") || hasAssociation("finance.read") || hasAssociation("finance.manage") || hasAssociation("dues.manage") || hasAssociation("finance.payments.verify")
      ? {}
      : financeSetIds.length ? { member: { graduatingSetId: { in: financeSetIds } } } : { id: "__no_access__" };
    const meetingWhere = isAdmin || hasAssociation("meetings.manage") || hasAssociation("meetings.attendance.manage") || canReports
      ? {}
      : meetingSetIds.length ? { meeting: { graduatingSetId: { in: meetingSetIds } } } : { id: "__no_access__" };
    const upcomingMeetingWhere = isAdmin || hasAssociation("reports.read") || hasAssociation("reports.export") || hasAssociation("meetings.manage") || hasAssociation("meetings.attendance.manage")
      ? { startsAt: { gte: now }, status: { not: "CANCELLED" as const } }
      : meetingSetIds.length ? { startsAt: { gte: now }, status: { not: "CANCELLED" as const }, graduatingSetId: { in: meetingSetIds } } : { id: "__no_access__" };

    const [
      registeredMembers, activeMembers, awaitingReview, attendanceRecords,
      verifiedPayments, pendingPayments, pendingApprovals, recentActivity,
      upcomingMeetings, recentMeetings,
    ] = await Promise.all([
      canMembers ? prisma.memberProfile.count({ where: memberWhere }) : Promise.resolve(0),
      canMembers ? prisma.memberProfile.count({ where: { ...memberWhere, status: "ACTIVE" } }) : Promise.resolve(0),
      canMembers ? prisma.memberProfile.count({ where: { ...memberWhere, status: "PENDING" } }) : Promise.resolve(0),
      canMeetings || canReports ? prisma.attendanceRecord.count({ where: { ...meetingWhere, status: { in: ["PRESENT", "LATE"] } } }) : Promise.resolve(0),
      canFinance ? prisma.payment.aggregate({ where: { ...paymentWhere, status: "VERIFIED" }, _sum: { amountMinor: true }, _count: { _all: true } }) : Promise.resolve({ _sum: { amountMinor: null }, _count: { _all: 0 } }),
      canFinance ? prisma.payment.count({ where: { ...paymentWhere, status: { in: ["UNDER_REVIEW", "PENDING"] } } }) : Promise.resolve(0),
      isAdmin || hasAssociation("approvals.read") ? prisma.approvalRequest.count({ where: { status: "PENDING" } }) : canWithdrawals ? prisma.approvalRequest.count({ where: { status: "PENDING", actionKey: "WITHDRAWAL" } }) : Promise.resolve(0),
      isAdmin || canReports ? prisma.auditLog.findMany({ take: 8, orderBy: { createdAt: "desc" }, include: { actor: { select: { name: true } } } }) : Promise.resolve([]),
      canMeetings ? prisma.meeting.findMany({ where: upcomingMeetingWhere, orderBy: { startsAt: "asc" }, take: 5, include: { _count: { select: { attendance: true } }, graduatingSet: { select: { graduationYear: true } } } }) : Promise.resolve([]),
      canMeetings ? prisma.meeting.findMany({ where: { ...((isAdmin || hasAssociation("reports.read") || hasAssociation("reports.export") || hasAssociation("meetings.manage") || hasAssociation("meetings.attendance.manage")) ? {} : meetingSetIds.length ? { graduatingSetId: { in: meetingSetIds } } : { id: "__no_access__" }), startsAt: { lte: now } }, orderBy: { startsAt: "desc" }, take: 5, include: { _count: { select: { attendance: true } }, graduatingSet: { select: { graduationYear: true } } } }) : Promise.resolve([]),
    ]);

    const verifiedPaymentsMinor = (verifiedPayments._sum.amountMinor ?? 0n).toString();
    const rolesUnique = [...new Map(roles.map(role => [role.code + ":" + role.scopeType + ":" + role.scopeId, role])).values()];
    return NextResponse.json({
      roles: rolesUnique,
      permissions: {
        admin: isAdmin,
        members: canMembers,
        manageMembers: hasAssociation("members.manage"),
        finance: canFinance,
        manageFinance: hasAssociation("finance.manage") || hasAssociation("dues.manage") || hasAssociation("finance.payments.verify"),
        meetings: canMeetings,
        manageMeetings: hasAssociation("meetings.manage"),
        announcements: canAnnouncements,
        withdrawals: canWithdrawals,
        reports: canReports,
        governance: hasAssociation("governance.manage"),
      },
      metrics: {
        registeredMembers,
        activeMembers,
        awaitingReview,
        attendanceRecords,
        verifiedPaymentsMinor,
        verifiedPaymentCount: verifiedPayments._count._all,
        pendingPayments,
        pendingApprovals,
        upcomingMeetings: upcomingMeetings.length,
      },
      upcomingMeetings: upcomingMeetings.map(meeting => ({
        id: meeting.id, title: meeting.title, startsAt: meeting.startsAt,
        scope: meeting.scope, graduationYear: meeting.graduatingSet?.graduationYear ?? null,
        attendance: meeting._count.attendance,
      })),
      recentMeetings: recentMeetings.map(meeting => ({
        id: meeting.id, title: meeting.title, startsAt: meeting.startsAt,
        scope: meeting.scope, graduationYear: meeting.graduatingSet?.graduationYear ?? null,
        attendance: meeting._count.attendance,
      })),
      recentActivity: recentActivity.map(event => ({
        id: event.id, action: event.action, entityType: event.entityType,
        actor: event.actor?.name ?? "System", createdAt: event.createdAt,
      })),
    });
  } catch {
    return NextResponse.json({ error: "Officer dashboard could not be loaded." }, { status: 500 });
  }
}
