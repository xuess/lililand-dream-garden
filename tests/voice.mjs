import { chromium } from "playwright-core";
import { readFileSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * Voice narration checks (Xiaomi MiMo TTS clips pre-generated into public/voice):
 *  - every clip in src/data/voice-manifest.json exists on disk and is served
 *  - UI: three synced narration switches (landing / hub / game header)
 *  - playback through Web Audio (BufferSourceNode with real MP3 durations)
 *  - welcome -> game instruction -> result narration sequence
 *  - toggling narration off silences clips; toggling it while master-muted
 *    restores both sound and narration
 *  - persistence across reload
 *  - dev-only: every 3D mascot/friend line resolves to a generated clip
 */

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL || "http://127.0.0.1:5188/";
const basePath = new URL(BASE).pathname.endsWith("/") ? new URL(BASE).pathname : `${new URL(BASE).pathname}/`;
const relativePath = (pathname) => (pathname.startsWith(basePath) ? "/" + pathname.slice(basePath.length) : pathname);
const manifest = JSON.parse(readFileSync("src/data/voice-manifest.json", "utf8"));
const issues = [];
const check = (cond, msg) => {
  if (!cond) issues.push(msg);
};
const clipIds = Object.keys(manifest.clips || {});
check(clipIds.length >= 30, `manifest has too few clips: ${clipIds.length}`);
for (const [id, clip] of Object.entries(manifest.clips || {})) {
  const rel = `public/${clip.file}`;
  check(existsSync(rel) && statSync(rel).size > 1500, `missing/small voice file for ${id}: ${rel}`);
}

const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME,
  args: ["--use-angle=metal", "--enable-webgl", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"],
});
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await context.newPage();
page.setDefaultTimeout(12000);
const errors = [];
const voiceRequests = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
page.on("request", (req) => {
  const path = relativePath(new URL(req.url()).pathname);
  if (path.startsWith("/voice/") && path.endsWith(".mp3")) voiceRequests.push(path);
});
// Observe real Web Audio BufferSource playback (only used by narration).
await page.addInitScript(() => {
  window.__voiceSources = [];
  const proto = (window.AudioContext || window.webkitAudioContext)?.prototype;
  if (!proto) return;
  const original = proto.createBufferSource;
  proto.createBufferSource = function patched() {
    const source = original.apply(this, arguments);
    const originalStart = source.start.bind(source);
    source.start = function start(...args) {
      // Narration clips are 3–25s; short noise buffers (0.3–0.6s) are SFX.
      if (source.buffer && source.buffer.duration >= 1.5) {
        window.__voiceSources.push({ duration: +source.buffer.duration.toFixed(2), at: Math.round(performance.now()) });
      }
      return originalStart(...args);
    };
    return source;
  };
});
await page.goto(BASE, { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(600);

const results = {};

// ---- All clips served & manifest sanity -----------------------------------
{
  const fetched = await page.evaluate(async (clips) => {
    const out = [];
    for (const [id, clip] of Object.entries(clips)) {
      const res = await fetch(clip.file);
      const buf = await res.arrayBuffer();
      out.push({ id, status: res.status, bytes: buf.byteLength, type: res.headers.get("content-type") || "" });
    }
    return out;
  }, manifest.clips);
  const bad = fetched.filter((f) => f.status !== 200 || f.bytes < 1500 || !/mpeg|mp3|octet-stream/.test(f.type));
  check(bad.length === 0, `clip fetch problems: ${JSON.stringify(bad.slice(0, 5))}`);
  results.clips = { count: fetched.length, totalKB: Math.round(fetched.reduce((s, f) => s + f.bytes, 0) / 1024) };
  console.log(`PASS voice clips served: ${results.clips.count} files, ${results.clips.totalKB} KB`);
}

// ---- Default UI state ------------------------------------------------------
const defaultState = await page.evaluate(() => {
  const state = (sel) => {
    const el = document.querySelector(sel);
    return el ? { pressed: el.getAttribute("aria-pressed"), label: el.getAttribute("aria-label"), href: el.querySelector("use")?.getAttribute("href") } : null;
  };
  return { landing: state("#landing-voice"), hub: state("#voice-toggle"), game: state("#game-voice") };
});
for (const [key, s] of Object.entries(defaultState)) {
  check(s && s.pressed === "true" && s.label === "关闭语音旁白" && s.href === "#icon-voice", `default ${key} voice button wrong: ${JSON.stringify(s)}`);
}
console.log("PASS three narration switches present and synced by default");

// ---- Welcome narration after entering hub ---------------------------------
await page.locator("#start-btn").click();
await page.waitForFunction(() => document.querySelector("#hub")?.classList.contains("is-ready"));
await page.waitForFunction(() => window.__voiceSources.length >= 1, null, { timeout: 6000 }).catch(() => {});
await page.waitForTimeout(250);
const afterWelcome = await page.evaluate(() => ({ sources: window.__voiceSources.slice(), modalOpen: document.querySelector("#modal-root")?.classList.contains("is-open") }));
check(afterWelcome.sources.length >= 1, "welcome narration did not play");
check(afterWelcome.sources[0] && afterWelcome.sources[0].duration > 6, `welcome clip duration unexpected: ${JSON.stringify(afterWelcome.sources[0])}`);
check(voiceRequests.includes("/voice/welcome.mp3"), `welcome.mp3 was not fetched (${voiceRequests.join(",")})`);
results.welcome = afterWelcome.sources[0];
console.log(`PASS welcome narration plays (${afterWelcome.sources[0]?.duration}s)`);

// Dev-only: every 3D line resolves to a generated clip.
const devHook = await page.evaluate(() => typeof window.__lililandVoice !== "undefined");
if (devHook) {
  const lines = [
    "闪闪：欢迎来到莉莉兰！每一颗星星都藏着一个快乐的小秘密。",
    "闪闪：玩小游戏可以收集星星，点亮我们的许愿树！",
    "闪闪：别怕拼错，再来一次就好啦。",
    "闪闪：你听见了吗？花朵们在唱摇篮曲。",
    "闪闪：今天也要开开心心地玩哦！",
    "点点：我发现一片超级软的叶子！",
    "点点：数一数我背上有几颗小星星？",
    "蜜蜜：嗡嗡嗡～花儿今天好香呀！",
    "蜜蜜：要不要一起去采花蜜？",
    "蝶蝶：我的翅膀像不像小彩虹？",
    "蝶蝶：飞起来的时候，风是甜的！",
    "慢慢：别着急，慢慢走也会到达哦。",
    "慢慢：我的小房子今天也很闪亮。",
    "闪闪：许愿树上的星星都亮起来啦，谢谢你把莉莉兰变得这么美！",
    "闪闪：每玩一次小游戏，许愿树就会多亮一点点。",
  ];
  const resolved = await page.evaluate((items) => items.map((line) => ({ line, id: window.__lililandVoice.resolveText(line) })), lines);
  const missing = resolved.filter((item) => !item.id);
  check(missing.length === 0, `3D lines without voice clip: ${JSON.stringify(missing)}`);
  results.devLines = resolved.length;
  console.log(`PASS all ${resolved.length} 3D character lines map to generated voice clips (dev check)`);
} else {
  console.log("     (production build: skipping dev-only 3D text-mapping check)");
}

// ---- Toggle narration off: modal must stay silent -------------------------
{
  const before = await page.evaluate(() => window.__voiceSources.length);
  await page.locator("#voice-toggle").click();
  await page.waitForTimeout(150);
  const off = await page.evaluate(() => ({
    hub: document.querySelector("#voice-toggle").getAttribute("aria-pressed"),
    landing: document.querySelector("#landing-voice").getAttribute("aria-pressed"),
    game: document.querySelector("#game-voice").getAttribute("aria-pressed"),
    href: document.querySelector("#voice-toggle use").getAttribute("href"),
    toast: document.querySelector("#toast-root")?.textContent || "",
  }));
  check(off.hub === "false" && off.landing === "false" && off.game === "false" && off.href === "#icon-voice-off", `voice off UI not synced: ${JSON.stringify(off)}`);
  check(/语音旁白关闭啦/.test(off.toast), `missing voice-off toast: ${off.toast}`);
  await page.locator("#star-jar").click();
  await page.waitForFunction(() => document.querySelector("#modal-root")?.classList.contains("is-open"));
  await page.waitForTimeout(500);
  const silent = await page.evaluate(() => window.__voiceSources.length);
  check(silent === before, `voice played while narration was off (${before} → ${silent})`);
  await page.locator(".modal-close").click();
  await page.waitForFunction(() => !document.querySelector("#modal-root")?.classList.contains("is-open"));
  await page.waitForTimeout(350);
  console.log("PASS narration off → buttons muted, opening star jar stays silent");
}

// ---- Toggle narration back on: confirmation clip --------------------------
{
  const before = await page.evaluate(() => window.__voiceSources.length);
  await page.locator("#voice-toggle").click();
  await page.waitForFunction((n) => window.__voiceSources.length > n, before, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(200);
  const on = await page.evaluate(() => ({
    pressed: document.querySelector("#voice-toggle").getAttribute("aria-pressed"),
    href: document.querySelector("#voice-toggle use").getAttribute("href"),
    sources: window.__voiceSources.slice(),
    toast: document.querySelector("#toast-root")?.textContent || "",
  }));
  check(on.pressed === "true" && on.href === "#icon-voice", `voice on UI wrong: ${JSON.stringify(on)}`);
  check(on.sources.length > before, "voice_on confirmation clip did not play");
  check(voiceRequests.includes("/voice/voice_on.mp3"), "voice_on.mp3 was not fetched");
  check(/语音旁白打开啦/.test(on.toast), "missing voice-on toast");
  console.log(`PASS narration on → confirmation clip plays (${on.sources.at(-1)?.duration}s)`);
}

// ---- Game instruction → result narration ----------------------------------
{
  await page.locator('.dock-game[data-game="seek"]').click();
  await page.waitForFunction(() => document.querySelector("#game-layer")?.classList.contains("is-open"));
  await page.waitForFunction(() => window.__voiceSources.length >= 5, null, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(250);
  check(voiceRequests.includes("/voice/game_seek.mp3"), `game_seek.mp3 not requested (${voiceRequests.join(",")})`);
  const beforeResult = await page.evaluate(() => window.__voiceSources.length);
  await page.waitForTimeout(500);
  // Solve seek.
  await page.locator(".seek-hint-button").click();
  await page.waitForTimeout(100);
  const friends = await page.locator(".seek-friend").evaluateAll((els) => els.map((el) => el.dataset.friend));
  for (const id of friends) {
    await page.locator(`.seek-friend[data-friend="${id}"]`).click({ force: true });
    await page.waitForTimeout(70);
  }
  await page.waitForSelector(".game-result.is-open", { timeout: 6000 });
  await page.waitForFunction((n) => window.__voiceSources.length > n, beforeResult, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(250);
  check(voiceRequests.includes("/voice/result_3.mp3"), `result_3.mp3 not requested (${voiceRequests.join(",")})`);
  const afterResult = await page.evaluate(() => window.__voiceSources.slice());
  check(afterResult.length > beforeResult, "result narration did not play");
  const last = afterResult.at(-1);
  check(last && last.duration > 2 && last.duration < 6, `result clip duration unexpected: ${JSON.stringify(last)}`);
  console.log(`PASS game opens with instruction clip, finishing speaks result clip (${last?.duration}s)`);
  results.gameFlow = { requests: voiceRequests.filter((p) => /game_seek|result_3/.test(p)) };
  // Mute while closing result: closing triggers flyStar etc, voice stops cleanly.
  await page.locator("#game-voice").isVisible().catch(() => false);
  await page.locator("#result-home").click();
  await page.waitForFunction(() => !document.querySelector("#game-layer")?.classList.contains("is-open"));
  await page.waitForTimeout(400);
}

// ---- Master mute ↔ narration coupling -------------------------------------
{
  // Mute master sound: voice buttons should look muted.
  await page.locator("#sound-toggle").click();
  await page.waitForTimeout(160);
  const muted = await page.evaluate(() => ({
    sound: document.querySelector("#sound-toggle").getAttribute("aria-pressed"),
    voice: document.querySelector("#voice-toggle").getAttribute("aria-pressed"),
    href: document.querySelector("#voice-toggle use").getAttribute("href"),
  }));
  check(muted.sound === "false" && muted.voice === "false" && muted.href === "#icon-voice-off", `master mute did not mute voice UI: ${JSON.stringify(muted)}`);
  // Tapping voice while master-muted should restore both and speak.
  const before = await page.evaluate(() => window.__voiceSources.length);
  await page.locator("#voice-toggle").click();
  await page.waitForFunction((n) => window.__voiceSources.length > n, before, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(180);
  const restored = await page.evaluate(() => ({
    sound: document.querySelector("#sound-toggle").getAttribute("aria-pressed"),
    voice: document.querySelector("#voice-toggle").getAttribute("aria-pressed"),
    sources: window.__voiceSources.length,
  }));
  check(restored.sound === "true" && restored.voice === "true" && restored.sources > before, `voice button did not restore sound+narration: ${JSON.stringify(restored)}`);
  console.log("PASS master mute state syncs with narration; narration button restores both");
}

// ---- Persistence -----------------------------------------------------------
{
  await page.locator("#voice-toggle").click(); // turn narration off
  await page.waitForTimeout(150);
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(550);
  const persisted = await page.evaluate(() => ({
    landing: document.querySelector("#landing-voice").getAttribute("aria-pressed"),
    href: document.querySelector("#landing-voice use").getAttribute("href"),
    stored: localStorage.getItem("lililand-dream-garden:voice:v1"),
  }));
  check(persisted.landing === "false" && persisted.href === "#icon-voice-off", `voice preference not restored: ${JSON.stringify(persisted)}`);
  check(String(persisted.stored) === "false", `localStorage voice pref wrong: ${persisted.stored}`);
  console.log("PASS narration preference persists across reload");
}

check(errors.length === 0, `console/page errors: ${errors.join(" | ")}`);
results.requests = [...new Set(voiceRequests)];
results.errors = errors;
await context.close();
await browser.close();
console.log(JSON.stringify({ results, issues }, null, 2));
if (issues.length) process.exit(1);
console.log("PASS voice narration end-to-end");
