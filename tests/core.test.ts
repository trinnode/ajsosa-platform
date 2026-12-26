import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { signCredential, verifyCredential } from "../src/server/credentials/signing";
import { resolveApprovalStatus } from "../src/server/governance/approval-rules";
import { resolveMembershipStatus } from "../src/server/membership/status-transition";
import { checkMalwareScanner, scanBufferWithClamAv } from "../src/lib/storage";

test("Ed25519 credentials verify and reject altered claims", () => {
  const keys = generateKeyPairSync("ed25519");
  process.env.CREDENTIAL_SIGNING_KEY_ID = "test-key";
  process.env.CREDENTIAL_PRIVATE_KEY_BASE64 = keys.privateKey.export({ format: "der", type: "pkcs8" }).toString("base64");
  process.env.CREDENTIAL_PUBLIC_KEY_BASE64 = keys.publicKey.export({ format: "der", type: "spki" }).toString("base64");
  process.env.CREDENTIAL_PUBLIC_KEYS_JSON = "";
  const claims = { issuer: "AJSOSA", credentialType: "AJSOSA_MEMBERSHIP", subject: { membershipNumber: "AJSOSA-2026-000001" } };
  const signed = signCredential(claims);
  assert.equal(verifyCredential(claims, signed.signature, signed.signingKeyId), true);
  assert.equal(verifyCredential({ ...claims, subject: { membershipNumber: "AJSOSA-2026-000002" } }, signed.signature, signed.signingKeyId), false);
});

test("withdrawal approvals require the configured number of distinct approvals", () => {
  assert.equal(resolveApprovalStatus({ decision: "APPROVE", approvalsBeforeDecision: 0, requiredApprovals: 2 }), "PENDING");
  assert.equal(resolveApprovalStatus({ decision: "APPROVE", approvalsBeforeDecision: 1, requiredApprovals: 2 }), "APPROVED");
  assert.equal(resolveApprovalStatus({ decision: "REJECT", approvalsBeforeDecision: 0, requiredApprovals: 2 }), "REJECTED");
  assert.throws(() => resolveApprovalStatus({ decision: "APPROVE", approvalsBeforeDecision: 0, requiredApprovals: 0 }), /INVALID_APPROVAL_THRESHOLD/);
});

test("membership lifecycle does not permit issuing a new active state from a pending record", () => {
  assert.equal(resolveMembershipStatus({ action: "SUSPEND", currentStatus: "ACTIVE", membershipNumber: "AJSOSA-2026-000001" }), "SUSPENDED");
  assert.equal(resolveMembershipStatus({ action: "REINSTATE", currentStatus: "SUSPENDED", membershipNumber: "AJSOSA-2026-000001" }), "ACTIVE");
  assert.throws(() => resolveMembershipStatus({ action: "REINSTATE", currentStatus: "RESIGNED", membershipNumber: "AJSOSA-2026-000001" }), /REINSTATEMENT_NOT_ALLOWED/);
  assert.throws(() => resolveMembershipStatus({ action: "RESIGN", currentStatus: "PENDING", membershipNumber: null }), /ACTIVE_MEMBER_REQUIRED/);
});


test("ClamAV health probe, clean scan and EICAR detection work", { skip: !process.env.CLAMD_HOST }, async () => {
  assert.equal(await checkMalwareScanner(), true);
  assert.equal(await scanBufferWithClamAv(Buffer.from("AJSOSA clean content scanner test")), "CLEAN");
  const eicar = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";
  assert.equal(await scanBufferWithClamAv(Buffer.from(eicar)), "INFECTED");
});
