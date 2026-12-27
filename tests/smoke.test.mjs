import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const base = process.env.SMOKE_BASE_URL || "http://localhost:3000";

async function get(path) {
  return fetch(new URL(path, base), { redirect: "manual" });
}

test("liveness endpoint is independent of downstream service readiness", async () => {
  const response = await get("/api/health/live");
  assert.equal(response.status, 200);
  const health = await response.json();
  assert.equal(health.status, "ok");
  assert.equal(health.check, "liveness");
});

test("public homepage is served", async () => {
  const response = await get("/");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /AJSOSA/i);
});

test("public announcement index is served from the database", async () => {
  const response = await get("/news");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /THE AJSOSA JOURNAL/i);
});

test("readiness reports healthy database, Redis and configured signing", async () => {
  const response = await get("/api/health");
  assert.equal(response.status, 200);
  const health = await response.json();
  assert.equal(health.status, "ok");
  assert.equal(health.checks.database, "connected");
  assert.equal(health.checks.redis, "connected");
  assert.equal(health.checks.configuration.credentialSigning, "configured");
  assert.equal(health.checks.configuration.malwareScanning, "configured");
});

test("public registration form definitions are served safely", async () => {
  const response = await get("/api/registration-fields");
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.ok(Array.isArray(result.fields));
});

test("new accounts can register and sign in without email verification or SMTP", async () => {
  const email = `auth-smoke-${randomUUID()}@example.org`;
  const password = "AJSOSA-test-password-2026";

  const registration = await fetch(new URL("/api/auth/sign-up/email", base), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Auth Smoke Test", email, password }),
  });
  assert.equal(registration.status, 200, await registration.text().catch(() => ""));
  const registrationResult = await registration.json();
  assert.equal(registrationResult.user?.email, email);
  assert.equal(registrationResult.user?.emailVerified, false);

  const login = await fetch(new URL("/api/auth/sign-in/email", base), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(login.status, 200, await login.text().catch(() => ""));
  const loginResult = await login.json();
  assert.equal(loginResult.user?.email, email);
});

test("member and officer APIs reject unauthenticated requests", async () => {
  const paths = [
    "/api/me",
    "/api/me/attendance",
    "/api/me/announcements",
    "/api/me/notifications",
    "/api/me/email-preferences",
    "/api/me/credentials",
    "/api/me/directory",
    "/api/me/set",
    "/api/admin/access",
    "/api/admin/overview",
    "/api/admin/members",
    "/api/admin/announcements",
    "/api/admin/registration-fields",
    "/api/admin/elections",
  ];
  for (const path of paths) {
    const response = await get(path);
    assert.equal(response.status, 401, path + " must require authentication");
  }
});

test("member and officer write endpoints reject unauthenticated requests", async () => {
  const requests = [
    ["/api/me/privacy", "PATCH", { directoryVisible: false, directoryEmailVisible: false, directoryPhoneVisible: false }],
    ["/api/elections/not-a-real-election/ballot", "POST", { votes: [] }],
    ["/api/admin/elections/not-a-real-election/physical-ballot", "POST", { membershipNumber: "AJSOSA-0001", votes: [] }],
    ["/api/payments/paystack/initialize", "POST", { obligationId: "not-real", amountMinor: 100 }],
  ];
  for (const [path, method, body] of requests) {
    const response = await fetch(new URL(path, base), { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    assert.equal(response.status, 401, path + " must require authentication");
  }
});

test("public election results do not expose non-existent elections", async () => {
  const response = await get("/api/elections/not-a-real-election/results");
  assert.equal(response.status, 404);
});

test("public events page and event feed are served", async () => {
  const page = await get("/events");
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /GATHER, CONNECT, TAKE PART/i);
  const feed = await get("/api/events");
  assert.equal(feed.status, 200);
  const result = await feed.json();
  assert.ok(Array.isArray(result.events));
});

test("event administration and content uploads reject unauthenticated requests", async () => {
  const requests = [
    ["/api/admin/events", "GET"],
    ["/api/admin/events", "POST"],
    ["/api/admin/events/not-a-real-event", "PATCH"],
    ["/api/admin/events/not-a-real-event/registrations", "GET"],
    ["/api/admin/events/not-a-real-event/registrations/export", "GET"],
    ["/api/admin/events/not-a-real-event/registrations/not-a-real-registration", "PATCH"],
    ["/api/uploads/content/presign", "POST"],
    ["/api/uploads/receipt/presign", "POST"],
    ["/api/payments/manual", "POST"],
    ["/api/events/not-a-real-event/register", "POST"],
  ];
  for (const [path, method] of requests) {
    const response = await fetch(new URL(path, base), { method, headers: { "Content-Type": "application/json" }, body: ["POST", "PATCH"].includes(method) ? JSON.stringify({}) : undefined });
    assert.equal(response.status, 401, path + " must require authentication");
  }
});
