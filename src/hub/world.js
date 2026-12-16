import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { clamp, isReducedMotion, rand, choose, isCoarsePointer } from "../core/utils.js";
import { isIPadDevice, isTabletDevice } from "../core/device.js";

const STATION_DATA = [
  {
    id: "rhythm",
    name: "星光音乐会",
    action: "敲响花朵小鼓",
    order: "01",
    color: 0xff9fc3,
    css: "#ff7ea9",
    soft: "#ffe3ed",
    pos: [-4.9, 0, -0.9],
  },
  {
    id: "seek",
    name: "萤光寻宝",
    action: "寻找躲猫猫的朋友",
    order: "02",
    color: 0xffd06b,
    css: "#eeaa39",
    soft: "#fff0c7",
    pos: [4.9, 0, -0.9],
  },
  {
    id: "draw",
    name: "彩虹涂鸦坊",
    action: "画出彩色的梦",
    order: "03",
    color: 0xc0a7ff,
    css: "#8d72dc",
    soft: "#eee6ff",
    pos: [-4.4, 0, -3.55],
  },
  {
    id: "build",
    name: "虫虫小花园",
    action: "盖一座蘑菇小屋",
    order: "04",
    color: 0xffbc85,
    css: "#ec8d50",
    soft: "#ffe9d4",
    pos: [4.4, 0, -3.55],
  },
  {
    id: "puzzle",
    name: "彩虹果冻拼图",
    action: "把画儿拼完整",
    order: "05",
    color: 0x8fe1c7,
    css: "#38ad91",
    soft: "#dcf7ee",
    pos: [-2.9, 0, -5.3],
  },
  {
    id: "bounce",
    name: "露珠弹弹乐",
    action: "把露珠弹向星星",
    order: "06",
    color: 0x9ed8ff,
    css: "#3f9bda",
    soft: "#dff3ff",
    pos: [2.9, 0, -5.3],
  },
];

const FRIEND_LINES = {
  ladybug: ["点点：我发现一片超级软的叶子！", "点点：数一数我背上有几颗小星星？"],
  bee: ["蜜蜜：嗡嗡嗡～花儿今天好香呀！", "蜜蜜：要不要一起去采花蜜？"],
  butterfly: ["蝶蝶：我的翅膀像不像小彩虹？", "蝶蝶：飞起来的时候，风是甜的！"],
  snail: ["慢慢：别着急，慢慢走也会到达哦。", "慢慢：我的小房子今天也很闪亮。"],
};

const MASCOT_LINES = [
  "闪闪：欢迎来到莉莉兰！每一颗星星都藏着一个快乐的小秘密。",
  "闪闪：玩小游戏可以收集星星，点亮我们的许愿树！",
  "闪闪：别怕拼错，再来一次就好啦。",
  "闪闪：你听见了吗？花朵们在唱摇篮曲。",
  "闪闪：今天也要开开心心地玩哦！",
];

const clamp01 = (v) => clamp(v, 0, 1);
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

function standard(color, options = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: options.roughness ?? 0.72,
    metalness: options.metalness ?? 0,
    flatShading: options.flatShading ?? false,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
    emissive: options.emissive ?? 0x000000,
    emissiveIntensity: options.emissiveIntensity ?? 0,
    side: options.side ?? THREE.FrontSide,
    depthWrite: options.depthWrite ?? true,
    toneMapped: options.toneMapped ?? true,
  });
}

function basicGlow(color, opacity = 1) {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: opacity < 1,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
}

function makeStarShape(outer = 0.2, inner = 0.085) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

function makeStarMesh(color, outer = 0.2, inner = 0.085, depth = 0.035) {
  const geometry = new THREE.ExtrudeGeometry(makeStarShape(outer, inner), {
    depth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.012,
    bevelThickness: 0.01,
  });
  geometry.center();
  const material = standard(color, { roughness: 0.3, metalness: 0.15, emissive: color, emissiveIntensity: 0.25 });
  return new THREE.Mesh(geometry, material);
}

function addObject(parent, geometry, material, position = [0, 0, 0], options = {}) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  if (options.rotation) mesh.rotation.set(...options.rotation);
  if (options.scale) mesh.scale.set(...options.scale);
  if (options.castShadow) mesh.castShadow = true;
  if (options.receiveShadow) mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function canvasTexture(width, height, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function glowTexture() {
  return canvasTexture(128, 128, (ctx, w, h) => {
    const gradient = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.22, "rgba(255,255,255,0.95)");
    gradient.addColorStop(0.5, "rgba(255,255,255,0.35)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
  });
}

function sparkTexture() {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.translate(w / 2, h / 2);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, w / 2);
    glow.addColorStop(0, "rgba(255,255,255,0.95)");
    glow.addColorStop(0.35, "rgba(255,255,255,0.35)");
    glow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.fillStyle = "rgba(255,255,255,1)";
    ctx.beginPath();
    ctx.moveTo(0, -46);
    ctx.quadraticCurveTo(5, -5, 46, 0);
    ctx.quadraticCurveTo(5, 5, 0, 46);
    ctx.quadraticCurveTo(-5, 5, -46, 0);
    ctx.quadraticCurveTo(-5, -5, 0, -46);
    ctx.fill();
  });
}

function cloudTexture() {
  return canvasTexture(512, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const blobs = [
      [122, 152, 86],
      [185, 122, 94],
      [262, 142, 104],
      [340, 118, 76],
      [395, 158, 72],
      [260, 180, 84],
      [170, 184, 74],
    ];
    blobs.forEach(([x, y, r]) => {
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
      gradient.addColorStop(0, "rgba(255,255,255,0.82)");
      gradient.addColorStop(0.55, "rgba(255,255,255,0.5)");
      gradient.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    });
  });
}

function rainbowTexture() {
  return canvasTexture(1024, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const colors = [
      "rgba(255,138,164,.45)",
      "rgba(255,190,128,.42)",
      "rgba(255,230,142,.4)",
      "rgba(150,222,173,.38)",
      "rgba(142,204,240,.36)",
      "rgba(196,166,245,.34)",
    ];
    ctx.lineCap = "round";
    colors.forEach((color, i) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 26;
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.94, w * 0.42 - i * 26, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
    });
    ctx.globalCompositeOperation = "destination-in";
    const fade = ctx.createLinearGradient(0, 0, 0, h);
    fade.addColorStop(0, "rgba(255,255,255,0)");
    fade.addColorStop(0.32, "rgba(255,255,255,.9)");
    fade.addColorStop(0.8, "rgba(255,255,255,.7)");
    fade.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, h);
  });
}

function balloonTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#ffc2b5";
    ctx.fillRect(0, 0, w, h);
    const stripeColors = ["#ffe8c9", "#b9e8d6", "#ffb7c9", "#cab8f2", "#ffdd95"];
    const stripeWidth = w / 10;
    for (let i = 0; i < 5; i += 1) {
      ctx.fillStyle = stripeColors[i];
      ctx.fillRect(i * stripeWidth * 2, 0, stripeWidth, h);
    }
    const shade = ctx.createLinearGradient(0, 0, w, 0);
    shade.addColorStop(0, "rgba(80,50,100,.25)");
    shade.addColorStop(0.35, "rgba(255,255,255,.18)");
    shade.addColorStop(0.58, "rgba(255,255,255,.05)");
    shade.addColorStop(1, "rgba(76,48,100,.22)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);
    const light = ctx.createRadialGradient(w * 0.32, h * 0.24, 8, w * 0.35, h * 0.28, w * 0.4);
    light.addColorStop(0, "rgba(255,255,255,.4)");
    light.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, w, h);
  });
}

function makeGlowSprite(texture, color, scale = 1, opacity = 0.75) {
  const material = new THREE.SpriteMaterial({
    map: texture,
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(scale, scale, 1);
  return sprite;
}

function makeLabelSprite(station, isCompact) {
  const texture = canvasTexture(768, 240, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const x = 20;
    const y = 20;
    const width = w - 40;
    const height = h - 40;
    ctx.save();
    ctx.shadowColor = "rgba(74, 45, 108, 0.22)";
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 8;
    const radius = 70;
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + width, y, x + width, y + height, radius);
    ctx.arcTo(x + width, y + height, x, y + height, radius);
    ctx.arcTo(x, y + height, x, y, radius);
    ctx.arcTo(x, y, x + width, y, radius);
    ctx.closePath();
    ctx.fillStyle = "rgba(255, 250, 242, 0.94)";
    ctx.fill();
    ctx.restore();

    const iconX = x + 84;
    const iconY = y + height / 2;
    ctx.beginPath();
    ctx.arc(iconX, iconY, 52, 0, Math.PI * 2);
    ctx.fillStyle = station.css;
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    ctx.font = "800 36px 'PingFang SC', 'Hiragino Sans GB', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(station.order, iconX, iconY + 1);

    ctx.textAlign = "left";
    ctx.fillStyle = "#4a356b";
    ctx.font = "800 50px 'Yuanti SC', 'PingFang SC', 'Hiragino Sans GB', sans-serif";
    ctx.fillText(station.name, iconX + 82, iconY - 15);
    ctx.fillStyle = "rgba(90, 68, 120, 0.62)";
    ctx.font = "500 27px 'PingFang SC', 'Hiragino Sans GB', sans-serif";
    ctx.fillText(station.action, iconX + 82, iconY + 33);

    const dotX = x + width - 58;
    ctx.beginPath();
    ctx.arc(dotX, iconY, 8, 0, Math.PI * 2);
    ctx.fillStyle = station.css;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(dotX, iconY, 15, 0, Math.PI * 2);
    ctx.strokeStyle = `${station.css}66`;
    ctx.lineWidth = 2;
    ctx.stroke();
  });
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  });
  const sprite = new THREE.Sprite(material);
  const scale = isCompact ? 1.9 : 2.55;
  sprite.scale.set(scale, scale * 0.3125, 1);
  sprite.renderOrder = 30;
  return sprite;
}

export class DreamGardenWorld {
  #anchorScratch = null;

  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.reducedMotion = isReducedMotion();
    this.isIPad = isIPadDevice();
    this.isTablet = isTabletDevice();
    // Tablets follow the low-cost profile: no shadows, no real-time point
    // lights, merged static geometry and a slightly smaller internal buffer.
    this.isCompact = window.innerWidth < 820 || this.isTablet;
    this.isCoarse = isCoarsePointer() || this.isIPad;
    this.viewport = this.#measureViewport();
    // Keep the low-poly world crisp while guaranteeing a fixed GPU pixel
    // budget. A 4K viewport or Retina iPad simply renders the 3D layer at a
    // lower internal resolution (DOM text and controls stay razor sharp).
    this.maxPixelBudget = this.isTablet ? 1_500_000 : 2_050_000;
    this.maxPixelRatio = this.isTablet ? 1.15 : 1.25;
    this.pixelRatioCap = this.#computePixelRatioCap(this.viewport.width, this.viewport.height);
    this.qualityGovernorLocked = false;
    this.batching = { groups: 0, meshesRemoved: 0 };
    this.quality = {
      bloom: false,
      pixelRatio: Math.min(window.devicePixelRatio || 1, this.pixelRatioCap),
      shadows: !this.isCompact,
      tier: this.isTablet ? "tablet" : this.isCompact ? "mobile" : "balanced",
    };
    this.perfMonitor = {
      active: false,
      warmup: 0,
      samples: 0,
      total: 0,
      stage: 0,
      done: false,
    };
    this.fxLayer = document.getElementById("fx-layer");
    this.entered = false;
    this.enterTime = -20;
    this.paused = false;
    this.running = false;
    this.contextLost = false;
    this.destroyed = false;
    this.elapsed = 0;
    this.lastFrame = 0;
    this.pointer = new THREE.Vector2(-10, -10);
    this.pointerNdc = new THREE.Vector2(0, 0);
    this.pointerSmooth = new THREE.Vector2(0, 0);
    this.interactive = [];
    this.stationNodes = new Map();
    this.friendNodes = [];
    this.fireworkBursts = [];
    this.hovered = null;
    this.tooltip = document.getElementById("world-tooltip");
    this.glowTex = glowTexture();
    this.sparkTex = sparkTexture();
    this.cloudTex = cloudTexture();
    this.rainbowTex = rainbowTexture();
    this.balloonTex = balloonTexture();
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x8c7ab8, 23, 58);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
    this.camera.position.set(0, 5.8, 17);
    this.cameraLook = new THREE.Vector3(0, 2.4, -1.3);
    this.cameraLookSmooth = this.cameraLook.clone();

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.pixelRatioCap));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.82;
    this.renderer.shadowMap.enabled = !this.isCompact;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.raycaster = new THREE.Raycaster();
    this.raycaster.params.Sprite = { threshold: 0.2 };

    this.setupLights();
    this.buildSky();
    this.buildIsland();
    this.buildTree();
    this.buildStations();
    this.buildMascot();
    this.buildFriends();
    this.buildAtmosphere();
    if (this.isTablet) this.#batchStaticScene();
    this.setupPostprocessing();
    this.bindEvents();
    this.resize();
    this.animate = this.animate.bind(this);
    this.running = true;
    this.lastFrame = performance.now();
    this.rafId = requestAnimationFrame(this.animate);
  }

  setupLights() {
    this.hemi = new THREE.HemisphereLight(0xfff2d4, 0x345b59, 0.78);
    this.scene.add(this.hemi);

    const ambient = new THREE.AmbientLight(0xffe1ef, 0.12);
    this.scene.add(ambient);

    this.sun = new THREE.DirectionalLight(0xffedc0, 2.65);
    this.sun.position.set(-7, 11, 8);
    this.sun.castShadow = !this.isCompact;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 35;
    this.sun.shadow.camera.left = -10;
    this.sun.shadow.camera.right = 10;
    this.sun.shadow.camera.top = 12;
    this.sun.shadow.camera.bottom = -5;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun);

    const rim = new THREE.DirectionalLight(0xff9dbe, 0.5);
    rim.position.set(9, 4, -7);
    this.scene.add(rim);

    const fill = new THREE.DirectionalLight(0x78cebb, 0.24);
    fill.position.set(2, 2, 7);
    this.scene.add(fill);
  }

  buildSky() {
    const skyGeo = new THREE.SphereGeometry(46, 48, 32);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x4e64bf) },
        midColor: { value: new THREE.Color(0x9878ca) },
        bottomColor: { value: new THREE.Color(0xffb09e) },
        sunColor: { value: new THREE.Color(0xffe39e) },
      },
      vertexShader: `
        varying vec3 vWorldPosition;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 bottomColor;
        uniform vec3 sunColor;
        varying vec3 vWorldPosition;
        void main() {
          vec3 dir = normalize(vWorldPosition);
          float h = clamp(dir.y * 0.85 + 0.15, 0.0, 1.0);
          vec3 color = mix(bottomColor, midColor, smoothstep(0.0, 0.42, h));
          color = mix(color, topColor, smoothstep(0.38, 0.95, h));
          float sun = pow(max(dot(dir, normalize(vec3(0.52, 0.36, -0.78))), 0.0), 42.0);
          color = mix(color, sunColor, sun * 0.44);
          gl_FragColor = vec4(color, 1.0);
        }
      `,
    });
    this.sky = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.sky);

    const sunSprite = makeGlowSprite(this.glowTex, 0xfff2b5, 13, 0.6);
    sunSprite.position.set(11.5, 9.5, -24);
    this.scene.add(sunSprite);
    const sunHalo = makeGlowSprite(this.glowTex, 0xffb8cf, 22, 0.26);
    sunHalo.position.copy(sunSprite.position);
    this.scene.add(sunHalo);

    this.clouds = [];
    const cloudSpots = [
      [-12, 8.2, -18, 10, 5.5, 0.56],
      [10, 10.5, -22, 13, 6.5, 0.48],
      [-2, 12, -26, 17, 7.8, 0.34],
      [17, 6.2, -20, 8, 4.2, 0.4],
      [-19, 5.6, -14, 8, 4.4, 0.34],
      [4, 15, -30, 22, 9, 0.25],
    ];
    cloudSpots.forEach(([x, y, z, w, h, opacity], index) => {
      const material = new THREE.SpriteMaterial({
        map: this.cloudTex,
        color: index % 2 === 0 ? 0xfff1f5 : 0xf6e9ff,
        transparent: true,
        opacity,
        depthWrite: false,
        toneMapped: false,
      });
      const sprite = new THREE.Sprite(material);
      sprite.position.set(x, y, z);
      sprite.scale.set(w, h, 1);
      sprite.userData.baseX = x;
      sprite.userData.speed = 0.09 + index * 0.014;
      sprite.userData.phase = rand(0, Math.PI * 2);
      this.clouds.push(sprite);
      this.scene.add(sprite);
    });

    const starGeometry = new THREE.BufferGeometry();
    const starCount = 150;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i += 1) {
      const radius = rand(22, 35);
      const theta = rand(Math.PI * 0.13, Math.PI * 0.88);
      const phi = rand(-0.9, 2.7);
      positions[i * 3] = Math.cos(phi) * Math.sin(theta) * radius;
      positions[i * 3 + 1] = Math.cos(theta) * -radius * 0.8 + 10;
      positions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * radius - 4;
      const shade = rand(0.65, 1);
      colors[i * 3] = 1;
      colors[i * 3 + 1] = 0.93 * shade;
      colors[i * 3 + 2] = 0.8;
    }
    starGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    starGeometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    this.skyStars = new THREE.Points(
      starGeometry,
      new THREE.PointsMaterial({
        size: 0.22,
        map: this.sparkTex,
        transparent: true,
        opacity: 0.7,
        vertexColors: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    );
    this.scene.add(this.skyStars);

    const rainbow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.rainbowTex,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    rainbow.position.set(-1.6, 5.2, -27);
    rainbow.scale.set(19, 9.5, 1);
    this.scene.add(rainbow);
    this.skyRainbow = rainbow;

    this.balloons = [];
    const balloonConfigs = [
      [-10.2, 7.2, -15.5, 1.0, 0.6],
      [10.4, 8.8, -18.0, 0.68, 1.9],
    ];
    balloonConfigs.forEach(([x, y, z, scale, phase], i) => {
      const balloon = new THREE.Group();
      const envelope = new THREE.Mesh(
        new THREE.SphereGeometry(1, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.83),
        new THREE.MeshStandardMaterial({
          map: this.balloonTex,
          roughness: 0.62,
          metalness: 0,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.95,
        }),
      );
      envelope.scale.set(1, 1.26, 1);
      envelope.castShadow = !this.isCompact;
      balloon.add(envelope);
      const neck = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.12, 0.28, 10),
        standard(i === 0 ? 0xffdfba : 0xc9b5eb, { roughness: 0.7 }),
      );
      neck.position.y = -1.22;
      balloon.add(neck);
      const basketMat = standard(0xb88768, { roughness: 0.9, flatShading: true });
      const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.22, 0.34, 8), basketMat);
      basket.position.y = -1.9;
      balloon.add(basket);
      for (const side of [-1, 1]) {
        const rope = new THREE.Mesh(
          new THREE.CylinderGeometry(0.007, 0.007, 0.5, 3),
          new THREE.MeshBasicMaterial({ color: 0x7a5f7f }),
        );
        rope.position.set(side * 0.17, -1.6, 0.05);
        rope.rotation.z = side * 0.15;
        balloon.add(rope);
      }
      const glow = makeGlowSprite(this.glowTex, 0xffdfb4, 2.8, 0.16);
      glow.position.y = 0.1;
      balloon.add(glow);
      balloon.position.set(x, y, z);
      balloon.scale.setScalar(scale);
      balloon.userData = { baseY: y, phase };
      this.scene.add(balloon);
      this.balloons.push(balloon);
    });

    this.buildDistantIslands();
  }

  buildDistantIslands() {
    this.distant = new THREE.Group();
    const configs = [
      [-15, 3.5, -23, 2.4, 0.9],
      [14, 5.0, -27, 3.2, 1.0],
      [-6, 8.2, -32, 2.0, 0.7],
      [22, 1.8, -18, 1.6, 0.6],
    ];
    configs.forEach(([x, y, z, size, speed], i) => {
      const group = new THREE.Group();
      const top = new THREE.Mesh(
        new THREE.CylinderGeometry(size, size * 1.1, 0.45, 24),
        standard(i % 2 ? 0x92d8b5 : 0x9fcfa8, { flatShading: true }),
      );
      top.position.y = 0;
      group.add(top);
      const underside = new THREE.Mesh(
        new THREE.ConeGeometry(size * 1.02, size * 1.2, 18),
        standard(i % 2 ? 0xa68bd0 : 0x7f76c6, { flatShading: true }),
      );
      underside.rotation.x = Math.PI;
      underside.position.y = -size * 0.7;
      group.add(underside);
      const tree = new THREE.Group();
      const trunk = addObject(tree, new THREE.CylinderGeometry(0.08, 0.12, 1.1, 6), standard(0x9f725c), [0, 0.7, 0]);
      trunk.castShadow = true;
      const crown = addObject(
        tree,
        new THREE.IcosahedronGeometry(0.72, 1),
        standard(i % 2 ? 0x8bd8b5 : 0xffc3d8, { flatShading: true }),
        [0, 1.55, 0],
        { scale: [1.05, 0.85, 1] },
      );
      group.add(tree);
      tree.position.set(-size * 0.2, 0.2, 0);
      const smallTree = tree.clone();
      smallTree.scale.setScalar(0.6);
      smallTree.position.set(size * 0.46, 0.15, 0.2);
      group.add(smallTree);
      group.position.set(x, y, z);
      group.userData.phase = rand(0, Math.PI * 2);
      group.userData.speed = speed;
      this.distant.add(group);
    });
    this.scene.add(this.distant);
  }

  buildIsland() {
    const island = new THREE.Group();
    this.island = island;
    this.scene.add(island);

    const undersideGeo = new THREE.SphereGeometry(8.9, 52, 26, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    const underside = new THREE.Mesh(undersideGeo, standard(0x9a82cf, { roughness: 0.9, flatShading: true }));
    underside.scale.y = 0.63;
    underside.position.y = -0.05;
    underside.receiveShadow = true;
    island.add(underside);

    const undersideLayer = new THREE.Mesh(
      new THREE.SphereGeometry(7.2, 44, 22, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      standard(0x786cc1, { roughness: 0.9, flatShading: true }),
    );
    undersideLayer.scale.y = 0.6;
    undersideLayer.position.y = -1.0;
    island.add(undersideLayer);

    const meadow = new THREE.Mesh(
      new THREE.CircleGeometry(8.85, 72),
      standard(0x5cbc87, { roughness: 0.88 }),
    );
    meadow.rotation.x = -Math.PI / 2;
    meadow.position.y = 0.03;
    meadow.receiveShadow = true;
    island.add(meadow);

    const meadowInner = new THREE.Mesh(
      new THREE.CircleGeometry(7.6, 64),
      standard(0x76c993, { roughness: 0.92 }),
    );
    meadowInner.rotation.x = -Math.PI / 2;
    meadowInner.position.y = 0.045;
    meadowInner.scale.set(0.97, 1, 1.02);
    island.add(meadowInner);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(8.85, 0.22, 12, 96),
      standard(0xffe8cc, { roughness: 0.8 }),
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.06;
    rim.receiveShadow = true;
    island.add(rim);

    // Soft patches of grass.
    const patchColors = [0xb7ebc0, 0x9ddfb7, 0xc9f0c4, 0x8bd2ad];
    for (let i = 0; i < 26; i += 1) {
      const radius = rand(0.4, 1.5);
      const angle = rand(0, Math.PI * 2);
      const dist = rand(1.1, 7.2);
      const patch = new THREE.Mesh(
        new THREE.CircleGeometry(radius, 18),
        new THREE.MeshBasicMaterial({
          color: choose(patchColors),
          transparent: true,
          opacity: rand(0.14, 0.32),
          depthWrite: false,
        }),
      );
      patch.rotation.x = -Math.PI / 2;
      patch.rotation.z = rand(0, Math.PI);
      patch.scale.y = rand(0.4, 0.8);
      patch.position.set(Math.cos(angle) * dist, 0.055, Math.sin(angle) * dist + rand(-3, 3));
      island.add(patch);
    }

    // Little hills at the back.
    const hills = [
      [-5.5, 0.1, -6.0, 4.2, 2.1, 3.1, 0x8bd3a9],
      [4.8, 0.1, -6.7, 3.8, 1.7, 2.6, 0xa6dcb4],
      [0.2, 0.1, -8.2, 4.6, 2.4, 2.4, 0x94ceb6],
    ];
    hills.forEach(([x, y, z, sx, sy, sz, color], i) => {
      const hill = new THREE.Mesh(
        new THREE.SphereGeometry(1, 28, 18),
        standard(color, { roughness: 0.9, flatShading: i === 2 }),
      );
      hill.scale.set(sx, sy, sz);
      hill.position.set(x, y, z);
      hill.receiveShadow = true;
      island.add(hill);
    });

    this.addSteppingStones(island);
    this.addGrass(island);
    this.addFlowers(island);
    this.addMushroomRing(island);

    // Hanging vines and little roots.
    const vinePositions = [
      [-7.8, 0.1, 2.5],
      [7.7, 0.1, 1.4],
      [-6.9, 0.1, -4.1],
      [6.8, 0.1, -4.6],
      [-2.6, 0.1, 7.1],
      [3.1, 0.1, 7.3],
    ];
    vinePositions.forEach(([x, y, z], i) => {
      const start = new THREE.Vector3(x, y, z);
      const end = new THREE.Vector3(x + rand(-0.7, 0.7), rand(-1.8, -0.7), z + rand(-0.2, 0.4));
      const mid = new THREE.Vector3((x + end.x) / 2 + rand(-0.3, 0.3), (y + end.y) / 2 + 0.2, (z + end.z) / 2);
      const curve = new THREE.CatmullRomCurve3([start, mid, end]);
      const geometry = new THREE.TubeGeometry(curve, 12, 0.035, 5, false);
      const vine = new THREE.Mesh(geometry, standard(0x4f9d79, { roughness: 0.9 }));
      island.add(vine);
      for (let j = 0; j < 3; j += 1) {
        const p = curve.getPoint(0.4 + j * 0.18);
        const leaf = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 6, 4),
          standard(j % 2 ? 0x72c396 : 0xa2dd9b),
        );
        leaf.scale.set(1, 0.35, 0.55);
        leaf.position.copy(p).add(new THREE.Vector3(i % 2 ? 0.12 : -0.12, 0.02, 0.05));
        island.add(leaf);
      }
    });

    // Hanging floating rock bits under the island.
    for (let i = 0; i < 8; i += 1) {
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(rand(0.12, 0.35), 0),
        standard(choose([0xb496d8, 0x8e7bc9, 0xd0a6d0]), { flatShading: true }),
      );
      rock.position.set(rand(-5, 5), rand(-3.1, -1.2), rand(-2, 4));
      rock.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
      island.add(rock);
    }
  }

  addSteppingStones(parent) {
    const pathCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.4, 0.065, 5.3),
      new THREE.Vector3(0.8, 0.065, 3.1),
      new THREE.Vector3(0.1, 0.065, 1.0),
      new THREE.Vector3(-0.3, 0.065, -1.2),
      new THREE.Vector3(0.3, 0.065, -3.6),
      new THREE.Vector3(0.1, 0.065, -5.4),
    ]);
    const stoneColors = [0xffe8c8, 0xffd8d5, 0xffeecf, 0xf5d1df];
    for (let i = 0; i < 25; i += 1) {
      const point = pathCurve.getPoint(i / 24);
      const stone = new THREE.Mesh(
        new THREE.CylinderGeometry(rand(0.22, 0.45), rand(0.26, 0.46), 0.055, 12),
        standard(choose(stoneColors), { roughness: 0.95 }),
      );
      stone.position.set(point.x + rand(-0.18, 0.18), 0.075, point.z + rand(-0.12, 0.12));
      stone.rotation.y = rand(0, Math.PI);
      stone.receiveShadow = true;
      parent.add(stone);
    }

    // Side paths to the stations.
    const branches = [
      [[-1.0, 1.0], [-2.8, 0.1], [-4.6, -0.9]],
      [[0.9, 1.0], [2.8, 0.1], [4.6, -0.9]],
      [[-0.3, -1.8], [-2.4, -2.7], [-4.1, -3.55]],
      [[0.2, -1.8], [2.4, -2.7], [4.1, -3.55]],
      [[-0.2, -4.2], [-1.3, -5.0], [-2.0, -5.9]],
      [[0.2, -4.2], [1.3, -5.0], [2.0, -5.9]],
    ];
    branches.forEach((points) => {
      const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0.07, z)));
      for (let i = 1; i < 6; i += 1) {
        const p = curve.getPoint(i / 6);
        const stone = new THREE.Mesh(
          new THREE.CylinderGeometry(rand(0.17, 0.29), rand(0.2, 0.3), 0.045, 10),
          standard(choose(stoneColors), { roughness: 0.95 }),
        );
        stone.position.set(p.x, 0.075, p.z);
        stone.rotation.y = rand(0, Math.PI);
        parent.add(stone);
      }
    });
  }

  addGrass(parent) {
    const bladeGeometry = new THREE.ConeGeometry(0.06, 0.5, 3);
    bladeGeometry.translate(0, 0.25, 0);
    const light = new THREE.MeshStandardMaterial({ color: 0x63be8d, roughness: 0.85 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x4ea77e, roughness: 0.9 });
    const count = 280;
    const positions = [
      [-7.8, -6.9],
      [7.8, 6.9],
    ];
    const lightMesh = new THREE.InstancedMesh(bladeGeometry, light, count / 2);
    const darkMesh = new THREE.InstancedMesh(bladeGeometry, dark, count / 2);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i += 1) {
      const angle = rand(0, Math.PI * 2);
      const dist = rand(2.2, 8.2);
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist * 0.86;
      dummy.position.set(x, 0.05, z);
      dummy.rotation.set(rand(-0.18, 0.18), rand(0, Math.PI * 2), rand(-0.24, 0.24));
      dummy.scale.setScalar(rand(0.45, 1.05));
      dummy.updateMatrix();
      if (i % 2 === 0) lightMesh.setMatrixAt(i / 2, dummy.matrix);
      else darkMesh.setMatrixAt(Math.floor(i / 2), dummy.matrix);
    }
    lightMesh.frustumCulled = false;
    darkMesh.frustumCulled = false;
    parent.add(lightMesh, darkMesh);
  }

  addFlowers(parent) {
    const flowerColors = [0xffb7cd, 0xffd389, 0xc7b1ff, 0xff9aae, 0xfff1b2, 0x9bdff1];
    const centers = [0xffd75f, 0xfff0a8, 0xffad7c];
    this.flowerSway = [];
    const spots = [
      [-6.7, 1.7, 1.1], [-7.1, 2.7, 0.8], [-5.8, 3.9, 0.9], [-3.7, 4.5, 1],
      [6.6, 1.9, 1], [7.0, 3.4, 0.8], [5.7, 4.1, 0.95], [3.3, 5.4, 0.8],
      [-2.5, -6.9, 0.85], [2.4, -7.0, 0.95], [-6.2, -3.1, 1], [6.1, -3.0, 0.8],
      [-3.8, -4.9, 0.7], [3.7, -4.8, 0.85], [0.5, -7.3, 0.75], [-0.8, 6.5, 1],
      [1.3, 7.0, 0.85], [-5.1, 5.8, 0.7], [5.1, 5.7, 0.75], [-7.3, -1.2, 0.65],
    ];
    spots.forEach(([x, z, scale], index) => {
      const group = new THREE.Group();
      group.position.set(x, 0.06, z);
      group.scale.setScalar(scale);
      const stemHeight = rand(0.65, 1.15);
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.035, stemHeight, 5),
        standard(0x4f9f79, { roughness: 0.9 }),
      );
      stem.position.y = stemHeight / 2;
      stem.rotation.z = rand(-0.14, 0.14);
      group.add(stem);

      const flowerHead = new THREE.Group();
      flowerHead.position.y = stemHeight;
      flowerHead.rotation.y = rand(0, Math.PI * 2);
      const petalColor = flowerColors[index % flowerColors.length];
      const petalGeo = new THREE.SphereGeometry(0.18, 10, 8);
      for (let p = 0; p < 5; p += 1) {
        const petal = new THREE.Mesh(petalGeo, standard(petalColor, { roughness: 0.55 }));
        const a = (p / 5) * Math.PI * 2;
        petal.position.set(Math.cos(a) * 0.17, 0, Math.sin(a) * 0.17);
        petal.scale.set(1, 0.42, 0.62);
        petal.rotation.y = -a;
        petal.rotation.z = 0.2;
        flowerHead.add(petal);
      }
      const center = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 10, 8),
        standard(centers[index % centers.length], { roughness: 0.55, emissive: 0x6e4b12, emissiveIntensity: 0.1 }),
      );
      center.scale.y = 0.6;
      flowerHead.add(center);
      group.add(flowerHead);
      group.userData.phase = rand(0, Math.PI * 2);
      group.userData.baseRot = stem.rotation.z;
      this.flowerSway.push(group);
      parent.add(group);
    });
  }

  addMushroomRing(parent) {
    const capColors = [0xff9cac, 0xffc17b, 0xbca6ff, 0xff8a95];
    const mushrooms = [
      [-2.2, 1.8, 0.9],
      [2.0, 2.4, 0.65],
      [-1.4, 6.4, 0.55],
      [2.7, 6.2, 0.5],
      [6.0, -2.0, 0.7],
      [-6.2, -2.0, 0.58],
    ];
    mushrooms.forEach(([x, z, scale], i) => {
      const group = new THREE.Group();
      group.position.set(x, 0.04, z);
      group.scale.setScalar(scale);
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.24, 0.55, 10),
        standard(0xffefcf, { roughness: 0.85 }),
      );
      stem.position.y = 0.28;
      stem.castShadow = !this.isCompact;
      group.add(stem);
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.52, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        standard(capColors[i % capColors.length], { roughness: 0.6, flatShading: false }),
      );
      cap.scale.y = 0.55;
      cap.position.y = 0.52;
      cap.castShadow = !this.isCompact;
      group.add(cap);
      for (let d = 0; d < 4; d += 1) {
        const spot = new THREE.Mesh(
          new THREE.SphereGeometry(0.065, 6, 5),
          standard(0xfff6e7, { roughness: 0.7 }),
        );
        const a = rand(0, Math.PI * 2);
        const r = rand(0.08, 0.34);
        spot.position.set(Math.cos(a) * r, 0.64 + rand(-0.03, 0.02), Math.sin(a) * r);
        spot.scale.y = 0.45;
        group.add(spot);
      }
      parent.add(group);
    });
  }

  buildTree() {
    const tree = new THREE.Group();
    tree.position.set(0, 0, -8.0);
    tree.userData = { kind: "tree", name: "莉莉兰许愿树", action: "收集星星，点亮它" };
    this.tree = tree;
    this.scene.add(tree);
    this.interactive.push(tree);

    const bark = standard(0xb78470, { roughness: 0.98, flatShading: true });
    const barkDark = standard(0x986b66, { roughness: 0.98, flatShading: true });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.8, 3.7, 10), bark);
    trunk.position.y = 1.8;
    trunk.castShadow = !this.isCompact;
    trunk.receiveShadow = true;
    tree.add(trunk);

    const roots = [
      [-0.65, 0.2, 0, -0.8, 1.2],
      [0.68, 0.18, 0.2, 0.8, 1.1],
      [-0.4, 0.2, 0.5, -0.48, 0.8],
    ];
    roots.forEach(([x, y, z, tilt, scale]) => {
      const root = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.25, 1.35, 7), barkDark);
      root.position.set(x, y, z);
      root.rotation.z = tilt;
      root.scale.y = scale;
      root.castShadow = !this.isCompact;
      tree.add(root);
    });

    const branches = [
      [-1.2, 4.1, 0.1, 2.5, 0.65],
      [1.1, 4.45, -0.1, 2.6, 0.62],
      [0.1, 4.55, 0.9, 1.9, 0.58],
      [-0.4, 5.0, -0.8, 1.8, 0.5],
      [1.7, 5.0, 0.4, 1.4, 0.4],
    ];
    branches.forEach(([tx, ty, tz, length, radius], i) => {
      const start = new THREE.Vector3(0, 3.3 + i * 0.22, 0);
      const end = new THREE.Vector3(tx, ty, tz);
      const dir = end.clone().sub(start);
      const branch = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.52, radius, dir.length(), 7),
        barkDark,
      );
      branch.position.copy(start).add(dir.clone().multiplyScalar(0.5));
      branch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      branch.castShadow = !this.isCompact;
      tree.add(branch);
    });

    const canopyPalette = [0x76c996, 0x9bdca6, 0xb5df97, 0xefb0cf, 0xaf9fe2, 0x70c1a5];
    const canopySpots = [
      [0, 6.0, 0, 2.0],
      [-1.9, 5.8, 0.2, 1.7],
      [2.0, 5.9, 0.1, 1.8],
      [-1.2, 7.1, -0.3, 1.55],
      [1.2, 7.2, -0.4, 1.45],
      [0.2, 5.3, 1.0, 1.35],
      [-2.5, 6.8, 0.5, 1.2],
      [2.7, 6.7, 0.4, 1.25],
      [-0.2, 7.6, 0.4, 1.05],
      [0.4, 6.7, -1.4, 1.2],
    ];
    this.canopy = [];
    canopySpots.forEach(([x, y, z, r], i) => {
      const blob = new THREE.Mesh(
        new THREE.IcosahedronGeometry(r, 1),
        standard(canopyPalette[i % canopyPalette.length], {
          roughness: 0.8,
          flatShading: true,
        }),
      );
      blob.position.set(x, y, z);
      blob.scale.set(1.05, 0.82, 0.95);
      blob.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
      blob.castShadow = !this.isCompact;
      blob.receiveShadow = true;
      tree.add(blob);
      this.canopy.push({ mesh: blob, baseY: y, phase: rand(0, Math.PI * 2) });
    });

    // Tiny blossoms in the canopy.
    for (let i = 0; i < 18; i += 1) {
      const blossom = new THREE.Mesh(
        new THREE.SphereGeometry(rand(0.06, 0.12), 7, 6),
        standard(choose([0xfff1c1, 0xffc5dd, 0xffffff]), { roughness: 0.5, emissive: 0xffe8a2, emissiveIntensity: 0.2 }),
      );
      const a = rand(0, Math.PI * 2);
      const d = rand(1.2, 3.2);
      blossom.position.set(Math.cos(a) * d, rand(5.4, 7.5), Math.sin(a) * d * 0.7);
      tree.add(blossom);
    }

    // Hanging lanterns.
    this.treeLanterns = [];
    const lanternPositions = [
      [-2.7, 4.6, 0.9],
      [2.8, 4.8, 0.8],
      [-1.1, 5.0, 1.8],
      [1.2, 5.2, 1.8],
      [0.1, 4.2, 2.2],
    ];
    lanternPositions.forEach(([x, y, z], i) => {
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(x * 0.55, y + 1.8, z * 0.4),
        new THREE.Vector3(x * 0.8, y + 0.9, z * 0.8),
        new THREE.Vector3(x, y, z),
      );
      const string = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 10, 0.012, 4, false),
        standard(0x5d8a72),
      );
      tree.add(string);
      const lantern = new THREE.Group();
      lantern.position.set(x, y - 0.2, z);
      const body = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 12, 9),
        standard(0xffdf8d, { emissive: 0xffbc49, emissiveIntensity: 0.9, roughness: 0.35 }),
      );
      body.scale.y = 1.2;
      lantern.add(body);
      const capTop = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.1, 8), standard(0x8f7966));
      capTop.position.y = 0.22;
      lantern.add(capTop);
      const dot = makeGlowSprite(this.glowTex, 0xffc965, 1.1, 0.7);
      dot.position.y = 0;
      lantern.add(dot);
      lantern.userData.phase = rand(0, Math.PI * 2);
      lantern.userData.baseY = lantern.position.y;
      this.treeLanterns.push(lantern);
      tree.add(lantern);
    });

    // Real-time point lights are the most expensive part of the lighting
    // shader. On iPad the emissive lanterns and additive glow sprites already
    // carry the look, so keep the shader on directional lights only.
    this.treeLight = null;
    if (!this.isTablet) {
      const treeLight = new THREE.PointLight(0xffcf82, 5.5, 8, 2);
      treeLight.position.set(0, 4.0, 1.6);
      tree.add(treeLight);
      this.treeLight = treeLight;
    }

    // Doorway in the trunk: someone tiny lives here.
    const door = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.26, 0.36, 5, 12),
      standard(0x6b4c60, { roughness: 0.8 }),
    );
    door.position.set(0.04, 0.45, 0.82);
    door.scale.z = 0.4;
    tree.add(door);
    const doorArch = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.06, 8, 18, Math.PI),
      standard(0xffd9a4, { roughness: 0.6 }),
    );
    doorArch.position.set(0.04, 0.72, 0.86);
    tree.add(doorArch);
    for (const side of [-1, 1]) {
      const windowGlow = new THREE.Mesh(
        new THREE.CircleGeometry(0.15, 16),
        basicGlow(0xffd773, 0.85),
      );
      windowGlow.position.set(0.04 + side * 0.58, 2.15, 0.84);
      windowGlow.scale.y = 1.18;
      tree.add(windowGlow);
      const frame = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 6, 16), standard(0xffe7ba));
      frame.position.copy(windowGlow.position);
      tree.add(frame);
    }

    // Reading seat at tree base.
    const seat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.6, 0.28, 20),
      standard(0xf1d4b3, { roughness: 0.9 }),
    );
    seat.position.set(-1.6, 0.15, 1.1);
    seat.scale.z = 0.7;
    seat.castShadow = !this.isCompact;
    tree.add(seat);

    // Wishing star on top.
    this.wishStar = makeStarMesh(0xffd765, 0.45, 0.19, 0.09);
    this.wishStar.position.set(0, 8.8, 0.2);
    this.wishStar.rotation.z = 0.2;
    tree.add(this.wishStar);
    const wishGlow = makeGlowSprite(this.glowTex, 0xffdb83, 3.2, 0.42);
    wishGlow.position.copy(this.wishStar.position);
    tree.add(wishGlow);
    this.wishGlow = wishGlow;
    this.wishLight = null;
    if (!this.isTablet) {
      this.wishLight = new THREE.PointLight(0xffd873, 2, 6, 2);
      this.wishLight.position.copy(this.wishStar.position);
      tree.add(this.wishLight);
    }
  }

  buildStations() {
    const builders = {
      rhythm: (group) => this.buildMusicStation(group),
      puzzle: (group) => this.buildPuzzleStation(group),
      bounce: (group) => this.buildBounceStation(group),
      seek: (group) => this.buildSeekStation(group),
      draw: (group) => this.buildDrawStation(group),
      build: (group) => this.buildBuildStation(group),
    };

    STATION_DATA.forEach((data) => {
      const root = new THREE.Group();
      root.position.set(...data.pos);
      root.userData = { kind: "station", id: data.id, name: data.name, action: data.action };
      this.scene.add(root);

      const baseGroup = new THREE.Group();
      root.add(baseGroup);
      this.buildStationBase(baseGroup, data, root);
      builders[data.id](baseGroup);

      let label = null;
      if (!this.isTablet) {
        label = makeLabelSprite(data, this.isCompact);
        label.position.set(0, 2.35, 0.1);
        label.userData.baseY = 2.35;
        label.userData.phase = rand(0, Math.PI * 2);
        label.visible = false;
        root.add(label);
      }

      const beacon = makeStarMesh(data.color, 0.15, 0.06, 0.035);
      beacon.position.set(0, 2.02, 0.12);
      beacon.scale.setScalar(0.95);
      root.add(beacon);
      const beaconGlow = makeGlowSprite(this.glowTex, data.color, 0.85, 0.42);
      beaconGlow.position.copy(beacon.position);
      root.add(beaconGlow);

      let light = null;
      if (!this.isCompact) {
        light = new THREE.PointLight(data.color, 1.05, 3.8, 2);
        light.position.set(0, 1.2, 0.4);
        root.add(light);
      }

      root.userData.visual = baseGroup;
      root.userData.label = label;
      root.userData.beacon = beacon;
      root.userData.beaconGlow = beaconGlow;
      root.userData.light = light;
      root.userData.baseScale = 1;
      root.userData.hover = 0;
      this.interactive.push(root);
      this.stationNodes.set(data.id, root);

      // Extra flowers around the base.
      for (let i = 0; i < 2; i += 1) {
        const a = rand(0, Math.PI * 2);
        const flower = new THREE.Group();
        flower.position.set(Math.cos(a) * 1.45, 0.04, Math.sin(a) * 1.25);
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.35, 4), standard(0x4f9f79));
        stem.position.y = 0.17;
        flower.add(stem);
        const head = new THREE.Mesh(
          new THREE.SphereGeometry(0.09, 7, 6),
          standard(i ? 0xffc1d9 : 0xffe5a0, { roughness: 0.6 }),
        );
        head.position.y = 0.37;
        head.scale.y = 0.55;
        flower.add(head);
        root.add(flower);
      }
    });
  }

  buildStationBase(parent, data, root) {
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(1.48, 1.62, 0.28, 30),
      standard(0xfff4df, { roughness: 0.78 }),
    );
    pad.position.y = 0.16;
    pad.castShadow = !this.isCompact;
    pad.receiveShadow = true;
    parent.add(pad);

    const padTop = new THREE.Mesh(
      new THREE.CylinderGeometry(1.3, 1.42, 0.14, 30),
      standard(data.soft, { roughness: 0.7 }),
    );
    padTop.position.y = 0.3;
    padTop.receiveShadow = true;
    parent.add(padTop);

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(1.55, 0.045, 8, 48),
      new THREE.MeshBasicMaterial({ color: data.color, transparent: true, opacity: 0.75, toneMapped: false }),
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.28;
    parent.add(halo);

    const groundGlow = makeGlowSprite(this.glowTex, data.color, 3.8, 0.28);
    groundGlow.position.y = 0.13;
    parent.add(groundGlow);

    const moteCount = this.isTablet ? 4 : 8;
    const motes = new THREE.Group();
    for (let i = 0; i < moteCount; i += 1) {
      const mote = makeGlowSprite(this.glowTex, i % 2 ? 0xfff1b9 : data.color, rand(0.14, 0.26), rand(0.4, 0.8));
      mote.userData.angle = (i / moteCount) * Math.PI * 2;
      mote.userData.radius = rand(0.8, 1.6);
      mote.userData.speed = rand(0.22, 0.5);
      mote.userData.height = rand(0.4, 1.8);
      motes.add(mote);
    }
    root.userData.motes = motes;
    parent.add(motes);

    const ringUnder = makeGlowSprite(this.glowTex, data.color, 3.2, 0.22);
    ringUnder.scale.set(3.2, 0.8, 1);
    ringUnder.position.y = 0.12;
    parent.add(ringUnder);
  }

  buildMusicStation(group) {
    const stage = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.0, 0.16, 24),
      standard(0xffe2bd, { roughness: 0.7 }),
    );
    stage.position.y = 0.46;
    stage.castShadow = !this.isCompact;
    group.add(stage);

    const archMat = standard(0xff9fbf, { roughness: 0.4, emissive: 0xff6e9d, emissiveIntensity: 0.18 });
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.075, 10, 32, Math.PI), archMat);
    arch.position.set(0, 0.86, -0.1);
    arch.castShadow = !this.isCompact;
    group.add(arch);

    const innerArch = new THREE.Mesh(
      new THREE.TorusGeometry(0.76, 0.025, 6, 28, Math.PI),
      basicGlow(0xffe0a0, 0.8),
    );
    innerArch.position.set(0, 0.86, -0.07);
    group.add(innerArch);

    // Mushroom drums.
    for (const side of [-0.52, 0.52]) {
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.12, 0.3, 8),
        standard(0xfff2dd),
      );
      stem.position.set(side, 0.61, 0.25);
      group.add(stem);
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.23, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
        standard(side < 0 ? 0xffb1c8 : 0xc0b1ff, { roughness: 0.55 }),
      );
      cap.scale.y = 0.55;
      cap.position.set(side, 0.76, 0.25);
      group.add(cap);
    }

    // Glowing flower microphone.
    const flower = new THREE.Group();
    flower.position.set(0, 0.8, 0.2);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.45, 5), standard(0x4f9f79));
    stem.position.y = 0.22;
    flower.add(stem);
    for (let i = 0; i < 5; i += 1) {
      const petal = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 8, 6),
        standard(0xffd078, { roughness: 0.4, emissive: 0xffad4b, emissiveIntensity: 0.22 }),
      );
      const a = (i / 5) * Math.PI * 2;
      petal.position.set(Math.cos(a) * 0.12, 0.48, Math.sin(a) * 0.12);
      petal.scale.set(1, 0.45, 0.7);
      petal.rotation.y = -a;
      flower.add(petal);
    }
    const bulb = makeGlowSprite(this.glowTex, 0xffd26b, 0.75, 0.55);
    bulb.position.set(0, 0.48, 0.02);
    flower.add(bulb);
    group.add(flower);

    // Floating musical notes.
    this.musicNotes = [];
    const notePositions = [
      [-0.7, 1.8, 0.2, 0],
      [0.65, 1.65, 0.1, 1],
      [0.0, 2.05, 0.3, 2],
    ];
    notePositions.forEach(([x, y, z, i]) => {
      const texture = canvasTexture(128, 160, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        ctx.shadowColor = "rgba(255, 162, 194, 0.6)";
        ctx.shadowBlur = 20;
        ctx.fillStyle = ["#fff0ba", "#ffc4de", "#d4c5ff"][i];
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = 15;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.ellipse(40, 122, 24, 17, -0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(60, 120);
        ctx.lineTo(60, 32);
        ctx.lineTo(98, 22);
        ctx.lineTo(98, 106);
        ctx.stroke();
      });
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: texture,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      sprite.scale.set(0.55, 0.68, 1);
      sprite.position.set(x, y, z);
      sprite.userData.baseY = y;
      sprite.userData.phase = rand(0, Math.PI * 2);
      group.add(sprite);
      this.musicNotes.push(sprite);
    });

    this.musicStage = stage;
    this.musicArch = arch;
  }

  buildPuzzleStation(group) {
    const easel = new THREE.Group();
    easel.position.set(0, 0.38, 0);
    easel.rotation.y = -0.12;
    group.add(easel);

    const legMaterial = standard(0xc19a7b, { roughness: 0.85 });
    for (const side of [-0.54, 0.54]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 1.2, 6), legMaterial);
      leg.position.set(side, 0.46, 0);
      leg.rotation.z = side * 0.18;
      easel.add(leg);
    }
    const backLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.9, 6), legMaterial);
    backLeg.position.set(0, 0.42, -0.3);
    backLeg.rotation.x = -0.3;
    easel.add(backLeg);

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(1.35, 1.25, 0.1),
      standard(0xfff0d9, { roughness: 0.7 }),
    );
    frame.position.set(0, 1.12, 0.3);
    frame.rotation.x = -0.16;
    frame.castShadow = !this.isCompact;
    easel.add(frame);

    const tileColors = [0xffb7c7, 0xffdc8d, 0x9fe3c6, 0xb6a5ef];
    for (let i = 0; i < 4; i += 1) {
      const tile = new THREE.Mesh(
        new THREE.BoxGeometry(0.53, 0.51, 0.08),
        standard(tileColors[i], { roughness: 0.5 }),
      );
      const col = i % 2;
      const row = Math.floor(i / 2);
      tile.position.set(-0.29 + col * 0.58, 1.11 + (row === 0 ? 0.28 : -0.28), 0.39);
      tile.rotation.x = -0.16;
      tile.castShadow = !this.isCompact;
      easel.add(tile);
    }

    const star = makeStarMesh(0xffd163, 0.2, 0.08, 0.04);
    star.position.set(0, 1.95, 0.22);
    group.add(star);
    this.puzzleStar = star;

    const sparkle = makeGlowSprite(this.glowTex, 0xfff2c0, 0.9, 0.5);
    sparkle.position.set(0, 1.95, 0.1);
    group.add(sparkle);
    this.puzzleSparkle = sparkle;
  }

  buildBounceStation(group) {
    const water = new THREE.Mesh(
      new THREE.CircleGeometry(1.03, 40),
      new THREE.MeshStandardMaterial({
        color: 0x7ec8ef,
        transparent: true,
        opacity: 0.8,
        roughness: 0.18,
        metalness: 0.05,
        emissive: 0x3a8fbe,
        emissiveIntensity: 0.12,
      }),
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.38;
    group.add(water);

    const pondRim = new THREE.Mesh(
      new THREE.TorusGeometry(1.02, 0.11, 8, 36),
      standard(0xe9c9a4, { roughness: 0.9 }),
    );
    pondRim.rotation.x = Math.PI / 2;
    pondRim.position.y = 0.35;
    group.add(pondRim);

    this.pondRipples = [];
    for (let i = 0; i < 3; i += 1) {
      const ripple = new THREE.Mesh(
        new THREE.TorusGeometry(0.2 + i * 0.18, 0.012, 5, 32),
        new THREE.MeshBasicMaterial({
          color: 0xe1fbff,
          transparent: true,
          opacity: 0.5 - i * 0.1,
          toneMapped: false,
        }),
      );
      ripple.rotation.x = Math.PI / 2;
      ripple.position.set(0.05, 0.4, 0.0);
      ripple.userData.phase = i * 0.33;
      group.add(ripple);
      this.pondRipples.push(ripple);
    }

    const lilyMaterial = standard(0x6bc69f, { roughness: 0.8, side: THREE.DoubleSide });
    for (const [x, z, s, r] of [[-0.48, 0.2, 0.22, 0.4], [0.46, -0.2, 0.18, 1.8], [0.1, 0.5, 0.16, 2.4]]) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(s, s, 0.035, 16), lilyMaterial);
      pad.position.set(x, 0.41, z);
      pad.scale.z = 0.8;
      pad.rotation.y = r;
      group.add(pad);
    }

    // A translucent standard material looks just as dewy as transmission glass
    // but avoids Three.js re-rendering the whole opaque scene every frame.
    const drop = new THREE.Mesh(
      new THREE.SphereGeometry(0.23, 18, 14),
      new THREE.MeshStandardMaterial({
        color: 0xb8f1ff,
        transparent: true,
        opacity: 0.92,
        roughness: 0.1,
        metalness: 0,
        emissive: 0x69c9ef,
        emissiveIntensity: 0.35,
      }),
    );
    drop.scale.set(1, 1.16, 1);
    drop.position.set(0.05, 1.45, 0.02);
    drop.userData.baseY = 1.45;
    group.add(drop);
    this.bounceDrop = drop;
    const dropGlow = makeGlowSprite(this.glowTex, 0xa8efff, 0.95, 0.40);
    dropGlow.position.copy(drop.position);
    group.add(dropGlow);
    drop.userData.glow = dropGlow;

    for (let i = 0; i < 5; i += 1) {
      const star = makeStarMesh(0xffdf83, 0.08, 0.032, 0.02);
      const a = (i / 5) * Math.PI * 2;
      star.position.set(Math.cos(a) * 1.15, 0.65 + rand(0, 0.45), Math.sin(a) * 1.1);
      star.userData.baseY = star.position.y;
      star.userData.phase = rand(0, Math.PI * 2);
      group.add(star);
    }
  }

  buildSeekStation(group) {
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.26, 1.45, 8),
      standard(0x9a705f, { roughness: 0.95, flatShading: true }),
    );
    trunk.position.y = 1.2;
    trunk.rotation.z = 0.08;
    group.add(trunk);

    const canopyColors = [0x6abf9a, 0x87cea4, 0x54a98c];
    const canopySpots = [
      [0, 2.08, 0, 0.78],
      [-0.52, 1.82, 0.15, 0.58],
      [0.46, 1.86, -0.12, 0.6],
      [0.12, 1.62, 0.3, 0.48],
    ];
    canopySpots.forEach(([x, y, z, r], i) => {
      const blob = new THREE.Mesh(
        new THREE.IcosahedronGeometry(r, 1),
        standard(canopyColors[i % canopyColors.length], { flatShading: true, roughness: 0.85 }),
      );
      blob.position.set(x, y + 0.5, z);
      blob.scale.y = 0.8;
      group.add(blob);
    });

    this.seekLanterns = [];
    const lanternSpots = [
      [-0.42, 1.9, 0.42],
      [0.46, 1.65, 0.4],
      [0.02, 2.45, 0.35],
      [-0.14, 1.34, 0.48],
    ];
    lanternSpots.forEach(([x, y, z], i) => {
      const glow = makeGlowSprite(this.glowTex, 0xffd76f, rand(0.35, 0.6), 0.72);
      glow.position.set(x, y + 0.45, z);
      glow.userData.baseY = glow.position.y;
      glow.userData.phase = i * 1.4;
      group.add(glow);
      this.seekLanterns.push(glow);
    });

    // Golden magnifying glass leaning by the tree.
    const lens = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.07, 10, 32),
      standard(0xffce65, { roughness: 0.35, metalness: 0.1, emissive: 0x996b10, emissiveIntensity: 0.16 }),
    );
    lens.position.set(0.65, 0.93, 0.5);
    lens.rotation.z = -0.3;
    group.add(lens);
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.09, 0.55, 8),
      standard(0xc28553, { roughness: 0.7 }),
    );
    handle.position.set(0.98, 0.47, 0.5);
    handle.rotation.z = -0.7;
    group.add(handle);
    const lensGlow = new THREE.Mesh(
      new THREE.CircleGeometry(0.38, 24),
      new THREE.MeshBasicMaterial({
        color: 0xffeeb7,
        transparent: true,
        opacity: 0.18,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    lensGlow.position.set(0.65, 0.93, 0.51);
    lensGlow.rotation.z = -0.3;
    group.add(lensGlow);
    this.seekLens = lens;
  }

  buildDrawStation(group) {
    const easel = new THREE.Group();
    easel.position.set(0, 0.28, 0);
    group.add(easel);

    const wood = standard(0xb48b72, { roughness: 0.85 });
    for (const side of [-0.5, 0.5]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 1.25, 6), wood);
      leg.position.set(side, 0.58, 0);
      leg.rotation.z = side * 0.2;
      easel.add(leg);
    }
    const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 5), wood);
    cross.position.set(0, 0.48, 0.02);
    cross.rotation.z = Math.PI / 2;
    easel.add(cross);

    const board = new THREE.Mesh(
      new THREE.BoxGeometry(1.25, 1.0, 0.08),
      standard(0xfffaf0, { roughness: 0.85 }),
    );
    board.position.set(0, 1.25, 0.2);
    board.rotation.x = -0.13;
    board.castShadow = !this.isCompact;
    easel.add(board);

    const rainbowColors = [0xff789b, 0xffb76e, 0xffe078, 0x8bdc9f, 0x7fd3ef, 0xb19cf4];
    this.rainbowArcs = [];
    rainbowColors.forEach((color, i) => {
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(0.48 - i * 0.06, 0.033, 5, 24, Math.PI),
        new THREE.MeshBasicMaterial({ color, toneMapped: false }),
      );
      arc.position.set(-0.12, 1.18, 0.26);
      arc.rotation.x = -0.13;
      arc.rotation.z = Math.PI;
      easel.add(arc);
      this.rainbowArcs.push(arc);
    });

    for (let i = 0; i < 4; i += 1) {
      const blob = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 7, 6),
        standard([0xff9dae, 0xffd36d, 0x9edfb6, 0xbaa5f0][i], { roughness: 0.4 }),
      );
      blob.position.set(0.36 + (i % 2) * 0.13, 0.84 + Math.floor(i / 2) * 0.11, 0.5);
      blob.scale.y = 0.5;
      easel.add(blob);
    }

    const brush = new THREE.Group();
    const brushHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.6, 6), standard(0xe0ad7c));
    brushHandle.position.y = 0.3;
    brush.add(brushHandle);
    const bristles = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.18, 8), standard(0xb39bff));
    bristles.position.y = 0.65;
    bristles.rotation.z = Math.PI;
    brush.add(bristles);
    brush.position.set(0.75, 0.92, 0.52);
    brush.rotation.z = -0.35;
    brush.rotation.x = 0.1;
    group.add(brush);
    this.brush = brush;
  }

  buildBuildStation(group) {
    const ground = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 0.08, 22),
      standard(0xb7e6bc, { roughness: 0.95 }),
    );
    ground.position.y = 0.38;
    group.add(ground);

    const house = new THREE.Group();
    house.position.set(0.12, 0.42, -0.1);
    group.add(house);
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.55, 0.85, 14),
      standard(0xfff0d5, { roughness: 0.85 }),
    );
    stem.position.y = 0.46;
    stem.castShadow = !this.isCompact;
    house.add(stem);
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.92, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      standard(0xffa7a4, { roughness: 0.55 }),
    );
    cap.scale.y = 0.5;
    cap.position.y = 0.95;
    cap.castShadow = !this.isCompact;
    house.add(cap);
    for (let i = 0; i < 6; i += 1) {
      const spot = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 6, 5),
        standard(0xfff7e8, { roughness: 0.8 }),
      );
      const a = rand(0, Math.PI * 2);
      const r = rand(0.2, 0.65);
      spot.position.set(Math.cos(a) * r, 1.12 + rand(-0.03, 0.02), Math.sin(a) * r * 0.7);
      spot.scale.y = 0.4;
      house.add(spot);
    }
    const door = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.16, 0.22, 5, 10),
      standard(0x8d6d5e),
    );
    door.position.set(0, 0.44, 0.5);
    door.scale.z = 0.4;
    house.add(door);
    const windowLight = new THREE.Mesh(new THREE.CircleGeometry(0.12, 14), basicGlow(0xffe187, 0.8));
    windowLight.position.set(0.34, 0.72, 0.45);
    house.add(windowLight);
    const windowFrame = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.025, 5, 14), standard(0xffe3ad));
    windowFrame.position.copy(windowLight.position);
    house.add(windowFrame);

    const chimney = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.13, 0.35, 8),
      standard(0xffbb8d),
    );
    chimney.position.set(0.42, 1.27, -0.16);
    house.add(chimney);

    // Little fence.
    for (let i = 0; i < 5; i += 1) {
      const x = -0.95 + i * 0.28;
      const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.36, 5), standard(0xfff0d9));
      stake.position.set(x, 0.55, 0.85);
      group.add(stake);
      const top = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.1, 5), standard(0xffc1af));
      top.position.set(x, 0.78, 0.85);
      group.add(top);
    }

    // A tiny orange cat-snail? A garden friend.
    const snail = new THREE.Group();
    snail.position.set(-0.72, 0.48, 0.3);
    const shell = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.08, 8, 16),
      standard(0xffc36f, { roughness: 0.6 }),
    );
    shell.rotation.x = Math.PI / 2;
    shell.rotation.z = 0.2;
    shell.position.y = 0.2;
    snail.add(shell);
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.19, 10, 7),
      standard(0xeac9a8, { roughness: 0.8 }),
    );
    body.scale.set(1.5, 0.5, 0.7);
    body.position.set(0.15, 0.06, 0.04);
    snail.add(body);
    group.add(snail);
    this.buildSnail = snail;

    // Stack of magic blocks.
    const blocks = new THREE.Group();
    blocks.position.set(0.92, 0.45, 0.4);
    const blockColors = [0x9cdcb7, 0xffbc9a, 0xb9a7f0];
    blockColors.forEach((color, i) => {
      const block = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 0.25), standard(color, { roughness: 0.6 }));
      block.position.set(0, i * 0.27, 0);
      block.rotation.y = i * 0.3;
      blocks.add(block);
    });
    group.add(blocks);
    this.buildBlocks = blocks;
  }

  buildMascot() {
    const mascot = new THREE.Group();
    mascot.position.set(0.25, 2.25, 1.4);
    mascot.userData = { kind: "mascot", name: "闪闪", action: "点一点，和闪闪聊天" };
    this.mascot = mascot;
    this.scene.add(mascot);

    const bodyGroup = new THREE.Group();
    bodyGroup.scale.setScalar(1.08);
    mascot.add(bodyGroup);
    this.mascotBody = bodyGroup;

    const glow = makeGlowSprite(this.glowTex, 0xffdd8c, 3.8, 0.42);
    glow.position.set(0, -0.1, -0.3);
    mascot.add(glow);

    // Glowing abdomen.
    const abdomen = new THREE.Mesh(
      new THREE.SphereGeometry(0.37, 18, 14),
      standard(0xffdd87, { roughness: 0.3, emissive: 0xffb940, emissiveIntensity: 0.7 }),
    );
    abdomen.position.set(0, -0.52, -0.05);
    abdomen.scale.set(1, 0.86, 0.92);
    bodyGroup.add(abdomen);
    const abdomenRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.035, 6, 20),
      basicGlow(0xfff1b1, 0.9),
    );
    abdomenRing.rotation.x = Math.PI / 2;
    abdomenRing.position.set(0, -0.45, -0.04);
    bodyGroup.add(abdomenRing);

    // Body and head.
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.44, 22, 18),
      standard(0xa98be9, { roughness: 0.5 }),
    );
    body.scale.set(0.95, 1.12, 0.86);
    body.position.y = 0.05;
    body.castShadow = !this.isCompact;
    bodyGroup.add(body);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.47, 24, 18),
      standard(0xc0a8f2, { roughness: 0.46 }),
    );
    head.scale.set(1, 0.94, 0.9);
    head.position.set(0, 0.62, 0.08);
    head.castShadow = !this.isCompact;
    bodyGroup.add(head);
    this.mascotHead = head;

    // Star badge.
    const badge = makeStarMesh(0xffdf8a, 0.13, 0.055, 0.025);
    badge.position.set(-0.19, 0.02, 0.37);
    badge.rotation.z = -0.15;
    bodyGroup.add(badge);

    // Big friendly eyes.
    this.eyeGroups = [];
    for (const side of [-1, 1]) {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(side * 0.17, 0.69, 0.41);
      eyeGroup.rotation.y = side * 0.12;
      const white = new THREE.Mesh(
        new THREE.SphereGeometry(0.145, 16, 12),
        new THREE.MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.3 }),
      );
      white.scale.set(0.88, 1.1, 0.5);
      eyeGroup.add(white);
      const pupil = new THREE.Mesh(
        new THREE.SphereGeometry(0.072, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0x3a2b5d, roughness: 0.2 }),
      );
      pupil.position.set(0, 0, 0.075);
      pupil.scale.z = 0.5;
      eyeGroup.add(pupil);
      const shine = new THREE.Mesh(
        new THREE.SphereGeometry(0.023, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xffffff }),
      );
      shine.position.set(-0.022, 0.035, 0.13);
      eyeGroup.add(shine);
      eyeGroup.userData.side = side;
      bodyGroup.add(eyeGroup);
      this.eyeGroups.push(eyeGroup);
    }

    // Blush.
    for (const side of [-1, 1]) {
      const blush = new THREE.Mesh(
        new THREE.CircleGeometry(0.085, 16),
        new THREE.MeshBasicMaterial({
          color: 0xff9db5,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      blush.position.set(side * 0.33, 0.53, 0.4);
      blush.rotation.y = side * -0.18;
      bodyGroup.add(blush);
    }

    // Smile.
    const smileCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.075, 0.47, 0.455),
      new THREE.Vector3(0, 0.41, 0.475),
      new THREE.Vector3(0.075, 0.47, 0.455),
    );
    const smile = new THREE.Mesh(
      new THREE.TubeGeometry(smileCurve, 10, 0.012, 4, false),
      new THREE.MeshBasicMaterial({ color: 0x5b3d64 }),
    );
    bodyGroup.add(smile);

    // Antennae with tiny stars.
    this.antennae = [];
    for (const side of [-1, 1]) {
      const points = [
        new THREE.Vector3(side * 0.12, 0.98, 0.12),
        new THREE.Vector3(side * 0.27, 1.23, 0.08),
        new THREE.Vector3(side * 0.43, 1.31, 0.1),
      ];
      const curve = new THREE.CatmullRomCurve3(points);
      const antenna = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 10, 0.015, 5, false),
        new THREE.MeshStandardMaterial({ color: 0x7f64c1, roughness: 0.5 }),
      );
      bodyGroup.add(antenna);
      const star = makeStarMesh(0xffe088, 0.075, 0.032, 0.015);
      star.position.copy(points[2]);
      bodyGroup.add(star);
      this.antennae.push(star);
    }

    // Translucent wings. Additive translucent material keeps the glow without
    // triggering MeshPhysicalMaterial's expensive transmission pass.
    this.wings = [];
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.bezierCurveTo(0.45, 0.25, 0.72, 0.58, 0.5, 0.9);
    wingShape.bezierCurveTo(0.28, 1.2, -0.05, 0.76, 0, 0);
    const wingGeometry = new THREE.ShapeGeometry(wingShape, 20);
    for (const side of [-1, 1]) {
      const material = new THREE.MeshBasicMaterial({
        color: 0xd7f8ff,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });
      const wing = new THREE.Mesh(wingGeometry, material);
      wing.position.set(side * 0.24, 0.18, -0.18);
      wing.scale.set(side * 0.75, 0.75, 0.75);
      wing.rotation.z = side * -0.24;
      wing.rotation.y = side * 0.35;
      bodyGroup.add(wing);
      this.wings.push(wing);
    }

    // Little arms.
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.05, 0.24, 4, 8),
        standard(0x9774db, { roughness: 0.5 }),
      );
      arm.position.set(side * 0.44, -0.05, 0.2);
      arm.rotation.z = side * 0.5;
      arm.rotation.x = side * 0.4;
      bodyGroup.add(arm);
    }

    // Floating orbit sparkles.
    this.mascotMotes = [];
    const moteTotal = this.isTablet ? 4 : 7;
    for (let i = 0; i < moteTotal; i += 1) {
      const mote = makeGlowSprite(this.glowTex, i % 3 === 0 ? 0xfff1b3 : 0xffd8f1, rand(0.12, 0.28), 0.7);
      mote.userData.angle = (i / moteTotal) * Math.PI * 2;
      mote.userData.radius = rand(0.65, 1.05);
      mote.userData.speed = rand(0.2, 0.55);
      mote.userData.height = rand(-0.35, 0.8);
      mascot.add(mote);
      this.mascotMotes.push(mote);
    }

    this.mascotLight = null;
    if (!this.isTablet) {
      const mascotLight = new THREE.PointLight(0xffd57d, 2.2, 3.6, 2);
      mascotLight.position.set(0, -0.35, 0.1);
      mascot.add(mascotLight);
      this.mascotLight = mascotLight;
    }

    this.interactive.push(mascot);
    this.mascotSpin = 0;
  }

  buildFriends() {
    // Ladybug on a leaf.
    const ladybug = this.createLadybug();
    ladybug.group.position.set(2.4, 0.55, 3.65);
    ladybug.group.rotation.y = -0.5;
    ladybug.group.userData = { kind: "friend", id: "ladybug", name: "点点", action: "小瓢虫，数星星" };
    this.scene.add(ladybug.group);
    this.friendNodes.push(ladybug);
    this.interactive.push(ladybug.group);
    const leaf = new THREE.Mesh(
      new THREE.CircleGeometry(0.85, 24),
      standard(0x5bbf93, { roughness: 0.8, side: THREE.DoubleSide }),
    );
    leaf.rotation.x = -Math.PI / 2 + 0.22;
    leaf.rotation.z = -0.2;
    leaf.position.set(2.4, 0.28, 3.8);
    leaf.scale.set(1.2, 0.7, 1);
    this.scene.add(leaf);

    // Bee near the front-left flower.
    const bee = this.createBee();
    bee.group.position.set(-3.3, 1.9, 3.3);
    bee.group.userData = { kind: "friend", id: "bee", name: "蜜蜜", action: "小蜜蜂，嗡嗡嗡" };
    this.scene.add(bee.group);
    this.friendNodes.push(bee);
    this.interactive.push(bee.group);

    // Butterfly.
    const butterfly = this.createButterfly();
    butterfly.group.position.set(4.2, 3.0, 2.1);
    butterfly.group.userData = { kind: "friend", id: "butterfly", name: "蝶蝶", action: "小蝴蝶，拍拍翅膀" };
    this.scene.add(butterfly.group);
    this.friendNodes.push(butterfly);
    this.interactive.push(butterfly.group);

    // Snail on the path edge.
    const snail = this.createSnail();
    snail.group.position.set(-2.9, 0.33, 3.65);
    snail.group.rotation.y = 0.55;
    snail.group.userData = { kind: "friend", id: "snail", name: "慢慢", action: "小蜗牛，慢慢走" };
    this.scene.add(snail.group);
    this.friendNodes.push(snail);
    this.interactive.push(snail.group);
  }

  createLadybug() {
    const group = new THREE.Group();
    const body = new THREE.Group();
    group.add(body);
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.31, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      standard(0xe35264, { roughness: 0.35, metalness: 0.05 }),
    );
    shell.scale.set(1.1, 0.75, 0.92);
    shell.position.y = 0.22;
    shell.rotation.y = 0.1;
    body.add(shell);
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 14, 10),
      standard(0x3e314c, { roughness: 0.5 }),
    );
    head.position.set(0, 0.27, 0.28);
    head.scale.set(1, 0.86, 0.9);
    body.add(head);
    for (const side of [-1, 1]) {
      const spot = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0x3c2f48, roughness: 0.4 }),
      );
      spot.position.set(side * 0.13, 0.36, 0.03);
      spot.scale.y = 0.35;
      body.add(spot);
      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xfff8eb, roughness: 0.25 }),
      );
      eye.position.set(side * 0.075, 0.3, 0.43);
      body.add(eye);
      const pupil = new THREE.Mesh(
        new THREE.SphereGeometry(0.031, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0x35253c }),
      );
      pupil.position.set(side * 0.08, 0.3, 0.48);
      body.add(pupil);
      const antenna = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.012, 0.22, 4),
        new THREE.MeshStandardMaterial({ color: 0x42304b }),
      );
      antenna.position.set(side * 0.1, 0.46, 0.42);
      antenna.rotation.z = side * 0.4;
      body.add(antenna);
      const tip = new THREE.Mesh(
        new THREE.SphereGeometry(0.03, 6, 5),
        new THREE.MeshBasicMaterial({ color: 0xffe195 }),
      );
      tip.position.set(side * 0.15, 0.56, 0.42);
      body.add(tip);
    }
    return { group, body, type: "ladybug", basePos: group.position.clone(), phase: 0.4 };
  }

  createBee() {
    const group = new THREE.Group();
    const body = new THREE.Group();
    group.add(body);
    const thorax = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 16, 12),
      standard(0xffcf69, { roughness: 0.45 }),
    );
    thorax.scale.set(1.12, 0.82, 0.9);
    body.add(thorax);
    for (const x of [-0.1, 0.12]) {
      const stripe = new THREE.Mesh(
        new THREE.TorusGeometry(0.24, 0.043, 6, 18),
        new THREE.MeshStandardMaterial({ color: 0x5f443d, roughness: 0.6 }),
      );
      stripe.rotation.y = Math.PI / 2;
      stripe.position.set(x, 0, 0);
      stripe.scale.y = 0.9;
      body.add(stripe);
    }
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 14, 12),
      standard(0x6b4f3f, { roughness: 0.5 }),
    );
    head.position.set(0, 0.08, 0.27);
    body.add(head);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.07, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xfff9ec, roughness: 0.2 }),
      );
      eye.position.set(side * 0.1, 0.12, 0.4);
      eye.scale.z = 0.55;
      body.add(eye);
      const pupil = new THREE.Mesh(
        new THREE.SphereGeometry(0.033, 7, 6),
        new THREE.MeshBasicMaterial({ color: 0x35253c }),
      );
      pupil.position.set(side * 0.1, 0.12, 0.455);
      body.add(pupil);
      const wing = new THREE.Mesh(
        new THREE.CircleGeometry(0.2, 16),
        new THREE.MeshBasicMaterial({
          color: 0xf3feff,
          transparent: true,
          opacity: 0.56,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      wing.position.set(side * 0.22, 0.24, -0.04);
      wing.scale.set(1.6, 1, 1);
      wing.rotation.z = side * 0.5;
      wing.userData.side = side;
      body.add(wing);
      if (!this.beeWings) this.beeWings = [];
      this.beeWings.push(wing);
    }
    const stinger = new THREE.Mesh(
      new THREE.ConeGeometry(0.08, 0.18, 8),
      standard(0x5f443d),
    );
    stinger.rotation.x = Math.PI / 2;
    stinger.position.set(0, -0.03, -0.33);
    body.add(stinger);
    const sparkle = makeGlowSprite(this.glowTex, 0xffe9a6, 0.6, 0.2);
    sparkle.position.set(0, 0.2, 0);
    group.add(sparkle);
    return { group, body, type: "bee", basePos: group.position.clone(), phase: 1.3 };
  }

  createButterfly() {
    const group = new THREE.Group();
    const body = new THREE.Group();
    group.add(body);
    const torso = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.035, 0.32, 4, 8),
      new THREE.MeshStandardMaterial({ color: 0x765f9f, roughness: 0.5 }),
    );
    torso.rotation.x = Math.PI / 2;
    torso.rotation.z = 0.12;
    body.add(torso);
    for (const side of [-1, 1]) {
      const wingGroup = new THREE.Group();
      wingGroup.position.set(side * 0.03, 0.04, 0);
      wingGroup.rotation.z = side * 0.3;
      const upper = new THREE.Mesh(
        new THREE.CircleGeometry(0.35, 20),
        new THREE.MeshStandardMaterial({
          color: side < 0 ? 0xffacd2 : 0xc7aef2,
          roughness: 0.45,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.9,
          emissive: side < 0 ? 0xc94c80 : 0x7953c3,
          emissiveIntensity: 0.16,
        }),
      );
      upper.scale.set(0.72, 1.16, 1);
      upper.position.set(side * 0.25, 0.18, 0);
      upper.rotation.y = side * 0.18;
      wingGroup.add(upper);
      const lower = new THREE.Mesh(
        new THREE.CircleGeometry(0.24, 16),
        new THREE.MeshStandardMaterial({
          color: side < 0 ? 0xffd195 : 0xa2e4cf,
          roughness: 0.5,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.86,
        }),
      );
      lower.scale.set(0.75, 0.95, 1);
      lower.position.set(side * 0.22, -0.25, -0.02);
      wingGroup.add(lower);
      body.add(wingGroup);
      if (!this.butterflyWings) this.butterflyWings = [];
      this.butterflyWings.push(wingGroup);
    }
    const glow = makeGlowSprite(this.glowTex, 0xffe0c7, 0.9, 0.18);
    group.add(glow);
    return { group, body, type: "butterfly", basePos: group.position.clone(), phase: 0.7 };
  }

  createSnail() {
    const group = new THREE.Group();
    const bodyGroup = new THREE.Group();
    group.add(bodyGroup);
    const foot = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 16, 10),
      standard(0xffe6c9, { roughness: 0.8 }),
    );
    foot.scale.set(1.55, 0.32, 0.65);
    foot.position.y = 0.08;
    bodyGroup.add(foot);
    const shell = new THREE.Mesh(
      new THREE.TorusGeometry(0.26, 0.14, 10, 20),
      standard(0xf2b372, { roughness: 0.5 }),
    );
    shell.position.set(-0.12, 0.38, 0);
    shell.rotation.x = Math.PI / 2;
    shell.rotation.z = 0.2;
    bodyGroup.add(shell);
    const spiral = new THREE.Mesh(
      new THREE.TorusGeometry(0.13, 0.04, 6, 16),
      new THREE.MeshStandardMaterial({ color: 0xc98951, roughness: 0.55 }),
    );
    spiral.position.set(-0.12, 0.38, 0.14);
    spiral.rotation.x = Math.PI / 2;
    bodyGroup.add(spiral);
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 12, 9),
      standard(0xffe3c5, { roughness: 0.7 }),
    );
    head.scale.set(0.8, 0.9, 0.9);
    head.position.set(0.34, 0.2, 0.05);
    bodyGroup.add(head);
    for (const side of [-1, 1]) {
      const eyeStick = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.17, 4), standard(0xe4c8a6));
      eyeStick.position.set(0.37, 0.32, 0.03 + side * 0.06);
      eyeStick.rotation.z = -0.3;
      bodyGroup.add(eyeStick);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), standard(0x3d2f48));
      eye.position.set(0.4, 0.4, 0.03 + side * 0.06);
      bodyGroup.add(eye);
    }
    return { group, body: bodyGroup, type: "snail", basePos: group.position.clone(), phase: 2.2 };
  }

  buildAtmosphere() {
    // Floating fireflies around the tree and island.
    const fireflyCount = this.isTablet ? 64 : this.isCompact ? 90 : 160;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(fireflyCount * 3);
    const colors = new Float32Array(fireflyCount * 3);
    const seeds = [];
    const palette = [new THREE.Color(0xffe9a0), new THREE.Color(0xffcbe8), new THREE.Color(0xb9ffe2), new THREE.Color(0xfff4c9)];
    for (let i = 0; i < fireflyCount; i += 1) {
      const angle = rand(0, Math.PI * 2);
      const radius = rand(1.2, 8.2);
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius * 0.8 - 1.2;
      const y = rand(0.5, 6.5);
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      const color = choose(palette);
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
      seeds.push({
        baseX: x,
        baseY: y,
        baseZ: z,
        phase: rand(0, Math.PI * 2),
        speed: rand(0.2, 0.8),
        amp: rand(0.2, 0.9),
      });
    }
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    this.fireflySeeds = seeds;
    this.fireflyGeometry = geometry;
    this.fireflies = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        size: 0.15,
        map: this.sparkTex,
        transparent: true,
        opacity: 0.9,
        vertexColors: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
        toneMapped: false,
      }),
    );
    this.fireflies.frustumCulled = false;
    this.scene.add(this.fireflies);

    // Slow pink and soft blue petals floating in the air.
    const petalCount = this.isTablet ? 18 : this.isCompact ? 28 : 52;
    const petalGeo = new THREE.BufferGeometry();
    const petalPositions = new Float32Array(petalCount * 3);
    this.petalSeeds = [];
    for (let i = 0; i < petalCount; i += 1) {
      const x = rand(-8, 8);
      const y = rand(0.5, 8);
      const z = rand(-6, 5);
      petalPositions[i * 3] = x;
      petalPositions[i * 3 + 1] = y;
      petalPositions[i * 3 + 2] = z;
      this.petalSeeds.push({ x, y, z, phase: rand(0, Math.PI * 2), speed: rand(0.1, 0.3) });
    }
    petalGeo.setAttribute("position", new THREE.BufferAttribute(petalPositions, 3));
    this.petals = new THREE.Points(
      petalGeo,
      new THREE.PointsMaterial({
        size: 0.19,
        map: this.sparkTex,
        color: 0xffc7dd,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
        toneMapped: false,
      }),
    );
    this.petals.frustumCulled = false;
    this.scene.add(this.petals);

    // A little ring of flowers on the landing path.
    this.ambientBugs = [];
    for (let i = 0; i < 3; i += 1) {
      const bug = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 7, 5),
        new THREE.MeshBasicMaterial({ color: [0xfff1a7, 0xffc7dd, 0xc3f2dc][i], toneMapped: false }),
      );
      bug.add(body);
      bug.add(makeGlowSprite(this.glowTex, [0xffeaa0, 0xffc0dc, 0xaef3d2][i], 0.32, 0.65));
      bug.position.set(rand(-4, 4), rand(1, 3), rand(0, 3));
      bug.userData = { phase: rand(0, Math.PI * 2), center: bug.position.clone(), radius: rand(0.25, 1.2) };
      this.scene.add(bug);
      this.ambientBugs.push(bug);
    }
  }

  // ---------------------------------------------------------------------
  // iPad static batching
  // ---------------------------------------------------------------------
  // The hand-built diorama has hundreds of tiny props. Desktop GPUs handle
  // them comfortably, but older iPads can become draw-call bound. Before the
  // first frame we merge non-animated props by material and drop the original
  // meshes, without touching anything that moves, pulses or changes opacity.

  #staticMaterialKey(mat) {
    return [
      mat.type,
      mat.color ? mat.color.getHexString() : "",
      mat.emissive ? mat.emissive.getHexString() : "",
      mat.emissiveIntensity ?? 0,
      mat.roughness ?? 0,
      mat.metalness ?? 0,
      mat.flatShading ? 1 : 0,
      mat.transparent ? 1 : 0,
      mat.opacity ?? 1,
      mat.alphaTest ?? 0,
      mat.side ?? 0,
      mat.depthWrite ? 1 : 0,
      mat.depthTest ? 1 : 0,
      mat.blending ?? 1,
      mat.toneMapped ? 1 : 0,
      mat.vertexColors ? 1 : 0,
      mat.map?.uuid || "",
      mat.alphaMap?.uuid || "",
    ].join("|");
  }

  #mergeTransformedGeometries(list, useUv) {
    let vertexCount = 0;
    for (const g of list) {
      const position = g.attributes?.position;
      if (!position) return null;
      vertexCount += position.count;
    }
    const positions = new Float32Array(vertexCount * 3);
    const normals = new Float32Array(vertexCount * 3);
    const uvs = useUv ? new Float32Array(vertexCount * 2) : null;
    let offset = 0;
    for (const g of list) {
      const position = g.attributes.position;
      const normal = g.attributes.normal;
      const uv = g.attributes.uv;
      for (let i = 0; i < position.count; i += 1) {
        const o = (offset + i) * 3;
        positions[o] = position.getX(i);
        positions[o + 1] = position.getY(i);
        positions[o + 2] = position.getZ(i);
        normals[o] = normal ? normal.getX(i) : 0;
        normals[o + 1] = normal ? normal.getY(i) : 1;
        normals[o + 2] = normal ? normal.getZ(i) : 0;
        if (uvs) {
          const u = (offset + i) * 2;
          uvs[u] = uv ? uv.getX(i) : 0;
          uvs[u + 1] = uv ? uv.getY(i) : 0;
        }
      }
      offset += position.count;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    if (uvs) geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  }

  #batchGroupMeshes(root, { exclude = new Set() } = {}) {
    if (!root) return;
    root.updateWorldMatrix(true, true);
    const rootInverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const buckets = new Map();

    const collect = (object) => {
      if (exclude.has(object) || object.userData?.noBatch) return;
      if (object.isMesh) {
        if (
          object.isInstancedMesh ||
          object.isSkinnedMesh ||
          !object.material ||
          Array.isArray(object.material) ||
          !object.geometry?.attributes?.position ||
          object.material.isShaderMaterial
        ) {
          return;
        }
        const key = this.#staticMaterialKey(object.material);
        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = { material: object.material, meshes: [] };
          buckets.set(key, bucket);
        }
        bucket.meshes.push(object);
        return;
      }
      for (const child of object.children.slice()) collect(child);
    };
    for (const child of root.children.slice()) collect(child);

    const relative = new THREE.Matrix4();
    for (const bucket of buckets.values()) {
      // A single mesh is already a single draw call; only merge real groups.
      if (bucket.meshes.length < 2) continue;
      const transformed = [];
      for (const mesh of bucket.meshes) {
        relative.multiplyMatrices(rootInverse, mesh.matrixWorld);
        const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
        g.applyMatrix4(relative);
        if (!g.attributes.normal) g.computeVertexNormals();
        transformed.push(g);
      }
      const usesUv = Boolean(
        bucket.material.map ||
        bucket.material.alphaMap ||
        bucket.material.aoMap ||
        bucket.material.emissiveMap ||
        bucket.material.normalMap,
      );
      const geometry = this.#mergeTransformedGeometries(transformed, usesUv);
      for (const g of transformed) g.dispose();
      if (!geometry) continue;
      const merged = new THREE.Mesh(geometry, bucket.material.clone());
      merged.name = "ipad-static-batch";
      merged.frustumCulled = false;
      root.add(merged);
      for (const mesh of bucket.meshes) {
        mesh.removeFromParent();
        mesh.geometry?.dispose?.();
        this.batching.meshesRemoved += 1;
      }
      this.batching.groups += 1;
    }

    // Tidy up groups that became empty after their props were merged. Keep the
    // root itself and every excluded (animated) subtree untouched.
    const prune = (node) => {
      for (const child of node.children.slice()) {
        if (exclude.has(child)) continue;
        prune(child);
        if (child !== root && child.isGroup && child.children.length === 0) child.removeFromParent();
      }
    };
    prune(root);
  }

  #batchStaticScene() {
    const dynamic = new Set();
    const add = (value) => {
      if (!value) return;
      if (Array.isArray(value)) value.forEach(add);
      else dynamic.add(value);
    };
    add(this.musicNotes);
    add(this.pondRipples);
    add(this.bounceDrop);
    add(this.puzzleStar);
    add(this.puzzleSparkle);
    add(this.seekLanterns);
    add(this.seekLens);
    add(this.rainbowArcs);
    add(this.brush);
    add(this.buildBlocks);
    add(this.buildSnail);

    // Island meadow, paths, flowers and mushrooms: fully static on iPad.
    // Disabling the tiny per-flower sway lets us merge them too.
    this.flowerSway = [];
    this.#batchGroupMeshes(this.island, { exclude: dynamic });

    // Wishing tree: keep canopy blobs, hanging lanterns and the wishing star
    // separate, merge trunk, branches, blossoms, strings and props.
    const treeExclude = new Set(dynamic);
    this.canopy?.forEach((blob) => treeExclude.add(blob.mesh));
    this.treeLanterns?.forEach((lantern) => treeExclude.add(lantern));
    if (this.wishStar) treeExclude.add(this.wishStar);
    if (this.wishGlow) treeExclude.add(this.wishGlow);
    this.#batchGroupMeshes(this.tree, { exclude: treeExclude });

    // Each station keeps its own animated props (notes, ripples, lens, arcs,
    // brush, blocks, snail, star) while the rest of the model is merged.
    this.stationNodes.forEach((root) => {
      if (root.userData.visual) {
        this.#batchGroupMeshes(root.userData.visual, { exclude: dynamic });
      }
    });

    // Mascot: bodyGroup itself still rotates/bobs, only its immobile details
    // are merged. Eyes, wings and antenna stars stay independent.
    if (this.mascotBody) {
      const mascotExclude = new Set(dynamic);
      this.eyeGroups?.forEach((group) => mascotExclude.add(group));
      this.wings?.forEach((wing) => mascotExclude.add(wing));
      this.antennae?.forEach((star) => mascotExclude.add(star));
      this.#batchGroupMeshes(this.mascotBody, { exclude: mascotExclude });
    }

    // Balloons and far islands bob as whole groups; their inner models can be
    // merged safely.
    this.balloons?.forEach((balloon) => this.#batchGroupMeshes(balloon, { exclude: dynamic }));
    this.distant?.children?.forEach((island) => this.#batchGroupMeshes(island, { exclude: dynamic }));
  }

  setupPostprocessing() {
    const ratio = Math.min(window.devicePixelRatio || 1, this.pixelRatioCap);
    const { width, height } = this.viewport;
    const drawingPixels = width * height * ratio * ratio;
    // Bloom is lovely but expensive on high-density displays and iPads. Keep
    // it inside a strict pixel budget on desktop only, then fall back to the
    // hand-authored additive glows.
    this.useBloom = !this.isTablet && !this.isCompact && !this.isCoarse && drawingPixels <= 1_800_000;
    this.composer = null;
    this.quality.bloom = this.useBloom;
    this.quality.pixelRatio = ratio;
    this.quality.tier = this.useBloom ? "high" : this.isTablet ? "tablet" : this.isCompact ? "mobile" : "balanced";
    if (!this.useBloom) return;
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.58,
      0.64,
      0.8,
    );
    bloom.threshold = 0.9;
    bloom.strength = 0.3;
    bloom.radius = 0.42;
    this.bloomPass = bloom;
    this.composer.addPass(bloom);
    this.composer.addPass(new OutputPass());
  }

  #measureViewport() {
    const width = Math.max(1, this.canvas.clientWidth || window.innerWidth || 1);
    const height = Math.max(1, this.canvas.clientHeight || window.innerHeight || 1);
    return { width, height };
  }

  #computePixelRatioCap(width, height) {
    const area = Math.max(1, width * height);
    const budgetCap = Math.sqrt(this.maxPixelBudget / area);
    return Math.max(0.4, Math.min(this.maxPixelRatio, budgetCap));
  }

  #cameraBasePosition() {
    const aspect = this.viewport.width / Math.max(1, this.viewport.height);
    if (aspect < 0.7) return new THREE.Vector3(0, 6.4, 22.5);
    if (aspect < 1) return new THREE.Vector3(0, 5.6, 19.5);
    if (aspect < 1.35) return new THREE.Vector3(0, 5.2, 16.8);
    return new THREE.Vector3(0, 4.75, 14.2);
  }

  #cameraLookTarget() {
    const aspect = this.viewport.width / Math.max(1, this.viewport.height);
    if (!this.entered) return new THREE.Vector3(-1.05, 2.75, -1.2);
    if (aspect < 1) return new THREE.Vector3(0, 2.8, -2.3);
    return new THREE.Vector3(0, 2.55, -1.6);
  }

  bindEvents() {
    this.lastTouchAt = -1e9;
    this.onPointerMove = (event) => {
      // Fingers do not hover. Ignoring touch moves prevents a sticky tooltip
      // and avoids raycasting on every drag frame on iPad. Safari also emits
      // compatibility mouse moves after a tap; those must not tilt the camera.
      if (event.pointerType === "touch") return;
      if (event.pointerType === "mouse" && performance.now() - this.lastTouchAt < 1000) return;
      const rect = this.canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      this.pointer.set(x, y);
      this.pointerNdc.set((x / rect.width) * 2 - 1, -(y / rect.height) * 2 + 1);
      this.pointerSmooth.x += ((x / rect.width) * 2 - 1 - this.pointerSmooth.x) * 0.12;
      this.pointerSmooth.y += ((-(y / rect.height) * 2 + 1) - this.pointerSmooth.y) * 0.12;
      if (this.entered) this.updateHover(event.clientX, event.clientY);
    };

    this.onPointerLeave = () => {
      this.pointerSmooth.x *= 0.4;
      this.pointerSmooth.y *= 0.4;
      this.setHovered(null);
      this.hideTooltip();
    };

    this.onPointerDown = (event) => {
      if (event.pointerType === "touch") this.lastTouchAt = performance.now();
    };

    this.onPointerUp = (event) => {
      if (!this.entered || this.paused) return;
      if (event.pointerType === "mouse" && event.button !== 0) return;
      if (event.pointerType === "touch") this.lastTouchAt = performance.now();
      const rect = this.canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      const touchLike = event.pointerType !== "mouse";
      const target = this.pickAt(x, y, { tolerant: touchLike });
      if (!target) return;
      if (touchLike) {
        this.setHovered(null);
        this.hideTooltip();
      }
      this.activateTarget(target, event.clientX, event.clientY);
    };

    this.onPointerCancel = () => {
      this.setHovered(null);
      this.hideTooltip();
    };

    this.onKey = (event) => {
      if (event.key === "Escape" && this.entered) {
        if (this.callbacks.onEscape) this.callbacks.onEscape();
      }
    };

    this.onContextMenu = (event) => event.preventDefault();

    // WebGL context loss is rare on desktop but possible on iPad when Safari
    // reclaims GPU memory or the app returns from the background. Preventing
    // the default lets Three/WebGL restore the same context; we pause cleanly
    // in the meantime and let the DOM fallback garden keep the hub usable.
    this.onContextLost = (event) => {
      event.preventDefault();
      if (this.contextLost) return;
      this.contextLost = true;
      this.running = false;
      if (this.rafId) cancelAnimationFrame(this.rafId);
      this.rafId = 0;
      this.setHovered(null);
      this.hideTooltip();
      this.callbacks.onContextLost?.();
    };
    this.onContextRestored = () => {
      if (!this.contextLost) return;
      this.contextLost = false;
      this.#clearFireworks();
      // Recompile shaders without triggering a false "slow device" downgrade.
      if (this.perfMonitor.active && !this.perfMonitor.done) {
        this.perfMonitor.warmup = 24;
        this.perfMonitor.samples = 0;
        this.perfMonitor.total = 0;
      }
      this.resize();
      this.callbacks.onContextRestored?.();
      if (!this.paused && !this.destroyed) {
        this.running = true;
        this.lastFrame = performance.now();
        this.rafId = requestAnimationFrame(this.animate);
      }
    };

    // Respect the system "Reduce Motion" switch live, even if toggled while
    // the app is open.
    this.motionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)") || null;
    if (this.motionQuery) {
      this.reducedMotion = this.motionQuery.matches;
      this.onMotionChange = (event) => {
        this.reducedMotion = event.matches;
        if (this.reducedMotion) {
          this.pointerSmooth.set(0, 0);
          this.setHovered(null);
          this.hideTooltip();
          this.#clearFireworks();
        }
      };
      this.motionQuery.addEventListener?.("change", this.onMotionChange);
    }

    this.canvas.addEventListener("webglcontextlost", this.onContextLost, false);
    this.canvas.addEventListener("webglcontextrestored", this.onContextRestored, false);
    this.canvas.addEventListener("pointerdown", this.onPointerDown, { passive: true });
    this.canvas.addEventListener("pointermove", this.onPointerMove, { passive: true });
    this.canvas.addEventListener("pointerleave", this.onPointerLeave, { passive: true });
    this.canvas.addEventListener("pointerup", this.onPointerUp, { passive: true });
    this.canvas.addEventListener("pointercancel", this.onPointerCancel, { passive: true });
    this.canvas.addEventListener("contextmenu", this.onContextMenu);
    window.addEventListener("keydown", this.onKey);
    this.onResize = () => this.requestResize();
    window.addEventListener("resize", this.onResize);
    window.addEventListener("orientationchange", this.onResize);
    if (typeof ResizeObserver !== "undefined") {
      // Covers rotation, Split View and Stage Manager window resizes even when
      // window.innerWidth/innerHeight update after the layout has already moved.
      this.resizeObserver = new ResizeObserver(this.onResize);
      this.resizeObserver.observe(this.canvas);
    }
    this.onVisibility = () => {
      if (!document.hidden && !this.paused && !this.running) this.resume();
    };
    document.addEventListener("visibilitychange", this.onVisibility);
  }

  requestResize() {
    if (this.resizePending) return;
    this.resizePending = requestAnimationFrame(() => {
      this.resizePending = 0;
      this.resize();
    });
  }

  pickAt(x, y, { tolerant = false } = {}) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerNdc.set((x / rect.width) * 2 - 1, -(y / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactive, true);
    let direct = null;
    // Glow sprites are large invisible billboards; letting them win the raycast
    // would make a mascot's halo steal taps from a station behind it.
    for (const hit of hits) {
      if (hit.object.isSprite || hit.object.isPoints) continue;
      let node = hit.object;
      while (node) {
        if (node.userData?.kind) {
          direct = node;
          break;
        }
        node = node.parent;
      }
      if (direct) break;
    }
    if (!tolerant) return direct;
    // Finger taps are much less precise than a mouse. Try the nearest station
    // center first (stations sit close together on screen and their bases
    // overlap), then the nearest mascot / friend / tree, then the exact ray.
    const stationNear = this.#pickNearbyAnchor(x, y, rect, "station");
    if (stationNear) return stationNear.target;
    const otherNear = this.#pickNearbyAnchor(x, y, rect, "other");
    if (otherNear) return otherNear.target;
    return direct;
  }

  #pickNearbyAnchor(x, y, rect, group = "other") {
    if (!this.anchorNodes) {
      this.anchorNodes = [];
      this.stationNodes.forEach((root) => this.anchorNodes.push({ target: root, lift: 1.15, group: "station" }));
      if (this.mascot) this.anchorNodes.push({ target: this.mascot, lift: 0.55, group: "other" });
      this.friendNodes.forEach((friend) => this.anchorNodes.push({ target: friend.group, lift: 0.22, group: "other" }));
      if (this.tree) this.anchorNodes.push({ target: this.tree, lift: 3.6, group: "other" });
    }
    const tablet = this.isTablet;
    const maxDistance = group === "station" ? (tablet ? 60 : 44) : tablet ? 46 : 36;
    const v = this.#anchorScratch || (this.#anchorScratch = new THREE.Vector3());
    let best = null;
    for (const anchor of this.anchorNodes) {
      if (anchor.group !== group) continue;
      anchor.target.getWorldPosition(v);
      v.y += anchor.lift;
      v.project(this.camera);
      if (v.z < -1 || v.z > 1) continue;
      const sx = (v.x * 0.5 + 0.5) * rect.width;
      const sy = (-v.y * 0.5 + 0.5) * rect.height;
      // Elliptical, slightly wider than tall: fingers approach from below and
      // stations are wider than they are tall.
      const distance = Math.hypot((sx - x) / 1.12, sy - y);
      if (distance <= maxDistance && (!best || distance < best.distance)) {
        best = { target: anchor.target, distance };
      }
    }
    return best;
  }

  updateHover(clientX, clientY) {
    const target = this.pickAt(clientX, clientY);
    if (target !== this.hovered) {
      this.setHovered(target);
    }
    if (target) {
      const data = target.userData;
      if (data.kind === "station") {
        this.showTooltip(data.name, data.action, clientX, clientY);
      } else if (data.kind === "mascot") {
        this.showTooltip("闪闪", "点一点，和闪闪聊天", clientX, clientY);
      } else if (data.kind === "friend") {
        this.showTooltip(data.name, data.action, clientX, clientY);
      } else if (data.kind === "tree") {
        this.showTooltip("莉莉兰许愿树", this.wishLit ? "愿望正在闪闪发光" : "收集星星，点亮它", clientX, clientY);
      } else {
        this.hideTooltip();
      }
      this.canvas.style.cursor = "pointer";
    } else {
      this.hideTooltip();
      this.canvas.style.cursor = "default";
    }
  }

  setHovered(target) {
    if (this.hovered?.userData?.visual) {
      this.hovered.userData.hoverTarget = 0;
    }
    this.hovered = target;
    if (target?.userData?.kind === "station") {
      target.userData.hoverTarget = 1;
    }
  }

  showTooltip(title, subtitle, x, y) {
    if (!this.tooltip) return;
    if (this.tooltip.dataset.title !== title) {
      this.tooltip.innerHTML = `<b>${title}</b><span>${subtitle}</span>`;
      this.tooltip.dataset.title = title;
    }
    // Keep the tooltip fully inside the viewport, including near iPad edges
    // and in landscape with a keyboard attached.
    const width = this.tooltip.offsetWidth || 190;
    const half = width / 2 + 12;
    const left = clamp(x, Math.min(half, window.innerWidth / 2), Math.max(window.innerWidth - half, window.innerWidth / 2));
    const top = clamp(y, 78, Math.max(78, window.innerHeight - 14));
    this.tooltip.style.left = `${left}px`;
    this.tooltip.style.top = `${top}px`;
    this.tooltip.classList.add("visible");
  }

  hideTooltip() {
    this.tooltip?.classList.remove("visible");
  }

  activateTarget(target, screenX, screenY) {
    const data = target.userData;
    this.hideTooltip();
    if (data.kind === "station") {
      this.hovered = null;
      const root = this.stationNodes.get(data.id);
      if (root) {
        root.userData.clickPulse = 1;
        const ring = root.userData.motes;
        if (ring) ring.userData.burst = 1;
      }
      this.callbacks.onOpenGame?.(data.id);
    } else if (data.kind === "mascot") {
      this.mascotSpin = 1;
      const line = choose(MASCOT_LINES);
      this.callbacks.onMascot?.({ line, x: screenX, y: screenY });
    } else if (data.kind === "friend") {
      const node = this.friendNodes.find((friend) => friend.group.userData.id === data.id);
      if (node) {
        node.reactClock = 1;
        node.group.userData.react = true;
      }
      const line = choose(FRIEND_LINES[data.id] || ["嗨！"]);
      this.callbacks.onFriend?.({ id: data.id, name: data.name, line, x: screenX, y: screenY });
    } else if (data.kind === "tree") {
      this.callbacks.onTree?.({ x: screenX, y: screenY, lit: this.wishLit });
    }
  }

  setWishTreeLit(lit) {
    this.wishLit = Boolean(lit);
    if (this.wishStar) {
      this.wishStar.material.emissiveIntensity = lit ? 1.3 : 0.25;
      this.wishStar.scale.setScalar(lit ? 1.25 : 1);
    }
    if (this.wishGlow) this.wishGlow.material.opacity = lit ? 0.9 : 0.42;
    if (this.wishLight) this.wishLight.intensity = lit ? 8 : 2;
  }

  enter() {
    if (this.entered) return;
    this.entered = true;
    this.enterTime = this.elapsed;
    this.pointerSmooth.set(0, 0);
    this.perfMonitor = {
      active: true,
      warmup: 28,
      samples: 0,
      total: 0,
      stage: this.useBloom ? 0 : 1,
      done: false,
    };
    // Clear the landing haze. The camera eases in automatically.
  }

  #disableBloom() {
    if (!this.useBloom) return;
    this.useBloom = false;
    this.quality.bloom = false;
    this.quality.tier = "balanced";
    if (this.composer) {
      try {
        this.composer.dispose();
      } catch {
        // The composer may already have released its targets.
      }
    }
    this.composer = null;
    this.bloomPass = null;
  }

  #resetPerfStage(stage) {
    this.perfMonitor.warmup = 12;
    this.perfMonitor.samples = 0;
    this.perfMonitor.total = 0;
    this.perfMonitor.stage = stage;
  }

  #trackPerformance(dt) {
    const monitor = this.perfMonitor;
    if (!monitor.active || monitor.done || this.paused || this.contextLost || document.hidden) return;
    if (monitor.warmup > 0) {
      monitor.warmup -= 1;
      return;
    }
    // Confetti and flying stars briefly animate above the canvas. They are a
    // celebration, not a reason to lower the garden's rendering quality.
    if (this.fxLayer && this.fxLayer.childElementCount > 0) {
      monitor.samples = 0;
      monitor.total = 0;
      monitor.warmup = Math.max(monitor.warmup, 4);
      return;
    }
    monitor.samples += 1;
    monitor.total += dt;
    if (monitor.samples < 90) return;
    // Only step down for a genuinely slow device (sustained below ~41fps).
    // Brief GC or compositor stalls must never change the garden's quality.
    const average = monitor.total / monitor.samples;
    if (average < 0.0245) {
      monitor.done = true;
      return;
    }

    if (this.useBloom) {
      this.#disableBloom();
      this.#resetPerfStage(1);
      return;
    }
    if (this.pixelRatioCap > 1.02) {
      this.pixelRatioCap = 1;
      this.qualityGovernorLocked = true;
      this.quality.pixelRatio = Math.min(window.devicePixelRatio || 1, this.pixelRatioCap);
      this.resize();
      this.quality.tier = "low";
      this.#resetPerfStage(2);
      return;
    }
    if (this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.enabled = false;
      this.sun.castShadow = false;
      this.quality.shadows = false;
      this.quality.tier = "low";
      this.#resetPerfStage(3);
      return;
    }
    // Last resort on tablets (shadows are already off): render the 3D backdrop
    // at a slightly softer internal resolution. DOM UI is unaffected.
    if (this.pixelRatioCap > 0.87) {
      this.pixelRatioCap = 0.85;
      this.qualityGovernorLocked = true;
      this.quality.pixelRatio = Math.min(window.devicePixelRatio || 1, this.pixelRatioCap);
      this.resize();
      this.quality.tier = "low";
      this.#resetPerfStage(4);
      return;
    }
    monitor.done = true;
  }

  chooseMascotLine() {
    return choose(MASCOT_LINES);
  }

  #clearFireworks() {
    if (!this.fireworkBursts?.length) return;
    for (const burst of this.fireworkBursts) {
      this.scene.remove(burst.points);
      burst.points.geometry.dispose();
      burst.points.material.dispose();
    }
    this.fireworkBursts = [];
  }

  celebrate() {
    if (!this.entered) return;
    this.wishLit = true;
    this.setWishTreeLit(true);
    if (this.reducedMotion) return;
    const origins = [
      new THREE.Vector3(-1.6, 5.8, -4.5),
      new THREE.Vector3(1.8, 6.4, -4.8),
      new THREE.Vector3(0.2, 7.8, -5.1),
    ];
    const palette = [0xffd77a, 0xff9fc9, 0x9ee8d0, 0xaea2ff, 0xfff0b4];
    origins.forEach((origin, i) => {
      window.setTimeout(() => this.spawnFirework(origin, palette[i], 42), i * 420);
    });
    window.setTimeout(() => this.spawnFirework(new THREE.Vector3(0, 9.2, -4.5), 0xfff0a1, 56), 1500);
  }

  spawnFirework(origin, color, count = 40) {
    if (this.reducedMotion) return;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const velocities = [];
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = origin.x;
      positions[i * 3 + 1] = origin.y;
      positions[i * 3 + 2] = origin.z;
      const theta = rand(0, Math.PI * 2);
      const phi = rand(-0.7, 0.8);
      const speed = rand(1.2, 4.2);
      velocities.push(
        new THREE.Vector3(
          Math.cos(theta) * Math.cos(phi) * speed,
          Math.sin(phi) * speed + 0.5,
          Math.sin(theta) * Math.cos(phi) * speed * 0.55,
        ),
      );
    }
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      size: 0.18,
      map: this.sparkTex,
      color,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
      toneMapped: false,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    this.scene.add(points);
    this.fireworkBursts.push({ points, velocities, life: 2.4, age: 0 });
  }

  pause() {
    if (this.paused) return;
    this.paused = true;
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
    this.hideTooltip();
    // Only judge performance on one uninterrupted visit to the garden, never
    // across visit/game boundaries where compositing or GC can cause spikes.
    if (this.perfMonitor.active && !this.perfMonitor.done) {
      this.perfMonitor.warmup = 24;
      this.perfMonitor.samples = 0;
      this.perfMonitor.total = 0;
    }
  }

  resume() {
    if (!this.paused || this.destroyed) return;
    this.paused = false;
    // If the GPU context is still recovering, onContextRestored will restart
    // the loop once it is safe to render again.
    if (this.running || this.contextLost) return;
    this.running = true;
    this.lastFrame = performance.now();
    this.rafId = requestAnimationFrame(this.animate);
  }

  resize() {
    const { width, height } = this.#measureViewport();
    this.viewport = { width, height };
    this.isCompact = width < 820 || this.isTablet;
    if (!this.qualityGovernorLocked) {
      this.pixelRatioCap = this.#computePixelRatioCap(width, height);
    }
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    const pixelRatio = Math.min(window.devicePixelRatio || 1, this.pixelRatioCap);
    this.quality.pixelRatio = pixelRatio;
    this.quality.shadows = this.renderer.shadowMap.enabled;
    // While the WebGL context is lost, keep camera/viewport bookkeeping fresh
    // but leave the dead context alone. Restoration triggers another resize().
    if (this.contextLost) return;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    if (this.composer) {
      this.composer.setPixelRatio(pixelRatio);
      this.composer.setSize(width, height);
    }
    this.updateBaseCamera?.(0);
    if (!this.running) this.renderOnce();
  }

  updateBaseCamera(dt) {
    const base = this.#cameraBasePosition();
    const look = this.#cameraLookTarget();
    const parallaxAmount = this.reducedMotion ? 0 : this.entered ? 1 : 0.55;
    const px = this.pointerSmooth.x * parallaxAmount;
    const py = this.pointerSmooth.y * parallaxAmount;
    const targetX = base.x + px * 0.62;
    const targetY = base.y + py * 0.36;
    const targetZ = base.z - Math.abs(px) * 0.15;
    const speed = this.reducedMotion || dt <= 0 ? 1 : 1 - Math.exp(-dt * 1.6);
    this.camera.position.x += (targetX - this.camera.position.x) * speed;
    this.camera.position.y += (targetY - this.camera.position.y) * speed;
    this.camera.position.z += (targetZ - this.camera.position.z) * speed;
    this.cameraLookSmooth.x += (look.x - this.cameraLookSmooth.x) * speed;
    this.cameraLookSmooth.y += (look.y - this.cameraLookSmooth.y) * speed;
    this.cameraLookSmooth.z += (look.z - this.cameraLookSmooth.z) * speed;
    this.camera.lookAt(this.cameraLookSmooth);
  }

  updateStations(dt, t) {
    this.stationNodes.forEach((root, id) => {
      const visual = root.userData.visual;
      if (!visual) return;
      const hover = root.userData.hover || 0;
      const targetHover = root.userData.hoverTarget || 0;
      const nextHover = hover + (targetHover - hover) * Math.min(1, dt * 8);
      root.userData.hover = nextHover;
      const baseScale = root.userData.baseScale || 1;
      const pulse = root.userData.clickPulse || 0;
      const bounce = pulse > 0 ? Math.sin((1 - pulse) * Math.PI * 2) * 0.08 : 0;
      visual.scale.setScalar(baseScale + nextHover * 0.035 + bounce);
      visual.position.y = Math.sin(t * 0.9 + root.position.x) * 0.025 + nextHover * 0.075;
      const label = root.userData.label;
      if (label) {
        label.position.y = label.userData.baseY + Math.sin(t * 1.1 + label.userData.phase) * 0.06 + nextHover * 0.08;
        label.visible = false;
      }
      if (root.userData.beacon) {
        const beacon = root.userData.beacon;
        beacon.position.y = 2.02 + Math.sin(t * 1.35 + root.position.x) * 0.08;
        beacon.rotation.y = t * 0.8 + root.position.x;
        beacon.rotation.z = 0.12;
        beacon.scale.setScalar(0.86 + nextHover * 0.24 + Math.sin(t * 1.7 + root.position.x) * 0.04);
        if (root.userData.beaconGlow) {
          root.userData.beaconGlow.position.y = beacon.position.y;
          root.userData.beaconGlow.material.opacity = 0.3 + nextHover * 0.22 + Math.sin(t * 1.8 + root.position.z) * 0.06;
        }
      }
      if (root.userData.light) {
        root.userData.light.intensity = 0.9 + Math.sin(t * 1.4 + root.position.x) * 0.18 + nextHover * 1.2;
      }
      const motes = root.userData.motes;
      if (motes) {
        motes.children.forEach((mote, i) => {
          const angle = mote.userData.angle + t * mote.userData.speed;
          const r = mote.userData.radius + Math.sin(t * 0.8 + i) * 0.1;
          mote.position.set(
            Math.cos(angle) * r,
            mote.userData.height + Math.sin(t * 1.2 + i) * 0.15,
            Math.sin(angle) * r * 0.6,
          );
        });
      }
      if (root.userData.clickPulse) {
        root.userData.clickPulse = Math.max(0, root.userData.clickPulse - dt * 1.8);
      }
    });

    if (this.musicNotes) {
      this.musicNotes.forEach((note, i) => {
        note.position.y = note.userData.baseY + Math.sin(t * 0.9 + note.userData.phase) * 0.1;
        note.material.opacity = 0.55 + Math.sin(t * 1.2 + i) * 0.2;
      });
    }
    if (this.pondRipples) {
      this.pondRipples.forEach((ripple, i) => {
        const progress = ((t * 0.18 + ripple.userData.phase) % 1);
        ripple.scale.setScalar(0.4 + progress * 2.5);
        ripple.material.opacity = (1 - progress) * 0.35;
      });
    }
    if (this.bounceDrop) {
      const drop = this.bounceDrop;
      drop.position.y = drop.userData.baseY + Math.sin(t * 1.35) * 0.17;
      drop.rotation.y = t * 0.4;
      drop.userData.glow.position.copy(drop.position);
      drop.userData.glow.material.opacity = 0.32 + Math.sin(t * 1.8) * 0.06;
    }
    if (this.puzzleStar) {
      this.puzzleStar.rotation.y = t * 0.5;
      this.puzzleStar.position.y = 1.95 + Math.sin(t * 1.15) * 0.06;
    }
    if (this.puzzleSparkle) {
      this.puzzleSparkle.position.y = this.puzzleStar.position.y;
      this.puzzleSparkle.material.opacity = 0.3 + Math.sin(t * 2) * 0.1;
    }
    if (this.seekLanterns) {
      this.seekLanterns.forEach((lantern, i) => {
        lantern.position.y = lantern.userData.baseY + Math.sin(t * 0.9 + lantern.userData.phase) * 0.055;
        lantern.material.opacity = 0.55 + Math.sin(t * 1.7 + i) * 0.15;
      });
    }
    if (this.seekLens) {
      this.seekLens.rotation.y = Math.sin(t * 0.6) * 0.06;
      this.seekLens.rotation.x = Math.cos(t * 0.5) * 0.03;
    }
    if (this.rainbowArcs) {
      this.rainbowArcs.forEach((arc, i) => {
        arc.material.opacity = 0.75 + Math.sin(t * 1.4 + i * 0.3) * 0.16;
      });
    }
    if (this.brush) {
      this.brush.rotation.z = -0.35 + Math.sin(t * 1.1) * 0.07;
    }
    if (this.buildBlocks) {
      this.buildBlocks.rotation.y = Math.sin(t * 0.5) * 0.18;
    }
    if (this.buildSnail) {
      this.buildSnail.position.y = 0.48 + Math.sin(t * 1.4) * 0.015;
    }
  }

  updateMascot(dt, t) {
    if (!this.mascot) return;
    const m = this.mascot;
    const bob = Math.sin(t * 1.2) * 0.09;
    m.position.y = 2.25 + bob;
    m.position.x = 0.25 + this.pointerSmooth.x * 0.15;
    m.rotation.z = Math.sin(t * 0.7) * 0.035;
    const spin = this.mascotSpin;
    if (spin > 0) {
      m.rotation.y = Math.sin((1 - spin) * Math.PI * 2) * 0.6;
      this.mascotSpin = Math.max(0, spin - dt * 1.2);
    } else {
      m.rotation.y += (this.pointerSmooth.x * 0.18 - m.rotation.y) * Math.min(1, dt * 2.2);
    }
    this.mascotBody.rotation.z = Math.sin(t * 0.8) * 0.03;
    const blinkCycle = (Math.sin(t * 0.7) + 1) / 2;
    const blink = blinkCycle > 0.975 ? 0.1 : 1;
    this.eyeGroups.forEach((eye) => {
      eye.scale.y += (blink - eye.scale.y) * Math.min(1, dt * 16);
    });
    const flap = Math.sin(t * 11) * 0.28;
    this.wings.forEach((wing, i) => {
      const side = i === 0 ? -1 : 1;
      wing.rotation.z = side * (-0.24 + flap * side);
      wing.rotation.x = 0.1 + Math.sin(t * 9) * 0.08;
    });
    this.antennae.forEach((star, i) => {
      star.rotation.z += dt * (i ? -0.7 : 0.7);
    });
    this.mascotMotes.forEach((mote, i) => {
      const angle = mote.userData.angle + t * mote.userData.speed;
      const r = mote.userData.radius;
      mote.position.set(
        Math.cos(angle) * r,
        mote.userData.height + Math.sin(t * 1.4 + i) * 0.12,
        Math.sin(angle) * r * 0.6,
      );
      mote.material.opacity = 0.28 + Math.sin(t * 2.4 + i) * 0.15;
    });
    if (this.mascotLight) {
      this.mascotLight.intensity = 3.5 + Math.sin(t * 1.8) * 0.6;
    }
  }

  updateFriends(dt, t) {
    this.friendNodes.forEach((friend) => {
      const { group, body, basePos } = friend;
      if (friend.type === "bee") {
        group.position.x = basePos.x + Math.sin(t * 0.6 + friend.phase) * 0.9;
        group.position.y = basePos.y + Math.sin(t * 1.3 + friend.phase) * 0.22;
        group.position.z = basePos.z + Math.cos(t * 0.45 + friend.phase) * 0.55;
        body.rotation.z = Math.sin(t * 1.4) * 0.1;
        if (this.beeWings) {
          this.beeWings.forEach((wing) => {
            wing.rotation.x = Math.sin(t * 24) * 0.6;
          });
        }
      } else if (friend.type === "butterfly") {
        group.position.x = basePos.x + Math.sin(t * 0.34 + 1.2) * 1.8;
        group.position.y = basePos.y + Math.sin(t * 0.55) * 0.65;
        group.position.z = basePos.z + Math.cos(t * 0.3) * 1.1;
        body.rotation.z = Math.sin(t * 0.7) * 0.08;
        if (this.butterflyWings) {
          this.butterflyWings.forEach((wing, i) => {
            wing.rotation.z = (i === 0 ? -1 : 1) * (0.35 + Math.sin(t * 8.4) * 0.4);
          });
        }
      } else if (friend.type === "ladybug") {
        const bounce = friend.reactClock ? Math.sin((1 - friend.reactClock) * Math.PI) * 0.3 : 0;
        group.position.y = basePos.y + bounce;
        if (bounce > 0) {
          body.rotation.z = Math.sin((1 - friend.reactClock) * Math.PI * 2) * 0.3;
        } else {
          body.rotation.z += (0 - body.rotation.z) * Math.min(1, dt * 2);
        }
        if (friend.reactClock) friend.reactClock = Math.max(0, friend.reactClock - dt * 1.5);
      } else if (friend.type === "snail") {
        // A very slow wander, just enough to feel alive.
        group.position.x = basePos.x + Math.sin(t * 0.12) * 0.1;
        body.position.y = Math.abs(Math.sin(t * 0.8)) * 0.01;
      }
    });
  }

  updateAtmosphere(dt, t) {
    if (this.fireflies) {
      const positions = this.fireflyGeometry.attributes.position.array;
      this.fireflySeeds.forEach((seed, i) => {
        const x = seed.baseX + Math.sin(t * seed.speed + seed.phase) * seed.amp;
        const y = seed.baseY + Math.cos(t * seed.speed * 0.7 + seed.phase) * seed.amp * 0.6;
        const z = seed.baseZ + Math.sin(t * seed.speed * 0.5 + seed.phase) * seed.amp;
        positions[i * 3] = x;
        positions[i * 3 + 1] = y;
        positions[i * 3 + 2] = z;
      });
      this.fireflyGeometry.attributes.position.needsUpdate = true;
      this.fireflies.material.opacity = 0.7 + Math.sin(t * 0.8) * 0.15;
    }
    if (this.petals) {
      const positions = this.petals.geometry.attributes.position.array;
      this.petalSeeds.forEach((seed, i) => {
        positions[i * 3] = seed.x + Math.sin(t * seed.speed + seed.phase) * 0.8;
        let y = seed.y - ((t * seed.speed * 0.14) % 7.2);
        if (y < 0.45) y += 7.2;
        positions[i * 3 + 1] = y;
        positions[i * 3 + 2] = seed.z + Math.cos(t * seed.speed * 0.8 + seed.phase) * 0.5;
      });
      this.petals.geometry.attributes.position.needsUpdate = true;
    }
    if (this.ambientBugs) {
      this.ambientBugs.forEach((bug) => {
        const { center, phase, radius } = bug.userData;
        bug.position.x = center.x + Math.cos(t * 0.6 + phase) * radius;
        bug.position.y = center.y + Math.sin(t * 0.9 + phase) * 0.3;
        bug.position.z = center.z + Math.sin(t * 0.5 + phase) * radius * 0.6;
      });
    }
    if (this.clouds) {
      this.clouds.forEach((cloud) => {
        cloud.position.x = cloud.userData.baseX + Math.sin(t * cloud.userData.speed * 0.18 + cloud.userData.phase) * 1.2;
      });
    }
    if (this.balloons) {
      this.balloons.forEach((balloon) => {
        balloon.position.y = balloon.userData.baseY + Math.sin(t * 0.3 + balloon.userData.phase) * 0.28;
        balloon.rotation.y = Math.sin(t * 0.12 + balloon.userData.phase) * 0.1;
      });
    }
    if (this.skyRainbow) {
      this.skyRainbow.material.opacity = 0.46 + Math.sin(t * 0.22) * 0.09;
    }
    if (this.distant) {
      this.distant.children.forEach((island) => {
        island.position.y += Math.sin(t * 0.4 + island.userData.phase) * 0.0015;
      });
    }
    if (this.treeLanterns) {
      this.treeLanterns.forEach((lantern) => {
        lantern.position.y = lantern.userData.baseY + Math.sin(t * 0.8 + lantern.userData.phase) * 0.04;
      });
    }
    if (this.canopy) {
      this.canopy.forEach((blob) => {
        blob.mesh.position.y = blob.baseY + Math.sin(t * 0.25 + blob.phase) * 0.015;
      });
    }
    if (this.flowerSway) {
      this.flowerSway.forEach((flower) => {
        const phase = flower.userData.phase;
        flower.rotation.z = Math.sin(t * 0.9 + phase) * 0.025;
      });
    }
    if (this.wishStar) {
      this.wishStar.rotation.y = t * 0.45;
      if (this.wishLit) {
        this.wishStar.position.y = 8.8 + Math.sin(t * 1.3) * 0.1;
        this.wishGlow.material.opacity = 0.7 + Math.sin(t * 1.7) * 0.18;
      }
    }
    if (this.fireworkBursts.length) {
      this.fireworkBursts = this.fireworkBursts.filter((burst) => {
        burst.age += dt;
        const positions = burst.points.geometry.attributes.position.array;
        burst.velocities.forEach((velocity, i) => {
          positions[i * 3] += velocity.x * dt;
          positions[i * 3 + 1] += velocity.y * dt;
          positions[i * 3 + 2] += velocity.z * dt;
          velocity.y -= 2.4 * dt;
          velocity.multiplyScalar(0.985);
        });
        burst.points.geometry.attributes.position.needsUpdate = true;
        burst.points.material.opacity = Math.max(0, 1 - burst.age / burst.life);
        burst.points.material.size = 0.18 * Math.max(0.3, 1 - burst.age / burst.life);
        if (burst.age > burst.life) {
          this.scene.remove(burst.points);
          burst.points.geometry.dispose();
          burst.points.material.dispose();
          return false;
        }
        return true;
      });
    }
  }

  animate(now) {
    if (!this.running || this.contextLost) return;
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000 || 0.016);
    this.lastFrame = now;

    // Reduced-motion mode keeps the diorama calm and still: no parallax,
    // flapping, drifting petals, swaying flowers or fireworks. The scene is
    // still re-rendered so direct state changes (wish tree lighting, context
    // restoration, resize) appear immediately.
    if (this.reducedMotion) {
      this.pointerSmooth.set(0, 0);
      this.updateBaseCamera(0);
      this.renderOnce();
      this.#trackPerformance(dt);
      this.rafId = requestAnimationFrame(this.animate);
      return;
    }

    this.elapsed += dt;
    const t = this.elapsed;

    this.updateBaseCamera(dt);
    this.updateStations(dt, t);
    this.updateMascot(dt, t);
    this.updateFriends(dt, t);
    this.updateAtmosphere(dt, t);

    this.renderOnce();
    this.#trackPerformance(dt);
    this.rafId = requestAnimationFrame(this.animate);
  }

  renderOnce() {
    if (this.contextLost) return;
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  destroy() {
    this.destroyed = true;
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    if (this.resizePending) cancelAnimationFrame(this.resizePending);
    this.rafId = 0;
    this.resizePending = 0;
    this.resizeObserver?.disconnect();
    this.motionQuery?.removeEventListener?.("change", this.onMotionChange);
    window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("orientationchange", this.onResize);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.canvas.removeEventListener("webglcontextlost", this.onContextLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onContextRestored);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
    this.canvas.removeEventListener("pointerleave", this.onPointerLeave);
    this.canvas.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("pointercancel", this.onPointerCancel);
    this.canvas.removeEventListener("contextmenu", this.onContextMenu);
    this.#clearFireworks();
    this.renderer.dispose();
    this.scene.traverse((object) => {
      object.geometry?.dispose?.();
      if (Array.isArray(object.material)) object.material.forEach((m) => m.dispose?.());
      else object.material?.dispose?.();
    });
  }
}
