import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/redis";
import { createNotifications } from "@/server/notifications/create";

const actionSchema = z.object({ action: z.literal("cancel") });

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; registrationId: string }> },
) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  const parsed = actionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid registration action." }, { status: 400 });

  const { id, registrationId } = await context.params;
  try {
    if (!(await enforceRateLimit({ key: "event-registration-manage:" + session.user.id, limit: 30, windowSeconds: 3600 }))) {
      return NextResponse.json({ error: "Registration management limit reached. Try again later." }, { status: 429 });
    }
  } catch {
    return NextResponse.json({ error: "Registration protection is temporarily unavailable." }, { status: 503 });
  }

  try {
    const result = await prisma.$transaction(async tx => {
      const event = await tx.associationEvent.findUnique({
        where: { id },
        select: { id: true, title: true, slug: true, audience: true, graduatingSetId: true, capacity: true, status: true },
      });
      if (!event) throw new Error("EVENT_NOT_FOUND");
      if (event.status === "CANCELLED" || event.status === "COMPLETED") throw new Error("EVENT_CLOSED");

      const scopeType = event.audience === "SET" ? "SET" : "ASSOCIATION";
      const now = new Date();
      const assignment = await tx.positionAssignment.findFirst({
        where: {
          userId: session.user.id,
          revokedAt: null,
          startsAt: { lte: now },
          AND: [{ OR: [{ endsAt: null }, { endsAt: { gt: now } }] }],
          OR: [
            { scopeType: "ASSOCIATION", scopeId: null },
            { scopeType, scopeId: event.audience === "SET" ? event.graduatingSetId : null },
          ],
          position: {
            isActive: true,
            permissions: { some: { permission: { key: { in: ["meetings.manage", "admin.access"] } } } },
          },
        },
        select: { id: true },
      });
      if (!assignment) throw new Error("FORBIDDEN");

      const registration = await tx.eventRegistration.findFirst({
        where: { id: registrationId, eventId: id },
        select: {
          id: true,
          status: true,
          registeredAt: true,
          member: { select: { userId: true } },
        },
      });
      if (!registration || registration.status === "CANCELLED") throw new Error("REGISTRATION_NOT_ACTIVE");

      const cancelled = await tx.eventRegistration.updateMany({
        where: { id: registration.id, eventId: id, status: registration.status },
        data: { status: "CANCELLED", cancelledAt: now },
      });
      if (cancelled.count !== 1) throw new Error("REGISTRATION_CONFLICT");

      await createNotifications(tx, [registration.member.userId], {
        type: "MEETING",
        title: "Event registration cancelled: " + event.title,
        body: "An event organiser has cancelled your registration. Contact the association if you believe this was done in error.",
        href: "/events/" + event.slug,
        dedupeKey: "event-registration-cancelled:" + registration.id + ":" + registration.registeredAt.getTime(),
      });

      let promotedRegistrationId: string | null = null;
      if (registration.status === "CONFIRMED" && event.capacity !== null) {
        const next = await tx.eventRegistration.findFirst({
          where: { eventId: id, status: "WAITLISTED" },
          orderBy: [{ registeredAt: "asc" }, { id: "asc" }],
          select: { id: true, registeredAt: true, member: { select: { userId: true } } },
        });
        if (next) {
          const promoted = await tx.eventRegistration.updateMany({
            where: { id: next.id, eventId: id, status: "WAITLISTED" },
            data: { status: "CONFIRMED" },
          });
          if (promoted.count === 1) {
            promotedRegistrationId = next.id;
            await createNotifications(tx, [next.member.userId], {
              type: "MEETING",
              title: "A place is available: " + event.title,
              body: "Your event registration has been promoted from the waitlist.",
              href: "/events/" + event.slug,
              dedupeKey: "event-waitlist-promotion:" + next.id + ":" + next.registeredAt.getTime(),
            });
          }
        }
      }

      await tx.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "EVENT_REGISTRATION_CANCELLED_BY_OFFICER",
          entityType: "EventRegistration",
          entityId: registration.id,
          metadata: {
            eventId: id,
            previousStatus: registration.status,
            promotedRegistrationId,
          },
        },
      });
      return { cancelled: true, promoted: Boolean(promotedRegistrationId) };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 10_000, timeout: 15_000 });

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "EVENT_NOT_FOUND") return NextResponse.json({ error: "Event not found." }, { status: 404 });
    if (code === "FORBIDDEN") return NextResponse.json({ error: "You do not have permission to manage this event's registrations." }, { status: 403 });
    if (code === "EVENT_CLOSED") return NextResponse.json({ error: "Registrations cannot be changed for a cancelled or completed event." }, { status: 409 });
    if (code === "REGISTRATION_NOT_ACTIVE") return NextResponse.json({ error: "This registration is already cancelled or does not belong to this event." }, { status: 409 });
    if (code === "REGISTRATION_CONFLICT" || (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034")) {
      return NextResponse.json({ error: "The registration changed during this action. Reload the attendee list and try again." }, { status: 409 });
    }
    return NextResponse.json({ error: "The registration could not be cancelled." }, { status: 500 });
  }
}
