import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/redis";
import { createPrivateUploadUrl } from "@/lib/storage";
import { hasPermission } from "@/server/governance/permissions";

const schema = z.object({
  kind: z.enum(["ANNOUNCEMENT", "EVENT"]),
  audience: z.enum(["PUBLIC", "MEMBERS", "SET"]),
  graduatingSetId: z.string().optional(),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp", "application/pdf"]),
  fileSize: z.number().int().positive().max(10 * 1024 * 1024),
}).superRefine((value, ctx) => {
  if (value.audience === "SET" && !value.graduatingSetId) ctx.addIssue({ code: "custom", path: ["graduatingSetId"], message: "Choose a graduating set." });
  if (value.audience !== "SET" && value.graduatingSetId) ctx.addIssue({ code: "custom", path: ["graduatingSetId"], message: "A set is only valid for set content." });
});

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid upload details." }, { status: 400 });
  const data = parsed.data;
  const permission = data.kind === "ANNOUNCEMENT" ? "announcements.manage" : "meetings.manage";
  const scopeType = data.audience === "SET" ? "SET" : "ASSOCIATION";
  try {
    if (!(await hasPermission({ userId: session.user.id, permission, scopeType, scopeId: data.audience === "SET" ? data.graduatingSetId : null }))) {
      return NextResponse.json({ error: "You do not have permission to upload media for this audience." }, { status: 403 });
    }
    if (!(await enforceRateLimit({ key: "content:presign:" + session.user.id, limit: 30, windowSeconds: 3600 }))) {
      return NextResponse.json({ error: "Content upload limit reached. Try again later." }, { status: 429 });
    }
    const extension = data.contentType === "image/jpeg" ? "jpg" : data.contentType === "image/png" ? "png" : data.contentType === "image/webp" ? "webp" : "pdf";
    const objectKey = "staging/content/" + session.user.id + "/" + randomUUID() + "." + extension;
    const signed = await createPrivateUploadUrl({ objectKey, contentType: data.contentType, contentLength: data.fileSize });
    return NextResponse.json({ ...signed, objectKey, fileSizeLimit: 10 * 1024 * 1024 });
  } catch {
    return NextResponse.json({ error: "Upload protection or private storage is unavailable." }, { status: 503 });
  }
}
