import { chromium } from "playwright-core";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL || "http://127.0.0.1:5188/";
const dpr = Number(process.env.DPR || 2);
const w = Number(process.env.W || 1440);
const h = Number(process.env.H || 900);
const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ["--use-angle=metal", "--enable-webgl", "--ignore-gpu-blocklist"] });
const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await page.addInitScript(() => localStorage.clear());
await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(700);
await page.locator("#start-btn").click();
await page.waitForTimeout(1300);
const canvasInfo = await page.locator("#world-canvas").evaluate((el) => ({ width: el.width, height: el.height }));
const stats = await page.evaluate(async () => {
  const frames = [];
  let last = performance.now();
  const start = last;
  await new Promise((resolve) => {
    const tick = (now) => {
      frames.push(now - last);
      last = now;
      if (now - start < 3500) requestAnimationFrame(tick);
      else resolve();
    };
    requestAnimationFrame(tick);
  });
  const sorted = frames.slice(1).sort((a, b) => a - b);
  const avg = sorted.reduce((a, b) => a + b, 0) / sorted.length;
  const p = (q) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
  return { frames: sorted.length, fps: +(1000 / avg).toFixed(1), avg: +avg.toFixed(2), p50: +p(0.5).toFixed(2), p95: +p(0.95).toFixed(2), worst: +sorted[sorted.length - 1].toFixed(2), over33: sorted.filter((v) => v > 33).length };
});
console.log(JSON.stringify({ dpr, viewport: [w, h], canvasInfo, stats, errors }, null, 2));
await browser.close();
