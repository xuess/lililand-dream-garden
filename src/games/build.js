import { clamp, rand, safeStorageGet, safeStorageSet, $, $$, isReducedMotion } from "../core/utils.js";
import { toast, burst, floatingText, pulseElement } from "../core/fx.js";
import { makeThumbnail } from "../core/art.js";

const STORAGE_KEY = "lililand-dream-garden:garden:v1";
const COLS = 7;
const ROWS = 5;
const ITEMS = [
  { key: "flower", name: "花朵", color: "#ff9fbd", emoji: "🌸" },
  { key: "mushroom", name: "蘑菇屋", color: "#ff8f9e", emoji: "🍄" },
  { key: "tree", name: "星光树", color: "#8fd8a6", emoji: "🌳" },
  { key: "pond", name: "小池塘", color: "#78c8ec", emoji: "🪷" },
  { key: "lantern", name: "萤光灯", color: "#ffd166", emoji: "🏮" },
  { key: "slide", name: "彩虹滑梯", color: "#b59af1", emoji: "🎢" },
  { key: "swing", name: "花藤秋千", color: "#ffb58c", emoji: "🎠" },
  { key: "bug", name: "瓢虫朋友", color: "#f47d91", emoji: "🐞" },
];
const ITEM_KEYS = new Set(ITEMS.map((item) => item.key));

function seeded(seed, index = 0) {
  const v = Math.sin(seed * 12.9898 + index * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

function ellipsePath(ctx, x, y, rx, ry, rotation = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
}

function drawShadow(ctx, width, alpha = 0.18, y = 0) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "#42365b";
  ellipsePath(ctx, 0, y, width, width * 0.22);
  ctx.fill();
  ctx.restore();
}

function drawFlower(ctx, item, time) {
  const seed = item.seed;
  const palette = ["#ff9fbd", "#ffaf9f", "#ffd487", "#c8a8f0", "#ff92c8", "#a6e3c1"];
  const petalColor = palette[Math.floor(seeded(seed, 1) * palette.length)];
  const centerColor = ["#ffd863", "#ffb562", "#ffe59a"][Math.floor(seeded(seed, 2) * 3)];
  const sway = Math.sin(time * 1.25 + seed) * 0.035;
  drawShadow(ctx, 34, 0.16, 1);
  ctx.save();
  ctx.rotate(sway);
  // Stems and leaves.
  ctx.strokeStyle = "#5aa978";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-7, -48, 4, -92);
  ctx.stroke();
  ctx.fillStyle = "#79c792";
  ctx.beginPath();
  ctx.ellipse(-25, -48, 25, 9, -0.45, 0, Math.PI * 2);
  ctx.ellipse(24, -65, 21, 8, 0.45, 0, Math.PI * 2);
  ctx.fill();
  // Flower.
  ctx.save();
  ctx.translate(4, -98);
  ctx.rotate(seeded(seed, 3) * 0.4 - 0.2);
  for (let i = 0; i < 5; i += 1) {
    ctx.rotate((Math.PI * 2) / 5);
    ctx.fillStyle = petalColor;
    ctx.beginPath();
    ctx.ellipse(0, -20, 14, 25, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = centerColor;
  ctx.beginPath();
  ctx.arc(0, 0, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.55)";
  ctx.beginPath();
  ctx.arc(-5, -5, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // A couple of tiny star sparkles.
  ctx.fillStyle = "#fff2b1";
  const sx = 23 + seeded(seed, 4) * 9;
  const sy = -128 - seeded(seed, 5) * 12;
  ctx.beginPath();
  ctx.arc(sx, sy, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMushroomHouse(ctx, item, time) {
  const seed = item.seed;
  const capPalettes = [
    ["#ff9aa7", "#e8748b"],
    ["#e79bd8", "#b975c5"],
    ["#ffc17f", "#e6985c"],
    ["#b8a3ef", "#9278ca"],
  ];
  const [c1, c2] = capPalettes[Math.floor(seeded(seed, 1) * capPalettes.length)];
  const sway = Math.sin(time * 1.1 + seed) * 0.015;
  drawShadow(ctx, 40, 0.18, 2);
  ctx.save();
  ctx.rotate(sway);
  // Stem.
  ctx.fillStyle = "#fff0d2";
  ctx.strokeStyle = "rgba(185,144,115,.3)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-20, 0);
  ctx.quadraticCurveTo(-28, -65, -18, -92);
  ctx.lineTo(18, -92);
  ctx.quadraticCurveTo(28, -65, 20, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Door and window.
  ctx.fillStyle = "#865f5f";
  ctx.beginPath();
  ctx.roundRect(-9, -42, 20, 31, [10, 10, 2, 2]);
  ctx.fill();
  ctx.fillStyle = "#ffd975";
  ctx.beginPath();
  ctx.arc(33, -39, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#c79475";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(33, -39, 10, 0, Math.PI * 2);
  ctx.stroke();
  // Cap.
  const capGrad = ctx.createLinearGradient(-62, -154, 62, -78);
  capGrad.addColorStop(0, c1);
  capGrad.addColorStop(1, c2);
  ctx.fillStyle = capGrad;
  ctx.beginPath();
  ctx.ellipse(0, -101, 64, 46, 0, Math.PI, 0);
  ctx.bezierCurveTo(48, -75, 22, -72, 0, -72);
  ctx.bezierCurveTo(-24, -72, -48, -75, -64, -101);
  ctx.closePath();
  ctx.fill();
  // Spots.
  ctx.fillStyle = "rgba(255,249,233,.8)";
  for (let i = 0; i < 5; i += 1) {
    const a = seeded(seed, i + 8) * Math.PI;
    const r = 14 + seeded(seed, i + 18) * 34;
    const x = Math.cos(a) * r;
    const y = -102 - Math.sin(a) * r * 0.52;
    ellipsePath(ctx, x, y, 5 + seeded(seed, i + 28) * 9, 4, 0);
    ctx.fill();
  }
  // Chimney.
  ctx.fillStyle = "#e0a57e";
  ctx.fillRect(27, -148, 12, 27);
  ctx.restore();
}

function drawTree(ctx, item, time) {
  const seed = item.seed;
  const palette = [
    ["#9bdcb4", "#bfe8b2", "#f7c1dd"],
    ["#b9b4ef", "#dbc5f5", "#a9e3cb"],
    ["#a8dfb8", "#ffd0a8", "#f8b9d4"],
  ];
  const colors = palette[Math.floor(seeded(seed, 1) * palette.length)];
  drawShadow(ctx, 48, 0.18, 2);
  ctx.save();
  // Trunk.
  ctx.strokeStyle = "#a87c68";
  ctx.lineWidth = 13;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(8, -88, -8, -144);
  ctx.moveTo(-2, -86);
  ctx.quadraticCurveTo(-34, -118, -56, -132);
  ctx.moveTo(1, -108);
  ctx.quadraticCurveTo(34, -139, 58, -147);
  ctx.stroke();
  ctx.lineCap = "round";
  // Canopy.
  const blobs = [
    [0, -180, 50],
    [-42, -161, 37],
    [44, -164, 39],
    [-20, -213, 38],
    [31, -213, 33],
    [1, -241, 26],
  ];
  blobs.forEach(([x, y, r], i) => {
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.arc(x + Math.sin(time * 0.6 + i) * 1.5, y, r, 0, Math.PI * 2);
    ctx.fill();
  });
  // Fruit stars.
  for (let i = 0; i < 5; i += 1) {
    const x = -58 + seeded(seed, i + 2) * 118;
    const y = -190 + seeded(seed, i + 12) * 60;
    const glow = 0.5 + Math.sin(time * 2 + i) * 0.3;
    ctx.fillStyle = `rgba(255,235,145,${glow})`;
    ctx.beginPath();
    ctx.arc(x, y, 3.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPond(ctx, item, time) {
  const seed = item.seed;
  drawShadow(ctx, 44, 0.12, 2);
  ctx.save();
  // Water.
  const water = ctx.createLinearGradient(0, -32, 0, 4);
  water.addColorStop(0, "#9be1ee");
  water.addColorStop(1, "#5aaecb");
  ctx.fillStyle = water;
  ctx.beginPath();
  ctx.ellipse(0, -13, 55, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,246,212,.65)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, -13, 55, 26, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Sparkling water lines.
  ctx.strokeStyle = "rgba(255,255,255,.55)";
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 3; i += 1) {
    const y = -22 + i * 9;
    const w = 16 + i * 8;
    ctx.beginPath();
    ctx.moveTo(-w, y);
    ctx.quadraticCurveTo(0, y - 3, w, y);
    ctx.stroke();
  }
  // Lily pads.
  ctx.fillStyle = "#63b98f";
  ctx.beginPath();
  ctx.ellipse(-24, -20, 17, 9, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffc5db";
  ctx.beginPath();
  ctx.arc(-30, -24, 4, 0, Math.PI * 2);
  ctx.arc(-20, -20, 3.2, 0, Math.PI * 2);
  ctx.fill();
  // Tiny fish / glow.
  ctx.fillStyle = `rgba(255,246,172,${0.5 + Math.sin(time * 1.5 + seed) * 0.3})`;
  ctx.beginPath();
  ctx.arc(24, -10, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawLantern(ctx, item, time) {
  const seed = item.seed;
  const sway = Math.sin(time * 1.3 + seed) * 0.025;
  drawShadow(ctx, 24, 0.15, 2);
  ctx.save();
  ctx.rotate(sway);
  // Pole and hook.
  ctx.strokeStyle = "#8fc28e";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-26, 0);
  ctx.quadraticCurveTo(-34, -97, -32, -160);
  ctx.quadraticCurveTo(-24, -187, 2, -180);
  ctx.stroke();
  // Hanging lantern.
  ctx.strokeStyle = "rgba(100,80,100,.5)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(2, -180);
  ctx.lineTo(2, -198);
  ctx.stroke();
  const glow = ctx.createRadialGradient(2, -215, 2, 2, -215, 44);
  glow.addColorStop(0, "rgba(255,239,155,.85)");
  glow.addColorStop(0.45, "rgba(255,208,108,.3)");
  glow.addColorStop(1, "rgba(255,208,108,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(2, -215, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffe18e";
  ctx.strokeStyle = "#f2bb58";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(2, -214, 13, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#b38157";
  ctx.fillRect(-6, -233, 16, 5);
  ctx.fillRect(-5, -196, 14, 4);
  // Leaves on pole.
  ctx.fillStyle = "#72bd8c";
  ctx.beginPath();
  ctx.ellipse(-38, -103, 18, 7, -0.5, 0, Math.PI * 2);
  ctx.ellipse(-38, -74, 16, 6, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSlide(ctx, item, time) {
  const seed = item.seed;
  drawShadow(ctx, 48, 0.17, 2);
  ctx.save();
  const slideGrad = ctx.createLinearGradient(-56, -160, 58, -10);
  slideGrad.addColorStop(0, "#b8a2f0");
  slideGrad.addColorStop(0.45, "#ffb0c4");
  slideGrad.addColorStop(0.75, "#9edfc4");
  slideGrad.addColorStop(1, "#ffd78b");
  // Ladder / frame.
  ctx.strokeStyle = "#9c7b69";
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-46, 0);
  ctx.lineTo(-42, -162);
  ctx.moveTo(-14, 0);
  ctx.lineTo(-12, -162);
  ctx.moveTo(-46, -162);
  ctx.lineTo(-12, -162);
  for (let i = 1; i < 5; i += 1) {
    ctx.moveTo(-44, -i * 28);
    ctx.lineTo(-14, -i * 28);
  }
  ctx.stroke();
  // Platform canopy.
  ctx.fillStyle = "#ffc7d5";
  ctx.beginPath();
  ctx.ellipse(-29, -171, 35, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  // Slide chute.
  ctx.strokeStyle = slideGrad;
  ctx.lineWidth = 23;
  ctx.beginPath();
  ctx.moveTo(-12, -154);
  ctx.bezierCurveTo(40, -159, 59, -108, 46, -38);
  ctx.bezierCurveTo(42, -18, 54, -9, 66, -5);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,.4)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-11, -163);
  ctx.bezierCurveTo(35, -166, 49, -111, 37, -42);
  ctx.stroke();
  // Flags.
  ctx.fillStyle = "#ffe28e";
  ctx.beginPath();
  ctx.moveTo(-41, -170);
  ctx.lineTo(-41, -198);
  ctx.lineTo(-21, -192);
  ctx.lineTo(-41, -184);
  ctx.fill();
  ctx.fillStyle = "#ff9ebb";
  ctx.beginPath();
  ctx.arc(66, -8, 5, 0, Math.PI * 2);
  ctx.arc(58, -2, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSwing(ctx, item, time) {
  const seed = item.seed;
  const sway = Math.sin(time * 1.1 + seed) * 0.035;
  drawShadow(ctx, 43, 0.16, 2);
  ctx.save();
  // Flower arch.
  ctx.strokeStyle = "#6fbb8b";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-43, 0);
  ctx.quadraticCurveTo(-51, -108, -33, -164);
  ctx.quadraticCurveTo(0, -197, 33, -164);
  ctx.quadraticCurveTo(51, -108, 43, 0);
  ctx.stroke();
  // Flowers on arch.
  for (let i = 0; i < 8; i += 1) {
    const t = i / 7;
    const x = -43 + Math.sin(t * Math.PI) * 43;
    const y = -10 - Math.sin(t * Math.PI) * 152;
    ctx.fillStyle = i % 3 === 0 ? "#ffd16f" : i % 3 === 1 ? "#ffb3cf" : "#cab4f4";
    ctx.beginPath();
    ctx.arc(x + (i % 2 ? 5 : -5), y, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Swing ropes and seat.
  ctx.rotate(sway * 0.5);
  ctx.strokeStyle = "rgba(255,244,211,.9)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-18, -158);
  ctx.lineTo(-17, -51);
  ctx.moveTo(18, -158);
  ctx.lineTo(17, -51);
  ctx.stroke();
  ctx.fillStyle = "#c6906d";
  ctx.beginPath();
  ctx.roundRect(-28, -54, 56, 12, 5);
  ctx.fill();
  ctx.fillStyle = "#ffd6e0";
  ctx.beginPath();
  ctx.arc(-28, -48, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBug(ctx, item, time) {
  const seed = item.seed;
  drawShadow(ctx, 29, 0.13, 2);
  ctx.save();
  // Leaf.
  ctx.fillStyle = "#68bc88";
  ctx.beginPath();
  ctx.ellipse(0, -9, 35, 12, -0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(49,124,83,.4)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-27, -10);
  ctx.quadraticCurveTo(0, -22, 27, -9);
  ctx.stroke();
  // Ladybug.
  ctx.translate(0, -27);
  ctx.fillStyle = "#f26f86";
  ctx.beginPath();
  ctx.ellipse(0, 0, 20, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#433246";
  ctx.beginPath();
  ctx.arc(0, -13, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#a33d56";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -5);
  ctx.lineTo(0, 15);
  ctx.stroke();
  ctx.fillStyle = "#433246";
  const dots = [[-10, 1], [10, 4], [-8, 10], [9, -2]];
  dots.forEach(([x, y], i) => {
    ctx.beginPath();
    ctx.arc(x, y, 2.6 + (i % 2), 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = "#fff9ee";
  ctx.beginPath();
  ctx.arc(-4, -16, 2.4, 0, Math.PI * 2);
  ctx.arc(4, -16, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#33253b";
  ctx.beginPath();
  ctx.arc(-4, -16, 1.1, 0, Math.PI * 2);
  ctx.arc(4, -16, 1.1, 0, Math.PI * 2);
  ctx.fill();
  // Blink sparkle.
  ctx.fillStyle = `rgba(255,245,177,${0.45 + Math.sin(time * 2 + seed) * 0.3})`;
  ctx.beginPath();
  ctx.arc(27, -38, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

const ITEM_DRAWERS = {
  flower: drawFlower,
  mushroom: drawMushroomHouse,
  tree: drawTree,
  pond: drawPond,
  lantern: drawLantern,
  slide: drawSlide,
  swing: drawSwing,
  bug: drawBug,
};

function drawGardenItem(ctx, item, x, y, tw, time, alpha = 1) {
  const drawer = ITEM_DRAWERS[item.key];
  if (!drawer) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.scale(tw / 100, tw / 100);
  drawer(ctx, item, time);
  ctx.restore();
}

function defaultLayout() {
  return [
    { key: "flower", col: 2, row: 2, seed: 2.6 },
    { key: "mushroom", col: 4, row: 2, seed: 7.1 },
    { key: "bug", col: 3, row: 3, seed: 4.4 },
  ];
}

function readLayout() {
  const saved = safeStorageGet(STORAGE_KEY, null);
  if (!Array.isArray(saved)) return defaultLayout();
  const cleaned = saved
    .filter(
      (item) =>
        item &&
        ITEM_KEYS.has(item.key) &&
        Number.isInteger(item.col) &&
        Number.isInteger(item.row) &&
        item.col >= 0 &&
        item.col < COLS &&
        item.row >= 0 &&
        item.row < ROWS,
    )
    .map((item) => ({ key: item.key, col: item.col, row: item.row, seed: item.seed || rand(0, 10) }));
  return cleaned;
}

export function mountBuild(stage, api) {
  const reducedMotion = isReducedMotion();
  let canvas = null;
  let ctx = null;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let raf = 0;
  let lastTime = 0;
  let sceneTime = 0;
  let disposed = false;
  let ended = false;
  let resizeObserver = null;
  let bgCanvas = null;
  let geo = { tw: 80, th: 40, originX: 0, originY: 0 };
  let layout = new Map();
  const undoStack = [];
  let selectedItem = "flower";
  let eraser = false;
  let hoverCell = null;
  let sparkles = [];
  let clearArmed = false;
  let clearTimer = 0;
  let placedMilestone = 0;
  let lastPlacement = null;
  let ambient = [];

  const loadLayoutIntoMap = (items) => {
    layout = new Map();
    items.forEach((item) => {
      layout.set(`${item.col},${item.row}`, { ...item });
    });
  };
  loadLayoutIntoMap(readLayout());

  stage.innerHTML = `
    <div class="build-game">
      <canvas class="build-canvas" aria-label="虫虫小花园建造画布"></canvas>
      <div class="build-top">
        <div class="build-heading">
          <span class="build-kicker">✦ 虫虫小花园</span>
          <h3>盖一座自己的梦幻花园</h3>
          <p>选一个宝贝，再点一点草地，就能把它种下来。</p>
        </div>
        <div class="build-controls">
          <div class="build-count"><b class="build-count-num">0</b><span>个宝贝</span></div>
          <button class="build-icon-button build-undo" type="button" aria-label="撤销上一次放置">
            <svg class="icon" aria-hidden="true"><use href="#icon-undo"></use></svg>
          </button>
          <button class="build-icon-button build-clear" type="button" aria-label="清空花园">
            <svg class="icon" aria-hidden="true"><use href="#icon-trash"></use></svg>
          </button>
          <button class="build-finish-button" type="button">完成花园 <span>✦</span></button>
        </div>
      </div>
      <div class="build-coach"><span class="build-coach-icon">☝</span><span>先选一个宝贝，然后点草地</span></div>
      <div class="build-dock">
        <div class="build-dock-scroll">
          ${ITEMS.map(
            (item, index) => `
            <button class="build-item ${index === 0 ? "is-active" : ""}" type="button" data-item="${item.key}" aria-pressed="${index === 0}">
              <span class="build-item-preview"><span class="build-emoji">${item.emoji}</span></span>
              <small>${item.name}</small>
            </button>
          `,
          ).join("")}
          <span class="build-dock-divider" aria-hidden="true"></span>
          <button class="build-item build-eraser" type="button" data-erase="true" aria-pressed="false">
            <span class="build-item-preview build-eraser-preview">🧽</span>
            <small>小铲子</small>
          </button>
        </div>
      </div>
    </div>
  `;

  const game = $(".build-game", stage);
  const countEl = $(".build-count-num", stage);
  const items = $$(".build-item[data-item]", stage);
  const eraserButton = $(".build-eraser", stage);
  const undoButton = $(".build-undo", stage);
  const clearButton = $(".build-clear", stage);
  const finishButton = $(".build-finish-button", stage);
  const coach = $(".build-coach", stage);
  canvas = $(".build-canvas", stage);
  ctx = canvas.getContext("2d");

  const itemByKey = (key) => ITEMS.find((item) => item.key === key);

  const syncCount = () => {
    countEl.textContent = String(layout.size);
    game.dataset.itemCount = String(layout.size);
  };

  const persist = () => {
    safeStorageSet(STORAGE_KEY, Array.from(layout.values()).map(({ key, col, row, seed }) => ({ key, col, row, seed })));
  };

  const pushUndo = () => {
    undoStack.push(Array.from(layout.values()).map((item) => ({ ...item })));
    if (undoStack.length > 30) undoStack.shift();
  };

  const computeGeo = () => {
    const isCompact = width < 650;
    const topReserve = isCompact ? 90 : 108;
    const bottomReserve = isCompact ? 188 : 160;
    const usableW = width - (isCompact ? 30 : 100);
    const usableH = height - topReserve - bottomReserve;
    const tw = clamp(Math.min(usableW / 6.4, usableH / 4.05), 38, 128);
    const th = tw * 0.5;
    const centerX = width / 2;
    const boardCenterY = topReserve + usableH * 0.53;
    const originX = centerX - ((COLS - 1) - (ROWS - 1)) * tw / 4;
    const originY = boardCenterY - (COLS + ROWS - 2) * tw / 8;
    geo = { tw, th, originX, originY, centerX, boardCenterY, isCompact };
  };

  const cellCenter = (col, row) => ({
    x: geo.originX + (col - row) * geo.tw / 2,
    y: geo.originY + (col + row) * geo.th / 2,
  });

  const cellPolygon = (col, row) => {
    const c = cellCenter(col, row);
    return [
      [c.x, c.y - geo.th / 2],
      [c.x + geo.tw / 2, c.y],
      [c.x, c.y + geo.th / 2],
      [c.x - geo.tw / 2, c.y],
    ];
  };

  const pointInDiamond = (px, py, col, row) => {
    const c = cellCenter(col, row);
    const dx = Math.abs(px - c.x) / (geo.tw / 2);
    const dy = Math.abs(py - c.y) / (geo.th / 2);
    return dx + dy <= 1;
  };

  const getCellAt = (px, py) => {
    // Tiles always win over item hitboxes so a tall tree or flower can never
    // make the plot behind it impossible to tap.
    for (let row = 0; row < ROWS; row += 1) {
      for (let col = 0; col < COLS; col += 1) {
        if (pointInDiamond(px, py, col, row)) return { col, row };
      }
    }
    // If the tap lands outside the grid, allow selecting the upper body of a
    // tall item (tree canopy, lantern, slide...) so it can still be erased or
    // replaced from its silhouette.
    for (const item of layout.values()) {
      const c = cellCenter(item.col, item.row);
      const height = geo.tw * (item.key === "tree" ? 2.45 : item.key === "slide" || item.key === "swing" ? 1.95 : item.key === "lantern" ? 2.1 : 1.2);
      if (px > c.x - geo.tw * 0.4 && px < c.x + geo.tw * 0.4 && py > c.y - height && py < c.y - geo.tw * 0.16) {
        return { col: item.col, row: item.row };
      }
    }
    return null;
  };

  const addSparkles = (x, y, color) => {
    for (let i = 0; i < 22; i += 1) {
      const angle = rand(-Math.PI, 0);
      const speed = rand(30, 170);
      const maxLife = rand(0.45, 0.95);
      sparkles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: maxLife,
        maxLife,
        size: rand(1.5, 4),
        color: Math.random() < 0.45 ? "#fff2ac" : color,
      });
    }
  };

  const renderBackground = () => {
    if (!width || !height) return;
    bgCanvas = document.createElement("canvas");
    bgCanvas.width = Math.floor(width * dpr);
    bgCanvas.height = Math.floor(height * dpr);
    const bctx = bgCanvas.getContext("2d");
    bctx.scale(dpr, dpr);
    const t = 0;

    // Sky.
    const sky = bctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, "#98b8ea");
    sky.addColorStop(0.34, "#c3a9e9");
    sky.addColorStop(0.62, "#ffd3ca");
    sky.addColorStop(1, "#ffe9c4");
    bctx.fillStyle = sky;
    bctx.fillRect(0, 0, width, height);

    // Sun.
    const sunX = width * 0.82;
    const sunY = height * 0.14;
    const sunR = Math.min(width, height) * 0.065;
    const sunGlow = bctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, sunR * 4);
    sunGlow.addColorStop(0, "rgba(255,247,196,.95)");
    sunGlow.addColorStop(0.28, "rgba(255,226,164,.45)");
    sunGlow.addColorStop(1, "rgba(255,226,164,0)");
    bctx.fillStyle = sunGlow;
    bctx.fillRect(0, 0, width, height);
    bctx.fillStyle = "#fff2b2";
    bctx.beginPath();
    bctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    bctx.fill();

    // Clouds.
    const cloud = (x, y, scale, alpha) => {
      bctx.save();
      bctx.translate(x, y);
      bctx.scale(scale, scale);
      bctx.globalAlpha = alpha;
      bctx.fillStyle = "#fff6f1";
      bctx.beginPath();
      bctx.ellipse(-40, 0, 54, 18, 0, 0, Math.PI * 2);
      bctx.ellipse(2, -15, 46, 28, 0, 0, Math.PI * 2);
      bctx.ellipse(48, 0, 58, 19, 0, 0, Math.PI * 2);
      bctx.fill();
      bctx.restore();
    };
    cloud(width * 0.2, height * 0.15, 1, 0.6);
    cloud(width * 0.66, height * 0.08, 0.7, 0.35);
    cloud(width * 0.94, height * 0.26, 0.7, 0.32);

    // Distant hills.
    const hillY = height * 0.55;
    bctx.fillStyle = "#a8d9b1";
    bctx.beginPath();
    bctx.moveTo(0, hillY);
    bctx.bezierCurveTo(width * 0.15, hillY - 55, width * 0.32, hillY + 4, width * 0.48, hillY - 20);
    bctx.bezierCurveTo(width * 0.66, hillY - 48, width * 0.78, hillY + 2, width, hillY - 34);
    bctx.lineTo(width, height);
    bctx.lineTo(0, height);
    bctx.closePath();
    bctx.fill();
    bctx.fillStyle = "#8bc8a2";
    bctx.beginPath();
    bctx.moveTo(0, hillY + 32);
    bctx.bezierCurveTo(width * 0.24, hillY - 8, width * 0.42, hillY + 45, width * 0.6, hillY + 20);
    bctx.bezierCurveTo(width * 0.75, hillY, width * 0.9, hillY + 34, width, hillY + 22);
    bctx.lineTo(width, height);
    bctx.lineTo(0, height);
    bctx.closePath();
    bctx.fill();

    // Background trees and mushrooms.
    const treeBackdrop = (x, y, scale, canopyColor, trunkColor) => {
      bctx.save();
      bctx.translate(x, y);
      bctx.scale(scale, scale);
      bctx.strokeStyle = trunkColor;
      bctx.lineWidth = 7;
      bctx.lineCap = "round";
      bctx.beginPath();
      bctx.moveTo(0, 0);
      bctx.quadraticCurveTo(-8, -90, 0, -160);
      bctx.stroke();
      bctx.fillStyle = canopyColor;
      bctx.beginPath();
      bctx.arc(0, -208, 55, 0, Math.PI * 2);
      bctx.arc(-42, -179, 37, 0, Math.PI * 2);
      bctx.arc(43, -185, 42, 0, Math.PI * 2);
      bctx.fill();
      bctx.restore();
    };
    treeBackdrop(width * 0.08, height * 0.57, 0.82, "#b8ddb1", "#a17f6b");
    treeBackdrop(width * 0.94, height * 0.53, 0.95, "#e8b6d2", "#a78473");
    // Distant mushrooms.
    const decoMushroom = (x, y, scale, capColor) => {
      bctx.save();
      bctx.translate(x, y);
      bctx.scale(scale, scale);
      bctx.fillStyle = "#fff0d4";
      bctx.beginPath();
      bctx.roundRect(-12, -50, 24, 52, 10);
      bctx.fill();
      bctx.fillStyle = capColor;
      bctx.beginPath();
      bctx.ellipse(0, -53, 44, 25, 0, Math.PI, 0);
      bctx.fill();
      bctx.fillStyle = "rgba(255,248,230,.65)";
      bctx.beginPath();
      bctx.arc(-15, -59, 5, 0, Math.PI * 2);
      bctx.arc(12, -57, 4, 0, Math.PI * 2);
      bctx.fill();
      bctx.restore();
    };
    decoMushroom(width * 0.2, height * 0.64, 0.65, "#ff9fa1");
    decoMushroom(width * 0.8, height * 0.62, 0.5, "#b99ce3");

    // Island.
    const board = { x: geo.centerX, y: geo.boardCenterY };
    const boardRX = geo.tw * 4.2;
    const boardRY = geo.tw * 2.35;
    bctx.save();
    // Underside.
    bctx.fillStyle = "#9b7fc7";
    bctx.beginPath();
    bctx.ellipse(board.x, board.y + geo.tw * 0.72, boardRX, boardRY, 0, 0, Math.PI * 2);
    bctx.fill();
    bctx.fillStyle = "#806ab4";
    bctx.beginPath();
    bctx.ellipse(board.x, board.y + geo.tw * 1.22, boardRX * 0.82, boardRY * 0.8, 0, 0, Math.PI * 2);
    bctx.fill();
    // Grass top.
    const grassGrad = bctx.createLinearGradient(0, board.y - boardRY, 0, board.y + boardRY);
    grassGrad.addColorStop(0, "#b7e9b7");
    grassGrad.addColorStop(1, "#84d3a3");
    bctx.fillStyle = grassGrad;
    bctx.beginPath();
    bctx.ellipse(board.x, board.y, boardRX, boardRY, 0, 0, Math.PI * 2);
    bctx.fill();
    bctx.strokeStyle = "rgba(255,246,218,.85)";
    bctx.lineWidth = geo.tw * 0.09;
    bctx.beginPath();
    bctx.ellipse(board.x, board.y, boardRX * 0.99, boardRY * 0.99, 0, 0, Math.PI * 2);
    bctx.stroke();

    // Tiny meadow blooms around the garden rim.
    for (let i = 0; i < 22; i += 1) {
      const angle = -0.2 + seeded(31, i) * (Math.PI + 0.4);
      const x = board.x + Math.cos(angle) * boardRX * (0.72 + seeded(32, i) * 0.2);
      const y = board.y + Math.sin(angle) * boardRY * (0.7 + seeded(33, i) * 0.24);
      const size = 2.2 + seeded(34, i) * 3.2;
      bctx.save();
      bctx.globalAlpha = 0.3 + seeded(35, i) * 0.32;
      bctx.fillStyle = i % 4 === 0 ? "#fff3bc" : i % 4 === 1 ? "#ffd1e5" : i % 4 === 2 ? "#d2c3f7" : "#fff9e8";
      for (let p = 0; p < 5; p += 1) {
        const a = (p / 5) * Math.PI * 2;
        bctx.beginPath();
        bctx.arc(x + Math.cos(a) * size, y + Math.sin(a) * size, size * 0.7, 0, Math.PI * 2);
        bctx.fill();
      }
      bctx.fillStyle = "rgba(255,224,112,.8)";
      bctx.beginPath();
      bctx.arc(x, y, size * 0.6, 0, Math.PI * 2);
      bctx.fill();
      bctx.restore();
    }

    // Grass texture.
    for (let i = 0; i < 30; i += 1) {
      const a = seeded(71, i) * Math.PI * 2;
      const rr = Math.sqrt(seeded(73, i + 3));
      const x = board.x + Math.cos(a) * rr * boardRX * 0.88;
      const y = board.y + Math.sin(a) * rr * boardRY * 0.8;
      bctx.strokeStyle = i % 2 ? "rgba(65,153,108,.25)" : "rgba(255,255,255,.17)";
      bctx.lineWidth = 2;
      bctx.beginPath();
      bctx.moveTo(x, y + 4);
      bctx.quadraticCurveTo(x + 3, y - 3, x + 6, y - 10);
      bctx.stroke();
    }
    // Path / front little stones.
    for (let i = 0; i < 5; i += 1) {
      const x = board.x + geo.tw * (0.1 + (i - 2) * 0.12);
      const y = board.y + boardRY * 0.83 + i * geo.tw * 0.1;
      bctx.fillStyle = "rgba(255,239,211,.55)";
      bctx.beginPath();
      bctx.ellipse(x, y, geo.tw * 0.2, geo.tw * 0.07, 0.2, 0, Math.PI * 2);
      bctx.fill();
    }

    // Tiles.
    for (let row = 0; row < ROWS; row += 1) {
      for (let col = 0; col < COLS; col += 1) {
        const poly = cellPolygon(col, row);
        bctx.beginPath();
        poly.forEach(([x, y], i) => (i === 0 ? bctx.moveTo(x, y) : bctx.lineTo(x, y)));
        bctx.closePath();
        const tileTone = (row + col) % 2 === 0 ? "rgba(255,255,255,.17)" : "rgba(47,135,93,.1)";
        bctx.fillStyle = tileTone;
        bctx.fill();
        bctx.strokeStyle = "rgba(255,255,255,.38)";
        bctx.lineWidth = 1.1;
        bctx.stroke();
      }
    }

    // Little sign at the front-left (skipped in portrait where edge space is tight).
    if (!geo.isCompact) {
      const sgX = board.x - boardRX * 0.92;
      const sgY = board.y + boardRY * 0.7;
      bctx.save();
      bctx.translate(sgX, sgY);
      bctx.rotate(-0.05);
      bctx.fillStyle = "#b68c6e";
      bctx.fillRect(8, -20, 6, 53);
      bctx.fillStyle = "#fff1cd";
      bctx.strokeStyle = "#d8a676";
      bctx.lineWidth = 2;
      bctx.beginPath();
      bctx.roundRect(-38, -56, 94, 43, 9);
      bctx.fill();
      bctx.stroke();
      bctx.fillStyle = "#8f694e";
      bctx.font = `700 ${Math.max(10, geo.tw * 0.16)}px 'Yuanti SC', 'PingFang SC', sans-serif`;
      bctx.textAlign = "center";
      bctx.fillText("莉莉兰小花园", 9, -29);
      bctx.restore();
    }

    // Foreground grass tufts.
    for (let i = 0; i < 16; i += 1) {
      const x = (i / 15) * width + (seeded(8, i) - 0.5) * 30;
      const y = height - 4 + seeded(9, i) * 8;
      bctx.strokeStyle = i % 2 ? "rgba(72,140,100,.4)" : "rgba(90,165,112,.28)";
      bctx.lineWidth = 2;
      bctx.beginPath();
      bctx.moveTo(x, y);
      bctx.quadraticCurveTo(x + 4, y - 22, x + (seeded(10, i) - 0.5) * 22, y - 35);
      bctx.stroke();
    }
    bctx.restore();
  };

  const drawHover = (time) => {
    if (!hoverCell) return;
    const poly = cellPolygon(hoverCell.col, hoverCell.row);
    const occupied = layout.get(`${hoverCell.col},${hoverCell.row}`);
    ctx.save();
    ctx.beginPath();
    poly.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    ctx.strokeStyle = eraser ? "rgba(255,137,158,.95)" : "rgba(255,247,203,.95)";
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 6]);
    ctx.stroke();
    ctx.fillStyle = eraser ? "rgba(255,117,144,.2)" : "rgba(255,249,216,.17)";
    ctx.fill();
    ctx.restore();
    if (!eraser && !occupied) {
      const p = cellCenter(hoverCell.col, hoverCell.row);
      drawGardenItem(ctx, { key: selectedItem, seed: 3.1, variant: 1 }, p.x, p.y, geo.tw, time, 0.45);
    } else if (eraser && occupied) {
      const p = cellCenter(hoverCell.col, hoverCell.row);
      ctx.save();
      ctx.strokeStyle = "rgba(255,120,144,.8)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, geo.tw * 0.32, 0, Math.PI * 2);
      ctx.moveTo(p.x - geo.tw * 0.18, p.y - geo.tw * 0.18);
      ctx.lineTo(p.x + geo.tw * 0.18, p.y + geo.tw * 0.18);
      ctx.stroke();
      ctx.restore();
    }
  };

  const drawAmbient = (time) => {
    // Pollen / sparkles.
    const count = geo.isCompact ? 16 : 28;
    for (let i = 0; i < count; i += 1) {
      const phase = seeded(22, i) * Math.PI * 2;
      const baseX = seeded(23, i) * width;
      const baseY = height * 0.16 + seeded(24, i) * height * 0.6;
      const x = baseX + Math.sin(time * 0.2 + phase) * 18;
      const y = baseY + Math.cos(time * 0.16 + phase) * 13;
      const alpha = 0.15 + Math.abs(Math.sin(time * 0.7 + phase)) * 0.45;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = i % 3 === 0 ? "#ffde8e" : i % 3 === 1 ? "#ffd4ea" : "#fff8d4";
      ctx.beginPath();
      ctx.arc(x, y, 1.2 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Two lazy butterflies in front.
    const butterfly = (bx, by, scale, colorA, colorB, phase) => {
      const flap = Math.sin(time * 7 + phase) * 0.5;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(Math.sin(time * 0.7 + phase) * 0.15);
      ctx.scale(scale, scale);
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = colorA;
      ctx.beginPath();
      ctx.ellipse(-11, 0, 12, 7, -0.4 - flap * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = colorB;
      ctx.beginPath();
      ctx.ellipse(11, 0, 12, 7, 0.4 + flap * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#5f4b79";
      ctx.beginPath();
      ctx.ellipse(0, 0, 2, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    butterfly(width * 0.16 + Math.sin(time * 0.18) * 35, height * 0.28 + Math.cos(time * 0.22) * 20, 1, "#ffb5ce", "#c6b1f0", 0.2);
    butterfly(width * 0.84 + Math.cos(time * 0.15) * 28, height * 0.35 + Math.sin(time * 0.2) * 24, 0.8, "#ffe08a", "#ffc4a3", 1.6);

    // Sparkle particles from placing items.
    for (const p of sparkles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  const renderFrame = (time) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (bgCanvas) ctx.drawImage(bgCanvas, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Soft drop shadows under placed items and sort by depth.
    const placed = Array.from(layout.values()).sort((a, b) => (a.row + a.col) - (b.row + b.col) || a.col - b.col);
    placed.forEach((item) => {
      const c = cellCenter(item.col, item.row);
      drawGardenItem(ctx, item, c.x, c.y, geo.tw, time);
    });

    drawHover(time);
    drawAmbient(time);
  };

  const loop = (now) => {
    if (disposed || ended) return;
    const dt = Math.min(0.033, (now - lastTime) / 1000 || 0.016);
    lastTime = now;
    // Under Reduce Motion the garden stays still (butterflies, pollen and
    // plant sway all use sceneTime); only brief placement sparkles fade out.
    if (!reducedMotion) sceneTime += dt;
    for (const p of sparkles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 120 * dt;
    }
    sparkles = sparkles.filter((p) => p.life > 0);
    renderFrame(sceneTime);
    raf = requestAnimationFrame(loop);
  };

  const resize = () => {
    width = Math.max(300, game.clientWidth);
    height = Math.max(300, game.clientHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    computeGeo();
    renderBackground();
    renderFrame(sceneTime);
  };

  const setSelected = (key) => {
    selectedItem = key;
    eraser = false;
    items.forEach((button) => {
      const active = button.dataset.item === key;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    eraserButton.classList.remove("is-active");
    eraserButton.setAttribute("aria-pressed", "false");
    api.audio.playSfx("tap");
    if (countEl.textContent === "0") coach.classList.remove("is-hidden");
  };

  const setEraser = () => {
    eraser = true;
    items.forEach((button) => {
      button.classList.remove("is-active");
      button.setAttribute("aria-pressed", "false");
    });
    eraserButton.classList.add("is-active");
    eraserButton.setAttribute("aria-pressed", "true");
    api.audio.playSfx("tap");
  };

  const placeAt = (col, row) => {
    if (ended) return;
    const key = `${col},${row}`;
    const existing = layout.get(key);
    if (eraser) {
      if (!existing) {
        api.audio.playSfx("wrong");
        toast("这块草地空空的，没有可以铲掉的宝贝哦", { icon: "🌱" });
        return;
      }
      pushUndo();
      layout.delete(key);
      const c = cellCenter(col, row);
      addSparkles(c.x, c.y, "#b8f0ca");
      api.audio.playSfx("undo");
      persist();
      syncCount();
      return;
    }
    const itemDef = itemByKey(selectedItem);
    if (!itemDef) return;
    pushUndo();
    const c = cellCenter(col, row);
    const item = { key: selectedItem, col, row, seed: rand(0, 10) };
    layout.set(key, item);
    persist();
    syncCount();
    api.audio.playSfx(existing ? "pop" : "place");
    addSparkles(c.x, c.y, itemDef.color);
    lastPlacement = { x: c.x, y: c.y };
    const rect = canvas.getBoundingClientRect();
    floatingText(rect.left + c.x, rect.top + c.y - geo.tw * 0.7, existing ? "换新啦" : "种下啦", "#fff1b0");
    coach.classList.add("is-hidden");

    const count = layout.size;
    if (!placedMilestone && count >= 5) {
      placedMilestone = count;
      toast("花园越来越热闹啦！还可以继续种哦", { icon: "🌼" });
    } else if (count === 1) {
      toast("第一个宝贝种好啦！", { icon: "🌱" });
    } else if (count === 10) {
      toast("哇，已经有 10 个宝贝了！", { icon: "✨" });
    }
  };

  const onCanvasClick = (event) => {
    if (ended) return;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const cell = getCellAt(x, y);
    if (!cell) return;
    hoverCell = cell;
    placeAt(cell.col, cell.row);
  };

  const onCanvasMove = (event) => {
    if (event.pointerType === "touch") return;
    const rect = canvas.getBoundingClientRect();
    hoverCell = getCellAt(event.clientX - rect.left, event.clientY - rect.top);
    canvas.style.cursor = hoverCell ? (eraser ? "not-allowed" : "pointer") : "crosshair";
  };

  const onCanvasLeave = () => {
    hoverCell = null;
    canvas.style.cursor = "crosshair";
  };

  const undo = () => {
    if (ended) return;
    if (!undoStack.length) {
      toast("还没有可以撤销的步骤哦", { icon: "↩" });
      return;
    }
    const previous = undoStack.pop();
    loadLayoutIntoMap(previous);
    persist();
    syncCount();
    api.audio.playSfx("undo");
    pulseElement(undoButton);
  };

  const clearGarden = () => {
    if (ended) return;
    if (!layout.size) {
      toast("花园里还没有宝贝呢", { icon: "🌱" });
      return;
    }
    if (!clearArmed) {
      clearArmed = true;
      clearButton.classList.add("is-armed");
      toast("再点一次，就把所有宝贝收起来哦", { icon: "🧺" });
      clearTimer = window.setTimeout(() => {
        clearArmed = false;
        clearButton.classList.remove("is-armed");
      }, 3200);
      return;
    }
    pushUndo();
    layout.clear();
    persist();
    syncCount();
    clearArmed = false;
    clearButton.classList.remove("is-armed");
    window.clearTimeout(clearTimer);
    api.audio.playSfx("whoosh");
    toast("草地变得干干净净，可以重新布置啦", { icon: "🌿" });
  };

  const finish = () => {
    if (ended) return;
    if (layout.size < 4) {
      toast("再多放几个宝贝，花园才更热闹哦！", { icon: "🌷" });
      pulseElement(finishButton);
      return;
    }
    ended = true;
    cancelAnimationFrame(raf);
    const preview = makeThumbnail(canvas, 440, 300);
    api.audio.playSfx("success");
    const rect = canvas.getBoundingClientRect();
    burst(rect.left + rect.width / 2, rect.top + rect.height * 0.35, {
      count: 40,
      spread: 260,
      emojis: ["🌸", "🍄", "✨", "🦋"],
      duration: 1400,
    });
    api.finish({
      stars: 3,
      title: "你的小花园完成啦！",
      message: "花朵、蘑菇屋和虫虫朋友都住进来了。闪闪说，这是莉莉兰最特别的一座花园。",
      stat: `种下 ${layout.size} 个宝贝 · 花园变得亮晶晶`,
      previewImage: preview,
      gameId: "build",
    });
  };

  items.forEach((button) => button.addEventListener("click", () => setSelected(button.dataset.item)));
  eraserButton.addEventListener("click", setEraser);
  undoButton.addEventListener("click", undo);
  clearButton.addEventListener("click", clearGarden);
  finishButton.addEventListener("click", finish);
  canvas.addEventListener("click", onCanvasClick);
  canvas.addEventListener("pointermove", onCanvasMove);
  canvas.addEventListener("pointerleave", onCanvasLeave);
  resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(game);

  syncCount();
  resize();
  lastTime = performance.now();
  raf = requestAnimationFrame(loop);

  return () => {
    disposed = true;
    ended = true;
    cancelAnimationFrame(raf);
    window.clearTimeout(clearTimer);
    resizeObserver?.disconnect();
    canvas.removeEventListener("click", onCanvasClick);
    canvas.removeEventListener("pointermove", onCanvasMove);
    canvas.removeEventListener("pointerleave", onCanvasLeave);
    undoButton.removeEventListener("click", undo);
    clearButton.removeEventListener("click", clearGarden);
    finishButton.removeEventListener("click", finish);
    eraserButton.removeEventListener("click", setEraser);
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
    if (bgCanvas) {
      bgCanvas.width = 0;
      bgCanvas.height = 0;
      bgCanvas = null;
    }
  };
}
