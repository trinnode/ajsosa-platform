import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/server/governance/permissions";
import { createNotifications } from "@/server/notifications/create";
import { verifyAndPromoteContentMedia, type ContentAsset } from "@/server/media/verify";

const schema = z.object({
  title: z.string().trim().min(4).max(160),
  slug: z.string().trim().min(3).max(180).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  summary: z.string().trim().max(280).optional(),
  content: z.string().trim().min(20).max(20000),
  audience: z.enum(["PUBLIC", "MEMBERS", "SET"]).default("MEMBERS"),
  graduatingSetId: z.string().optional(),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).default("DRAFT"),
  expiresAt: z.string().datetime().optional(),
  media: z.array(z.object({ objectKey: z.string().min(1).max(500), name: z.string().trim().min(1).max(180), contentType: z.enum(["image/jpeg", "image/png", "image/webp", "application/pdf"]), fileSize: z.number().int().positive().max(10 * 1024 * 1024) })).max(8).default([]),
}).superRefine((value, ctx) => {
  if (value.audience === "SET" && !value.graduatingSetId) ctx.addIssue({ code: "custom", path: ["graduatingSetId"], message: "Choose a graduating set for a set announcement." });
  if (value.audience !== "SET" && value.graduatingSetId) ctx.addIssue({ code: "custom", path: ["graduatingSetId"], message: "A graduating set is only valid for set announcements." });
  if (value.expiresAt && new Date(value.expiresAt).getTime() <= Date.now()) ctx.addIssue({ code: "custom", path: ["expiresAt"], message: "The expiry date must be in the future." });
});

async function canManageAudience(userId: string, audience: "PUBLIC" | "MEMBERS" | "SET", graduatingSetId?: string | null) {
  if (audience === "SET") {
    if (!graduatingSetId) return false;
    return hasPermission({ userId, permission: "announcements.manage", scopeType: "SET", scopeId: graduatingSetId });
  }
  return hasPermission({ userId, permission: "announcements.manage", scopeType: "ASSOCIATION" });
}


async function hasPublishPermissionInTransaction(
  tx: Prisma.TransactionClient,
  userId: string,
  audience: "PUBLIC" | "MEMBERS" | "SET",
  graduatingSetId?: string | null,
) {
  const now = new Date();
  const scopeType = audience === "SET" ? "SET" : "ASSOCIATION";
  const scopeId = audience === "SET" ? graduatingSetId : null;
  if (audience === "SET" && !scopeId) return false;
  const assignment = await tx.positionAssignment.findFirst({
    where: {
      userId,
      revokedAt: null,
      startsAt: { lte: now },
      AND: [{ OR: [{ endsAt: null }, { endsAt: { gt: now } }] }],
      OR: [{ scopeType: "ASSOCIATION", scopeId: null }, { scopeType, scopeId }],
      position: { isActive: true, permissions: { some: { permission: { key: { in: ["announcements.manage", "admin.access"] } } } } },
    },
    select: { id: true },
  });
  return Boolean(assignment);
}

async function getAnnouncementAccess(userId: string) {
  const [canManageGeneral, assignments] = await Promise.all([
    canManageAudience(userId, "MEMBERS"),
    prisma.positionAssignment.findMany({
      where: {
        userId, scopeType: "SET", scopeId: { not: null }, revokedAt: null,
        startsAt: { lte: new Date() },
        AND: [{ OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }] }],
        position: { isActive: true, permissions: { some: { permission: { key: "announcements.manage" } } } },
      },
      select: { scopeId: true },
    }),
  ]);
  const setIds = [...new Set(assignments.map(item => item.scopeId).filter((id): id is string => Boolean(id)))];
  return { canManageGeneral, setIds };
}

function denied() {
  return NextResponse.json({ error: "Your active officer appointment does not permit publishing to this audience." }, { status: 403 });
}

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  try {
    const access = await getAnnouncementAccess(session.user.id);
    if (!access.canManageGeneral && access.setIds.length === 0) return denied();
    const [announcements, sets] = await Promise.all([
      prisma.announcement.findMany({
        where: access.canManageGeneral ? {} : { audience: "SET", graduatingSetId: { in: access.setIds } },
        take: 100,
        orderBy: [{ updatedAt: "desc" }],
        include: { graduatingSet: { select: { graduationYear: true } } },
      }),
      prisma.graduatingSet.findMany({
        where: { isActive: true, ...(access.canManageGeneral ? {} : { id: { in: access.setIds } }) },
        orderBy: { graduationYear: "desc" },
        select: { id: true, graduationYear: true },
      }),
    ]);
    return NextResponse.json({ announcements, sets, canManageGeneral: access.canManageGeneral, manageableSetIds: access.setIds });
  } catch {
    return NextResponse.json({ error: "Announcements could not be loaded." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Check the announcement details." }, { status: 400 });
  const data = parsed.data;
  try {
    if (!(await canManageAudience(session.user.id, data.audience, data.graduatingSetId))) return denied();
    const verifiedMedia = await verifyAndPromoteContentMedia(session.user.id, data.media);
    if (data.audience === "SET") {
      const set = await prisma.graduatingSet.findFirst({ where: { id: data.graduatingSetId, isActive: true }, select: { id: true } });
      if (!set) return NextResponse.json({ error: "The selected graduating set is unavailable or archived." }, { status: 404 });
    }
    const announcement = await prisma.$transaction(async (tx) => {
      if (!(await hasPublishPermissionInTransaction(tx, session.user.id, data.audience, data.graduatingSetId))) throw new Error("FORBIDDEN");
      if (data.audience === "SET") {
        const set = await tx.graduatingSet.findUnique({ where: { id: data.graduatingSetId }, select: { id: true, isActive: true } });
        if (!set || (!set.isActive && data.status === "PUBLISHED")) throw new Error("SET_UNAVAILABLE");
      }
      const created = await tx.announcement.create({
        data: {
          title: data.title, slug: data.slug, summary: data.summary, content: data.content,
          audience: data.audience, graduatingSetId: data.audience === "SET" ? data.graduatingSetId : null,
          status: data.status, publishedAt: data.status === "PUBLISHED" ? new Date() : null,
          expiresAt: data.expiresAt ? new Date(data.expiresAt) : null, media: verifiedMedia as Prisma.InputJsonValue, createdById: session.user.id,
        },
        select: { id: true, title: true, slug: true, summary: true, status: true, audience: true, graduatingSetId: true, publishedAt: true, updatedAt: true },
      });
      await tx.auditLog.create({ data: {
        actorId: session.user.id, action: data.status === "PUBLISHED" ? "ANNOUNCEMENT_PUBLISHED" : "ANNOUNCEMENT_CREATED",
        entityType: "Announcement", entityId: created.id,
        metadata: { title: created.title, audience: created.audience, graduatingSetId: created.graduatingSetId, slug: created.slug },
      } });
      if (data.status === "PUBLISHED" && data.audience !== "PUBLIC") {
        const recipients = await tx.memberProfile.findMany({
          where: { status: "ACTIVE", ...(data.audience === "SET" ? { graduatingSetId: data.graduatingSetId ?? "" } : {}) },
          select: { userId: true },
        });
        await createNotifications(tx, recipients.map(member => member.userId), {
          type: "ANNOUNCEMENT", title: created.title,
          body: created.summary || "A new association announcement has been published.",
          href: "/portal", dedupeKey: "announcement:" + created.id,
        });
      }
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ success: true, announcement }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "INVALID_MEDIA_OWNER") return NextResponse.json({ error: "One or more uploaded files do not belong to your account." }, { status: 400 });
    if (error instanceof Error && error.message === "MEDIA_MISMATCH") return NextResponse.json({ error: "An uploaded file failed storage verification and was quarantined." }, { status: 400 });
    if (error instanceof Error && error.message === "MEDIA_INFECTED") return NextResponse.json({ error: "A file was detected as malicious and moved to private quarantine." }, { status: 422 });
    if (error instanceof Error && ["MALWARE_SCANNER_UNAVAILABLE", "MALWARE_SCANNER_TIMEOUT", "MALWARE_SCANNER_ERROR"].includes(error.message)) return NextResponse.json({ error: "Malware scanning is unavailable. Files cannot be published until the scanner is healthy." }, { status: 503 });
    if (error instanceof Error && error.message === "FORBIDDEN") return denied();
    if (error && typeof error === "object" && "code" in error && error.code === "P2034") return NextResponse.json({ error: "Another update happened at the same time. Reload and try again." }, { status: 409 });
    if (error instanceof Error && error.message === "SET_UNAVAILABLE") return NextResponse.json({ error: "The selected graduating set is unavailable or archived." }, { status: 404 });
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return NextResponse.json({ error: "An announcement already uses that URL slug." }, { status: 409 });
    return NextResponse.json({ error: "Announcement could not be created." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const parsed = schema.extend({ id: z.string().min(1), expectedUpdatedAt: z.string().datetime() }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Check the announcement details." }, { status: 400 });
  const data = parsed.data;
  try {
    const current = await prisma.announcement.findUnique({
      where: { id: data.id },
      select: { id: true, status: true, audience: true, graduatingSetId: true, publishedAt: true, updatedAt: true, media: true },
    });
    if (!current) return NextResponse.json({ error: "Announcement not found." }, { status: 404 });
    if (current.updatedAt.getTime() !== new Date(data.expectedUpdatedAt).getTime()) return NextResponse.json({ error: "This announcement changed after you opened it. Reload and review the latest version before saving." }, { status: 409 });
    const previouslyAttached = Array.isArray(current.media) ? current.media as unknown as ContentAsset[] : [];
    const verifiedMedia = await verifyAndPromoteContentMedia(session.user.id, data.media, previouslyAttached);
    if (!(await canManageAudience(session.user.id, current.audience, current.graduatingSetId))) return denied();
    if (!(await canManageAudience(session.user.id, data.audience, data.graduatingSetId))) return denied();
    const updated = await prisma.$transaction(async (tx) => {
      if (!(await hasPublishPermissionInTransaction(tx, session.user.id, current.audience, current.graduatingSetId))) throw new Error("FORBIDDEN");
      if (!(await hasPublishPermissionInTransaction(tx, session.user.id, data.audience, data.graduatingSetId))) throw new Error("FORBIDDEN");
      if (data.audience === "SET") {
        const set = await tx.graduatingSet.findUnique({ where: { id: data.graduatingSetId }, select: { id: true, isActive: true } });
        if (!set || (!set.isActive && data.status === "PUBLISHED")) throw new Error("SET_UNAVAILABLE");
      }
      const changed = await tx.announcement.updateMany({
        where: { id: data.id, status: current.status, updatedAt: new Date(data.expectedUpdatedAt) },
        data: {
          title: data.title, slug: data.slug, summary: data.summary, content: data.content,
          audience: data.audience, graduatingSetId: data.audience === "SET" ? data.graduatingSetId : null,
          status: data.status, publishedAt: data.status === "PUBLISHED" ? (current.publishedAt ?? new Date()) : current.publishedAt,
          expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
          media: verifiedMedia as Prisma.InputJsonValue,
        },
      });
      if (changed.count !== 1) throw new Error("ANNOUNCEMENT_CONFLICT");
      const announcement = await tx.announcement.findUniqueOrThrow({
        where: { id: data.id },
        select: { id: true, title: true, slug: true, summary: true, status: true, audience: true, graduatingSetId: true, publishedAt: true, updatedAt: true },
      });
      await tx.auditLog.create({ data: {
        actorId: session.user.id,
        action: data.status === "PUBLISHED" ? "ANNOUNCEMENT_PUBLISHED" : data.status === "ARCHIVED" ? "ANNOUNCEMENT_ARCHIVED" : "ANNOUNCEMENT_UPDATED",
        entityType: "Announcement", entityId: announcement.id,
        metadata: { previousStatus: current.status, status: announcement.status, audience: announcement.audience, graduatingSetId: announcement.graduatingSetId },
      } });
      const audienceChanged = current.audience !== announcement.audience || current.graduatingSetId !== announcement.graduatingSetId;
      if (data.status === "PUBLISHED" && announcement.audience !== "PUBLIC" && (current.status !== "PUBLISHED" || audienceChanged)) {
        const recipients = await tx.memberProfile.findMany({
          where: { status: "ACTIVE", ...(announcement.audience === "SET" ? { graduatingSetId: announcement.graduatingSetId ?? "" } : {}) },
          select: { userId: true },
        });
        await createNotifications(tx, recipients.map(member => member.userId), {
          type: "ANNOUNCEMENT", title: announcement.title,
          body: announcement.summary || "A new association announcement has been published.",
          href: "/portal",
          dedupeKey: "announcement:" + announcement.id + ":" + announcement.audience + ":" + (announcement.graduatingSetId || "all") + ":" + announcement.updatedAt.getTime(),
        });
      }
      return announcement;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ success: true, announcement: updated });
  } catch (error) {
    if (error instanceof Error && error.message === "INVALID_MEDIA_OWNER") return NextResponse.json({ error: "One or more uploaded files do not belong to your account." }, { status: 400 });
    if (error instanceof Error && error.message === "MEDIA_MISMATCH") return NextResponse.json({ error: "An uploaded file failed storage verification and was quarantined." }, { status: 400 });
    if (error instanceof Error && error.message === "MEDIA_INFECTED") return NextResponse.json({ error: "A file was detected as malicious and moved to private quarantine." }, { status: 422 });
    if (error instanceof Error && ["MALWARE_SCANNER_UNAVAILABLE", "MALWARE_SCANNER_TIMEOUT", "MALWARE_SCANNER_ERROR"].includes(error.message)) return NextResponse.json({ error: "Malware scanning is unavailable. Files cannot be published until the scanner is healthy." }, { status: 503 });
    if (error instanceof Error && error.message === "FORBIDDEN") return denied();
    if (error instanceof Error && error.message === "SET_UNAVAILABLE") return NextResponse.json({ error: "The selected graduating set is unavailable or archived." }, { status: 404 });
    if (error && typeof error === "object" && "code" in error && error.code === "P2034") return NextResponse.json({ error: "Another update happened at the same time. Reload and try again." }, { status: 409 });
    if (error instanceof Error && error.message === "ANNOUNCEMENT_CONFLICT") return NextResponse.json({ error: "This announcement was changed by another officer. Reload the list and review the latest version." }, { status: 409 });
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return NextResponse.json({ error: "An announcement already uses that URL slug." }, { status: 409 });
    return NextResponse.json({ error: "Announcement could not be updated." }, { status: 500 });
  }
}
