import { clamp, rand, $, $$ } from "../core/utils.js";
import { toast, burst, pulseElement } from "../core/fx.js";
import { STAMP_KEYS, stampSvg, svgToDataUrl, preloadStamps, makeThumbnail } from "../core/art.js";

const COLORS = [
  "#ff7e9e", "#ff9f68", "#ffd45e", "#9cdf87", "#61cdb5", "#6ec8ef",
  "#8f9ff0", "#bd8fe8", "#ff8bd2", "#8e6b57", "#574a76", "#fffdf8",
];

const TOOL_META = {
  rainbow: { name: "彩虹笔", icon: "🌈" },
  paint: { name: "蜡笔", icon: "🖍" },
  bubble: { name: "泡泡笔", icon: "🫧" },
  star: { name: "星星笔", icon: "✨" },
  stamp: { name: "小印章", icon: "🌸" },
};

const STAMP_LABELS = {
  flower: "小花",
  butterfly: "蝴蝶",
  ladybug: "瓢虫",
  mushroom: "蘑菇",
  star: "星星",
  heart: "爱心",
  rainbow: "彩虹",
  bee: "蜜蜂",
};

const STAMP_EMOJI = {
  flower: "🌸",
  butterfly: "🦋",
  ladybug: "🐞",
  mushroom: "🍄",
  star: "⭐",
  heart: "💖",
  rainbow: "🌈",
  bee: "🐝",
};

function drawPaper(ctx, w, h) {
  const paper = ctx.createLinearGradient(0, 0, w, h);
  paper.addColorStop(0, "#fffaf1");
  paper.addColorStop(0.48, "#fffdf7");
  paper.addColorStop(1, "#fff3e3");
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, w, h);

  // Fine sugar-paper speckles.
  for (let i = 0; i < Math.floor((w * h) / 3600); i += 1) {
    const x = (i * 97.31 + 13) % w;
    const y = (i * 63.77 + 27) % h;
    ctx.fillStyle = i % 3 === 0 ? "rgba(255,178,190,.25)" : "rgba(150,111,188,.12)";
    ctx.beginPath();
    ctx.arc(x, y, i % 7 === 0 ? 1.4 : 0.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Faint sketchy flowers in the corners.
  ctx.save();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(157,128,184,.11)";
  const doodleFlower = (x, y, scale) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    for (let i = 0; i < 5; i += 1) {
      ctx.rotate((Math.PI * 2) / 5);
      ctx.beginPath();
      ctx.ellipse(0, -30, 16, 27, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 40);
    ctx.quadraticCurveTo(12, 90, -8, 138);
    ctx.stroke();
    ctx.restore();
  };
  doodleFlower(64, h - 100, 0.9);
  doodleFlower(w - 70, h - 130, 1.25);
  doodleFlower(w * 0.2, h * 0.15, 0.55);
  ctx.restore();

  // Pale rainbow arc.
  ctx.save();
  ctx.lineCap = "round";
  const arcColors = ["#ffb7cd", "#ffd6a0", "#ffeb9e", "#bdebc7", "#b9e3f6", "#d4c2f6"];
  arcColors.forEach((color, i) => {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.12;
    ctx.lineWidth = 14;
    ctx.arc(w * 0.17, h * 0.52, 100 - i * 12, Math.PI * 1.05, Math.PI * 1.65);
    ctx.stroke();
  });
  ctx.restore();

  // A tiny corner label.
  ctx.save();
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = "#7d5ca8";
  ctx.font = "800 14px 'Yuanti SC', 'PingFang SC', sans-serif";
  ctx.textAlign = "right";
  ctx.fillText("莉莉兰 · 小小画坊", w - 28, h - 22);
  ctx.restore();

  // A soft doodle border.
  ctx.save();
  ctx.strokeStyle = "rgba(174,142,200,.11)";
  ctx.lineWidth = 2;
  ctx.setLineDash([3, 12]);
  ctx.strokeRect(16, 16, w - 32, h - 32);
  ctx.restore();
}

function makeStar(ctx, x, y, radius, color, rotation = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? radius : radius * 0.45;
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

function makePetalStarBrushDot(ctx, point) {
  const { x, y, r, angle, color } = point;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.shadowColor = color;
  ctx.shadowBlur = 10;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    ctx.moveTo(px + Math.cos(a - Math.PI / 2) * r * 0.25, py + Math.sin(a - Math.PI / 2) * r * 0.25);
    ctx.arc(px, py, r * 0.55, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.65)";
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function mountDraw(stage, api) {
  let canvas = null;
  let ctx = null;
  let shell = null;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let resizeObserver = null;
  let disposed = false;
  let activePointer = null;
  let drawing = false;
  let currentStroke = null;
  const history = [];
  let tool = "rainbow";
  let color = COLORS[0];
  let brushSize = 12;
  let stampKey = "flower";
  let stampImages = new Map();
  let stampsReady = false;
  let clearArmed = false;
  let clearTimer = 0;
  let lastSoundAt = 0;
  let currentPointer = { x: 0, y: 0 };
  let hasMoved = false;

  stage.innerHTML = `
    <div class="draw-game">
      <div class="draw-top">
        <div class="draw-heading">
          <span class="draw-kicker">✦ 彩虹涂鸦坊</span>
          <h3>把梦画在纸上</h3>
          <p>选一支喜欢的笔，随便画！画错了也没关系。</p>
        </div>
        <div class="draw-actions">
          <button class="draw-action draw-undo" type="button" aria-label="撤销上一笔">
            <svg class="icon" aria-hidden="true"><use href="#icon-undo"></use></svg><span>撤销</span>
          </button>
          <button class="draw-action draw-clear" type="button" aria-label="清空画纸">
            <svg class="icon" aria-hidden="true"><use href="#icon-trash"></use></svg><span>清空</span>
          </button>
          <button class="draw-action draw-save" type="button" aria-label="保存画作">
            <svg class="icon" aria-hidden="true"><use href="#icon-download"></use></svg><span>保存</span>
          </button>
          <button class="draw-finish" type="button">画好啦 <span>✦</span></button>
        </div>
      </div>
      <div class="draw-canvas-shell">
        <div class="draw-canvas-frame">
          <canvas class="draw-canvas" aria-label="绘画画布"></canvas>
          <div class="draw-tool-indicator"><span class="draw-tool-icon">🌈</span><b>彩虹笔</b><i>中号</i></div>
          <div class="draw-canvas-note" aria-hidden="true">✦ 这里是你的小小画纸 ✦</div>
        </div>
      </div>
      <div class="draw-dock">
        <div class="draw-dock-section draw-tools-section">
          <span class="draw-section-label">画笔</span>
          <div class="draw-tools" role="group" aria-label="选择画笔">
            ${Object.entries(TOOL_META)
              .filter(([key]) => key !== "stamp")
              .map(
                ([key, meta]) => `<button class="draw-tool ${key === "rainbow" ? "is-active" : ""}" type="button" data-tool="${key}" aria-pressed="${key === "rainbow"}"><span>${meta.icon}</span><small>${meta.name}</small></button>`,
              )
              .join("")}
          </div>
        </div>
        <div class="draw-dock-section draw-colors-section">
          <span class="draw-section-label">颜色</span>
          <div class="draw-colors" role="group" aria-label="选择颜色">
            ${COLORS.map(
              (value, i) => `<button type="button" class="draw-color ${i === 0 ? "is-active" : ""}" data-color="${value}" style="--c:${value}" aria-label="选择颜色 ${i + 1}"></button>`,
            ).join("")}
          </div>
        </div>
        <div class="draw-dock-section draw-size-section">
          <span class="draw-section-label">大小</span>
          <div class="draw-sizes" role="group" aria-label="选择笔触大小">
            <button type="button" class="draw-size" data-size="6" aria-label="小笔触"><i></i></button>
            <button type="button" class="draw-size is-active" data-size="12" aria-label="中笔触"><i></i></button>
            <button type="button" class="draw-size" data-size="20" aria-label="大笔触"><i></i></button>
          </div>
        </div>
        <div class="draw-dock-section draw-stamps-section">
          <span class="draw-section-label">印章</span>
          <div class="draw-stamps" role="group" aria-label="选择印章">
            ${STAMP_KEYS.slice(0, 8)
              .map(
                (key) => `<button class="draw-stamp" type="button" data-stamp="${key}" aria-label="${STAMP_LABELS[key] || key}印章"><img src="${svgToDataUrl(stampSvg(key))}" alt="" draggable="false" /><small>${STAMP_LABELS[key] || "印章"}</small></button>`,
              )
              .join("")}
          </div>
        </div>
      </div>
    </div>
  `;

  const game = $(".draw-game", stage);
  canvas = $(".draw-canvas", stage);
  ctx = canvas.getContext("2d");
  shell = $(".draw-canvas-shell", stage);
  const toolIndicator = $(".draw-tool-indicator", stage);
  const toolIcon = $(".draw-tool-icon", stage);
  const toolName = $(".draw-tool-indicator b", stage);
  const toolSize = $(".draw-tool-indicator i", stage);
  const undoBtn = $(".draw-undo", stage);
  const clearBtn = $(".draw-clear", stage);
  const saveBtn = $(".draw-save", stage);
  const finishBtn = $(".draw-finish", stage);
  const brushButtons = $$(".draw-tool", stage);
  const colorButtons = $$(".draw-color", stage);
  const sizeButtons = $$(".draw-size", stage);
  const stampButtons = $$(".draw-stamp", stage);

  const updateIndicator = () => {
    const meta = TOOL_META[tool] || TOOL_META.rainbow;
    toolIcon.textContent = tool === "stamp" ? (STAMP_EMOJI[stampKey] || "🌸") : meta.icon;
    toolName.textContent = tool === "stamp" ? `${STAMP_LABELS[stampKey] || "小"}印章` : meta.name;
    toolSize.textContent = tool === "stamp" ? "印一下" : brushSize <= 7 ? "小号" : brushSize >= 18 ? "大号" : "中号";
    brushButtons.forEach((button) => {
      const active = button.dataset.tool === tool;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    colorButtons.forEach((button) => {
      button.classList.toggle("is-active", tool === "paint" && button.dataset.color === color);
    });
    stampButtons.forEach((button) => {
      button.classList.toggle("is-active", tool === "stamp" && button.dataset.stamp === stampKey);
    });
  };

  const refreshHistory = () => {
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawPaper(ctx, width, height);
    for (const command of history) {
      if (command.type === "stroke") renderStroke(command, false);
      else if (command.type === "stamp") renderStamp(command, false);
    }
    ctx.restore();
  };

  const drawLinePoint = (point, previous) => {
    if (!previous) {
      ctx.fillStyle = point.c;
      ctx.beginPath();
      ctx.arc(point.x, point.y, point.w / 2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = point.c;
    ctx.lineWidth = Math.max(0.6, (point.w + previous.w) / 2);
    ctx.shadowColor = point.c;
    ctx.shadowBlur = point.w > 15 ? 8 : 5;
    ctx.beginPath();
    ctx.moveTo(previous.x, previous.y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
    ctx.restore();
  };

  const drawBubblePoint = (point) => {
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.shadowColor = point.c;
    ctx.shadowBlur = 12;
    ctx.strokeStyle = point.c;
    ctx.fillStyle = "rgba(255,255,255,.24)";
    ctx.lineWidth = 2.2;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(0, 0, point.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = "rgba(255,255,255,.8)";
    ctx.beginPath();
    ctx.arc(-point.r * 0.3, -point.r * 0.35, point.r * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.32)";
    ctx.beginPath();
    ctx.arc(0, 0, point.r * 0.78, 0.3, 2.5);
    ctx.stroke();
    ctx.restore();
  };

  const renderStroke = (stroke, live = false) => {
    const points = stroke.points;
    if (!points.length) return;
    if (stroke.tool === "paint" || stroke.tool === "rainbow") {
      let previous = null;
      for (const point of points) {
        drawLinePoint(point, previous);
        previous = point;
      }
    } else if (stroke.tool === "bubble") {
      points.forEach(drawBubblePoint);
    } else if (stroke.tool === "star") {
      points.forEach((point) => makePetalStarBrushDot(ctx, point));
    }
  };

  const renderStamp = (command, live = false) => {
    const image = stampImages.get(command.key);
    if (!image) return;
    const size = command.size;
    ctx.save();
    ctx.translate(command.x, command.y);
    ctx.rotate(command.rotation);
    ctx.globalAlpha = 0.95;
    ctx.drawImage(image, -size / 2, -size / 2, size, size);
    ctx.restore();
    if (live) {
      const sparkles = 9;
      for (let i = 0; i < sparkles; i += 1) {
        const a = rand(0, Math.PI * 2);
        const r = rand(size * 0.3, size * 0.65);
        ctx.save();
        ctx.globalAlpha = rand(0.4, 0.9);
        ctx.fillStyle = i % 2 ? "#fff0a8" : "#ffc4dd";
        ctx.beginPath();
        ctx.arc(command.x + Math.cos(a) * r, command.y + Math.sin(a) * r, rand(1.5, 3.5), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  };

  const newStroke = (toolName, x, y, pressure) => {
    const stroke = {
      type: "stroke",
      tool: toolName,
      color,
      points: [],
      distance: 0,
      lastX: x,
      lastY: y,
    };
    const baseW = brushSize * (0.72 + pressure * 0.55);
    const point = { x, y, w: baseW, c: color, r: 0, angle: 0 };
    if (toolName === "rainbow") {
      point.c = `hsl(${(stroke.distance * 0.8) % 360} 78% 65%)`;
    } else if (toolName === "bubble") {
      point.r = rand(5, 13) + brushSize * 0.25;
      point.angle = rand(0, Math.PI * 2);
    } else if (toolName === "star") {
      point.r = rand(5, 11) + brushSize * 0.25;
      point.angle = rand(0, Math.PI * 2);
    }
    stroke.points.push(point);
    return stroke;
  };

  const addPoint = (stroke, x, y, pressure) => {
    const dx = x - stroke.lastX;
    const dy = y - stroke.lastY;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.5) return false;
    stroke.distance += dist;
    const aw = brushSize * (0.72 + pressure * 0.55);
    const point = { x, y, w: aw, c: color, r: 0, angle: 0 };
    if (stroke.tool === "rainbow") {
      point.c = `hsl(${(stroke.distance * 0.8 + 30) % 360} 80% 66%)`;
    } else if (stroke.tool === "bubble") {
      const minGap = Math.max(12, brushSize * 1.15);
      if (dist < minGap && stroke.points.length > 1) return false;
      point.r = rand(5, 12) + brushSize * 0.22;
      point.angle = rand(0, Math.PI * 2);
    } else if (stroke.tool === "star") {
      const minGap = Math.max(14, brushSize * 1.35);
      if (dist < minGap && stroke.points.length > 1) return false;
      point.r = rand(4, 10) + brushSize * 0.2;
      point.angle = rand(0, Math.PI * 2);
    }
    stroke.lastX = x;
    stroke.lastY = y;
    stroke.points.push(point);
    return true;
  };

  const drawNewPoints = (stroke) => {
    if (stroke.tool === "paint" || stroke.tool === "rainbow") {
      const lastIndex = stroke._renderedIndex ?? 0;
      let previous = lastIndex > 0 ? stroke.points[lastIndex - 1] : null;
      for (let i = lastIndex; i < stroke.points.length; i += 1) {
        const point = stroke.points[i];
        drawLinePoint(point, previous);
        previous = point;
      }
      stroke._renderedIndex = stroke.points.length;
    } else {
      const lastIndex = stroke._renderedIndex ?? 0;
      for (let i = lastIndex; i < stroke.points.length; i += 1) {
        if (stroke.tool === "bubble") drawBubblePoint(stroke.points[i]);
        else makePetalStarBrushDot(ctx, stroke.points[i]);
      }
      stroke._renderedIndex = stroke.points.length;
    }
  };

  const setTool = (nextTool) => {
    tool = nextTool;
    api.audio.playSfx("tap");
    updateIndicator();
  };

  const chooseColor = (nextColor) => {
    color = nextColor;
    tool = "paint";
    api.audio.playSfx("tap");
    updateIndicator();
  };

  const chooseSize = (nextSize) => {
    brushSize = nextSize;
    sizeButtons.forEach((button) => button.classList.toggle("is-active", Number(button.dataset.size) === brushSize));
    api.audio.playSfx("tap");
    updateIndicator();
  };

  const chooseStamp = (key) => {
    stampKey = key;
    tool = "stamp";
    api.audio.playSfx("pop");
    updateIndicator();
  };

  const getPos = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: clamp(event.clientX - rect.left, 0, rect.width),
      y: clamp(event.clientY - rect.top, 0, rect.height),
      pressure: event.pointerType === "mouse" ? 0.55 : clamp(event.pressure || 0.5, 0.1, 1),
    };
  };

  const startDraw = (event) => {
    if (disposed || drawing) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    const pos = getPos(event);
    hasMoved = false;
    currentPointer = { x: pos.x, y: pos.y };
    if (tool === "stamp") {
      const command = {
        type: "stamp",
        key: stampKey,
        x: pos.x,
        y: pos.y,
        size: brushSize <= 7 ? 74 : brushSize >= 18 ? 142 : 108,
        rotation: rand(-0.14, 0.14),
      };
      history.push(command);
      renderStamp(command, true);
      api.audio.playSfx("pop");
      const stageRect = canvas.getBoundingClientRect();
      burst(stageRect.left + pos.x, stageRect.top + pos.y, {
        count: 10,
        spread: 70,
        colors: ["#ffd66b", "#ffadc7", "#b8ebd2"],
        duration: 650,
      });
      return;
    }
    drawing = true;
    activePointer = event.pointerId;
    canvas.setPointerCapture?.(event.pointerId);
    currentStroke = newStroke(tool, pos.x, pos.y, pos.pressure);
    history.push(currentStroke);
    drawNewPoints(currentStroke);
    api.audio.playSfx("draw", { pitch: 500 + pos.x });
    lastSoundAt = performance.now();
  };

  const moveDraw = (event) => {
    if (!drawing || !currentStroke || event.pointerId !== activePointer) return;
    event.preventDefault();
    const events = event.getCoalescedEvents ? event.getCoalescedEvents() : [event];
    let added = false;
    for (const pointerEvent of events) {
      const pos = getPos(pointerEvent);
      currentPointer = { x: pos.x, y: pos.y };
      if (addPoint(currentStroke, pos.x, pos.y, pos.pressure)) added = true;
    }
    if (!added) return;
    hasMoved = true;
    drawNewPoints(currentStroke);
    if (performance.now() - lastSoundAt > 90) {
      lastSoundAt = performance.now();
      api.audio.playSfx("draw", { pitch: 500 + currentPointer.x });
    }
  };

  const endDraw = (event) => {
    if (event && event.pointerId !== activePointer) return;
    if (!drawing) return;
    drawing = false;
    activePointer = null;
    if (currentStroke) {
      delete currentStroke._renderedIndex;
      currentStroke = null;
    }
    canvas.releasePointerCapture?.(event?.pointerId);
  };

  const undo = () => {
    if (!history.length) {
      toast("还没有画呢，先画一笔吧！", { icon: "✦" });
      return;
    }
    history.pop();
    refreshHistory();
    api.audio.playSfx("undo");
    pulseElement(undoBtn);
  };

  const clearPaper = () => {
    if (!clearArmed) {
      clearArmed = true;
      clearBtn.classList.add("is-armed");
      clearBtn.querySelector("span").textContent = "再点一次";
      api.audio.playSfx("tap");
      clearTimer = window.setTimeout(() => {
        clearArmed = false;
        clearBtn.classList.remove("is-armed");
        clearBtn.querySelector("span").textContent = "清空";
      }, 3200);
      return;
    }
    history.length = 0;
    refreshHistory();
    clearArmed = false;
    clearBtn.classList.remove("is-armed");
    clearBtn.querySelector("span").textContent = "清空";
    window.clearTimeout(clearTimer);
    api.audio.playSfx("whoosh");
    toast("画纸又变得白白净净啦", { icon: "🧻" });
  };

  const save = () => {
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `我的莉莉兰画作-${new Date().toISOString().slice(0, 10)}.png`;
    try {
      link.href = canvas.toDataURL("image/png");
      link.click();
      api.audio.playSfx("sparkle");
      toast("画作已经保存啦！", { icon: "💾" });
    } catch {
      toast("这次没有保存成功，再试一次吧", { icon: "✦" });
    }
  };

  const finish = () => {
    if (disposed) return;
    if (!history.length) {
      toast("先画一点小东西，再把它挂起来吧！", { icon: "🌈" });
      pulseElement(finishBtn);
      return;
    }
    burst(window.innerWidth / 2, window.innerHeight * 0.4, {
      count: 26,
      spread: 220,
      emojis: ["✨", "🎨", "🦋"],
      duration: 1100,
    });
    api.audio.playSfx("success");
    const preview = makeThumbnail(canvas, 440, 320);
    api.finish({
      stars: 3,
      title: "小小画家诞生啦！",
      message: "这幅画已经被挂到莉莉兰的画廊里，闪闪说它会一直发光。",
      stat: `留下了 ${history.length} 笔魔法 · 画纸 ${Math.round(width)} × ${Math.round(height)}`,
      previewImage: preview,
      gameId: "draw",
    });
  };

  const resize = () => {
    if (!shell) return;
    const nextW = Math.max(240, shell.clientWidth);
    const nextH = Math.max(220, shell.clientHeight);
    if (!nextW || !nextH) return;
    width = nextW;
    height = nextH;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    refreshHistory();
  };

  // Load stamp images asynchronously; buttons already show inline previews.
  preloadStamps(STAMP_KEYS).then((images) => {
    if (disposed) return;
    stampImages = images;
    stampsReady = true;
    refreshHistory();
  });

  brushButtons.forEach((button) => button.addEventListener("click", () => setTool(button.dataset.tool)));
  colorButtons.forEach((button) => button.addEventListener("click", () => chooseColor(button.dataset.color)));
  sizeButtons.forEach((button) => button.addEventListener("click", () => chooseSize(Number(button.dataset.size))));
  stampButtons.forEach((button) =>
    button.addEventListener("click", () => {
      if (!stampsReady && !stampImages.has(button.dataset.stamp)) {
        toast("小印章正在飞过来，稍等一下～", { icon: "🌸" });
      }
      chooseStamp(button.dataset.stamp);
    }),
  );
  undoBtn.addEventListener("click", undo);
  clearBtn.addEventListener("click", clearPaper);
  saveBtn.addEventListener("click", save);
  finishBtn.addEventListener("click", finish);
  const onPointerLeave = (event) => {
    if (drawing) endDraw(event);
  };
  canvas.addEventListener("pointerdown", startDraw);
  canvas.addEventListener("pointermove", moveDraw);
  canvas.addEventListener("pointerup", endDraw);
  canvas.addEventListener("pointercancel", endDraw);
  canvas.addEventListener("pointerleave", onPointerLeave);
  const onKey = (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      undo();
    }
  };
  window.addEventListener("keydown", onKey);
  resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(shell);
  resize();
  updateIndicator();

  return () => {
    disposed = true;
    window.clearTimeout(clearTimer);
    resizeObserver?.disconnect();
    window.removeEventListener("keydown", onKey);
    canvas.removeEventListener("pointerdown", startDraw);
    canvas.removeEventListener("pointermove", moveDraw);
    canvas.removeEventListener("pointerup", endDraw);
    canvas.removeEventListener("pointercancel", endDraw);
    canvas.removeEventListener("pointerleave", onPointerLeave);
    undoBtn.removeEventListener("click", undo);
    clearBtn.removeEventListener("click", clearPaper);
    saveBtn.removeEventListener("click", save);
    finishBtn.removeEventListener("click", finish);
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  };
}
