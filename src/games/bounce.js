import { clamp, rand, isReducedMotion, $ } from "../core/utils.js";
import { burst, floatingText } from "../core/fx.js";

const STAR_SPOTS = [
  [0.5, 0.15],
  [0.24, 0.27],
  [0.76, 0.25],
  [0.13, 0.47],
  [0.87, 0.43],
  [0.46, 0.67],
];

const PEGS = [
  { x: 0.5, y: 0.53, r: 0.052, type: "lily" },
  { x: 0.23, y: 0.6, r: 0.044, type: "lily" },
  { x: 0.78, y: 0.58, r: 0.047, type: "lily" },
  { x: 0.34, y: 0.4, r: 0.034, type: "mushroom" },
  { x: 0.67, y: 0.35, r: 0.037, type: "mushroom" },
  { x: 0.5, y: 0.23, r: 0.024, type: "mini" },
  { x: 0.86, y: 0.47, r: 0.028, type: "mini" },
  { x: 0.14, y: 0.45, r: 0.026, type: "mini" },
];

const STAR_COUNT = STAR_SPOTS.length;
const TOTAL_ATTEMPTS = 6;

function drawStarShape(ctx, x, y, outer, color, rotation = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? outer : outer * 0.43;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

export function mountBounce(stage, api) {
  let width = 0;
  let height = 0;
  let dpr = 1;
  let raf = 0;
  let disposed = false;
  let ended = false;
  let ending = false;
  let lastTime = 0;
  let sceneTime = 0;
  let resizeObserver = null;
  let canvas = null;
  let ctx = null;
  let stars = [];
  let pegs = [];
  let particles = [];
  let rings = [];
  let trail = [];
  let attemptsLeft = TOTAL_ATTEMPTS;
  let autoTarget = null;
  let ball = { active: false, ready: true, x: 0, y: 0, vx: 0, vy: 0, r: 12, launched: false, life: 0, bounces: 0 };
  let aiming = false;
  let aimPointer = { x: 0, y: 0 };
  let pointerId = null;
  let dragStart = null;
  let didDrag = false;
  let coachUsed = false;
  let messageTimer = 0;
  let endTimer = 0;
  const notedPegs = new Map();

  stage.innerHTML = `
    <div class="bounce-game">
      <canvas class="bounce-canvas" aria-label="露珠弹弹乐的池塘游戏画面"></canvas>
      <div class="bounce-top">
        <div class="bounce-heading">
          <span class="bounce-kicker">✦ 露珠弹弹乐</span>
          <h3>拉着露珠，瞄准星星</h3>
          <p>按住露珠往下拉，松手弹出去；轻点一下也能自动发射。</p>
        </div>
        <div class="bounce-hud">
          <div class="bounce-pill bounce-stars-pill">
            <span class="bounce-icon">★</span>
            <span><small>星星</small><b><i class="bounce-stars-found">0</i> / ${STAR_COUNT}</b></span>
          </div>
          <div class="bounce-pill bounce-lives-pill">
            <span class="bounce-drop-icon">●</span>
            <span><small>露珠</small><b class="bounce-lives"></b></span>
          </div>
          <button class="bounce-reset" type="button" aria-label="重新开始露珠弹弹乐">↻</button>
        </div>
      </div>
      <div class="bounce-coach" aria-hidden="true">
        <span class="bounce-coach-hand">☝</span>
        <span>按住往下拉，或轻点一下露珠～</span>
      </div>
      <div class="bounce-message" aria-live="polite"></div>
      <div class="bounce-power"><i></i><span>拉得越远，弹得越高</span></div>
    </div>
  `;

  const game = $(".bounce-game", stage);
  const starsFoundEl = $(".bounce-stars-found", stage);
  const livesEl = $(".bounce-lives", stage);
  const resetButton = $(".bounce-reset", stage);
  const coachEl = $(".bounce-coach", stage);
  const messageEl = $(".bounce-message", stage);
  const powerEl = $(".bounce-power", stage);
  const powerFill = $(".bounce-power i", stage);
  canvas = $(".bounce-canvas", stage);
  ctx = canvas.getContext("2d");

  const anchor = () => ({ x: width * 0.5, y: height * 0.79 });

  const updateHud = () => {
    starsFoundEl.textContent = String(STAR_COUNT - stars.filter((star) => star.active).length);
    livesEl.innerHTML = Array.from({ length: TOTAL_ATTEMPTS }, (_, i) => (i < attemptsLeft ? '<i class="on">●</i>' : '<i>○</i>')).join("");
    game.dataset.ballReady = String(ball.ready);
    game.dataset.starsFound = String(STAR_COUNT - stars.filter((star) => star.active).length);
  };

  const resetStars = () => {
    stars = STAR_SPOTS.map(([x, y], i) => ({
      x,
      y,
      active: true,
      phase: rand(0, Math.PI * 2),
      pop: 0,
      id: i,
    }));
  };

  const buildPegs = () => {
    pegs = PEGS.map((peg, i) => ({
      ...peg,
      x: peg.x * width,
      y: peg.y * height,
      r: peg.r * Math.min(width, height) * (1.05 + (i % 2) * 0.05),
      phase: rand(0, Math.PI * 2),
      flash: 0,
    }));
  };

  const spawnBall = () => {
    const a = anchor();
    ball.active = false;
    ball.ready = true;
    ball.launched = false;
    ball.x = a.x;
    ball.y = a.y;
    ball.vx = 0;
    ball.vy = 0;
    ball.life = 0;
    ball.bounces = 0;
    trail = [];
    aiming = false;
    autoTarget = null;
    coachEl.classList.remove("is-hidden");
    updateHud();
    draw(performance.now());
  };

  const resize = () => {
    const oldWidth = width;
    const oldHeight = height;
    width = Math.max(280, game.clientWidth);
    height = Math.max(280, game.clientHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildPegs();
    if (oldWidth && oldHeight && ball.active) {
      ball.x = (ball.x / oldWidth) * width;
      ball.y = (ball.y / oldHeight) * height;
      ball.vx = (ball.vx / oldWidth) * width;
      ball.vy = (ball.vy / oldHeight) * height;
    }
    const a = anchor();
    if (ball.ready) {
      ball.x = a.x;
      ball.y = a.y;
    }
    draw(performance.now());
  };

  const emitBurst = (x, y, color, count = 12, power = 120) => {
    for (let i = 0; i < count; i += 1) {
      const angle = rand(0, Math.PI * 2);
      const speed = rand(power * 0.3, power);
      const maxLife = rand(0.45, 0.9);
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: maxLife,
        maxLife,
        color: Math.random() < 0.32 ? "#fff6c9" : color,
        size: rand(1.8, 4.8),
        gravity: rand(20, 160),
      });
    }
    if (isReducedMotion()) particles = particles.slice(-60);
  };

  const addRing = (x, y, color, maxR, duration = 0.6) => {
    rings.push({ x, y, color, maxR, life: duration, maxLife: duration });
  };

  const showMessage = (text) => {
    messageEl.textContent = text;
    messageEl.classList.remove("is-show");
    requestAnimationFrame(() => messageEl.classList.add("is-show"));
    window.clearTimeout(messageTimer);
    messageTimer = window.setTimeout(() => messageEl.classList.remove("is-show"), 2300);
  };

  const fireBall = (vx, vy, source = "drag") => {
    if (!ball.ready || ended) return;
    if (source !== "auto") autoTarget = null;
    const a = anchor();
    ball.active = true;
    ball.ready = false;
    ball.launched = true;
    ball.vx = vx;
    ball.vy = vy;
    ball.life = 0;
    ball.bounces = 0;
    trail = [];
    attemptsLeft -= 1;
    aiming = false;
    powerEl.classList.remove("is-active");
    coachEl.classList.add("is-hidden");
    coachUsed = true;
    api.audio.playSfx("launch");
    emitBurst(a.x, a.y, source === "auto" ? "#ffe7a6" : "#b8f4ff", 16, 180);
    addRing(a.x, a.y, source === "auto" ? "#ffeab0" : "#bdf4ff", 60, 0.5);
    updateHud();
    if (navigator.vibrate) navigator.vibrate(12);
  };

  const launch = () => {
    if (!ball.ready || ended) return;
    const a = anchor();
    const dx = a.x - aimPointer.x;
    const dy = a.y - aimPointer.y;
    const dist = Math.hypot(dx, dy);
    const maxPull = Math.min(width, height) * 0.36;
    const power = clamp(dist / maxPull, 0, 1);
    if (power < 0.08) {
      aiming = false;
      powerEl.classList.remove("is-active");
      return;
    }
    const maxSpeed = Math.min(height * 2.3, 1380);
    let nx = dx / (dist || 1);
    let ny = dy / (dist || 1);
    // Always give the droplet a little upward lift, even if the drag is sideways.
    if (ny > -0.27) {
      ny = -0.27;
      const norm = Math.hypot(nx, ny) || 1;
      nx /= norm;
      ny /= norm;
    }
    const speed = maxSpeed * (0.42 + power * 0.58);
    fireBall(nx * speed, ny * speed, "drag");
  };

  const autoLaunch = () => {
    if (!ball.ready || ended) return;
    const remaining = stars.filter((star) => star.active);
    if (!remaining.length) return;
    const a = anchor();
    // Choose the lowest remaining star, then aim a graceful arc toward it.
    const target = remaining.reduce((best, star) => (star.y > best.y ? star : best), remaining[0]);
    const sx = target.x * width;
    const sy = target.y * height;
    const dx = sx - a.x;
    const dy = sy - a.y;
    const t = clamp(0.95 + Math.abs(dx) / Math.max(1, width) * 0.4, 0.95, 1.25);
    const gravity = height * 1.28;
    let vx = dx / t;
    let vy = dy / t - 0.5 * gravity * t;
    const maxSpeed = Math.min(height * 2.3, 1380);
    const speed = Math.hypot(vx, vy);
    if (speed > maxSpeed) {
      vx = (vx / speed) * maxSpeed;
      vy = (vy / speed) * maxSpeed;
    }
    if (vy > -height * 0.35) vy = -height * 0.35;
    aiming = false;
    autoTarget = target;
    showMessage("闪闪的魔法瞄准，出发！");
    fireBall(vx, vy, "auto");
  };

  const finish = () => {
    if (ended || ending) return;
    ending = true;
    ended = true;
    const found = STAR_COUNT - stars.filter((star) => star.active).length;
    const starsEarned = found >= STAR_COUNT ? 3 : found >= 4 ? 2 : 1;
    const success = starsEarned === 3;
    api.audio.playSfx(success ? "success" : "sparkle");
    const rect = canvas.getBoundingClientRect();
    if (success) {
      burst(rect.left + rect.width / 2, rect.top + rect.height * 0.35, {
        count: 44,
        spread: 280,
        emojis: ["💧", "✨", "⭐"],
        duration: 1400,
      });
    }
    endTimer = window.setTimeout(() => {
      if (disposed) return;
      api.finish({
        stars: starsEarned,
        title: success ? "星星全收集！" : "露珠飞起来啦！",
        message: success
          ? "每一颗小星星都被露珠轻轻碰了一下，池塘里下起了亮晶晶的星星雨。"
          : "小露珠还会再帮你的，下次试试从旁边弹一弹，能碰到更多星星哦。",
        stat: `找到 ${found} / ${STAR_COUNT} 颗星星 · 用掉 ${TOTAL_ATTEMPTS - attemptsLeft} 颗露珠`,
        gameId: "bounce",
      });
    }, success ? 1100 : 850);
  };

  const completeIfNeeded = () => {
    const remaining = stars.filter((star) => star.active).length;
    if (remaining === 0 && !ending) {
      const a = anchor();
      emitBurst(a.x, a.y, "#ffec9b", 24, 220);
      finish();
      return true;
    }
    return false;
  };

  const loseBall = () => {
    if (!ball.active) return;
    ball.active = false;
    ball.ready = false;
    const x = ball.x;
    const y = Math.min(height - 4, ball.y);
    api.audio.playSfx("splash");
    addRing(x, y, "#d8fbff", 58, 0.7);
    emitBurst(x, y, "#bcefff", 18, 190);
    if (autoTarget && autoTarget.active) {
      const gift = autoTarget;
      autoTarget = null;
      collectStar(gift);
      if (ending) return;
    }
    if (completeIfNeeded()) return;
    if (attemptsLeft <= 0) {
      window.setTimeout(() => {
        if (!disposed && !ended) finish();
      }, 550);
    } else {
      showMessage("没关系，再来一颗小露珠！");
      window.setTimeout(() => {
        if (!disposed && !ended) spawnBall();
      }, 650);
    }
  };

  const collectStar = (star) => {
    if (!star.active) return;
    star.active = false;
    star.pop = 1;
    if (autoTarget === star) autoTarget = null;
    const x = star.x * width;
    const y = star.y * height + Math.sin(sceneTime * 2.2 + star.phase) * 7;
    api.audio.playSfx("star");
    emitBurst(x, y, "#ffe48f", 18, 220);
    addRing(x, y, "#ffe9a2", 44, 0.5);
    const found = STAR_COUNT - stars.filter((s) => s.active).length;
    floatingText(x, y - 16, "+1 星星", "#fff1a6");
    updateHud();
    if (!completeIfNeeded() && found === Math.floor(STAR_COUNT / 2)) {
      showMessage("已经找到一半啦，好亮呀！");
    }
  };

  const update = (dt) => {
    const a = anchor();
    if (ball.active) {
      ball.life += dt;
      const steps = 4;
      for (let s = 0; s < steps; s += 1) {
        const sub = dt / steps;
        ball.vy += height * 1.28 * sub;
        ball.x += ball.vx * sub;
        ball.y += ball.vy * sub;

        // Side walls and ceiling.
        const wallX = Math.max(12, width * 0.035);
        if (ball.x - ball.r < wallX) {
          ball.x = wallX + ball.r;
          ball.vx = Math.abs(ball.vx) * 0.72;
          emitBurst(wallX, ball.y, "#b7e9ff", 5, 70);
        } else if (ball.x + ball.r > width - wallX) {
          ball.x = width - wallX - ball.r;
          ball.vx = -Math.abs(ball.vx) * 0.72;
          emitBurst(width - wallX, ball.y, "#b7e9ff", 5, 70);
        }
        const ceiling = height * 0.08;
        if (ball.y - ball.r < ceiling) {
          ball.y = ceiling + ball.r;
          ball.vy = Math.abs(ball.vy) * 0.7;
        }

        // Pegs.
        for (const peg of pegs) {
          const dx = ball.x - peg.x;
          const dy = ball.y - (peg.y + Math.sin(sceneTime * 1.7 + peg.phase) * 2);
          const minDist = ball.r + peg.r;
          const dist = Math.hypot(dx, dy);
          if (dist >= minDist || dist === 0) continue;
          const lastHit = notedPegs.get(peg) || -1;
          const nx = dx / dist;
          const ny = dy / dist;
          const dot = ball.vx * nx + ball.vy * ny;
          ball.x = peg.x + nx * (minDist + 1);
          ball.y = peg.y + ny * (minDist + 1);
          if (dot < 0) {
            const restitution = peg.type === "mushroom" ? 0.95 : 0.78;
            ball.vx -= (1 + restitution) * dot * nx;
            ball.vy -= (1 + restitution) * dot * ny;
            ball.vx *= 0.985;
            ball.vy *= 0.985;
            const speed = Math.hypot(ball.vx, ball.vy);
            if (speed > 1500) {
              ball.vx *= 1500 / speed;
              ball.vy *= 1500 / speed;
            }
            ball.bounces += 1;
            if (sceneTime - lastHit > 0.12) {
              notedPegs.set(peg, sceneTime);
              peg.flash = 1;
              api.audio.playSfx("bounce", { pitch: 380 + (ball.bounces % 6) * 75 });
              emitBurst(ball.x, ball.y, peg.type === "mushroom" ? "#ffd081" : "#9de7c8", 8, 110);
              addRing(peg.x, peg.y, peg.type === "mushroom" ? "#ffe3ae" : "#b9f5dc", minDist * 1.6, 0.4);
            }
          }
        }

        // Collect stars, with a gentle fairy-magnet so little hands can succeed.
        for (const star of stars) {
          if (!star.active) continue;
          const sx = star.x * width;
          const sy = star.y * height + Math.sin(sceneTime * 2.2 + star.phase) * 7;
          const dx = sx - ball.x;
          const dy = sy - ball.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 130 && dist > 0.001) {
            const pull = (1 - dist / 130) * height * 0.9 * sub;
            ball.vx += (dx / dist) * pull;
            ball.vy += (dy / dist) * pull;
          }
          if (dist < ball.r + 28) collectStar(star);
        }

        if (ball.y + ball.r > height - 2) {
          ball.y = height - ball.r;
          loseBall();
          break;
        }
      }
      if (ball.active) {
        if (autoTarget && autoTarget.active) {
          const tx = autoTarget.x * width;
          const ty = autoTarget.y * height + Math.sin(sceneTime * 2.2 + autoTarget.phase) * 7;
          const adx = tx - ball.x;
          const ady = ty - ball.y;
          const adist = Math.hypot(adx, ady);
          if (adist > 0.001 && adist < 430) {
            const guide = (1 - adist / 430) * height * 4.2 * dt;
            ball.vx += (adx / adist) * guide;
            ball.vy += (ady / adist) * guide;
          }
        }
        trail.push({ x: ball.x, y: ball.y, life: 0.3 });
        if (trail.length > 18) trail.shift();
      }
      if (ball.life > 13 && ball.active) loseBall();
    }

    // Animation timers.
    for (const star of stars) {
      star.pop = Math.max(0, star.pop - dt * 2.6);
    }
    for (const peg of pegs) {
      peg.flash = Math.max(0, peg.flash - dt * 4);
    }
    particles = particles.filter((p) => {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.gravity ?? 120) * dt;
      return p.life > 0;
    });
    rings = rings.filter((r) => {
      r.life -= dt;
      return r.life > 0;
    });
    trail = trail.filter((p) => {
      p.life -= dt;
      return p.life > 0;
    });
    sceneTime += dt;

    if (aiming) {
      const aPos = anchor();
      const power = clamp(Math.hypot(aPos.x - aimPointer.x, aPos.y - aimPointer.y) / (Math.min(width, height) * 0.36), 0, 1);
      powerFill.style.setProperty("--power", `${power * 100}%`);
    }
    updateCoach();
  };

  const updateCoach = () => {
    if (coachUsed || ended) {
      coachEl.classList.add("is-hidden");
      return;
    }
    const a = anchor();
    coachEl.style.left = `${a.x + 28}px`;
    coachEl.style.top = `${a.y + 18}px`;
  };

  const drawBackground = () => {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, "#86aee8");
    sky.addColorStop(0.32, "#bca7e4");
    sky.addColorStop(0.6, "#ffcbd2");
    sky.addColorStop(0.82, "#ffdfb9");
    sky.addColorStop(1, "#d7bb9e");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    // Sun.
    const sunX = width * 0.72;
    const sunY = height * 0.16;
    const sunR = Math.min(width, height) * 0.08;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, sunR * 4);
    sunGlow.addColorStop(0, "rgba(255,248,201,.9)");
    sunGlow.addColorStop(0.26, "rgba(255,225,156,.55)");
    sunGlow.addColorStop(1, "rgba(255,225,156,0)");
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff4b8";
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.fill();

    // Stars in the approach sky.
    for (let i = 0; i < 12; i += 1) {
      const x = ((i * 173.7 + 40) % width);
      const y = 20 + ((i * 67.3) % (height * 0.22));
      ctx.globalAlpha = 0.25 + Math.abs(Math.sin(sceneTime * 0.7 + i)) * 0.4;
      ctx.fillStyle = "#fff8e7";
      ctx.beginPath();
      ctx.arc(x, y, i % 3 === 0 ? 1.5 : 1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Clouds.
    const cloud = (x, y, scale, alpha) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "#fff7f3";
      ctx.beginPath();
      ctx.ellipse(-40, 0, 52, 18, 0, 0, Math.PI * 2);
      ctx.ellipse(0, -12, 44, 26, 0, 0, Math.PI * 2);
      ctx.ellipse(45, 0, 52, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    cloud(width * 0.2, height * 0.18, 0.86, 0.55);
    cloud(width * 0.89, height * 0.29, 0.62, 0.35);

    // Distant soft hills.
    ctx.fillStyle = "#b7d8c1";
    ctx.beginPath();
    ctx.moveTo(0, height * 0.58);
    ctx.bezierCurveTo(width * 0.17, height * 0.47, width * 0.35, height * 0.6, width * 0.52, height * 0.52);
    ctx.bezierCurveTo(width * 0.7, height * 0.44, width * 0.87, height * 0.54, width, height * 0.5);
    ctx.lineTo(width, height * 0.8);
    ctx.lineTo(0, height * 0.8);
    ctx.closePath();
    ctx.fill();

    // Water.
    const waterTop = height * 0.8;
    const water = ctx.createLinearGradient(0, waterTop, 0, height);
    water.addColorStop(0, "#6ab7d2");
    water.addColorStop(0.55, "#5696c1");
    water.addColorStop(1, "#406e9e");
    ctx.fillStyle = water;
    ctx.beginPath();
    ctx.moveTo(0, waterTop);
    for (let x = 0; x <= width; x += width / 8) {
      ctx.quadraticCurveTo(x + width / 16, waterTop - 5 + Math.sin(sceneTime + x) * 3, x + width / 8, waterTop);
    }
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

    // Water sparkles.
    for (let i = 0; i < 22; i += 1) {
      const x = ((i * 97.13 + 11) % width);
      const y = waterTop + 18 + ((i * 47.7) % (height - waterTop - 18));
      const alpha = 0.12 + Math.abs(Math.sin(sceneTime * 1.1 + i)) * 0.18;
      ctx.strokeStyle = `rgba(255,247,214,${alpha})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 7 - (i % 4) * 4, y);
      ctx.quadraticCurveTo(x, y - 3, x + 9 + (i % 3) * 4, y);
      ctx.stroke();
    }

    // Reeds along the bottom edge.
    ctx.strokeStyle = "#4c9b83";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    for (let i = 0; i < 12; i += 1) {
      const x = i < 6 ? 12 + i * 13 : width - 12 - (i - 6) * 13;
      const baseY = height - 18 - (i % 3) * 5;
      const h = 34 + (i % 4) * 14;
      ctx.beginPath();
      ctx.moveTo(x, baseY);
      ctx.quadraticCurveTo(x + Math.sin(sceneTime + i) * 8, baseY - h * 0.6, x + Math.sin(sceneTime * 0.6 + i) * 14, baseY - h);
      ctx.stroke();
      ctx.fillStyle = "#8067a8";
      ctx.beginPath();
      ctx.ellipse(x + Math.sin(sceneTime * 0.6 + i) * 14, baseY - h, 5, 12, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Lily pads with goals are drawn after the background.
  };

  const drawSlingshot = () => {
    const a = anchor();
    ctx.save();
    // Subtle water shadow.
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = "#213c68";
    ctx.beginPath();
    ctx.ellipse(a.x, a.y + 23, 31, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Leaves / branches.
    ctx.strokeStyle = "#4d9c79";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(a.x - 20, a.y + 36);
    ctx.quadraticCurveTo(a.x - 31, a.y + 4, a.x - 18, a.y - 11);
    ctx.moveTo(a.x + 20, a.y + 36);
    ctx.quadraticCurveTo(a.x + 31, a.y + 4, a.x + 18, a.y - 11);
    ctx.stroke();
    ctx.fillStyle = "#7dce97";
    ctx.beginPath();
    ctx.ellipse(a.x - 42, a.y + 26, 22, 9, -0.5, 0, Math.PI * 2);
    ctx.ellipse(a.x + 42, a.y + 23, 20, 8, 0.45, 0, Math.PI * 2);
    ctx.fill();

    // Rubber band.
    ctx.strokeStyle = "rgba(255,193,126,.85)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (aiming) {
      ctx.moveTo(a.x - 18, a.y - 11);
      ctx.lineTo(aimPointer.x, aimPointer.y);
      ctx.lineTo(a.x + 18, a.y - 11);
    } else {
      ctx.moveTo(a.x - 18, a.y - 11);
      ctx.quadraticCurveTo(a.x, a.y + 10, a.x + 18, a.y - 11);
    }
    ctx.stroke();

    if (aiming && ball.ready) {
      const dx = a.x - aimPointer.x;
      const dy = a.y - aimPointer.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 6) {
        const power = clamp(dist / (Math.min(width, height) * 0.36), 0, 1);
        const angle = Math.atan2(dy, dx);
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.rotate(angle);
        ctx.strokeStyle = `hsla(${170 - power * 70}, 90%, 76%, ${0.45 + power * 0.4})`;
        ctx.lineWidth = 4;
        ctx.setLineDash([3, 9]);
        ctx.beginPath();
        ctx.moveTo(26, 0);
        ctx.lineTo(52 + power * 80, 0);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#fff5c9";
        ctx.beginPath();
        ctx.moveTo(58 + power * 80, 0);
        ctx.lineTo(48 + power * 80, -8);
        ctx.lineTo(48 + power * 80, 8);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();

    // Droplet / ball.
    if (ball.active || ball.ready) {
      const bx = ball.x;
      const by = ball.y;
      if (ball.active) {
        for (const t of trail) {
          ctx.globalAlpha = (t.life / 0.3) * 0.25;
          ctx.fillStyle = "#bdf6ff";
          ctx.beginPath();
          ctx.arc(t.x, t.y, ball.r * 0.65, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      const pulse = 1 + Math.sin(sceneTime * 4.6) * 0.04;
      const r = ball.r * pulse;
      const orbGlow = ctx.createRadialGradient(bx - r * 0.3, by - r * 0.4, 1, bx, by, r * 3.3);
      orbGlow.addColorStop(0, "rgba(255,255,255,.95)");
      orbGlow.addColorStop(0.24, "rgba(181,247,255,.72)");
      orbGlow.addColorStop(0.6, "rgba(114,220,247,.22)");
      orbGlow.addColorStop(1, "rgba(114,220,247,0)");
      ctx.fillStyle = orbGlow;
      ctx.beginPath();
      ctx.arc(bx, by, r * 3.3, 0, Math.PI * 2);
      ctx.fill();
      const fill = ctx.createRadialGradient(bx - r * 0.35, by - r * 0.42, 1, bx, by, r);
      fill.addColorStop(0, "#ffffff");
      fill.addColorStop(0.35, "#d7feff");
      fill.addColorStop(0.8, "#7adcf4");
      fill.addColorStop(1, "#44a5cf");
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.8)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,.8)";
      ctx.beginPath();
      ctx.ellipse(bx - r * 0.3, by - r * 0.4, r * 0.25, r * 0.16, -0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const drawPegs = () => {
    for (const peg of pegs) {
      const bob = Math.sin(sceneTime * 1.7 + peg.phase) * 2;
      const x = peg.x;
      const y = peg.y + bob;
      ctx.save();
      if (peg.type === "mushroom") {
        ctx.globalAlpha = 0.24;
        ctx.fillStyle = "#2d4d6d";
        ctx.beginPath();
        ctx.ellipse(x, y + peg.r * 0.8, peg.r * 0.9, peg.r * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#fff0d4";
        ctx.beginPath();
        ctx.roundRect(x - peg.r * 0.25, y - peg.r * 0.22, peg.r * 0.5, peg.r * 0.95, peg.r * 0.2);
        ctx.fill();
        const cap = ctx.createLinearGradient(x - peg.r, y - peg.r, x + peg.r, y + peg.r);
        cap.addColorStop(0, "#ffb0a4");
        cap.addColorStop(1, "#ef7085");
        ctx.fillStyle = cap;
        ctx.beginPath();
        ctx.ellipse(x, y - peg.r * 0.2, peg.r, peg.r * 0.55, 0, Math.PI, 0);
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,.7)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(x - peg.r * 0.25, y - peg.r * 0.4, peg.r * 0.18, peg.r * 0.1, -0.3, 0, Math.PI * 2);
        ctx.stroke();
        if (peg.flash > 0) {
          ctx.globalAlpha = peg.flash;
          ctx.strokeStyle = "#fff4c4";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(x, y, peg.r * (1.2 + (1 - peg.flash) * 0.8), 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (peg.type === "mini") {
        ctx.globalAlpha = 0.18;
        ctx.fillStyle = "#284c6f";
        ctx.beginPath();
        ctx.ellipse(x, y + peg.r * 0.8, peg.r, peg.r * 0.18, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        const glow = ctx.createRadialGradient(x, y, 1, x, y, peg.r * 2.3);
        glow.addColorStop(0, "rgba(255,240,182,.7)");
        glow.addColorStop(1, "rgba(255,240,182,0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, y, peg.r * 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffd98b";
        ctx.beginPath();
        ctx.arc(x, y, peg.r * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(255,248,208,.85)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(x, y, peg.r * 0.8, peg.r * 0.28, 0.4, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        // Lily pad.
        ctx.globalAlpha = 0.2;
        ctx.fillStyle = "#1e4066";
        ctx.beginPath();
        ctx.ellipse(x, y + peg.r * 0.6, peg.r * 1.05, peg.r * 0.25, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        const padGrad = ctx.createRadialGradient(x - peg.r * 0.3, y - peg.r * 0.4, 1, x, y, peg.r);
        padGrad.addColorStop(0, "#99e7b5");
        padGrad.addColorStop(1, "#4ea97d");
        ctx.fillStyle = padGrad;
        ctx.beginPath();
        ctx.arc(x, y, peg.r, 0.4, Math.PI * 2 - 0.2);
        ctx.lineTo(x + Math.cos(0.4) * 2, y + Math.sin(0.4) * 2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,.35)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(x, y, peg.r * 0.8, 0.5, Math.PI * 1.6);
        ctx.stroke();
        if (peg.flash > 0) {
          ctx.globalAlpha = peg.flash * 0.7;
          ctx.fillStyle = "#c8ffdf";
          ctx.beginPath();
          ctx.arc(x, y, peg.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  };

  const drawStars = () => {
    for (const star of stars) {
      if (!star.active) continue;
      const x = star.x * width;
      const y = star.y * height + Math.sin(sceneTime * 2.2 + star.phase) * 7;
      const pulse = 1 + Math.sin(sceneTime * 3 + star.phase) * 0.08;
      const outer = (Math.min(width, height) * 0.024 + 7) * pulse;
      ctx.save();
      ctx.globalAlpha = 0.25;
      const glow = ctx.createRadialGradient(x, y, 2, x, y, outer * 3);
      glow.addColorStop(0, "rgba(255,245,175,.75)");
      glow.addColorStop(1, "rgba(255,245,175,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, outer * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      drawStarShape(ctx, x, y, outer, "#ffe47c", sceneTime * 0.4 + star.phase);
      drawStarShape(ctx, x, y, outer * 0.66, "#fff6c1", sceneTime * 0.4 + star.phase);
      ctx.fillStyle = "rgba(255,255,255,.9)";
      ctx.beginPath();
      ctx.arc(x - outer * 0.25, y - outer * 0.3, outer * 0.15, 0, Math.PI * 2);
      ctx.fill();
      if (star.pop > 0) {
        ctx.globalAlpha = star.pop;
        ctx.strokeStyle = "#fff5cb";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, outer * (1 + (1 - star.pop) * 2.4), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  };

  const drawAimPreview = () => {
    if (!aiming || !ball.ready) return;
    const a = anchor();
    const dx = a.x - aimPointer.x;
    const dy = a.y - aimPointer.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 8) return;
    const maxPull = Math.min(width, height) * 0.36;
    const power = clamp(dist / maxPull, 0, 1);
    const maxSpeed = Math.min(height * 2.3, 1380);
    let nx = dx / dist;
    let ny = dy / dist;
    if (ny > -0.27) {
      ny = -0.27;
      const norm = Math.hypot(nx, ny) || 1;
      nx /= norm;
      ny /= norm;
    }
    let vx = nx * maxSpeed * (0.42 + power * 0.58);
    let vy = ny * maxSpeed * (0.42 + power * 0.58);
    let x = a.x;
    let y = a.y;
    ctx.save();
    ctx.setLineDash([5, 12]);
    ctx.lineWidth = 3;
    for (let i = 0; i < 24; i += 1) {
      const dt = 0.055;
      vy += height * 1.28 * dt;
      x += vx * dt;
      y += vy * dt;
      if (y > height * 0.94 || x < 0 || x > width) break;
      ctx.strokeStyle = `rgba(255,249,204,${0.5 - i * 0.017})`;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1.5, 4 - i * 0.1), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
  };

  const drawParticles = () => {
    for (const ring of rings) {
      const progress = 1 - ring.life / ring.maxLife;
      ctx.globalAlpha = (1 - progress) * 0.7;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, 8 + ring.maxR * progress, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const p of particles) {
      const alpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  const draw = () => {
    if (!ctx) return;
    drawBackground();
    drawPegs();
    drawStars();
    drawAimPreview();
    drawSlingshot();
    drawParticles();
  };

  const loop = (now) => {
    if (disposed || ended) return;
    const dt = Math.min(0.033, (now - lastTime) / 1000 || 0.016);
    lastTime = now;
    update(dt);
    draw(now);
    raf = requestAnimationFrame(loop);
  };

  const restart = () => {
    if (ending) return;
    attemptsLeft = TOTAL_ATTEMPTS;
    ended = false;
    ending = false;
    coachUsed = false;
    resetStars();
    particles = [];
    rings = [];
    trail = [];
    coachEl.classList.remove("is-hidden");
    powerEl.classList.remove("is-active");
    spawnBall();
    updateHud();
    showMessage("新的露珠准备好啦！");
    api.audio.playSfx("pop");
  };

  const toLocal = (event) => {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const onPointerDown = (event) => {
    if (ended || !ball.ready) return;
    event.preventDefault();
    const pos = toLocal(event);
    pointerId = event.pointerId;
    dragStart = pos;
    didDrag = false;
    canvas.setPointerCapture?.(event.pointerId);
    aiming = true;
    aimPointer = pos;
    powerEl.classList.add("is-active");
    powerFill.style.setProperty("--power", "0%");
    const a = anchor();
    aimPointer = { x: clamp(pos.x, 4, width - 4), y: clamp(pos.y, 8, height - 4) };
    // If the child taps the ball, keep the drag stable from that point.
    if (Math.hypot(pos.x - a.x, pos.y - a.y) < 34) {
      aimPointer = { x: a.x, y: a.y + 20 };
    }
    api.audio.playSfx("tap");
  };

  const onPointerMove = (event) => {
    if (!aiming || event.pointerId !== pointerId) return;
    const pos = toLocal(event);
    if (dragStart && Math.hypot(pos.x - dragStart.x, pos.y - dragStart.y) > 16) didDrag = true;
    aimPointer = { x: clamp(pos.x, 4, width - 4), y: clamp(pos.y, 8, height - 4) };
    const a = anchor();
    const power = clamp(Math.hypot(a.x - aimPointer.x, a.y - aimPointer.y) / (Math.min(width, height) * 0.36), 0, 1);
    powerFill.style.setProperty("--power", `${power * 100}%`);
  };

  const onPointerUp = (event) => {
    if (!aiming || event.pointerId !== pointerId) return;
    const pos = toLocal(event);
    if (dragStart) didDrag ||= Math.hypot(pos.x - dragStart.x, pos.y - dragStart.y) > 16;
    aimPointer = { x: clamp(pos.x, 4, width - 4), y: clamp(pos.y, 8, height - 4) };
    if (!didDrag) {
      aiming = false;
      powerEl.classList.remove("is-active");
      autoLaunch();
    } else {
      launch();
    }
    canvas.releasePointerCapture?.(event.pointerId);
    pointerId = null;
    dragStart = null;
  };

  const onPointerCancel = () => {
    aiming = false;
    powerEl.classList.remove("is-active");
    pointerId = null;
    dragStart = null;
  };

  resetStars();
  resize();
  resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(game);
  spawnBall();
  updateHud();
  game.dataset.ballReady = "true";
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerCancel);
  resetButton.addEventListener("click", restart);
  lastTime = performance.now();
  raf = requestAnimationFrame(loop);

  return () => {
    disposed = true;
    ended = true;
    cancelAnimationFrame(raf);
    window.clearTimeout(messageTimer);
    window.clearTimeout(endTimer);
    resizeObserver?.disconnect();
    canvas.removeEventListener("pointerdown", onPointerDown);
    canvas.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerup", onPointerUp);
    canvas.removeEventListener("pointercancel", onPointerCancel);
    resetButton.removeEventListener("click", restart);
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  };
}
