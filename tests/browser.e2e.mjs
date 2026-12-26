import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = process.env.E2E_BASE_URL || "http://localhost:3000";

test("public journeys render and remain usable on mobile", async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));

    const home = await page.goto(base, { waitUntil: "domcontentloaded" });
    assert.equal(home?.status(), 200);
    await page.getByText("AJSOSA", { exact: true }).first().waitFor({ state: "visible" });
    assert.match(await page.locator("body").innerText(), /AJSOSA/i);
    assert.ok(await page.locator("a[href]").count() > 0, "homepage should expose navigable links");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(overflow, false, "mobile homepage must not overflow horizontally");

    const events = await page.goto(new URL("/events", base).toString(), { waitUntil: "domcontentloaded" });
    assert.equal(events?.status(), 200);
    assert.match(await page.locator("body").innerText(), /event/i);

    const news = await page.goto(new URL("/news", base).toString(), { waitUntil: "domcontentloaded" });
    assert.equal(news?.status(), 200);
    assert.match(await page.locator("body").innerText(), /news|journal|announcement/i);

    const login = await page.goto(new URL("/login", base).toString(), { waitUntil: "domcontentloaded" });
    assert.equal(login?.status(), 200);
    assert.ok(await page.locator('input[type="email"]').count(), "login must expose an email input");
    assert.ok(await page.locator('input[type="password"]').count(), "login must expose a password input");

    await page.keyboard.press("Tab");
    assert.notEqual(await page.evaluate(() => document.activeElement?.tagName), "BODY", "keyboard focus must enter the page");
    const portal = await page.goto(new URL("/portal", base).toString(), { waitUntil: "domcontentloaded" });
    assert.ok(portal?.status() === 200 || portal?.status() === 307 || portal?.status() === 308);
    await page.waitForURL(url => url.pathname.includes("/login"), { timeout: 5000 });
    assert.match(new URL(page.url()).pathname, /login/, "unauthenticated member portal access must redirect to login");
    const protectedApi = await page.request.get(new URL("/api/me/email-preferences", base).toString());
    assert.equal(protectedApi.status(), 401, "member preference API must reject unauthenticated requests");

    await page.goto(base, { waitUntil: "domcontentloaded" });
    await page.setViewportSize({ width: 1440, height: 900 });
    const desktopOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(desktopOverflow, false, "desktop layout must not overflow horizontally");
    assert.deepEqual(errors, [], "browser runtime should not emit uncaught page errors");
  } finally {
    await browser.close();
  }
});
