import { Prisma } from "@prisma/client";

type ElectionEligibilityConfig = {
  scopeType: string;
  graduatingSetId: string | null;
  minimumAttendance: number;
  requireDuesCurrent: boolean;
};

export async function checkElectionEligibility(
  tx: Prisma.TransactionClient,
  election: ElectionEligibilityConfig,
  memberId: string,
): Promise<{ eligible: boolean; reason?: string }> {
  const member = await tx.memberProfile.findUnique({
    where: { id: memberId },
    select: { id: true, status: true, membershipNumber: true, graduatingSetId: true },
  });
  if (!member || member.status !== "ACTIVE" || !member.membershipNumber) {
    return { eligible: false, reason: "An active issued membership is required." };
  }
  if (election.scopeType === "SET" && election.graduatingSetId !== member.graduatingSetId) {
    return { eligible: false, reason: "This election is restricted to another graduating set." };
  }
  if (election.minimumAttendance > 0) {
    const attendanceCount = await tx.attendanceRecord.count({
      where: { memberId: member.id, status: { in: ["PRESENT", "LATE"] }, meeting: { countsForElection: true } },
    });
    if (attendanceCount < election.minimumAttendance) {
      return { eligible: false, reason: "The minimum qualifying meeting attendance has not been reached." };
    }
  }
  if (election.requireDuesCurrent) {
    const obligations = await tx.duesObligation.findMany({
      where: { memberId: member.id, OR: [{ dueAt: null }, { dueAt: { lte: new Date() } }] },
      include: { allocations: { where: { payment: { status: "VERIFIED" } }, select: { amountMinor: true } } },
    });
    const due = obligations.reduce((sum, item) => sum + item.amountMinor, 0n);
    const paid = obligations.reduce((sum, item) => sum + item.allocations.reduce((allocated, row) => allocated + row.amountMinor, 0n), 0n);
    if (paid < due) return { eligible: false, reason: "Outstanding verified dues must be settled before participating in this election." };
  }
  return { eligible: true };
}
