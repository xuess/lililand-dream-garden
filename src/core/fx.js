import { choose, isReducedMotion, rand, clamp } from "./utils.js";

const FX_LAYER_ID = "fx-layer";
const STAR_POLYGON =
  "polygon(50% 0%, 61% 34%, 97% 35%, 69% 57%, 79% 93%, 50% 72%, 21% 93%, 31% 57%, 3% 35%, 39% 34%)";

const CONFETTI_COLORS = ["#ffad9c", "#ffd66b", "#a7e8cf", "#bda7ff", "#ff9fc6", "#9cddff", "#fff6d5"];

function fxLayer() {
  return document.getElementById(FX_LAYER_ID);
}

export function toast(message, { icon = "✦", duration = 2400 } = {}) {
  const root = document.getElementById("toast-root");
  if (!root) return null;
  const el = document.createElement("div");
  el.className = "toast";
  el.innerHTML = `<span class="toast-icon" aria-hidden="true">${icon}</span><span>${message}</span>`;
  root.appendChild(el);
  while (root.children.length > 3) root.firstElementChild?.remove();
  window.setTimeout(() => {
    el.classList.add("is-out");
    el.addEventListener("animationend", () => el.remove(), { once: true });
    window.setTimeout(() => el.remove(), 500);
  }, duration);
  return el;
}

function makePiece({ shape = "diamond", color, size = 12, emoji = null } = {}) {
  const piece = document.createElement("span");
  piece.className = "confetti-piece";
  piece.style.width = `${size}px`;
  piece.style.height = `${size}px`;
  if (emoji) {
    piece.textContent = emoji;
    piece.style.width = "auto";
    piece.style.height = "auto";
    piece.style.fontSize = `${size * 1.8}px`;
    piece.style.lineHeight = 1;
    piece.style.filter = "drop-shadow(0 2px 3px rgba(77, 45, 105, 0.18))";
  } else {
    piece.style.background = color;
    piece.style.boxShadow = "0 2px 6px rgba(92, 51, 117, 0.15)";
    if (shape === "circle") piece.style.borderRadius = "50%";
    if (shape === "petal") piece.style.borderRadius = "80% 5% 80% 5%";
    if (shape === "star") piece.style.clipPath = STAR_POLYGON;
    if (shape === "diamond") piece.style.borderRadius = "2px";
  }
  return piece;
}

export function burst(x, y, options = {}) {
  if (isReducedMotion()) return;
  const layer = fxLayer();
  if (!layer) return;
  const {
    count = 26,
    spread = 150,
    colors = CONFETTI_COLORS,
    emojis = [],
    duration = 950,
    gravity = 380,
    size = [6, 13],
  } = options;
  for (let i = 0; i < count; i += 1) {
    const useEmoji = emojis.length > 0 && Math.random() < 0.18;
    const piece = makePiece({
      shape: choose(["circle", "star", "petal", "diamond"]),
      color: choose(colors),
      size: rand(size[0], size[1]),
      emoji: useEmoji ? choose(emojis) : null,
    });
    piece.style.left = `${x}px`;
    piece.style.top = `${y}px`;
    const angle = rand(0, Math.PI * 2);
    const velocity = rand(spread * 0.3, spread);
    const dx = Math.cos(angle) * velocity;
    const dy = Math.sin(angle) * velocity * 0.7 - rand(40, 140);
    const rotate = rand(-360, 360);
    const scale = rand(0.75, 1.25);
    layer.appendChild(piece);
    const animation = piece.animate(
      [
        { transform: "translate(-50%, -50%) translate(0, 0) rotate(0deg) scale(0.4)", opacity: 0 },
        {
          transform: `translate(-50%, -50%) translate(${dx * 0.4}px, ${dy * 0.4}px) rotate(${rotate * 0.4}deg) scale(${scale})`,
          opacity: 1,
          offset: 0.22,
        },
        {
          transform: `translate(-50%, -50%) translate(${dx}px, ${dy + gravity}px) rotate(${rotate * 0.7}deg) scale(${scale})`,
          opacity: 1,
          offset: 0.72,
        },
        {
          transform: `translate(-50%, -50%) translate(${dx * 1.1}px, ${dy + gravity * 2.4}px) rotate(${rotate}deg) scale(${scale * 0.55})`,
          opacity: 0,
        },
      ],
      { duration: duration * rand(0.8, 1.3), easing: "cubic-bezier(.16,.74,.35,1)", fill: "both" },
    );
    animation.addEventListener("finish", () => piece.remove(), { once: true });
    window.setTimeout(() => piece.remove(), duration * 2);
  }
}

export function confettiRain(count = 70) {
  if (isReducedMotion()) return;
  const layer = fxLayer();
  if (!layer) return;
  const total = count;
  for (let i = 0; i < total; i += 1) {
    const emoji = Math.random() < 0.18 ? choose(["✦", "🌼", "🦋", "⭐", "💖"]) : null;
    const piece = makePiece({
      shape: choose(["circle", "star", "petal", "diamond"]),
      color: choose(CONFETTI_COLORS),
      size: rand(6, 13),
      emoji,
    });
    const startX = rand(0, window.innerWidth);
    const endX = startX + rand(-180, 180);
    piece.style.left = `${startX}px`;
    piece.style.top = "-30px";
    piece.style.willChange = "transform, opacity";
    layer.appendChild(piece);
    const duration = rand(1900, 3200);
    const animation = piece.animate(
      [
        { transform: "translate(0, -20px) rotate(0deg)", opacity: 0 },
        { opacity: 1, offset: 0.08 },
        {
          transform: `translate(${endX - startX}px, ${window.innerHeight + 50}px) rotate(${rand(300, 900)}deg)`,
          opacity: 0.78,
        },
      ],
      { duration, delay: rand(0, 700), easing: "linear", fill: "both" },
    );
    animation.addEventListener("finish", () => piece.remove(), { once: true });
    window.setTimeout(() => piece.remove(), duration + 1000);
  }
}

export function flyStar(fromPoint, toPoint, delay = 0) {
  if (isReducedMotion()) return;
  const layer = fxLayer();
  if (!layer) return;
  const star = document.createElement("span");
  star.className = "mini-star";
  star.innerHTML = '<svg aria-hidden="true"><use href="#icon-star"></use></svg>';
  star.style.left = `${fromPoint.x - 9}px`;
  star.style.top = `${fromPoint.y - 9}px`;
  layer.appendChild(star);
  const midX = (fromPoint.x + toPoint.x) / 2 + rand(-70, 70);
  const midY = Math.min(fromPoint.y, toPoint.y) - rand(80, 150);
  const animation = star.animate(
    [
      { transform: "translate(0,0) scale(0.4) rotate(0deg)", opacity: 0 },
      { opacity: 1, offset: 0.15, transform: "translate(0,-8px) scale(1.2) rotate(40deg)" },
      {
        transform: `translate(${midX - fromPoint.x}px, ${midY - fromPoint.y}px) scale(1) rotate(180deg)`,
        opacity: 1,
        offset: 0.58,
      },
      {
        transform: `translate(${toPoint.x - fromPoint.x}px, ${toPoint.y - fromPoint.y}px) scale(0.25) rotate(360deg)`,
        opacity: 0.2,
      },
    ],
    { duration: 1050, delay, easing: "cubic-bezier(.3,.05,.35,1)", fill: "both" },
  );
  animation.addEventListener("finish", () => star.remove(), { once: true });
  window.setTimeout(() => star.remove(), 1500 + delay);
}

export function burstHearts(x, y, count = 5) {
  burst(x, y, {
    count,
    spread: 90,
    emojis: ["💖", "💛", "✨", "🩷"],
    duration: 1100,
    gravity: 140,
    size: [10, 16],
  });
}

export function pulseElement(element) {
  if (!element || isReducedMotion()) return;
  element.animate(
    [
      { transform: "scale(1)" },
      { transform: "scale(1.16)", offset: 0.3 },
      { transform: "scale(0.96)", offset: 0.65 },
      { transform: "scale(1)" },
    ],
    { duration: 520, easing: "cubic-bezier(.2,.8,.2,1)" },
  );
}

export function floatingText(x, y, text, color = "#ffdf7b") {
  if (isReducedMotion()) return;
  const layer = fxLayer();
  if (!layer) return;
  const el = document.createElement("div");
  el.textContent = text;
  Object.assign(el.style, {
    position: "fixed",
    left: `${x}px`,
    top: `${y}px`,
    zIndex: 86,
    color,
    fontFamily: 'var(--font-round)',
    fontSize: "22px",
    fontWeight: 900,
    textShadow: "0 2px 10px rgba(87, 49, 119, .25)",
    pointerEvents: "none",
    whiteSpace: "nowrap",
  });
  layer.appendChild(el);
  const animation = el.animate(
    [
      { transform: "translate(-50%, 0) scale(.35)", opacity: 0 },
      { transform: "translate(-50%, -12px) scale(1.1)", opacity: 1, offset: 0.3 },
      { transform: "translate(-50%, -56px) scale(1)", opacity: 0 },
    ],
    { duration: 900, easing: "cubic-bezier(.2,.8,.2,1)", fill: "both" },
  );
  animation.addEventListener("finish", () => el.remove(), { once: true });
  window.setTimeout(() => el.remove(), 1200);
}

export function animateStarJar() {
  if (isReducedMotion()) return;
  const jar = document.getElementById("star-jar");
  if (!jar) return;
  jar.animate(
    [
      { transform: "translateY(0) scale(1) rotate(0deg)" },
      { transform: "translateY(-4px) scale(1.08) rotate(-2deg)", offset: 0.35 },
      { transform: "translateY(0) scale(1) rotate(0deg)" },
    ],
    { duration: 620, easing: "cubic-bezier(.2,.8,.2,1)" },
  );
}

export function setupCursorSparkles(canvas) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const reduced = isReducedMotion();
  const coarse = window.matchMedia?.("(pointer: coarse)")?.matches;
  if (reduced || coarse) return;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let particles = [];
  let raf = 0;
  let last = 0;
  let running = false;

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener("resize", resize, { passive: true });

  const draw = (now) => {
    if (!running) return;
    const dt = Math.min(40, now - last || 16);
    last = now;
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    ctx.globalCompositeOperation = "lighter";
    particles = particles.filter((p) => p.life > 0);
    for (const p of particles) {
      p.life -= dt;
      p.x += p.vx * dt * 0.001;
      p.y += p.vy * dt * 0.001;
      p.vy += 9 * dt * 0.001;
      p.rotation += dt * 0.002;
      const t = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = t * 0.85;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;
      const s = p.size * (0.5 + t * 0.7);
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.quadraticCurveTo(s * 0.23, -s * 0.23, s, 0);
      ctx.quadraticCurveTo(s * 0.23, s * 0.23, 0, s);
      ctx.quadraticCurveTo(-s * 0.23, s * 0.23, -s, 0);
      ctx.quadraticCurveTo(-s * 0.23, -s * 0.23, 0, -s);
      ctx.fill();
      ctx.restore();
    }
    if (particles.length === 0) {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      running = false;
      raf = 0;
      return;
    }
    raf = requestAnimationFrame(draw);
  };

  const spawn = (x, y) => {
    const colors = ["#ffe8a8", "#ffc6dd", "#b9f0dc", "#d9c6ff", "#fff5cf"];
    particles.push({
      x: x + rand(-5, 5),
      y: y + rand(-5, 5),
      vx: rand(-18, 18),
      vy: rand(-28, -8),
      size: rand(2.3, 5),
      color: choose(colors),
      life: rand(420, 760),
      maxLife: 760,
      rotation: rand(0, Math.PI),
    });
    if (particles.length > 34) particles = particles.slice(-34);
    if (!running) {
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(draw);
    }
  };

  window.addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerType !== "mouse") return;
      spawn(event.clientX, event.clientY);
    },
    { passive: true },
  );
}
