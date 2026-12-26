import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const now = new Date();
  const assignments = await prisma.positionAssignment.findMany({
    where: {
      userId: session.user.id,
      revokedAt: null,
      startsAt: { lte: now },
      AND: [{ OR: [{ endsAt: null }, { endsAt: { gt: now } }] }],
      position: { isActive: true },
    },
    include: { position: { select: { code: true, name: true, permissions: { select: { permission: { select: { key: true } } } } } } },
    orderBy: { startsAt: "desc" },
  });
  const active = assignments.map((assignment) => ({
    position: assignment.position.name,
    code: assignment.position.code,
    scopeType: assignment.scopeType,
    scopeId: assignment.scopeId,
    permissions: assignment.position.permissions.map((row) => row.permission.key),
  }));
  const associationPermissions = new Set(active.filter((item) => item.scopeType === "ASSOCIATION" && !item.scopeId).flatMap((item) => item.permissions));
  const scopedPermissions = active.filter((item) => item.scopeType === "SET" && item.scopeId);
  const has = (key: string) => associationPermissions.has("admin.access") || associationPermissions.has(key);
  const hasAnyScope = (key: string) => associationPermissions.has("admin.access") || active.some(item => item.permissions.includes(key));
  const canManageGeneralAnnouncements = associationPermissions.has("announcements.manage") || associationPermissions.has("admin.access");
  const allowed = {
    overview: active.length > 0,
    members: has("members.read") || has("members.manage"),
    membersManage: has("members.manage"),
    registration: has("members.manage"),
    sets: has("sets.manage"),
    meetings: has("meetings.manage"),
    events: has("meetings.manage") || scopedPermissions.some((item) => item.permissions.includes("meetings.manage")),
    credentials: has("credentials.manage"),
    finance: has("finance.read") || has("finance.manage") || has("dues.manage") || has("finance.payments.verify"),
    financeRead: has("finance.read") || has("finance.manage") || has("finance.payments.verify"),
    financeDestinationsRead: has("finance.read") || has("finance.manage"),
    financeManage: has("finance.manage"),
    duesManage: has("dues.manage"),
    duesManageGeneral: has("dues.manage"),
    financeVerifyPayments: has("finance.payments.verify"),
    withdrawals: has("finance.withdrawals.manage") || has("finance.withdrawals.approve"),
    elections: has("elections.manage"),
    announcements: associationPermissions.has("announcements.manage") || associationPermissions.has("admin.access") || scopedPermissions.some((item) => item.permissions.includes("announcements.manage")),
    reports: associationPermissions.has("admin.access") || associationPermissions.has("reports.read") || associationPermissions.has("reports.export"),
    reportsExport: associationPermissions.has("admin.access") || associationPermissions.has("reports.export"),
    governance: associationPermissions.has("admin.access") || associationPermissions.has("governance.manage"),
  };
  if (!Object.values(allowed).some(Boolean)) return NextResponse.json({ error: "No active officer permissions are assigned to this account." }, { status: 403 });
  return NextResponse.json({
    user: { name: session.user.name, email: session.user.email },
    roles: active,
    allowed,
    announcementAccess: {
      canManageGeneral: canManageGeneralAnnouncements,
      setIds: scopedPermissions.filter((item) => item.permissions.includes("announcements.manage")).map((item) => item.scopeId),
    },
  });
}
