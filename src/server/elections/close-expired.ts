import { prisma } from "@/lib/prisma";

export async function closeExpiredElections(now = new Date()) {
  const expired = await prisma.election.findMany({
    where: { status: "OPEN", endsAt: { lte: now } },
    select: { id: true, title: true },
  });
  if (expired.length === 0) return 0;

  const ids = expired.map(item => item.id);
  const changed = await prisma.election.updateMany({
    where: { id: { in: ids }, status: "OPEN", endsAt: { lte: now } },
    data: { status: "CLOSED" },
  });
  if (changed.count > 0) {
    await prisma.auditLog.createMany({
      data: expired.map(item => ({
        action: "ELECTION_AUTO_CLOSED",
        entityType: "Election",
        entityId: item.id,
        metadata: { title: item.title, reason: "Voting end time reached." },
      })),
      skipDuplicates: true,
    });
  }
  return changed.count;
}
