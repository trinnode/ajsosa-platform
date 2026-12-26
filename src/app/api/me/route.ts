import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { verifyCredential, type JsonValue } from "@/server/credentials/signing";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  const member = await prisma.memberProfile.findUnique({
    where: { userId: session.user.id },
    include: {
      user: { select: { name: true, email: true } },
      graduatingSet: { select: { graduationYear: true } },
      _count: { select: { attendance: true, credentials: { where: { revokedAt: null } } } },
      attendance: {
        take: 5,
        orderBy: { checkedInAt: "desc" },
        include: {
          meeting: { select: { title: true, startsAt: true, scope: true } },
          credential: { select: { publicId: true, payload: true, signature: true, signingKeyId: true } },
        },
      },
      credentials: { where: { type: "MEMBERSHIP", revokedAt: null }, take: 1, orderBy: { issuedAt: "desc" }, select: { publicId: true, payload: true, signature: true, signingKeyId: true } },
      obligations: {
        include: {
          allocations: {
            where: { payment: { status: "VERIFIED" } },
            select: { amountMinor: true },
          },
        },
      },
    },
  });

  if (!member) {
    return NextResponse.json({ error: "Complete your membership application first." }, { status: 404 });
  }

  const membershipCredential = member.credentials[0];
  let membershipCredentialValid = false;
  if (membershipCredential && member.status === "ACTIVE") {
    try { membershipCredentialValid = verifyCredential(membershipCredential.payload as JsonValue, membershipCredential.signature, membershipCredential.signingKeyId); } catch { membershipCredentialValid = false; }
  }

  const dueTotal = member.obligations.reduce((sum, item) => sum + item.amountMinor, 0n);
  const paidTotal = member.obligations.reduce(
    (sum, item) => sum + item.allocations.reduce((allocated, row) => allocated + row.amountMinor, 0n),
    0n,
  );
  const duesStatus = dueTotal === 0n ? "Not configured" : paidTotal >= dueTotal ? "Up to date" : "Outstanding";

  const upcomingMeeting = await prisma.meeting.findFirst({
    where: {
      status: { in: ["SCHEDULED", "OPEN"] },
      startsAt: { gte: new Date() },
      OR: [{ scope: "ASSOCIATION" }, { scope: "SET", graduatingSetId: member.graduatingSetId }],
    },
    orderBy: { startsAt: "asc" },
    select: { title: true, startsAt: true, venue: true },
  });

  return NextResponse.json({
    member: {
      name: member.user.name,
      email: member.user.email,
      phone: member.phone,
      dateOfBirth: member.dateOfBirth,
      membershipNumber: member.membershipNumber,
      status: member.status,
      directoryVisible: member.directoryVisible,
      directoryEmailVisible: member.directoryEmailVisible,
      directoryPhoneVisible: member.directoryPhoneVisible,
      graduationYear: member.graduatingSet.graduationYear,
      joinedAt: member.joinedAt,
      meetingsAttended: member._count.attendance,
      credentialsEarned: member._count.credentials,
      membershipCredentialReference: membershipCredentialValid ? membershipCredential.publicId : null,
      duesStatus,
      dueTotalMinor: dueTotal.toString(),
      paidTotalMinor: paidTotal.toString(),
      recentAttendance: member.attendance.map((record) => ({
        id: record.id,
        title: record.meeting.title,
        date: record.meeting.startsAt,
        scope: record.meeting.scope,
        status: record.status,
        credentialReference: record.credential?.publicId ?? null,
      })),
    },
    upcomingMeeting,
  });
}
