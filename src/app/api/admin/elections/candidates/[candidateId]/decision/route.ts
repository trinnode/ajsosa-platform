import { headers } from "next/headers";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/server/governance/permissions";

const schema = z.object({
  decision: z.enum(["APPROVE", "REJECT"]),
  reason: z.string().trim().max(500).optional(),
});

export async function POST(request: Request, context: { params: Promise<{ candidateId: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Choose approve or reject." }, { status: 400 });

  try {
    const { candidateId } = await context.params;
    const candidateScope = await prisma.electionCandidate.findUnique({ where: { id: candidateId }, select: { office: { select: { electionId: true, election: { select: { scopeType: true, graduatingSetId: true } } } } } });
    if (!candidateScope) return NextResponse.json({ error: "Candidate record not found." }, { status: 404 });
    await requirePermission({ userId: session.user.id, permission: "elections.manage", scopeType: candidateScope.office.election.scopeType, scopeId: candidateScope.office.election.graduatingSetId });
    const actorMember = await prisma.memberProfile.findUnique({ where: { userId: session.user.id }, select: { id: true } });
    if (actorMember) {
      const conflict = await prisma.electionCandidate.findFirst({ where: { memberId: actorMember.id, status: { in: ["PENDING", "APPROVED"] }, office: { electionId: candidateScope.office.electionId } }, select: { id: true } });
      if (conflict) return NextResponse.json({ error: "Candidates cannot review nominations in the election in which they are standing." }, { status: 403 });
    }
    const result = await prisma.$transaction(async tx => {
      const candidate = await tx.electionCandidate.findUnique({
        where: { id: candidateId },
        include: { office: { include: { election: { select: { id: true, status: true } } } } },
      });
      if (!candidate) throw new Error("CANDIDATE_NOT_FOUND");
      const actorMember = await tx.memberProfile.findUnique({ where: { userId: session.user.id }, select: { id: true } });
      if (actorMember) {
        const conflict = await tx.electionCandidate.findFirst({
          where: { memberId: actorMember.id, status: { in: ["PENDING", "APPROVED"] }, office: { electionId: candidate.office.election.id } },
          select: { id: true },
        });
        if (conflict) throw new Error("CANDIDATE_CONFLICT");
      }
      if (candidate.status !== "PENDING") throw new Error("CANDIDATE_ALREADY_REVIEWED");
      if (candidate.office.election.status === "OPEN" || candidate.office.election.status === "CLOSED" || candidate.office.election.status === "CANCELLED") {
        throw new Error("CANDIDATE_REVIEW_CLOSED");
      }
      const nextStatus = parsed.data.decision === "APPROVE" ? "APPROVED" : "REJECTED";
      const changed = await tx.electionCandidate.updateMany({
        where: { id: candidate.id, status: "PENDING" },
        data: { status: nextStatus },
      });
      if (changed.count !== 1) throw new Error("CANDIDATE_ALREADY_REVIEWED");
      await tx.auditLog.create({ data: {
        actorId: session.user.id, action: parsed.data.decision === "APPROVE" ? "ELECTION_CANDIDATE_APPROVED" : "ELECTION_CANDIDATE_REJECTED",
        entityType: "ElectionCandidate", entityId: candidate.id,
        metadata: { electionId: candidate.office.election.id, officeId: candidate.officeId, reason: parsed.data.reason ?? null },
      } });
      return { id: candidate.id, status: nextStatus };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ success: true, candidate: result });
  } catch (error) {
    const code = error instanceof Error ? error.message : "CANDIDATE_REVIEW_FAILED";
    if (code === "FORBIDDEN") return NextResponse.json({ error: "You do not have permission to review election candidates." }, { status: 403 });
    if (code === "CANDIDATE_NOT_FOUND") return NextResponse.json({ error: "Candidate record not found." }, { status: 404 });
    if (code === "CANDIDATE_CONFLICT") return NextResponse.json({ error: "Candidates cannot review nominations in the election in which they are standing." }, { status: 403 });
    if (code === "CANDIDATE_ALREADY_REVIEWED" || code === "CANDIDATE_REVIEW_CLOSED") return NextResponse.json({ error: "This candidacy can no longer be reviewed." }, { status: 409 });
    return NextResponse.json({ error: "Candidate decision could not be recorded." }, { status: 500 });
  }
}
