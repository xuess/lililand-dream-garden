#!/usr/bin/env node
/**
 * 莉莉兰语音旁白生成器（小米 MiMo TTS）
 *
 * 逻辑参考 honglou-graph/scripts/generate-mimo-v2.py：
 *  - POST {base}/chat/completions，model=mimo-v2.5-tts，modalities=["text","audio"]
 *  - user 消息为朗读指令，assistant 消息为待朗读文本
 *  - 返回 choices[0].message.audio.data 的 base64 MP3
 *  - sk- Key 走按量付费接口，tp- Key 走 Token Plan 接口
 *
 * Key 读取顺序（不会写入仓库）：
 *   MIMO_API_KEY 环境变量、MIMO_KEY_FILE 指定的文件、项目根目录 .env.mimo
 *
 * 用法：
 *   MIMO_KEY_FILE=../honglou-graph/.env.mimo node scripts/generate-voice.mjs
 *   node scripts/generate-voice.mjs --dry-run
 *   node scripts/generate-voice.mjs --ids welcome,help --force
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CLIPS_FILE = join(ROOT, "src/data/voice-clips.json");
const MANIFEST_FILE = join(ROOT, "src/data/voice-manifest.json");
const OUT_DIR = join(ROOT, "public/voice");
const MODEL = "mimo-v2.5-tts";
const PAYG_BASE_URL = "https://api.xiaomimimo.com/v1";
const TOKEN_PLAN_BASE_URL = "https://token-plan-cn.xiaomimimo.com/v1";
const MAX_TRANSIENT_RETRIES = 3;

const INSTRUCTIONS = {
  冰糖:
    "儿童故事里的温柔小仙女旁白。声音甜美、明亮、亲切，像幼儿园老师给小朋友讲故事。语速稍慢，吐字清晰，句与句之间自然停顿，带着笑意，不要夸张，不要尖叫。",
  茉莉:
    "活泼可爱的小伙伴语气，像小朋友喜欢的温柔大姐姐。语速稍慢，吐字清楚，亲切自然，带着一点俏皮。",
  苏打:
    "活泼精神的小伙伴语气，像快乐的小男孩在分享新发现。语速稍慢，吐字清楚，充满朝气和笑意，不要大喊。",
  白桦:
    "慢悠悠又温暖的小伙伴语气，像憨厚温柔的大朋友在讲故事。语速稍慢，吐字清楚，亲切自然。",
};

class FatalKeyError extends Error {}
class TransientError extends Error {}

function parseArgs(argv) {
  const args = { force: false, dryRun: false, showText: false, ids: null, limit: 0, concurrency: 4 };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--force") args.force = true;
    else if (arg === "--dry-run") args.dryRun = true;
    else if (arg === "--show-text") args.showText = true;
    else if (arg === "--ids") args.ids = new Set(String(argv[++i] || "").split(",").map((v) => v.trim()).filter(Boolean));
    else if (arg === "--limit") args.limit = Number(argv[++i]) || 0;
    else if (arg === "--concurrency") args.concurrency = Math.max(1, Number(argv[++i]) || 4);
  }
  return args;
}

function loadKeys() {
  let raw = process.env.MIMO_API_KEY || "";
  const files = [process.env.MIMO_KEY_FILE, join(ROOT, ".env.mimo")].filter(Boolean);
  for (const file of files) {
    if (existsSync(file)) raw += "\n" + readFileSync(file, "utf8");
  }
  const seen = new Set();
  const keys = [];
  for (const match of raw.matchAll(/\b(?:sk|tp)-[A-Za-z0-9]{20,}\b/g)) {
    const key = match[0];
    if (!seen.has(key)) {
      seen.add(key);
      keys.push(key);
    }
  }
  return keys;
}

function maskKey(key) {
  return `${key.slice(0, 5)}…${key.slice(-4)}`;
}

function baseUrlFor(key) {
  return key.startsWith("tp-") ? TOKEN_PLAN_BASE_URL : PAYG_BASE_URL;
}

function instructionFor(clip) {
  return clip.instruction || INSTRUCTIONS[clip.voice] || INSTRUCTIONS["冰糖"];
}

function clipHash(clip) {
  return createHash("sha256")
    .update(JSON.stringify([MODEL, clip.voice, instructionFor(clip), clip.text.trim()]))
    .digest("hex");
}

function loadManifest() {
  if (existsSync(MANIFEST_FILE)) {
    try {
      const data = JSON.parse(readFileSync(MANIFEST_FILE, "utf8"));
      if (data && typeof data === "object") {
        data.clips ||= {};
        return data;
      }
    } catch {
      // Rebuild a fresh manifest if the old one was corrupted.
    }
  }
  return { version: 1, provider: "xiaomi-mimo", model: MODEL, clips: {} };
}

function saveManifest(manifest) {
  manifest.updatedAt = new Date().toISOString();
  const tmp = `${MANIFEST_FILE}.tmp`;
  writeFileSync(tmp, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  renameSync(tmp, MANIFEST_FILE);
}

function sleep(ms) {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
}

async function requestSpeech(clip, key) {
  const payload = {
    model: MODEL,
    modalities: ["text", "audio"],
    audio: { voice: clip.voice, format: "mp3" },
    messages: [
      { role: "user", content: instructionFor(clip) },
      { role: "assistant", content: clip.text.trim() },
    ],
  };
  let response;
  try {
    response = await fetch(`${baseUrlFor(key)}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(120000),
    });
  } catch (error) {
    throw new TransientError(`${error?.name || "NetworkError"}: ${error?.message || error}`);
  }
  if ([401, 402, 403].includes(response.status)) {
    const detail = (await response.text().catch(() => "")).slice(0, 180);
    throw new FatalKeyError(`HTTP ${response.status} ${detail}`);
  }
  if (response.status === 429 || response.status >= 500) {
    const detail = (await response.text().catch(() => "")).slice(0, 160);
    throw new TransientError(`HTTP ${response.status} ${detail}`);
  }
  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 180);
    throw new Error(`HTTP ${response.status} ${detail}`);
  }
  const body = await response.json();
  if (body?.error) {
    const detail = typeof body.error === "string" ? body.error : JSON.stringify(body.error);
    throw new Error(detail.slice(0, 200));
  }
  const data = body?.choices?.[0]?.message?.audio?.data;
  if (!data) throw new Error("接口未返回 audio.data");
  const buffer = Buffer.from(data, "base64");
  if (buffer.length < 1024) throw new Error(`音频过短（${buffer.length} 字节）`);
  return buffer;
}

async function synthWithTransientRetry(clip, key) {
  let lastError;
  for (let attempt = 0; attempt <= MAX_TRANSIENT_RETRIES; attempt += 1) {
    try {
      return await requestSpeech(clip, key);
    } catch (error) {
      if (!(error instanceof TransientError)) throw error;
      lastError = error;
      if (attempt < MAX_TRANSIENT_RETRIES) await sleep(2000 * 2 ** attempt);
    }
  }
  throw lastError;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const clips = JSON.parse(readFileSync(CLIPS_FILE, "utf8"));
  const selected = clips.filter((clip) => !args.ids || args.ids.has(clip.id));
  if (args.ids) {
    const unknown = [...args.ids].filter((id) => !clips.some((clip) => clip.id === id));
    if (unknown.length) console.warn(`未知语音条目：${unknown.join(", ")}`);
  }
  const manifest = loadManifest();
  const jobs = selected.filter((clip) => {
    if (args.force) return true;
    const saved = manifest.clips[clip.id];
    const out = join(OUT_DIR, `${clip.id}.mp3`);
    if (!saved || saved.textHash !== clipHash(clip) || saved.file !== `voice/${clip.id}.mp3`) return true;
    return !existsSync(out) || statSync(out).size < 1024;
  });
  const limited = args.limit > 0 ? jobs.slice(0, args.limit) : jobs;
  const chars = limited.reduce((sum, clip) => sum + clip.text.length, 0);

  console.log(`语音条目 ${clips.length} 条 · 本次待生成 ${limited.length} 条（共 ${chars} 字）`);
  if (args.dryRun) {
    for (const clip of limited) {
      console.log(`  - ${clip.id} [${clip.voice}] ${clip.text}`);
      if (args.showText) console.log(`      指令：${instructionFor(clip)}`);
    }
    return 0;
  }
  if (!limited.length) {
    console.log("全部语音已是最新，无需生成。");
    return 0;
  }

  const keys = loadKeys();
  if (!keys.length) {
    console.error("没有找到可用的 MiMo Key：请设置 MIMO_API_KEY 或 MIMO_KEY_FILE / 项目根目录 .env.mimo");
    return 2;
  }
  const badKeys = new Set();
  let keyCursor = 0;
  const pickKey = () => {
    const usable = keys.filter((key) => !badKeys.has(key));
    if (!usable.length) return null;
    const key = usable[keyCursor % usable.length];
    keyCursor += 1;
    return key;
  };

  mkdirSync(OUT_DIR, { recursive: true });
  let ok = 0;
  let failed = 0;
  const failures = [];
  const startAt = Date.now();
  let cursor = 0;

  async function worker() {
    while (cursor < limited.length) {
      const clip = limited[cursor++];
      let key = pickKey();
      let buffer = null;
      while (key && !buffer) {
        try {
          buffer = await synthWithTransientRetry(clip, key);
        } catch (error) {
          if (error instanceof FatalKeyError) {
            badKeys.add(key);
            console.warn(`  Key ${maskKey(key)} 不可用，切换下一个：${error.message.slice(0, 60)}`);
            key = pickKey();
            continue;
          }
          failures.push({ id: clip.id, error: error?.message || String(error) });
          failed += 1;
          break;
        }
      }
      if (!buffer) {
        if (!key && !failures.some((item) => item.id === clip.id)) {
          failures.push({ id: clip.id, error: "没有可用 Key" });
          failed += 1;
        }
        if (!keys.some((item) => !badKeys.has(item))) break;
        continue;
      }
      const out = join(OUT_DIR, `${clip.id}.mp3`);
      const tmp = `${out}.part`;
      writeFileSync(tmp, buffer);
      renameSync(tmp, out);
      manifest.clips[clip.id] = {
        // Relative to the app base so sub-path deployments (GitHub Pages) work.
        file: `voice/${clip.id}.mp3`,
        voice: clip.voice,
        text: clip.text,
        textHash: clipHash(clip),
        bytes: buffer.length,
        generatedAt: new Date().toISOString(),
      };
      saveManifest(manifest);
      ok += 1;
      process.stdout.write(`\r  已生成 ${ok + failed}/${limited.length}  ${clip.id} (${Math.round(buffer.length / 1024)} KB)      `);
    }
  }

  await Promise.all(Array.from({ length: Math.min(args.concurrency, limited.length) }, () => worker()));
  process.stdout.write("\n");
  // Drop manifest entries that are no longer in the clip script.
  const validIds = new Set(clips.map((clip) => clip.id));
  for (const id of Object.keys(manifest.clips)) {
    if (!validIds.has(id)) delete manifest.clips[id];
  }
  manifest.generatedAt = new Date().toISOString();
  saveManifest(manifest);
  console.log(
    `完成：成功 ${ok}，失败 ${failed}，耗时 ${((Date.now() - startAt) / 1000).toFixed(1)}s` +
      (badKeys.size ? `（跳过不可用 Key ${badKeys.size} 个）` : ""),
  );
  for (const item of failures.slice(0, 10)) console.log(`  ✗ ${item.id}: ${item.error}`);
  return failed ? 1 : 0;
}

process.exitCode = await main();
