import { chromium } from "playwright-core";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL || "http://127.0.0.1:5188/";

async function measureFrames(page, durationMs = 2500) {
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
    return {
      frames: s.length,
      fps: +(1000 / avg).toFixed(1),
      p50: +s[Math.floor(s.length * 0.5)].toFixed(2),
      p95: +s[Math.floor(s.length * 0.95)].toFixed(2),
      worst: +s[s.length - 1].toFixed(2),
      over33: s.filter((v) => v > 33).length,
    };
  }, durationMs);
}

const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ["--use-angle=metal", "--enable-webgl", "--ignore-gpu-blocklist"] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const page = await context.newPage();
page.setDefaultTimeout(15000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await page.addInitScript(() => localStorage.clear());
await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(600);
await page.locator("#start-btn").click();
await page.waitForFunction(() => document.querySelector("#hub")?.classList.contains("is-ready"));
await page.waitForTimeout(1200);
const out = {};

const open = async (id) => {
  await page.locator(`.dock-game[data-game="${id}"]`).click();
  await page.waitForFunction(() => document.querySelector("#game-layer")?.classList.contains("is-open"));
  await page.waitForTimeout(600);
};
const close = async () => {
  if (await page.locator("#result-home").isVisible().catch(() => false)) await page.locator("#result-home").click();
  else await page.locator("#game-back").click();
  await page.waitForFunction(() => !document.querySelector("#game-layer")?.classList.contains("is-open"));
  await page.waitForTimeout(600);
};

// Rhythm
await open("rhythm");
await page.locator(".rhythm-start").click();
await page.waitForTimeout(3500);
out.rhythm = await measureFrames(page, 3000);
await close();

// Bounce: automatic shot in flight
await open("bounce");
{
  const box = await page.locator(".bounce-canvas").boundingBox();
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.79);
  await page.waitForTimeout(200);
  out.bounce = await measureFrames(page, 2400);
}
await close();

// Seek idle CSS animations
await open("seek");
await page.mouse.move(500, 450);
await page.waitForTimeout(200);
out.seek = await measureFrames(page, 2200);
await close();

// Puzzle: mount latency and idle
await page.locator('.dock-game[data-game="puzzle"]').click();
await page.waitForFunction(() => document.querySelector("#game-layer")?.classList.contains("is-open"));
await page.waitForTimeout(300);
out.puzzle = await measureFrames(page, 1600);
await close();

// Draw: painting & history stress
await open("draw");
out.draw = {};
{
  const box = await page.locator(".draw-canvas").boundingBox();
  const t0 = Date.now();
  for (let s = 0; s < 60; s += 1) {
    const x0 = box.x + 60 + (s % 5) * 90;
    const y0 = box.y + 60 + Math.floor(s / 5) * 35;
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    for (let i = 1; i <= 24; i += 1) {
      await page.mouse.move(x0 + i * 9, y0 + Math.sin(i / 3 + s) * 14);
    }
    await page.mouse.up();
  }
  out.draw.paint60StrokesMs = Date.now() - t0;
  out.draw.undoSyncMs = await page.evaluate(() => {
    const t = performance.now();
    document.querySelector(".draw-undo").click();
    return +(performance.now() - t).toFixed(2);
  });
  out.draw.canvasSize = await page.locator(".draw-canvas").evaluate((el) => [el.width, el.height]);
  // Resize while open triggers full history redraw.
  const t1 = Date.now();
  await page.setViewportSize({ width: 1180, height: 820 });
  await page.waitForTimeout(500);
  out.draw.resizeMs = Date.now() - t1;
  out.draw.canvasSizeAfterResize = await page.locator(".draw-canvas").evaluate((el) => [el.width, el.height]);
}
await close();
await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(300);

// Build with a full 35-item garden
await open("build");
{
  const box = await page.locator(".build-canvas").boundingBox();
  const w = box.width, h = box.height;
  const tw = Math.min((w - 30) / 6.4, (h - 90 - 188) / 4.05);
  const ox = w / 2 - 2 * tw / 4;
  const oy = 90 + (h - 90 - 188) * 0.53 - 10 * tw / 8;
  const items = ["flower", "mushroom", "tree", "pond", "lantern", "slide", "swing", "bug"];
  const start = Date.now();
  for (let row = 0; row < 5; row += 1) {
    for (let col = 0; col < 7; col += 1) {
      await page.locator(`.build-item[data-item="${items[(row * 7 + col) % items.length]}"]`).click();
      await page.mouse.click(box.x + ox + (col - row) * tw / 2, box.y + oy + (col + row) * tw / 4);
    }
  }
  out.build = { fillMs: Date.now() - start, count: await page.locator(".build-count-num").innerText() };
  out.build.fps = await measureFrames(page, 2500);
}
await close();

// Hub health after the game loop
out.finalHubFrames = await measureFrames(page, 1500);
out.errors = errors;
console.log(JSON.stringify(out, null, 2));
await browser.close();
