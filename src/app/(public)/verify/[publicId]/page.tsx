import Link from "next/link";
import { CheckCircle2, ShieldAlert, ShieldCheck } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { verifyCredential, type JsonValue } from "@/server/credentials/signing";

export const dynamic = "force-dynamic";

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
  const revoked = Boolean(credential.revokedAt);
  const valid = signatureValid && !revoked;

  return <main className="verification-shell"><section className="verification-card">
    <div className={valid?"verification-seal":"verification-seal verification-invalid"}>{valid?<ShieldCheck size={30}/>:<ShieldAlert size={30}/>}</div>
    <span className="eyebrow">AJSOSA CREDENTIAL CHECK</span>
    <h1>{valid?"Credential verified.":"Credential not valid."}</h1>
    <p>{revoked?"This credential has been revoked by the issuing association.":signatureValid?"The digital signature matches an AJSOSA issuing key.":"The credential signature could not be verified."}</p>
    <div className={valid?"verification-status":"verification-status verification-status-bad"}>{valid?<CheckCircle2 size={15}/>:<ShieldAlert size={15}/>} {revoked?"REVOKED":signatureValid?"VALID CREDENTIAL":"SIGNATURE INVALID"}</div>
    <div className="verification-details"><span>MEMBER</span><strong>{credential.member.user.name}</strong><span>MEMBERSHIP NUMBER</span><strong>{credential.member.membershipNumber || "Not assigned"}</strong><span>GRADUATING SET</span><strong>{credential.member.graduatingSet.graduationYear}</strong>{credential.attendance&&<><span>ATTENDANCE</span><strong>{credential.attendance.meeting.title}</strong></>}<span>ISSUED</span><strong>{credential.issuedAt.toLocaleDateString("en-GB",{day:"2-digit",month:"long",year:"numeric"})}</strong><span>CREDENTIAL REFERENCE</span><strong className="verification-reference">{credential.publicId}</strong></div>
    <Link className="underlined-link" href="/verify">Return to verification centre ↗</Link>
  </section></main>;
}
