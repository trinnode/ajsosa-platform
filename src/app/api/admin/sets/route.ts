import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/server/governance/permissions";

const createSchema = z.object({
  graduationYear: z.number().int().min(1950).max(new Date().getFullYear() + 1),
  name: z.string().trim().max(100).optional(),
});

const updateSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().max(100).nullable().optional(),
  isActive: z.boolean().optional(),
}).refine((value) => value.name !== undefined || value.isActive !== undefined, {
  message: "Provide a name or active status to update.",
});

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  try {
    await requirePermission({ userId: session.user.id, permission: "sets.manage" });
    const sets = await prisma.graduatingSet.findMany({
      orderBy: { graduationYear: "desc" },
      include: { _count: { select: { members: true, meetings: true } } },
    });
    return NextResponse.json({ sets: sets.map((set) => ({
      id: set.id,
      graduationYear: set.graduationYear,
      name: set.name,
      isActive: set.isActive,
      memberCount: set._count.members,
      meetingCount: set._count.meetings,
      createdAt: set.createdAt,
    })) });
  } catch (error) {
    if (error instanceof Error && error.message === "FORBIDDEN") return NextResponse.json({ error: "You do not have permission to manage graduating sets." }, { status: 403 });
    return NextResponse.json({ error: "Graduating sets could not be loaded." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid graduating year and optional set name." }, { status: 400 });
  try {
    await requirePermission({ userId: session.user.id, permission: "sets.manage" });
    const set = await prisma.$transaction(async (tx) => {
      const created = await tx.graduatingSet.create({ data: parsed.data });
      await tx.auditLog.create({ data: {
        actorId: session.user.id,
        action: "GRADUATING_SET_CREATED",
        entityType: "GraduatingSet",
        entityId: created.id,
        metadata: { graduationYear: created.graduationYear, name: created.name },
      } });
      return created;
    });
    return NextResponse.json({ success: true, set }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "FORBIDDEN") return NextResponse.json({ error: "You do not have permission to create graduating sets." }, { status: 403 });
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return NextResponse.json({ error: "A graduating set already exists for that year." }, { status: 409 });
    return NextResponse.json({ error: "Graduating set could not be created." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Provide a valid set and at least one field to update." }, { status: 400 });
  try {
    await requirePermission({ userId: session.user.id, permission: "sets.manage" });
    const set = await prisma.$transaction(async (tx) => {
      const current = await tx.graduatingSet.findUnique({ where: { id: parsed.data.id } });
      if (!current) throw new Error("SET_NOT_FOUND");
      const updated = await tx.graduatingSet.update({
        where: { id: current.id },
        data: {
          ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
          ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
        },
      });
      await tx.auditLog.create({ data: {
        actorId: session.user.id,
        action: "GRADUATING_SET_UPDATED",
        entityType: "GraduatingSet",
        entityId: current.id,
        metadata: { previousActive: current.isActive, isActive: updated.isActive, name: updated.name },
      } });
      return updated;
    });
    return NextResponse.json({ success: true, set });
  } catch (error) {
    if (error instanceof Error && error.message === "FORBIDDEN") return NextResponse.json({ error: "You do not have permission to update graduating sets." }, { status: 403 });
    if (error instanceof Error && error.message === "SET_NOT_FOUND") return NextResponse.json({ error: "Graduating set not found." }, { status: 404 });
    return NextResponse.json({ error: "Graduating set could not be updated." }, { status: 500 });
  }
}
