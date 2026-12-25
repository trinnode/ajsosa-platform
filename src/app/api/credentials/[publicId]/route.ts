import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyCredential, type JsonValue } from "@/server/credentials/signing";

export const dynamic = "force-dynamic";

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

  const revoked = Boolean(credential.revokedAt);
  const valid = signatureValid && !revoked;

  return NextResponse.json({
    valid,
    status: revoked ? "REVOKED" : signatureValid ? "VALID" : "SIGNATURE_INVALID",
    credential: {
      type: credential.type,
      issuedAt: credential.issuedAt,
      publicId: credential.publicId,
      member: {
        name: credential.member.user.name,
        membershipNumber: credential.member.membershipNumber,
        graduationYear: credential.member.graduatingSet.graduationYear,
      },
      attendance: credential.attendance
        ? {
            meetingTitle: credential.attendance.meeting.title,
            meetingDate: credential.attendance.meeting.startsAt,
            status: credential.attendance.status,
          }
        : null,
    },
  });
}
