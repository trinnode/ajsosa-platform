import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkElectionEligibility } from "@/server/elections/eligibility";

const schema = z.object({
  officeId: z.string().min(1),
  manifesto: z.string().trim().max(3000).optional(),
});

export async function POST(request: Request, context: { params: Promise<{ electionId: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Choose an election office and provide a valid manifesto." }, { status: 400 });

  try {
    const { electionId } = await context.params;
    const member = await prisma.memberProfile.findUnique({ where: { userId: session.user.id }, select: { id: true } });
    if (!member) return NextResponse.json({ error: "Complete your membership application first." }, { status: 404 });

    const result = await prisma.$transaction(async tx => {
      const election = await tx.election.findUnique({ where: { id: electionId } });
      if (!election) throw new Error("ELECTION_NOT_FOUND");
      if (election.status !== "NOMINATIONS") throw new Error("NOMINATIONS_NOT_OPEN");
      const now = new Date();
      if ((election.nominationStartsAt && election.nominationStartsAt > now) ||
          (election.nominationEndsAt && election.nominationEndsAt <= now) ||
          election.startsAt <= now) throw new Error("NOMINATION_WINDOW_CLOSED");

      const eligibility = await checkElectionEligibility(tx, election, member.id);
      if (!eligibility.eligible) throw new Error("NOT_ELIGIBLE:" + eligibility.reason);
      const office = await tx.electionOffice.findFirst({ where: { id: parsed.data.officeId, electionId }, select: { id: true, title: true } });
      if (!office) throw new Error("ELECTION_OFFICE_NOT_FOUND");

      const candidate = await tx.electionCandidate.create({
        data: { officeId: office.id, memberId: member.id, manifesto: parsed.data.manifesto, status: "PENDING" },
        select: { id: true, status: true, office: { select: { title: true } } },
      });
      await tx.auditLog.create({ data: {
        actorId: session.user.id, action: "ELECTION_CANDIDACY_SUBMITTED", entityType: "ElectionCandidate", entityId: candidate.id,
        metadata: { electionId, officeId: office.id, officeTitle: office.title },
      } });
      return candidate;
    }, { isolationLevel: "Serializable" });

    return NextResponse.json({ success: true, candidacy: result }, { status: 201 });
  } catch (error) {
    const code = error instanceof Error ? error.message : "ELECTION_NOMINATION_FAILED";
    if (code === "ELECTION_NOT_FOUND") return NextResponse.json({ error: "Election not found." }, { status: 404 });
    if (code === "NOMINATIONS_NOT_OPEN" || code === "NOMINATION_WINDOW_CLOSED") return NextResponse.json({ error: "The nomination period is not open." }, { status: 409 });
    if (code === "ELECTION_OFFICE_NOT_FOUND") return NextResponse.json({ error: "Election office not found." }, { status: 404 });
    if (code.startsWith("NOT_ELIGIBLE:")) return NextResponse.json({ error: code.slice("NOT_ELIGIBLE:".length) }, { status: 403 });
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return NextResponse.json({ error: "You have already submitted a nomination for this office." }, { status: 409 });
    return NextResponse.json({ error: "Your nomination could not be submitted." }, { status: 500 });
  }
}
