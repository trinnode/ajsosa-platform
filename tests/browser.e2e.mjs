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

    const home = await page.goto(base, { waitUntil: "networkidle" });
    assert.equal(home?.status(), 200);
    assert.match(await page.locator("body").innerText(), /AJSOSA/i);
    assert.ok(await page.locator("a[href]").count() > 0, "homepage should expose navigable links");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(overflow, false, "mobile homepage must not overflow horizontally");

    const events = await page.goto(new URL("/events", base).toString(), { waitUntil: "networkidle" });
    assert.equal(events?.status(), 200);
    assert.match(await page.locator("body").innerText(), /event/i);

    const news = await page.goto(new URL("/news", base).toString(), { waitUntil: "networkidle" });
    assert.equal(news?.status(), 200);
    assert.match(await page.locator("body").innerText(), /news|journal|announcement/i);

    const login = await page.goto(new URL("/login", base).toString(), { waitUntil: "networkidle" });
    assert.equal(login?.status(), 200);
    assert.ok(await page.locator('input[type="email"]').count(), "login must expose an email input");
    assert.ok(await page.locator('input[type="password"]').count(), "login must expose a password input");

    await page.keyboard.press("Tab");
    assert.notEqual(await page.evaluate(() => document.activeElement?.tagName), "BODY", "keyboard focus must enter the page");
    assert.deepEqual(errors, [], "browser runtime should not emit uncaught page errors");
  } finally {
    await browser.close();
  }
});
