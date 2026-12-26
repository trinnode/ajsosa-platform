import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { verifyAndPromoteContentMedia } from "@/server/media/verify";
import { hasPermission } from "@/server/governance/permissions";
import { createNotifications } from "@/server/notifications/create";

const mediaSchema = z.array(z.object({
  objectKey: z.string().min(1).max(500),
  name: z.string().trim().min(1).max(180),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp", "application/pdf"]),
  fileSize: z.number().int().positive().max(10 * 1024 * 1024),
})).max(8).default([]);

const schema = z.object({
  title: z.string().trim().min(4).max(160),
  slug: z.string().trim().min(3).max(180).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  summary: z.string().trim().max(280).optional(),
  description: z.string().trim().min(20).max(12000),
  audience: z.enum(["PUBLIC", "MEMBERS", "SET"]),
  graduatingSetId: z.string().optional(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime().optional(),
  venue: z.string().trim().max(180).optional(),
  venueAddress: z.string().trim().max(300).optional(),
  registrationRequired: z.boolean().default(true),
  registrationOpensAt: z.string().datetime().optional(),
  registrationClosesAt: z.string().datetime().optional(),
  capacity: z.number().int().positive().max(100000).optional(),
  status: z.enum(["DRAFT", "PUBLISHED"]).default("DRAFT"),
  media: mediaSchema,
}).superRefine((value, ctx) => {
  if (value.audience === "SET" && !value.graduatingSetId) ctx.addIssue({ code: "custom", path: ["graduatingSetId"], message: "Choose a graduating set." });
  if (value.audience !== "SET" && value.graduatingSetId) ctx.addIssue({ code: "custom", path: ["graduatingSetId"], message: "A graduating set is only valid for set events." });
  if (value.endsAt && new Date(value.endsAt) <= new Date(value.startsAt)) ctx.addIssue({ code: "custom", path: ["endsAt"], message: "Event end must be after its start." });
  if (value.registrationOpensAt && new Date(value.registrationOpensAt) >= new Date(value.startsAt)) ctx.addIssue({ code: "custom", path: ["registrationOpensAt"], message: "Registration must open before the event starts." });
  if (value.registrationClosesAt && new Date(value.registrationClosesAt) <= new Date(value.registrationOpensAt || value.startsAt)) ctx.addIssue({ code: "custom", path: ["registrationClosesAt"], message: "Registration must close after it opens." });
  if (value.registrationClosesAt && new Date(value.registrationClosesAt) > new Date(value.startsAt)) ctx.addIssue({ code: "custom", path: ["registrationClosesAt"], message: "Registration must close no later than the event start." });
});

async function hasEventPermissionInTransaction(tx: Prisma.TransactionClient, userId: string, audience: "PUBLIC" | "MEMBERS" | "SET", setId?: string) {
  const scopeType = audience === "SET" ? "SET" : "ASSOCIATION";
  if (audience === "SET" && !setId) return false;
  const assignment = await tx.positionAssignment.findFirst({
    where: { userId, revokedAt: null, startsAt: { lte: new Date() }, AND: [{ OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }] }], OR: [{ scopeType: "ASSOCIATION", scopeId: null }, { scopeType, scopeId: audience === "SET" ? setId : null }], position: { isActive: true, permissions: { some: { permission: { key: { in: ["meetings.manage", "admin.access"] } } } } } },
    select: { id: true },
  });
  return Boolean(assignment);
}

async function canManage(userId: string, audience: "PUBLIC" | "MEMBERS" | "SET", setId?: string) {
  return hasPermission({ userId, permission: "meetings.manage", scopeType: audience === "SET" ? "SET" : "ASSOCIATION", scopeId: audience === "SET" ? setId : null });
}

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  try {
    const [general, assignments] = await Promise.all([
      canManage(session.user.id, "MEMBERS"),
      prisma.positionAssignment.findMany({
        where: { userId: session.user.id, scopeType: "SET", scopeId: { not: null }, revokedAt: null, startsAt: { lte: new Date() }, AND: [{ OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }] }], position: { isActive: true, permissions: { some: { permission: { key: "meetings.manage" } } } } },
        select: { scopeId: true },
      }),
    ]);
    const setIds = [...new Set(assignments.map(item => item.scopeId).filter((id): id is string => Boolean(id)))];
    if (!general && setIds.length === 0) return NextResponse.json({ error: "You do not have permission to manage events." }, { status: 403 });
    const [events, sets] = await Promise.all([
      prisma.associationEvent.findMany({ where: general ? {} : { audience: "SET", graduatingSetId: { in: setIds } }, orderBy: { startsAt: "desc" }, take: 100, include: { graduatingSet: { select: { graduationYear: true } }, _count: { select: { registrations: true } } } }),
      prisma.graduatingSet.findMany({ where: { isActive: true, ...(general ? {} : { id: { in: setIds } }) }, orderBy: { graduationYear: "desc" }, select: { id: true, graduationYear: true } }),
    ]);
    return NextResponse.json({ events, sets, canManageGeneral: general, manageableSetIds: setIds });
  } catch {
    return NextResponse.json({ error: "Events could not be loaded." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Check the event details." }, { status: 400 });
  const data = parsed.data;
  if (!(await canManage(session.user.id, data.audience, data.graduatingSetId))) return NextResponse.json({ error: "You do not have permission for this event audience." }, { status: 403 });
  try {
    const verifiedMedia = await verifyAndPromoteContentMedia(session.user.id, data.media);
    const event = await prisma.$transaction(async tx => {
      if (!(await hasEventPermissionInTransaction(tx, session.user.id, data.audience, data.graduatingSetId))) throw new Error("FORBIDDEN");
      if (data.audience === "SET") {
        const set = await tx.graduatingSet.findFirst({ where: { id: data.graduatingSetId, isActive: true }, select: { id: true } });
        if (!set) throw new Error("SET_UNAVAILABLE");
      }
      const created = await tx.associationEvent.create({
        data: {
          title: data.title, slug: data.slug, summary: data.summary, description: data.description,
          audience: data.audience, graduatingSetId: data.audience === "SET" ? data.graduatingSetId : null,
          startsAt: new Date(data.startsAt), endsAt: data.endsAt ? new Date(data.endsAt) : null,
          venue: data.venue, venueAddress: data.venueAddress, registrationRequired: data.registrationRequired,
          registrationOpensAt: data.registrationOpensAt ? new Date(data.registrationOpensAt) : null,
          registrationClosesAt: data.registrationClosesAt ? new Date(data.registrationClosesAt) : null,
          capacity: data.capacity, media: verifiedMedia as Prisma.InputJsonValue,
          status: data.status, publishedAt: data.status === "PUBLISHED" ? new Date() : null, createdById: session.user.id,
        },
      });
      await tx.auditLog.create({ data: { actorId: session.user.id, action: data.status === "PUBLISHED" ? "EVENT_PUBLISHED" : "EVENT_CREATED", entityType: "AssociationEvent", entityId: created.id, metadata: { audience: created.audience, graduatingSetId: created.graduatingSetId } } });
      if (data.status === "PUBLISHED") {
        const members = await tx.memberProfile.findMany({ where: { status: "ACTIVE", ...(data.audience === "SET" ? { graduatingSetId: data.graduatingSetId ?? "" } : {}) }, select: { userId: true } });
        await createNotifications(tx, members.map(member => member.userId), { type: "MEETING", title: "New event: " + created.title, body: created.summary || "A new association event is available.", href: "/events/" + created.slug, dedupeKey: "event:" + created.id });
      }
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ success: true, event }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "FORBIDDEN") return NextResponse.json({ error: "Your event publishing permission changed. Reload and try again." }, { status: 403 });
    if (error && typeof error === "object" && "code" in error && error.code === "P2034") return NextResponse.json({ error: "Another event action was completed at the same time. Reload and retry." }, { status: 409 });
    if (error instanceof Error && error.message === "SET_UNAVAILABLE") return NextResponse.json({ error: "The selected graduating set is not active." }, { status: 409 });
    if (error instanceof Error && error.message === "INVALID_MEDIA_OWNER") return NextResponse.json({ error: "One or more uploaded files do not belong to your account." }, { status: 400 });
    if (error instanceof Error && error.message === "MEDIA_MISMATCH") return NextResponse.json({ error: "An uploaded file failed storage verification and was quarantined." }, { status: 400 });
    if (error instanceof Error && error.message === "MEDIA_INFECTED") return NextResponse.json({ error: "A file was detected as malicious and moved to private quarantine." }, { status: 422 });
    if (error instanceof Error && ["MALWARE_SCANNER_UNAVAILABLE", "MALWARE_SCANNER_TIMEOUT", "MALWARE_SCANNER_ERROR"].includes(error.message)) return NextResponse.json({ error: "Malware scanning is unavailable. Files cannot be published until the scanner is healthy." }, { status: 503 });
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return NextResponse.json({ error: "An event already uses this URL slug." }, { status: 409 });
    return NextResponse.json({ error: "The event could not be created." }, { status: 500 });
  }
}
