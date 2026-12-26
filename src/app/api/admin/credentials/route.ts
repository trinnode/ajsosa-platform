import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/server/governance/permissions";
import { verifyCredential, type JsonValue } from "@/server/credentials/signing";

const querySchema = z.object({
  q: z.string().trim().max(100).optional(),
  type: z.enum(["MEMBERSHIP", "ATTENDANCE"]).optional(),
  status: z.enum(["VALID", "REVOKED"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const parsed = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return NextResponse.json({ error: "Invalid credential search filters." }, { status: 400 });

  try {
    await requirePermission({ userId: session.user.id, permission: "credentials.manage" });
    const { q, type, status, limit } = parsed.data;
    const credentials = await prisma.credential.findMany({
      where: {
        ...(type ? { type } : {}),
        ...(status === "VALID" ? { revokedAt: null } : status === "REVOKED" ? { revokedAt: { not: null } } : {}),
        ...(q ? {
          OR: [
            { publicId: { contains: q, mode: "insensitive" } },
            { member: { membershipNumber: { contains: q, mode: "insensitive" } } },
            { member: { user: { name: { contains: q, mode: "insensitive" } } } },
            { member: { user: { email: { contains: q, mode: "insensitive" } } } },
          ],
        } : {}),
      },
      take: limit,
      orderBy: { issuedAt: "desc" },
      include: {
        member: { include: { user: { select: { name: true, email: true } }, graduatingSet: { select: { graduationYear: true } } } },
        attendance: { include: { meeting: { select: { title: true, startsAt: true } } } },
      },
    });
    return NextResponse.json({ credentials: credentials.map((credential) => {
      let signatureValid = false;
      try { signatureValid = verifyCredential(credential.payload as JsonValue, credential.signature, credential.signingKeyId); } catch { signatureValid = false; }
      return ({
      id: credential.id,
      publicId: credential.publicId,
      type: credential.type,
      issuedAt: credential.issuedAt,
      revokedAt: credential.revokedAt,
      signatureValid,
      revocationNote: credential.revocationNote,
      member: {
        name: credential.member.user.name,
        email: credential.member.user.email,
        membershipNumber: credential.member.membershipNumber,
        graduationYear: credential.member.graduatingSet.graduationYear,
        status: credential.member.status,
      },
      attendance: credential.attendance ? {
        meetingTitle: credential.attendance.meeting.title,
        meetingDate: credential.attendance.meeting.startsAt,
      } : null,
    }); }) });
  } catch (error) {
    if (error instanceof Error && error.message === "FORBIDDEN") return NextResponse.json({ error: "You do not have permission to manage credentials." }, { status: 403 });
    return NextResponse.json({ error: "Credential records could not be loaded." }, { status: 500 });
  }
}
