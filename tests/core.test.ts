import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, randomUUID } from "node:crypto";
import { signCredential, verifyCredential } from "../src/server/credentials/signing";
import { resolveApprovalStatus } from "../src/server/governance/approval-rules";
import { resolveMembershipStatus } from "../src/server/membership/status-transition";
import { checkMalwareScanner, scanBufferWithClamAv } from "../src/lib/storage";
import { resolveEmailRetry } from "../src/server/notifications/retry";
import { prisma } from "../src/lib/prisma";
import { closeExpiredElections } from "../src/server/elections/close-expired";
import { buildEventRegistrationCsv } from "../src/server/events/csv";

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

test("event attendee CSV escapes cells and neutralises spreadsheet formulas", () => {
  const csv = buildEventRegistrationCsv([{
    name: '=HYPERLINK("https://example.invalid","Open")',
    membershipNumber: "AJSOSA-2026-000001",
    graduationYear: 2026,
    status: "CONFIRMED",
    registeredAt: new Date("2026-12-26T12:00:00.000Z"),
  }, {
    name: 'A Name, With "Quotes"\\nand a second line',
    membershipNumber: null,
    graduationYear: 2025,
    status: "WAITLISTED",
    registeredAt: "2026-12-26T13:00:00.000Z",
  }]);
  assert.match(csv, /"'=HYPERLINK\(""https:\/\/example\.invalid"",""Open""\)"/);
  assert.match(csv, /"A Name, With ""Quotes""\\nand a second line"/);
  assert.match(csv, /"","2025","WAITLISTED"/);
  assert.ok(csv.endsWith("\\r\\n"));
});

test("transactional email retries back off and dead-letter after the configured limit", () => {
  const now = new Date("2026-12-26T12:00:00.000Z");
  const first = resolveEmailRetry(1, now);
  assert.equal(first.status, "FAILED");
  assert.equal(first.terminal, false);
  assert.equal(first.nextAttemptAt.getTime() - now.getTime(), 30_000);
  const third = resolveEmailRetry(3, now);
  assert.equal(third.nextAttemptAt.getTime() - now.getTime(), 120_000);
  const exhausted = resolveEmailRetry(8, now);
  assert.equal(exhausted.status, "DEAD");
  assert.equal(exhausted.terminal, true);
  assert.throws(() => resolveEmailRetry(0, now), /INVALID_EMAIL_ATTEMPT/);
});

test("concurrent election expiry workers close once and write one audit event", {
  skip: process.env.ELECTION_DB_TESTS !== "true",
}, async () => {
  const now = new Date();
  let electionId: string | undefined;
  try {
    const election = await prisma.election.create({
      data: {
        title: "CI expiry race " + randomUUID(),
        scopeType: "ASSOCIATION",
        status: "OPEN",
        startsAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
        endsAt: new Date(now.getTime() - 60 * 60 * 1000),
        minimumAttendance: 0,
        requireDuesCurrent: false,
        allowOnlineVoting: true,
        allowPhysicalVoting: false,
        createdById: "ci-election-closure-test",
      },
      select: { id: true },
    });
    electionId = election.id;

    const closed = await Promise.all([closeExpiredElections(now), closeExpiredElections(now)]);
    assert.equal(closed.reduce((sum, count) => sum + count, 0), 1);
    const current = await prisma.election.findUnique({ where: { id: election.id }, select: { status: true } });
    assert.equal(current?.status, "CLOSED");
    const auditCount = await prisma.auditLog.count({
      where: { entityType: "Election", entityId: election.id, action: "ELECTION_AUTO_CLOSED" },
    });
    assert.equal(auditCount, 1);
  } finally {
    try {
      if (electionId) {
        await prisma.auditLog.deleteMany({ where: { entityType: "Election", entityId: electionId } });
        await prisma.election.delete({ where: { id: electionId } });
      }
    } finally {
      await prisma.$disconnect();
    }
  }
});
