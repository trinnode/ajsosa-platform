import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    const { slug } = await params;
    return NextResponse.json({ error: "Authentication required", signInUrl: "/login?callbackURL=" + encodeURIComponent("/events/" + slug) }, { status: 401 });
  }
  const { slug } = await params;
  try {
    const registration = await prisma.$transaction(async tx => {
      const event = await tx.associationEvent.findFirst({
        where: { slug, status: "PUBLISHED", startsAt: { gt: new Date() }, OR: [{ registrationClosesAt: null }, { registrationClosesAt: { gt: new Date() } }], AND: [{ OR: [{ registrationOpensAt: null }, { registrationOpensAt: { lte: new Date() } }] }] },
        select: { id: true, audience: true, graduatingSetId: true, registrationRequired: true, capacity: true },
      });
      if (!event) throw new Error("EVENT_CLOSED");
      if (!event.registrationRequired) throw new Error("REGISTRATION_NOT_REQUIRED");
      const member = await tx.memberProfile.findUnique({ where: { userId: session.user.id }, select: { id: true, status: true, graduatingSetId: true } });
      if (!member || member.status !== "ACTIVE") throw new Error("ACTIVE_MEMBERS_ONLY");
      if (event.audience === "SET" && member.graduatingSetId !== event.graduatingSetId) throw new Error("WRONG_SET");
      const current = await tx.eventRegistration.findUnique({ where: { eventId_memberId: { eventId: event.id, memberId: member.id } } });
      if (current?.status === "CONFIRMED") throw new Error("ALREADY_REGISTERED");
      const count = await tx.eventRegistration.count({ where: { eventId: event.id, status: "CONFIRMED" } });
      const status = event.capacity !== null && count >= event.capacity ? "WAITLISTED" : "CONFIRMED";
      if (current) return tx.eventRegistration.update({ where: { id: current.id }, data: { status, registeredAt: new Date(), cancelledAt: null } });
      return tx.eventRegistration.create({ data: { eventId: event.id, memberId: member.id, status } });
    }, { isolationLevel: "Serializable" });
    return NextResponse.json({ success: true, registration }, { status: 201 });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    const messages: Record<string, [number, string]> = {
      EVENT_CLOSED: [409, "Registration is not currently open for this event."],
      REGISTRATION_NOT_REQUIRED: [409, "This event does not require registration."],
      ACTIVE_MEMBERS_ONLY: [403, "An approved active membership is required to register."],
      WRONG_SET: [403, "This event is limited to another graduating set."],
      ALREADY_REGISTERED: [409, "You are already registered for this event."],
    };
    const [status, message] = messages[code] || [409, "Registration could not be completed. Refresh and try again."];
    return NextResponse.json({ error: message }, { status });
  }
}
