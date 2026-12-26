import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/server/governance/permissions";
import { closeExpiredElections } from "@/server/elections/close-expired";

const schema = z.object({
  title: z.string().trim().min(5).max(160),
  description: z.string().trim().max(3000).optional(),
  scopeType: z.enum(["ASSOCIATION", "SET"]).default("ASSOCIATION"),
  graduatingSetId: z.string().optional(),
  nominationStartsAt: z.string().datetime().optional(),
  nominationEndsAt: z.string().datetime().optional(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  minimumAttendance: z.number().int().min(0).max(1000).default(0),
  requireDuesCurrent: z.boolean().default(false),
  allowOnlineVoting: z.boolean().default(true),
  allowPhysicalVoting: z.boolean().default(false),
  offices: z.array(z.object({ title: z.string().trim().min(2).max(100) })).min(1).max(20),
}).superRefine((value, ctx) => {
  if (!value.allowOnlineVoting && !value.allowPhysicalVoting) ctx.addIssue({ code: "custom", path: ["allowOnlineVoting"], message: "Enable at least one voting method." });
  if (value.scopeType === "SET" && !value.graduatingSetId) ctx.addIssue({ code: "custom", path: ["graduatingSetId"], message: "Choose the graduating set for this election." });
  if (value.scopeType === "ASSOCIATION" && value.graduatingSetId) ctx.addIssue({ code: "custom", path: ["graduatingSetId"], message: "Association elections cannot be restricted to a graduating set." });
  if (new Date(value.endsAt) <= new Date(value.startsAt)) ctx.addIssue({ code: "custom", path: ["endsAt"], message: "Voting must end after it starts." });
  if (value.nominationStartsAt && value.nominationEndsAt && new Date(value.nominationEndsAt) <= new Date(value.nominationStartsAt)) ctx.addIssue({ code: "custom", path: ["nominationEndsAt"], message: "Nomination closing time must follow its opening time." });
  if (value.nominationStartsAt && new Date(value.nominationStartsAt) >= new Date(value.startsAt)) ctx.addIssue({ code: "custom", path: ["nominationStartsAt"], message: "Nominations must open before voting begins." });
  if (value.nominationEndsAt && new Date(value.nominationEndsAt) > new Date(value.startsAt)) ctx.addIssue({ code: "custom", path: ["nominationEndsAt"], message: "Nominations must close before voting begins." });
  if (new Set(value.offices.map(item => item.title.toLowerCase())).size !== value.offices.length) ctx.addIssue({ code: "custom", path: ["offices"], message: "Election office titles must be unique." });
});

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  try {
    await requirePermission({ userId: session.user.id, permission: "elections.manage" });
    await closeExpiredElections();
    const [elections, sets] = await Promise.all([prisma.election.findMany({
      take: 50,
      orderBy: { createdAt: "desc" },
      include: {
        graduatingSet: { select: { graduationYear: true } },
        offices: {
          orderBy: { title: "asc" },
          include: { candidates: { include: { member: { include: { user: { select: { name: true } } } } } } },
        },
        _count: { select: { participations: true } },
      },
    }), prisma.graduatingSet.findMany({ where: { isActive: true }, orderBy: { graduationYear: "desc" }, select: { id: true, graduationYear: true } })]);
    return NextResponse.json({ sets, elections: elections.map(election => ({
      id: election.id, title: election.title, description: election.description,
      scopeType: election.scopeType, graduatingYear: election.graduatingSet?.graduationYear ?? null,
      status: election.status, nominationStartsAt: election.nominationStartsAt, nominationEndsAt: election.nominationEndsAt,
      startsAt: election.startsAt, endsAt: election.endsAt, minimumAttendance: election.minimumAttendance,
      requireDuesCurrent: election.requireDuesCurrent, allowOnlineVoting: election.allowOnlineVoting, allowPhysicalVoting: election.allowPhysicalVoting, turnout: election._count.participations,
      offices: election.offices.map(office => ({
        id: office.id, title: office.title,
        candidates: office.candidates.map(candidate => ({
          id: candidate.id, memberId: candidate.memberId, name: candidate.member.user.name,
          manifesto: candidate.manifesto, status: candidate.status, createdAt: candidate.createdAt,
        })),
      })),
    })) });
  } catch (error) {
    if (error instanceof Error && error.message === "FORBIDDEN") return NextResponse.json({ error: "You do not have permission to manage elections." }, { status: 403 });
    return NextResponse.json({ error: "Election records could not be loaded." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Check the election details." }, { status: 400 });

  try {
    await requirePermission({ userId: session.user.id, permission: "elections.manage" });
    const data = parsed.data;
    if (data.scopeType === "SET") {
      const set = await prisma.graduatingSet.findUnique({ where: { id: data.graduatingSetId }, select: { id: true, isActive: true } });
      if (!set || !set.isActive) return NextResponse.json({ error: "The selected graduating set is unavailable." }, { status: 404 });
    }
    const election = await prisma.$transaction(async tx => {
      const created = await tx.election.create({
        data: {
          title: data.title, description: data.description, scopeType: data.scopeType,
          graduatingSetId: data.scopeType === "SET" ? data.graduatingSetId : null,
          nominationStartsAt: data.nominationStartsAt ? new Date(data.nominationStartsAt) : null,
          nominationEndsAt: data.nominationEndsAt ? new Date(data.nominationEndsAt) : null,
          startsAt: new Date(data.startsAt), endsAt: new Date(data.endsAt),
          minimumAttendance: data.minimumAttendance, requireDuesCurrent: data.requireDuesCurrent,
          allowOnlineVoting: data.allowOnlineVoting, allowPhysicalVoting: data.allowPhysicalVoting,
          createdById: session.user.id,
          offices: { create: data.offices.map(office => ({ title: office.title, seats: 1 })) },
        },
        select: { id: true, title: true, status: true, startsAt: true, endsAt: true },
      });
      await tx.auditLog.create({ data: {
        actorId: session.user.id, action: "ELECTION_CREATED", entityType: "Election", entityId: created.id,
        metadata: { title: created.title, officeCount: data.offices.length, scopeType: data.scopeType },
      } });
      return created;
    });
    return NextResponse.json({ success: true, election }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "FORBIDDEN") return NextResponse.json({ error: "You do not have permission to create elections." }, { status: 403 });
    return NextResponse.json({ error: "Election could not be created." }, { status: 500 });
  }
}
