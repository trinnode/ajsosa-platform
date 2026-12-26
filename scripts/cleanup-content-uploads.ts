import { prisma } from "../src/lib/prisma";
import { cleanupContentStorage } from "../src/lib/storage";

function collectKeys(value: unknown, target: Set<string>) {
  if (!Array.isArray(value)) return;
  for (const item of value) {
    if (item && typeof item === "object" && "objectKey" in item && typeof item.objectKey === "string") {
      target.add(item.objectKey);
    }
  }
}

async function main() {
  const [announcements, events, payments] = await Promise.all([
    prisma.announcement.findMany({ select: { media: true } }),
    prisma.associationEvent.findMany({ select: { media: true } }),
    prisma.payment.findMany({ where: { receiptObjectKey: { not: null } }, select: { receiptObjectKey: true } }),
  ]);
  const referenced = new Set<string>();
  for (const row of announcements) collectKeys(row.media, referenced);
  for (const row of events) collectKeys(row.media, referenced);
  for (const payment of payments) if (payment.receiptObjectKey) referenced.add(payment.receiptObjectKey);
  const result = await cleanupContentStorage(referenced);
  process.stdout.write("Content storage cleanup completed. Deleted " + result.deletedCount + " expired or unreferenced objects.\n");
}

main()
  .catch(error => {
    process.stderr.write("Content storage cleanup failed: " + (error instanceof Error ? error.message : "unknown error") + "\n");
    process.exitCode = 1;
  })
  .finally(async () => { await prisma.$disconnect(); });
