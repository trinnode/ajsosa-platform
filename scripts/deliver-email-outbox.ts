import { prisma } from "../src/lib/prisma";
import { sendTransactionalEmail } from "../src/lib/mailer";

const BATCH_SIZE = 25;
const MAX_ATTEMPTS = 8;
const STALE_LOCK_MS = 15 * 60 * 1000;

async function main() {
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

    try {
      const result = await sendTransactionalEmail({
        to: candidate.toEmail,
        subject: candidate.subject,
        html: candidate.html,
        text: candidate.text,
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
      const terminal = attempt >= MAX_ATTEMPTS;
      const delayMs = Math.min(6 * 60 * 60 * 1000, 30_000 * (2 ** Math.min(attempt - 1, 10)));
      const message = error instanceof Error ? error.message.slice(0, 1000) : "Unknown SMTP delivery error";
      await prisma.emailDelivery.update({
        where: { id: candidate.id },
        data: {
          status: terminal ? "DEAD" : "FAILED",
          lockedAt: null,
          nextAttemptAt: new Date(Date.now() + delayMs),
          lastError: message,
        },
      });
      failed += 1;
      process.stderr.write(JSON.stringify({ event: "email_delivery_failed", deliveryId: candidate.id, attempt, terminal, error: message }) + "\n");
    }
  }

  const pending = await prisma.emailDelivery.count({ where: { status: { in: ["PENDING", "FAILED", "SENDING"] } } });
  const dead = await prisma.emailDelivery.count({ where: { status: "DEAD" } });
  process.stdout.write(JSON.stringify({ event: "email_outbox_batch_complete", candidates: candidates.length, claimed, sent, failed, pending, dead }) + "\n");
  if (failed > 0) process.exitCode = 1;
}

main()
  .catch(error => {
    process.stderr.write(JSON.stringify({ event: "email_outbox_worker_failed", error: error instanceof Error ? error.message : "unknown error" }) + "\n");
    process.exitCode = 1;
  })
  .finally(async () => { await prisma.$disconnect(); });
