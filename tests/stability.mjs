import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL || "http://127.0.0.1:5188/";
const results = {};

const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ["--use-angle=metal", "--enable-webgl", "--ignore-gpu-blocklist"] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const page = await context.newPage();
page.setDefaultTimeout(12000);
const cdp = await context.newCDPSession(page);
await cdp.send("Performance.enable");
const errors = [];
page.on("pageerror", (e) => errors.push(`[pageerror] ${e.message}`));
page.on("console", (m) => { if (m.type() === "error") errors.push(`[console] ${m.text()}`); });
await page.goto(BASE, { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(500);
await page.locator("#start-btn").click();
await page.waitForFunction(() => document.querySelector("#hub")?.classList.contains("is-ready"));
await page.waitForTimeout(1600);

async function metrics() {
  const { metrics: list } = await cdp.send("Performance.getMetrics");
  const m = Object.fromEntries(list.map((x) => [x.name, x.value]));
  const dom = await page.evaluate(() => ({
    domNodes: document.querySelectorAll("*").length,
    stageChildren: document.querySelector("#game-stage").childElementCount,
    fxChildren: document.querySelector("#fx-layer").childElementCount,
    toastChildren: document.querySelector("#toast-root").childElementCount,
    layerOpen: document.querySelector("#game-layer").classList.contains("is-open"),
    layerAria: document.querySelector("#game-layer").getAttribute("aria-hidden"),
    hubAria: document.querySelector("#hub").getAttribute("aria-hidden"),
    appScroll: [document.querySelector("#app").scrollLeft, document.querySelector("#app").scrollTop],
    layerScroll: [document.querySelector(".game-layer").scrollLeft, document.querySelector(".game-layer").scrollTop],
  }));
  return {
    jsHeapMB: +(m.JSHeapUsedSize / 1048576).toFixed(2),
    jsTotalMB: +(m.JSHeapTotalSize / 1048576).toFixed(2),
    eventListeners: m.JSEventListeners,
    nodes: m.Nodes,
    documents: m.Documents,
    ...dom,
  };
}

async function hubFps(ms = 1500) {
  return page.evaluate(async (duration) => {
    const frames = [];
    let last = performance.now();
    const start = last;
    await new Promise((resolve) => {
      const tick = (now) => {
        frames.push(now - last);
        last = now;
        if (now - start < duration) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
    const s = frames.slice(1).sort((a, b) => a - b);
    const avg = s.reduce((a, b) => a + b, 0) / s.length;
    return { frames: s.length, fps: +(1000 / avg).toFixed(1), p95: +s[Math.floor(s.length * 0.95)].toFixed(2), over33: s.filter((v) => v > 33).length };
  }, ms);
}

const waitLayerOpen = () => page.waitForFunction(() => {
  const l = document.querySelector("#game-layer");
  return l?.classList.contains("is-open") && getComputedStyle(l).visibility === "visible";
}, { timeout: 5000 });
const waitLayerClosed = () => page.waitForFunction(() => !document.querySelector("#game-layer")?.classList.contains("is-open"), { timeout: 4000 });

const baseline = await metrics();
results.baseline = baseline;
results.baselineFps = await hubFps();

// 1. Rapid open/close stress: 36 launches (6 rounds x 6 games), closing mid-mount/mid-play.
const ids = ["rhythm", "puzzle", "bounce", "seek", "draw", "build"];
let cycles = 0;
for (let round = 0; round < 6; round += 1) {
  for (const id of ids) {
    await page.locator(`.dock-game[data-game="${id}"]`).click();
    await waitLayerOpen();
    await page.waitForTimeout(40 + Math.floor(Math.random() * 180));
    if (id === "rhythm" && round % 2 === 0) {
      await page.locator(".rhythm-start").click().catch(() => {});
      await page.waitForTimeout(120);
    }
    if (id === "puzzle") {
      await page.locator(".puzzle-tile").first().click().catch(() => {});
    }
    if (id === "bounce") {
      const box = await page.locator(".bounce-canvas").boundingBox().catch(() => null);
      if (box) await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.8);
    }
    if (await page.locator("#game-layer").evaluate((el) => el.classList.contains("is-open"))) {
      await page.keyboard.press("Escape");
      await waitLayerClosed();
    }
    cycles += 1;
    await page.waitForTimeout(120);
  }
}
await page.waitForTimeout(2400);
results.cycles = cycles;
results.afterRapid = await metrics();
results.afterRapidFps = await hubFps();

// 2. Result + replay loops on seek (earns stars / confetti / focus flow repeatedly).
for (let i = 0; i < 5; i += 1) {
  await page.locator('.dock-game[data-game="seek"]').click();
  await waitLayerOpen();
  await page.waitForTimeout(500);
  const friends = await page.locator(".seek-friend").evaluateAll((els) => els.map((el) => el.dataset.friend));
  for (const id of friends) {
    await page.locator(`.seek-friend[data-friend="${id}"]`).click({ force: true });
    await page.waitForTimeout(90);
  }
  await page.waitForSelector(".game-result.is-open", { timeout: 5000 });
  if (i < 2) {
    await page.waitForTimeout(300);
    await page.locator("#result-replay").click();
    await page.waitForTimeout(400);
    assert.equal(await page.locator(".result-card").count(), 0);
    await page.locator("#game-back").click();
  } else {
    await page.locator("#result-home").click();
  }
  await waitLayerClosed();
  await page.waitForTimeout(700);
}
await page.waitForFunction(() => document.querySelector("#fx-layer")?.childElementCount === 0, { timeout: 6000 }).catch(() => {});
await page.waitForTimeout(1000);
results.afterReplayLoops = await metrics();
results.afterReplayLoopsFps = await hubFps();

// 3. Forced GC: heap should stay bounded (no undetached runtime closures).
await cdp.send("HeapProfiler.collectGarbage");
await page.waitForTimeout(300);
results.afterGc = await metrics();
results.errors = errors;
results.readyState = await page.evaluate(() => document.readyState);
console.log(JSON.stringify(results, null, 2));
assert.equal(results.afterRapid.stageChildren, 0);
assert.equal(results.afterRapid.layerOpen, false);
assert.equal(results.afterRapid.layerAria, "true");
assert.equal(results.afterRapid.hubAria, "false");
assert.equal(results.afterReplayLoops.layerOpen, false);
assert.equal(results.afterReplayLoops.stageChildren, 0);
assert.ok(results.afterRapidFps.fps >= 52, `hub fps after rapid cycles: ${results.afterRapidFps.fps}`);
assert.ok(results.afterReplayLoopsFps.fps >= 52, `hub fps after replay loops: ${results.afterReplayLoopsFps.fps}`);
assert.equal(errors.length, 0, `console/page errors: ${errors.join(" | ")}`);
assert.ok(results.afterGc.jsHeapMB < baseline.jsHeapMB + 25, `heap grew too much: ${baseline.jsHeapMB} -> ${results.afterGc.jsHeapMB}`);
assert.ok(results.afterGc.domNodes <= baseline.domNodes + 10, `DOM nodes leaked: ${baseline.domNodes} -> ${results.afterGc.domNodes}`);
assert.ok(results.afterGc.stageChildren === 0);
assert.ok(results.afterGc.fxChildren <= 3, `fx leftover: ${results.afterGc.fxChildren}`);

await context.close();
await browser.close();
