import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const now = new Date();
  const events = await prisma.associationEvent.findMany({
    where: { status: "PUBLISHED", publishedAt: { lte: now }, startsAt: { gte: new Date(now.getTime() - 1000 * 60 * 60 * 24) }, OR: [{ audience: "PUBLIC" }, { audience: "MEMBERS" }] },
    orderBy: { startsAt: "asc" }, take: 50,
    select: { id: true, title: true, slug: true, summary: true, startsAt: true, endsAt: true, venue: true, audience: true, media: true },
  });
  return NextResponse.json({ events });
}
