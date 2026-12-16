import { chromium } from "playwright-core";
import assert from "node:assert/strict";

/**
 * Resilience + inclusive-design checks that complement the functional suite:
 *  1. WebGL context loss while in the hub -> CSS garden fallback, 2D games
 *     stay playable, close a game while still lost, then restore context and
 *     return to 60fps.
 *  2. prefers-reduced-motion: calm static 3D diorama, no parallax/fireworks,
 *     no particle FX, no fly-to-jar animation.
 *  3. Accessibility: screen-reader live announcements, per-game document
 *     titles / aria-labels, star jar count label, accessible names on buttons.
 */

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL || "http://127.0.0.1:5188/";
const IPAD_UA =
  "Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const ARGS = ["--use-angle=metal", "--enable-webgl", "--ignore-gpu-blocklist"];
const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ARGS });

const results = {};
const failures = [];
const record = (name, issues) => {
  if (issues.length) failures.push(`${name}: ${issues.join(" | ")}`);
  console.log(`${issues.length ? "FAIL" : "PASS"} ${name}${issues.length ? "" : " ✓"}`);
  for (const issue of issues) console.log("   !", issue);
};

async function openContext(options = {}) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    ...options,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(500);
  return { context, page, errors };
}

async function solveSeek(page, tap = false) {
  const press = async (locator) => (tap ? locator.tap() : locator.click());
  await press(page.locator(".seek-hint-button"));
  await page.waitForTimeout(120);
  const friends = await page.locator(".seek-friend").evaluateAll((els) => els.map((el) => el.dataset.friend));
  for (const id of friends) {
    await page.locator(`.seek-friend[data-friend="${id}"]`).tap({ force: true }).catch(async () => {
      await page.locator(`.seek-friend[data-friend="${id}"]`).click({ force: true });
    });
    await page.waitForTimeout(70);
  }
  await page.waitForSelector(".game-result.is-open", { timeout: 6000 });
}

// ---------------------------------------------------------------------------
// 1. WebGL context loss recovery on iPad profile
// ---------------------------------------------------------------------------
{
  const { context, page, errors } = await openContext({
    viewport: { width: 1024, height: 768 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent: IPAD_UA,
  });
  const issues = [];
  await page.locator("#start-btn").tap();
  await page.waitForFunction(() => document.querySelector("#hub")?.classList.contains("is-ready"));
  await page.waitForTimeout(1200);
  const devHook = await page.evaluate(() => typeof window.__lililandWorld !== "undefined");

  const hasExt = await page.evaluate(() => {
    const canvas = document.querySelector("#world-canvas");
    const gl = window.__lililandWorld?.renderer.getContext() || canvas.getContext("webgl2") || canvas.getContext("webgl");
    window.__loseExt = gl?.getExtension("WEBGL_lose_context") || null;
    return Boolean(window.__loseExt);
  });
  if (!hasExt) issues.push("WEBGL_lose_context extension unavailable");

  let before = null;
  if (devHook && hasExt) {
    before = await page.evaluate(() => {
      const w = window.__lililandWorld;
      return { running: w.running, contextLost: w.contextLost, paused: w.paused };
    });
    if (!before.running || before.contextLost) issues.push(`unexpected world state before loss ${JSON.stringify(before)}`);
  }

  if (hasExt) {
    await page.evaluate(() => window.__loseExt.loseContext());
    await page.waitForFunction(() => document.querySelector("#world-shell")?.classList.contains("is-fallback"), null, { timeout: 4000 }).catch(() => {});
    const lost = await page.evaluate(() => ({
      fallback: Boolean(document.querySelector(".fallback-garden")),
      fallbackClass: document.querySelector("#world-shell")?.classList.contains("is-fallback"),
      note: document.querySelector(".fallback-note-text")?.textContent || "",
      canvasDisplay: document.querySelector("#world-canvas").style.display,
      world: window.__lililandWorld ? { contextLost: window.__lililandWorld.contextLost, running: window.__lililandWorld.running } : null,
    }));
    if (!lost.fallbackClass || !lost.fallback) issues.push("fallback garden did not appear on context loss");
    if (!/小游戏照常开放/.test(lost.note)) issues.push(`fallback note missing guidance: ${lost.note}`);
    if (lost.canvasDisplay !== "none") issues.push("world canvas still displayed during context loss");
    if (devHook && (!lost.world.contextLost || lost.world.running)) issues.push(`world not paused during context loss ${JSON.stringify(lost.world)}`);

    // A 2D game must remain fully playable while the 3D background is unavailable.
    await page.locator('.dock-game[data-game="seek"]').tap();
    await page.waitForFunction(() => document.querySelector("#game-layer")?.classList.contains("is-open"));
    await page.waitForTimeout(480);
    await solveSeek(page, true);
    const starsWhileLost = await page.locator(".result-star.on").count();
    if (starsWhileLost !== 3) issues.push(`2D game did not finish during context loss (${starsWhileLost} stars)`);
    await page.locator("#result-home").tap();
    await page.waitForFunction(() => !document.querySelector("#game-layer")?.classList.contains("is-open"));
    await page.waitForTimeout(700);
    const afterGame = await page.evaluate(() => ({
      stillFallback: Boolean(document.querySelector("#world-shell.is-fallback .fallback-garden")),
      world: window.__lililandWorld ? { contextLost: window.__lililandWorld.contextLost, paused: window.__lililandWorld.paused, running: window.__lililandWorld.running } : null,
    }));
    if (!afterGame.stillFallback) issues.push("fallback disappeared before context was restored");
    if (devHook && afterGame.world && (afterGame.world.running || afterGame.world.paused)) {
      issues.push(`world state wrong while still lost after closing a game ${JSON.stringify(afterGame.world)}`);
    }

    await page.evaluate(() => window.__loseExt.restoreContext());
    await page.waitForFunction(() => !document.querySelector("#world-shell")?.classList.contains("is-fallback"), null, { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(900);
    const restored = await page.evaluate(() => ({
      fallback: Boolean(document.querySelector(".fallback-garden")),
      fallbackClass: document.querySelector("#world-shell")?.classList.contains("is-fallback"),
      canvasDisplay: document.querySelector("#world-canvas").style.display,
      canvasSize: [document.querySelector("#world-canvas").width, document.querySelector("#world-canvas").height],
      world: window.__lililandWorld ? { contextLost: window.__lililandWorld.contextLost, running: window.__lililandWorld.running, paused: window.__lililandWorld.paused } : null,
    }));
    if (restored.fallback || restored.fallbackClass) issues.push("fallback garden stayed after context restoration");
    if (restored.canvasDisplay === "none") issues.push("world canvas stayed hidden after restoration");
    if (restored.canvasSize[0] < 100 || restored.canvasSize[1] < 100) issues.push(`world canvas buffer empty after restore ${restored.canvasSize}`);
    if (devHook && restored.world && (restored.world.contextLost || !restored.world.running || restored.world.paused)) {
      issues.push(`world did not resume after context restore ${JSON.stringify(restored.world)}`);
    }
    const fps = await page.evaluate(async () => {
      const frames = [];
      let last = performance.now();
      const start = last;
      await new Promise((resolve) => {
        const tick = (now) => {
          frames.push(now - last);
          last = now;
          if (now - start < 1600) requestAnimationFrame(tick);
          else resolve();
        };
        requestAnimationFrame(tick);
      });
      const s = frames.slice(1).sort((a, b) => a - b);
      const avg = s.reduce((a, b) => a + b, 0) / s.length;
      return +(1000 / avg).toFixed(1);
    });
    results.contextLoss = { fpsAfterRestore: fps, fallbackOk: true, gamePlayableWhileLost: starsWhileLost === 3 };
    if (fps < 55) issues.push(`fps after context restore too low: ${fps}`);
    console.log(`     context loss → fallback → play seek (${starsWhileLost}★) → restore → ${fps}fps`);
  }
  if (errors.length) issues.push(`console/page errors: ${errors.join(" | ")}`);
  record("hardening: WebGL context-loss recovery", issues);
  await context.close();
}

// ---------------------------------------------------------------------------
// 2. Reduced motion (system accessibility preference)
// ---------------------------------------------------------------------------
{
  const { context, page, errors } = await openContext({
    viewport: { width: 1280, height: 800 },
    reducedMotion: "reduce",
  });
  const issues = [];
  const landingAnim = await page.locator(".landing-orbit").first().evaluate((el) => getComputedStyle(el).animationDuration);
  if (!(parseFloat(landingAnim) <= 0.001 || landingAnim === "0s")) issues.push(`CSS landing animation not reduced: ${landingAnim}`);
  await page.locator("#start-btn").click();
  await page.waitForFunction(() => document.querySelector("#hub")?.classList.contains("is-ready"));
  await page.waitForTimeout(900);
  const devHook = await page.evaluate(() => typeof window.__lililandWorld !== "undefined");
  if (devHook) {
    const before = await page.evaluate(() => {
      const w = window.__lililandWorld;
      return {
        reduced: w.reducedMotion,
        elapsed: w.elapsed,
        cam: [w.camera.position.x, w.camera.position.y, w.camera.position.z],
      };
    });
    if (!before.reduced) issues.push("world did not pick up prefers-reduced-motion");
    // Aspect 1280/800 = 1.6 → base camera is (0, 4.75, 14.2).
    const base = [0, 4.75, 14.2];
    if (before.cam.some((v, i) => Math.abs(v - base[i]) > 0.03)) issues.push(`camera not snapped to base in reduced motion: ${before.cam}`);
    // Mouse parallax and ambient animation must stay frozen.
    await page.mouse.move(1000, 140);
    await page.waitForTimeout(500);
    const after = await page.evaluate(() => {
      const w = window.__lililandWorld;
      return { elapsed: w.elapsed, cam: [w.camera.position.x, w.camera.position.y, w.camera.position.z], pointer: [w.pointerSmooth.x, w.pointerSmooth.y] };
    });
    if (Math.abs(after.elapsed - before.elapsed) > 1e-6) issues.push(`ambient clock still advancing under reduced motion (${before.elapsed} → ${after.elapsed})`);
    if (after.cam.some((v, i) => Math.abs(v - base[i]) > 0.03)) issues.push(`pointer parallax moved camera under reduced motion: ${after.cam}`);
    // Celebration fireworks are suppressed, tree lighting still applies.
    await page.evaluate(() => {
      const w = window.__lililandWorld;
      w.celebrate();
    });
    await page.waitForTimeout(650);
    const midFireworks = await page.evaluate(() => window.__lililandWorld.fireworkBursts.length);
    await page.waitForTimeout(1200);
    const endFireworks = await page.evaluate(() => ({ count: window.__lililandWorld.fireworkBursts.length, wishLit: window.__lililandWorld.wishLit }));
    if (midFireworks || endFireworks.count) issues.push(`fireworks spawned under reduced motion (${midFireworks}/${endFireworks.count})`);
    if (!endFireworks.wishLit) issues.push("wish tree lighting did not apply under reduced motion");
  } else {
    console.log("     (production build: skipping dev-only 3D reduced-motion assertions)");
  }

  // Completing a game must not spawn confetti / bursts / flying stars.
  await page.locator('.dock-game[data-game="seek"]').click();
  await page.waitForFunction(() => document.querySelector("#game-layer")?.classList.contains("is-open"));
  await page.waitForTimeout(480);
  await solveSeek(page, false);
  await page.waitForTimeout(260);
  const fxDuringResult = await page.evaluate(() => document.querySelector("#fx-layer").childElementCount);
  if (fxDuringResult !== 0) issues.push(`particle FX created under reduced motion (${fxDuringResult} nodes)`);
  if ((await page.locator(".result-star.on").count()) !== 3) issues.push("reduced-motion seek run did not finish");
  await page.locator("#result-home").click();
  await page.waitForFunction(() => !document.querySelector("#game-layer")?.classList.contains("is-open"));
  await page.waitForTimeout(1000);
  const fxAfterClose = await page.evaluate(() => document.querySelector("#fx-layer").childElementCount);
  if (fxAfterClose !== 0) issues.push(`fly-to-jar FX created under reduced motion (${fxAfterClose} nodes)`);
  if (errors.length) issues.push(`console/page errors: ${errors.join(" | ")}`);
  results.reducedMotion = { fxDuringResult, fxAfterClose };
  console.log(`     reduced motion → fx nodes during result ${fxDuringResult}, after close ${fxAfterClose}`);
  record("hardening: prefers-reduced-motion respected end-to-end", issues);
  await context.close();
}

// ---------------------------------------------------------------------------
// 3. Screen-reader announcements + per-view titles / labels
// ---------------------------------------------------------------------------
{
  const { context, page, errors } = await openContext();
  const issues = [];
  const sr = await page.evaluate(() => {
    const el = document.querySelector("#sr-status");
    const cs = el ? getComputedStyle(el) : null;
    return el
      ? {
          role: el.getAttribute("role"),
          live: el.getAttribute("aria-live"),
          atomic: el.getAttribute("aria-atomic"),
          hidden: el.getAttribute("aria-hidden"),
          display: cs.display,
          width: cs.width,
        }
      : null;
  });
  if (!sr) issues.push("missing #sr-status live region");
  else {
    if (sr.role !== "status" || sr.live !== "polite" || sr.atomic !== "true") issues.push(`bad live region attributes ${JSON.stringify(sr)}`);
    if (sr.hidden === "true" || sr.display === "none") issues.push("live region is hidden from assistive tech");
    if (sr.width !== "1px") issues.push(`live region not visually hidden (${sr.width})`);
  }
  const accessibleNames = async (scope) =>
    page.evaluate((sel) => {
      const root = document.querySelector(sel) || document;
      return [...root.querySelectorAll("button")]
        .filter((b) => b.offsetParent !== null)
        .filter((b) => !((b.getAttribute("aria-label") || b.textContent || "").trim().length > 0)).length;
    }, scope);
  if ((await accessibleNames("#landing")) > 0) issues.push("landing has visible buttons without accessible names");
  if ((await page.title()) !== "莉莉兰的梦幻乐园") issues.push(`unexpected landing title: ${await page.title()}`);

  await page.locator("#start-btn").click();
  await page.waitForFunction(() => document.querySelector("#hub")?.classList.contains("is-ready"));
  await page.waitForFunction(() => /欢迎来到莉莉兰/.test(document.querySelector("#sr-status")?.textContent || ""), null, { timeout: 2000 }).catch(() => {});
  const welcome = await page.locator("#sr-status").innerText();
  if (!/欢迎来到莉莉兰/.test(welcome)) issues.push(`missing welcome announcement: ${welcome}`);
  const jarLabel0 = await page.locator("#star-jar").getAttribute("aria-label");
  if (!/已有 0 颗星/.test(jarLabel0 || "")) issues.push(`star jar aria-label missing count: ${jarLabel0}`);
  if ((await accessibleNames("#hub")) > 0) issues.push("hub has visible buttons without accessible names");

  await page.locator('.dock-game[data-game="seek"]').click();
  await page.waitForFunction(() => document.querySelector("#game-layer")?.classList.contains("is-open"));
  await page.waitForTimeout(200);
  const opened = await page.evaluate(() => ({
    title: document.title,
    layerLabel: document.querySelector("#game-layer")?.getAttribute("aria-label") || "",
    spoken: document.querySelector("#sr-status")?.textContent || "",
  }));
  if (opened.title !== "萤光森林寻宝 · 莉莉兰的梦幻乐园") issues.push(`game open title wrong: ${opened.title}`);
  if (!/萤光森林寻宝/.test(opened.layerLabel) || !/回到花园/.test(opened.layerLabel)) issues.push(`game layer aria-label wrong: ${opened.layerLabel}`);
  if (!/已打开萤光森林寻宝/.test(opened.spoken)) issues.push(`game open not announced: ${opened.spoken}`);
  if ((await accessibleNames("#game-layer")) > 0) issues.push("game has visible buttons without accessible names");

  await solveSeek(page, false);
  await page.waitForTimeout(200);
  const finished = await page.evaluate(() => ({
    title: document.title,
    spoken: document.querySelector("#sr-status")?.textContent || "",
    jar: document.querySelector("#star-jar")?.getAttribute("aria-label") || "",
    dialog: (() => {
      const card = document.querySelector(".result-card");
      return card ? { role: card.getAttribute("role"), modal: card.getAttribute("aria-modal"), label: card.getAttribute("aria-label") } : null;
    })(),
  }));
  if (!/森林里的小侦探/.test(finished.title)) issues.push(`result title wrong: ${finished.title}`);
  if (!/森林里的小侦探/.test(finished.spoken) || !/获得 3 颗星/.test(finished.spoken) || /！，/.test(finished.spoken)) issues.push(`result not announced cleanly: ${finished.spoken}`);
  if (!/已有 3 颗星/.test(finished.jar)) issues.push(`star jar label not refreshed: ${finished.jar}`);
  if (!finished.dialog || finished.dialog.role !== "dialog" || finished.dialog.modal !== "true" || !finished.dialog.label) issues.push(`result dialog semantics wrong ${JSON.stringify(finished.dialog)}`);

  await page.locator("#result-home").click();
  await page.waitForFunction(() => !document.querySelector("#game-layer")?.classList.contains("is-open"));
  await page.waitForTimeout(180);
  const closed = await page.evaluate(() => ({
    title: document.title,
    spoken: document.querySelector("#sr-status")?.textContent || "",
    layerLabel: document.querySelector("#game-layer")?.getAttribute("aria-label") || "",
  }));
  if (closed.title !== "莉莉兰的梦幻乐园") issues.push(`title not restored after close: ${closed.title}`);
  if (!/回到了莉莉兰花园/.test(closed.spoken)) issues.push(`return to hub not announced: ${closed.spoken}`);
  if (closed.layerLabel !== "小游戏") issues.push(`game layer label not reset: ${closed.layerLabel}`);
  if (errors.length) issues.push(`console/page errors: ${errors.join(" | ")}`);
  results.accessibility = { welcome, opened, finished, closed };
  console.log("     a11y: welcome / open / result / return announcements + per-view titles verified");
  record("hardening: accessibility announcements, titles & labels", issues);
  await context.close();
}

await browser.close();
console.log("\n" + JSON.stringify({ results, failures }, null, 2));
if (failures.length) process.exit(1);
