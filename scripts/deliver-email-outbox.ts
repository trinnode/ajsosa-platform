import { prisma } from "../src/lib/prisma";
import { sendTransactionalEmail } from "../src/lib/mailer";
import { resolveEmailRetry } from "../src/server/notifications/retry";
import { closeExpiredElections } from "../src/server/elections/close-expired";

const BATCH_SIZE = 25;
const STALE_LOCK_MS = 15 * 60 * 1000;

async function main() {
  const closedElections = await closeExpiredElections();
  const now = new Date();
  const staleBefore = new Date(now.getTime() - STALE_LOCK_MS);
  const candidates = await prisma.emailDelivery.findMany({
    where: {
      OR: [
        { status: { in: ["PENDING", "FAILED"] }, nextAttemptAt: { lte: now } },
        { status: "SENDING", lockedAt: { lt: staleBefore } },
      ],
    },
    orderBy: [{ nextAttemptAt: "asc" }, { createdAt: "asc" }],
    take: BATCH_SIZE,
  });

  let sent = 0;
  let failed = 0;
  let claimed = 0;

  for (const candidate of candidates) {
    const claim = await prisma.emailDelivery.updateMany({
      where: {
        id: candidate.id,
        OR: [
          { status: { in: ["PENDING", "FAILED"] }, nextAttemptAt: { lte: now } },
          { status: "SENDING", lockedAt: { lt: staleBefore } },
        ],
      },
      data: { status: "SENDING", lockedAt: new Date(), attempts: { increment: 1 } },
    });
    if (claim.count !== 1) continue;
    claimed += 1;
    const attempt = candidate.attempts + 1;

    const currentUser = await prisma.user.findUnique({ where: { id: candidate.userId }, select: { email: true, emailVerified: true, emailNotificationsEnabled: true } });
    if (!currentUser || !currentUser.emailVerified || !currentUser.emailNotificationsEnabled || currentUser.email !== candidate.toEmail) {
      await prisma.emailDelivery.update({ where: { id: candidate.id }, data: { status: "CANCELLED", lockedAt: null, lastError: null } });
      continue;
    }

    const deliveryState = await prisma.emailDelivery.findUnique({ where: { id: candidate.id }, select: { status: true } });
    if (deliveryState?.status !== "SENDING") continue;

    try {
      const result = await sendTransactionalEmail({
        to: candidate.toEmail,
        subject: candidate.subject,
        html: candidate.html,
        text: candidate.text,
        messageId: `<ajsosa-${candidate.id}@${new URL(process.env.NEXT_PUBLIC_APP_URL || process.env.BETTER_AUTH_URL || "http://localhost").hostname}>`,
      });
      if (result.accepted !== 1 || result.rejected !== 0) {
        throw new Error("SMTP provider did not accept the notification recipient");
      }
      await prisma.emailDelivery.update({
        where: { id: candidate.id },
        data: { status: "SENT", sentAt: new Date(), lockedAt: null, lastError: null },
      });
      sent += 1;
    } catch (error) {
      const retry = resolveEmailRetry(attempt);
      const message = error instanceof Error ? error.message.slice(0, 1000) : "Unknown SMTP delivery error";
      await prisma.emailDelivery.update({
        where: { id: candidate.id },
        data: {
          status: retry.status,
          lockedAt: null,
          nextAttemptAt: retry.nextAttemptAt,
          lastError: message,
        },
      });
      failed += 1;
      const errorCode = error && typeof error === "object" && "code" in error ? String(error.code).slice(0, 80) : error instanceof Error ? error.name : "UNKNOWN";
      process.stderr.write(JSON.stringify({ event: "email_delivery_failed", deliveryId: candidate.id, attempt, terminal: retry.terminal, errorCode }) + "\n");
    }
  }

  const pending = await prisma.emailDelivery.count({ where: { status: { in: ["PENDING", "FAILED", "SENDING"] } } });
  const dead = await prisma.emailDelivery.count({ where: { status: "DEAD" } });
  process.stdout.write(JSON.stringify({ event: "maintenance_batch_complete", closedElections, candidates: candidates.length, claimed, sent, failed, pending, dead }) + "\n");
  if (failed > 0) process.exitCode = 1;
}

main()
  .catch(error => {
    process.stderr.write(JSON.stringify({ event: "email_outbox_worker_failed", error: error instanceof Error ? error.message : "unknown error" }) + "\n");
    process.exitCode = 1;
  })
  .finally(async () => { await prisma.$disconnect(); });
