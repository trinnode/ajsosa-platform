import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/server/governance/permissions";
import { verifyAndPromoteContentMedia, type ContentAsset } from "@/server/media/verify";
import { createNotifications } from "@/server/notifications/create";

const mediaSchema = z.array(z.object({
  objectKey: z.string().min(1).max(500),
  name: z.string().trim().min(1).max(180),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp", "application/pdf"]),
  fileSize: z.number().int().positive().max(10 * 1024 * 1024),
})).max(8);

const updateSchema = z.object({
  expectedUpdatedAt: z.string().datetime(),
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
  registrationRequired: z.boolean(),
  registrationOpensAt: z.string().datetime().optional(),
  registrationClosesAt: z.string().datetime().optional(),
  capacity: z.number().int().positive().max(100000).optional(),
  status: z.enum(["DRAFT", "PUBLISHED"]),
  media: mediaSchema,
}).superRefine((value, ctx) => {
  if (value.audience === "SET" && !value.graduatingSetId) ctx.addIssue({ code: "custom", path: ["graduatingSetId"], message: "Choose a graduating set." });
  if (value.audience !== "SET" && value.graduatingSetId) ctx.addIssue({ code: "custom", path: ["graduatingSetId"], message: "A graduating set is only valid for set events." });
  if (value.endsAt && new Date(value.endsAt) <= new Date(value.startsAt)) ctx.addIssue({ code: "custom", path: ["endsAt"], message: "Event end must be after its start." });
  if (value.registrationOpensAt && new Date(value.registrationOpensAt) >= new Date(value.startsAt)) ctx.addIssue({ code: "custom", path: ["registrationOpensAt"], message: "Registration must open before the event starts." });
  if (value.registrationClosesAt && new Date(value.registrationClosesAt) <= new Date(value.registrationOpensAt || value.startsAt)) ctx.addIssue({ code: "custom", path: ["registrationClosesAt"], message: "Registration must close after it opens." });
  if (value.registrationClosesAt && new Date(value.registrationClosesAt) > new Date(value.startsAt)) ctx.addIssue({ code: "custom", path: ["registrationClosesAt"], message: "Registration must close no later than the event start." });
});

const cancelSchema = z.object({ action: z.literal("cancel"), expectedUpdatedAt: z.string().datetime() });

async function hasEventPermission(userId: string, audience: "PUBLIC" | "MEMBERS" | "SET", setId?: string | null) {
  return hasPermission({
    userId,
    permission: "meetings.manage",
    scopeType: audience === "SET" ? "SET" : "ASSOCIATION",
    scopeId: audience === "SET" ? setId : null,
  });
}

async function hasEventPermissionInTransaction(tx: Prisma.TransactionClient, userId: string, audience: "PUBLIC" | "MEMBERS" | "SET", setId?: string | null) {
  const scopeType = audience === "SET" ? "SET" : "ASSOCIATION";
  if (audience === "SET" && !setId) return false;
  const now = new Date();
  const assignment = await tx.positionAssignment.findFirst({
    where: {
      userId, revokedAt: null, startsAt: { lte: now },
      AND: [{ OR: [{ endsAt: null }, { endsAt: { gt: now } }] }],
      OR: [{ scopeType: "ASSOCIATION", scopeId: null }, { scopeType, scopeId: audience === "SET" ? setId : null }],
      position: { isActive: true, permissions: { some: { permission: { key: { in: ["meetings.manage", "admin.access"] } } } } },
    },
    select: { id: true },
  });
  return Boolean(assignment);
}

function mediaFromJson(value: Prisma.JsonValue | null): ContentAsset[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is Prisma.JsonObject =>
    Boolean(item) && typeof item === "object" && !Array.isArray(item) &&
    typeof item.objectKey === "string" && typeof item.name === "string" &&
    typeof item.contentType === "string" && typeof item.fileSize === "number"
  ).map(item => ({
    objectKey: String(item.objectKey), name: String(item.name),
    contentType: item.contentType as ContentAsset["contentType"], fileSize: Number(item.fileSize),
  }));
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const cancel = cancelSchema.safeParse(body);

  try {
    const current = await prisma.associationEvent.findUnique({ where: { id } });
    if (!current) return NextResponse.json({ error: "Event not found." }, { status: 404 });
    if (!(await hasEventPermission(session.user.id, current.audience, current.graduatingSetId))) {
      return NextResponse.json({ error: "You do not have permission to manage this event." }, { status: 403 });
    }

    if (cancel.success) {
      if (current.status === "COMPLETED" || current.status === "CANCELLED") {
        return NextResponse.json({ error: "This event can no longer be cancelled." }, { status: 409 });
      }
      if (current.updatedAt.getTime() !== new Date(cancel.data.expectedUpdatedAt).getTime()) {
        return NextResponse.json({ error: "This event changed after you opened it. Reload before cancelling." }, { status: 409 });
      }
      await prisma.$transaction(async tx => {
        if (!(await hasEventPermissionInTransaction(tx, session.user.id, current.audience, current.graduatingSetId))) throw new Error("FORBIDDEN");
        const changed = await tx.associationEvent.updateMany({
          where: { id, updatedAt: new Date(cancel.data.expectedUpdatedAt), status: { notIn: ["CANCELLED", "COMPLETED"] } },
          data: { status: "CANCELLED" },
        });
        if (changed.count !== 1) throw new Error("EVENT_CONFLICT");
        const registrations = await tx.eventRegistration.findMany({
          where: { eventId: id, status: { in: ["CONFIRMED", "WAITLISTED"] } },
          select: { member: { select: { userId: true } } },
        });
        await createNotifications(tx, registrations.map(item => item.member.userId), {
          type: "MEETING", title: "Event cancelled: " + current.title,
          body: "This event has been cancelled by the association.",
          href: "/events/" + current.slug,
          dedupeKey: "event-cancelled:" + id + ":" + current.updatedAt.getTime(),
        });
        await tx.auditLog.create({
          data: { actorId: session.user.id, action: "EVENT_CANCELLED", entityType: "AssociationEvent", entityId: id, metadata: { title: current.title, audience: current.audience, graduatingSetId: current.graduatingSetId } },
        });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return NextResponse.json({ success: true, status: "CANCELLED" });
    }

    if (current.status === "CANCELLED" || current.status === "COMPLETED") return NextResponse.json({ error: "Cancelled or completed events cannot be edited." }, { status: 409 });
    if (current.status === "PUBLISHED" && body?.status === "DRAFT") return NextResponse.json({ error: "A published event cannot be reverted to draft. Cancel it instead so registrants are notified." }, { status: 409 });

    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Check the event details." }, { status: 400 });
    const data = parsed.data;
    if (current.updatedAt.getTime() !== new Date(data.expectedUpdatedAt).getTime()) {
      return NextResponse.json({ error: "This event changed after you opened it. Reload and review the latest version before saving." }, { status: 409 });
    }
    if (!(await hasEventPermission(session.user.id, data.audience, data.graduatingSetId))) {
      return NextResponse.json({ error: "You do not have permission for the destination event audience." }, { status: 403 });
    }

    const previouslyAttached = mediaFromJson(current.media);
    const verifiedMedia = await verifyAndPromoteContentMedia(session.user.id, data.media, previouslyAttached);
    const updated = await prisma.$transaction(async tx => {
      if (!(await hasEventPermissionInTransaction(tx, session.user.id, current.audience, current.graduatingSetId)) ||
          !(await hasEventPermissionInTransaction(tx, session.user.id, data.audience, data.graduatingSetId))) throw new Error("FORBIDDEN");
      if (data.audience === "SET") {
        const set = await tx.graduatingSet.findFirst({ where: { id: data.graduatingSetId, isActive: true }, select: { id: true } });
        if (!set) throw new Error("SET_UNAVAILABLE");
      }
      const audienceChanged = current.audience !== data.audience || current.graduatingSetId !== (data.audience === "SET" ? data.graduatingSetId : null);
      if (audienceChanged) {
        const activeRegistrations = await tx.eventRegistration.count({ where: { eventId: id, status: { in: ["CONFIRMED", "WAITLISTED"] } } });
        if (activeRegistrations > 0) throw new Error("EVENT_AUDIENCE_LOCKED");
      }
      if (data.capacity !== undefined) {
        const confirmed = await tx.eventRegistration.count({ where: { eventId: id, status: "CONFIRMED" } });
        if (data.capacity < confirmed) throw new Error("CAPACITY_BELOW_CONFIRMED");
      }
      const changed = await tx.associationEvent.updateMany({
        where: { id, updatedAt: new Date(data.expectedUpdatedAt) },
        data: {
          title: data.title, slug: data.slug, summary: data.summary, description: data.description,
          audience: data.audience, graduatingSetId: data.audience === "SET" ? data.graduatingSetId : null,
          startsAt: new Date(data.startsAt), endsAt: data.endsAt ? new Date(data.endsAt) : null,
          venue: data.venue, venueAddress: data.venueAddress, registrationRequired: data.registrationRequired,
          registrationOpensAt: data.registrationOpensAt ? new Date(data.registrationOpensAt) : null,
          registrationClosesAt: data.registrationClosesAt ? new Date(data.registrationClosesAt) : null,
          capacity: data.capacity, media: verifiedMedia as Prisma.InputJsonValue,
          status: data.status, publishedAt: data.status === "PUBLISHED" ? (current.publishedAt ?? new Date()) : current.publishedAt,
        },
      });
      if (changed.count !== 1) throw new Error("EVENT_CONFLICT");
      const event = await tx.associationEvent.findUniqueOrThrow({ where: { id } });
      const audienceChanged = current.audience !== event.audience || current.graduatingSetId !== event.graduatingSetId;
      const materialDetailsChanged = current.title !== event.title ||
        current.startsAt.getTime() !== event.startsAt.getTime() ||
        current.endsAt?.getTime() !== event.endsAt?.getTime() ||
        current.venue !== event.venue || current.venueAddress !== event.venueAddress;
      await tx.auditLog.create({
        data: { actorId: session.user.id, action: event.status === "PUBLISHED" ? "EVENT_UPDATED" : "EVENT_UPDATED", entityType: "AssociationEvent", entityId: id, metadata: { previousStatus: current.status, status: event.status, previousAudience: current.audience, audience: event.audience, graduatingSetId: event.graduatingSetId } },
      });
      if (event.status === "PUBLISHED" && (current.status !== "PUBLISHED" || audienceChanged)) {
        const recipients = await tx.memberProfile.findMany({
          where: { status: "ACTIVE", ...(event.audience === "SET" ? { graduatingSetId: event.graduatingSetId ?? "" } : {}) },
          select: { userId: true },
        });
        await createNotifications(tx, recipients.map(member => member.userId), {
          type: "MEETING", title: "Event update: " + event.title,
          body: event.summary || "An association event is available.",
          href: "/events/" + event.slug,
          dedupeKey: "event-update:" + id + ":" + event.audience + ":" + (event.graduatingSetId || "all") + ":" + event.updatedAt.getTime(),
        });
      } else if (event.status === "PUBLISHED" && materialDetailsChanged) {
        const registrants = await tx.eventRegistration.findMany({
          where: { eventId: id, status: { in: ["CONFIRMED", "WAITLISTED"] } },
          select: { member: { select: { userId: true } } },
        });
        await createNotifications(tx, registrants.map(item => item.member.userId), {
          type: "MEETING", title: "Event details changed: " + event.title,
          body: "The event date, time, venue or title has changed. Review the updated details before attending.",
          href: "/events/" + event.slug,
          dedupeKey: "event-details:" + id + ":" + event.updatedAt.getTime(),
        });
      }
      return event;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ success: true, event: updated });
  } catch (error) {
    if (error instanceof Error && error.message === "FORBIDDEN") return NextResponse.json({ error: "Your event management permission changed. Reload and try again." }, { status: 403 });
    if (error && typeof error === "object" && "code" in error && error.code === "P2034") return NextResponse.json({ error: "Another event action was completed at the same time. Reload the event and retry." }, { status: 409 });
    if (error instanceof Error && error.message === "EVENT_CONFLICT") return NextResponse.json({ error: "This event was changed by another officer. Reload and review the latest version." }, { status: 409 });
    if (error instanceof Error && error.message === "SET_UNAVAILABLE") return NextResponse.json({ error: "The selected graduating set is not active." }, { status: 409 });
    if (error instanceof Error && error.message === "CAPACITY_BELOW_CONFIRMED") return NextResponse.json({ error: "Capacity cannot be lower than the number of confirmed registrations." }, { status: 409 });
    if (error instanceof Error && error.message === "EVENT_AUDIENCE_LOCKED") return NextResponse.json({ error: "The event audience cannot be changed after members have registered. Create a separate event for the new audience." }, { status: 409 });
    if (error instanceof Error && error.message === "INVALID_MEDIA_OWNER") return NextResponse.json({ error: "One or more uploaded files do not belong to your account." }, { status: 400 });
    if (error instanceof Error && error.message === "MEDIA_MISMATCH") return NextResponse.json({ error: "An uploaded file failed storage verification and was quarantined." }, { status: 400 });
    if (error instanceof Error && error.message === "MEDIA_INFECTED") return NextResponse.json({ error: "A file was detected as malicious and moved to private quarantine." }, { status: 422 });
    if (error instanceof Error && ["MALWARE_SCANNER_UNAVAILABLE", "MALWARE_SCANNER_TIMEOUT", "MALWARE_SCANNER_ERROR"].includes(error.message)) return NextResponse.json({ error: "Malware scanning is unavailable. Files cannot be published until the scanner is healthy." }, { status: 503 });
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return NextResponse.json({ error: "An event already uses this URL slug." }, { status: 409 });
    return NextResponse.json({ error: "The event could not be updated." }, { status: 500 });
  }
}
