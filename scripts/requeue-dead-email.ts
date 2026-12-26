import { prisma } from "../src/lib/prisma";

async function main() {
  const id = process.argv[2];
  if (!id) throw new Error("Usage: npm run email:requeue -- <dead-delivery-id>");
  const result = await prisma.emailDelivery.updateMany({
    where: { id, status: "DEAD" },
    data: { status: "PENDING", attempts: 0, nextAttemptAt: new Date(), lockedAt: null, lastError: null },
  });
  if (result.count !== 1) throw new Error("No dead-letter delivery with that ID was requeued");
  process.stdout.write("Dead-letter email delivery requeued.\n");
}

main()
  .catch(error => {
    process.stderr.write("Email requeue failed: " + (error instanceof Error ? error.message : "unknown error") + "\n");
    process.exitCode = 1;
  })
  .finally(async () => { await prisma.$disconnect(); });
