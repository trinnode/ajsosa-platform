import { prisma } from "@/lib/prisma";

export async function expirePendingWithdrawalApprovals(now = new Date()) {
  const expired = await prisma.approvalRequest.findMany({
    where: {
      actionKey: "WITHDRAWAL",
      status: "PENDING",
      expiresAt: { lte: now },
    },
    select: { id: true },
  });
  if (expired.length === 0) return 0;

  const ids = expired.map((item) => item.id);
  await prisma.$transaction([
    prisma.approvalRequest.updateMany({
      where: { id: { in: ids }, status: "PENDING", expiresAt: { lte: now } },
      data: { status: "EXPIRED" },
    }),
    prisma.withdrawalRequest.updateMany({
      where: { approvalRequestId: { in: ids }, status: "PENDING_APPROVAL" },
      data: { status: "EXPIRED", failureReason: "Approval window expired." },
    }),
  ]);
  return ids.length;
}
