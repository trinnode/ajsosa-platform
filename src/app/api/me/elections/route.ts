import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkElectionEligibility } from "@/server/elections/eligibility";
import { closeExpiredElections } from "@/server/elections/close-expired";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  await closeExpiredElections();
  const member = await prisma.memberProfile.findUnique({ where: { userId: session.user.id }, select: { id: true, graduatingSetId: true, status: true } });
  if (!member || member.status !== "ACTIVE") return NextResponse.json({ error: "An active membership is required to participate in elections." }, { status: 403 });

  const elections = await prisma.election.findMany({
    where: {
      status: { in: ["NOMINATIONS", "OPEN", "CLOSED"] },
      OR: [{ scopeType: "ASSOCIATION" }, { scopeType: "SET", graduatingSetId: member.graduatingSetId }],
    },
    orderBy: { startsAt: "desc" },
    take: 30,
    include: {
      offices: {
        orderBy: { title: "asc" },
        include: {
          candidates: {
            where: { status: "APPROVED" },
            include: { member: { include: { user: { select: { name: true } } } } },
            orderBy: { createdAt: "asc" },
          },
        },
      },
    },
  });

  const electionIds = elections.map(election => election.id);
  const [participations, nominations, eligibility] = await Promise.all([
    prisma.electionParticipation.findMany({ where: { electionId: { in: electionIds }, memberId: member.id }, select: { electionId: true } }),
    prisma.electionCandidate.findMany({ where: { memberId: member.id, office: { electionId: { in: electionIds } } }, select: { id: true, status: true, officeId: true, office: { select: { electionId: true } } } }),
    Promise.all(elections.map(election => prisma.$transaction(tx => checkElectionEligibility(tx, election, member.id)))),
  ]);

  const voted = new Set(participations.map(item => item.electionId));
  const nominationMap = new Map(nominations.map(item => [item.officeId, item]));
  return NextResponse.json({
    elections: elections.map((election, index) => ({
      id: election.id, title: election.title, description: election.description,
      scopeType: election.scopeType, status: election.status,
      nominationStartsAt: election.nominationStartsAt, nominationEndsAt: election.nominationEndsAt,
      startsAt: election.startsAt, endsAt: election.endsAt,
      minimumAttendance: election.minimumAttendance, requireDuesCurrent: election.requireDuesCurrent,
      allowOnlineVoting: election.allowOnlineVoting, allowPhysicalVoting: election.allowPhysicalVoting,
      eligible: eligibility[index].eligible, eligibilityReason: eligibility[index].reason ?? null,
      hasVoted: voted.has(election.id),
      offices: election.offices.map(office => ({
        id: office.id, title: office.title,
        myNomination: nominationMap.has(office.id) ? { id: nominationMap.get(office.id)!.id, status: nominationMap.get(office.id)!.status } : null,
        candidates: office.candidates.map(candidate => ({ id: candidate.id, name: candidate.member.user.name, manifesto: candidate.manifesto })),
      })),
    })),
  });
}
