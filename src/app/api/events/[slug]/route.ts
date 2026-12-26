import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createPrivateDownloadUrl } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const now = new Date();
  const event = await prisma.associationEvent.findFirst({
    where: { slug, status: "PUBLISHED", publishedAt: { lte: now }, OR: [{ audience: "PUBLIC" }, { audience: "MEMBERS" }, { audience: "SET" }] },
    include: { graduatingSet: { select: { graduationYear: true } }, _count: { select: { registrations: { where: { status: "CONFIRMED" } } } } },
  });
  if (!event) return NextResponse.json({ error: "Event not found." }, { status: 404 });
  const media = Array.isArray(event.media) ? await Promise.all(event.media.map(async item => {
    if (!item || typeof item !== "object" || !("objectKey" in item) || typeof item.objectKey !== "string" || !("name" in item) || typeof item.name !== "string" || !("contentType" in item) || typeof item.contentType !== "string") return null;
    try { return { name: item.name, contentType: item.contentType, url: await createPrivateDownloadUrl(item.objectKey) }; } catch { return null; }
  })) : [];
  return NextResponse.json({ event: {
    id: event.id, title: event.title, slug: event.slug, summary: event.summary, description: event.description,
    audience: event.audience, graduatingYear: event.graduatingSet?.graduationYear ?? null,
    startsAt: event.startsAt, endsAt: event.endsAt, timezone: event.timezone, venue: event.venue, venueAddress: event.venueAddress,
    registrationRequired: event.registrationRequired, registrationOpensAt: event.registrationOpensAt, registrationClosesAt: event.registrationClosesAt,
    capacity: event.capacity, registeredCount: event._count.registrations, media,
  } });
}
