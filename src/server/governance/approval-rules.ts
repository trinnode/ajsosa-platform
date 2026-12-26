export type ApprovalDecision = "APPROVE" | "REJECT";
export type ApprovalRequestStatus = "PENDING" | "APPROVED" | "REJECTED";

export function resolveApprovalStatus(input: {
  decision: ApprovalDecision;
  approvalsBeforeDecision: number;
  requiredApprovals: number;
}): ApprovalRequestStatus {
  if (!Number.isInteger(input.approvalsBeforeDecision) || input.approvalsBeforeDecision < 0) {
    throw new Error("INVALID_APPROVAL_COUNT");
  }
  if (!Number.isInteger(input.requiredApprovals) || input.requiredApprovals < 1) {
    throw new Error("INVALID_APPROVAL_THRESHOLD");
  }
  if (input.decision === "REJECT") return "REJECTED";
  return input.approvalsBeforeDecision + 1 >= input.requiredApprovals ? "APPROVED" : "PENDING";
}
