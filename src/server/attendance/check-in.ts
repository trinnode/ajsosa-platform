import { createHash, randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { signCredential } from "@/server/credentials/signing";

function hashAttendanceCode(code: string): string {
  const pepper = process.env.ATTENDANCE_CODE_PEPPER;
  if (!pepper) throw new Error("ATTENDANCE_CODE_PEPPER is not configured");
  return createHash("sha256").update(`${pepper}:${code.replace(/[^a-zA-Z0-9]/g, "").toUpperCase()}`).digest("hex");
}

export async function checkInMember(input: {
  memberUserId: string;
  meetingId: string;
  code: string;
  verificationMethod: "MANUAL_CODE" | "DYNAMIC_QR";
}) {
  const now = new Date();
  const codeHash = hashAttendanceCode(input.code);

  return prisma.$transaction(
    async (tx) => {
      const member = await tx.memberProfile.findUnique({
        where: { userId: input.memberUserId },
        include: { graduatingSet: true, user: true },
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
      if (meeting.scope === "COMMITTEE" || meeting.scope === "EVENT") {
        throw new Error("MEETING_SCOPE_NOT_CONFIGURED");
      }
      if (meeting.status !== "SCHEDULED" && meeting.status !== "OPEN") {
        throw new Error("MEETING_NOT_OPEN");
      }
      if ((meeting.attendanceOpensAt ?? meeting.startsAt) > now) {
        throw new Error("ATTENDANCE_NOT_YET_OPEN");
      }
      if ((meeting.attendanceClosesAt ?? meeting.endsAt) && (meeting.attendanceClosesAt ?? meeting.endsAt)! <= now) {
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
          verificationMethod: input.verificationMethod,
        },
      });

      let publicId: string | null = null;
      if (meeting.attendanceCredentialEnabled) {
        publicId = randomBytes(24).toString("base64url");
        const payload = {
          issuer: "AJSOSA",
          credentialId: publicId,
          credentialType: "AJSOSA_ATTENDANCE",
          subject: {
            fullName: member.user.name,
            membershipNumber: member.membershipNumber,
            graduationYear: member.graduatingSet.graduationYear,
          },
          attendance: {
            reference: record.id,
            meetingTitle: meeting.title,
            credentialTitle: meeting.attendanceCredentialTitle || meeting.title,
            credentialSubtitle: meeting.attendanceCredentialSubtitle || "Official attendance recognition",
            credentialTheme: meeting.attendanceCredentialTheme,
            meetingDate: meeting.startsAt.toISOString(),
            scope: meeting.scope,
            verificationMethod: input.verificationMethod,
            checkedInAt: record.checkedInAt.toISOString(),
          },
          issuedAt: new Date().toISOString(),
        };
        const signed = signCredential(payload);
        await tx.credential.create({
          data: {
            publicId,
            type: "ATTENDANCE",
            memberId: member.id,
            attendanceId: record.id,
            payload,
            signature: signed.signature,
            signingKeyId: signed.signingKeyId,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: input.memberUserId,
          action: publicId ? "ATTENDANCE_CHECK_IN_AND_CREDENTIAL_ISSUED" : "ATTENDANCE_CHECK_IN_RECORDED",
          entityType: "AttendanceRecord",
          entityId: record.id,
          metadata: {
            meetingId: meeting.id,
            credentialPublicId: publicId,
            verificationMethod: input.verificationMethod,
          },
        },
      });

      return {
        attendanceId: record.id,
        meetingTitle: meeting.title,
        checkedInAt: record.checkedInAt,
        status: record.status,
        memberName: member.user.name,
        credentialReference: publicId,
      };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}
