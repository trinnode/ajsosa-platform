import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const email = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
  if (!email) throw new Error("Set INITIAL_ADMIN_EMAIL to the verified account that should receive initial administrator access.");

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw new Error("The initial administrator account does not exist. Create and verify the account first.");
  if (!user.emailVerified) throw new Error("The initial administrator account must have a verified email address.");

  const permissionKeys = [
    "admin.access",
    "members.read",
    "members.manage",
    "sets.manage",
    "meetings.manage",
    "meetings.attendance.manage",
    "credentials.manage",
    "finance.read",
    "finance.manage",
    "dues.manage",
    "finance.payments.verify",
    "finance.withdrawals.manage",
    "finance.withdrawals.approve",
    "approvals.read",
    "governance.manage",
    "elections.manage",
    "reports.read",
    "reports.export",
    "announcements.manage",
  ];

  const permissions = await Promise.all(
    permissionKeys.map((key) =>
      prisma.permission.upsert({
        where: { key },
        update: {},
        create: { key, description: `AJSOSA permission: ${key}` },
      }),
    ),
  );

  const position = await prisma.associationPosition.upsert({
    where: { code: "SYSTEM_ADMIN" },
    update: { isActive: true },
    create: {
      code: "SYSTEM_ADMIN",
      name: "System Administrator",
      scope: "ASSOCIATION",
    },
  });

  await Promise.all(
    permissions.map((permission) =>
      prisma.positionPermission.upsert({
        where: {
          positionId_permissionId: {
            positionId: position.id,
            permissionId: permission.id,
          },
        },
        update: {},
        create: { positionId: position.id, permissionId: permission.id },
      }),
    ),
  );


  const approverPermission = permissions.find((permission) => permission.key === "finance.withdrawals.approve");
  if (!approverPermission) throw new Error("Withdrawal approval permission was not created.");

  const approverPositions = await Promise.all(
    [
      { code: "PRESIDENT", name: "President" },
      { code: "TREASURER", name: "Treasurer" },
      { code: "SECRETARY", name: "Secretary" },
    ].map((item) =>
      prisma.associationPosition.upsert({
        where: { code: item.code },
        update: { name: item.name, isActive: true },
        create: { code: item.code, name: item.name, scope: "ASSOCIATION" },
      }),
    ),
  );

  const announcementPermission = permissions.find((permission) => permission.key === "announcements.manage");
  if (!announcementPermission) throw new Error("Announcement management permission was not created.");

  const generalPublishers = approverPositions.filter((item) => item.code === "PRESIDENT" || item.code === "SECRETARY");
  await Promise.all(generalPublishers.map((item) =>
    prisma.positionPermission.upsert({
      where: { positionId_permissionId: { positionId: item.id, permissionId: announcementPermission.id } },
      update: {},
      create: { positionId: item.id, permissionId: announcementPermission.id },
    }),
  ));

  const setSecretary = await prisma.associationPosition.upsert({
    where: { code: "SET_SECRETARY" },
    update: { name: "Graduating Set Secretary", scope: "SET", isActive: true },
    create: { code: "SET_SECRETARY", name: "Graduating Set Secretary", scope: "SET" },
  });
  await prisma.positionPermission.upsert({
    where: { positionId_permissionId: { positionId: setSecretary.id, permissionId: announcementPermission.id } },
    update: {},
    create: { positionId: setSecretary.id, permissionId: announcementPermission.id },
  });
  const meetingPermission = permissions.find((permission) => permission.key === "meetings.manage");
  if (!meetingPermission) throw new Error("Meeting management permission was not created.");
  await prisma.positionPermission.upsert({
    where: { positionId_permissionId: { positionId: setSecretary.id, permissionId: meetingPermission.id } },
    update: {},
    create: { positionId: setSecretary.id, permissionId: meetingPermission.id },
  });

  await Promise.all(
    approverPositions.map((item) =>
      prisma.positionPermission.upsert({
        where: {
          positionId_permissionId: {
            positionId: item.id,
            permissionId: approverPermission.id,
          },
        },
        update: {},
        create: { positionId: item.id, permissionId: approverPermission.id },
      }),
    ),
  );

  const rolePermissionGrants: Record<string, string[]> = {
    PRESIDENT: ["reports.read", "members.read", "finance.read", "meetings.manage", "announcements.manage", "finance.withdrawals.approve"],
    SECRETARY: ["reports.read", "members.read", "meetings.manage", "meetings.attendance.manage", "announcements.manage"],
    TREASURER: ["reports.read", "finance.read", "finance.manage", "dues.manage", "finance.payments.verify", "finance.withdrawals.manage", "finance.withdrawals.approve"],
  };
  for (const item of approverPositions) {
    for (const key of rolePermissionGrants[item.code] ?? []) {
      const permission = permissions.find((candidate) => candidate.key === key);
      if (!permission) throw new Error("Missing default permission: " + key);
      await prisma.positionPermission.upsert({
        where: { positionId_permissionId: { positionId: item.id, permissionId: permission.id } },
        update: {},
        create: { positionId: item.id, permissionId: permission.id },
      });
    }
  }

  const withdrawalPolicy = await prisma.approvalPolicy.findFirst({
    where: { actionKey: "WITHDRAWAL", scope: "ASSOCIATION" },
  });
  if (!withdrawalPolicy) {
    await prisma.approvalPolicy.create({
      data: {
        name: "Association withdrawal approval",
        actionKey: "WITHDRAWAL",
        scope: "ASSOCIATION",
        requiredApprovals: 2,
        allowedPositionCodes: ["PRESIDENT", "TREASURER", "SECRETARY"],
        initiatorMayApprove: false,
      },
    });
  }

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

  const bootstrapAudit = await prisma.auditLog.findFirst({
    where: { actorId: user.id, action: "INITIAL_ADMIN_ACCESS_BOOTSTRAPPED", entityId: position.id },
    select: { id: true },
  });
  if (!bootstrapAudit) {
    await prisma.auditLog.create({
      data: {
        actorId: user.id,
        action: "INITIAL_ADMIN_ACCESS_BOOTSTRAPPED",
        entityType: "AssociationPosition",
        entityId: position.id,
        metadata: { email, positionCode: position.code },
      },
    });
  }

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
