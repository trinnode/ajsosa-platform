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
        permissions: { some: { permission: { key: { in: input.permission === "admin.access" ? ["admin.access"] : [input.permission, "admin.access"] } } } },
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

export async function hasAnyPermission(input: {
  userId: string;
  permissions: string[];
}): Promise<boolean> {
  if (input.permissions.length === 0) return false;
  const now = new Date();
  const assignment = await prisma.positionAssignment.findFirst({
    where: {
      userId: input.userId,
      revokedAt: null,
      startsAt: { lte: now },
      AND: [{ OR: [{ endsAt: null }, { endsAt: { gt: now } }] }],
      position: {
        isActive: true,
        permissions: { some: { permission: { key: { in: [...input.permissions, "admin.access"] } } } },
      },
    },
    select: { id: true },
  });
  return Boolean(assignment);
}


export async function requireAnyPermission(input: {
  userId: string;
  permissions: string[];
  scopeType?: string;
  scopeId?: string | null;
}) {
  for (const permission of input.permissions) {
    if (await hasPermission({ userId: input.userId, permission, scopeType: input.scopeType, scopeId: input.scopeId })) return;
  }
  throw new Error("FORBIDDEN");
}
