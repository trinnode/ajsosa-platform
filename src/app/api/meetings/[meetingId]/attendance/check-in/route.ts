import { headers } from "next/headers";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/redis";
import { checkInMember } from "@/server/attendance/check-in";

const checkInSchema = z.object({
  code: z.string().trim().min(6).max(16),
  verificationMethod: z.enum(["MANUAL_CODE", "DYNAMIC_QR"]).default("MANUAL_CODE"),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ meetingId: string }> },
) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const parsed = checkInSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid meeting code" }, { status: 400 });
  }

  const { meetingId } = await context.params;
  try {
    const allowed = await enforceRateLimit({ key: "attendance:checkin:" + session.user.id + ":" + meetingId, limit: 10, windowSeconds: 300 });
    if (!allowed) return NextResponse.json({ error: "Too many attempts. Wait a few minutes before trying again." }, { status: 429 });
  } catch {
    return NextResponse.json({ error: "Attendance protection is temporarily unavailable." }, { status: 503 });
  }
  try {
    const result = await checkInMember({
      memberUserId: session.user.id,
      meetingId,
      code: parsed.data.code,
      verificationMethod: parsed.data.verificationMethod,
    });
    return NextResponse.json({ success: true, attendance: result }, { status: 201 });
  } catch (error) {
    const code = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" ? "P2002" : error instanceof Error ? error.message : "ATTENDANCE_FAILED";
    const knownErrors: Record<string, string> = {
      ACTIVE_MEMBERSHIP_REQUIRED: "An active membership is required to check in.",
      ATTENDANCE_CODE_INVALID_OR_EXPIRED: "This meeting code is invalid or has expired.",
      MEETING_NOT_OPEN: "This meeting is not accepting attendance.",
      ATTENDANCE_NOT_YET_OPEN: "Attendance has not opened yet.",
      ATTENDANCE_WINDOW_CLOSED: "The attendance window has closed.",
      MEMBER_NOT_ELIGIBLE_FOR_THIS_SET_MEETING: "This meeting is restricted to another graduating set.",
      MEETING_SCOPE_NOT_CONFIGURED: "This meeting has no configured eligibility group and cannot accept check-ins.",
      P2002: "Attendance has already been recorded for this meeting.",
    };
    const message = knownErrors[code] || "Attendance could not be recorded.";
    const status = code === "ACTIVE_MEMBERSHIP_REQUIRED" ? 403 : code === "P2002" ? 409 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
