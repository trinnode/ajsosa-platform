import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/redis";

const registrationSchema = z.object({
  graduationYear: z.number().int().min(1950).max(new Date().getFullYear() + 1),
  phone: z.string().trim().min(7).max(24),
  dateOfBirth: z.string().date().optional(),
  customFields: z.record(z.string(), z.unknown()).default({}),
});

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  try {
    const allowed = await enforceRateLimit({ key: "member:registration:" + session.user.id, limit: 5, windowSeconds: 3600 });
    if (!allowed) return NextResponse.json({ error: "You have submitted several registration attempts. Try again later." }, { status: 429 });
  } catch { return NextResponse.json({ error: "Registration protection is temporarily unavailable." }, { status: 503 }); }

  const parsed = registrationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Check the graduation year, phone number and date of birth." }, { status: 400 });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.memberProfile.findUnique({ where: { userId: session.user.id } });
      if (existing) throw new Error("REGISTRATION_ALREADY_EXISTS");

      const definitions = await tx.registrationField.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } });
      const submittedFields = parsed.data.customFields;
      const allowedKeys = new Set(definitions.map(field => field.key));
      if (Object.keys(submittedFields).some(key => !allowedKeys.has(key))) throw new Error("UNKNOWN_REGISTRATION_FIELD");
      const cleanedFields: Record<string, Prisma.InputJsonValue> = {};
      for (const field of definitions) {
        const raw = submittedFields[field.key];
        const missing = raw === undefined || raw === null || raw === "";
        if (missing || (typeof raw === "string" && raw.trim() === "")) {
          if (field.required) throw new Error("REQUIRED_FIELD:" + field.label);
          continue;
        }
        if (field.type === "CHECKBOX" && field.required && raw !== true) throw new Error("REQUIRED_FIELD:" + field.label);
        if (field.type === "TEXT" || field.type === "TEXTAREA" || field.type === "EMAIL" || field.type === "PHONE" || field.type === "DATE" || field.type === "SELECT") {
          if (typeof raw !== "string") throw new Error("INVALID_FIELD:" + field.label);
          const value = raw.trim();
          if (field.type === "TEXT" && value.length > 500) throw new Error("INVALID_FIELD:" + field.label);
          if (field.type === "TEXTAREA" && value.length > 3000) throw new Error("INVALID_FIELD:" + field.label);
          if (field.type === "EMAIL" && !z.string().email().safeParse(value).success) throw new Error("INVALID_FIELD:" + field.label);
          if (field.type === "PHONE" && !/^\\+?[0-9\\s().-]{7,24}$/.test(value)) throw new Error("INVALID_FIELD:" + field.label);
          if (field.type === "DATE" && !z.string().date().safeParse(value).success) throw new Error("INVALID_FIELD:" + field.label);
          if (field.type === "SELECT" && (!Array.isArray(field.options) || !field.options.includes(value))) throw new Error("INVALID_FIELD:" + field.label);
          cleanedFields[field.key] = value;
        } else if (field.type === "NUMBER") {
          if (typeof raw !== "number" || !Number.isFinite(raw)) throw new Error("INVALID_FIELD:" + field.label);
          cleanedFields[field.key] = raw;
        } else if (field.type === "CHECKBOX") {
          if (typeof raw !== "boolean") throw new Error("INVALID_FIELD:" + field.label);
          cleanedFields[field.key] = raw;
        }
      }

      const existingSet = await tx.graduatingSet.findUnique({ where: { graduationYear: parsed.data.graduationYear } });
      if (existingSet && !existingSet.isActive) throw new Error("GRADUATING_SET_CLOSED");

      const set = await tx.graduatingSet.upsert({
        where: { graduationYear: parsed.data.graduationYear },
        update: {},
        create: { graduationYear: parsed.data.graduationYear },
      });

      const member = await tx.memberProfile.create({
        data: {
          userId: session.user.id,
          graduatingSetId: set.id,
          phone: parsed.data.phone,
          dateOfBirth: parsed.data.dateOfBirth ? new Date(parsed.data.dateOfBirth) : null,
          customFields: Object.keys(cleanedFields).length ? cleanedFields : Prisma.DbNull,
          status: "PENDING",
        },
        select: { id: true, status: true, graduatingSet: { select: { graduationYear: true } } },
      });

      await tx.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "MEMBERSHIP_APPLICATION_SUBMITTED",
          entityType: "MemberProfile",
          entityId: member.id,
          metadata: { graduationYear: member.graduatingSet.graduationYear, customFieldKeys: Object.keys(cleanedFields) },
        },
      });
      return member;
    });

    return NextResponse.json({ success: true, application: result }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "GRADUATING_SET_CLOSED") {
      return NextResponse.json({ error: "Registration for this graduating set is currently closed. Contact the association for assistance." }, { status: 409 });
    }
    if (error instanceof Error && error.message === "UNKNOWN_REGISTRATION_FIELD") return NextResponse.json({ error: "The registration form has changed. Refresh and try again." }, { status: 400 });
    if (error instanceof Error && (error.message.startsWith("REQUIRED_FIELD:") || error.message.startsWith("INVALID_FIELD:"))) return NextResponse.json({ error: error.message.split(":").slice(1).join(":") + " needs attention." }, { status: 400 });
    if (error instanceof Error && error.message === "REGISTRATION_ALREADY_EXISTS") {
      return NextResponse.json({ error: "A membership application already exists for this account." }, { status: 409 });
    }
    return NextResponse.json({ error: "The membership application could not be submitted." }, { status: 500 });
  }
}
