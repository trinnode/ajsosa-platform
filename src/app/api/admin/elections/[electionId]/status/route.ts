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
      select: { id: true, title: true, status: true, scopeType: true, graduatingSetId: true },
    });
    if (!election) return NextResponse.json({ error: "Election not found." }, { status: 404 });
    await requirePermission({ userId: session.user.id, permission: "elections.manage", scopeType: election.scopeType, scopeId: election.graduatingSetId });

    const action = parsed.data.action;
    const nextStatus = action === "OPEN_NOMINATIONS" ? "NOMINATIONS"
      : action === "OPEN_VOTING" ? "OPEN"
        : action === "CLOSE" ? "CLOSED" : "CANCELLED";

    const updated = await prisma.$transaction(async tx => {
      const current = await tx.election.findUnique({
        where: { id: election.id },
        select: {
          id: true, title: true, status: true, scopeType: true, graduatingSetId: true,
          startsAt: true, endsAt: true, nominationStartsAt: true, nominationEndsAt: true,
          allowOnlineVoting: true, allowPhysicalVoting: true,
        },
      });
      if (!current || current.status !== election.status) throw new Error("ELECTION_STATE_CHANGED");

      const actorMember = await tx.memberProfile.findUnique({ where: { userId: session.user.id }, select: { id: true } });
      if (actorMember) {
        const conflict = await tx.electionCandidate.findFirst({
          where: { memberId: actorMember.id, status: { in: ["PENDING", "APPROVED"] }, office: { electionId } },
          select: { id: true },
        });
        if (conflict) throw new Error("CANDIDATE_CONFLICT");
      }

      if (action === "OPEN_NOMINATIONS" && current.status !== "DRAFT") throw new Error("ELECTION_STATE_CHANGED");
      if (action === "OPEN_VOTING" && current.status !== "NOMINATIONS") throw new Error("ELECTION_STATE_CHANGED");
      if (action === "CLOSE" && current.status !== "OPEN") throw new Error("ELECTION_STATE_CHANGED");
      if (action === "CANCEL" && ["CLOSED", "CANCELLED"].includes(current.status)) throw new Error("ELECTION_STATE_CHANGED");

      const now = new Date();
      if (action === "OPEN_NOMINATIONS") {
        if (current.nominationStartsAt && now < current.nominationStartsAt) throw new Error("NOMINATIONS_NOT_OPEN");
        if ((current.nominationEndsAt && now >= current.nominationEndsAt) || now >= current.startsAt) throw new Error("NOMINATIONS_CLOSED");
      }
      if (action === "OPEN_VOTING") {
        if (now < current.startsAt || now >= current.endsAt) throw new Error("VOTING_NOT_OPEN");
        if (current.nominationEndsAt && now < current.nominationEndsAt) throw new Error("NOMINATION_PERIOD_ACTIVE");
        const offices = await tx.electionOffice.findMany({
          where: { electionId },
          select: { id: true, title: true },
        });
        const approved = await tx.electionCandidate.groupBy({
          by: ["officeId"],
          where: { officeId: { in: offices.map(office => office.id) }, status: "APPROVED" },
          _count: { _all: true },
        });
        const approvedByOffice = new Map(approved.map(item => [item.officeId, item._count._all]));
        const missing = offices.filter(office => (approvedByOffice.get(office.id) ?? 0) === 0);
        if (missing.length) throw new Error("MISSING_APPROVED_CANDIDATES:" + missing.map(item => item.title).join(", "));
      }
      if (action === "CLOSE" && now < current.endsAt) throw new Error("ELECTION_NOT_EXPIRED");

      const changed = await tx.election.updateMany({
        where: { id: current.id, status: current.status },
        data: { status: nextStatus },
      });
      if (changed.count !== 1) throw new Error("ELECTION_STATE_CHANGED");
      await tx.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "ELECTION_STATUS_CHANGED",
          entityType: "Election",
          entityId: election.id,
          metadata: { previousStatus: current.status, status: nextStatus, action },
        },
      });

      if (nextStatus === "NOMINATIONS" || nextStatus === "OPEN") {
        const recipients = await tx.memberProfile.findMany({
          where: { status: "ACTIVE", ...(current.scopeType === "SET" ? { graduatingSetId: current.graduatingSetId ?? "" } : {}) },
          select: { userId: true },
        });
        const votingEndLabel = new Intl.DateTimeFormat("en-GB", {
          dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos",
        }).format(current.endsAt);
        const votingMessage = current.allowOnlineVoting && current.allowPhysicalVoting
          ? "Voting is now open. You can vote online in your member portal or use a supervised physical ballot."
          : current.allowOnlineVoting
            ? "Voting is now open. Review the candidates and cast your ballot in the member portal."
            : "Voting is now open using supervised physical ballots. Contact an authorised election officer to cast your paper ballot.";
        await createNotifications(tx, recipients.map(member => member.userId), {
          type: "ELECTION",
          title: nextStatus === "NOMINATIONS" ? "Nominations are open: " + current.title : "Voting is open: " + current.title,
          body: nextStatus === "NOMINATIONS"
            ? "Candidate nominations are now being accepted for this election."
            : votingMessage + " Voting closes on " + votingEndLabel + ".",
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
    if (code === "NOMINATIONS_NOT_OPEN") return NextResponse.json({ error: "The configured nomination window has not opened." }, { status: 409 });
    if (code === "NOMINATIONS_CLOSED") return NextResponse.json({ error: "The configured nomination window has closed." }, { status: 409 });
    if (code === "VOTING_NOT_OPEN") return NextResponse.json({ error: "Voting can only open within the configured voting period." }, { status: 409 });
    if (code === "NOMINATION_PERIOD_ACTIVE") return NextResponse.json({ error: "The nomination period must close before voting opens." }, { status: 409 });
    if (code.startsWith("MISSING_APPROVED_CANDIDATES:")) return NextResponse.json({ error: "Approve at least one candidate for every office before voting opens: " + code.slice("MISSING_APPROVED_CANDIDATES:".length) }, { status: 409 });
    if (code === "ELECTION_NOT_EXPIRED") return NextResponse.json({ error: "An election cannot be closed before its scheduled end. Cancel it instead if voting must stop early." }, { status: 409 });
    return NextResponse.json({ error: "Election status could not be updated." }, { status: 500 });
  }
}
