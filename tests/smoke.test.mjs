import test from "node:test";
import assert from "node:assert/strict";

const base = process.env.SMOKE_BASE_URL || "http://localhost:3000";

async function get(path) {
  return fetch(new URL(path, base), { redirect: "manual" });
}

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
});

test("member and officer APIs reject unauthenticated requests", async () => {
  const paths = [
    "/api/me",
    "/api/me/attendance",
    "/api/me/announcements",
    "/api/me/credentials",
    "/api/me/directory",
    "/api/me/set",
    "/api/admin/members",
    "/api/admin/announcements",
    "/api/admin/elections",
  ];
  for (const path of paths) {
    const response = await get(path);
    assert.equal(response.status, 401, path + " must require authentication");
  }
});

test("public election results do not expose non-existent elections", async () => {
  const response = await get("/api/elections/not-a-real-election/results");
  assert.equal(response.status, 404);
});
