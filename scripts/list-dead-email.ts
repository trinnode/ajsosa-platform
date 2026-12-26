import { prisma } from "../src/lib/prisma";

async function main() {
  const rows = await prisma.emailDelivery.findMany({
    where: { status: "DEAD" },
    orderBy: { updatedAt: "desc" },
    take: 100,
    select: { id: true, attempts: true, updatedAt: true, lastError: true },
  });
  process.stdout.write(JSON.stringify(rows.map(row => ({
    id: row.id,
    attempts: row.attempts,
    updatedAt: row.updatedAt.toISOString(),
    lastError: row.lastError,
  })), null, 2) + "\n");
}

main()
  .catch(error => {
    process.stderr.write("Dead-letter listing failed: " + (error instanceof Error ? error.message : "unknown error") + "\n");
    process.exitCode = 1;
  })
  .finally(async () => { await prisma.$disconnect(); });
