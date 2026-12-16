import { safeStorageGet, safeStorageSet } from "./utils.js";

const STORAGE_KEY = "lililand-dream-garden:progress:v1";
const GAME_IDS = ["rhythm", "puzzle", "bounce", "seek", "draw", "build"];
const MAX_PER_GAME = 3;

function emptyProgress() {
  return {
    version: 1,
    stars: Object.fromEntries(GAME_IDS.map((id) => [id, 0])),
    plays: Object.fromEntries(GAME_IDS.map((id) => [id, 0])),
    firstPlayedAt: null,
    lastPlayedAt: null,
    wishTreeLit: false,
  };
}

class ProgressStore {
  constructor() {
    this.data = this.#load();
    this.data.stars ??= {};
    this.data.plays ??= {};
    GAME_IDS.forEach((id) => {
      this.data.stars[id] = Number(this.data.stars[id]) || 0;
      this.data.plays[id] = Number(this.data.plays[id]) || 0;
    });
    this.#syncWishTree();
  }

  #load() {
    const loaded = safeStorageGet(STORAGE_KEY, null);
    if (!loaded || typeof loaded !== "object") return emptyProgress();
    return { ...emptyProgress(), ...loaded };
  }

  #persist() {
    safeStorageSet(STORAGE_KEY, this.data);
    window.dispatchEvent(
      new CustomEvent("lililand:progress", {
        detail: { total: this.totalStars(), data: { ...this.data } },
      }),
    );
  }

  #syncWishTree() {
    const wasLit = Boolean(this.data.wishTreeLit);
    this.data.wishTreeLit = this.totalStars() >= GAME_IDS.length * MAX_PER_GAME;
    return { changed: !wasLit && this.data.wishTreeLit };
  }

  get best() {
    return { ...this.data.stars };
  }

  get plays() {
    return { ...this.data.plays };
  }

  starsFor(id) {
    return this.data.stars[id] || 0;
  }

  totalStars() {
    return GAME_IDS.reduce((sum, id) => sum + this.starsFor(id), 0);
  }

  maxStars() {
    return GAME_IDS.length * MAX_PER_GAME;
  }

  isWishTreeLit() {
    return this.data.wishTreeLit;
  }

  recordPlay(id) {
    if (!GAME_IDS.includes(id)) return;
    this.data.plays[id] = (this.data.plays[id] || 0) + 1;
    const now = Date.now();
    this.data.firstPlayedAt ??= now;
    this.data.lastPlayedAt = now;
    this.#persist();
  }

  award(id, stars) {
    if (!GAME_IDS.includes(id)) {
      return { added: 0, best: 0, isNewBest: false, total: this.totalStars() };
    }
    const normalized = Math.max(0, Math.min(MAX_PER_GAME, Math.round(Number(stars) || 0)));
    const previous = this.starsFor(id);
    const best = Math.max(previous, normalized);
    const wasLit = this.data.wishTreeLit;
    this.data.stars[id] = best;
    this.data.plays[id] = (this.data.plays[id] || 0) + 1;
    const now = Date.now();
    this.data.firstPlayedAt ??= now;
    this.data.lastPlayedAt = now;
    this.data.wishTreeLit = this.totalStars() >= this.maxStars();
    this.#persist();
    return {
      added: best - previous,
      best,
      isNewBest: normalized > previous,
      total: this.totalStars(),
      wishTreeJustLit: !wasLit && this.data.wishTreeLit,
    };
  }

  reset() {
    this.data = emptyProgress();
    this.#persist();
  }
}

export const progress = new ProgressStore();
export const GAME_ORDER = GAME_IDS;
export const GAME_MAX_STARS = MAX_PER_GAME;
