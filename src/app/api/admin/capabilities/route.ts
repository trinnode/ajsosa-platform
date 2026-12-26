import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasAdminWorkspaceAccess, hasPermission, hasPermissionInAnyScope } from "@/server/governance/permissions";

export const dynamic = "force-dynamic";

const modules = [
  { key: "members", permissions: ["members.read", "members.manage"] },
  { key: "registration", permissions: ["members.manage"] },
  { key: "sets", permissions: ["sets.manage"] },
  { key: "meetings", permissions: ["meetings.manage", "meetings.attendance.manage"] },
  { key: "credentials", permissions: ["credentials.manage"] },
  { key: "finance", permissions: ["finance.read", "finance.manage", "dues.manage", "finance.payments.verify"] },
  { key: "withdrawals", permissions: ["finance.withdrawals.manage", "finance.withdrawals.approve"] },
  { key: "elections", permissions: ["elections.manage"] },
  { key: "announcements", permissions: ["announcements.manage"] },
  { key: "reports", permissions: ["reports.read", "reports.export"] },
  { key: "governance", permissions: ["governance.manage"] },
] as const;

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  const adminAccess = await hasAdminWorkspaceAccess(session.user.id);
  if (!adminAccess) return NextResponse.json({ error: "Administration access is not assigned to this account." }, { status: 403 });

  try {
    const [assignments, capabilities] = await Promise.all([
      prisma.positionAssignment.findMany({
        where: {
          userId: session.user.id, revokedAt: null, startsAt: { lte: new Date() },
          AND: [{ OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }] }],
          position: { isActive: true },
        },
        select: { position: { select: { name: true, code: true } }, scopeType: true, scopeId: true },
        orderBy: { startsAt: "desc" },
      }),
      Promise.all(modules.map(async module => {
        const checks = await Promise.all(module.permissions.map(permission => {
          if (module.key === "announcements") return hasPermissionInAnyScope(session.user.id, permission);
          return hasPermission({ userId: session.user.id, permission, scopeType: "ASSOCIATION" });
        }));
        const allowed = module.key === "reports" ? checks.every(Boolean) : checks.some(Boolean);
        return [module.key, allowed] as const;
      })),
    ]);

    const permissions = Object.fromEntries(capabilities);
    const granularPermissions = [...new Set(modules.flatMap(module => module.permissions))];
    const permissionChecks = await Promise.all(granularPermissions.map(async key => [
      key,
      key === "announcements.manage"
        ? await hasPermissionInAnyScope(session.user.id, key)
        : await hasPermission({ userId: session.user.id, permission: key, scopeType: "ASSOCIATION" }),
    ] as const));
    return NextResponse.json({
      user: { name: session.user.name, email: session.user.email },
      positions: assignments.map(item => ({
        name: item.position.name, code: item.position.code,
        scope: item.scopeType === "SET" ? "Graduating set" : "Association",
      })),
      modules: permissions,
      permissions: Object.fromEntries(permissionChecks),
      canManageAnnouncements: permissions.announcements,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Administration permissions could not be loaded." }, { status: 500 });
  }
}
