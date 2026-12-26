import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/redis";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/server/governance/permissions";
import { createAttendanceSession } from "@/server/attendance/create-session";

const schema = z.object({
  validityMinutes: z.number().int().min(1).max(10).default(10),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ meetingId: string }> },
) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  try {
    const allowed = await enforceRateLimit({ key: "attendance:session:create:" + session.user.id, limit: 5, windowSeconds: 3600 });
    if (!allowed) return NextResponse.json({ error: "Too many attendance sessions have been opened. Try again later." }, { status: 429 });
  } catch {
    return NextResponse.json({ error: "Attendance protection is temporarily unavailable." }, { status: 503 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Attendance validity must be between one and ten minutes." }, { status: 400 });
  }

  const { meetingId } = await context.params;
  const meeting = await prisma.meeting.findUnique({
    where: { id: meetingId },
    select: { id: true, scope: true, graduatingSetId: true },
  });
  if (!meeting) return NextResponse.json({ error: "Meeting not found." }, { status: 404 });

  try {
    await requirePermission({
      userId: session.user.id,
      permission: "meetings.attendance.manage",
      scopeType: meeting.scope,
      scopeId: meeting.graduatingSetId,
    });
    const attendanceSession = await createAttendanceSession({
      meetingId,
      organiserUserId: session.user.id,
      validityMinutes: parsed.data.validityMinutes,
    });
    return NextResponse.json({ success: true, attendanceSession }, { status: 201 });
  } catch (error) {
    const code = error instanceof Error ? error.message : "ATTENDANCE_SESSION_FAILED";
    if (code === "FORBIDDEN") {
      return NextResponse.json({ error: "You do not have permission to open attendance for this meeting." }, { status: 403 });
    }
    const messages: Record<string, string> = {
      MEETING_NOT_FOUND: "Meeting not found.",
      MEETING_NOT_OPEN: "This meeting is not accepting attendance.",
      ATTENDANCE_NOT_YET_OPEN: "Attendance opens when the meeting begins or at its configured opening time.",
      ATTENDANCE_WINDOW_CLOSED: "The attendance window has closed.",
    };
    const status = code === "MEETING_NOT_FOUND" ? 404 : 409;
    return NextResponse.json({ error: messages[code] || "An attendance session could not be created." }, { status });
  }
}
