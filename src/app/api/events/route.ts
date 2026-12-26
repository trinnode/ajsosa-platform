import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const now = new Date();
  const session = await auth.api.getSession({ headers: await headers() });
  const member = session ? await prisma.memberProfile.findUnique({ where: { userId: session.user.id }, select: { id: true, status: true, graduatingSetId: true } }) : null;
  const audience = !member || member.status !== "ACTIVE" ? ["PUBLIC"] : ["PUBLIC", "MEMBERS", "SET"];
  const events = await prisma.associationEvent.findMany({
    where: {
      status: "PUBLISHED", publishedAt: { lte: now },
      audience: { in: audience as ("PUBLIC" | "MEMBERS" | "SET")[] },
      AND: [
        { OR: [{ startsAt: { gte: now } }, { endsAt: { gte: now } }, { endsAt: null, startsAt: { gte: new Date(now.getTime() - 86400000) } }] },
        ...(member?.status === "ACTIVE" ? [{ OR: [{ audience: { not: "SET" as const } }, { graduatingSetId: member.graduatingSetId }] }] : []),
      ],
    },
    orderBy: { startsAt: "asc" }, take: 50,
    select: { id: true, title: true, slug: true, summary: true, startsAt: true, endsAt: true, venue: true, audience: true, graduatingSetId: true, registrationRequired: true, registrationOpensAt: true, registrationClosesAt: true, registrations: { where: { memberId: member?.id ?? "__no_member__" }, select: { status: true }, take: 1 } },
  });
  return NextResponse.json({ events: events.map(event => ({
    ...event,
    registrationOpen: event.registrationRequired && event.startsAt > now && (!event.registrationOpensAt || event.registrationOpensAt <= now) && (!event.registrationClosesAt || event.registrationClosesAt > now),
  })) });
}
