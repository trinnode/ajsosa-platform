import { headers } from "next/headers";
import { NextResponse } from "next/server";
import bwipjs from "bwip-js";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  const member = await prisma.memberProfile.findUnique({
    where: { userId: session.user.id },
    select: { membershipNumber: true, status: true },
  });

  if (!member?.membershipNumber || member.status !== "ACTIVE") {
    return NextResponse.json({ error: "An active membership credential is required." }, { status: 404 });
  }

  const svg = bwipjs.toSVG({
    bcid: "code128",
    text: member.membershipNumber,
    scale: 2,
    height: 13,
    includetext: true,
    textxalign: "center",
    backgroundcolor: "fffdf9",
    barcolor: "21172d",
  });

  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
