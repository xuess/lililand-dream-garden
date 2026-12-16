import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL || "http://127.0.0.1:5188/";
const browser = await chromium.launch({ headless: true, executablePath: CHROME });

// 1) WebGL unavailable -> CSS fallback garden + playable 2D games.
{
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));
  await page.addInitScript(() => {
    localStorage.clear();
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function patched(type, ...args) {
      if (typeof type === "string" && type.toLowerCase().includes("webgl")) return null;
      return original.call(this, type, ...args);
    };
  });
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(700);
  const fallback = await page.evaluate(() => ({
    fallbackClass: document.querySelector("#world-shell").classList.contains("is-fallback"),
    garden: Boolean(document.querySelector(".fallback-garden")),
    world: typeof window.__lililandWorld,
    canvasHidden: getComputedStyle(document.querySelector("#world-canvas")).display === "none",
  }));
  assert.equal(fallback.fallbackClass, true);
  assert.equal(fallback.garden, true);
  assert.equal(fallback.world, "undefined");
  assert.equal(fallback.canvasHidden, true);
  await page.locator("#start-btn").click();
  await page.waitForFunction(() => document.querySelector("#hub")?.classList.contains("is-ready"));
  await page.waitForTimeout(600);
  assert.equal(await page.locator(".dock-game").count(), 6);
  // Game is still fully playable without WebGL.
  await page.locator('.dock-game[data-game="seek"]').click();
  await page.waitForFunction(() => document.querySelector("#game-layer")?.classList.contains("is-open"));
  await page.waitForTimeout(500);
  const friends = await page.locator(".seek-friend").evaluateAll((els) => els.map((el) => el.dataset.friend));
  for (const id of friends) {
    await page.locator(`.seek-friend[data-friend="${id}"]`).click({ force: true });
    await page.waitForTimeout(100);
  }
  await page.waitForSelector(".game-result.is-open", { timeout: 5000 });
  assert.equal(await page.locator(".result-star.on").count(), 3);
  assert.equal(pageErrors.length, 0, pageErrors.join(" | "));
  console.log("webgl-fallback", JSON.stringify({ ok: true, fallback }));
  await context.close();
}

// 2) localStorage blocked -> no crash, progress works in memory for the session.
{
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw new DOMException("Storage disabled for test", "SecurityError");
      },
    });
  });
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  await page.locator("#start-btn").click();
  await page.waitForFunction(() => document.querySelector("#hub")?.classList.contains("is-ready"));
  await page.waitForTimeout(500);
  await page.locator('.dock-game[data-game="seek"]').click();
  await page.waitForFunction(() => document.querySelector("#game-layer")?.classList.contains("is-open"));
  await page.waitForTimeout(500);
  const friends = await page.locator(".seek-friend").evaluateAll((els) => els.map((el) => el.dataset.friend));
  for (const id of friends) {
    await page.locator(`.seek-friend[data-friend="${id}"]`).click({ force: true });
    await page.waitForTimeout(90);
  }
  await page.waitForSelector(".game-result.is-open", { timeout: 5000 });
  assert.equal(await page.locator(".result-star.on").count(), 3);
  await page.locator("#result-home").click();
  await page.waitForTimeout(600);
  assert.equal(await page.locator("#star-count").innerText(), "3");
  assert.equal(pageErrors.length, 0, pageErrors.join(" | "));
  console.log("localstorage-blocked", JSON.stringify({ ok: true }));
  await context.close();
}

// 3) Reduced-motion preference + offline after load.
{
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));
  const externalRequests = [];
  page.on("request", (req) => {
    if (!req.url().startsWith(BASE.replace(/\/$/, ""))) externalRequests.push(req.url());
  });
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(500);
  await page.locator("#start-btn").click();
  await page.waitForFunction(() => document.querySelector("#hub")?.classList.contains("is-ready"));
  await page.waitForTimeout(500);
  await context.setOffline(true);
  await page.locator('.dock-game[data-game="puzzle"]').click();
  await page.waitForFunction(() => document.querySelector("#game-layer")?.classList.contains("is-open"));
  await page.waitForTimeout(450);
  await page.locator('.puzzle-size[data-size="2"]').click();
  await page.waitForTimeout(250);
  for (let i = 0; i < 4; i += 1) {
    const pieces = await page.locator(".puzzle-tile").evaluateAll((els) => els.map((el) => Number(el.dataset.piece)));
    if (pieces[i] === i) continue;
    const j = pieces.indexOf(i);
    await page.locator(`.puzzle-tile[data-pos="${i}"]`).click();
    await page.locator(`.puzzle-tile[data-pos="${j}"]`).click();
    await page.waitForTimeout(360);
  }
  await page.waitForSelector(".game-result.is-open", { timeout: 5000 });
  assert.equal(await page.locator(".result-star.on").count(), 3);
  assert.equal(pageErrors.length, 0, pageErrors.join(" | "));
  assert.equal(externalRequests.length, 0, `external requests: ${externalRequests.join(", ")}`);
  console.log("reduced-motion+offline", JSON.stringify({ ok: true, externalRequests }));
  await context.close();
}

await browser.close();
