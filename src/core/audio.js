import { clamp, rand, safeStorageGet, safeStorageSet } from "./utils.js";

const SOUND_KEY = "lililand-dream-garden:sound:v1";

/**
 * Tiny generative sound garden. Every sound is synthesised, so the whole
 * experience stays offline-friendly and free of media downloads.
 */
class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.voiceBus = null;
    this.reverb = null;
    this.enabled = safeStorageGet(SOUND_KEY, true) !== false;
    this.started = false;
    this.ambientTimer = 0;
    this.ambientStep = 0;
    this.ducked = false;
    this.voiceActive = false;
    this._voiceSource = null;
    this._voiceBuffers = new Map();
    this._lastSfxAt = new Map();
  }

  #musicGain() {
    const base = this.ducked ? 0.25 : 0.65;
    // Gentle narration automatically lowers the ambient lullaby.
    return this.voiceActive ? base * 0.4 : base;
  }

  #applyMusicGain() {
    if (!this.ctx || !this.musicBus) return;
    const now = this.ctx.currentTime;
    this.musicBus.gain.cancelScheduledValues(now);
    this.musicBus.gain.setTargetAtTime(this.#musicGain(), now, 0.22);
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      return this.ctx;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    const ctx = new Ctx();
    this.ctx = ctx;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 20;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.22;

    this.master = ctx.createGain();
    this.master.gain.value = this.enabled ? 0.82 : 0;
    this.master.connect(compressor);
    compressor.connect(ctx.destination);

    const musicBus = ctx.createGain();
    musicBus.gain.value = this.#musicGain();
    musicBus.connect(this.master);

    const sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.7;
    sfxBus.connect(this.master);

    // Narration sits on its own bus so it stays clear above the lullaby and
    // still obeys the master mute/compressor.
    const voiceBus = ctx.createGain();
    voiceBus.gain.value = 0.95;
    voiceBus.connect(this.master);

    this.musicBus = musicBus;
    this.sfxBus = sfxBus;
    this.voiceBus = voiceBus;
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.#makeImpulse(2.1, 2.8);
    const wet = ctx.createGain();
    wet.gain.value = 0.26;
    this.reverb.connect(wet);
    wet.connect(this.master);

    return ctx;
  }

  #makeImpulse(seconds = 2, decay = 2.5) {
    const ctx = this.ctx;
    const rate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(rate * seconds));
    const impulse = ctx.createBuffer(2, length, rate);
    for (let channel = 0; channel < 2; channel += 1) {
      const data = impulse.getChannelData(channel);
      for (let i = 0; i < length; i += 1) {
        const t = i / length;
        data[i] = (Math.random() * 2 - 1) * (1 - t) ** decay;
      }
    }
    return impulse;
  }

  get isOn() {
    return this.enabled;
  }

  setEnabled(value) {
    this.enabled = Boolean(value);
    safeStorageSet(SOUND_KEY, this.enabled);
    if (!this.enabled) this.stopVoice();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(this.enabled ? 0.82 : 0.0001, now, 0.08);
  }

  toggle() {
    this.setEnabled(!this.enabled);
    if (this.enabled) this.start();
    return this.enabled;
  }

  start() {
    const ctx = this.ensure();
    if (!ctx || !this.enabled) return;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    if (!this.started) {
      this.started = true;
      this.#ambientTick();
      this.ambientTimer = window.setInterval(() => this.#ambientTick(), 2300);
    }
  }

  duck(on) {
    this.ducked = Boolean(on);
    this.#applyMusicGain();
  }

  setVoiceActive(on) {
    this.voiceActive = Boolean(on);
    this.#applyMusicGain();
  }

  async loadVoiceBuffer(url) {
    if (this._voiceBuffers.has(url)) {
      const pending = this._voiceBuffers.get(url);
      // Refresh LRU position.
      this._voiceBuffers.delete(url);
      this._voiceBuffers.set(url, pending);
      return pending;
    }
    const ctx = this.ensure();
    if (!ctx) throw new Error("AudioContext unavailable");
    const pending = (async () => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`voice HTTP ${res.status}`);
      const data = await res.arrayBuffer();
      return await new Promise((resolve, reject) => {
        try {
          ctx.decodeAudioData(data, resolve, reject);
        } catch (error) {
          reject(error);
        }
      });
    })();
    this._voiceBuffers.set(url, pending);
    // Keep only a few decoded clips in memory (iPad memory friendliness).
    while (this._voiceBuffers.size > 4) {
      const oldest = this._voiceBuffers.keys().next().value;
      this._voiceBuffers.delete(oldest);
    }
    try {
      return await pending;
    } catch (error) {
      this._voiceBuffers.delete(url);
      throw error;
    }
  }

  playVoiceBuffer(buffer, { onEnded } = {}) {
    if (!this.enabled || !buffer) return null;
    const ctx = this.ensure();
    if (!ctx || !this.voiceBus) return null;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    // Replace any previous narration source.
    if (this._voiceSource) {
      const previous = this._voiceSource;
      this._voiceSource = null;
      previous.onended = null;
      try {
        previous.stop();
      } catch {
        // Already stopped.
      }
      try {
        previous.disconnect();
      } catch {
        // Already disconnected.
      }
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.voiceBus);
    this._voiceSource = source;
    this.setVoiceActive(true);
    const finish = () => {
      if (this._voiceSource !== source) return;
      this._voiceSource = null;
      this.setVoiceActive(false);
      try {
        source.disconnect();
      } catch {
        // Ignore already-disconnected nodes.
      }
      onEnded?.();
    };
    source.onended = finish;
    source.start(0);
    return {
      stop: () => {
        if (this._voiceSource !== source) return;
        this._voiceSource = null;
        source.onended = null;
        this.setVoiceActive(false);
        try {
          source.stop();
        } catch {
          // Already stopped.
        }
        try {
          source.disconnect();
        } catch {
          // Ignore.
        }
      },
    };
  }

  stopVoice() {
    if (!this._voiceSource) {
      if (this.voiceActive) this.setVoiceActive(false);
      return;
    }
    const source = this._voiceSource;
    this._voiceSource = null;
    source.onended = null;
    this.setVoiceActive(false);
    try {
      source.stop();
    } catch {
      // Already stopped.
    }
    try {
      source.disconnect();
    } catch {
      // Already disconnected.
    }
  }

  #ambientTick() {
    if (!this.ctx || !this.enabled || document.hidden) return;
    const patterns = [
      [523.25, 659.25, 783.99, 659.25, 880, 783.99, 659.25, 587.33],
      [523.25, 587.33, 659.25, 783.99, 880, 783.99, 659.25, 523.25],
      [392, 523.25, 659.25, 783.99, 880, 1046.5, 880, 659.25],
    ];
    const pattern = patterns[Math.floor(this.ambientStep / 8) % patterns.length];
    const note = pattern[this.ambientStep % 8];
    const now = this.ctx.currentTime;

    this.#tone(note, 2.5, {
      type: "sine",
      gain: 0.026,
      attack: 0.05,
      pan: Math.sin(this.ambientStep * 0.9) * 0.35,
      bus: this.musicBus,
      reverb: true,
    });
    if (this.ambientStep % 4 === 0) {
      this.#tone(note / 2, 4.4, {
        type: "triangle",
        gain: 0.012,
        attack: 0.18,
        pan: -0.15,
        bus: this.musicBus,
        reverb: true,
      });
    }
    if (this.ambientStep % 8 === 0) {
      const chord = this.ambientStep % 16 === 0 ? [130.81, 196, 261.63] : [110, 164.81, 220];
      chord.forEach((freq, i) => {
        this.#tone(freq, 9, {
          type: "sine",
          gain: 0.009,
          attack: 1.1,
          pan: (i - 1) * 0.25,
          bus: this.musicBus,
          reverb: true,
        });
      });
    }
    this.ambientStep += 1;
    if (now === 0) return;
  }

  #tone(freq, duration = 0.3, options = {}) {
    if (!this.ctx || !this.enabled) return;
    const {
      type = "sine",
      gain = 0.1,
      attack = 0.008,
      endFreq = null,
      pan = 0,
      bus = this.sfxBus,
      reverb = false,
      delay = 0,
    } = options;
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const oscillator = ctx.createOscillator();
    const amp = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(Math.max(20, freq), start);
    if (endFreq) {
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration * 0.9);
    }
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + Math.max(0.004, attack));
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) panner.pan.value = clamp(pan, -1, 1);
    if (panner) {
      oscillator.connect(amp);
      amp.connect(panner);
      panner.connect(bus);
      if (reverb) panner.connect(this.reverb);
    } else {
      oscillator.connect(amp);
      amp.connect(bus);
      if (reverb) amp.connect(this.reverb);
    }
    oscillator.start(start);
    oscillator.stop(start + duration + 0.06);
    oscillator.addEventListener("ended", () => {
      oscillator.disconnect();
      amp.disconnect();
      panner?.disconnect();
    });
  }

  #noise(duration = 0.3, options = {}) {
    if (!this.ctx || !this.enabled) return;
    const { gain = 0.05, from = 400, to = 1600, pan = 0, bus = this.sfxBus, delay = 0 } = options;
    const ctx = this.ctx;
    const rate = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, Math.max(1, Math.floor(rate * duration)), rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 0.8;
    const start = ctx.currentTime + delay;
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + duration);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.linearRampToValueAtTime(gain, start + 0.02);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) panner.pan.value = clamp(pan, -1, 1);
    source.connect(filter);
    filter.connect(amp);
    if (panner) {
      amp.connect(panner);
      panner.connect(bus);
    } else {
      amp.connect(bus);
    }
    source.start(start);
    source.stop(start + duration + 0.02);
    source.addEventListener(
      "ended",
      () => {
        source.disconnect();
        filter.disconnect();
        amp.disconnect();
        panner?.disconnect();
      },
      { once: true },
    );
  }

  note(freq, duration = 0.25, options = {}) {
    if (!this.ctx) return;
    this.#tone(freq, duration, options);
  }

  playSfx(name, options = {}) {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const now = performance.now();
    if (now - (this._lastSfxAt.get(name) || 0) < 38) return;
    this._lastSfxAt.set(name, now);

    switch (name) {
      case "tap":
        this.#tone(660, 0.09, { type: "sine", gain: 0.06, endFreq: 880 });
        break;
      case "pop":
        this.#tone(300, 0.13, { type: "sine", gain: 0.08, endFreq: 760 });
        this.#tone(1060, 0.08, { type: "sine", gain: 0.025, delay: 0.02 });
        break;
      case "sparkle":
        [1046.5, 1318.5, 1568, 2093].forEach((freq, i) => {
          this.#tone(freq, 0.4, { type: "sine", gain: 0.035 - i * 0.004, pan: (i - 1.5) * 0.18, reverb: true, delay: i * 0.055 });
        });
        break;
      case "star":
        this.#tone(1318.5, 0.5, { type: "sine", gain: 0.055, reverb: true });
        this.#tone(1760, 0.65, { type: "sine", gain: 0.035, delay: 0.08, reverb: true });
        break;
      case "success":
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
          this.#tone(freq, 0.9, {
            type: "triangle",
            gain: 0.05,
            delay: i * 0.105,
            reverb: true,
            pan: (i - 2) * 0.18,
          });
        });
        this.#noise(0.6, { gain: 0.02, from: 1200, to: 3200 });
        break;
      case "wrong":
        this.#tone(255, 0.16, { type: "triangle", gain: 0.038, endFreq: 210 });
        this.#tone(190, 0.22, { type: "sine", gain: 0.028, delay: 0.08, endFreq: 170 });
        break;
      case "bounce":
        this.#tone(options.pitch || 540, 0.16, { type: "sine", gain: 0.05, endFreq: (options.pitch || 540) * 1.7 });
        break;
      case "splash":
        this.#noise(0.38, { gain: 0.045, from: 1200, to: 300 });
        this.#tone(320, 0.25, { type: "sine", gain: 0.035, endFreq: 180 });
        break;
      case "launch":
        this.#noise(0.36, { gain: 0.03, from: 260, to: 1800 });
        this.#tone(240, 0.34, { type: "sine", gain: 0.035, endFreq: 680 });
        break;
      case "whoosh":
        this.#noise(0.5, { gain: 0.028, from: 300, to: 2200 });
        break;
      case "draw":
        this.#tone(options.pitch || 620, 0.08, { type: "sine", gain: 0.024, endFreq: (options.pitch || 620) * 1.08 });
        break;
      case "place":
        this.#tone(392, 0.12, { type: "triangle", gain: 0.06 });
        this.#tone(587.33, 0.22, { type: "sine", gain: 0.045, delay: 0.05 });
        break;
      case "undo":
        this.#tone(520, 0.13, { type: "sine", gain: 0.035, endFreq: 390 });
        break;
      case "found":
        [659.25, 880, 1318.5].forEach((freq, i) => {
          this.#tone(freq, 0.55, { type: "sine", gain: 0.05, delay: i * 0.07, reverb: true, pan: (i - 1) * 0.2 });
        });
        break;
      case "unlock":
        [392, 523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
          this.#tone(freq, 1.2, { type: "triangle", gain: 0.04, delay: i * 0.08, reverb: true });
        });
        break;
      default:
        this.#tone(rand(500, 800), 0.12, { type: "sine", gain: 0.035 });
    }
  }
}

export const audio = new AudioEngine();

document.addEventListener("visibilitychange", () => {
  if (!audio.ctx) return;
  if (document.hidden) {
    audio.ctx.suspend().catch(() => {});
  } else if (audio.enabled) {
    audio.ctx.resume().catch(() => {});
  }
});

// Browsers require a gesture before audio. Any first interaction is enough.
const unlock = () => {
  audio.start();
  window.removeEventListener("pointerdown", unlock, true);
  window.removeEventListener("keydown", unlock, true);
};
window.addEventListener("pointerdown", unlock, true);
window.addEventListener("keydown", unlock, true);
