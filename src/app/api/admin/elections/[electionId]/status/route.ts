import { headers } from "next/headers";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/server/governance/permissions";
import { createNotifications } from "@/server/notifications/create";

const schema = z.object({ action: z.enum(["OPEN_NOMINATIONS", "OPEN_VOTING", "CLOSE", "CANCEL"]) });

export async function POST(request: Request, context: { params: Promise<{ electionId: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Choose a valid election action." }, { status: 400 });

  try {
    const { electionId } = await context.params;
    const election = await prisma.election.findUnique({
      where: { id: electionId },
      select: { id: true, title: true, status: true, scopeType: true, graduatingSetId: true, startsAt: true, endsAt: true, nominationEndsAt: true, allowOnlineVoting: true, allowPhysicalVoting: true },
    });
    if (!election) return NextResponse.json({ error: "Election not found." }, { status: 404 });
    await requirePermission({ userId: session.user.id, permission: "elections.manage", scopeType: election.scopeType, scopeId: election.graduatingSetId });
    const actorMember = await prisma.memberProfile.findUnique({ where: { userId: session.user.id }, select: { id: true } });
    if (actorMember) {
      const conflict = await prisma.electionCandidate.findFirst({ where: { memberId: actorMember.id, status: { in: ["PENDING", "APPROVED"] }, office: { electionId } }, select: { id: true } });
      if (conflict) return NextResponse.json({ error: "Candidates cannot administer the election in which they are standing." }, { status: 403 });
    }

    const action = parsed.data.action;
    let nextStatus: "NOMINATIONS" | "OPEN" | "CLOSED" | "CANCELLED";
    if (action === "OPEN_NOMINATIONS" && election.status === "DRAFT") nextStatus = "NOMINATIONS";
    else if (action === "OPEN_VOTING" && election.status === "NOMINATIONS") nextStatus = "OPEN";
    else if (action === "CLOSE" && election.status === "OPEN") nextStatus = "CLOSED";
    else if (action === "CANCEL" && ["DRAFT", "NOMINATIONS", "OPEN"].includes(election.status)) nextStatus = "CANCELLED";
    else return NextResponse.json({ error: "This election cannot move to that status." }, { status: 409 });

    if (action === "OPEN_VOTING") {
      const now = new Date();
      if (now < election.startsAt || now >= election.endsAt) return NextResponse.json({ error: "Voting can only open within the configured voting period." }, { status: 409 });
      if (election.nominationEndsAt && now < election.nominationEndsAt) return NextResponse.json({ error: "The nomination period must close before voting opens." }, { status: 409 });
      const offices = await prisma.electionOffice.findMany({
        where: { electionId },
        select: { id: true, title: true, _count: { select: { candidates: true } } },
      });
      const approved = await prisma.electionCandidate.groupBy({
        by: ["officeId"],
        where: { officeId: { in: offices.map(office => office.id) }, status: "APPROVED" },
        _count: { _all: true },
      });
      const approvedByOffice = new Map(approved.map(item => [item.officeId, item._count._all]));
      const missing = offices.filter(office => (approvedByOffice.get(office.id) ?? 0) === 0);
      if (missing.length) return NextResponse.json({ error: "Approve at least one candidate for every office before voting opens: " + missing.map(item => item.title).join(", ") }, { status: 409 });
    }

    const updated = await prisma.$transaction(async tx => {
      if (actorMember) {
        const conflict = await tx.electionCandidate.findFirst({
          where: { memberId: actorMember.id, status: { in: ["PENDING", "APPROVED"] }, office: { electionId } },
          select: { id: true },
        });
        if (conflict) throw new Error("CANDIDATE_CONFLICT");
      }
      const changed = await tx.election.updateMany({
        where: { id: election.id, status: election.status },
        data: { status: nextStatus },
      });
      if (changed.count !== 1) throw new Error("ELECTION_STATE_CHANGED");
      await tx.auditLog.create({ data: {
        actorId: session.user.id, action: "ELECTION_STATUS_CHANGED", entityType: "Election", entityId: election.id,
        metadata: { previousStatus: election.status, status: nextStatus, action },
      } });
      if (nextStatus === "NOMINATIONS" || nextStatus === "OPEN") {
        const recipients = await tx.memberProfile.findMany({
          where: { status: "ACTIVE", ...(election.scopeType === "SET" ? { graduatingSetId: election.graduatingSetId ?? "" } : {}) },
          select: { userId: true },
        });
        const votingStarted = new Date() >= election.startsAt;
        const votingStartLabel = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" }).format(election.startsAt);
        const votingMessage = !votingStarted
          ? "Voting is scheduled to begin on " + votingStartLabel + "."
          : election.allowOnlineVoting && election.allowPhysicalVoting
            ? "Voting is now open. You can vote online in your member portal or use a supervised physical ballot."
            : election.allowOnlineVoting
              ? "Voting is now open. Review the candidates and cast your ballot in the member portal."
              : "Voting is now open using supervised physical ballots. Contact an authorised election officer to cast your paper ballot.";
        await createNotifications(tx, recipients.map(member => member.userId), {
          type: "ELECTION",
          title: nextStatus === "NOMINATIONS" ? "Nominations are open: " + election.title : (votingStarted ? "Voting is open: " : "Voting scheduled: ") + election.title,
          body: nextStatus === "NOMINATIONS" ? "Candidate nominations are now being accepted for this election." : votingMessage,
          href: "/portal",
          dedupeKey: (nextStatus === "NOMINATIONS" ? "election-nominations:" : "election-voting:") + election.id,
        });
      }
      return { id: election.id, status: nextStatus };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ success: true, election: updated });
  } catch (error) {
    const code = error instanceof Error ? error.message : "ELECTION_STATUS_FAILED";
    if (code === "FORBIDDEN") return NextResponse.json({ error: "You do not have permission to manage elections." }, { status: 403 });
    if (code === "CANDIDATE_CONFLICT") return NextResponse.json({ error: "Candidates cannot administer the election in which they are standing." }, { status: 403 });
    if (code === "ELECTION_STATE_CHANGED") return NextResponse.json({ error: "The election status changed in another session. Refresh and try again." }, { status: 409 });
    return NextResponse.json({ error: "Election status could not be updated." }, { status: 500 });
  }
}
