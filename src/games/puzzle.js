import { shuffle, drawSparkle, drawStar, isReducedMotion } from "../core/utils.js";
import { burst, confettiRain, toast } from "../core/fx.js";
import { makeThumbnail } from "../core/art.js";

function createArtwork() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d");
  let seed = 8291;
  const random = () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rnd = (min, max) => min + random() * (max - min);
  const ellipse = (x, y, rx, ry, fill, stroke = null, lw = 1, alpha = 1) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.stroke();
    }
    ctx.restore();
  };
  const path = (points, fill, stroke = null, lw = 1, alpha = 1) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.stroke();
    }
    ctx.restore();
  };
  const star = (x, y, outer, fill, rotate = 0, inner = outer * 0.42) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotate);
    drawStar(ctx, 0, 0, outer, inner, 5, -Math.PI / 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();
  };
  const sparkle = (x, y, size, color, alpha = 1) => {
    drawSparkle(ctx, x, y, size, color, alpha);
  };
  const softGlow = (x, y, radius, color, alpha = 1) => {
    const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
    grad.addColorStop(0, color);
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // Sky.
  const sky = ctx.createLinearGradient(0, 0, 0, 1024);
  sky.addColorStop(0, "#7389dd");
  sky.addColorStop(0.28, "#a58ee0");
  sky.addColorStop(0.6, "#efb3d4");
  sky.addColorStop(0.82, "#ffd8b4");
  sky.addColorStop(1, "#ffedc8");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1024, 1024);

  // Sun and halo.
  softGlow(780, 218, 250, "rgba(255,244,175,.9)");
  ctx.save();
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = "#fff1b0";
  ctx.beginPath();
  ctx.arc(780, 218, 90, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.34;
  ctx.fillStyle = "#fff8d8";
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(780 + Math.cos(a) * 145, 218 + Math.sin(a) * 145, 24, 8, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Stars.
  for (let i = 0; i < 28; i += 1) {
    const x = rnd(30, 994);
    const y = rnd(25, 380);
    const s = rnd(2, 6);
    sparkle(x, y, s, i % 3 === 0 ? "#fff4b8" : "#fffaf0", rnd(0.45, 0.85));
  }

  // Soft clouds.
  const cloud = (x, y, scale, alpha = 0.7) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#fff7f1";
    ctx.beginPath();
    ctx.ellipse(-60, 0, 80, 28, 0, 0, Math.PI * 2);
    ctx.ellipse(-8, -17, 62, 39, 0, 0, Math.PI * 2);
    ctx.ellipse(55, -4, 74, 30, 0, 0, Math.PI * 2);
    ctx.ellipse(20, 16, 100, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  cloud(170, 260, 0.95, 0.55);
  cloud(860, 410, 0.72, 0.42);
  cloud(410, 180, 0.6, 0.28);

  // Rainbow behind everything.
  const rainbowColors = ["#ff8f9e", "#ffb876", "#ffdc78", "#99dfaa", "#8ed1e8", "#bda5f0"];
  ctx.save();
  ctx.lineCap = "round";
  ctx.globalAlpha = 0.55;
  rainbowColors.forEach((color, i) => {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 22;
    ctx.arc(455, 590, 400 - i * 23, Math.PI * 1.05, Math.PI * 1.72);
    ctx.stroke();
  });
  ctx.restore();

  // Distant hills.
  ctx.save();
  ctx.fillStyle = "#81c8a5";
  ctx.beginPath();
  ctx.moveTo(-30, 660);
  ctx.bezierCurveTo(150, 530, 250, 620, 420, 585);
  ctx.bezierCurveTo(590, 550, 710, 625, 860, 590);
  ctx.bezierCurveTo(950, 570, 1010, 590, 1060, 620);
  ctx.lineTo(1060, 900);
  ctx.lineTo(-30, 900);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#a4dcb1";
  ctx.beginPath();
  ctx.moveTo(-20, 730);
  ctx.bezierCurveTo(180, 630, 380, 725, 550, 660);
  ctx.bezierCurveTo(720, 598, 900, 700, 1045, 655);
  ctx.lineTo(1045, 980);
  ctx.lineTo(-20, 980);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#b8e7ba";
  ctx.beginPath();
  ctx.moveTo(-30, 840);
  ctx.bezierCurveTo(170, 760, 340, 820, 520, 780);
  ctx.bezierCurveTo(700, 740, 860, 800, 1050, 755);
  ctx.lineTo(1050, 1040);
  ctx.lineTo(-30, 1040);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Winding path.
  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = "#ffe6b9";
  ctx.beginPath();
  ctx.moveTo(380, 1024);
  ctx.bezierCurveTo(430, 900, 610, 860, 540, 760);
  ctx.bezierCurveTo(510, 720, 530, 690, 580, 660);
  ctx.bezierCurveTo(640, 700, 630, 770, 690, 825);
  ctx.bezierCurveTo(760, 890, 760, 980, 720, 1024);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Giant left mushroom.
  const drawMushroom = (x, y, scale, capColor, spotColor, stemColor) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ellipse(0, 125, 100, 24, "rgba(78,50,83,.16)");
    ctx.fillStyle = stemColor;
    ctx.beginPath();
    ctx.moveTo(-45, 100);
    ctx.bezierCurveTo(-50, 35, -35, 10, -22, 10);
    ctx.lineTo(22, 10);
    ctx.bezierCurveTo(38, 16, 50, 48, 44, 100);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(187,137,102,.35)";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = capColor;
    ctx.beginPath();
    ctx.ellipse(0, 20, 134, 78, 0, Math.PI, 0);
    ctx.bezierCurveTo(94, 70, 44, 79, 0, 79);
    ctx.bezierCurveTo(-48, 79, -100, 70, -134, 20);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = "#fff6e9";
    ctx.beginPath();
    ctx.ellipse(-52, -18, 24, 16, -0.4, 0, Math.PI * 2);
    ctx.ellipse(45, 2, 32, 20, 0.3, 0, Math.PI * 2);
    ctx.ellipse(93, -28, 16, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = spotColor;
    for (const [sx, sy, r] of [[-92, -2, 10], [-60, 29, 7], [5, 40, 9], [65, 24, 8], [96, 3, 6]]) {
      ctx.beginPath();
      ctx.ellipse(sx, sy, r, r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };
  drawMushroom(140, 720, 1.0, "#ff8f8f", "#fff5e2", "#ffebd2");
  drawMushroom(900, 750, 0.66, "#b39ae8", "#fff5e2", "#ffeed7");

  // Grass tufts.
  ctx.save();
  ctx.strokeStyle = "#6cb889";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  for (let i = 0; i < 32; i += 1) {
    const x = rnd(20, 1004);
    const y = rnd(730, 1008);
    const h = rnd(15, 42);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + rnd(-12, 12), y - h * 0.6, x + rnd(-18, 18), y - h);
    ctx.stroke();
  }
  ctx.restore();

  // Central halo.
  softGlow(530, 560, 280, "rgba(255,248,205,.52)", 0.8);
  ctx.save();
  ctx.strokeStyle = "rgba(255,247,204,.55)";
  ctx.lineWidth = 4;
  ctx.setLineDash([2, 18]);
  ctx.beginPath();
  ctx.arc(530, 600, 262, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Big leaf seat.
  ctx.save();
  ctx.translate(528, 792);
  ctx.rotate(-0.04);
  ctx.fillStyle = "#62bd88";
  ctx.beginPath();
  ctx.ellipse(0, 0, 210, 58, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#83d39d";
  ctx.beginPath();
  ctx.ellipse(-20, -11, 188, 38, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(50,125,84,.35)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-160, -10);
  ctx.quadraticCurveTo(0, -35, 160, -8);
  ctx.stroke();
  ctx.restore();

  // Mascot 闪闪.
  const drawMascot = () => {
    const cx = 528;
    const cy = 582;
    // Glow.
    softGlow(cx, cy + 120, 150, "rgba(255,230,135,.9)", 0.8);
    // Wings.
    ctx.save();
    ctx.translate(cx, cy + 30);
    ctx.globalAlpha = 0.86;
    const wingGradient = ctx.createLinearGradient(-120, -100, 120, 100);
    wingGradient.addColorStop(0, "rgba(236,255,255,.92)");
    wingGradient.addColorStop(1, "rgba(177,231,255,.6)");
    ctx.fillStyle = wingGradient;
    ctx.strokeStyle = "rgba(255,255,255,.9)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(-106, -35, 74, 118, -0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(106, -35, 74, 118, 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    // Abdomen.
    ctx.save();
    ctx.shadowColor = "#ffcf52";
    ctx.shadowBlur = 40;
    ctx.fillStyle = "#ffdd72";
    ctx.beginPath();
    ctx.ellipse(cx, cy + 132, 72, 62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff1a0";
    ctx.beginPath();
    ctx.ellipse(cx - 16, cy + 112, 39, 30, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Body.
    ctx.fillStyle = "#ad8ee8";
    ctx.strokeStyle = "#8b6bce";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 22, 98, 130, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#d4c0ff";
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.ellipse(cx - 30, cy + 4, 40, 70, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Arms.
    ctx.strokeStyle = "#9a7cda";
    ctx.lineWidth = 22;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx - 82, cy + 30);
    ctx.quadraticCurveTo(cx - 135, cy - 20, cx - 118, cy - 66);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + 82, cy + 30);
    ctx.quadraticCurveTo(cx + 135, cy - 20, cx + 118, cy - 66);
    ctx.stroke();
    // Head.
    ctx.fillStyle = "#c4aaf3";
    ctx.strokeStyle = "#8b6bce";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 92, 112, 104, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Antennae.
    ctx.strokeStyle = "#8264c5";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx - 52, cy - 176);
    ctx.quadraticCurveTo(cx - 99, cy - 222, cx - 128, cy - 240);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + 52, cy - 176);
    ctx.quadraticCurveTo(cx + 99, cy - 222, cx + 128, cy - 240);
    ctx.stroke();
    star(cx - 128, cy - 242, 21, "#ffdd77", -0.2);
    star(cx + 128, cy - 242, 21, "#ffdd77", 0.2);
    // Eyes.
    for (const side of [-1, 1]) {
      ctx.fillStyle = "#fffdf3";
      ctx.beginPath();
      ctx.ellipse(cx + side * 43, cy - 105, 32, 39, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#3c2b50";
      ctx.beginPath();
      ctx.arc(cx + side * 40, cy - 102, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(cx + side * 44, cy - 108, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Cheeks.
    ellipse(cx - 79, cy - 64, 22, 13, "rgba(255,151,177,.54)");
    ellipse(cx + 79, cy - 64, 22, 13, "rgba(255,151,177,.54)");
    // Smile.
    ctx.strokeStyle = "#5b3d68";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(cx, cy - 67, 22, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    // Belly star.
    star(cx, cy + 57, 31, "#ffea9a", 0.12);
    // Little feet.
    ellipse(cx - 54, cy + 157, 28, 16, "#9170d1");
    ellipse(cx + 54, cy + 157, 28, 16, "#9170d1");
  };
  drawMascot();

  // Floating little friends.
  // Butterfly.
  ctx.save();
  ctx.translate(746, 372);
  ctx.rotate(-0.12);
  ctx.fillStyle = "rgba(255,171,211,.95)";
  ctx.beginPath();
  ctx.ellipse(-40, -24, 55, 36, -0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(200,171,247,.96)";
  ctx.beginPath();
  ctx.ellipse(40, -24, 55, 36, 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,201,134,.92)";
  ctx.beginPath();
  ctx.ellipse(-32, 28, 37, 29, 0.4, 0, Math.PI * 2);
  ctx.ellipse(32, 28, 37, 29, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ellipse(0, 10, 9, 42, "#755b98");
  ellipse(0, -30, 14, 13, "#755b98");
  ellipse(-5, -32, 4, 5, "#fff");
  ellipse(5, -32, 4, 5, "#fff");
  ctx.strokeStyle = "#755b98";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-5, -42);
  ctx.quadraticCurveTo(-20, -60, -28, -58);
  ctx.moveTo(5, -42);
  ctx.quadraticCurveTo(20, -60, 28, -58);
  ctx.stroke();
  ctx.restore();

  // Ladybug on mushroom.
  ctx.save();
  ctx.translate(798, 703);
  ctx.rotate(0.16);
  ctx.fillStyle = "#e85a70";
  ctx.beginPath();
  ctx.ellipse(0, 14, 38, 29, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#9d3650";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, -15);
  ctx.lineTo(0, 42);
  ctx.stroke();
  ctx.fillStyle = "#43334c";
  ctx.beginPath();
  ctx.arc(0, -17, 24, 0, Math.PI * 2);
  ctx.fill();
  ellipse(-9, -20, 7, 8, "#fff");
  ellipse(9, -20, 7, 8, "#fff");
  ellipse(-9, -18, 3, 3.5, "#33253b");
  ellipse(9, -18, 3, 3.5, "#33253b");
  for (const [x, y, r] of [[-20, 13, 6], [18, 19, 7], [13, 3, 4]]) ellipse(x, y, r, r * 0.85, "#43334c");
  ctx.restore();

  // Bee.
  ctx.save();
  ctx.translate(272, 400);
  ctx.rotate(-0.22);
  ctx.globalAlpha = 0.55;
  ellipse(-30, -22, 25, 14, "#dff7ff");
  ellipse(28, -25, 26, 15, "#dff7ff");
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#f8c862";
  ctx.beginPath();
  ctx.ellipse(0, 4, 38, 29, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#6b4a42";
  ctx.beginPath();
  ctx.ellipse(-14, 2, 5, 26, -0.2, 0, Math.PI * 2);
  ctx.ellipse(12, 2, 5, 25, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ellipse(-12, -19, 8, 9, "#fff");
  ellipse(12, -19, 8, 9, "#fff");
  ellipse(-12, -18, 3, 3.5, "#3b2a40");
  ellipse(12, -18, 3, 3.5, "#3b2a40");
  ctx.restore();

  // Snail.
  ctx.save();
  ctx.translate(294, 804);
  ctx.globalAlpha = 0.9;
  ellipse(55, 30, 92, 23, "#f5ddbd");
  ctx.fillStyle = "#eba35e";
  ctx.beginPath();
  ctx.arc(-4, -4, 55, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#c67a3f";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(-3, -4, 30, 0.1, Math.PI * 1.7);
  ctx.stroke();
  ctx.strokeStyle = "#f5ddbd";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(68, 24);
  ctx.quadraticCurveTo(100, 10, 105, -14);
  ctx.stroke();
  ellipse(106, -22, 7, 7, "#4b3754");
  ellipse(95, -12, 7, 7, "#4b3754");
  ctx.restore();

  // Foreground flowers.
  const flower = (x, y, scale, color, center = "#ffda67") => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.strokeStyle = "#4e9b77";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-8, 60, 4, 130);
    ctx.stroke();
    ctx.fillStyle = "#64b987";
    ctx.beginPath();
    ctx.ellipse(-25, 75, 30, 11, -0.5, 0, Math.PI * 2);
    ctx.ellipse(27, 96, 28, 10, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.translate(0, 0);
    ctx.rotate(0.1);
    for (let i = 0; i < 5; i += 1) {
      ctx.rotate((Math.PI * 2) / 5);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(0, -24, 15, 28, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = center;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.3)";
    ctx.beginPath();
    ctx.arc(-5, -5, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  flower(120, 850, 1.55, "#ffb0c7");
  flower(210, 932, 1.05, "#fff0a5", "#f2a45d");
  flower(860, 888, 1.4, "#c6a8ff");
  flower(945, 970, 0.9, "#ffd36f", "#e98973");
  flower(710, 960, 0.85, "#ff9fb6");
  flower(360, 980, 0.72, "#f9ddff");

  // Glitter and fireflies.
  for (let i = 0; i < 22; i += 1) {
    const x = rnd(40, 980);
    const y = rnd(380, 940);
    if (x > 310 && x < 740 && y > 340 && y < 720) continue;
    ctx.save();
    ctx.shadowColor = "#ffe58f";
    ctx.shadowBlur = 18;
    sparkle(x, y, rnd(3, 8), i % 4 === 0 ? "#ffe58f" : "#fff7df", rnd(0.4, 0.9));
    ctx.restore();
  }

  // A tiny sign fixed in the lower-left.
  ctx.save();
  ctx.translate(78, 986);
  ctx.rotate(-0.06);
  ctx.fillStyle = "#b88b6b";
  ctx.fillRect(54, -16, 12, 85);
  ctx.fillStyle = "#fff1cc";
  ctx.strokeStyle = "#d9a56d";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(-40, -65, 150, 62, 16);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#8d6a4b";
  ctx.font = "700 24px 'PingFang SC', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("莉莉兰", 35, -26);
  ctx.restore();

  return { canvas, dataUrl: canvas.toDataURL("image/png") };
}

let artworkCache = null;
function getArtwork() {
  if (!artworkCache) artworkCache = createArtwork();
  return artworkCache;
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60).toString().padStart(2, "0");
  const s = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

function randomPermutation(n) {
  const count = n * n;
  let arr = shuffle(Array.from({ length: count }, (_, i) => i));
  if (arr.every((v, i) => v === i)) arr = shuffle(arr);
  return arr;
}

export function mountPuzzle(stage, api) {
  const art = getArtwork();
  const reducedMotion = isReducedMotion();
  let size = 3;
  let board = randomPermutation(size);
  let selected = null;
  let moves = 0;
  let startAt = Date.now();
  let solved = false;
  let resultTimer = 0;
  let clockTimer = 0;
  let disposed = false;

  stage.innerHTML = `
    <div class="puzzle-game">
      <div class="puzzle-top">
        <div class="puzzle-heading">
          <span class="puzzle-kicker">✦ 彩虹果冻拼图</span>
          <h3>拼出一幅莉莉兰的画</h3>
          <p>点一块拼图，再点另一块，它们就会交换位置。</p>
        </div>
        <div class="puzzle-hud">
          <div class="puzzle-hud-item"><span>还差</span><b class="puzzle-remain">${size * size}</b><i>块</i></div>
          <div class="puzzle-hud-item"><span>步数</span><b class="puzzle-moves">0</b></div>
          <div class="puzzle-hud-item"><span>时间</span><b class="puzzle-time">00:00</b></div>
        </div>
      </div>
      <div class="puzzle-main">
        <div class="puzzle-board-column">
          <div class="puzzle-board-wrap">
            <div class="puzzle-board" role="grid" aria-label="彩虹果冻拼图棋盘"></div>
            <div class="puzzle-solved-badge" aria-hidden="true"><span>✦</span> 拼好啦，真漂亮！</div>
          </div>
          <div class="puzzle-tip">
            <span class="puzzle-tip-icon">✦</span>
            <span>找不到位置？可以点“看看原图”对照一下。</span>
          </div>
        </div>
        <aside class="puzzle-side">
          <div class="puzzle-ref-card">
            <div class="puzzle-ref-head"><span>画儿的原样</span><i>参考图</i></div>
            <img class="puzzle-ref-img" src="${art.dataUrl}" alt="拼图完成后的参考画面：闪闪和虫虫朋友在莉莉兰花园里" draggable="false" />
            <div class="puzzle-ref-shine"></div>
          </div>
          <div class="puzzle-actions">
            <div class="puzzle-sizes" role="group" aria-label="拼图难度">
              <button type="button" data-size="2" class="puzzle-size">2 × 2<small>轻松拼</small></button>
              <button type="button" data-size="3" class="puzzle-size is-active">3 × 3<small>小探险</small></button>
            </div>
            <button type="button" class="puzzle-btn puzzle-peek"><span>👀</span> 看看原图</button>
            <button type="button" class="puzzle-btn puzzle-shuffle"><span>↻</span> 重新打乱</button>
          </div>
          <div class="puzzle-helper">
            <span class="puzzle-helper-stars">✦ ✦ ✦</span>
            <p>拼完整会得到 <b>小星星</b>，每块果冻拼图都会发出“啵”的一声。</p>
          </div>
        </aside>
      </div>
      <div class="puzzle-preview" aria-hidden="true">
        <div class="puzzle-preview-inner">
          <button class="puzzle-preview-close" type="button" aria-label="关闭原图">×</button>
          <img src="${art.dataUrl}" alt="拼图参考图" draggable="false" />
          <p>看仔细，再回去拼一拼吧！</p>
        </div>
      </div>
    </div>
  `;

  const game = stage.querySelector(".puzzle-game");
  const boardEl = stage.querySelector(".puzzle-board");
  const remainEl = stage.querySelector(".puzzle-remain");
  const movesEl = stage.querySelector(".puzzle-moves");
  const timeEl = stage.querySelector(".puzzle-time");
  const solvedBadge = stage.querySelector(".puzzle-solved-badge");
  const preview = stage.querySelector(".puzzle-preview");
  const previewClose = stage.querySelector(".puzzle-preview-close");
  const sizeButtons = Array.from(stage.querySelectorAll(".puzzle-size"));
  const peekButton = stage.querySelector(".puzzle-peek");
  const shuffleButton = stage.querySelector(".puzzle-shuffle");

  const setSolvedClasses = () => {
    boardEl.querySelectorAll(".puzzle-tile").forEach((tile) => {
      const pos = Number(tile.dataset.pos);
      tile.classList.toggle("is-correct", board[pos] === pos);
    });
  };

  const updateHud = () => {
    const wrong = board.reduce((count, v, i) => count + (v === i ? 0 : 1), 0);
    remainEl.textContent = String(wrong);
    movesEl.textContent = String(moves);
    setSolvedClasses();
  };

  const tileVisualStyle = (pos) => {
    const n = size;
    const piece = board[pos];
    const row = Math.floor(piece / n);
    const col = piece % n;
    const bgX = n === 1 ? 0 : (col / (n - 1)) * 100;
    const bgY = n === 1 ? 0 : (row / (n - 1)) * 100;
    return { bgX, bgY, piece };
  };

  const updateTileVisual = (pos) => {
    const tile = boardEl.querySelector(`.puzzle-tile[data-pos="${pos}"]`);
    if (!tile) return;
    const { bgX, bgY, piece } = tileVisualStyle(pos);
    tile.dataset.piece = String(piece);
    tile.style.setProperty("--bg-x", `${bgX}%`);
    tile.style.setProperty("--bg-y", `${bgY}%`);
    tile.style.backgroundSize = `${size * 100}% ${size * 100}%`;
    tile.style.backgroundPosition = `${bgX}% ${bgY}%`;
    tile.setAttribute("aria-label", `第 ${pos + 1} 格拼图`);
  };

  const renderBoard = () => {
    const n = size;
    boardEl.style.setProperty("--n", String(n));
    boardEl.style.setProperty("--puzzle-image", `url("${art.dataUrl}")`);
    boardEl.innerHTML = board
      .map((piece, pos) => {
        const row = Math.floor(piece / n);
        const col = piece % n;
        const bgX = n === 1 ? 0 : (col / (n - 1)) * 100;
        const bgY = n === 1 ? 0 : (row / (n - 1)) * 100;
        return `<button class="puzzle-tile" type="button" data-pos="${pos}" data-piece="${piece}" role="gridcell" aria-label="第 ${pos + 1} 格拼图" style="--bg-x:${bgX}%;--bg-y:${bgY}%;background-size:${n * 100}% ${n * 100}%;background-position:${bgX}% ${bgY}%;">
          <span class="puzzle-tile-shine"></span>
        </button>`;
      })
      .join("");
    updateHud();
    updateTime();
  };

  const updateTime = () => {
    timeEl.textContent = formatTime(Math.max(0, (Date.now() - startAt) / 1000));
  };

  const newRound = (nextSize = size) => {
    if (solved) return;
    size = nextSize;
    selected = null;
    moves = 0;
    startAt = Date.now();
    board = randomPermutation(size);
    renderBoard();
    sizeButtons.forEach((button) => button.classList.toggle("is-active", Number(button.dataset.size) === size));
    api.audio.playSfx("tap");
  };

  const tileAt = (pos) => boardEl.querySelector(`.puzzle-tile[data-pos="${pos}"]`);

  const pulseTile = (tile) => {
    if (!tile) return;
    tile.animate(
      [
        { transform: "scale(1)" },
        { transform: "scale(1.08) rotate(1deg)", offset: 0.4 },
        { transform: "scale(1)" },
      ],
      { duration: 300, easing: "cubic-bezier(.2,.8,.2,1)" },
    );
  };

  const onTileClick = (event) => {
    const tile = event.target.closest(".puzzle-tile");
    if (!tile || solved) return;
    const pos = Number(tile.dataset.pos);
    if (selected === null) {
      selected = pos;
      tile.classList.add("is-selected");
      api.audio.playSfx("tap");
      return;
    }
    if (selected === pos) {
      selected = null;
      tile.classList.remove("is-selected");
      api.audio.note(392, 0.1, { type: "sine", gain: 0.025 });
      return;
    }
    const first = tileAt(selected);
    const firstPos = selected;
    [board[firstPos], board[pos]] = [board[pos], board[firstPos]];
    moves += 1;
    selected = null;
    first?.classList.remove("is-selected");
    updateTileVisual(firstPos);
    updateTileVisual(pos);
    if (!reducedMotion) {
      first?.animate(
        [
          { transform: "scale(1) rotate(0deg)" },
          { transform: "scale(0.92) rotate(-2deg)", offset: 0.5 },
          { transform: "scale(1) rotate(0deg)" },
        ],
        { duration: 310, easing: "cubic-bezier(.2,.8,.2,1)" },
      );
      tile.animate(
        [
          { transform: "scale(1) rotate(0deg)" },
          { transform: "scale(0.92) rotate(2deg)", offset: 0.5 },
          { transform: "scale(1) rotate(0deg)" },
        ],
        { duration: 310, easing: "cubic-bezier(.2,.8,.2,1)" },
      );
    }
    const correctNow = board[firstPos] === firstPos && board[pos] === pos;
    api.audio.playSfx(correctNow ? "sparkle" : "pop");
    if (correctNow) {
      first?.classList.add("is-correct-pulse");
      tile.classList.add("is-correct-pulse");
      window.setTimeout(() => {
        first?.classList.remove("is-correct-pulse");
        tile.classList.remove("is-correct-pulse");
      }, 500);
    }
    updateHud();
    checkSolved();
  };

  const checkSolved = () => {
    if (solved) return;
    if (!board.every((v, i) => v === i)) return;
    solved = true;
    boardEl.classList.add("is-solved");
    game.classList.add("is-solved");
    solvedBadge.classList.add("is-visible");
    api.audio.playSfx("success");
    const rect = boardEl.getBoundingClientRect();
    confettiRain(46);
    burst(rect.left + rect.width / 2, rect.top + rect.height / 2, {
      count: 30,
      spread: 220,
      emojis: ["✦", "🦋", "🌸"],
      duration: 1200,
    });
    const seconds = Math.max(1, Math.round((Date.now() - startAt) / 1000));
    const stars = moves <= size * size * 2 + 2 ? 3 : 2;
    resultTimer = window.setTimeout(() => {
      if (disposed) return;
      api.finish({
        stars,
        title: "画面完整啦！",
        message: "每一块果冻都回到了自己的位置，闪闪把画儿挂在了许愿树上。",
        stat: `${size}×${size} 拼图 · ${moves} 步 · ${formatTime(seconds)}`,
        previewImage: makeThumbnail(art.canvas, 440, 440),
        gameId: "puzzle",
      });
    }, 1300);
  };

  boardEl.addEventListener("click", onTileClick);
  sizeButtons.forEach((button) => {
    button.addEventListener("click", () => {
      if (solved) return;
      const next = Number(button.dataset.size);
      if (next === size && moves > 0) {
        toast("已经是这个难度啦", { icon: "🧩" });
        return;
      }
      newRound(next);
    });
  });

  peekButton.addEventListener("click", () => {
    preview.classList.add("is-open");
    preview.setAttribute("aria-hidden", "false");
    api.audio.playSfx("sparkle");
  });
  previewClose.addEventListener("click", () => {
    preview.classList.remove("is-open");
    preview.setAttribute("aria-hidden", "true");
  });
  preview.addEventListener("click", (event) => {
    if (event.target === preview) {
      preview.classList.remove("is-open");
      preview.setAttribute("aria-hidden", "true");
    }
  });
  shuffleButton.addEventListener("click", () => {
    if (solved) return;
    newRound(size);
    toast("重新打乱啦，再试一次！", { icon: "🧩" });
  });

  const pokeTimer = window.setTimeout(() => {
    if (!solved && !disposed) {
      const firstWrong = board.findIndex((v, i) => v !== i);
      pulseTile(tileAt(Math.max(0, firstWrong)));
    }
  }, 7000);
  clockTimer = window.setInterval(() => {
    if (!solved) updateTime();
  }, 500);

  // Fade in.
  renderBoard();
  requestAnimationFrame(() => game.classList.add("is-ready"));

  return () => {
    disposed = true;
    window.clearTimeout(resultTimer);
    window.clearTimeout(pokeTimer);
    window.clearInterval(clockTimer);
    boardEl.removeEventListener("click", onTileClick);
  };
}
