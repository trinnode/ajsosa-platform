import { prisma } from "@/lib/prisma";

export async function hasPermission(input: {
  userId: string;
  permission: string;
  scopeType?: string;
  scopeId?: string | null;
}): Promise<boolean> {
  const now = new Date();
  const scopeType = input.scopeType ?? "ASSOCIATION";
  const assignments = await prisma.positionAssignment.findMany({
    where: {
      userId: input.userId,
      revokedAt: null,
      startsAt: { lte: now },
      AND: [{ OR: [{ endsAt: null }, { endsAt: { gt: now } }] }],
      OR: [
        { scopeType: "ASSOCIATION", scopeId: null },
        { scopeType, scopeId: input.scopeId ?? null },
      ],
      position: {
        isActive: true,
        permissions: { some: { permission: { key: input.permission } } },
      },
    },
    select: { id: true },
    take: 1,
  });
  return assignments.length > 0;
}

export async function requirePermission(input: {
  userId: string;
  permission: string;
  scopeType?: string;
  scopeId?: string | null;
}) {
  if (!(await hasPermission(input))) {
    throw new Error("FORBIDDEN");
  }
}

const ADMIN_WORKSPACE_PERMISSIONS = [
  "members.read", "members.manage", "sets.manage", "meetings.manage",
  "meetings.attendance.manage", "credentials.manage", "finance.read",
  "finance.manage", "dues.manage", "finance.payments.verify",
  "finance.withdrawals.manage", "finance.withdrawals.approve",
  "approvals.read", "governance.manage", "elections.manage",
  "reports.read", "reports.export", "announcements.manage",
];

export async function hasAdminWorkspaceAccess(userId: string): Promise<boolean> {
  if (await hasPermission({ userId, permission: "admin.access" })) return true;
  const now = new Date();
  const assigned = await prisma.positionAssignment.findFirst({
    where: {
      userId, revokedAt: null, startsAt: { lte: now },
      AND: [{ OR: [{ endsAt: null }, { endsAt: { gt: now } }] }],
      OR: [
        { scopeType: "ASSOCIATION", scopeId: null },
        { scopeType: "SET", scopeId: { not: null } },
      ],
      position: {
        isActive: true,
        permissions: { some: { permission: { key: { in: ADMIN_WORKSPACE_PERMISSIONS } } } },
      },
    },
    select: { id: true },
  });
  return Boolean(assigned);
}

export async function hasPermissionInAnyScope(userId: string, permission: string): Promise<boolean> {
  if (await hasPermission({ userId, permission, scopeType: "ASSOCIATION" })) return true;
  const assignments = await prisma.positionAssignment.findMany({
    where: {
      userId, scopeType: "SET", revokedAt: null, startsAt: { lte: new Date() },
      AND: [{ OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }] }],
      position: { isActive: true, permissions: { some: { permission: { key: permission } } } },
    },
    select: { scopeId: true },
  });
  for (const assignment of assignments) {
    if (assignment.scopeId && await hasPermission({ userId, permission, scopeType: "SET", scopeId: assignment.scopeId })) return true;
  }
  return false;
}
