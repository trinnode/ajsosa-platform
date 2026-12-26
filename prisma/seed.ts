import { PrismaClient } from "@prisma/client";
import { hashPassword, verifyPassword } from "better-auth/crypto";

const prisma = new PrismaClient();

async function main() {
  const configuredEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const configuredPassword = process.env.ADMIN_PASSWORD;
  const legacyEmail = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();

  if (Boolean(configuredEmail) !== Boolean(configuredPassword)) {
    throw new Error("Set both ADMIN_EMAIL and ADMIN_PASSWORD, or leave both unset.");
  }

  if (!configuredEmail && !legacyEmail) {
    process.stdout.write("Admin bootstrap skipped: ADMIN_EMAIL and ADMIN_PASSWORD are not configured.\n");
    return;
  }

  let email: string;
  let user: Awaited<ReturnType<typeof prisma.user.findUnique>>;

  if (configuredEmail && configuredPassword) {
    email = configuredEmail;
    if (configuredPassword.length < 12 || configuredPassword.length > 128) {
      throw new Error("ADMIN_PASSWORD must be between 12 and 128 characters.");
    }

    const displayName = process.env.ADMIN_NAME?.trim() || "AJSOSA Administrator";
    user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      user = await prisma.user.create({
        data: { name: displayName, email, emailVerified: true },
      });
    } else {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          emailVerified: true,
          ...(process.env.ADMIN_NAME?.trim() ? { name: displayName } : {}),
        },
      });
    }

    const credential = await prisma.account.findFirst({
      where: { userId: user.id, providerId: "credential" },
    });
    if (credential?.password) {
      const matches = await verifyPassword({ password: configuredPassword, hash: credential.password });
      if (!matches) {
        const passwordHash = await hashPassword(configuredPassword);
        await prisma.$transaction([
          prisma.account.update({ where: { id: credential.id }, data: { password: passwordHash } }),
          prisma.session.deleteMany({ where: { userId: user.id } }),
        ]);
      }
    } else {
      const passwordHash = await hashPassword(configuredPassword);
      if (credential) {
        await prisma.$transaction([
          prisma.account.update({ where: { id: credential.id }, data: { password: passwordHash } }),
          prisma.session.deleteMany({ where: { userId: user.id } }),
        ]);
      } else {
        await prisma.$transaction([
          prisma.account.create({
            data: {
              accountId: user.id,
              providerId: "credential",
              userId: user.id,
              password: passwordHash,
            },
          }),
          prisma.session.deleteMany({ where: { userId: user.id } }),
        ]);
      }
    }
  } else {
    email = legacyEmail!;
    user = await prisma.user.findUnique({ where: { email } });
    if (!user) throw new Error("The initial administrator account does not exist. Set ADMIN_EMAIL and ADMIN_PASSWORD to bootstrap it from the deployment environment.");
    if (!user.emailVerified) throw new Error("The initial administrator account must have a verified email address.");
  }

  if (!user) throw new Error("Administrator account could not be created or loaded.");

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

  // Supabase poolers may expose a single database connection. Avoid bursting
  // concurrent Prisma operations during deployment bootstrap.
  const permissions: Awaited<ReturnType<typeof prisma.permission.upsert>>[] = [];
  for (const key of permissionKeys) {
    permissions.push(await prisma.permission.upsert({
      where: { key },
      update: {},
      create: { key, description: `AJSOSA permission: ${key}` },
    }));
  }

  const position = await prisma.associationPosition.upsert({
    where: { code: "SYSTEM_ADMIN" },
    update: { isActive: true },
    create: {
      code: "SYSTEM_ADMIN",
      name: "System Administrator",
      scope: "ASSOCIATION",
    },
  });

  for (const permission of permissions) {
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
  }


  const approverPermission = permissions.find((permission) => permission.key === "finance.withdrawals.approve");
  if (!approverPermission) throw new Error("Withdrawal approval permission was not created.");

  const approverPositions: Awaited<ReturnType<typeof prisma.associationPosition.upsert>>[] = [];
  for (const item of [
    { code: "PRESIDENT", name: "President" },
    { code: "TREASURER", name: "Treasurer" },
    { code: "SECRETARY", name: "Secretary" },
  ]) {
    approverPositions.push(await prisma.associationPosition.upsert({
      where: { code: item.code },
      update: { name: item.name, isActive: true },
      create: { code: item.code, name: item.name, scope: "ASSOCIATION" },
    }));
  }

  const announcementPermission = permissions.find((permission) => permission.key === "announcements.manage");
  if (!announcementPermission) throw new Error("Announcement management permission was not created.");

  const generalPublishers = approverPositions.filter((item) => item.code === "PRESIDENT" || item.code === "SECRETARY");
  for (const item of generalPublishers) {
    await prisma.positionPermission.upsert({
      where: { positionId_permissionId: { positionId: item.id, permissionId: announcementPermission.id } },
      update: {},
      create: { positionId: item.id, permissionId: announcementPermission.id },
    });
  }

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

  for (const item of approverPositions) {
    await prisma.positionPermission.upsert({
      where: {
        positionId_permissionId: {
          positionId: item.id,
          permissionId: approverPermission.id,
        },
      },
      update: {},
      create: { positionId: item.id, permissionId: approverPermission.id },
    });
  }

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

  const previousBootstrapRecords = await prisma.auditLog.findMany({
    where: {
      action: "INITIAL_ADMIN_ACCESS_BOOTSTRAPPED",
      entityId: position.id,
      actorId: { not: user.id },
    },
    select: { actorId: true },
  });
  const previousAdminIds = [...new Set(previousBootstrapRecords.map((record) => record.actorId).filter((id): id is string => Boolean(id)))];
  if (previousAdminIds.length > 0) {
    await prisma.positionAssignment.updateMany({
      where: {
        userId: { in: previousAdminIds },
        positionId: position.id,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });
    await prisma.session.deleteMany({ where: { userId: { in: previousAdminIds } } });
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
        metadata: { email, positionCode: position.code, source: configuredEmail ? "deployment-environment" : "manual-bootstrap" },
      },
    });
  }

  process.stdout.write(`Administrator access assigned to ${email}. Keep ADMIN_EMAIL and ADMIN_PASSWORD in the server-side secret store; never expose them to the browser.\n`);
}

main()
  .catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : "Bootstrap failed"}\n`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
