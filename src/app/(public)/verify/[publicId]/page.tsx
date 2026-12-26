import Link from "next/link";
import { CheckCircle2, ShieldAlert, ShieldCheck } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { verifyCredential, type JsonValue } from "@/server/credentials/signing";

export const dynamic = "force-dynamic";

type CredentialClaims = {
  subject?: { fullName?: string; membershipNumber?: string; graduationYear?: number };
  attendance?: { reference?: string; meetingTitle?: string; meetingDate?: string };
};

export default async function CredentialVerificationPage({
  params,
}: {
  params: Promise<{ publicId: string }>;
}) {
  const { publicId } = await params;
  const credential = await prisma.credential.findUnique({
    where: { publicId },
    include: {
      member: { include: { user: true, graduatingSet: true } },
      attendance: { include: { meeting: true } },
    },
  });

  if (!credential) {
    return <main className="verification-shell"><section className="verification-card"><ShieldAlert size={34}/><span className="eyebrow">AJSOSA CREDENTIAL CHECK</span><h1>Record not <em>found.</em></h1><p>This reference does not match a credential issued by AJSOSA.</p><Link className="button button-dark" href="/verify">Verification centre ↗</Link></section></main>;
  }

  let signatureValid = false;
  try {
    signatureValid = verifyCredential(credential.payload as JsonValue, credential.signature, credential.signingKeyId);
  } catch {
    signatureValid = false;
  }

  const claims = credential.payload as CredentialClaims;
  const subject = claims.subject;
  const identityMatches = Boolean(
    subject &&
    subject.fullName === credential.member.user.name &&
    subject.membershipNumber === credential.member.membershipNumber &&
    subject.graduationYear === credential.member.graduatingSet.graduationYear,
  );
  const attendanceMatches = credential.type !== "ATTENDANCE" || Boolean(
    credential.attendance &&
    claims.attendance?.reference === credential.attendance.id &&
    claims.attendance?.meetingTitle === credential.attendance.meeting.title &&
    claims.attendance?.meetingDate === credential.attendance.meeting.startsAt.toISOString(),
  );
  const revoked = Boolean(credential.revokedAt);
  const memberInactive = credential.type === "MEMBERSHIP" && credential.member.status !== "ACTIVE";
  const valid = signatureValid && identityMatches && attendanceMatches && !revoked && !memberInactive;
  const status = revoked
    ? "REVOKED"
    : !signatureValid
      ? "SIGNATURE INVALID"
      : !identityMatches || !attendanceMatches
        ? "CLAIMS MISMATCH"
        : memberInactive
          ? "MEMBERSHIP INACTIVE"
          : "VALID CREDENTIAL";
  const explanation = revoked
    ? "This credential has been revoked by the issuing association."
    : !signatureValid
      ? "The digital signature could not be verified against an AJSOSA issuing key."
      : !identityMatches || !attendanceMatches
        ? "The signed credential details do not match the association record."
        : memberInactive
          ? "This membership is no longer active. Contact the association for clarification."
          : "The digital signature and the signed credential details have been verified.";

  return <main className="verification-shell"><section className="verification-card">
    <div className={valid?"verification-seal":"verification-seal verification-invalid"}>{valid?<ShieldCheck size={30}/>:<ShieldAlert size={30}/>}</div>
    <span className="eyebrow">AJSOSA CREDENTIAL CHECK</span>
    <h1>{valid?"Credential verified.":"Credential not valid."}</h1>
    <p>{explanation}</p>
    <div className={valid?"verification-status":"verification-status verification-status-bad"}>{valid?<CheckCircle2 size={15}/>:<ShieldAlert size={15}/>} {status}</div>
    <div className="verification-details"><span>MEMBER</span><strong>{subject?.fullName ?? "Unavailable"}</strong><span>MEMBERSHIP NUMBER</span><strong>{subject?.membershipNumber ?? "Not assigned"}</strong><span>GRADUATING SET</span><strong>{subject?.graduationYear ?? "Unavailable"}</strong>{claims.attendance&&<><span>ATTENDANCE</span><strong>{claims.attendance.meetingTitle ?? "Unavailable"}</strong></>}<span>ISSUED</span><strong>{credential.issuedAt.toLocaleDateString("en-GB",{day:"2-digit",month:"long",year:"numeric"})}</strong><span>CREDENTIAL REFERENCE</span><strong className="verification-reference">{credential.publicId}</strong></div>
    <Link className="underlined-link" href="/verify">Return to verification centre ↗</Link>
  </section></main>;
}
