import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const registrationSchema = z.object({
  graduationYear: z.number().int().min(1950).max(new Date().getFullYear() + 1),
  phone: z.string().trim().min(7).max(24),
  dateOfBirth: z.string().date().optional(),
});

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  const parsed = registrationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Check the graduation year, phone number and date of birth." }, { status: 400 });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.memberProfile.findUnique({ where: { userId: session.user.id } });
      if (existing) throw new Error("REGISTRATION_ALREADY_EXISTS");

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
          metadata: { graduationYear: member.graduatingSet.graduationYear },
        },
      });
      return member;
    });

    return NextResponse.json({ success: true, application: result }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "GRADUATING_SET_CLOSED") {
      return NextResponse.json({ error: "Registration for this graduating set is currently closed. Contact the association for assistance." }, { status: 409 });
    }
    if (error instanceof Error && error.message === "REGISTRATION_ALREADY_EXISTS") {
      return NextResponse.json({ error: "A membership application already exists for this account." }, { status: 409 });
    }
    return NextResponse.json({ error: "The membership application could not be submitted." }, { status: 500 });
  }
}
