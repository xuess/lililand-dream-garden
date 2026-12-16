import "./styles/base.css";
import "./styles/games.css";
import "./styles/ipad.css";

// A small canvas fallback for slightly older Safari/iPadOS versions.
if (typeof CanvasRenderingContext2D !== "undefined" && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function roundRect(x, y, width, height, radii = 0) {
    const list = Array.isArray(radii) ? radii : [radii, radii, radii, radii];
    const [tl, tr, br, bl] = list.map((value, index) => Number(value ?? list[index - 1] ?? 0));
    const radius = Math.max(0, Math.min(tl, tr, br, bl, width / 2, height / 2));
    this.moveTo(x + radius, y);
    this.lineTo(x + width - radius, y);
    this.quadraticCurveTo(x + width, y, x + width, y + radius);
    this.lineTo(x + width, y + height - radius);
    this.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    this.lineTo(x + radius, y + height);
    this.quadraticCurveTo(x, y + height, x, y + height - radius);
    this.lineTo(x, y + radius);
    this.quadraticCurveTo(x, y, x + radius, y);
    this.closePath();
    return this;
  };
}
import { DreamGardenWorld } from "./hub/world.js";
import { GAMES, gameById } from "./games/registry.js";
import { progress } from "./core/state.js";
import { audio } from "./core/audio.js";
import { voice } from "./core/voice.js";
import { $, $$, clamp, isReducedMotion } from "./core/utils.js";
import { isIPadDevice } from "./core/device.js";
import { announce, setDocumentTitle } from "./core/a11y.js";
import {
  toast,
  burst,
  confettiRain,
  burstHearts,
  flyStar,
  animateStarJar,
  pulseElement,
  setupCursorSparkles,
} from "./core/fx.js";

const dom = {
  landing: $("#landing"),
  startButton: $("#start-btn"),
  hub: $("#hub"),
  worldCanvas: $("#world-canvas"),
  worldShell: $("#world-shell"),
  gameDock: $("#game-dock"),
  starCount: $("#star-count"),
  starJar: $("#star-jar"),
  voiceToggle: $("#voice-toggle"),
  soundToggle: $("#sound-toggle"),
  landingVoice: $("#landing-voice"),
  landingSound: $("#landing-sound"),
  helpToggle: $("#help-toggle"),
  fullscreenToggle: $("#fullscreen-toggle"),
  gameLayer: $("#game-layer"),
  gameSky: $(".game-sky"),
  gameBack: $("#game-back"),
  gameClose: $("#game-close"),
  gameVoice: $("#game-voice"),
  gameSound: $("#game-sound"),
  gameKicker: $("#game-kicker"),
  gameTitle: $("#game-title"),
  gameStage: $("#game-stage"),
  gameResult: $("#game-result"),
  modalRoot: $("#modal-root"),
  mascotBubble: $("#mascot-bubble"),
  mascotLine: $("#mascot-line"),
  mascotClose: $("#mascot-close"),
  brandHome: $("#brand-home"),
};

let world = null;
let started = false;
let currentId = null;
let currentRuntime = null;
let roundFinished = false;
let resultOpen = false;
let closeTimer = 0;
let bubbleTimer = 0;
let pendingStarsToFly = 0;
let pendingCelebrate = false;
let modalRestoreFocus = null;
let gameRestoreFocus = null;

function init() {
  setupCursorSparkles($("#cursor-sparkles"));
  guardIPadGestures();
  lockRootContainers();
  renderDock();
  observeHubMetrics();
  syncProgressUI(false);
  refreshSoundUI();
  bindGlobalEvents();
  initWorld();
  showLandingAtmosphere();
  registerServiceWorker();
  // Dev-only handle for the voice-narration test; stripped from production builds.
  if (import.meta.env.DEV) window.__lililandVoice = voice;
}

// Production-only PWA registration. Installing to the iPad Home Screen gives
// the game a chromeless standalone window (Safari has no fullscreen API for
// elements) and lets the whole playground start offline.
function registerServiceWorker() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  window.addEventListener(
    "load",
    () => {
      // Relative to document.baseURI so the same build works at a domain root
      // (localhost) and at a GitHub Pages project path (/<repo>/).
      const swUrl = new URL("sw.js", document.baseURI).href;
      const scope = new URL("./", document.baseURI).href;
      navigator.serviceWorker.register(swUrl, { scope }).catch((error) => {
        // Non-HTTPS LAN previews, private windows and older browsers simply run online.
        console.info("离线缓存未启用：", error?.message || error);
      });
    },
    { once: true },
  );
}

// Safari on iPad still allows pinch-zoom even with user-scalable=no. Pinch
// zooming inside a fixed-layout game makes targets drift under little fingers,
// so suppress Safari's proprietary gesture events on iPad only.
function guardIPadGestures() {
  if (!isIPadDevice()) return;
  const block = (event) => event.preventDefault();
  document.addEventListener("gesturestart", block, { passive: false });
  document.addEventListener("gesturechange", block, { passive: false });
  document.addEventListener("gestureend", block, { passive: false });
}

// `overflow: hidden` containers can still be scrolled programmatically by focus
// management or scrollIntoView(). Lock the root layers so taps and focus can
// never shift the whole playground sideways on mobile browsers.
function lockRootContainers() {
  ["#app", ".game-layer", ".game-inner"].forEach((selector) => {
    const element = $(selector);
    if (!element) return;
    const reset = () => {
      if (element.scrollLeft || element.scrollTop) {
        element.scrollLeft = 0;
        element.scrollTop = 0;
      }
    };
    element.addEventListener("scroll", reset, { passive: true });
    window.addEventListener("focusin", reset, true);
  });
}

function showLandingAtmosphere() {
  if (isReducedMotion()) return;
  window.setTimeout(() => {
    if (started) return;
    burst(window.innerWidth * 0.7, window.innerHeight * 0.32, {
      count: 18,
      spread: 180,
      emojis: ["✦", "✨"],
      duration: 1600,
      gravity: 40,
      size: [4, 9],
    });
  }, 1200);
}

function initWorld() {
  try {
    world = new DreamGardenWorld(dom.worldCanvas, {
      onOpenGame: (id) => openGame(id),
      onMascot: ({ line, x, y }) => {
        showMascotLine(line);
        voice.speakText(line);
        burstHearts(x, y, 6);
        audio.playSfx("sparkle");
      },
      onFriend: ({ line, x, y }) => {
        showMascotLine(line);
        voice.speakText(line);
        burstHearts(x, y, 5);
        audio.playSfx("sparkle");
      },
      onTree: ({ x, y, lit }) => {
        if (lit) {
          showMascotLine("闪闪：许愿树上的星星都亮起来啦，谢谢你把莉莉兰变得这么美！");
          voice.speak("tree_lit");
          audio.playSfx("unlock");
          burst(x, y, { count: 20, spread: 120, emojis: ["⭐", "✨"], duration: 1200 });
        } else {
          const left = progress.maxStars() - progress.totalStars();
          toast(`收集星星点亮许愿树，还差 ${left} 颗`, { icon: "🌳" });
          showMascotLine("闪闪：每玩一次小游戏，许愿树就会多亮一点点。");
          voice.speak("tree_hint");
          audio.playSfx("tap");
        }
      },
      // iPad Safari can drop the WebGL context under memory pressure or when
      // switching apps. Show the CSS garden overlay while it recovers; all 2D
      // games and the hub dock stay usable.
      onContextLost: () => {
        mountFallbackGarden("3D 花园打了个小盹，马上就会醒来。小游戏照常开放。");
        announce("3D 花园暂时休息，小游戏照常开放。");
      },
      onContextRestored: () => {
        clearFallbackGarden();
        audio.playSfx("sparkle");
        toast("3D 花园回来啦", { icon: "🌿" });
        announce("3D 花园回来啦。");
      },
    });
    world.setWishTreeLit(progress.isWishTreeLit());
    // Dev-only handle used by the adaptive-quality diagnostic; stripped from production builds.
    if (import.meta.env.DEV) window.__lililandWorld = world;
  } catch (error) {
    console.warn("3D 花园没有加载成功，退回魔法画背景。", error);
    mountFallbackGarden("3D 花园暂时休息，小游戏照常开放。");
  }
}

function mountFallbackGarden(noteText) {
  dom.worldShell.classList.add("is-fallback");
  dom.worldCanvas.style.display = "none";
  let fallback = dom.worldShell.querySelector(".fallback-garden");
  if (!fallback) {
    fallback = document.createElement("div");
    fallback.className = "fallback-garden";
    fallback.innerHTML = `
      <div class="fallback-moon"></div>
      <div class="fallback-hills"></div>
      <div class="fallback-flowers">
        <span>🌷</span><span>🌼</span><span>🍄</span><span>🌿</span><span>🦋</span>
      </div>
      <p class="fallback-note"><span aria-hidden="true">✨</span><span class="fallback-note-text"></span></p>
    `;
    dom.worldShell.appendChild(fallback);
  }
  const text = fallback.querySelector(".fallback-note-text");
  if (text) text.textContent = noteText;
}

function clearFallbackGarden() {
  dom.worldShell.classList.remove("is-fallback");
  dom.worldCanvas.style.display = "";
  dom.worldShell.querySelector(".fallback-garden")?.remove();
}

function renderDock() {
  dom.gameDock.innerHTML = GAMES.map(
    (game) => `
      <button class="dock-game" type="button" data-game="${game.id}" style="--accent:${game.accent};--accent-soft:${game.soft};--accent-shadow:${game.shadow}" aria-label="${game.title}，${progress.starsFor(game.id)} 颗星">
        <span class="dock-icon">
          <svg class="icon" aria-hidden="true"><use href="#icon-${game.icon}"></use></svg>
        </span>
        <span class="dock-name">${game.short}</span>
        <span class="dock-stars" aria-hidden="true">${[0, 1, 2]
          .map((i) => `<i class="${i < progress.starsFor(game.id) ? "on" : ""}">★</i>`)
          .join("")}</span>
      </button>
    `,
  ).join("");
  dom.gameDock.addEventListener("click", (event) => {
    const button = event.target.closest("[data-game]");
    if (!button) return;
    openGame(button.dataset.game);
  });
}

// The dock and HUD change height with the breakpoint (one row on desktop, two
// on phones, safe areas on iPad). Measure them instead of hard-coding offsets,
// so the speech bubble and footer always sit above the glass dock rather than
// being clipped by a higher stacking layer.
function syncHubMetrics() {
  if (!dom.hub || !dom.gameDock) return;
  const hubRect = dom.hub.getBoundingClientRect();
  const dockRect = dom.gameDock.getBoundingClientRect();
  if (dockRect.height > 0) {
    dom.hub.style.setProperty("--hub-dock-h", `${Math.ceil(dockRect.height)}px`);
    dom.hub.style.setProperty(
      "--hub-dock-bottom",
      `${Math.ceil(Math.max(0, hubRect.bottom - dockRect.bottom))}px`,
    );
  }
  const hud = dom.hub.querySelector(".hud");
  const hudRect = hud?.getBoundingClientRect();
  if (hudRect?.height > 0) {
    dom.hub.style.setProperty("--hub-hud-bottom", `${Math.ceil(hudRect.bottom - hubRect.top)}px`);
  }
}

function observeHubMetrics() {
  syncHubMetrics();
  if (typeof ResizeObserver !== "undefined") {
    const observer = new ResizeObserver(() => syncHubMetrics());
    observer.observe(dom.gameDock);
    const hud = dom.hub.querySelector(".hud");
    if (hud) observer.observe(hud);
  }
  window.addEventListener("resize", syncHubMetrics);
  window.addEventListener("orientationchange", syncHubMetrics);
  // Web fonts can settle after the first layout and change the dock height.
  document.fonts?.ready?.then(() => syncHubMetrics());
}

function syncProgressUI(animate = false) {
  const total = progress.totalStars();
  if (dom.starCount) dom.starCount.textContent = String(total);
  dom.starJar?.classList.toggle("is-full", total >= progress.maxStars());
  dom.starJar?.setAttribute("aria-label", `打开星星罐，已有 ${total} 颗星`);
  const buttons = $$(".dock-game", dom.gameDock);
  buttons.forEach((button) => {
    const id = button.dataset.game;
    const stars = progress.starsFor(id);
    const pips = $$(".dock-stars i", button);
    pips.forEach((pip, index) => pip.classList.toggle("on", index < stars));
    const game = gameById[id];
    if (game) button.setAttribute("aria-label", `${game.title}，${stars} 颗星`);
  });
  if (animate) {
    animateStarJar();
    pulseElement(dom.starCount);
  }
}

function refreshSoundUI() {
  const on = audio.isOn;
  $$("#sound-toggle use, #game-sound use, #landing-sound use").forEach((use) => {
    use.setAttribute("href", on ? "#icon-sound" : "#icon-muted");
  });
  $$("#sound-toggle, #game-sound, #landing-sound").forEach((button) => {
    button.classList.toggle("is-muted", !on);
    button.setAttribute("aria-pressed", String(on));
    button.setAttribute("aria-label", on ? "关闭声音" : "打开声音");
  });
  refreshVoiceUI();
}

function refreshVoiceUI() {
  const active = audio.isOn && voice.isOn;
  $$("#voice-toggle use, #game-voice use, #landing-voice use").forEach((use) => {
    use.setAttribute("href", active ? "#icon-voice" : "#icon-voice-off");
  });
  $$("#voice-toggle, #game-voice, #landing-voice").forEach((button) => {
    button.classList.toggle("is-muted", !active);
    button.setAttribute("aria-pressed", String(active));
    button.setAttribute("aria-label", active ? "关闭语音旁白" : "打开语音旁白");
  });
}

function toggleSound() {
  const on = audio.toggle();
  if (!on) voice.stop();
  refreshSoundUI();
  if (on) {
    audio.start();
    audio.playSfx("sparkle");
    toast("声音打开啦", { icon: "🔊" });
  } else {
    toast("已经进入安静模式", { icon: "🌙" });
  }
}

function toggleVoice() {
  // If the whole playground was muted, turning narration back on also turns
  // the master sound on so the tap has an immediate audible result.
  if (!audio.isOn) {
    audio.setEnabled(true);
    audio.start();
    if (!voice.isOn) voice.setEnabled(true);
    refreshSoundUI();
    voice.speak("voice_on");
    toast("语音旁白打开啦", { icon: "💬" });
    return;
  }
  const on = !voice.isOn;
  voice.setEnabled(on);
  refreshVoiceUI();
  audio.playSfx("tap");
  if (on) {
    voice.speak("voice_on");
    toast("语音旁白打开啦", { icon: "💬" });
  } else {
    toast("语音旁白关闭啦", { icon: "💬" });
  }
}

function bindGlobalEvents() {
  dom.startButton.addEventListener("click", enterPark);
  dom.voiceToggle?.addEventListener("click", toggleVoice);
  dom.landingVoice?.addEventListener("click", toggleVoice);
  dom.gameVoice?.addEventListener("click", toggleVoice);
  dom.soundToggle?.addEventListener("click", toggleSound);
  dom.landingSound?.addEventListener("click", toggleSound);
  dom.gameSound?.addEventListener("click", toggleSound);
  dom.helpToggle?.addEventListener("click", openHelp);
  dom.starJar?.addEventListener("click", openStarJar);
  dom.fullscreenToggle?.addEventListener("click", toggleFullscreen);
  dom.mascotClose?.addEventListener("click", () => dom.mascotBubble.classList.add("is-hidden"));
  dom.brandHome?.addEventListener("click", () => {
    showMascotLine("闪闪：欢迎回来！今天也一起玩吧。");
    voice.speak("home");
    audio.playSfx("tap");
  });
  dom.gameBack?.addEventListener("click", closeGame);
  dom.gameClose?.addEventListener("click", closeGame);

  dom.gameLayer.addEventListener("pointerdown", () => {
    audio.start();
  }, { once: true });

  dom.modalRoot.addEventListener("click", (event) => {
    if (event.target === dom.modalRoot) closeModal();
  });

  window.addEventListener("keydown", (event) => {
    if (event.key === "Tab") {
      const trap = dom.modalRoot.classList.contains("is-open")
        ? dom.modalRoot.querySelector(".modal-card")
        : resultOpen
          ? dom.gameResult.querySelector(".result-card")
          : null;
      if (!trap) return;
      const focusables = $$(
        'button:not(:disabled):not([tabindex="-1"]), a[href], input, textarea, select, [tabindex]:not([tabindex="-1"])',
        trap,
      ).filter((element) => element.offsetParent !== null);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
      return;
    }
    if (event.key !== "Escape") return;
    if (dom.modalRoot.classList.contains("is-open")) {
      closeModal();
    } else if (dom.gameLayer.classList.contains("is-open")) {
      closeGame();
    }
  });

  window.addEventListener("lililand:progress", () => {
    syncProgressUI(false);
  });

  // If the game has audio muted and the tab comes back, start the breeze again.
  document.addEventListener("pointerdown", () => {
    if (audio.isOn) audio.start();
  }, { once: true });
}

function enterPark() {
  if (started) return;
  started = true;
  audio.start();
  audio.playSfx("unlock");
  const rect = dom.startButton.getBoundingClientRect();
  burst(rect.left + rect.width / 2, rect.top + rect.height / 2, {
    count: 36,
    spread: 260,
    emojis: ["✦", "✨", "🌸", "🦋"],
    duration: 1500,
  });
  dom.landing.classList.add("is-leaving");
  window.setTimeout(() => {
    dom.landing.classList.add("is-hidden");
  }, 900);
  dom.hub.classList.remove("is-hidden");
  dom.hub.setAttribute("aria-hidden", "false");
  requestAnimationFrame(() => {
    syncHubMetrics();
    dom.hub.classList.add("is-ready");
  });
  announce("欢迎来到莉莉兰。六个小游戏已经准备好，点一点就能开始玩。");
  world?.enter();
  world?.setWishTreeLit(progress.isWishTreeLit());
  window.setTimeout(() => {
    const total = progress.totalStars();
    showMascotLine(
      total > 0
        ? `闪闪：欢迎回来！星星罐里已经有 ${total} 颗星星啦，今天想玩什么？`
        : "闪闪：点下面的游戏小屋，或者直接点一点花园里的虫虫朋友吧！",
    );
    // Don't talk over a help dialog or a game that was opened immediately.
    if (!dom.modalRoot.classList.contains("is-open") && !dom.gameLayer.classList.contains("is-open")) {
      voice.speak(total > 0 ? "welcome_back" : "welcome");
    }
    if (total > 0) toast(`欢迎回来，星星罐里已有 ${total} 颗星星`, { icon: "⭐" });
  }, 1200);
}

function showMascotLine(text) {
  if (!dom.mascotBubble || !dom.mascotLine) return;
  dom.mascotBubble.classList.remove("is-hidden");
  const label = $(".bubble-copy b", dom.mascotBubble);
  const match = /^([^：:]{1,8})[：:]\s*(.*)$/.exec(text);
  if (label) label.textContent = match ? match[1] : "闪闪";
  dom.mascotLine.textContent = match ? match[2] : text;
  window.clearTimeout(bubbleTimer);
  bubbleTimer = window.setTimeout(() => {
    if (!document.querySelector(".game-layer.is-open")) {
      dom.mascotBubble.classList.add("is-hidden");
    }
  }, 9000);
}

function openGame(id) {
  const game = gameById[id];
  if (!game || !started) return;
  if (dom.modalRoot.classList.contains("is-open")) closeModal();
  audio.start();
  voice.stop();
  if (currentId) closeGame({ keepFocus: true, skipDelay: true });
  window.clearTimeout(closeTimer);
  window.clearTimeout(bubbleTimer);
  dom.mascotBubble.classList.add("is-hidden");
  currentId = id;
  roundFinished = false;
  resultOpen = false;
  const active = document.activeElement;
  const trigger = active instanceof HTMLElement ? active.closest?.(".dock-game") : null;
  gameRestoreFocus = trigger || $$(".dock-game", dom.gameDock).find((button) => button.dataset.game === id) || null;
  dom.gameLayer.style.setProperty("--game-accent", game.accent);
  dom.gameLayer.style.setProperty("--game-glow", game.glow);
  dom.gameLayer.style.setProperty("--game-glow-2", game.glow2);
  dom.gameLayer.style.background = game.bg;
  dom.gameKicker.textContent = `莉莉兰小游戏 · ${game.kicker}`;
  dom.gameTitle.textContent = game.title;
  dom.gameLayer.setAttribute("aria-label", `${game.title}，按 Escape 键或左上角按钮回到花园`);
  setDocumentTitle(game.title);
  announce(`已打开${game.title}。`);
  dom.gameResult.classList.remove("is-open");
  dom.gameResult.setAttribute("aria-hidden", "true");
  dom.gameResult.innerHTML = "";
  dom.gameStage.innerHTML = "";
  dom.gameLayer.classList.add("is-open");
  dom.gameLayer.setAttribute("aria-hidden", "false");
  dom.hub.setAttribute("aria-hidden", "true");
  document.body.classList.add("game-open");
  world?.pause();
  world?.hideTooltip?.();
  audio.duck(true);
  window.setTimeout(() => {
    if (currentId && !resultOpen) dom.gameLayer.focus({ preventScroll: true });
  }, 320);

  const api = {
    audio,
    finish: (result) => finishGame(id, result),
    toast,
  };

  try {
    currentRuntime = game.mount(dom.gameStage, api);
    voice.speak(`game_${id}`, { delay: 380 });
  } catch (error) {
    console.error(`小游戏 ${id} 载入失败`, error);
    dom.gameStage.innerHTML = `<div class="game-error"><span>⛅</span><h3>小游戏打了个小喷嚏</h3><p>再试一次吧，莉莉兰的魔法马上就会回来。</p><button class="btn btn-primary" type="button" id="game-error-retry">再试一次</button></div>`;
    $("#game-error-retry")?.addEventListener("click", () => {
      closeGame();
      window.setTimeout(() => openGame(id), 260);
    });
  }
  requestAnimationFrame(() => dom.gameLayer.scrollTop = 0);
}

function closeGame({ keepFocus = false, skipDelay = false } = {}) {
  if (!currentId) return;
  voice.stop();
  const closedId = currentId;
  const runtime = currentRuntime;
  currentRuntime = null;
  currentId = null;
  roundFinished = false;
  resultOpen = false;
  if (runtime) {
    try {
      runtime();
    } catch (error) {
      console.warn("游戏收尾时遇到了小问题", error);
    }
  }
  dom.gameStage.innerHTML = "";
  dom.gameResult.classList.remove("is-open");
  dom.gameResult.setAttribute("aria-hidden", "true");
  dom.gameResult.innerHTML = "";
  dom.gameLayer.classList.remove("is-open");
  dom.gameLayer.setAttribute("aria-hidden", "true");
  dom.gameLayer.setAttribute("aria-label", "小游戏");
  dom.hub.setAttribute("aria-hidden", "false");
  document.body.classList.remove("game-open");
  audio.duck(false);
  if (!keepFocus) {
    setDocumentTitle("");
    announce("回到了莉莉兰花园。");
  }
  window.clearTimeout(closeTimer);
  closeTimer = window.setTimeout(() => {
    if (!currentId) world?.resume();
  }, skipDelay ? 40 : 330);

  if (pendingStarsToFly > 0) {
    const count = pendingStarsToFly;
    pendingStarsToFly = 0;
    window.setTimeout(() => {
      const jar = dom.starJar?.getBoundingClientRect();
      if (!jar) return;
      const target = { x: jar.left + jar.width / 2, y: jar.top + jar.height / 2 };
      const source = { x: window.innerWidth / 2, y: window.innerHeight * 0.28 };
      for (let i = 0; i < count; i += 1) {
        flyStar(source, target, i * 110);
      }
      window.setTimeout(() => {
        animateStarJar();
        audio.playSfx("star");
      }, count * 110 + 900);
    }, skipDelay ? 100 : 450);
  }

  if (pendingCelebrate) {
    window.setTimeout(() => {
      if (!currentId && pendingCelebrate) {
        pendingCelebrate = false;
        world?.celebrate();
        world?.setWishTreeLit(true);
        confettiRain(70);
        toast("许愿树被点亮啦！你收集齐了所有星星", { icon: "🌳", duration: 4200 });
      }
    }, 500);
  }

  if (!keepFocus) {
    const focusTarget = gameRestoreFocus || $$(".dock-game", dom.gameDock).find((button) => button.dataset.game === closedId);
    window.setTimeout(() => focusTarget?.focus?.({ preventScroll: true }), skipDelay ? 60 : 420);
  }
}

function finishGame(gameId, result = {}) {
  if (!currentId || currentId !== gameId || roundFinished) return;
  roundFinished = true;
  resultOpen = true;
  const stars = clamp(Math.round(Number(result.stars) || 0), 0, 3);
  const award = progress.award(gameId, stars);
  syncProgressUI(true);
  pendingStarsToFly += award.added;
  const wishJustLit = award.wishTreeJustLit;
  if (wishJustLit) pendingCelebrate = true;
  const game = gameById[gameId];
  const starMarkup = [0, 1, 2]
    .map((i) => `<span class="result-star ${i < stars ? "on" : ""}"><svg class="icon" aria-hidden="true"><use href="#icon-star"></use></svg></span>`)
    .join("");
  const previewMarkup = result.previewImage
    ? `<div class="result-preview"><img src="${result.previewImage}" alt="你刚刚完成的作品" /></div>`
    : "";
  const newBestMarkup =
    award.added > 0
      ? `<div class="result-newbest">✦ 星星罐 +${award.added} 颗小星星 ✦</div>`
      : `<div class="result-newbest result-newbest-soft">这次也玩得超棒，星星罐里已经有 ${award.best} 颗啦</div>`;

  dom.gameResult.innerHTML = `
    <div class="result-card" role="dialog" aria-modal="true" aria-label="${result.title || "游戏完成"}">
      <span class="result-ribbon">${game.title} · 完成啦</span>
      <h3 class="result-title">${result.title || "太棒啦！"}</h3>
      <p class="result-message">${result.message || "你完成了一次很棒的探险。"}</p>
      <div class="result-stars" aria-label="${stars} 颗星">${starMarkup}</div>
      ${newBestMarkup}
      ${result.stat ? `<div class="result-stat">${result.stat}</div>` : ""}
      ${previewMarkup}
      <div class="result-actions">
        <button class="btn btn-soft" type="button" id="result-home"><svg class="icon" aria-hidden="true"><use href="#icon-home"></use></svg>回到乐园</button>
        <button class="btn btn-primary" type="button" id="result-replay"><svg class="icon" aria-hidden="true"><use href="#icon-replay"></use></svg>再玩一次</button>
      </div>
    </div>
  `;
  dom.gameResult.classList.add("is-open");
  dom.gameResult.setAttribute("aria-hidden", "false");
  setDocumentTitle(result.title || `${game.title} · 完成啦`);
  const resultTitle = String(result.title || "太棒啦").replace(/[！!。.]+$/, "");
  announce(`${resultTitle}，获得 ${stars} 颗星。${result.message || ""}`);
  voice.stop();
  voice.speak(`result_${stars}`, { delay: 420 });
  audio.playSfx("star");
  if (wishJustLit) {
    confettiRain(90);
  }
  window.setTimeout(() => {
    if (!resultOpen) return;
    const card = $(".result-card", dom.gameResult);
    if (!card) return;
    const rect = card.getBoundingClientRect();
    burst(rect.left + rect.width / 2, rect.top + 90, {
      count: stars === 3 ? 44 : 26,
      spread: 210,
      emojis: ["⭐", "✨", "💖", "🌸"],
      duration: 1300,
    });
  }, 240);
  $("#result-home")?.addEventListener("click", () => closeGame());
  $("#result-replay")?.addEventListener("click", () => replayGame(gameId));
  window.setTimeout(() => $("#result-replay")?.focus({ preventScroll: true }), 400);
}

function replayGame(gameId) {
  if (!roundFinished) return;
  voice.stop();
  if (currentRuntime) {
    try {
      currentRuntime();
    } catch {
      // The scene can still be replaced.
    }
  }
  currentRuntime = null;
  roundFinished = false;
  resultOpen = false;
  dom.gameResult.classList.remove("is-open");
  dom.gameResult.setAttribute("aria-hidden", "true");
  dom.gameResult.innerHTML = "";
  dom.gameStage.innerHTML = "";
  const game = gameById[gameId];
  if (!game) return;
  setDocumentTitle(game.title);
  announce(`正在重新开始${game.title}。`);
  const api = {
    audio,
    finish: (result) => finishGame(gameId, result),
    toast,
  };
  try {
    currentRuntime = game.mount(dom.gameStage, api);
    voice.speak(`game_${gameId}`, { delay: 420 });
    audio.playSfx("whoosh");
    window.setTimeout(() => {
      if (currentId === gameId && !resultOpen) dom.gameLayer.focus({ preventScroll: true });
    }, 260);
  } catch (error) {
    console.error("重新开始小游戏失败", error);
    closeGame();
  }
}

function openModal({ kicker = "✦ 莉莉兰", title, lead = "", body = "", onMount }) {
  if (!dom.modalRoot) return;
  voice.stop();
  modalRestoreFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  dom.modalRoot.innerHTML = `
    <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <button class="modal-close" type="button" aria-label="关闭弹窗">
        <svg class="icon" aria-hidden="true"><use href="#icon-close"></use></svg>
      </button>
      <span class="modal-kicker">${kicker}</span>
      <h2 class="modal-title" id="modal-title">${title}</h2>
      ${lead ? `<p class="modal-lead">${lead}</p>` : ""}
      <div class="modal-body">${body}</div>
    </div>
  `;
  dom.modalRoot.classList.add("is-open");
  dom.modalRoot.setAttribute("aria-hidden", "false");
  $(".modal-close", dom.modalRoot)?.addEventListener("click", closeModal);
  audio.playSfx("tap");
  onMount?.(dom.modalRoot);
  window.setTimeout(() => $(".modal-close", dom.modalRoot)?.focus({ preventScroll: true }), 120);
}

function closeModal() {
  if (!dom.modalRoot.classList.contains("is-open")) return;
  voice.stop();
  dom.modalRoot.classList.remove("is-open");
  dom.modalRoot.setAttribute("aria-hidden", "true");
  window.setTimeout(() => {
    if (!dom.modalRoot.classList.contains("is-open")) dom.modalRoot.innerHTML = "";
  }, 320);
  modalRestoreFocus?.focus?.({ preventScroll: true });
  modalRestoreFocus = null;
}

function openHelp() {
  const body = `
    <ul class="help-list">
      <li class="help-item">
        <span class="help-item-icon">🪄</span>
        <div class="help-item-copy"><b>点一点，就能玩</b><span>点游戏小屋，或点花园里的虫虫朋友。所有操作都可以用鼠标或手指完成。</span></div>
      </li>
      <li class="help-item">
        <span class="help-item-icon">⭐</span>
        <div class="help-item-copy"><b>收集星星，点亮许愿树</b><span>每个小游戏最多获得 3 颗星，一共 18 颗。星星会保存在这台设备里。</span></div>
      </li>
      <li class="help-item">
        <span class="help-item-icon">🌿</span>
        <div class="help-item-copy"><b>没有失败，只有再来一次</b><span>慢慢玩、随便试，没有倒计时压力，也不会出现广告或付费弹窗。</span></div>
      </li>
      <li class="help-item">
        <span class="help-item-icon">🔊</span>
        <div class="help-item-copy"><b>打开声音更奇妙</b><span>音乐和音效都是现场合成的，不需要下载。右上角可以随时静音。</span></div>
      </li>
    </ul>
    <div class="safe-note"><span>🛡️</span><span>适合 2–10 岁小朋友，建议大朋友陪伴共玩。本页面不收集个人信息，不包含广告、内购或外部链接。</span></div>
  `;
  openModal({
    kicker: "给小朋友和大朋友",
    title: "怎么玩？",
    lead: "莉莉兰的魔法很简单：看见喜欢的东西，就点一点。",
    body,
  });
  voice.speak("help");
}

function openStarJar() {
  const rows = GAMES.map(
    (game) => `
      <div class="jar-row" style="--accent:${game.accent};--accent-soft:${game.soft}">
        <span class="jar-row-icon"><svg class="icon" aria-hidden="true"><use href="#icon-${game.icon}"></use></svg></span>
        <div class="jar-row-copy">
          <b>${game.title}</b>
          <span>${[0, 1, 2].map((i) => `<i class="${i < progress.starsFor(game.id) ? "on" : ""}">★</i>`).join("")}</span>
        </div>
      </div>
    `,
  ).join("");
  const total = progress.totalStars();
  const body = `
    <div class="star-jar-grid">${rows}</div>
    <div class="jar-total">
      <span class="jar-total-star">★</span>
      <div>
        <b>${total} / ${progress.maxStars()} 颗小星星</b>
        <span>${total >= progress.maxStars() ? "全部集齐啦！许愿树正在闪闪发光。" : `还差 ${progress.maxStars() - total} 颗，就能点亮莉莉兰的许愿树。`}</span>
      </div>
    </div>
    <div class="safe-note"><span>✨</span><span>星星会记住你的每一次尝试，不着急，想玩的时候再来就好。</span></div>
  `;
  openModal({
    kicker: "✦ 闪闪的收藏",
    title: "我的星星罐",
    lead: "每一颗星星，都是和虫虫朋友一起度过的快乐时光。",
    body,
  });
  voice.speak(total >= progress.maxStars() ? "star_jar_full" : "star_jar");
}

async function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
      toast("进入全屏，和小虫虫一起玩", { icon: "🌿" });
    } else {
      await document.exitFullscreen();
    }
  } catch {
    toast("这个浏览器暂时不支持全屏", { icon: "✦" });
  }
}

window.addEventListener("beforeunload", () => {
  voice.stop();
  try {
    currentRuntime?.();
  } catch {
    // Nothing else to clean up.
  }
});

init();
