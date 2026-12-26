import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { requirePermission } from "@/server/governance/permissions";
import { issueMembershipNumber } from "@/server/membership/issue-membership-number";

export async function POST(_request: Request, context: { params: Promise<{ memberId: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  try {
    await requirePermission({ userId: session.user.id, permission: "members.manage" });
    const { memberId } = await context.params;
    const membershipNumber = await issueMembershipNumber(memberId, session.user.id);
    return NextResponse.json({ success: true, membershipNumber }, { status: 201 });
  } catch (error) {
    const code = error instanceof Error ? error.message : "MEMBERSHIP_ISSUANCE_FAILED";
    const messages: Record<string, string> = {
      FORBIDDEN: "You do not have permission to issue membership credentials.",
      MEMBER_NOT_FOUND: "Member record not found.",
      REGISTRATION_NOT_APPROVED: "The membership application must be approved first.",
      MEMBERSHIP_NOT_ELIGIBLE: "Only pending applications can receive a new membership credential.",
      EMAIL_NOT_VERIFIED: "The member must verify their email address before membership can be issued.",
      REGISTRATION_PAYMENT_NOT_VERIFIED: "The registration payment must be verified first.",
      MEMBERSHIP_NUMBER_ALLOCATION_FAILED: "A unique membership number could not be allocated.",
    };
    const status = code === "FORBIDDEN" ? 403 : code === "MEMBER_NOT_FOUND" ? 404 : 400;
    return NextResponse.json({ error: messages[code] || "Membership credential issuance failed." }, { status });
  }
}
