import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/redis";

export const dynamic = "force-dynamic";

async function currentSession() {
  return auth.api.getSession({ headers: await headers() });
}

export async function GET() {
  const session = await currentSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { email: true, emailVerified: true, emailNotificationsEnabled: true },
  });
  if (!user) return NextResponse.json({ error: "Account not found" }, { status: 404 });
  return NextResponse.json({
    email: user.email,
    emailVerified: user.emailVerified,
    emailNotificationsEnabled: user.emailNotificationsEnabled,
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const session = await currentSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  try {
    const allowed = await enforceRateLimit({ key: "member:email-preferences:" + session.user.id, limit: 10, windowSeconds: 3600 });
    if (!allowed) return NextResponse.json({ error: "Email preferences have been changed several times. Try again later." }, { status: 429 });
  } catch {
    return NextResponse.json({ error: "Privacy protection is temporarily unavailable." }, { status: 503 });
  }

  const parsed = z.object({ enabled: z.boolean() }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Choose whether to receive transactional email notifications." }, { status: 400 });

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { emailVerified: true },
  });
  if (!user) return NextResponse.json({ error: "Account not found" }, { status: 404 });
  if (parsed.data.enabled && !user.emailVerified) {
    return NextResponse.json({ error: "Verify your email address before enabling email notifications." }, { status: 409 });
  }

  try {
    const result = await prisma.$transaction(async tx => {
      const updated = await tx.user.update({
        where: { id: session.user.id },
        data: { emailNotificationsEnabled: parsed.data.enabled },
        select: { email: true, emailVerified: true, emailNotificationsEnabled: true },
      });
      if (!parsed.data.enabled) {
        await tx.emailDelivery.updateMany({
          where: { userId: session.user.id, status: { in: ["PENDING", "FAILED", "SENDING"] } },
          data: { status: "CANCELLED", lockedAt: null },
        });
      }
      await tx.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "MEMBER_EMAIL_PREFERENCES_UPDATED",
          entityType: "User",
          entityId: session.user.id,
          metadata: { emailNotificationsEnabled: parsed.data.enabled },
        },
      });
      return updated;
    });
    return NextResponse.json({ success: true, preferences: result });
  } catch {
    return NextResponse.json({ error: "Your email preferences could not be saved." }, { status: 500 });
  }
}
