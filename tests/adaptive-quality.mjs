import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL || "http://127.0.0.1:5188/";
const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ["--use-angle=metal", "--enable-webgl", "--ignore-gpu-blocklist"] });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(600);
await page.locator("#start-btn").click();
await page.waitForFunction(() => document.querySelector("#hub")?.classList.contains("is-ready"));
await page.waitForTimeout(700);
const before = await page.evaluate(() => ({ ...window.__lililandWorld.quality }));
await page.evaluate(() => {
  const w = window.__lililandWorld;
  w.__origRenderOnce = w.renderOnce;
  w.renderOnce = function patched() {
    const until = performance.now() + 24;
    while (performance.now() < until) {
      // simulate a slow device frame
    }
    w.__origRenderOnce();
  };
});
await page.waitForFunction(() => window.__lililandWorld.quality.shadows === false || window.__lililandWorld.perfMonitor.done, { timeout: 30000 });
const lowered = await page.evaluate(() => ({
  quality: { ...window.__lililandWorld.quality },
  perf: { ...window.__lililandWorld.perfMonitor },
}));
await page.evaluate(() => {
  const w = window.__lililandWorld;
  w.renderOnce = w.__origRenderOnce;
});
await page.waitForTimeout(800);
const fps = await page.evaluate(async () => {
  const frames = [];
  let last = performance.now();
  const start = last;
  await new Promise((resolve) => {
    const tick = (now) => {
      frames.push(now - last);
      last = now;
      if (now - start < 1500) requestAnimationFrame(tick);
      else resolve();
    };
    requestAnimationFrame(tick);
  });
  const s = frames.slice(1).sort((a, b) => a - b);
  const avg = s.reduce((a, b) => a + b, 0) / s.length;
  return { fps: +(1000 / avg).toFixed(1), over33: s.filter((v) => v > 33).length };
});
console.log(JSON.stringify({ before, lowered, fpsAfterRecovery: fps, errors }, null, 2));
assert.equal(before.bloom, true);
assert.equal(before.pixelRatio, 1.25);
assert.equal(lowered.quality.bloom, false);
assert.equal(lowered.quality.pixelRatio, 1);
assert.equal(lowered.quality.shadows, false);
assert.ok(fps.fps >= 55);
assert.equal(errors.length, 0);
await browser.close();
