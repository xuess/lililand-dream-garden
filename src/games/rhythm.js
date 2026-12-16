import { clamp, rand, choose, isReducedMotion, $, $$ } from "../core/utils.js";
import { floatingText, pulseElement, toast } from "../core/fx.js";

const LANES = [
  { color: "#ff9bbd", rgb: [255, 155, 189], freq: 523.25, icon: "music", key: "A", name: "哆" },
  { color: "#ffd76b", rgb: [255, 215, 107], freq: 659.25, icon: "star", key: "S", name: "来" },
  { color: "#9ce9cf", rgb: [156, 233, 207], freq: 783.99, icon: "drop", key: "D", name: "咪" },
  { color: "#b5a4ff", rgb: [181, 164, 255], freq: 1046.5, icon: "heart", key: "F", name: "发" },
];

const LANE_SEQUENCE = [
  0, 1, 2, 1, 2, 3, 2, 1,
  0, 2, 1, 3, 2, 0, 3, 1,
  1, 2, 3, 2, 0, 1, 3, 2,
  2, 3, 1, 0, 1, 2, 0, 3,
];

function buildChart() {
  const start = 0.9;
  const step = 0.56;
  return LANE_SEQUENCE.map((lane, i) => ({
    id: i,
    lane,
    hitTime: start + i * step,
    hit: false,
    missed: false,
  }));
}

export function mountRhythm(stage, api) {
  const reduced = isReducedMotion();
  const chart = buildChart();
  const totalNotes = chart.length;
  const laneCount = LANES.length;
  let phase = "ready";
  let chartStart = 0;
  let raf = 0;
  let disposed = false;
  let finished = false;
  let hits = 0;
  let misses = 0;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let lastCountdown = -1;
  let particles = [];
  let draw = null;
  let laneFlashes = [0, 0, 0, 0];
  let lanePressed = [0, 0, 0, 0];
  let lastBeat = -1;
  let canvas = null;
  let ctx = null;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let resizeObserver = null;
  let startTimeout = 0;

  stage.innerHTML = `
    <div class="rhythm-game">
      <div class="rhythm-top">
        <div class="rhythm-mission">
          <span class="rhythm-mission-kicker">✦ 星光舞台 · 今晚的任务</span>
          <b>接住飞下来的小音符</b>
          <p>音符碰到最下面的光圈时，点一下同色小鼓。</p>
        </div>
        <div class="rhythm-stats">
          <div class="rhythm-stat"><span>得分</span><strong class="rhythm-score">0</strong></div>
          <div class="rhythm-stat rhythm-stat-combo"><span>连击</span><strong class="rhythm-combo">×0</strong></div>
          <div class="rhythm-progress"><i></i><span>小节 1 / 8</span></div>
        </div>
      </div>
      <div class="rhythm-field">
        <canvas class="rhythm-canvas" aria-label="星光音乐会游戏画面"></canvas>
        <div class="rhythm-ready">
          <div class="rhythm-ready-badge">闪闪的星光舞台</div>
          <h3>准备好了吗？</h3>
          <p>点亮 <b>${totalNotes}</b> 颗小音符，<br/>让莉莉兰的夜空亮起来。</p>
          <div class="rhythm-key-guide">
            <span><i style="--c:${LANES[0].color}">A</i> 哆</span>
            <span><i style="--c:${LANES[1].color}">S</i> 来</span>
            <span><i style="--c:${LANES[2].color}">D</i> 咪</span>
            <span><i style="--c:${LANES[3].color}">F</i> 发</span>
          </div>
          <button class="rhythm-start" type="button"><span>开始演奏</span><b>✦</b></button>
        </div>
        <div class="rhythm-countdown" aria-live="polite"></div>
        <div class="rhythm-combo-pop" aria-hidden="true"></div>
        <div class="rhythm-flash" aria-hidden="true"></div>
      </div>
      <div class="rhythm-pads" role="group" aria-label="音乐小鼓">
        ${LANES.map(
          (lane, i) => `
            <button class="rhythm-pad" type="button" data-lane="${i}" style="--lane:${lane.color};--lane-rgb:${lane.rgb.join(",")}" aria-label="第 ${i + 1} 个小鼓，键盘 ${lane.key}">
              <span class="rhythm-pad-glow"></span>
              <span class="rhythm-pad-icon"><svg class="icon" aria-hidden="true"><use href="#icon-${lane.icon}"></use></svg></span>
              <span class="rhythm-pad-name">${lane.name}</span>
              <span class="rhythm-key">${lane.key}</span>
            </button>
          `,
        ).join("")}
      </div>
    </div>
  `;

  const gameEl = $(".rhythm-game", stage);
  const field = $(".rhythm-field", stage);
  const ready = $(".rhythm-ready", stage);
  const startButton = $(".rhythm-start", stage);
  const countdownEl = $(".rhythm-countdown", stage);
  const comboPop = $(".rhythm-combo-pop", stage);
  const scoreEl = $(".rhythm-score", stage);
  const comboEl = $(".rhythm-combo", stage);
  const progressFill = $(".rhythm-progress i", stage);
  const progressLabel = $(".rhythm-progress span", stage);
  const pads = $$(".rhythm-pad", stage);
  const flashEl = $(".rhythm-flash", stage);

  canvas = $(".rhythm-canvas", stage);
  ctx = canvas.getContext("2d");

  const setCanvasSize = () => {
    width = Math.max(280, field.clientWidth);
    height = Math.max(220, field.clientHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw?.(performance.now());
  };
  resizeObserver = new ResizeObserver(setCanvasSize);
  resizeObserver.observe(field);
  setCanvasSize();

  const setHud = () => {
    scoreEl.textContent = String(score);
    comboEl.textContent = `×${combo}`;
    scoreEl.classList.remove("is-pop");
    comboEl.classList.remove("is-pop");
    requestAnimationFrame(() => {
      scoreEl.classList.add("is-pop");
      comboEl.classList.add("is-pop");
    });
    const lastTime = chart[chart.length - 1].hitTime;
    if (phase === "playing") {
      const progress = clamp((nowTime() - chartStart) / lastTime, 0, 1);
      progressFill.style.width = `${progress * 100}%`;
      progressLabel.textContent = `小节 ${Math.max(1, Math.ceil(progress * 8))} / 8`;
    }
  };

  const nowTime = () => (performance.now() - chartStart) / 1000;

  const laneScreenPosition = (lane) => {
    const rect = field.getBoundingClientRect();
    const x = rect.left + ((lane + 0.5) / laneCount) * width;
    const y = rect.top + height - 60;
    return { x, y };
  };

  const addParticles = (x, y, lane, amount = 12) => {
    for (let i = 0; i < amount; i += 1) {
      const angle = rand(-Math.PI, 0);
      const speed = rand(50, 260);
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: rand(0.4, 0.9),
        maxLife: 0.9,
        size: rand(2, 5.5),
        color: Math.random() < 0.4 ? "#fff6cf" : LANES[lane].color,
      });
    }
    if (reduced) particles = particles.slice(-30);
  };

  const pressLane = (lane, viaKey = false) => {
    if (phase !== "playing" || finished) return;
    lanePressed[lane] = 1;
    laneFlashes[lane] = 1;
    const pad = pads[lane];
    pad.classList.add("is-hit");
    window.setTimeout(() => pad.classList.remove("is-hit"), 170);

    const time = nowTime();
    let closest = null;
    let closestDist = Infinity;
    for (const note of chart) {
      if (note.hit || note.missed || note.lane !== lane) continue;
      const dist = Math.abs(note.hitTime - time);
      if (dist < closestDist) {
        closest = note;
        closestDist = dist;
      }
    }
    if (closest && closestDist <= 0.22) {
      closest.hit = true;
      hits += 1;
      combo += 1;
      maxCombo = Math.max(maxCombo, combo);
      const points = 10 + Math.min(30, combo * 2);
      score += points;
      const pos = laneScreenPosition(lane);
      floatingText(pos.x, pos.y - 50, `+${points}`, LANES[lane].color);
      addParticles(pos.x, pos.y, lane, 16);
      if (combo > 0 && combo % 5 === 0) {
        comboPop.textContent = `${combo} 连击！`;
        comboPop.classList.remove("show");
        requestAnimationFrame(() => comboPop.classList.add("show"));
        api.audio.playSfx("sparkle");
      } else {
        api.audio.note(LANES[lane].freq, 0.55, {
          type: "sine",
          gain: 0.06,
          pan: (lane - 1.5) * 0.22,
          reverb: true,
        });
      }
      if (navigator.vibrate) navigator.vibrate(7);
    } else {
      if (closest && closestDist < 0.55) {
        closest.missed = true;
        misses += 1;
        combo = 0;
        api.audio.note(196, 0.15, { type: "sine", gain: 0.03 });
      }
      laneFlashes[lane] = 0.45;
    }
    setHud();
  };

  const autoMiss = (note) => {
    if (note.hit || note.missed) return;
    note.missed = true;
    misses += 1;
    if (combo > 2) api.audio.playSfx("wrong");
    combo = 0;
    setHud();
  };

  const finishGame = () => {
    if (finished || disposed) return;
    finished = true;
    phase = "finished";
    const accuracy = hits / totalNotes;
    const stars = accuracy >= 0.65 || maxCombo >= 16 ? 3 : accuracy >= 0.32 ? 2 : 1;
    const title = stars === 3 ? "星星都亮起来啦！" : stars === 2 ? "好听的音乐会！" : "第一次登台，很棒！";
    const message =
      stars === 3
        ? "你的节拍像萤火虫一样亮晶晶，整座莉莉兰都听见啦。"
        : stars === 2
          ? "虫虫朋友们都在为你鼓掌，再听一遍会更熟练哦。"
          : "勇气就是最闪亮的音符，闪闪陪你再来一次！";
    api.audio.playSfx("success");
    api.finish({
      stars,
      title,
      message,
      stat: `接住 ${hits} / ${totalNotes} 个音符 · 最高 ${maxCombo} 连击`,
      gameId: "rhythm",
    });
  };

  const drawBackground = (t) => {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, "#342c66");
    sky.addColorStop(0.45, "#5b4b8d");
    sky.addColorStop(0.8, "#b77fa8");
    sky.addColorStop(1, "#e6a8a3");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    // Huge moon.
    const moonX = width * 0.78;
    const moonY = height * 0.21;
    const moonR = Math.min(width, height) * 0.12;
    const moonGlow = ctx.createRadialGradient(moonX, moonY, moonR * 0.3, moonX, moonY, moonR * 3.6);
    moonGlow.addColorStop(0, "rgba(255,242,188,.5)");
    moonGlow.addColorStop(0.4, "rgba(255,208,160,.15)");
    moonGlow.addColorStop(1, "rgba(255,208,160,0)");
    ctx.fillStyle = moonGlow;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#fff0c3";
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = "#f4c894";
    ctx.beginPath();
    ctx.arc(moonX - moonR * 0.3, moonY - moonR * 0.2, moonR * 0.2, 0, Math.PI * 2);
    ctx.arc(moonX + moonR * 0.2, moonY + moonR * 0.3, moonR * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Stars.
    const starCount = Math.floor(width / 22);
    for (let i = 0; i < starCount; i += 1) {
      const x = ((i * 97.31 + 31) % width);
      const y = ((i * 53.77 + 22) % (height * 0.55));
      const twinkle = 0.25 + 0.4 * (0.5 + 0.5 * Math.sin(t * 0.0018 + i * 1.7));
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = i % 4 === 0 ? "#ffdcaa" : "#fff8e8";
      ctx.beginPath();
      ctx.arc(x, y, i % 5 === 0 ? 1.7 : 1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Distant hills and mushroom silhouettes.
    const hillY = height * 0.7;
    ctx.fillStyle = "#6c649d";
    ctx.beginPath();
    ctx.moveTo(0, hillY + 30);
    ctx.quadraticCurveTo(width * 0.12, hillY - 25, width * 0.3, hillY + 8);
    ctx.quadraticCurveTo(width * 0.52, hillY - 48, width * 0.72, hillY + 4);
    ctx.quadraticCurveTo(width * 0.88, hillY - 30, width, hillY + 10);
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#514982";
    ctx.beginPath();
    ctx.moveTo(0, hillY + 47);
    ctx.quadraticCurveTo(width * 0.2, hillY + 5, width * 0.45, hillY + 37);
    ctx.quadraticCurveTo(width * 0.66, hillY + 8, width * 0.83, hillY + 35);
    ctx.quadraticCurveTo(width * 0.93, hillY + 18, width, hillY + 30);
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

    // Glowing mushroom stage lights.
    for (let i = 0; i < 5; i += 1) {
      const x = width * (0.08 + i * 0.21);
      const y = height - 52;
      const radius = 10 + (i % 2) * 5;
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = "#ffcbd7";
      ctx.beginPath();
      ctx.arc(x, y, radius * 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = "#ffe3b3";
      ctx.beginPath();
      ctx.arc(x, y, radius * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Lane beams.
    for (let i = 0; i < laneCount; i += 1) {
      const x = ((i + 0.5) / laneCount) * width;
      const laneGradient = ctx.createLinearGradient(x, 0, x, height);
      const [r, g, b] = LANES[i].rgb;
      laneGradient.addColorStop(0, `rgba(${r},${g},${b},0)`);
      laneGradient.addColorStop(0.6, `rgba(${r},${g},${b},0.025)`);
      laneGradient.addColorStop(1, `rgba(${r},${g},${b},0.15)`);
      ctx.fillStyle = laneGradient;
      ctx.fillRect(x - width / laneCount / 2 + 2, 0, width / laneCount - 4, height);
      const flash = laneFlashes[i];
      if (flash > 0) {
        const flashGradient = ctx.createLinearGradient(x, 0, x, height);
        flashGradient.addColorStop(0, `rgba(${r},${g},${b},0)`);
        flashGradient.addColorStop(0.7, `rgba(${r},${g},${b},0)`);
        flashGradient.addColorStop(1, `rgba(${r},${g},${b},${flash * 0.4})`);
        ctx.fillStyle = flashGradient;
        ctx.fillRect(x - width / laneCount / 2 + 2, 0, width / laneCount - 4, height);
      }
      const lineGradient = ctx.createLinearGradient(x, 0, x, height);
      lineGradient.addColorStop(0, "rgba(255,255,255,0)");
      lineGradient.addColorStop(0.72, `rgba(${r},${g},${b},0.08)`);
      lineGradient.addColorStop(1, `rgba(${r},${g},${b},0.5)`);
      ctx.strokeStyle = lineGradient;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, 22);
      ctx.lineTo(x, height - 22);
      ctx.stroke();

      // Hit ring.
      const hitY = height - 46;
      const ringRadius = Math.min(width / laneCount, 88) * 0.24;
      ctx.save();
      ctx.translate(x, hitY);
      ctx.shadowColor = LANES[i].color;
      ctx.shadowBlur = 18 + flash * 22;
      ctx.strokeStyle = LANES[i].color;
      ctx.globalAlpha = 0.5 + flash * 0.5 + lanePressed[i] * 0.2;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, ringRadius * (1 + flash * 0.22), 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.12 + flash * 0.12;
      ctx.fillStyle = LANES[i].color;
      ctx.beginPath();
      ctx.arc(0, 0, ringRadius * 0.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Notes.
    const hitY = height - 46;
    const fallTime = 2.2;
    if (phase === "playing" || phase === "finished") {
      const elapsed = nowTime();
      for (const note of chart) {
        if (note.hit || note.missed) continue;
        const timeUntil = note.hitTime - elapsed;
        if (timeUntil > fallTime + 0.2) continue;
        const y = hitY - (timeUntil / fallTime) * (hitY - 30);
        if (y < -40 || y > height + 30) continue;
        const x = ((note.lane + 0.5) / laneCount) * width;
        const [r, g, b] = LANES[note.lane].rgb;
        const pulse = 1 + Math.sin(t * 0.008 + note.id) * 0.06;
        const size = Math.min(width / laneCount, 88) * 0.25 * pulse;
        ctx.save();
        ctx.shadowColor = LANES[note.lane].color;
        ctx.shadowBlur = 24;
        ctx.fillStyle = `rgba(${r},${g},${b},.22)`;
        ctx.beginPath();
        ctx.arc(x, y, size * 2.1, 0, Math.PI * 2);
        ctx.fill();
        const noteGradient = ctx.createRadialGradient(x - size * 0.3, y - size * 0.4, 1, x, y, size * 1.4);
        noteGradient.addColorStop(0, "rgba(255,255,255,.96)");
        noteGradient.addColorStop(0.28, LANES[note.lane].color);
        noteGradient.addColorStop(1, `rgba(${r},${g},${b},.15)`);
        ctx.fillStyle = noteGradient;
        ctx.beginPath();
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,.85)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(x, y, size * 0.64, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 0.75;
        ctx.fillStyle = "#fffdf1";
        ctx.beginPath();
        ctx.arc(x - size * 0.24, y - size * 0.28, size * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Particles.
    for (const particle of particles) {
      const alpha = clamp(particle.life / particle.maxLife, 0, 1);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = particle.color;
      ctx.shadowColor = particle.color;
      ctx.shadowBlur = 9;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size * alpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
  };

  draw = (now) => {
    const t = now;
    for (let i = 0; i < laneCount; i += 1) {
      laneFlashes[i] = Math.max(0, laneFlashes[i] - 0.045);
      lanePressed[i] = Math.max(0, lanePressed[i] - 0.06);
    }
    particles = particles.filter((p) => {
      p.life -= Math.min(0.04, 1 / 60);
      p.x += p.vx * 0.016;
      p.y += p.vy * 0.016;
      p.vy += 320 * 0.016;
      return p.life > 0;
    });
    drawBackground(t);

    if (phase === "countdown") {
      const elapsed = (now - chartStart) / 1000;
      const value = 3 - Math.floor(elapsed / 0.72);
      if (value !== lastCountdown) {
        lastCountdown = value;
        if (value > 0) {
          countdownEl.textContent = String(value);
          countdownEl.classList.remove("is-show");
          requestAnimationFrame(() => countdownEl.classList.add("is-show"));
          api.audio.note(value === 1 ? 783.99 : 523.25, 0.16, { type: "sine", gain: 0.035 });
        } else {
          countdownEl.textContent = "开始！";
          countdownEl.classList.add("is-go", "is-show");
          api.audio.playSfx("sparkle");
        }
        countdownEl.classList.toggle("is-hidden", value < -1);
      }
    }

    if (phase === "playing") {
      const elapsed = nowTime();
      for (const note of chart) {
        if (!note.hit && !note.missed && elapsed > note.hitTime + 0.24) autoMiss(note);
      }
      // A soft metronome keeps the beat tangible without overwhelming the music.
      const beat = Math.floor(elapsed / 0.56);
      if (beat !== lastBeat && elapsed > 0) {
        lastBeat = beat;
        api.audio.note(1046.5, 0.035, { type: "sine", gain: 0.006, pan: 0.2 });
      }
      const lastTime = chart[chart.length - 1].hitTime;
      progressFill.style.width = `${clamp(elapsed / lastTime, 0, 1) * 100}%`;
      progressLabel.textContent = `小节 ${Math.min(8, Math.max(1, Math.ceil((elapsed / lastTime) * 8)))} / 8`;
      if (elapsed > lastTime + 1.5) finishGame();
    }

    if (!finished) raf = requestAnimationFrame(draw);
  };

  const begin = () => {
    if (phase !== "ready" || disposed) return;
    phase = "countdown";
    ready.classList.add("is-hidden");
    countdownEl.classList.remove("is-hidden");
    chartStart = performance.now();
    flashEl.classList.add("is-on");
    window.setTimeout(() => flashEl.classList.remove("is-on"), 500);
    api.audio.start();
    api.audio.playSfx("whoosh");
    startTimeout = window.setTimeout(() => {
      if (disposed || phase !== "countdown") return;
      phase = "playing";
      chartStart = performance.now();
      countdownEl.classList.add("is-hidden");
      flashEl.classList.add("is-on");
      window.setTimeout(() => flashEl.classList.remove("is-on"), 380);
      lastBeat = -1;
    }, 2920);
  };

  startButton.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    if (navigator.vibrate) navigator.vibrate(10);
    pulseElement(startButton);
    begin();
  });
  startButton.addEventListener("click", (event) => {
    // pointerdown handles touch; click catches keyboard.
    if (phase === "ready") begin();
  });

  const onPadDown = (event) => {
    event.preventDefault();
    const lane = Number(event.currentTarget.dataset.lane);
    pressLane(lane);
  };
  pads.forEach((pad) => {
    pad.addEventListener("pointerdown", onPadDown);
  });

  const keyMap = { KeyA: 0, KeyS: 1, KeyD: 2, KeyF: 3, ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3 };
  const onKey = (event) => {
    if (event.repeat) return;
    if (event.code === "Space" && phase === "ready") {
      event.preventDefault();
      begin();
      return;
    }
    const lane = keyMap[event.code];
    if (lane === undefined) return;
    event.preventDefault();
    pressLane(lane, true);
    const pad = pads[lane];
    pad.classList.add("is-key");
    window.setTimeout(() => pad.classList.remove("is-key"), 140);
  };
  window.addEventListener("keydown", onKey);

  ready.classList.add("is-visible");
  startTimeout = window.setTimeout(() => {
    if (phase === "ready") startButton.focus({ preventScroll: true });
  }, 500);

  raf = requestAnimationFrame(draw);

  return () => {
    disposed = true;
    finished = true;
    phase = "finished";
    cancelAnimationFrame(raf);
    clearTimeout(startTimeout);
    resizeObserver?.disconnect();
    window.removeEventListener("keydown", onKey);
    pads.forEach((pad) => pad.removeEventListener("pointerdown", onPadDown));
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  };
}
