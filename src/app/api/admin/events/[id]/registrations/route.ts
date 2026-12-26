import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/server/governance/permissions";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { id } = await context.params;
  try {
    const event = await prisma.associationEvent.findUnique({
      where: { id },
      select: { id: true, title: true, audience: true, graduatingSetId: true, capacity: true, registrations: {
        orderBy: { registeredAt: "asc" },
        include: { member: { select: { membershipNumber: true, graduatingSet: { select: { graduationYear: true } }, user: { select: { name: true } } } } },
      } },
    });
    if (!event) return NextResponse.json({ error: "Event not found." }, { status: 404 });
    const allowed = await hasPermission({
      userId: session.user.id, permission: "meetings.manage",
      scopeType: event.audience === "SET" ? "SET" : "ASSOCIATION",
      scopeId: event.audience === "SET" ? event.graduatingSetId : null,
    });
    if (!allowed) return NextResponse.json({ error: "You do not have permission to view this event's registrations." }, { status: 403 });
    const registrations = event.registrations.map(item => ({
      id: item.id, status: item.status, registeredAt: item.registeredAt,
      member: {
        name: item.member.user.name,
        membershipNumber: item.member.membershipNumber,
        graduationYear: item.member.graduatingSet.graduationYear,
      },
    }));
    return NextResponse.json({
      event: { id: event.id, title: event.title, capacity: event.capacity },
      registrations,
      counts: {
        confirmed: registrations.filter(item => item.status === "CONFIRMED").length,
        waitlisted: registrations.filter(item => item.status === "WAITLISTED").length,
        cancelled: registrations.filter(item => item.status === "CANCELLED").length,
      },
    });
  } catch {
    return NextResponse.json({ error: "Event registrations could not be loaded." }, { status: 500 });
  }
}
