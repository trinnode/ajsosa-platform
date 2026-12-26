import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission, requirePermission } from "@/server/governance/permissions";
import { createNotifications } from "@/server/notifications/create";

const schema = z.object({
  title: z.string().trim().min(4).max(160),
  slug: z.string().trim().min(3).max(180).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  summary: z.string().trim().max(280).optional(),
  content: z.string().trim().min(20).max(20000),
  audience: z.enum(["PUBLIC", "MEMBERS", "SET"]).default("MEMBERS"),
  graduatingSetId: z.string().optional(),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).default("DRAFT"),
  expiresAt: z.string().datetime().optional(),
}).superRefine((value, ctx) => {
  if (value.audience === "SET" && !value.graduatingSetId) ctx.addIssue({ code: "custom", path: ["graduatingSetId"], message: "Choose a graduating set for a set announcement." });
  if (value.audience !== "SET" && value.graduatingSetId) ctx.addIssue({ code: "custom", path: ["graduatingSetId"], message: "A graduating set is only valid for set announcements." });
  if (value.expiresAt && new Date(value.expiresAt).getTime() <= Date.now()) ctx.addIssue({ code: "custom", path: ["expiresAt"], message: "The expiry date must be in the future." });
});

async function requireAnnouncementScope(userId: string, audience: "PUBLIC" | "MEMBERS" | "SET", graduatingSetId?: string | null) {
  if (audience === "SET") {
    if (!graduatingSetId) throw new Error("SET_REQUIRED");
    await requirePermission({ userId, permission: "announcements.manage", scopeType: "SET", scopeId: graduatingSetId });
    return;
  }
  await requirePermission({ userId, permission: "announcements.manage", scopeType: "ASSOCIATION" });
}

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  try {
    const associationAccess = await hasPermission({ userId: session.user.id, permission: "announcements.manage", scopeType: "ASSOCIATION" });
    const sets = await prisma.graduatingSet.findMany({
      where: { isActive: true },
      orderBy: { graduationYear: "desc" },
      select: { id: true, graduationYear: true },
    });
    const permittedSets = associationAccess ? sets : await Promise.all(sets.map(async set => ({
      ...set,
      permitted: await hasPermission({ userId: session.user.id, permission: "announcements.manage", scopeType: "SET", scopeId: set.id }),
    }))).then(items => items.filter(set => set.permitted));
    const setIds = permittedSets.map(set => set.id);
    if (!associationAccess && !setIds.length) return NextResponse.json({ error: "You do not have permission to manage announcements." }, { status: 403 });
    const announcements = await prisma.announcement.findMany({
      where: associationAccess ? {} : { audience: "SET", graduatingSetId: { in: setIds } },
      take: 100,
      orderBy: [{ updatedAt: "desc" }],
      include: { graduatingSet: { select: { graduationYear: true } } },
    });
    return NextResponse.json({ announcements, sets: permittedSets.map(({ id, graduationYear }) => ({ id, graduationYear })), canManageAssociation: associationAccess });
  } catch {
    return NextResponse.json({ error: "Announcements could not be loaded." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Check the announcement details." }, { status: 400 });
  try {
    const data = parsed.data;
    await requireAnnouncementScope(session.user.id, data.audience, data.graduatingSetId);
    if (data.audience === "SET") {
      const set = await prisma.graduatingSet.findUnique({ where: { id: data.graduatingSetId }, select: { id: true, isActive: true } });
      if (!set || !set.isActive) return NextResponse.json({ error: "The selected graduating set is unavailable." }, { status: 404 });
    }
    const announcement = await prisma.$transaction(async tx => {
      const created = await tx.announcement.create({
        data: {
          title: data.title, slug: data.slug, summary: data.summary, content: data.content,
          audience: data.audience, graduatingSetId: data.audience === "SET" ? data.graduatingSetId : null,
          status: data.status, publishedAt: data.status === "PUBLISHED" ? new Date() : null,
          expiresAt: data.expiresAt ? new Date(data.expiresAt) : null, createdById: session.user.id,
        },
        select: { id: true, title: true, slug: true, summary: true, status: true, audience: true, graduatingSetId: true, publishedAt: true },
      });
      await tx.auditLog.create({ data: {
        actorId: session.user.id, action: data.status === "PUBLISHED" ? "ANNOUNCEMENT_PUBLISHED" : "ANNOUNCEMENT_CREATED",
        entityType: "Announcement", entityId: created.id,
        metadata: { title: created.title, audience: created.audience, graduatingSetId: created.graduatingSetId, slug: created.slug },
      } });
      if (data.status === "PUBLISHED" && data.audience !== "PUBLIC") {
        const recipients = await tx.memberProfile.findMany({
          where: { status: "ACTIVE", ...(data.audience === "SET" ? { graduatingSetId: data.graduatingSetId! } : {}) },
          select: { userId: true },
        });
        await createNotifications(tx, recipients.map(member => member.userId), {
          type: "ANNOUNCEMENT", title: created.title,
          body: data.summary || "A new association announcement has been published.",
          href: "/portal", dedupeKey: "announcement:" + created.id,
        });
      }
      return created;
    });
    return NextResponse.json({ success: true, announcement }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "FORBIDDEN") return NextResponse.json({ error: "You do not have permission to publish to this audience or graduating set." }, { status: 403 });
    if (error instanceof Error && error.message === "SET_REQUIRED") return NextResponse.json({ error: "Choose a graduating set." }, { status: 400 });
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return NextResponse.json({ error: "An announcement already uses that URL slug." }, { status: 409 });
    return NextResponse.json({ error: "Announcement could not be created." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const parsed = schema.extend({ id: z.string().min(1), expectedUpdatedAt: z.string().datetime() }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Check the announcement details." }, { status: 400 });
  try {
    const data = parsed.data;
    const updated = await prisma.$transaction(async tx => {
      const current = await tx.announcement.findUnique({
        where: { id: data.id },
        select: { id: true, status: true, publishedAt: true, updatedAt: true, audience: true, graduatingSetId: true },
      });
      if (!current) throw new Error("ANNOUNCEMENT_NOT_FOUND");
      if (current.updatedAt.getTime() !== new Date(data.expectedUpdatedAt).getTime()) throw new Error("ANNOUNCEMENT_CONFLICT");
      await requireAnnouncementScope(session.user.id, current.audience, current.graduatingSetId);
      await requireAnnouncementScope(session.user.id, data.audience, data.graduatingSetId);
      if (data.audience === "SET") {
        const set = await tx.graduatingSet.findUnique({ where: { id: data.graduatingSetId }, select: { id: true, isActive: true } });
        if (!set || !set.isActive) throw new Error("SET_NOT_FOUND");
      }
      const write = await tx.announcement.updateMany({
        where: { id: data.id, updatedAt: new Date(data.expectedUpdatedAt) },
        data: {
          title: data.title, slug: data.slug, summary: data.summary, content: data.content,
          audience: data.audience, graduatingSetId: data.audience === "SET" ? data.graduatingSetId : null,
          status: data.status,
          publishedAt: data.status === "PUBLISHED" ? (current.publishedAt ?? new Date()) : current.publishedAt,
          expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
        },
      });
      if (!write.count) throw new Error("ANNOUNCEMENT_CONFLICT");
      const announcement = await tx.announcement.findUniqueOrThrow({
        where: { id: data.id },
        select: { id: true, title: true, slug: true, summary: true, status: true, audience: true, graduatingSetId: true, publishedAt: true },
      });
      await tx.auditLog.create({ data: {
        actorId: session.user.id,
        action: data.status === "PUBLISHED" ? "ANNOUNCEMENT_PUBLISHED" : data.status === "ARCHIVED" ? "ANNOUNCEMENT_ARCHIVED" : "ANNOUNCEMENT_UPDATED",
        entityType: "Announcement", entityId: announcement.id,
        metadata: { previousStatus: current.status, status: announcement.status, audience: announcement.audience, graduatingSetId: announcement.graduatingSetId },
      } });
      if (data.status === "PUBLISHED" && (current.status !== "PUBLISHED" || current.audience !== data.audience || current.graduatingSetId !== announcement.graduatingSetId) && data.audience !== "PUBLIC") {
        const recipients = await tx.memberProfile.findMany({
          where: { status: "ACTIVE", ...(announcement.audience === "SET" ? { graduatingSetId: announcement.graduatingSetId! } : {}) },
          select: { userId: true },
        });
        await createNotifications(tx, recipients.map(member => member.userId), {
          type: "ANNOUNCEMENT", title: announcement.title,
          body: announcement.summary || "A new association announcement has been published.",
          href: "/portal", dedupeKey: "announcement:" + announcement.id,
        });
      }
      return announcement;
    }, { isolationLevel: "Serializable" });
    return NextResponse.json({ success: true, announcement: updated });
  } catch (error) {
    if (error instanceof Error && error.message === "FORBIDDEN") return NextResponse.json({ error: "You do not have permission to manage this announcement or its target audience." }, { status: 403 });
    if (error instanceof Error && error.message === "ANNOUNCEMENT_NOT_FOUND") return NextResponse.json({ error: "Announcement not found." }, { status: 404 });
    if (error instanceof Error && error.message === "ANNOUNCEMENT_CONFLICT") return NextResponse.json({ error: "This announcement changed while you were editing it. Reload it and try again." }, { status: 409 });
    if (error instanceof Error && error.message === "SET_NOT_FOUND") return NextResponse.json({ error: "The selected graduating set is unavailable." }, { status: 404 });
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return NextResponse.json({ error: "An announcement already uses that URL slug." }, { status: 409 });
    if (error && typeof error === "object" && "code" in error && error.code === "P2034") return NextResponse.json({ error: "Another update happened at the same time. Reload and try again." }, { status: 409 });
    return NextResponse.json({ error: "Announcement could not be updated." }, { status: 500 });
  }
}
