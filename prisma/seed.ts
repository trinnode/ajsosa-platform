import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const email = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
  if (!email) throw new Error("Set INITIAL_ADMIN_EMAIL to the verified account that should receive initial administrator access.");

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw new Error("The initial administrator account does not exist. Create and verify the account first.");

  const permission = await prisma.permission.upsert({
    where: { key: "admin.access" },
    update: {},
    create: {
      key: "admin.access",
      description: "Access the AJSOSA administration workspace.",
    },
  });

  const position = await prisma.associationPosition.upsert({
    where: { code: "SYSTEM_ADMIN" },
    update: { isActive: true },
    create: {
      code: "SYSTEM_ADMIN",
      name: "System Administrator",
      scope: "ASSOCIATION",
    },
  });

  await prisma.positionPermission.upsert({
    where: {
      positionId_permissionId: {
        positionId: position.id,
        permissionId: permission.id,
      },
    },
    update: {},
    create: { positionId: position.id, permissionId: permission.id },
  });

  const existing = await prisma.positionAssignment.findFirst({
    where: {
      userId: user.id,
      positionId: position.id,
      revokedAt: null,
    },
  });

  if (!existing) {
    await prisma.positionAssignment.create({
      data: {
        userId: user.id,
        positionId: position.id,
        scopeType: "ASSOCIATION",
      },
    });
  }

  await prisma.auditLog.create({
    data: {
      actorId: user.id,
      action: "INITIAL_ADMIN_ACCESS_BOOTSTRAPPED",
      entityType: "AssociationPosition",
      entityId: position.id,
      metadata: { email, positionCode: position.code },
    },
  });

  process.stdout.write(`Administrator access assigned to ${email}. Remove INITIAL_ADMIN_EMAIL from the environment after bootstrap.\n`);
}

main()
  .catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : "Bootstrap failed"}\n`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
