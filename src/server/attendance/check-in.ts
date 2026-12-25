import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

function hashAttendanceCode(code: string): string {
  const pepper = process.env.ATTENDANCE_CODE_PEPPER;
  if (!pepper) throw new Error("ATTENDANCE_CODE_PEPPER is not configured");
  return createHash("sha256").update(`${pepper}:${code.replace(/[^a-zA-Z0-9]/g, "").toUpperCase()}`).digest("hex");
}

export async function checkInMember(input: {
  memberUserId: string;
  meetingId: string;
  code: string;
}) {
  const now = new Date();
  const codeHash = hashAttendanceCode(input.code);

  return prisma.$transaction(
    async (tx) => {
      const member = await tx.memberProfile.findUnique({
        where: { userId: input.memberUserId },
        include: { graduatingSet: true },
      });
      if (!member || member.status !== "ACTIVE" || !member.membershipNumber) {
        throw new Error("ACTIVE_MEMBERSHIP_REQUIRED");
      }

      const session = await tx.attendanceSession.findFirst({
        where: {
          meetingId: input.meetingId,
          codeHash,
          startsAt: { lte: now },
          expiresAt: { gt: now },
          revokedAt: null,
        },
        include: { meeting: true },
      });
      if (!session) throw new Error("ATTENDANCE_CODE_INVALID_OR_EXPIRED");

      const meeting = session.meeting;
      if (meeting.status === "CANCELLED" || meeting.status === "CLOSED") {
        throw new Error("MEETING_NOT_OPEN");
      }
      if (meeting.attendanceOpensAt && meeting.attendanceOpensAt > now) {
        throw new Error("ATTENDANCE_NOT_YET_OPEN");
      }
      if (meeting.attendanceClosesAt && meeting.attendanceClosesAt <= now) {
        throw new Error("ATTENDANCE_WINDOW_CLOSED");
      }
      if (meeting.scope === "SET" && meeting.graduatingSetId !== member.graduatingSetId) {
        throw new Error("MEMBER_NOT_ELIGIBLE_FOR_THIS_SET_MEETING");
      }

      const record = await tx.attendanceRecord.create({
        data: {
          meetingId: meeting.id,
          memberId: member.id,
          sessionId: session.id,
          status: "PRESENT",
          verificationMethod: "TEMPORARY_MEETING_CODE",
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: input.memberUserId,
          action: "ATTENDANCE_CHECK_IN_RECORDED",
          entityType: "AttendanceRecord",
          entityId: record.id,
          metadata: {
            meetingId: meeting.id,
            verificationMethod: "TEMPORARY_MEETING_CODE",
          },
        },
      });

      return {
        attendanceId: record.id,
        meetingTitle: meeting.title,
        checkedInAt: record.checkedInAt,
        status: record.status,
      };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}
