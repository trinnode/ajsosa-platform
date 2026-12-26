import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/server/governance/permissions";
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
});

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  try {
    await requirePermission({ userId: session.user.id, permission: "announcements.manage" });
    const [announcements, sets] = await Promise.all([
      prisma.announcement.findMany({
        take: 100,
        orderBy: [{ updatedAt: "desc" }],
        include: { graduatingSet: { select: { graduationYear: true } } },
      }),
      prisma.graduatingSet.findMany({ where: { isActive: true }, orderBy: { graduationYear: "desc" }, select: { id: true, graduationYear: true } }),
    ]);
    return NextResponse.json({ announcements, sets });
  } catch (error) {
    if (error instanceof Error && error.message === "FORBIDDEN") return NextResponse.json({ error: "You do not have permission to manage announcements." }, { status: 403 });
    return NextResponse.json({ error: "Announcements could not be loaded." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Check the announcement details." }, { status: 400 });
  try {
    await requirePermission({ userId: session.user.id, permission: "announcements.manage" });
    const data = parsed.data;
    if (data.audience === "SET") {
      const set = await prisma.graduatingSet.findUnique({ where: { id: data.graduatingSetId }, select: { id: true } });
      if (!set) return NextResponse.json({ error: "Graduating set not found." }, { status: 404 });
    }
    const announcement = await prisma.$transaction(async (tx) => {
      const created = await tx.announcement.create({
        data: {
          title: data.title,
          slug: data.slug,
          summary: data.summary,
          content: data.content,
          audience: data.audience,
          graduatingSetId: data.audience === "SET" ? data.graduatingSetId : null,
          status: data.status,
          publishedAt: data.status === "PUBLISHED" ? new Date() : null,
          expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
          createdById: session.user.id,
        },
        select: { id: true, title: true, slug: true, summary: true, status: true, audience: true, graduatingSetId: true, publishedAt: true },
      });
      await tx.auditLog.create({ data: {
        actorId: session.user.id,
        action: data.status === "PUBLISHED" ? "ANNOUNCEMENT_PUBLISHED" : "ANNOUNCEMENT_CREATED",
        entityType: "Announcement",
        entityId: created.id,
        metadata: { title: created.title, audience: created.audience, slug: created.slug },
      } });
      if (data.status === "PUBLISHED") {
        const recipients = await tx.memberProfile.findMany({
          where: { status: "ACTIVE", ...(data.audience === "SET" ? { graduatingSetId: data.graduatingSetId ?? "" } : {}) },
          select: { userId: true },
        });
        await createNotifications(tx, recipients.map(member => member.userId), {
          type: "ANNOUNCEMENT",
          title: created.title,
          body: data.summary || "A new association announcement has been published.",
          href: "/portal",
          dedupeKey: "announcement:" + created.id,
        });
      }
      return created;
    });
    return NextResponse.json({ success: true, announcement }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "FORBIDDEN") return NextResponse.json({ error: "You do not have permission to create announcements." }, { status: 403 });
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return NextResponse.json({ error: "An announcement already uses that URL slug." }, { status: 409 });
    return NextResponse.json({ error: "Announcement could not be created." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const parsed = schema.extend({ id: z.string().min(1) }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Check the announcement details." }, { status: 400 });
  try {
    await requirePermission({ userId: session.user.id, permission: "announcements.manage" });
    const data = parsed.data;
    if (data.audience === "SET") {
      const set = await prisma.graduatingSet.findUnique({ where: { id: data.graduatingSetId }, select: { id: true } });
      if (!set) return NextResponse.json({ error: "Graduating set not found." }, { status: 404 });
    }
    const updated = await prisma.$transaction(async (tx) => {
      const current = await tx.announcement.findUnique({ where: { id: data.id }, select: { id: true, status: true, publishedAt: true } });
      if (!current) throw new Error("ANNOUNCEMENT_NOT_FOUND");
      const announcement = await tx.announcement.update({
        where: { id: data.id },
        data: {
          title: data.title,
          slug: data.slug,
          summary: data.summary,
          content: data.content,
          audience: data.audience,
          graduatingSetId: data.audience === "SET" ? data.graduatingSetId : null,
          status: data.status,
          publishedAt: data.status === "PUBLISHED" ? (current.publishedAt ?? new Date()) : current.publishedAt,
          expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
        },
        select: { id: true, title: true, slug: true, summary: true, status: true, audience: true, graduatingSetId: true, publishedAt: true },
      });
      await tx.auditLog.create({ data: {
        actorId: session.user.id,
        action: data.status === "PUBLISHED" ? "ANNOUNCEMENT_PUBLISHED" : data.status === "ARCHIVED" ? "ANNOUNCEMENT_ARCHIVED" : "ANNOUNCEMENT_UPDATED",
        entityType: "Announcement",
        entityId: announcement.id,
        metadata: { previousStatus: current.status, status: announcement.status, audience: announcement.audience },
      } });
      if (data.status === "PUBLISHED" && current.status !== "PUBLISHED") {
        const recipients = await tx.memberProfile.findMany({
          where: { status: "ACTIVE", ...(announcement.audience === "SET" ? { graduatingSetId: announcement.graduatingSetId ?? "" } : {}) },
          select: { userId: true },
        });
        await createNotifications(tx, recipients.map(member => member.userId), {
          type: "ANNOUNCEMENT",
          title: announcement.title,
          body: announcement.summary || "A new association announcement has been published.",
          href: "/portal",
          dedupeKey: "announcement:" + announcement.id,
        });
      }
      return announcement;
    });
    return NextResponse.json({ success: true, announcement: updated });
  } catch (error) {
    if (error instanceof Error && error.message === "FORBIDDEN") return NextResponse.json({ error: "You do not have permission to update announcements." }, { status: 403 });
    if (error instanceof Error && error.message === "ANNOUNCEMENT_NOT_FOUND") return NextResponse.json({ error: "Announcement not found." }, { status: 404 });
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return NextResponse.json({ error: "An announcement already uses that URL slug." }, { status: 409 });
    return NextResponse.json({ error: "Announcement could not be updated." }, { status: 500 });
  }
}
