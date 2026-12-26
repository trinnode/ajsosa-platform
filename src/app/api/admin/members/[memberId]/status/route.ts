import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/server/governance/permissions";

const schema = z.object({
  action: z.enum(["SUSPEND", "RESIGN", "MARK_DECEASED", "REINSTATE"]),
  reason: z.string().trim().min(5).max(500),
});

export async function POST(request: Request, context: { params: Promise<{ memberId: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Choose a valid membership action and provide a reason." }, { status: 400 });

  try {
    await requirePermission({ userId: session.user.id, permission: "members.manage" });
    const { memberId } = await context.params;
    const target = parsed.data.action === "SUSPEND" ? "SUSPENDED"
      : parsed.data.action === "RESIGN" ? "RESIGNED"
        : parsed.data.action === "MARK_DECEASED" ? "DECEASED" : "ACTIVE";

    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.memberProfile.findUnique({
        where: { id: memberId },
        select: { id: true, status: true, membershipNumber: true },
      });
      if (!current) throw new Error("MEMBER_NOT_FOUND");

      if (parsed.data.action === "REINSTATE") {
        if (current.status !== "SUSPENDED" || !current.membershipNumber) throw new Error("REINSTATEMENT_NOT_ALLOWED");
      } else if (current.status !== "ACTIVE" || !current.membershipNumber) {
        throw new Error("ACTIVE_MEMBER_REQUIRED");
      }

      const changed = await tx.memberProfile.updateMany({
        where: { id: memberId, status: current.status },
        data: { status: target },
      });
      if (changed.count !== 1) throw new Error("MEMBERSHIP_STATE_CHANGED");
      const updated = await tx.memberProfile.findUniqueOrThrow({
        where: { id: memberId },
        select: { id: true, status: true, membershipNumber: true },
      });
      await tx.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "MEMBERSHIP_STATUS_CHANGED",
          entityType: "MemberProfile",
          entityId: memberId,
          metadata: { previousStatus: current.status, status: target, action: parsed.data.action, reason: parsed.data.reason },
        },
      });
      return updated;
    });

    return NextResponse.json({ success: true, member: result });
  } catch (error) {
    const code = error instanceof Error ? error.message : "MEMBERSHIP_STATUS_UPDATE_FAILED";
    const messages: Record<string, string> = {
      FORBIDDEN: "You do not have permission to manage membership status.",
      MEMBER_NOT_FOUND: "Member record not found.",
      ACTIVE_MEMBER_REQUIRED: "Only active members with an issued membership number can be suspended, resigned or marked deceased.",
      MEMBERSHIP_STATE_CHANGED: "The membership status changed in another session. Refresh and try again.",
      REINSTATEMENT_NOT_ALLOWED: "Only a suspended member with an existing membership number can be reinstated.",
    };
    const status = code === "FORBIDDEN" ? 403 : code === "MEMBER_NOT_FOUND" ? 404 : code === "ACTIVE_MEMBER_REQUIRED" || code === "REINSTATEMENT_NOT_ALLOWED" || code === "MEMBERSHIP_STATE_CHANGED" ? 409 : 500;
    return NextResponse.json({ error: messages[code] || "Membership status could not be updated." }, { status });
  }
}
