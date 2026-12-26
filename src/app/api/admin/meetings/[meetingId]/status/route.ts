import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/server/governance/permissions";
import { createNotifications } from "@/server/notifications/create";

const schema = z.object({
  action: z.enum(["OPEN", "CLOSE", "CANCEL"]),
  reason: z.string().trim().max(500).optional(),
});

export async function POST(request: Request, context: { params: Promise<{ meetingId: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Choose a valid meeting status action." }, { status: 400 });

  try {
    const { meetingId } = await context.params;
    const meeting = await prisma.meeting.findUnique({
      where: { id: meetingId },
      select: { id: true, title: true, startsAt: true, venue: true, status: true, scope: true, graduatingSetId: true },
    });
    if (!meeting) return NextResponse.json({ error: "Meeting not found." }, { status: 404 });

    await requirePermission({
      userId: session.user.id,
      permission: "meetings.manage",
      scopeType: meeting.scope,
      scopeId: meeting.graduatingSetId,
    });

    const allowed = parsed.data.action === "OPEN"
      ? ["SCHEDULED"]
      : parsed.data.action === "CLOSE"
        ? ["SCHEDULED", "OPEN"]
        : ["SCHEDULED", "OPEN"];
    if (!allowed.includes(meeting.status)) {
      return NextResponse.json({ error: "This meeting can no longer be changed to that status." }, { status: 409 });
    }

    const nextStatus = parsed.data.action === "OPEN" ? "OPEN" : parsed.data.action === "CLOSE" ? "CLOSED" : "CANCELLED";
    const updated = await prisma.$transaction(async (tx) => {
      const changed = await tx.meeting.updateMany({
        where: { id: meeting.id, status: meeting.status },
        data: { status: nextStatus },
      });
      if (changed.count !== 1) throw new Error("MEETING_STATE_CHANGED");

      if (nextStatus === "CLOSED" || nextStatus === "CANCELLED") {
        await tx.attendanceSession.updateMany({
          where: { meetingId: meeting.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      await tx.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "MEETING_STATUS_CHANGED",
          entityType: "Meeting",
          entityId: meeting.id,
          metadata: { previousStatus: meeting.status, status: nextStatus, reason: parsed.data.reason ?? null },
        },
      });
      if (nextStatus === "OPEN") {
        const recipients = await tx.memberProfile.findMany({
          where: { status: "ACTIVE", ...(meeting.scope === "SET" ? { graduatingSetId: meeting.graduatingSetId ?? undefined } : {}) },
          select: { userId: true },
        });
        await createNotifications(tx, recipients.map(member => member.userId), {
          type: "MEETING",
          title: "Meeting is now open: " + meeting.title,
          body: "This meeting is now open. Check your member portal for attendance details and the temporary code issued by the organiser.",
          href: "/portal",
          dedupeKey: "meeting-open:" + meeting.id,
        });
      }
      return { id: meeting.id, status: nextStatus };
    });

    return NextResponse.json({ success: true, meeting: updated });
  } catch (error) {
    const code = error instanceof Error ? error.message : "MEETING_STATUS_UPDATE_FAILED";
    if (code === "FORBIDDEN") return NextResponse.json({ error: "You do not have permission to manage this meeting." }, { status: 403 });
    if (code === "MEETING_STATE_CHANGED") return NextResponse.json({ error: "The meeting status changed in another session. Refresh and try again." }, { status: 409 });
    return NextResponse.json({ error: "Meeting status could not be updated." }, { status: 500 });
  }
}
