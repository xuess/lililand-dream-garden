import { chromium } from "playwright-core";
import assert from "node:assert/strict";

/**
 * Dedicated iPad QA suite.
 *
 * Covers:
 *  - iPadOS device profile, pixel budget, static batching, no shadows / bloom /
 *    point lights / transmission materials, draw-call budget.
 *  - Touch-first layout & hit targets across 6 iPad sizes + Split View.
 *  - GPU-friendly CSS (no live backdrop blur, no blend overlay, no fullscreen
 *    button on touch).
 *  - Real touch interactions in the 3D hub (large hit slop, no sticky tooltip,
 *    mascot chat) and in all six games.
 *  - Rotation while in the hub and while a game is open.
 *  - Sustained low-FPS simulation stepping the iPad profile down to 0.85×.
 */

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL || "http://127.0.0.1:5188/";
const IPAD_UA =
  "Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const ARGS = ["--use-angle=metal", "--enable-webgl", "--ignore-gpu-blocklist"];
const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ARGS });

const layouts = [
  { name: "mini-portrait", width: 744, height: 1133 },
  { name: "air-portrait", width: 820, height: 1180 },
  { name: "ipad10-portrait", width: 834, height: 1194 },
  { name: "classic-landscape", width: 1024, height: 768 },
  { name: "air-landscape", width: 1180, height: 820 },
  { name: "pro-landscape", width: 1366, height: 1024 },
];

const failures = [];
const report = [];

const rectOf = (el) => {
  const r = el.getBoundingClientRect();
  return { x: +r.left.toFixed(1), y: +r.top.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), r: +r.right.toFixed(1), b: +r.bottom.toFixed(1) };
};
const overlaps = (a, b) => !(a.r <= b.x + 1 || b.r <= a.x + 1 || a.b <= b.y + 1 || b.b <= a.y + 1);

async function newIpadPage(width, height) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent: IPAD_UA,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  return { context, page, errors };
}

async function enterHub(page) {
  await page.locator("#start-btn").tap();
  await page.waitForFunction(() => document.querySelector("#hub")?.classList.contains("is-ready"));
  await page.waitForTimeout(1300);
}

async function openGame(page, id) {
  await page.locator(`.dock-game[data-game="${id}"]`).tap();
  await page.waitForFunction(() => {
    const l = document.querySelector("#game-layer");
    return l?.classList.contains("is-open") && getComputedStyle(l).visibility === "visible";
  });
  await page.waitForTimeout(520);
}

async function closeGame(page) {
  await page.locator("#game-back").tap();
  await page.waitForFunction(() => !document.querySelector("#game-layer")?.classList.contains("is-open"));
  await page.waitForTimeout(500);
}

async function closeResult(page) {
  await page.locator("#result-home").tap();
  await page.waitForFunction(() => !document.querySelector("#game-layer")?.classList.contains("is-open"));
  await page.waitForTimeout(500);
}

// ---------------------------------------------------------------------------
// 1. Layout, hit targets & GPU profile matrix
// ---------------------------------------------------------------------------
async function auditLayout(layout) {
  const { context, page, errors } = await newIpadPage(layout.width, layout.height);
  const { width: vw, height: vh } = layout;
  const issues = [];
  let world = null;
  const inside = (label, r, right = vw, bottom = vh) => {
    if (r.x < -1.5 || r.y < -1.5 || r.r > right + 1.5 || r.b > bottom + 1.5) issues.push(`${label} outside bounds ${JSON.stringify(r)}`);
  };
  const tapSize = async (selector, label, minW = 44, minH = 44, all = true) => {
    const els = page.locator(selector);
    const count = await els.count();
    if (!count) return issues.push(`${label}: missing ${selector}`);
    for (let i = 0; i < (all ? count : 1); i += 1) {
      const el = els.nth(i);
      if (!(await el.isVisible().catch(() => false))) continue;
      const r = await el.evaluate(rectOf);
      inside(`${label} ${selector}[${i}]`, r);
      if (r.w < minW - 0.5 || r.h < minH - 0.5) issues.push(`${label}: ${selector}[${i}] too small ${r.w}x${r.h}`);
    }
  };
  const checkGame = async (id) => {
    const stage = await page.locator("#game-stage").evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, r: r.right, b: r.bottom, sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight };
    });
    inside(`${id} stage`, { x: stage.x, y: stage.y, r: stage.r, b: stage.b });
    if (stage.sw > stage.cw + 1) issues.push(`${id}: horizontal stage overflow ${stage.sw}/${stage.cw}`);
    if (stage.sh > stage.ch + 1) issues.push(`${id}: vertical stage overflow ${stage.sh}/${stage.ch}`);
    const header = await page.evaluate(() => {
      const h = document.querySelector(".game-heading").getBoundingClientRect();
      const t = document.querySelector(".game-header-tools").getBoundingClientRect();
      const b = document.querySelector(".round-back").getBoundingClientRect();
      return { overlap: h.right > t.left + 0.5, back: b.left >= 0 && b.right <= innerWidth };
    });
    if (header.overlap) issues.push(`${id}: header overlap`);
    if (!header.back) issues.push(`${id}: back off-screen`);
    return stage;
  };
  const withinStage = async (id, stage, selector, label, minW = 0, minH = 0, all = true) => {
    const els = page.locator(selector);
    const count = await els.count();
    if (!count) return issues.push(`${id}: missing ${selector}`);
    let visible = 0;
    for (let i = 0; i < (all ? count : 1); i += 1) {
      const el = els.nth(i);
      if (!(await el.isVisible().catch(() => false))) continue;
      visible += 1;
      const r = await el.evaluate(rectOf);
      if (r.x < stage.x - 1.5 || r.y < stage.y - 1.5 || r.r > stage.r + 1.5 || r.b > stage.b + 1.5) {
        issues.push(`${id}: ${label || selector}[${i}] escapes stage ${JSON.stringify(r)}`);
      }
      if (r.w < minW - 0.5 || r.h < minH - 0.5) issues.push(`${id}: ${label || selector}[${i}] too small ${r.w}x${r.h}`);
    }
    if (!visible) issues.push(`${id}: ${selector} not visible`);
  };

  // Landing
  const root = await page.evaluate(() => ({ cls: document.documentElement.className, device: document.documentElement.dataset.device }));
  if (!root.cls.includes("device-ipad")) issues.push("html is missing .device-ipad");
  await tapSize("#start-btn", "landing", 220, 66, false);
  await tapSize("#landing-sound", "landing", 44, 44, false);
  await tapSize(".landing-title", "landing", 0, 0, false);
  await tapSize(".landing-sub", "landing", 0, 0, false);
  await tapSize(".landing-meta", "landing", 0, 0, false);
  await tapSize(".landing-hint", "landing", 0, 0, false);
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) issues.push("landing horizontal overflow");

  await enterHub(page);

  // Hub
  await tapSize("#brand-home", "hub", 44, 44, false);
  await tapSize("#star-jar", "hub", 44, 44, false);
  await tapSize("#sound-toggle", "hub", 44, 44, false);
  await tapSize("#help-toggle", "hub", 44, 44, false);
  await tapSize(".dock-game", "hub", 90, 76);
  await tapSize("#mascot-close", "hub", 44, 44, false);
  const bubble = await page.locator("#mascot-bubble").evaluate(rectOf);
  const dock = await page.locator("#game-dock").evaluate(rectOf);
  const intro = await page.locator(".hub-intro").evaluate(rectOf);
  const hud = await page.locator(".hud").evaluate(rectOf);
  inside("hub bubble", bubble);
  inside("hub dock", dock);
  inside("hub intro", intro);
  if (overlaps(bubble, dock)) issues.push("hub bubble overlaps dock");
  if (overlaps(intro, dock)) issues.push("hub intro overlaps dock");
  if (overlaps(intro, hud)) issues.push("hub intro overlaps hud");
  const dockRows = await page.locator(".dock-game").evaluateAll((els) => new Set(els.map((e) => Math.round(e.getBoundingClientRect().top))).size);
  if (dockRows !== 1) issues.push(`dock is not a single row (${dockRows})`);

  const css = await page.evaluate(() => {
    const style = (sel, pseudo = null) => getComputedStyle(document.querySelector(sel), pseudo);
    return {
      dockBlur: style(".game-dock").backdropFilter,
      jarBlur: style(".star-jar").backdropFilter,
      bubbleBlur: style(".mascot-bubble").backdropFilter,
      glowBlend: style("#world-glow").mixBlendMode,
      noiseDisplay: style("#app", "::after").display,
      fullscreen: style("#fullscreen-toggle").display,
      touchAction: style("#world-canvas").touchAction,
    };
  });
  if (css.dockBlur !== "none" || css.jarBlur !== "none" || css.bubbleBlur !== "none") issues.push(`live backdrop blur still active ${JSON.stringify(css)}`);
  if (css.glowBlend !== "normal") issues.push(`#world-glow still blended (${css.glowBlend})`);
  if (css.noiseDisplay !== "none") issues.push("#app noise blend layer still visible");
  if (css.fullscreen !== "none") issues.push("fullscreen button visible on iPad");
  if (css.touchAction !== "none") issues.push("world canvas touch-action is not none");

  world = await page.evaluate(() => {
    const w = window.__lililandWorld;
    if (!w) return null;
    let physical = 0;
    let transmission = 0;
    let pointLights = 0;
    w.scene.traverse((o) => {
      if (o.isMesh) {
        if (o.material?.isMeshPhysicalMaterial) physical += 1;
        if ((o.material?.transmission || 0) > 0) transmission += 1;
      }
      if (o.isPointLight && o.visible) pointLights += 1;
    });
    return {
      isTablet: w.isTablet,
      isIPad: w.isIPad,
      tier: w.quality.tier,
      shadows: w.quality.shadows,
      bloom: w.quality.bloom,
      ratio: +w.renderer.getPixelRatio().toFixed(3),
      buffer: [w.canvas.width, w.canvas.height],
      pixels: w.canvas.width * w.canvas.height,
      calls: w.renderer.info.render.calls,
      triangles: w.renderer.info.render.triangles,
      physical,
      transmission,
      pointLights,
      batching: w.batching,
    };
  });
  if (world) {
    if (!world.isTablet || !world.isIPad) issues.push("world is not using the tablet/iPad profile");
    if (world.shadows || world.bloom) issues.push("shadows/bloom should be off on iPad");
    if (world.tier !== "tablet") issues.push(`unexpected quality tier ${world.tier}`);
    if (world.physical || world.transmission) issues.push(`physical/transmission materials remain: ${world.physical}/${world.transmission}`);
    if (world.pointLights) issues.push(`real-time point lights remain: ${world.pointLights}`);
    if (world.pixels > 1_560_000) issues.push(`iPad pixel budget exceeded: ${world.pixels}`);
    if (world.ratio > 1.151) issues.push(`iPad DPR cap too high: ${world.ratio}`);
    if (world.calls > 430) issues.push(`draw calls too high: ${world.calls}`);
    if (!(world.batching.groups > 8) || !(world.batching.meshesRemoved > 150)) issues.push(`static batching weak: ${JSON.stringify(world.batching)}`);
  } else {
    // Production build: debug handle is stripped. Verify the buffer budget from the canvas itself.
    const buffer = await page.locator("#world-canvas").evaluate((el) => ({ w: el.width, h: el.height, cw: el.clientWidth, ch: el.clientHeight }));
    if (buffer.w * buffer.h > 1_560_000) issues.push(`iPad canvas buffer exceeds pixel budget: ${buffer.w}x${buffer.h}`);
    if (Math.abs(buffer.w - buffer.cw * Math.min(2, 1.15)) > buffer.cw * 0.2 + 2) issues.push(`unexpected canvas buffer scale: ${JSON.stringify(buffer)}`);
  }

  // Hub frame rate with the iPad render profile
  const fps = await page.evaluate(async () => {
    const frames = [];
    let last = performance.now();
    const start = last;
    await new Promise((resolve) => {
      const tick = (now) => {
        frames.push(now - last);
        last = now;
        if (now - start < 2300) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
    const s = frames.slice(1).sort((a, b) => a - b);
    const avg = s.reduce((a, b) => a + b, 0) / s.length;
    return { fps: +(1000 / avg).toFixed(1), p95: +s[Math.floor(s.length * 0.95)].toFixed(1), over33: s.filter((v) => v > 33).length };
  });
  if (fps.fps < 55) issues.push(`hub FPS low: ${JSON.stringify(fps)}`);

  // Each game: no overflow, all primary controls in view & finger-sized
  await openGame(page, "rhythm");
  let stage = await checkGame("rhythm");
  await withinStage("rhythm", stage, ".rhythm-top");
  await withinStage("rhythm", stage, ".rhythm-field");
  await withinStage("rhythm", stage, ".rhythm-pads");
  await withinStage("rhythm", stage, ".rhythm-start", "start", 160, 56, false);
  await withinStage("rhythm", stage, ".rhythm-pad", "pad", 100, 70);
  await closeGame(page);

  await openGame(page, "puzzle");
  stage = await checkGame("puzzle");
  await withinStage("puzzle", stage, ".puzzle-top");
  await withinStage("puzzle", stage, ".puzzle-board-wrap", "board", 300, 300, false);
  await withinStage("puzzle", stage, ".puzzle-ref-card");
  await withinStage("puzzle", stage, ".puzzle-actions");
  await withinStage("puzzle", stage, ".puzzle-size", "size", 56, 44);
  await withinStage("puzzle", stage, ".puzzle-btn", "action", 100, 44);
  await closeGame(page);

  await openGame(page, "bounce");
  stage = await checkGame("bounce");
  await withinStage("bounce", stage, ".bounce-top");
  await withinStage("bounce", stage, ".bounce-reset", "reset", 44, 44, false);
  await withinStage("bounce", stage, ".bounce-pill", "pill", 80, 44);
  await closeGame(page);

  await openGame(page, "seek");
  stage = await checkGame("seek");
  await withinStage("seek", stage, ".seek-hud");
  await withinStage("seek", stage, ".seek-hint-button", "hint", 100, 44, false);
  await withinStage("seek", stage, ".seek-slot", "slot", 44, 44);
  await closeGame(page);

  await openGame(page, "draw");
  stage = await checkGame("draw");
  await withinStage("draw", stage, ".draw-top");
  await withinStage("draw", stage, ".draw-finish", "finish", 90, 44, false);
  await withinStage("draw", stage, ".draw-action", "action", 44, 44);
  await withinStage("draw", stage, ".draw-dock");
  await withinStage("draw", stage, ".draw-tool", "tool", 44, 44);
  await withinStage("draw", stage, ".draw-stamp", "stamp", 38, 44);
  await withinStage("draw", stage, ".draw-size", "size", 34, 40);
  const drawDock = await page.locator(".draw-dock").evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight }));
  if (drawDock.sw > drawDock.cw + 1 || drawDock.sh > drawDock.ch + 1) issues.push(`draw dock overflow ${JSON.stringify(drawDock)}`);
  await closeGame(page);

  await openGame(page, "build");
  stage = await checkGame("build");
  await withinStage("build", stage, ".build-top");
  await withinStage("build", stage, ".build-finish-button", "finish", 80, 44, false);
  await withinStage("build", stage, ".build-icon-button", "icon", 44, 44);
  await withinStage("build", stage, ".build-dock");
  await withinStage("build", stage, ".build-item", "item", 60, 60);
  const buildDock = await page.locator(".build-dock").evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight }));
  if (buildDock.sw > buildDock.cw + 1 || buildDock.sh > buildDock.ch + 1) issues.push(`build dock overflow ${JSON.stringify(buildDock)}`);
  await closeGame(page);

  const scroll = await page.evaluate(() => ({
    app: [document.querySelector("#app").scrollLeft, document.querySelector("#app").scrollTop],
    layer: [document.querySelector("#game-layer").scrollLeft, document.querySelector("#game-layer").scrollTop],
  }));
  if (scroll.app[0] || scroll.app[1] || scroll.layer[0] || scroll.layer[1]) issues.push(`root scrolled ${JSON.stringify(scroll)}`);

  report.push({ layout: layout.name, size: `${vw}x${vh}`, issues, errors, world, fps });
  if (issues.length) failures.push(`${layout.name}: ${issues.join(" | ")}`);
  if (errors.length) failures.push(`${layout.name} errors: ${errors.join(" | ")}`);
  console.log(`${issues.length || errors.length ? "FAIL" : "PASS"} layout ${layout.name} (${vw}x${vh}) · ${fps.fps}fps p95 ${fps.p95}ms${world ? ` · calls ${world.calls} · buffer ${world.buffer.join("x")} · batches -${world.batching.meshesRemoved}` : ""}`);
  for (const issue of issues) console.log("   !", issue);
  await context.close();
}

// ---------------------------------------------------------------------------
// 2. Split View / narrow Stage Manager: compact layout still works
// ---------------------------------------------------------------------------
async function auditSplitView() {
  const { context, page, errors } = await newIpadPage(600, 800);
  const issues = [];
  if (!(await page.evaluate(() => document.documentElement.classList.contains("device-ipad")))) issues.push("missing device-ipad class");
  await enterHub(page);
  const bubble = await page.locator("#mascot-bubble").evaluate(rectOf);
  const dock = await page.locator("#game-dock").evaluate(rectOf);
  if (overlaps(bubble, dock)) issues.push(`bubble overlaps compact dock ${JSON.stringify({ bubble, dock })}`);
  if (dock.x < -1 || dock.r > 601) issues.push("dock outside split view");
  await openGame(page, "draw");
  const stage = await page.locator("#game-stage").evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight }));
  if (stage.sw > stage.cw + 1 || stage.sh > stage.ch + 1) issues.push(`draw overflows in split view ${JSON.stringify(stage)}`);
  await closeGame(page);
  report.push({ layout: "split-view", issues, errors });
  if (issues.length || errors.length) failures.push(`split-view: ${[...issues, ...errors].join(" | ")}`);
  console.log(`${issues.length || errors.length ? "FAIL" : "PASS"} layout split-view (600x800)`);
  for (const issue of issues) console.log("   !", issue);
  await context.close();
}

// ---------------------------------------------------------------------------
// 3. Real touch flows, rotation, tooltip clamping, hub FPS
// ---------------------------------------------------------------------------
async function flowTests() {
  const { context, page, errors } = await newIpadPage(820, 1180);
  const issues = [];
  const isDev = await page.evaluate(() => typeof window.__lililandWorld !== "undefined");
  await enterHub(page);
  const cdp = await context.newCDPSession(page);

  // Hub FPS
  const fps = await page.evaluate(async () => {
    const frames = [];
    let last = performance.now();
    const start = last;
    await new Promise((resolve) => {
      const tick = (now) => {
        frames.push(now - last);
        last = now;
        if (now - start < 2600) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
    const s = frames.slice(1).sort((a, b) => a - b);
    const avg = s.reduce((a, b) => a + b, 0) / s.length;
    return { fps: +(1000 / avg).toFixed(1), p95: +s[Math.floor(s.length * 0.95)].toFixed(1), over33: s.filter((v) => v > 33).length };
  });
  if (fps.fps < 55) issues.push(`hub FPS low at 820x1180: ${JSON.stringify(fps)}`);
  console.log(`PASS hub FPS 820x1180 @2x: ${fps.fps}fps p95 ${fps.p95}ms over33 ${fps.over33}`);

  const project = async (liftKey) => page.evaluate((key) => {
    const w = window.__lililandWorld;
    const rect = w.canvas.getBoundingClientRect();
    const lift = key === "mascot" ? 0.55 : 1.15;
    const target = key === "mascot" ? w.mascot : w.stationNodes.get(key);
    const v = target.position.clone();
    target.getWorldPosition(v);
    v.y += lift;
    v.project(w.camera);
    return { x: (v.x * 0.5 + 0.5) * rect.width + rect.left, y: (-v.y * 0.5 + 0.5) * rect.height + rect.top };
  }, liftKey);

  if (isDev) {
    // Tooltip edge clamping
    const clamped = await page.evaluate(() => {
      const w = window.__lililandWorld;
      w.showTooltip("测试", "边缘提示", 2, 2);
      const r = w.tooltip.getBoundingClientRect();
      w.hideTooltip();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    });
    if (clamped.left < 0 || clamped.top < 0 || clamped.right > 820 || clamped.bottom > 1180) issues.push(`tooltip not clamped ${JSON.stringify(clamped)}`);

    // Station touch target with finger offset (not exactly on the model centre)
    const drawAnchor = await project("draw");
    await page.touchscreen.tap(drawAnchor.x + 28, drawAnchor.y + 22);
    let opened = await page.waitForFunction(() => document.querySelector("#game-layer")?.classList.contains("is-open"), { timeout: 2500 }).then(() => true).catch(() => false);
    if (!opened) issues.push("offset tap near 3D draw station did not open a game");
    else {
      await page.waitForTimeout(350);
      const title = await page.locator("#game-title").innerText();
      if (title !== "彩虹涂鸦坊") issues.push(`offset station tap opened ${title}`);
      await closeGame(page);
    }
    const tooltipStuck = await page.locator("#world-tooltip").evaluate((el) => el.classList.contains("visible"));
    if (tooltipStuck) issues.push("tooltip remained visible after touch interaction");

    // Mascot tap
    const mascot = await project("mascot");
    await page.touchscreen.tap(mascot.x, mascot.y);
    await page.waitForTimeout(450);
    const bubbleLine = await page.locator("#mascot-line").innerText();
    const bubbleHidden = await page.locator("#mascot-bubble").evaluate((el) => el.classList.contains("is-hidden"));
    if (bubbleHidden || bubbleLine.length < 4) issues.push("tapping mascot did not show a chat line");

    // Rotate the hub while paused/resumed world is running
    await page.setViewportSize({ width: 1180, height: 820 });
    await page.waitForTimeout(700);
    const rotated = await page.evaluate(() => {
      const c = document.querySelector("#world-canvas");
      const r = c.getBoundingClientRect();
      const w = window.__lililandWorld;
      return { css: [Math.round(r.width), Math.round(r.height)], viewport: w.viewport, aspect: +w.camera.aspect.toFixed(3), pixels: c.width * c.height, sw: document.documentElement.scrollWidth, iw: innerWidth };
    });
    if (Math.abs(rotated.css[0] - 1180) > 1 || Math.abs(rotated.css[1] - 820) > 1) issues.push(`world canvas did not resize on rotation ${JSON.stringify(rotated)}`);
    if (Math.abs(rotated.aspect - 1180 / 820) > 0.01) issues.push(`camera aspect stale after rotation ${rotated.aspect}`);
    if (rotated.pixels > 1_560_000) issues.push(`pixel budget exceeded after rotation ${rotated.pixels}`);
    if (rotated.sw > rotated.iw + 1) issues.push("horizontal overflow after rotation");
    const rotatedDockRows = await page.locator(".dock-game").evaluateAll((els) => new Set(els.map((e) => Math.round(e.getBoundingClientRect().top))).size);
    if (rotatedDockRows !== 1) issues.push("landscape dock not single row after rotation");
    await page.setViewportSize({ width: 820, height: 1180 });
    await page.waitForTimeout(600);
    const restored = await page.evaluate(() => {
      const c = document.querySelector("#world-canvas");
      const r = c.getBoundingClientRect();
      return { css: [Math.round(r.width), Math.round(r.height)], pixels: c.width * c.height };
    });
    if (Math.abs(restored.css[0] - 820) > 1 || Math.abs(restored.css[1] - 1180) > 1) issues.push(`world canvas did not restore after rotation ${JSON.stringify(restored)}`);
  } else {
    console.log("     (production build: skipping dev-only 3D anchor assertions)");
  }

  // --- Rhythm: start with a touch, hit a pad, close ---
  await openGame(page, "rhythm");
  await page.locator(".rhythm-start").tap();
  await page.waitForTimeout(3480);
  if (!(await page.locator(".rhythm-ready").evaluate((el) => el.classList.contains("is-hidden")))) issues.push("rhythm did not start from touch");
  const padBox = await page.locator(".rhythm-pad").first().boundingBox();
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: padBox.x + padBox.width / 2, y: padBox.y + padBox.height / 2, id: 1 }] });
  await page.waitForTimeout(40);
  const padHit = await page.locator(".rhythm-pad").first().evaluate((el) => el.classList.contains("is-hit"));
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  if (!padHit) issues.push("rhythm pad did not react to touch pointerdown");
  await closeGame(page);
  console.log("PASS touch flow rhythm (start + pad press)");

  // --- Puzzle: 2×2 solve with taps ---
  await openGame(page, "puzzle");
  await page.locator('.puzzle-size[data-size="2"]').tap();
  await page.waitForTimeout(260);
  for (let i = 0; i < 4; i += 1) {
    const pieces = await page.locator(".puzzle-tile").evaluateAll((els) => els.map((el) => Number(el.dataset.piece)));
    if (pieces[i] === i) continue;
    const j = pieces.indexOf(i);
    await page.locator(`.puzzle-tile[data-pos="${i}"]`).tap();
    await page.locator(`.puzzle-tile[data-pos="${j}"]`).tap();
    await page.waitForTimeout(350);
  }
  await page.waitForSelector(".game-result.is-open", { timeout: 5000 });
  if ((await page.locator(".result-star.on").count()) !== 3) issues.push("puzzle touch solve did not award 3 stars");
  await closeResult(page);
  console.log("PASS touch flow puzzle (2×2 swap + result)");

  // --- Bounce: tap-to-launch auto aim reaches at least one star ---
  await openGame(page, "bounce");
  const bounceBox = await page.locator(".bounce-canvas").boundingBox();
  let starsFound = 0;
  for (let shot = 0; shot < 8 && !starsFound; shot += 1) {
    await page.waitForFunction(() => document.querySelector(".bounce-game")?.dataset.ballReady === "true" || document.querySelector(".game-result.is-open"), { timeout: 15000 }).catch(() => {});
    if (await page.locator(".game-result.is-open").isVisible().catch(() => false)) break;
    await page.touchscreen.tap(bounceBox.x + bounceBox.width * 0.5, bounceBox.y + bounceBox.height * 0.79);
    await page.waitForTimeout(900);
    starsFound = Number(await page.locator(".bounce-stars-found").innerText());
  }
  if (!starsFound) issues.push("bounce auto launch did not collect a star via tap");
  await closeGame(page);
  console.log(`PASS touch flow bounce (stars ${starsFound})`);

  // --- Seek: hint + find all six friends ---
  await openGame(page, "seek");
  await page.locator(".seek-hint-button").tap();
  await page.waitForTimeout(150);
  if ((await page.locator(".seek-friend.is-hinted").count()) !== 1) issues.push("seek hint did not highlight one friend");
  const friends = await page.locator(".seek-friend").evaluateAll((els) => els.map((el) => el.dataset.friend));
  for (const id of friends) {
    await page.locator(`.seek-friend[data-friend="${id}"]`).tap({ force: true });
    await page.waitForTimeout(90);
  }
  await page.waitForSelector(".game-result.is-open", { timeout: 5000 });
  if ((await page.locator(".result-star.on").count()) !== 3) issues.push("seek touch run did not finish with 3 stars");
  await closeResult(page);
  console.log("PASS touch flow seek (hint + 6 friends)");

  // --- Draw: touch stroke, rotate while open, finish ---
  await openGame(page, "draw");
  {
    const box = await page.locator(".draw-canvas").boundingBox();
    const x1 = box.x + 80;
    const y1 = box.y + 100;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x1, y: y1, id: 1 }] });
    for (let i = 1; i <= 12; i += 1) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x1 + i * 22, y: y1 + Math.sin(i / 2) * 24, id: 1 }] });
      await page.waitForTimeout(10);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForTimeout(160);
    await page.setViewportSize({ width: 1180, height: 820 });
    await page.waitForTimeout(650);
    const fit = await page.evaluate(() => {
      const shell = document.querySelector(".draw-canvas-shell");
      const canvas = document.querySelector(".draw-canvas");
      const cr = canvas.getBoundingClientRect();
      const stage = document.querySelector("#game-stage");
      return {
        cw: Math.round(cr.width),
        ch: Math.round(cr.height),
        sw: shell.clientWidth,
        sh: shell.clientHeight,
        overflow: stage.scrollWidth > stage.clientWidth + 1 || stage.scrollHeight > stage.clientHeight + 1,
      };
    });
    if (Math.abs(fit.cw - fit.sw) > 2 || Math.abs(fit.ch - fit.sh) > 2) issues.push(`draw canvas did not follow rotation ${JSON.stringify(fit)}`);
    if (fit.overflow) issues.push("draw stage overflow after rotation while open");
    await page.locator(".draw-finish").tap();
    await page.waitForSelector(".game-result.is-open", { timeout: 5000 });
    if ((await page.locator(".result-star.on").count()) !== 3) issues.push("draw touch finish did not award 3 stars");
    if (!(await page.locator(".result-preview img").count())) issues.push("draw result missing preview image");
    await closeResult(page);
    await page.setViewportSize({ width: 820, height: 1180 });
    await page.waitForTimeout(600);
  }
  console.log("PASS touch flow draw (stroke + rotate while open + result)");

  // --- Build: pick an item, tap a plot, finish ---
  await openGame(page, "build");
  {
    const box = await page.locator(".build-canvas").boundingBox();
    const w = box.width;
    const h = box.height;
    const topReserve = 108;
    const bottomReserve = 160;
    const usableW = w - 100;
    const usableH = h - topReserve - bottomReserve;
    const tw = Math.max(38, Math.min(128, Math.min(usableW / 6.4, usableH / 4.05)));
    const boardY = topReserve + usableH * 0.53;
    await page.locator('.build-item[data-item="tree"]').tap();
    await page.waitForTimeout(120);
    await page.touchscreen.tap(box.x + w / 2 + tw / 2, box.y + boardY);
    await page.waitForTimeout(250);
    const count = Number(await page.locator(".build-count-num").innerText());
    if (count < 1) issues.push(`build tap did not place an item (count ${count})`);
    await page.locator(".build-finish-button").tap();
    await page.waitForSelector(".game-result.is-open", { timeout: 5000 });
    if ((await page.locator(".result-star.on").count()) !== 3) issues.push("build finish did not award 3 stars");
    await closeResult(page);
    console.log(`PASS touch flow build (placed ${count}, result ok)`);
  }

  // Verify hub canvas after returning from games & rotation
  const endState = await page.evaluate(() => {
    const c = document.querySelector("#world-canvas");
    const r = c.getBoundingClientRect();
    return { css: [Math.round(r.width), Math.round(r.height)], app: [document.querySelector("#app").scrollLeft, document.querySelector("#app").scrollTop] };
  });
  if (Math.abs(endState.css[0] - 820) > 1 || Math.abs(endState.css[1] - 1180) > 1) issues.push(`hub canvas wrong after flows ${JSON.stringify(endState)}`);
  if (endState.app[0] || endState.app[1]) issues.push("root scrolled after flows");

  if (errors.length) issues.push(`page errors: ${errors.join(" | ")}`);
  report.push({ flow: "touch + rotation", issues, fps });
  if (issues.length) failures.push(`flow: ${issues.join(" | ")}`);
  console.log(`${issues.length ? "FAIL" : "PASS"} touch/rotation flows${issues.length ? "" : " (all clear)"}`);
  for (const issue of issues) console.log("   !", issue);
  await context.close();
}

// ---------------------------------------------------------------------------
// 3b. iPadOS "Request Desktop Website" reports a Macintosh UA + 5 touch points
// ---------------------------------------------------------------------------
async function desktopModeUaTest() {
  const context = await browser.newContext({
    viewport: { width: 1180, height: 820 },
    deviceScaleFactor: 2,
    hasTouch: true,
    userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15",
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => Object.defineProperty(navigator, "maxTouchPoints", { get: () => 5 }));
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(500);
  const root = await page.evaluate(() => ({ ipad: document.documentElement.classList.contains("device-ipad"), device: document.documentElement.dataset.device }));
  await enterHub(page);
  const rows = await page.locator(".dock-game").evaluateAll((els) => new Set(els.map((e) => Math.round(e.getBoundingClientRect().top))).size);
  const world = await page.evaluate(() => (window.__lililandWorld ? { isIPad: window.__lililandWorld.isIPad, tier: window.__lililandWorld.quality.tier } : null));
  const issues = [];
  if (!root.ipad || root.device !== "ipad") issues.push(`desktop-mode UA not detected as iPad: ${JSON.stringify(root)}`);
  if (rows !== 1) issues.push(`desktop-mode iPad dock is not a single row (${rows})`);
  if (world && (!world.isIPad || world.tier !== "tablet")) issues.push(`desktop-mode world profile wrong ${JSON.stringify(world)}`);
  if (errors.length) issues.push(errors.join(" | "));
  console.log(`${issues.length ? "FAIL" : "PASS"} iPadOS desktop-mode UA detection`);
  for (const issue of issues) console.log("   !", issue);
  if (issues.length) failures.push(`desktop-mode: ${issues.join(" | ")}`);
  await context.close();
}

// ---------------------------------------------------------------------------
// 4. Adaptive quality on iPad under sustained slow frames (dev-only hook)
// ---------------------------------------------------------------------------
async function adaptiveQualityTest() {
  const { context, page, errors } = await newIpadPage(1024, 768);
  await enterHub(page);
  const hasHook = await page.evaluate(() => typeof window.__lililandWorld !== "undefined");
  if (!hasHook) {
    console.log("SKIP adaptive quality simulation (production build strips the dev hook)");
    await context.close();
    return;
  }
  const before = await page.evaluate(() => ({ ...window.__lililandWorld.quality }));
  await page.evaluate(() => {
    const w = window.__lililandWorld;
    w.__origRenderOnce = w.renderOnce;
    w.renderOnce = function patched() {
      const until = performance.now() + 28;
      while (performance.now() < until) {
        // simulate a sustained slow iPad GPU
      }
      w.__origRenderOnce();
    };
  });
  await page.waitForFunction(() => window.__lililandWorld.perfMonitor.done, { timeout: 45000 });
  const lowered = await page.evaluate(() => ({
    quality: { ...window.__lililandWorld.quality },
    ratio: +window.__lililandWorld.renderer.getPixelRatio().toFixed(2),
    buffer: [window.__lililandWorld.canvas.width, window.__lililandWorld.canvas.height],
    perf: { ...window.__lililandWorld.perfMonitor },
  }));
  await page.evaluate(() => {
    const w = window.__lililandWorld;
    w.renderOnce = w.__origRenderOnce;
  });
  await page.waitForTimeout(700);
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
  const issues = [];
  if (before.tier !== "tablet" || before.pixelRatio > 1.151) issues.push(`unexpected initial iPad quality ${JSON.stringify(before)}`);
  if (lowered.quality.bloom || lowered.quality.shadows) issues.push("bloom/shadows unexpectedly enabled after downgrade");
  if (lowered.ratio !== 0.85 || lowered.quality.pixelRatio !== 0.85) issues.push(`iPad governor did not reach 0.85× (${lowered.ratio})`);
  if (!lowered.perf.done) issues.push("perfMonitor not marked done");
  if (fps < 55) issues.push(`fps did not recover after downgrade: ${fps}`);
  if (errors.length) issues.push(`errors: ${errors.join(" | ")}`);
  report.push({ adaptiveQuality: { before, lowered, fpsAfterRecovery: fps, issues } });
  if (issues.length) failures.push(`adaptive-quality: ${issues.join(" | ")}`);
  console.log(`${issues.length ? "FAIL" : "PASS"} adaptive iPad quality ${JSON.stringify({ before: before.pixelRatio, lowered: lowered.ratio, buffer: lowered.buffer, fpsAfterRecovery: fps })}`);
  for (const issue of issues) console.log("   !", issue);
  await context.close();
}

for (const layout of layouts) await auditLayout(layout);
await auditSplitView();
await flowTests();
await desktopModeUaTest();
await adaptiveQualityTest();

await browser.close();
console.log("\n" + JSON.stringify({ failures }, null, 2));
if (failures.length) process.exit(1);
