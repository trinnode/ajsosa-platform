import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requireAnyPermission, requirePermission } from "@/server/governance/permissions";

const querySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(["PENDING","ACTIVE","SUSPENDED","RESIGNED","DECEASED"]).optional(),
  graduationYear: z.coerce.number().int().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  const parsed = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return NextResponse.json({ error: "Invalid member search filters." }, { status: 400 });

  try {
    await requireAnyPermission({ userId: session.user.id, permissions: ["members.read", "members.manage"] });
    let canReadCustomFields = false;
    try { await requirePermission({ userId: session.user.id, permission: "members.manage" }); canReadCustomFields = true; } catch { canReadCustomFields = false; }
    const { q, status, graduationYear, limit } = parsed.data;
    const members = await prisma.memberProfile.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(graduationYear ? { graduatingSet: { graduationYear } } : {}),
        ...(q ? {
          OR: [
            { user: { name: { contains: q, mode: "insensitive" } } },
            { user: { email: { contains: q, mode: "insensitive" } } },
            { membershipNumber: { contains: q, mode: "insensitive" } },
            { phone: { contains: q } },
          ],
        } : {}),
      },
      take: limit,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        status: true,
        membershipNumber: true,
        phone: true,
        ...(canReadCustomFields ? { customFields: true } : {}),
        createdAt: true,
        approvedAt: true,
        user: { select: { name: true, email: true } },
        graduatingSet: { select: { graduationYear: true } },
        payments: { select: { category: true, status: true, amountMinor: true } },
      },
    });
    return NextResponse.json({
      members: members.map((member) => ({
        id: member.id,
        name: member.user.name,
        email: member.user.email,
        phone: member.phone,
        ...(canReadCustomFields ? { customFields: member.customFields } : {}),
        status: member.status,
        membershipNumber: member.membershipNumber,
        graduationYear: member.graduatingSet.graduationYear,
        createdAt: member.createdAt,
        approvedAt: member.approvedAt,
        registrationPaymentVerified: member.payments.some((payment) => payment.category === "REGISTRATION" && payment.status === "VERIFIED"),
      })),
    });
  } catch (error) {
    if (error instanceof Error && error.message === "FORBIDDEN") {
      return NextResponse.json({ error: "You do not have permission to view members." }, { status: 403 });
    }
    return NextResponse.json({ error: "Member search failed." }, { status: 500 });
  }
}
