import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { verifyCredential, type JsonValue } from "@/server/credentials/signing";
import PrintCredentialButton from "@/components/member/print-credential-button";

export const dynamic = "force-dynamic";

export default async function PrintCredentialPage({ params }: { params: Promise<{ publicId: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  const { publicId } = await params;
  const member = await prisma.memberProfile.findUnique({
    where: { userId: session.user.id },
    include: { user: { select: { name: true } }, graduatingSet: { select: { graduationYear: true } } },
  });
  if (!member) notFound();

  const credential = await prisma.credential.findFirst({
    where: { publicId, memberId: member.id },
    include: { attendance: { include: { meeting: { select: { title: true, startsAt: true } } } } },
  });
  if (!credential || credential.revokedAt) notFound();
  if (credential.type === "MEMBERSHIP" && member.status !== "ACTIVE") notFound();
  let signatureValid = false;
  try { signatureValid = verifyCredential(credential.payload as JsonValue, credential.signature, credential.signingKeyId); } catch { signatureValid = false; }
  if (!signatureValid) notFound();

  const claims = credential.payload as {
    subject?: { fullName?: string; membershipNumber?: string; graduationYear?: number };
    attendance?: { meetingTitle?: string; meetingDate?: string };
  };
  if (!claims.subject?.fullName || !claims.subject.membershipNumber) notFound();
  const isMembership = credential.type === "MEMBERSHIP";
  const title = isMembership ? "Certificate of Membership" : "Certificate of Participation";
  const issueDate = credential.issuedAt.toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" });
  const meetingDate = claims.attendance?.meetingDate ? new Date(claims.attendance.meetingDate) : null;

  return <main className="credential-print-page">
    <div className="print-credential-toolbar"><Link href="/portal">← Return to member space</Link><PrintCredentialButton /></div>
    <article className="membership-certificate">
      <div className="certificate-border">
        <div className="certificate-header"><span>AJSOSA · OLD STUDENTS ASSOCIATION</span><span>ESTABLISHED IN FELLOWSHIP</span></div>
        <div className="certificate-emblem">A</div>
        <p className="certificate-overline">OFFICIAL DIGITAL CREDENTIAL</p>
        <h1>{title}</h1>
        <p className="certificate-intro">{isMembership ? "This certifies that" : "This certifies the participation of"}</p>
        <h2>{claims.subject.fullName}</h2>
        <p className="certificate-body">{isMembership ? "is a duly registered and verified member of the AJSOSA alumni community, recognised as part of the association’s continuing network of former students." : "has a verified attendance record for the association meeting stated below."}</p>
        {!isMembership && <div className="certificate-meeting"><strong>{claims.attendance?.meetingTitle || credential.attendance?.meeting.title || "AJSOSA Meeting"}</strong><span>{meetingDate && !Number.isNaN(meetingDate.getTime()) ? meetingDate.toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" }) : credential.attendance?.meeting.startsAt.toLocaleDateString("en-GB")}</span></div>}
        <div className="certificate-details">
          <div><span>MEMBERSHIP NUMBER</span><strong>{claims.subject.membershipNumber}</strong></div>
          <div><span>GRADUATING SET</span><strong>{claims.subject.graduationYear || member.graduatingSet.graduationYear}</strong></div>
          <div><span>ISSUED</span><strong>{issueDate}</strong></div>
        </div>
        <div className="certificate-footer">
          <div><span className="certificate-signature">AJSOSA</span><small>Association Secretariat</small></div>
          <div className="certificate-verify"><img src={"/api/credentials/"+publicId+"/artwork"} alt="Credential verification QR code and barcode"/><small>Scan to verify this credential</small></div>
          <div><strong>{publicId.slice(-10).toUpperCase()}</strong><small>Credential reference</small></div>
        </div>
      </div>
    </article>
    <p className="certificate-print-note">Use your browser’s print dialog and choose “Save as PDF” to create a downloadable copy.</p>
  </main>;
}
