import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { closeExpiredElections } from "@/server/elections/close-expired";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ electionId: string }> }) {
  const { electionId } = await context.params;
  await closeExpiredElections();
  const election = await prisma.election.findUnique({
    where: { id: electionId },
    include: {
      offices: {
        orderBy: { title: "asc" },
        include: {
          candidates: {
            where: { status: "APPROVED" },
            include: { member: { include: { user: { select: { name: true } } } } },
          },
        },
      },
    },
  });
  if (!election) return NextResponse.json({ error: "Election not found." }, { status: 404 });
  if (election.status !== "CLOSED") return NextResponse.json({ error: "Election results are not available until the election is closed." }, { status: 409 });

  const [ballotCount, participationCount, onlineBallots, physicalBallots] = await Promise.all([
    prisma.electionBallot.count({ where: { electionId } }),
    prisma.electionParticipation.count({ where: { electionId } }),
    prisma.electionBallot.count({ where: { electionId, source: "ONLINE" } }),
    prisma.electionBallot.count({ where: { electionId, source: "PHYSICAL" } }),
  ]);

  const results = await Promise.all(election.offices.map(async office => {
    const candidates = await Promise.all(office.candidates.map(async candidate => ({
      candidateId: candidate.id,
      name: candidate.member.user.name,
      manifesto: candidate.manifesto,
      votes: await prisma.electionVote.count({ where: { officeId: office.id, candidateId: candidate.id } }),
    })));
    const ranked = [...candidates].sort((a, b) => b.votes - a.votes);
    const top = ranked[0]?.votes ?? 0;
    const winners = top > 0 ? ranked.filter(candidate => candidate.votes === top) : [];
    return { officeId: office.id, title: office.title, candidateVotes: candidates.reduce((sum, candidate) => sum + candidate.votes, 0), candidates: ranked, winners: winners.map(candidate => candidate.candidateId) };
  }));

  return NextResponse.json({
    election: { id: election.id, title: election.title, scopeType: election.scopeType, startsAt: election.startsAt, endsAt: election.endsAt },
    turnout: { ballots: ballotCount, participants: participationCount, onlineBallots, physicalBallots },
    results,
    ballotPrivacy: "Voter participation records are stored separately from anonymous ballots.",
  });
}
