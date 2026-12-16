import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL || "http://127.0.0.1:5188/";
const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ["--use-angle=metal", "--enable-webgl", "--ignore-gpu-blocklist"] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const page = await context.newPage();
page.setDefaultTimeout(12000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await page.addInitScript(() => localStorage.clear());
await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(500);
await page.locator("#start-btn").click();
await page.waitForFunction(() => document.querySelector("#hub")?.classList.contains("is-ready"));
await page.waitForTimeout(1200);

const report = {};
const open = async (id) => {
  await page.locator(`.dock-game[data-game="${id}"]`).click();
  await page.waitForFunction(() => {
    const l = document.querySelector("#game-layer");
    return l?.classList.contains("is-open") && getComputedStyle(l).visibility === "visible";
  });
  await page.waitForTimeout(600);
};
const close = async () => {
  if (await page.locator("#game-back").isVisible().catch(() => false)) await page.locator("#game-back").click();
  await page.waitForFunction(() => !document.querySelector("#game-layer")?.classList.contains("is-open"));
  await page.waitForTimeout(600);
};
const assertFits = async (id, canvasSel, parentSel) => {
  const info = await page.evaluate(([cs, ps]) => {
    const c = document.querySelector(cs);
    const p = document.querySelector(ps);
    const cr = c.getBoundingClientRect();
    const stage = document.querySelector("#game-stage");
    return {
      canvasCss: [c.style.width, c.style.height],
      canvasRect: [+cr.width.toFixed(1), +cr.height.toFixed(1)],
      parentRect: [p.clientWidth, p.clientHeight],
      stage: { sw: stage.scrollWidth, cw: stage.clientWidth, sh: stage.scrollHeight, ch: stage.clientHeight },
      viewport: [innerWidth, innerHeight],
    };
  }, [canvasSel, parentSel]);
  assert.ok(Math.abs(info.canvasRect[0] - info.parentRect[0]) <= 1.5, `${id} canvas width mismatch ${JSON.stringify(info)}`);
  assert.ok(Math.abs(info.canvasRect[1] - info.parentRect[1]) <= 1.5, `${id} canvas height mismatch ${JSON.stringify(info)}`);
  assert.ok(info.stage.sw <= info.stage.cw + 1, `${id} horizontal overflow ${JSON.stringify(info)}`);
  return info;
};

report.canvases = {};
// Draw: draw, resize, verify canvas follows shell and undo still works.
await open("draw");
{
  const box = await page.locator(".draw-canvas").boundingBox();
  await page.mouse.move(box.x + 80, box.y + 80);
  await page.mouse.down();
  await page.mouse.move(box.x + 380, box.y + 220, { steps: 12 });
  await page.mouse.up();
  await page.setViewportSize({ width: 1120, height: 760 });
  await page.waitForTimeout(500);
  report.canvases.drawResized = await assertFits("draw", ".draw-canvas", ".draw-canvas-shell");
  await page.locator(".draw-undo").click();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(450);
  report.canvases.drawRestored = await assertFits("draw", ".draw-canvas", ".draw-canvas-shell");
}
await close();

// Rhythm: resize while countdown/playing.
await open("rhythm");
{
  await page.locator(".rhythm-start").click();
  await page.waitForTimeout(3200);
  await page.setViewportSize({ width: 1180, height: 800 });
  await page.waitForTimeout(500);
  report.canvases.rhythm = await assertFits("rhythm", ".rhythm-canvas", ".rhythm-field");
  await page.locator(".rhythm-pad").first().click({ force: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(400);
  await assertFits("rhythm", ".rhythm-canvas", ".rhythm-field");
}
await close();

// Bounce: resize while ball is flying.
await open("bounce");
{
  const box = await page.locator(".bounce-canvas").boundingBox();
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.79);
  await page.waitForTimeout(300);
  await page.setViewportSize({ width: 1000, height: 720 });
  await page.waitForTimeout(400);
  report.canvases.bounce = await assertFits("bounce", ".bounce-canvas", ".bounce-game");
  await page.waitForTimeout(1200);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(400);
  await assertFits("bounce", ".bounce-canvas", ".bounce-game");
}
await close();

// Build: resize with a few items.
await open("build");
{
  const box = await page.locator(".build-canvas").boundingBox();
  await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.52);
  await page.waitForTimeout(250);
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.waitForTimeout(500);
  report.canvases.build = await assertFits("build", ".build-canvas", ".build-game");
  await page.mouse.click(900, 400);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(450);
  await assertFits("build", ".build-canvas", ".build-game");
}
await close();

// Puzzle / seek DOM resize.
for (const id of ["puzzle", "seek"]) {
  await open(id);
  await page.setViewportSize({ width: 1080, height: 740 });
  await page.waitForTimeout(450);
  const overflow = await page.locator("#game-stage").evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight }));
  report[id] = overflow;
  assert.ok(overflow.sw <= overflow.cw + 1 && overflow.sh <= overflow.ch + 1, `${id} overflow after resize`);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(400);
  await close();
}

// World canvas after returning at both sizes.
await page.setViewportSize({ width: 1000, height: 700 });
await page.waitForTimeout(500);
report.hubAfterResize = await page.evaluate(() => {
  const c = document.querySelector("#world-canvas");
  const r = c.getBoundingClientRect();
  return { css: [r.width, r.height], buffer: [c.width, c.height], inner: [innerWidth, innerHeight] };
});
assert.ok(Math.abs(report.hubAfterResize.css[0] - 1000) < 1 && Math.abs(report.hubAfterResize.css[1] - 700) < 1);
assert.ok(report.hubAfterResize.buffer[0] * report.hubAfterResize.buffer[1] <= 2_100_000, "world pixel budget exceeded");
report.errors = errors;
console.log(JSON.stringify(report, null, 2));
assert.equal(errors.length, 0, errors.join(" | "));
await browser.close();
