import voiceManifest from "../data/voice-manifest.json";
import { audio } from "./audio.js";
import { safeStorageGet, safeStorageSet } from "./utils.js";

const VOICE_KEY = "lililand-dream-garden:voice:v1";

function normalize(text) {
  return String(text || "")
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}]/gu, "");
}

/**
 * Offline voice narration.
 *
 * Every clip is pre-generated with Xiaomi MiMo TTS (see scripts/generate-voice.mjs)
 * and shipped as a local MP3, so playback needs no network, no API key and no
 * third-party TTS service at runtime. Clips play through the shared Web Audio
 * context, which means:
 *  - iOS/iPadOS autoplay rules are satisfied by the same first-gesture unlock;
 *  - the master mute button and compressor apply automatically;
 *  - the ambient lullaby is gently ducked while someone is speaking.
 */
class VoiceNarrator {
  constructor() {
    this.enabled = safeStorageGet(VOICE_KEY, true) !== false;
    this.currentId = null;
    this.token = 0;
    this.timer = 0;
    this.textIndex = new Map();
    for (const [id, clip] of Object.entries(voiceManifest.clips || {})) {
      if (clip?.text) this.textIndex.set(normalize(clip.text), id);
    }
  }

  get isOn() {
    return this.enabled;
  }

  /** True only when both narration and the master sound switch are on. */
  get isAudible() {
    return this.enabled && audio.isOn;
  }

  setEnabled(value) {
    this.enabled = Boolean(value);
    safeStorageSet(VOICE_KEY, this.enabled);
    if (!this.enabled) this.stop();
    return this.enabled;
  }

  stop() {
    this.token += 1;
    window.clearTimeout(this.timer);
    this.timer = 0;
    audio.stopVoice();
    this.currentId = null;
  }

  resolveText(fullLine) {
    const clean = String(fullLine || "").replace(/^[^：:]{1,8}[：:]\s*/, "");
    return this.textIndex.get(normalize(clean)) || null;
  }

  speakText(fullLine, options = {}) {
    const id = this.resolveText(fullLine);
    return id ? this.speak(id, options) : false;
  }

  speak(id, { delay = 0, interrupt = true } = {}) {
    if (!id || !this.enabled || !audio.isOn || document.hidden) return false;
    const clip = voiceManifest.clips?.[id];
    if (!clip?.file) return false;
    if (interrupt) this.stop();
    const token = this.token;
    const run = async () => {
      this.timer = 0;
      if (token !== this.token || !this.enabled || !audio.isOn || document.hidden) return;
      try {
        const url = new URL(clip.file, document.baseURI).href;
        const buffer = await audio.loadVoiceBuffer(url);
        if (token !== this.token || !this.enabled || !audio.isOn || document.hidden) return;
        const handle = audio.playVoiceBuffer(buffer, {
          onEnded: () => {
            if (this.currentId === id) this.currentId = null;
          },
        });
        if (!handle) return;
        this.currentId = id;
      } catch {
        // A missing or undecodable clip should never break gameplay.
        if (this.currentId === id) this.currentId = null;
      }
    };
    if (delay > 0) {
      window.clearTimeout(this.timer);
      this.timer = window.setTimeout(run, delay);
    } else {
      run();
    }
    return true;
  }
}

export const voice = new VoiceNarrator();

document.addEventListener("visibilitychange", () => {
  if (document.hidden) voice.stop();
});
