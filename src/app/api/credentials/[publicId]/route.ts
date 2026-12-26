import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyCredential, type JsonValue } from "@/server/credentials/signing";

export const dynamic = "force-dynamic";

type CredentialClaims = {
  subject?: { fullName?: string; membershipNumber?: string; graduationYear?: number };
  attendance?: { reference?: string; meetingTitle?: string; meetingDate?: string };
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ publicId: string }> },
) {
  const { publicId } = await context.params;
  const credential = await prisma.credential.findUnique({
    where: { publicId },
    include: {
      member: { include: { user: true, graduatingSet: true } },
      attendance: { include: { meeting: true } },
    },
  });

  if (!credential) {
    return NextResponse.json({ error: "Credential not found." }, { status: 404 });
  }

  let signatureValid = false;
  try {
    signatureValid = verifyCredential(
      credential.payload as JsonValue,
      credential.signature,
      credential.signingKeyId,
    );
  } catch {
    signatureValid = false;
  }

  const claims = credential.payload as CredentialClaims;
  const subject = claims.subject;
  const identityMatches = Boolean(
    subject?.fullName &&
    subject.membershipNumber &&
    typeof subject.graduationYear === "number",
  );
  const attendanceMatches = credential.type !== "ATTENDANCE" || Boolean(
    credential.attendance &&
    claims.attendance?.reference === credential.attendance.id &&
    claims.attendance?.meetingTitle &&
    claims.attendance?.meetingDate,
  );
  const revoked = Boolean(credential.revokedAt);
  const memberInactive = credential.type === "MEMBERSHIP" && credential.member.status !== "ACTIVE";
  const valid = signatureValid && identityMatches && attendanceMatches && !revoked && !memberInactive;

  let status = "VALID";
  if (revoked) status = "REVOKED";
  else if (!signatureValid) status = "SIGNATURE_INVALID";
  else if (!identityMatches || !attendanceMatches) status = "CLAIMS_MISMATCH";
  else if (memberInactive) status = "MEMBERSHIP_INACTIVE";

  return NextResponse.json({
    valid,
    status,
    credential: {
      type: credential.type,
      issuedAt: credential.issuedAt,
      publicId: credential.publicId,
      member: {
        name: subject?.fullName ?? null,
        membershipNumber: subject?.membershipNumber ?? null,
        graduationYear: subject?.graduationYear ?? null,
      },
      attendance: credential.attendance
        ? {
            meetingTitle: claims.attendance?.meetingTitle ?? null,
            meetingDate: claims.attendance?.meetingDate ?? null,
            status: "PRESENT",
          }
        : null,
    },
  });
}
