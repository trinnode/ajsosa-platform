import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const member = await prisma.memberProfile.findUnique({
    where: { userId: session.user.id },
    select: { id: true, graduatingSetId: true, status: true },
  });
  if (!member || member.status !== "ACTIVE") return NextResponse.json({ error: "An active membership is required to view member announcements." }, { status: 403 });

  const now = new Date();
  const announcements = await prisma.announcement.findMany({
    where: {
      status: "PUBLISHED",
      publishedAt: { lte: now },
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      AND: [{
        OR: [
          { audience: "PUBLIC" },
          { audience: "MEMBERS" },
          { audience: "SET", graduatingSetId: member.graduatingSetId },
        ],
      }],
    },
    orderBy: { publishedAt: "desc" },
    take: 50,
    select: { id: true, title: true, slug: true, summary: true, content: true, audience: true, publishedAt: true },
  });
  return NextResponse.json({ announcements });
}
