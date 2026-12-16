import { chromium } from "playwright-core";
import assert from "node:assert/strict";

/**
 * Production PWA / offline / privacy-hardening test.
 * Requires a production build served by `npm run preview` (default :5189).
 *
 * Verifies manifest + icons, strict CSP, service worker precache,
 * Home-Screen meta tags, offline cold reload and offline gameplay.
 */

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL || "http://127.0.0.1:5189/";
const IPAD_UA =
  "Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME,
  args: ["--use-angle=metal", "--enable-webgl", "--ignore-gpu-blocklist"],
});
const context = await browser.newContext({
  viewport: { width: 1024, height: 768 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  userAgent: IPAD_UA,
});
const page = await context.newPage();
page.setDefaultTimeout(12000);
const errors = [];
page.on("pageerror", (e) => errors.push(`[pageerror] ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(`[console] ${m.text()}`);
});
const origin = new URL(BASE).origin;
// Supports both root preview (/) and GitHub Pages project paths (/<repo>/).
const basePath = new URL(BASE).pathname.endsWith("/") ? new URL(BASE).pathname : `${new URL(BASE).pathname}/`;
const expectedBase = `${origin}${basePath}`;
const externalRequests = [];
page.on("request", (req) => {
  const url = req.url();
  if (!url.startsWith(origin) && !url.startsWith("data:") && !url.startsWith("blob:")) externalRequests.push(url);
});

const results = {};
const issues = [];
const check = (condition, message) => {
  if (!condition) issues.push(message);
};

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(700);

// ---- Manifest / Home-Screen metadata --------------------------------------
const head = await page.evaluate(async () => {
  const meta = (selector) => document.querySelector(selector)?.getAttribute("content") || null;
  const link = (rel) => document.querySelector(`link[rel="${rel}"]`)?.getAttribute("href") || null;
  const resolve = (href, base = document.baseURI) => (href ? new URL(href, base).href : null);
  const manifestHref = link("manifest");
  const manifestUrl = resolve(manifestHref);
  const manifest = manifestUrl ? await (await fetch(manifestUrl)).json() : null;
  const icons = [];
  for (const icon of manifest?.icons || []) {
    const iconUrl = resolve(icon.src, manifestUrl);
    const res = await fetch(iconUrl);
    const blob = await res.blob();
    const bitmap = await createImageBitmap(blob);
    icons.push({ src: new URL(iconUrl).pathname, purpose: icon.purpose, status: res.status, type: res.headers.get("content-type"), w: bitmap.width, h: bitmap.height, bytes: blob.size });
  }
  const appleHref = link("apple-touch-icon");
  const appleUrl = resolve(appleHref);
  const appleRes = appleUrl ? await fetch(appleUrl) : null;
  const appleBitmap = appleRes ? await createImageBitmap(await appleRes.blob()) : null;
  const csp = document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute("content") || "";
  return {
    manifestHref,
    manifestUrl,
    manifestPath: manifestUrl ? new URL(manifestUrl).pathname : null,
    resolvedStart: manifest?.start_url ? resolve(manifest.start_url, manifestUrl) : null,
    resolvedScope: manifest?.scope ? resolve(manifest.scope, manifestUrl) : null,
    manifest,
    icons,
    applePath: appleUrl ? new URL(appleUrl).pathname : null,
    appleStatus: appleRes?.status,
    appleSize: appleBitmap ? [appleBitmap.width, appleBitmap.height] : null,
    appleCapable: meta('meta[name="apple-mobile-web-app-capable"]'),
    appleStatusStyle: meta('meta[name="apple-mobile-web-app-status-bar-style"]'),
    appleTitle: meta('meta[name="apple-mobile-web-app-title"]'),
    referrer: meta('meta[name="referrer"]'),
    themeColor: meta('meta[name="theme-color"]'),
    csp,
  };
});
results.manifest = {
  name: head.manifest?.name,
  shortName: head.manifest?.short_name,
  display: head.manifest?.display,
  icons: head.icons.map((i) => `${i.src} ${i.w}x${i.h} ${i.purpose}`),
};
check(head.manifestPath === `${basePath}manifest.webmanifest`, `manifest link resolves to ${head.manifestPath}`);
check(head.manifest?.name === "莉莉兰的梦幻乐园", "manifest name mismatch");
check(head.manifest?.short_name === "莉莉兰", "manifest short_name mismatch");
check(head.manifest?.display === "standalone", "manifest display must be standalone");
check(head.resolvedStart === expectedBase && head.resolvedScope === expectedBase, `manifest start_url/scope misconfigured (${head.resolvedStart} / ${head.resolvedScope})`);
check(head.manifest?.start_url === "./" && head.manifest?.scope === "./", "manifest should use relative start_url/scope for sub-path hosting");
check(head.manifest?.lang === "zh-CN", "manifest lang missing");
check(head.icons.length >= 3, "manifest needs 192, 512 and maskable icons");
check(head.icons.every((i) => i.status === 200 && /image\/png/.test(i.type || "") && i.bytes > 1500), `icon fetch failed ${JSON.stringify(head.icons)}`);
check(head.icons.every((i) => i.src.startsWith(`${basePath}icons/`)), `icon URLs not under app base ${basePath}: ${JSON.stringify(head.icons.map((i) => i.src))}`);
const iconSizes = new Set(head.icons.map((i) => `${i.w}x${i.h}`));
check(iconSizes.has("192x192") && iconSizes.has("512x512"), `icon sizes incomplete: ${[...iconSizes]}`);
check(head.icons.some((i) => i.purpose === "maskable" && i.w === 512), "maskable 512 icon missing");
check(head.applePath === `${basePath}icons/apple-touch-icon.png` && head.appleStatus === 200, `apple-touch-icon link/asset missing (${head.applePath})`);
check(head.appleSize?.[0] === 180 && head.appleSize?.[1] === 180, `apple-touch-icon is not 180x180: ${head.appleSize}`);
check(head.appleCapable === "yes", "apple-mobile-web-app-capable missing");
check(head.appleStatusStyle === "black-translucent", "apple status bar style missing");
check(head.appleTitle === "莉莉兰", "apple-mobile-web-app-title missing");
check(head.referrer === "no-referrer", "referrer policy meta missing");
check(head.themeColor === "#8f74da", "theme-color mismatch");

// ---- Strict CSP -----------------------------------------------------------
results.csp = head.csp;
check(/default-src 'self'/.test(head.csp), "CSP default-src 'self' missing");
check(/script-src 'self' 'sha256-[A-Za-z0-9+/=]+'/.test(head.csp), "CSP script-src hash missing");
check(!/script-src[^;]*unsafe-(inline|eval)/.test(head.csp), "CSP allows unsafe script execution");
check(/object-src 'none'/.test(head.csp) && /base-uri 'none'/.test(head.csp) && /form-action 'none'/.test(head.csp), "CSP hardening directives missing");
check(/connect-src 'self'/.test(head.csp), "CSP connect-src should be self-only");

// ---- Service worker + precache -------------------------------------------
const sw = await page.evaluate(async () => {
  if (!("serviceWorker" in navigator)) return { supported: false };
  const reg = await navigator.serviceWorker.ready;
  for (let i = 0; i < 60 && !navigator.serviceWorker.controller; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const keys = await caches.keys();
  const cached = [];
  const scopePath = new URL(reg.scope).pathname;
  for (const key of keys) {
    const cache = await caches.open(key);
    for (const request of await cache.keys()) {
      const pathname = new URL(request.url).pathname;
      cached.push(pathname.startsWith(scopePath) ? "/" + pathname.slice(scopePath.length) : pathname);
    }
  }
  let source = "";
  try {
    source = await (await fetch(new URL("sw.js", document.baseURI))).text();
  } catch {
    source = "";
  }
  return {
    supported: true,
    active: Boolean(reg.active),
    controller: Boolean(navigator.serviceWorker.controller),
    scriptURL: reg.active?.scriptURL,
    scope: reg.scope,
    keys,
    cached: cached.sort(),
    sourceHasCleanup: /caches\.delete\(key\)/.test(source),
    version: /lililand-shell-([a-z0-9]+)/.exec(keys[0] || "")?.[1] || null,
  };
});
results.serviceWorker = { active: sw.active, controller: sw.controller, keys: sw.keys, cachedCount: sw.cached?.length, version: sw.version };
check(sw.supported && sw.active && sw.controller, `service worker not controlling page: ${JSON.stringify(sw)}`);
check(sw.scriptURL === `${expectedBase}sw.js`, `unexpected SW script URL: ${sw.scriptURL}`);
check(sw.scope === expectedBase, `unexpected SW scope: ${sw.scope} (expected ${expectedBase})`);
check(sw.keys?.some((key) => /^lililand-shell-[a-f0-9]{12}$/.test(key)), `cache key/version missing: ${sw.keys}`);
check(sw.cached?.includes("/index.html"), "index.html not precached");
check(sw.cached?.includes("/manifest.webmanifest"), "manifest not precached");
check(sw.cached?.some((p) => p.startsWith("/assets/index-") && p.endsWith(".js")), "hashed JS not precached");
check(sw.cached?.some((p) => p.startsWith("/assets/index-") && p.endsWith(".css")), "hashed CSS not precached");
check(sw.cached?.includes("/icons/icon-192.png") && sw.cached?.includes("/icons/icon-512.png"), "icons not precached");
const voiceCached = sw.cached?.filter((p) => p.startsWith("/voice/") && p.endsWith(".mp3")) || [];
check(voiceCached.length >= 30, `narration clips not precached (${voiceCached.length})`);
check(sw.cached?.includes("/voice/welcome.mp3") && sw.cached?.includes("/voice/game_seek.mp3"), "key narration clips missing from precache");
check(!sw.cached?.includes("/sw.js"), "sw.js must not cache itself");
check(sw.sourceHasCleanup, "SW activation should clean stale caches");

// ---- Go online -> hub, then cut the network and cold-reload ---------------
await page.locator("#start-btn").tap();
await page.waitForFunction(() => document.querySelector("#hub")?.classList.contains("is-ready"));
await page.waitForTimeout(1100);
check((await page.evaluate(() => !!navigator.serviceWorker.controller)) === true, "page lost SW controller before offline test");

await context.setOffline(true);
await page.reload({ waitUntil: "domcontentloaded", timeout: 15000 });
await page.waitForSelector("#start-btn", { timeout: 8000 });
await page.waitForTimeout(900);
const offlineLanding = await page.evaluate(() => ({
  title: document.title,
  startVisible: Boolean(document.querySelector("#start-btn")?.offsetParent),
  device: document.documentElement.dataset.device,
  sw: Boolean(navigator.serviceWorker.controller),
}));
check(offlineLanding.title === "莉莉兰的梦幻乐园", "offline reload lost document title");
check(offlineLanding.startVisible, "offline reload did not render landing");
check(offlineLanding.device === "ipad", `offline reload lost iPad profile: ${offlineLanding.device}`);
check(offlineLanding.sw, "offline reload is not controlled by SW");

await page.locator("#start-btn").tap();
await page.waitForFunction(() => document.querySelector("#hub")?.classList.contains("is-ready"), null, { timeout: 8000 });
await page.waitForTimeout(1000);

// Every game must open from the offline cache; draw is played to completion.
for (const id of ["rhythm", "puzzle", "bounce", "seek", "build", "draw"]) {
  await page.locator(`.dock-game[data-game="${id}"]`).tap();
  await page.waitForFunction(() => {
    const l = document.querySelector("#game-layer");
    return l?.classList.contains("is-open") && getComputedStyle(l).visibility === "visible";
  });
  await page.waitForTimeout(380);
  check((await page.locator("#game-stage").evaluate((el) => el.children.length)) > 0, `${id} failed to mount offline`);
  if (id !== "draw") {
    await page.locator("#game-back").tap();
    await page.waitForFunction(() => !document.querySelector("#game-layer")?.classList.contains("is-open"));
    await page.waitForTimeout(420);
  }
}
{
  const box = await page.locator(".draw-canvas").boundingBox();
  const x = box.x + 90;
  const y = box.y + 110;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i += 1) {
    await page.mouse.move(x + i * 22, y + Math.sin(i / 2) * 20);
    await page.waitForTimeout(8);
  }
  await page.mouse.up();
  await page.waitForTimeout(160);
  await page.locator(".draw-finish").tap();
  await page.waitForSelector(".game-result.is-open", { timeout: 5000 });
  check((await page.locator(".result-star.on").count()) === 3, "offline draw did not award 3 stars");
  check((await page.locator(".result-preview img").count()) === 1, "offline draw preview missing");
  await page.locator("#result-home").tap();
  await page.waitForFunction(() => !document.querySelector("#game-layer")?.classList.contains("is-open"));
  await page.waitForTimeout(500);
}
// Progress persists locally even with the network down.
await page.reload({ waitUntil: "domcontentloaded", timeout: 15000 });
await page.waitForSelector("#start-btn", { timeout: 8000 });
await page.waitForTimeout(700);
const offlineStars = await page.locator("#star-count").textContent();
check(offlineStars === "3", `offline progress not persisted: ${offlineStars}`);

results.offline = { landing: offlineLanding, starsPersisted: offlineStars, playedDraw: true };
check(externalRequests.length === 0, `external requests attempted: ${externalRequests.join(", ")}`);
check(errors.length === 0, `console/page errors: ${errors.join(" | ")}`);

await context.setOffline(false);
await context.close();
await browser.close();

console.log(JSON.stringify({ results, issues, errors, externalRequests }, null, 2));
if (issues.length) process.exit(1);
console.log("PASS pwa: manifest / CSP / service worker / offline cold start / offline gameplay");
