import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const BASE = process.env.BASE_URL || "http://127.0.0.1:5188/";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const results = [];
const failures = [];

async function step(name, fn) {
  const started = Date.now();
  try {
    const detail = await fn();
    results.push({ name, ok: true, ms: Date.now() - started, detail: detail ?? null });
  } catch (error) {
    failures.push({ name, ok: false, error: error.message });
    results.push({ name, ok: false, ms: Date.now() - started, error: error.message });
  }
}

const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME,
  args: ["--use-angle=metal", "--enable-webgl", "--ignore-gpu-blocklist"],
});

const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  acceptDownloads: true,
});
const page = await context.newPage();
page.setDefaultTimeout(12000);
const errors = [];
page.on("pageerror", (e) => errors.push(`[pageerror] ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(`[console] ${m.text()}`);
});
await page.goto(BASE, { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(700);

const layerSettled = async (target = page) => {
  await target.waitForFunction(() => {
    const layer = document.querySelector("#game-layer");
    if (!layer?.classList.contains("is-open")) return false;
    const transform = getComputedStyle(layer).transform;
    return transform === "none" || transform === "matrix(1, 0, 0, 1, 0, 0)";
  }, { timeout: 5000 });
  await target.waitForTimeout(120);
};

const hub = async () => {
  await page.waitForFunction(() => document.querySelector("#hub")?.classList.contains("is-ready"), { timeout: 8000 });
  await page.waitForTimeout(250);
};
const openGame = async (id) => {
  await page.locator(`.dock-game[data-game="${id}"]`).click();
  await layerSettled(page);
  await page.waitForTimeout(250);
};
const closeGame = async () => {
  if (await page.locator("#result-home").isVisible().catch(() => false)) await page.locator("#result-home").click();
  else await page.locator("#game-back").click();
  await page.waitForFunction(() => !document.querySelector("#game-layer")?.classList.contains("is-open"), { timeout: 4000 });
  await page.waitForTimeout(600);
};

// ---------------------------------------------------------------------------
// Landing + hub
// ---------------------------------------------------------------------------
await step("页面标题与落地页关键内容", async () => {
  assert.equal(await page.title(), "莉莉兰的梦幻乐园");
  assert.equal(await page.locator("#landing").isVisible(), true);
  assert.equal(await page.locator("#start-btn").isVisible(), true);
  assert.equal(await page.locator(".landing-title").isVisible(), true);
  assert.equal(await page.locator("#game-layer").getAttribute("aria-hidden"), "true");
});

await step("声音开关同步（静音/恢复）", async () => {
  const btn = page.locator("#landing-sound");
  assert.equal(await btn.getAttribute("aria-pressed"), "true");
  await btn.click();
  await page.waitForTimeout(120);
  assert.equal(await btn.getAttribute("aria-pressed"), "false");
  assert.equal(await btn.locator("use").getAttribute("href"), "#icon-muted");
  await btn.click();
  await page.waitForTimeout(120);
  assert.equal(await btn.getAttribute("aria-pressed"), "true");
  assert.equal(await btn.locator("use").getAttribute("href"), "#icon-sound");
});

await step("进入乐园：HUD、6 个游戏入口、3D 画布", async () => {
  await page.locator("#start-btn").click();
  await hub();
  assert.equal(await page.locator(".dock-game").count(), 6);
  assert.equal(await page.locator("#star-count").innerText(), "0");
  assert.equal(await page.locator("#world-canvas").evaluate((el) => el.width > 500 && el.height > 300), true);
  assert.equal(await page.locator(".mascot-bubble").isVisible(), true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
});

await step("帮助弹窗：打开、焦点、Esc 关闭与焦点归还", async () => {
  await page.locator("#help-toggle").click();
  await page.waitForFunction(() => document.querySelector("#modal-root")?.classList.contains("is-open"));
  await page.waitForTimeout(200);
  assert.equal(await page.locator(".modal-title").innerText(), "怎么玩？");
  assert.equal(await page.evaluate(() => document.activeElement?.classList.contains("modal-close")), true);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector("#modal-root")?.classList.contains("is-open"));
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => document.activeElement?.id), "help-toggle");
});

await step("星星罐弹窗", async () => {
  await page.locator("#star-jar").click();
  await page.waitForFunction(() => document.querySelector("#modal-root")?.classList.contains("is-open"));
  assert.match(await page.locator(".jar-total").innerText(), /0 \/ 18/);
  await page.locator(".modal-close").click();
  await page.waitForFunction(() => !document.querySelector("#modal-root")?.classList.contains("is-open"));
  await page.waitForTimeout(350);
});

await step("3D 花园悬浮提示与点击进入游戏", async () => {
  // Aim at the rhythm stage itself. (Charm halos are ignored by picking so a
  // neighbouring station can no longer steal the click.)
  await page.mouse.move(350, 555);
  await page.waitForTimeout(250);
  const tooltip = await page.locator("#world-tooltip").innerText();
  assert.match(tooltip, /星光音乐会/);
  assert.doesNotMatch(tooltip, /undefined/);
  assert.equal(await page.locator("#world-tooltip").evaluate((el) => el.classList.contains("visible")), true);
  await page.mouse.click(350, 555);
  await layerSettled(page);
  await page.waitForTimeout(500);
  assert.equal(await page.locator("#game-title").innerText(), "星光音乐会");
  assert.equal(await page.evaluate(() => document.querySelector("#game-layer").contains(document.activeElement)), true);
  await page.locator("#game-back").click();
  await hub();
  await page.waitForFunction(() => document.activeElement?.dataset?.game === "rhythm", { timeout: 1800 });
});

// ---------------------------------------------------------------------------
// Six games
// ---------------------------------------------------------------------------
let rhythmStars = 0;
await step("星光音乐会：开始、倒计时、击打、结算与重开", async () => {
  await openGame("rhythm");
  await page.locator(".rhythm-start").click();
  await page.waitForTimeout(3450);
  assert.equal(await page.locator(".rhythm-ready").evaluate((el) => el.classList.contains("is-hidden")), true);
  const pads = page.locator(".rhythm-pad");
  for (let i = 0; i < 70; i += 1) {
    if (await page.locator(".game-result.is-open").isVisible().catch(() => false)) break;
    await pads.nth(i % 4).click({ force: true });
    await page.waitForTimeout(390);
  }
  await page.waitForSelector(".game-result.is-open", { timeout: 7000 });
  rhythmStars = await page.locator(".result-star.on").count();
  assert.ok(rhythmStars >= 1, `rhythmStars=${rhythmStars}`);
  assert.match(await page.locator(".result-stat").innerText(), /接住 \d+ \/ 32/);
  await page.locator("#result-replay").click();
  await page.waitForTimeout(400);
  assert.equal(await page.locator(".game-result.is-open").count(), 0);
  assert.equal(await page.locator(".rhythm-ready").isVisible(), true);
  await page.locator("#game-back").click();
  await hub();
});

await step("彩虹果冻拼图：3×3 完成、结果焦点循环、重开与 2×2", async () => {
  await openGame("puzzle");
  const solve = async (n) => {
    for (let i = 0; i < n * n; i += 1) {
      const pieces = await page.locator(".puzzle-tile").evaluateAll((els) => els.map((el) => Number(el.dataset.piece)));
      if (pieces[i] === i) continue;
      const j = pieces.indexOf(i);
      await page.locator(`.puzzle-tile[data-pos="${i}"]`).click();
      await page.waitForTimeout(45);
      await page.locator(`.puzzle-tile[data-pos="${j}"]`).click();
      await page.waitForTimeout(330);
    }
  };
  await solve(3);
  await page.waitForSelector(".game-result.is-open", { timeout: 5000 });
  assert.equal(await page.locator(".result-star.on").count(), 3);
  assert.equal(await page.locator(".result-preview img").count(), 1);
  await page.waitForTimeout(450);
  // Focus trap: initial focus is replay (last); Tab wraps to home (first).
  assert.equal(await page.evaluate(() => document.activeElement?.id), "result-replay");
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement?.id), "result-home");
  await page.locator("#result-replay").click();
  await page.waitForTimeout(350);
  await page.locator('.puzzle-size[data-size="2"]').click();
  await page.waitForTimeout(350);
  assert.equal(await page.locator(".puzzle-tile").count(), 4);
  await page.locator(".puzzle-peek").click();
  await page.waitForTimeout(200);
  assert.equal(await page.locator(".puzzle-preview").evaluate((el) => el.classList.contains("is-open")), true);
  await page.locator(".puzzle-preview-close").click();
  await page.waitForTimeout(200);
  await solve(2);
  await page.waitForSelector(".game-result.is-open", { timeout: 5000 });
  assert.equal(await page.locator(".result-star.on").count(), 3);
  await closeGameToHub();
});

async function closeGameToHub() {
  await page.locator("#result-home").click();
  await page.waitForFunction(() => !document.querySelector("#game-layer")?.classList.contains("is-open"));
  await page.waitForTimeout(600);
}

await step("露珠弹弹乐：自动瞄准收集 6 颗星并完成", async () => {
  await openGame("bounce");
  const box = await page.locator(".bounce-canvas").boundingBox();
  for (let shot = 0; shot < 10; shot += 1) {
    if (await page.locator(".game-result.is-open").isVisible().catch(() => false)) break;
    await page.waitForFunction(() => document.querySelector(".bounce-game")?.dataset.ballReady === "true" || document.querySelector(".game-result.is-open"), { timeout: 20000 }).catch(() => {});
    if (await page.locator(".game-result.is-open").isVisible().catch(() => false)) break;
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.79);
    await page.waitForTimeout(220);
  }
  await page.waitForSelector(".game-result.is-open", { timeout: 25000 });
  assert.equal(await page.locator(".bounce-stars-found").innerText(), "6");
  assert.equal(await page.locator(".result-star.on").count(), 3);
  await closeGameToHub();
});

await step("萤光森林寻宝：提示、找到 6 位朋友、重开", async () => {
  await openGame("seek");
  await page.locator(".seek-hint-button").click();
  await page.waitForTimeout(200);
  assert.equal(await page.locator(".seek-friend.is-hinted").count(), 1);
  assert.match(await page.locator(".seek-hint-used").innerText(), /提示 1 次/);
  const friends = await page.locator(".seek-friend").evaluateAll((els) => els.map((el) => el.dataset.friend));
  for (const id of friends) {
    await page.locator(`.seek-friend[data-friend="${id}"]`).click({ force: true });
    await page.waitForTimeout(130);
  }
  await page.waitForSelector(".game-result.is-open", { timeout: 5000 });
  assert.equal(await page.locator(".result-star.on").count(), 3);
  await page.locator("#result-replay").click();
  await page.waitForTimeout(450);
  assert.equal(await page.locator(".result-card").count(), 0);
  assert.equal(await page.locator(".seek-friend").count(), 6);
  await page.locator("#game-back").click();
  await hub();
});

await step("彩虹涂鸦坊：绘制、印章、撤销、清空、下载、完成", async () => {
  await openGame("draw");
  const box = await page.locator(".draw-canvas").boundingBox();
  assert.ok(box && box.width > 600 && box.height > 250);
  for (let i = 0; i < 2; i += 1) {
    const y = box.y + box.height * (0.3 + i * 0.18);
    await page.mouse.move(box.x + 100, y);
    await page.mouse.down();
    for (let s = 0; s < 15; s += 1) {
      await page.mouse.move(box.x + 100 + s * 20, y + Math.sin(s / 2) * 24);
      await page.waitForTimeout(8);
    }
    await page.mouse.up();
  }
  await page.locator('.draw-tool[data-tool="star"]').click();
  await page.mouse.click(box.x + 420, box.y + 120);
  await page.locator('.draw-stamp[data-stamp="butterfly"]').click();
  await page.mouse.click(box.x + 700, box.y + 200);
  await page.waitForTimeout(200);
  await page.locator(".draw-undo").click();
  await page.waitForTimeout(150);
  const downloadPromise = page.waitForEvent("download", { timeout: 4000 }).catch(() => null);
  await page.locator(".draw-save").click();
  const download = await downloadPromise;
  assert.ok(download, "PNG download should start");
  assert.match(download.suggestedFilename(), /\.png$/);
  await page.locator(".draw-clear").click();
  await page.waitForTimeout(150);
  assert.equal(await page.locator(".draw-clear").evaluate((el) => el.classList.contains("is-armed")), true);
  await page.locator(".draw-clear").click();
  await page.waitForTimeout(150);
  // Empty canvas cannot finish.
  await page.locator(".draw-finish").click();
  await page.waitForTimeout(200);
  assert.equal(await page.locator(".game-result.is-open").count(), 0);
  // Draw again then finish.
  await page.mouse.move(box.x + 120, box.y + 120);
  await page.mouse.down();
  await page.mouse.move(box.x + 500, box.y + 240, { steps: 10 });
  await page.mouse.up();
  await page.locator(".draw-finish").click();
  await page.waitForSelector(".game-result.is-open", { timeout: 4000 });
  assert.equal(await page.locator(".result-star.on").count(), 3);
  assert.equal(await page.locator(".result-preview img").count(), 1);
  await closeGameToHub();
});

await step("虫虫小花园：放置、撤销、完成与布局保存", async () => {
  await openGame("build");
  assert.equal(await page.locator(".build-count-num").innerText(), "3");
  const box = await page.locator(".build-canvas").boundingBox();
  const w = box.width;
  const h = box.height;
  const tw = Math.min((w - 30) / 6.4, (h - 90 - 188) / 4.05);
  const ox = w / 2 - 2 * tw / 4;
  const oy = 90 + (h - 90 - 188) * 0.53 - 10 * tw / 8;
  const cell = (col, row) => ({
    x: box.x + ox + (col - row) * tw / 2,
    y: box.y + oy + (col + row) * tw / 4,
  });
  const place = async (key, col, row) => {
    await page.locator(`.build-item[data-item="${key}"]`).click();
    const p = cell(col, row);
    await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(180);
  };
  await place("tree", 0, 0);
  assert.equal(await page.locator(".build-count-num").innerText(), "4");
  await place("pond", 6, 4);
  assert.equal(await page.locator(".build-count-num").innerText(), "5");
  await page.locator(".build-undo").click();
  await page.waitForTimeout(150);
  assert.equal(await page.locator(".build-count-num").innerText(), "4");
  await place("lantern", 0, 4);
  assert.equal(await page.locator(".build-count-num").innerText(), "5");
  await page.locator(".build-finish-button").click();
  await page.waitForSelector(".game-result.is-open", { timeout: 4000 });
  assert.equal(await page.locator(".result-star.on").count(), 3);
  assert.match(await page.locator(".result-stat").innerText(), /种下 5 个宝贝/);
  await closeGameToHub();
});

// ---------------------------------------------------------------------------
// Persistence + refresh
// ---------------------------------------------------------------------------
let totalBeforeReload = 0;
await step("刷新后星星与花园布局保持", async () => {
  totalBeforeReload = Number(await page.locator("#star-count").innerText());
  assert.ok(totalBeforeReload >= 15, `totalBeforeReload=${totalBeforeReload}`);
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  await page.locator("#start-btn").click();
  await hub();
  assert.equal(Number(await page.locator("#star-count").innerText()), totalBeforeReload);
  await page.locator('.dock-game[data-game="build"]').click();
  await layerSettled(page);
  await page.waitForTimeout(250);
  assert.equal(await page.locator(".build-count-num").innerText(), "5");
  await page.locator("#game-back").click();
  await hub();
});

await step("键盘：游戏打开后焦点进入游戏，关闭后回到入口", async () => {
  await page.locator('.dock-game[data-game="puzzle"]').click();
  await page.waitForFunction(() => document.activeElement?.id === "game-layer", { timeout: 2000 });
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector("#game-layer")?.classList.contains("is-open"));
  await page.waitForFunction(() => document.activeElement?.dataset?.game === "puzzle", { timeout: 2500 });
});

await context.close();

// ---------------------------------------------------------------------------
// Mobile functional pass
// ---------------------------------------------------------------------------
const mobileContext = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
const mp = await mobileContext.newPage();
mp.setDefaultTimeout(14000);
const mobileErrors = [];
mp.on("pageerror", (e) => mobileErrors.push(`[pageerror] ${e.message}`));
mp.on("console", (m) => { if (m.type() === "error") mobileErrors.push(`[console] ${m.text()}`); });
await mp.addInitScript(() => localStorage.clear());
await mp.goto(BASE, { waitUntil: "networkidle" });
await mp.waitForTimeout(700);

await step("移动端：无横向溢出、头部不重叠、开始游戏", async () => {
  assert.equal(await mp.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
  await mp.locator("#start-btn").tap();
  await mp.waitForFunction(() => document.querySelector("#hub")?.classList.contains("is-ready"));
  await mp.waitForTimeout(500);
  assert.equal(await mp.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
  const box = await mp.locator("#game-dock").boundingBox();
  assert.ok(box.width <= 390 && box.height < 230);
  const overflow = await mp.evaluate(() => [...document.querySelectorAll(".dock-game")].every((el) => el.getBoundingClientRect().right <= innerWidth));
  assert.equal(overflow, true);
});

await step("移动端：六个游戏均可打开且不溢出", async () => {
  for (const id of ["rhythm", "puzzle", "bounce", "seek", "draw", "build"]) {
    await mp.locator(`.dock-game[data-game="${id}"]`).tap();
    await layerSettled(mp);
    await mp.waitForTimeout(200);
    const info = await mp.locator("#game-stage").evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight }));
    assert.ok(info.sw <= info.cw + 1, `${id} horizontal overflow ${info.sw}/${info.cw}`);
    assert.ok(info.sh <= info.ch + 1, `${id} vertical overflow ${info.sh}/${info.ch}`);
    const header = await mp.evaluate(() => {
      const h = document.querySelector(".game-heading").getBoundingClientRect();
      const tools = document.querySelector(".game-header-tools").getBoundingClientRect();
      return h.right <= tools.left + 0.5;
    });
    assert.equal(header, true, `${id} header overlap`);
    await mp.locator("#game-back").tap();
    await mp.waitForTimeout(350);
  }
});

await step("移动端：涂鸦触摸绘制与完成", async () => {
  await mp.locator('.dock-game[data-game="draw"]').tap();
  await layerSettled(mp);
  await mp.waitForTimeout(250);
  const box = await mp.locator(".draw-canvas").boundingBox();
  const cdp = await mobileContext.newCDPSession(mp);
  const x1 = box.x + 60;
  const y1 = box.y + 80;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x1, y: y1, id: 1 }] });
  for (let i = 1; i <= 10; i += 1) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x1 + i * 20, y: y1 + Math.sin(i / 2) * 20, id: 1 }] });
    await mp.waitForTimeout(12);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await mp.waitForTimeout(200);
  await mp.locator(".draw-finish").tap();
  await mp.waitForSelector(".game-result.is-open", { timeout: 4000 });
  assert.equal(await mp.locator(".result-star.on").count(), 3);
  await closeMobileGame(mp);
});

await step("移动端：花园点按放置与完成", async () => {
  await mp.locator('.dock-game[data-game="build"]').tap();
  await layerSettled(mp);
  await mp.waitForTimeout(350);
  const box = await mp.locator(".build-canvas").boundingBox();
  const w = box.width;
  const h = box.height;
  const tw = Math.min((w - 30) / 6.4, (h - 90 - 188) / 4.05);
  const ox = w / 2 - 2 * tw / 4;
  const oy = 90 + (h - 90 - 188) * 0.53 - 10 * tw / 8;
  await mp.locator('.build-item[data-item="tree"]').tap();
  await mp.waitForTimeout(160);
  await mp.touchscreen.tap(box.x + ox, box.y + oy);
  await mp.waitForTimeout(250);
  await mp.locator('.build-item[data-item="flower"]').tap();
  await mp.waitForTimeout(160);
  await mp.touchscreen.tap(box.x + ox + (6 - 4) * tw / 2, box.y + oy + (6 + 4) * tw / 4);
  await mp.waitForTimeout(300);
  assert.equal(await mp.locator(".build-count-num").innerText(), "5");
  await mp.locator(".build-finish-button").tap();
  await mp.waitForSelector(".game-result.is-open", { timeout: 4000 });
  assert.equal(await mp.locator(".result-star.on").count(), 3);
  await closeMobileGame(mp);
});

async function closeMobileGame(target) {
  if (await target.locator("#result-home").isVisible().catch(() => false)) await target.locator("#result-home").tap();
  else await target.locator("#game-back").tap();
  await target.waitForFunction(() => !document.querySelector("#game-layer")?.classList.contains("is-open"));
  await target.waitForTimeout(700);
}

await step("移动端：弹珠自动发射至结算", async () => {
  await mp.locator('.dock-game[data-game="bounce"]').tap();
  await layerSettled(mp);
  await mp.waitForTimeout(250);
  const box = await mp.locator(".bounce-canvas").boundingBox();
  for (let shot = 0; shot < 10; shot += 1) {
    if (await mp.locator(".game-result.is-open").isVisible().catch(() => false)) break;
    await mp.waitForFunction(() => document.querySelector(".bounce-game")?.dataset.ballReady === "true" || document.querySelector(".game-result.is-open"), { timeout: 20000 }).catch(() => {});
    if (await mp.locator(".game-result.is-open").isVisible().catch(() => false)) break;
    await mp.touchscreen.tap(box.x + box.width * 0.5, box.y + box.height * 0.79);
    await mp.waitForTimeout(220);
  }
  await mp.waitForSelector(".game-result.is-open", { timeout: 25000 });
  assert.equal(await mp.locator(".result-star.on").count(), 3);
  await closeMobileGame(mp);
});

await mobileContext.close();
await browser.close();

console.log(JSON.stringify({ results, failures, errors, mobileErrors, totalBeforeReload }, null, 2));
if (failures.length || errors.length || mobileErrors.length) process.exit(1);
