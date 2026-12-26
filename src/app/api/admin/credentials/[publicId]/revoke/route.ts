import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/server/governance/permissions";

const schema = z.object({ reason: z.string().trim().min(5).max(500) });

export async function POST(request: Request, context: { params: Promise<{ publicId: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Provide a clear credential revocation reason." }, { status: 400 });

  try {
    await requirePermission({ userId: session.user.id, permission: "credentials.manage" });
    const { publicId } = await context.params;
    const result = await prisma.$transaction(async (tx) => {
      const credential = await tx.credential.findUnique({
        where: { publicId },
        select: { id: true, type: true, revokedAt: true },
      });
      if (!credential) throw new Error("CREDENTIAL_NOT_FOUND");
      if (credential.revokedAt) throw new Error("CREDENTIAL_ALREADY_REVOKED");
      const revokedAt = new Date();
      const updated = await tx.credential.updateMany({
        where: { id: credential.id, revokedAt: null },
        data: { revokedAt, revocationNote: parsed.data.reason },
      });
      if (updated.count !== 1) throw new Error("CREDENTIAL_ALREADY_REVOKED");
      await tx.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "CREDENTIAL_REVOKED",
          entityType: "Credential",
          entityId: credential.id,
          metadata: { publicId, type: credential.type, reason: parsed.data.reason },
        },
      });
      return { publicId, type: credential.type, revokedAt };
    });
    return NextResponse.json({ success: true, credential: result });
  } catch (error) {
    const code = error instanceof Error ? error.message : "CREDENTIAL_REVOCATION_FAILED";
    if (code === "FORBIDDEN") return NextResponse.json({ error: "You do not have permission to revoke credentials." }, { status: 403 });
    if (code === "CREDENTIAL_NOT_FOUND") return NextResponse.json({ error: "Credential not found." }, { status: 404 });
    if (code === "CREDENTIAL_ALREADY_REVOKED") return NextResponse.json({ error: "This credential has already been revoked." }, { status: 409 });
    return NextResponse.json({ error: "Credential could not be revoked." }, { status: 500 });
  }
}
