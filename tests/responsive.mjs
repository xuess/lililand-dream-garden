import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL || "http://127.0.0.1:5188/";
const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ["--use-angle=metal", "--enable-webgl", "--ignore-gpu-blocklist"] });

const layouts = [
  { name: "phone-portrait", width: 390, height: 844, dpr: 2, mobile: true },
  { name: "phone-narrow", width: 320, height: 568, dpr: 2, mobile: true },
  { name: "phone-landscape", width: 844, height: 390, dpr: 2, mobile: true },
  { name: "tablet-portrait", width: 820, height: 1180, dpr: 2, mobile: true },
  { name: "tablet-landscape", width: 1024, height: 768, dpr: 2, mobile: true },
  { name: "desktop-1080p", width: 1920, height: 1080, dpr: 1, mobile: false },
];

const report = [];
const allErrors = [];

for (const layout of layouts) {
  const context = await browser.newContext({
    viewport: { width: layout.width, height: layout.height },
    deviceScaleFactor: layout.dpr,
    isMobile: layout.mobile,
    hasTouch: layout.mobile,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  const issues = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(500);
  const act = async (loc) => (layout.mobile ? loc.tap() : loc.click());
  const vp = layout;

  const checkBox = async (selector, label, { allowOffscreen = false } = {}) => {
    const loc = page.locator(selector).first();
    if (!(await loc.count())) {
      issues.push(`${label}: missing ${selector}`);
      return;
    }
    const visible = await loc.isVisible().catch(() => false);
    if (!visible) {
      issues.push(`${label}: not visible ${selector}`);
      return;
    }
    const r = await loc.evaluate((el) => {
      const b = el.getBoundingClientRect();
      return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, w: b.width, h: b.height };
    });
    const ok = r.left >= -1.5 && r.right <= vp.width + 1.5 && r.top >= -1.5 && r.bottom <= vp.height + 1.5;
    if (!ok && !allowOffscreen) {
      issues.push(`${label}: ${selector} out of viewport ${JSON.stringify(r)}`);
    }
    return r;
  };

  // Landing
  await checkBox(".landing-title", "landing");
  await checkBox("#start-btn", "landing");
  const landingOverflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  if (landingOverflow) issues.push("landing horizontal overflow");

  await act(page.locator("#start-btn"));
  await page.waitForFunction(() => document.querySelector("#hub")?.classList.contains("is-ready"));
  // Let the dock/bubble entrance animations settle before measuring layers.
  await page.waitForTimeout(1800);
  await checkBox("#game-dock", "hub");
  await checkBox("#star-jar", "hub");
  const hubLayerIssues = await page.evaluate(() => {
    const box = (selector) => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return null;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    };
    const overlap = (a, b) =>
      a && b && a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
    const bubble = box("#mascot-bubble");
    const dock = box("#game-dock");
    const footer = box(".hub-footer");
    const intro = box(".hub-intro");
    const hud = box(".hud");
    const issues = [];
    if (overlap(bubble, dock)) issues.push("mascot bubble overlaps game dock");
    if (overlap(footer, dock)) issues.push("hub footer overlaps game dock");
    if (overlap(intro, hud)) issues.push("hub intro overlaps HUD");
    return issues;
  });
  issues.push(...hubLayerIssues);
  const hubOverflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  if (hubOverflow) issues.push("hub horizontal overflow");

  const gameChecks = {
    rhythm: async () => {
      await checkBox(".rhythm-field", "rhythm");
      await checkBox(".rhythm-start", "rhythm");
      await checkBox(".rhythm-pads", "rhythm");
    },
    puzzle: async () => {
      await checkBox(".puzzle-board-wrap", "puzzle");
      await checkBox(".puzzle-actions", "puzzle");
      await checkBox(".puzzle-peek", "puzzle");
    },
    bounce: async () => {
      await checkBox(".bounce-canvas", "bounce");
      await checkBox(".bounce-hud", "bounce");
      await checkBox(".bounce-reset", "bounce");
    },
    seek: async () => {
      await checkBox(".seek-heading", "seek");
      await checkBox(".seek-tray", "seek");
      await checkBox(".seek-hint-button", "seek");
      if ((await page.locator(".seek-friend").count()) !== 6) issues.push("seek: target count != 6");
    },
    draw: async () => {
      await checkBox(".draw-canvas-frame", "draw");
      await checkBox(".draw-finish", "draw");
      await checkBox(".draw-dock", "draw");
      const stamps = page.locator(".draw-stamp");
      const n = await stamps.count();
      for (const i of [0, n - 1]) {
        const r = await stamps.nth(i).evaluate((el) => {
          const b = el.getBoundingClientRect();
          return { left: b.left, top: b.top, right: b.right, bottom: b.bottom };
        });
        if (r.left < -1 || r.right > vp.width + 1 || r.bottom > vp.height + 1) {
          issues.push(`draw: stamp ${i} clipped ${JSON.stringify(r)}`);
        }
      }
    },
    build: async () => {
      await checkBox(".build-canvas", "build");
      await checkBox(".build-finish-button", "build");
      await checkBox(".build-dock", "build");
      await checkBox(".build-eraser", "build");
    },
  };

  const games = {};
  for (const id of Object.keys(gameChecks)) {
    await act(page.locator(`.dock-game[data-game="${id}"]`));
    await page.waitForFunction(() => {
      const l = document.querySelector("#game-layer");
      return l?.classList.contains("is-open") && getComputedStyle(l).visibility === "visible";
    });
    await page.waitForTimeout(550);
    const stageOverflow = await page.locator("#game-stage").evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight }));
    if (stageOverflow.sw > stageOverflow.cw + 1) issues.push(`${id}: stage horizontal overflow ${stageOverflow.sw}/${stageOverflow.cw}`);
    if (stageOverflow.sh > stageOverflow.ch + 1) issues.push(`${id}: stage vertical overflow ${stageOverflow.sh}/${stageOverflow.ch}`);
    await gameChecks[id]();
    const header = await page.evaluate(() => {
      const h = document.querySelector(".game-heading").getBoundingClientRect();
      const tools = document.querySelector(".game-header-tools").getBoundingClientRect();
      const back = document.querySelector(".round-back").getBoundingClientRect();
      return { overlap: h.right > tools.left + 0.5, backVisible: back.left >= -0.5 && back.right <= innerWidth };
    });
    if (header.overlap) issues.push(`${id}: header overlap`);
    if (!header.backVisible) issues.push(`${id}: back button offscreen`);
    games[id] = await page.locator("#game-layer").evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { layerW: +r.width.toFixed(1), layerH: +r.height.toFixed(1) };
    });
    await act(page.locator("#game-back"));
    await page.waitForFunction(() => !document.querySelector("#game-layer")?.classList.contains("is-open"));
    await page.waitForTimeout(350);
  }

  const result = { layout: layout.name, issues, errors, games };
  report.push(result);
  if (errors.length) allErrors.push(`${layout.name}: ${errors.join(" | ")}`);
  await context.close();
}

await browser.close();
console.log(JSON.stringify({ report, allErrors }, null, 2));
const bad = report.filter((r) => r.issues.length);
if (bad.length || allErrors.length) process.exit(1);
