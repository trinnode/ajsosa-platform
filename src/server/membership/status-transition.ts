export type MembershipAction = "SUSPEND" | "RESIGN" | "MARK_DECEASED" | "REINSTATE";
export type ManagedMembershipStatus = "PENDING" | "ACTIVE" | "SUSPENDED" | "RESIGNED" | "DECEASED";

export function resolveMembershipStatus(input: {
  action: MembershipAction;
  currentStatus: ManagedMembershipStatus;
  membershipNumber: string | null;
}): ManagedMembershipStatus {
  if (input.action === "REINSTATE") {
    if (input.currentStatus !== "SUSPENDED" || !input.membershipNumber) {
      throw new Error("REINSTATEMENT_NOT_ALLOWED");
    }
    return "ACTIVE";
  }
  if (input.currentStatus !== "ACTIVE" || !input.membershipNumber) {
    throw new Error("ACTIVE_MEMBER_REQUIRED");
  }
  if (input.action === "SUSPEND") return "SUSPENDED";
  if (input.action === "RESIGN") return "RESIGNED";
  return "DECEASED";
}
