import { prisma } from "../../lib/prisma";

export async function closeExpiredElections(now = new Date()) {
  return prisma.$transaction(async tx => {
    const expired = await tx.election.findMany({
      where: { status: "OPEN", endsAt: { lte: now } },
      select: { id: true, title: true },
    });
    let closedCount = 0;

    for (const election of expired) {
      const changed = await tx.election.updateMany({
        where: { id: election.id, status: "OPEN", endsAt: { lte: now } },
        data: { status: "CLOSED" },
      });
      if (changed.count !== 1) continue;

      await tx.auditLog.create({
        data: {
          action: "ELECTION_AUTO_CLOSED",
          entityType: "Election",
          entityId: election.id,
          metadata: { title: election.title, reason: "Voting end time reached." },
        },
      });
      closedCount += 1;
    }
    return closedCount;
  });
}
