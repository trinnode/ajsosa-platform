import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";

function hashCode(code: string) {
  const pepper = process.env.ATTENDANCE_CODE_PEPPER;
  if (!pepper) throw new Error("ATTENDANCE_CODE_PEPPER is not configured");
  return createHash("sha256").update(`${pepper}:${code}`).digest("hex");
}

/**
 * Call only after the requesting officer has passed the meeting management permission check.
 * The raw code is returned once and is never stored in the database.
 */
export async function createAttendanceSession(input: {
  meetingId: string;
  organiserUserId: string;
  validityMinutes?: number;
}) {
  const validityMinutes = input.validityMinutes ?? 10;
  if (!Number.isInteger(validityMinutes) || validityMinutes < 1 || validityMinutes > 10) {
    throw new Error("ATTENDANCE_VALIDITY_MUST_BE_BETWEEN_1_AND_10_MINUTES");
  }

  const now = new Date();
  const code = randomBytes(5).toString("hex").toUpperCase();
  const meeting = await prisma.meeting.findUnique({ where: { id: input.meetingId } });
  if (!meeting) throw new Error("MEETING_NOT_FOUND");
  if (meeting.status !== "SCHEDULED" && meeting.status !== "OPEN") {
    throw new Error("MEETING_NOT_OPEN");
  }
  if ((meeting.attendanceOpensAt ?? meeting.startsAt) > now) {
    throw new Error("ATTENDANCE_NOT_YET_OPEN");
  }
  if ((meeting.attendanceClosesAt ?? meeting.endsAt) && (meeting.attendanceClosesAt ?? meeting.endsAt)! <= now) {
    throw new Error("ATTENDANCE_WINDOW_CLOSED");
  }

  const session = await prisma.$transaction(async (tx) => {
    await tx.attendanceSession.updateMany({
      where: { meetingId: meeting.id, revokedAt: null, expiresAt: { gt: now } },
      data: { revokedAt: now },
    });
    const created = await tx.attendanceSession.create({
      data: {
        meetingId: meeting.id,
        codeHash: hashCode(code),
        startsAt: now,
        expiresAt: new Date(now.getTime() + validityMinutes * 60_000),
        createdById: input.organiserUserId,
      },
      select: { id: true, startsAt: true, expiresAt: true },
    });
    await tx.auditLog.create({
      data: {
        actorId: input.organiserUserId,
        action: "ATTENDANCE_SESSION_CREATED",
        entityType: "AttendanceSession",
        entityId: created.id,
        metadata: { meetingId: meeting.id, validityMinutes },
      },
    });
    return created;
  });

  return { ...session, code: `${code.slice(0, 5)}-${code.slice(5)}` };
}
