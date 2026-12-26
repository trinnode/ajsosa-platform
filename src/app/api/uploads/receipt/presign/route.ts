import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/redis";
import { prisma } from "@/lib/prisma";
import { createPrivateUploadUrl } from "@/lib/storage";

const schema = z.object({
  fileName: z.string().trim().min(1).max(180),
  contentType: z.enum(["image/jpeg","image/png","application/pdf"]),
  fileSize: z.number().int().positive().max(5 * 1024 * 1024),
});

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  try {
    const allowed = await enforceRateLimit({ key: "receipt:presign:" + session.user.id, limit: 10, windowSeconds: 3600 });
    if (!allowed) return NextResponse.json({ error: "Receipt upload limit reached. Try again later." }, { status: 429 });
  } catch {
    return NextResponse.json({ error: "Upload protection is temporarily unavailable." }, { status: 503 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Choose a JPG, PNG or PDF receipt up to five megabytes." }, { status: 400 });

  const member = await prisma.memberProfile.findUnique({
    where: { userId: session.user.id },
    select: { id: true, status: true },
  });
  if (!member) return NextResponse.json({ error: "Complete your membership application first." }, { status: 404 });
  if (member.status !== "ACTIVE") return NextResponse.json({ error: "An approved active membership is required to upload a payment receipt." }, { status: 403 });

  const extension = parsed.data.contentType === "image/jpeg" ? "jpg" : parsed.data.contentType === "image/png" ? "png" : "pdf";
  const objectKey = `staging/receipts/${member.id}/${randomUUID()}.${extension}`;

  try {
    const signed = await createPrivateUploadUrl({ objectKey, contentType: parsed.data.contentType, contentLength: parsed.data.fileSize });
    return NextResponse.json({ ...signed, objectKey, fileSizeLimit: 5 * 1024 * 1024 });
  } catch {
    return NextResponse.json({ error: "Receipt storage is not available. Please contact the association." }, { status: 503 });
  }
}
