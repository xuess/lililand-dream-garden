import { rand, choose, clamp, $, $$ } from "../core/utils.js";
import { burst, confettiRain } from "../core/fx.js";
import { FRIENDS, friendSvg, friendName } from "../core/art.js";

const SPOTS = [
  { x: 17, y: 36, size: 56 },
  { x: 39, y: 29, size: 60 },
  { x: 62, y: 24, size: 48 },
  { x: 81, y: 38, size: 58 },
  { x: 88, y: 67, size: 64 },
  { x: 68, y: 70, size: 52 },
  { x: 48, y: 58, size: 58 },
  { x: 27, y: 70, size: 55 },
  { x: 12, y: 57, size: 46 },
  { x: 54, y: 79, size: 62 },
  { x: 75, y: 52, size: 47 },
  { x: 32, y: 46, size: 50 },
];

const FOUND_LINES = {
  ladybug: "点点藏在叶子上数星星呢！它说你的眼睛真亮。",
  bee: "嗡嗡！蜜蜜正抱着一小罐花蜜，它邀请你一起去采蜜。",
  butterfly: "蝶蝶的翅膀把月光分成了好多颜色，好漂亮呀。",
  snail: "慢慢说：别着急，慢慢找也是一种魔法。",
  grasshopper: "跳跳一直在叶子上蹦来蹦去，终于被你发现啦！",
  firefly: "亮亮提着小灯笼，把整片森林都照得暖洋洋的。",
};

function backgroundSvg() {
  return `
  <svg class="seek-bg" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="seek-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#1b254f"/>
        <stop offset=".42" stop-color="#35456f"/>
        <stop offset=".72" stop-color="#4d786e"/>
        <stop offset="1" stop-color="#1b3a3d"/>
      </linearGradient>
      <radialGradient id="seek-moon-glow" cx="50%" cy="50%" r="50%">
        <stop offset="0" stop-color="#fff6c7" stop-opacity=".75"/>
        <stop offset=".45" stop-color="#ffe9a1" stop-opacity=".16"/>
        <stop offset="1" stop-color="#ffe9a1" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="seek-water" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#46758a" stop-opacity=".85"/>
        <stop offset="1" stop-color="#182f45"/>
      </linearGradient>
      <linearGradient id="seek-mushroom" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#b88bd2"/>
        <stop offset="1" stop-color="#714f99"/>
      </linearGradient>
      <linearGradient id="seek-mushroom2" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#e7949e"/>
        <stop offset="1" stop-color="#995b7c"/>
      </linearGradient>
      <filter id="seek-soft-blur" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="9"/>
      </filter>
      <filter id="seek-glow" x="-80%" y="-80%" width="260%" height="260%">
        <feGaussianBlur stdDeviation="7" result="blur"/>
        <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
    </defs>
    <rect width="1200" height="800" fill="url(#seek-sky)"/>
    <circle cx="1000" cy="136" r="190" fill="url(#seek-moon-glow)"/>
    <circle cx="1000" cy="136" r="60" fill="#fff2ba" opacity=".95"/>
    <circle cx="982" cy="121" r="9" fill="#e1ce8e" opacity=".4"/>
    <circle cx="1019" cy="157" r="6" fill="#e1ce8e" opacity=".3"/>
    <g fill="#fff5ca">
      <circle cx="140" cy="80" r="2"/><circle cx="260" cy="140" r="1.4"/><circle cx="355" cy="78" r="2.4"/>
      <circle cx="512" cy="125" r="1.5"/><circle cx="700" cy="72" r="2"/><circle cx="828" cy="172" r="1.3"/>
      <circle cx="1100" cy="88" r="2"/><circle cx="934" cy="240" r="1.3"/><circle cx="65" cy="214" r="1.5"/>
    </g>
    <g opacity=".38" fill="#fff2c9">
      <path d="M223 102l2 7 7 2-7 2-2 7-2-7-7-2 7-2z"/>
      <path d="M578 81l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>
      <path d="M858 104l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/>
    </g>

    <g opacity=".45" filter="url(#seek-soft-blur)" fill="#101e39">
      <ellipse cx="300" cy="316" rx="240" ry="70"/>
      <ellipse cx="880" cy="290" rx="300" ry="80"/>
      <ellipse cx="660" cy="360" rx="380" ry="60"/>
    </g>

    <g fill="#182b43" opacity=".72">
      <path d="M-30 430c120-60 248-38 348-4 94 32 176 22 238-8 124-60 272-33 380 18 88 42 190 44 304 8v248H-30z"/>
    </g>
    <g fill="#1e3a48" opacity=".85">
      <path d="M-20 504c98-45 186-44 258-17 88 33 155 32 244 6 120-36 234-30 344 12 89 34 173 38 294 6v214H-20z"/>
    </g>

    <g stroke="#0e2632" stroke-width="20" stroke-linecap="round" opacity=".76">
      <path d="M78 410c12-98 3-185-22-265"/>
      <path d="M105 424c22-93 52-153 108-220"/>
      <path d="M1070 430c-8-120 9-212 65-292"/>
      <path d="M1130 442c5-87 29-163 92-222"/>
    </g>
    <g fill="#102934" opacity=".8">
      <ellipse cx="53" cy="204" rx="100" ry="43"/>
      <ellipse cx="157" cy="250" rx="116" ry="50"/>
      <ellipse cx="1099" cy="192" rx="132" ry="52"/>
      <ellipse cx="1166" cy="284" rx="108" ry="45"/>
    </g>

    <!-- distant mushrooms -->
    <g opacity=".6">
      <path d="M185 580c-22-6-29-30-11-42 20-14 48 2 46 22 0 12-18 22-35 20z" fill="#8268a7"/>
      <rect x="195" y="574" width="22" height="72" rx="10" fill="#c3afc8"/>
      <path d="M866 526c-50-8-62-53-22-68 45-17 91 14 83 44-5 21-32 29-61 24z" fill="#b26f88"/>
      <rect x="899" y="521" width="23" height="88" rx="10" fill="#cbb8c7"/>
    </g>

    <!-- large mushroom left -->
    <g>
      <ellipse cx="190" cy="718" rx="120" ry="25" fill="#0d2833" opacity=".45"/>
      <path d="M152 699c-5-78 4-132 28-146 22-13 43-3 51 29 15 61 5 101 2 118z" fill="#d9c8bd"/>
      <path d="M118 566c-16-77 40-134 112-128 67 5 111 60 92 121-8 28-37 36-103 34-54-1-92-7-101-27z" fill="url(#seek-mushroom)"/>
      <g fill="#e8d8f0" opacity=".65">
        <circle cx="160" cy="498" r="17"/><circle cx="245" cy="469" r="11"/><circle cx="289" cy="536" r="19"/><circle cx="205" cy="574" r="8"/>
      </g>
      <path d="M183 634h48l-7 59c-9 12-25 12-34 0z" fill="#3b2b4a" opacity=".68"/>
      <circle cx="234" cy="660" r="3" fill="#ffd870"/>
    </g>

    <!-- large mushroom right -->
    <g>
      <ellipse cx="1008" cy="694" rx="114" ry="23" fill="#0d2833" opacity=".45"/>
      <path d="M1002 674c-5-66 4-113 25-123 18-9 34 3 38 25 10 48 2 79 0 93z" fill="#d7c1b8"/>
      <path d="M944 558c-10-66 40-116 103-108 57 8 92 55 77 106-7 23-31 30-94 27-49-2-80-7-86-25z" fill="url(#seek-mushroom2)"/>
      <g fill="#f5dddc" opacity=".7">
        <circle cx="985" cy="494" r="15"/><circle cx="1048" cy="477" r="9"/><circle cx="1091" cy="530" r="14"/><circle cx="1015" cy="556" r="7"/>
      </g>
      <path d="M990 618h44l-6 52c-9 11-23 11-32 0z" fill="#3b2b4a" opacity=".65"/>
    </g>

    <!-- moon pond -->
    <g>
      <path d="M398 640c116-42 308-52 465-9 70 19 119 45 122 73 3 31-100 53-284 57-184 4-310-17-316-54-2-13 6-23 13-30z" fill="url(#seek-water)" opacity=".9"/>
      <ellipse cx="716" cy="688" rx="105" ry="18" fill="#d6e7da" opacity=".16"/>
      <g stroke="#d2e9de" fill="none" opacity=".35">
        <path d="M536 680c23-7 51-8 76-2"/><path d="M761 656c23-5 49-2 69 6"/><path d="M620 715c31-7 63-7 93-1"/><path d="M852 692c17-3 33-1 48 4"/>
      </g>
      <g fill="#4e967f">
        <ellipse cx="566" cy="669" rx="48" ry="15"/>
        <ellipse cx="800" cy="706" rx="37" ry="11"/>
      </g>
      <circle cx="585" cy="663" r="8" fill="#ffd8ea" opacity=".8"/>
      <circle cx="778" cy="701" r="6" fill="#ffefb6" opacity=".8"/>
    </g>

    <!-- glowing flowers and lanterns -->
    <g>
      <g transform="translate(347 540)">
        <path d="M0 0v72" stroke="#5b8f76" stroke-width="4"/>
        <g fill="#ffb7d4">
          <ellipse cx="0" cy="-13" rx="11" ry="20"/><ellipse cx="16" cy="-1" rx="11" ry="20" transform="rotate(72 16 -1)"/>
          <ellipse cx="9" cy="19" rx="11" ry="20" transform="rotate(144 9 19)"/>
          <ellipse cx="-9" cy="19" rx="11" ry="20" transform="rotate(216 -9 19)"/>
          <ellipse cx="-16" cy="-1" rx="11" ry="20" transform="rotate(288 -16 -1)"/>
        </g>
        <circle r="10" fill="#ffe27a"/>
      </g>
      <g transform="translate(800 524) scale(.85)">
        <path d="M0 0v64" stroke="#5b8f76" stroke-width="4"/>
        <g fill="#c7b1ff">
          <ellipse cx="0" cy="-12" rx="10" ry="18"/><ellipse cx="15" cy="-1" rx="10" ry="18" transform="rotate(72 15 -1)"/>
          <ellipse cx="8" cy="17" rx="10" ry="18" transform="rotate(144 8 17)"/>
          <ellipse cx="-8" cy="17" rx="10" ry="18" transform="rotate(216 -8 17)"/>
          <ellipse cx="-15" cy="-1" rx="10" ry="18" transform="rotate(288 -15 -1)"/>
        </g>
        <circle r="9" fill="#ffe27a"/>
      </g>
      <g transform="translate(444 588)">
        <path d="M0 0v58" stroke="#5b8f76" stroke-width="3"/>
        <g fill="#ffd098">
          <ellipse cx="0" cy="-10" rx="9" ry="16"/><ellipse cx="13" cy="-1" rx="9" ry="16" transform="rotate(72 13 -1)"/>
          <ellipse cx="7" cy="15" rx="9" ry="16" transform="rotate(144 7 15)"/>
          <ellipse cx="-7" cy="15" rx="9" ry="16" transform="rotate(216 -7 15)"/>
          <ellipse cx="-13" cy="-1" rx="9" ry="16" transform="rotate(288 -13 -1)"/>
        </g>
        <circle r="8" fill="#ffefae"/>
      </g>
    </g>

    <!-- tiny fireflies -->
    <g fill="#ffe9a3" filter="url(#seek-glow)">
      <circle cx="335" cy="398" r="3"/><circle cx="700" cy="330" r="2.5"/><circle cx="920" cy="430" r="3.5"/>
      <circle cx="577" cy="417" r="2"/><circle cx="270" cy="520" r="2.2"/><circle cx="1060" cy="600" r="2.6"/>
      <circle cx="160" cy="630" r="2"/><circle cx="820" cy="610" r="2.3"/><circle cx="514" cy="247" r="2.4"/>
    </g>

    <!-- soft foreground grass -->
    <path d="M0 760c110-36 198-18 276 18 74 34 150 44 245 22 130-29 235-18 328 10 103 31 207 29 351-11v101H0z" fill="#153b37" opacity=".85"/>
  </svg>`;
}

function foregroundSvg() {
  return `
  <svg viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <g fill="#0f2d31" opacity=".76">
      <path d="M-40 330C77 290 118 353 87 424 61 488 0 509-40 497z"/>
      <path d="M-20 687c84-37 159-28 209 10 43 32 50 73 7 104H-20z"/>
      <path d="M1220 615c-95-20-166 18-183 60-18 44 10 85 84 95h120V615z"/>
      <path d="M1220 28c-57 17-104 58-122 104-9 25 3 41 31 31 49-18 73-51 91-135z"/>
      <path d="M240-10c-4 89 26 144 92 169 36 13 50-6 32-37-25-46-62-78-124-132z"/>
      <path d="M840-20c35 68 78 105 142 113 37 4 46-17 22-40-34-33-84-56-164-73z"/>
    </g>
    <g fill="#18453f" opacity=".82">
      <path d="M0 800c16-126 84-190 188-210 76-14 120 18 105 72-15 58-74 97-159 116z"/>
      <path d="M1200 800c-22-122-93-185-195-204-72-14-115 18-101 70 14 56 71 95 151 114z"/>
      <path d="M420-20c11 54 41 92 89 108 29 10 43-4 28-26-15-23-54-53-103-82z"/>
    </g>
    <g fill="#1f544a" opacity=".64">
      <path d="M0 610c100-60 197-43 240 19 20 29 0 51-38 39-54-17-103-27-202-20z"/>
      <path d="M1200 376c-82-3-135 30-139 80-3 31 22 40 51 21 35-23 61-51 88-101z"/>
    </g>
    <g stroke="#2b6655" stroke-width="4" fill="none" opacity=".75">
      <path d="M146 800c-25-102-5-169 60-222M178 800c7-86 34-143 82-179M1030 800c18-99 2-177-53-232M1075 800c-7-91-30-152-70-189"/>
    </g>
  </svg>`;
}

export function mountSeek(stage, api) {
  let found = new Set();
  let hintsUsed = 0;
  let startAt = Date.now();
  let finished = false;
  let disposed = false;
  let hintTimer = 0;
  let clockTimer = 0;
  let finishTimer = 0;
  let messageTimer = 0;

  const shuffledSpots = [...SPOTS].sort(() => Math.random() - 0.5).slice(0, FRIENDS.length);
  const assignments = FRIENDS.map((friend, i) => {
    const spot = shuffledSpots[i];
    return {
      ...friend,
      x: clamp(spot.x + rand(-2.5, 2.5), 8, 91),
      y: clamp(spot.y + rand(-2.7, 2.7), 28, 83),
      size: spot.size + rand(-4, 5),
      rotate: rand(-9, 9),
    };
  });

  const tray = FRIENDS.map(
    (friend) => `
    <button class="seek-slot" type="button" data-friend="${friend.id}" aria-label="${friend.name}，还没找到">
      <span class="seek-slot-art">${friendSvg(friend.id)}</span>
      <span class="seek-slot-check">✓</span>
    </button>
  `,
  ).join("");

  stage.innerHTML = `
    <div class="seek-game">
      <div class="seek-scene" tabindex="-1">
        <div class="seek-bg-layer">${backgroundSvg()}</div>
        <div class="seek-fireflies" aria-hidden="true">
          ${Array.from({ length: 22 }, () => `<i style="--x:${rand(4, 96)}%;--y:${rand(20, 88)}%;--delay:${rand(0, 6)}s;--dur:${rand(4, 9)}s;--size:${rand(2, 5)}px"></i>`).join("")}
        </div>
        <div class="seek-mobile-decor" aria-hidden="true">
          <span class="seek-deco-mushroom m1"><i></i><b></b></span>
          <span class="seek-deco-mushroom m2"><i></i><b></b></span>
          <span class="seek-deco-flower f1"><i></i><b></b></span>
          <span class="seek-deco-flower f2"><i></i><b></b></span>
          <span class="seek-deco-grass g1"></span>
          <span class="seek-deco-grass g2"></span>
        </div>
        <div class="seek-targets">
          ${assignments
            .map(
              (friend) => `
              <button class="seek-friend" type="button" data-friend="${friend.id}" aria-label="找到${friend.name}" style="--x:${friend.x}%;--y:${friend.y}%;--size:${friend.size}px;--rot:${friend.rotate}deg;--delay:${rand(0, 4)}s">
                <span class="seek-friend-glow"></span>
                <span class="seek-friend-art">${friendSvg(friend.id)}</span>
                <span class="seek-friend-spark">✦</span>
              </button>
            `,
            )
            .join("")}
        </div>
        <div class="seek-foreground">${foregroundSvg()}</div>
        <div class="seek-darkness" aria-hidden="true"></div>
        <div class="seek-lightbeam" aria-hidden="true"></div>
        <div class="seek-ripples" aria-hidden="true"></div>
        <div class="seek-hud">
          <div class="seek-heading">
            <span class="seek-kicker">✦ 萤光森林 · 藏猫猫</span>
            <h3>谁躲在树叶后面？</h3>
            <p>点亮手电筒，找齐 6 位虫虫朋友。</p>
          </div>
          <div class="seek-controls">
            <div class="seek-count"><b><span class="seek-found-count">0</span> / 6</b><small>找到的朋友</small></div>
            <div class="seek-tray" aria-label="需要寻找的朋友">${tray}</div>
            <button class="seek-hint-button" type="button" aria-label="给点提示"><svg class="icon" aria-hidden="true"><use href="#icon-hint"></use></svg><span>给点提示</span></button>
          </div>
        </div>
        <div class="seek-message" aria-live="polite">
          <span>✦</span>
          <b>让手电筒的光慢慢走，虫虫朋友就藏在光里。</b>
        </div>
        <div class="seek-bottom">
          <span class="seek-time">00:00</span>
          <span class="seek-hint-used">提示 0 次</span>
        </div>
      </div>
    </div>
  `;

  const scene = $(".seek-scene", stage);
  const darkness = $(".seek-darkness", stage);
  const lightbeam = $(".seek-lightbeam", stage);
  const foundCountEl = $(".seek-found-count", stage);
  const messageEl = $(".seek-message", stage);
  const timeEl = $(".seek-time", stage);
  const hintUsedEl = $(".seek-hint-used", stage);
  const hintButton = $(".seek-hint-button", stage);
  const slots = $$(".seek-slot", stage);
  const targets = $$(".seek-friend", stage);
  const ripples = $(".seek-ripples", stage);

  const setMessage = (text, icon = "✦") => {
    messageEl.innerHTML = `<span>${icon}</span><b>${text}</b>`;
    messageEl.classList.remove("is-new");
    requestAnimationFrame(() => messageEl.classList.add("is-new"));
    window.clearTimeout(messageTimer);
    messageTimer = window.setTimeout(() => {
      if (!finished) {
        messageEl.classList.remove("is-new");
        messageEl.innerHTML = `<span>✦</span><b>让手电筒的光慢慢走，虫虫朋友就藏在光里。</b>`;
      }
    }, 4000);
  };

  const updateFoundHud = () => {
    foundCountEl.textContent = String(found.size);
    slots.forEach((slot) => {
      const id = slot.dataset.friend;
      slot.classList.toggle("is-found", found.has(id));
      if (found.has(id)) {
        slot.setAttribute("aria-label", `${friendName(id)}，已找到`);
        slot.disabled = true;
      }
    });
  };

  const updateTime = () => {
    const seconds = Math.floor((Date.now() - startAt) / 1000);
    timeEl.textContent = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  };

  const moveLight = (clientX, clientY) => {
    const rect = scene.getBoundingClientRect();
    const x = clamp(((clientX - rect.left) / rect.width) * 100, 0, 100);
    const y = clamp(((clientY - rect.top) / rect.height) * 100, 0, 100);
    scene.style.setProperty("--mx", `${x}%`);
    scene.style.setProperty("--my", `${y}%`);
    scene.style.setProperty("--shift-x", `${((x - 50) / 50) * -5}px`);
    scene.style.setProperty("--shift-y", `${((y - 50) / 50) * -4}px`);
    scene.style.setProperty("--shift-fx", `${((x - 50) / 50) * 2}px`);
    scene.style.setProperty("--shift-fy", `${((y - 50) / 50) * 2}px`);
  };

  const onScenePointerMove = (event) => moveLight(event.clientX, event.clientY);
  const onScenePointerDown = (event) => moveLight(event.clientX, event.clientY);

  const createRipple = (clientX, clientY) => {
    const rect = scene.getBoundingClientRect();
    const ripple = document.createElement("span");
    ripple.className = "seek-ripple";
    ripple.textContent = "✦";
    ripple.style.left = `${clientX - rect.left}px`;
    ripple.style.top = `${clientY - rect.top}px`;
    ripples.appendChild(ripple);
    window.setTimeout(() => ripple.remove(), 760);
  };

  const findFriend = (target) => {
    if (finished) return;
    const id = target.dataset.friend;
    if (found.has(id)) return;
    found.add(id);
    target.classList.add("is-found");
    target.disabled = true;
    const rect = target.getBoundingClientRect();
    burst(rect.left + rect.width / 2, rect.top + rect.height / 2, {
      count: 22,
      spread: 150,
      emojis: ["✨", "💖", "🍃"],
      duration: 950,
    });
    api.audio.playSfx("found");
    updateFoundHud();
    setMessage(FOUND_LINES[id] || "找到虫虫朋友啦！", "💛");
    if (found.size === FRIENDS.length) {
      finish();
    }
  };

  const finish = () => {
    if (finished) return;
    finished = true;
    api.audio.playSfx("success");
    confettiRain(44);
    setMessage("全找到啦！森林的月光变成了小星星。", "⭐");
    finishTimer = window.setTimeout(() => {
      if (disposed) return;
      const seconds = Math.max(1, Math.round((Date.now() - startAt) / 1000));
      api.finish({
        stars: 3,
        title: "森林里的小侦探！",
        message: "六位虫虫朋友都被你找到了，月亮也为你们点亮了小灯笼。",
        stat: `找到 6 / 6 位朋友 · 用时 ${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")} · 提示 ${hintsUsed} 次`,
        gameId: "seek",
      });
    }, 1500);
  };

  const onSceneClick = (event) => {
    if (finished) return;
    const target = event.target.closest(".seek-friend");
    if (target) {
      event.stopPropagation();
      findFriend(target);
      return;
    }
    if (event.target.closest(".seek-hint-button") || event.target.closest(".seek-slot")) return;
    createRipple(event.clientX, event.clientY);
    api.audio.playSfx("wrong");
  };

  const giveHint = (friendId = null) => {
    if (finished) return;
    const remaining = assignments.filter((friend) => !found.has(friend.id));
    if (!remaining.length) return;
    const chosen = friendId ? remaining.find((f) => f.id === friendId) || choose(remaining) : choose(remaining);
    const target = targets.find((el) => el.dataset.friend === chosen.id);
    if (!target) return;
    hintsUsed += 1;
    hintUsedEl.textContent = `提示 ${hintsUsed} 次`;
    targets.forEach((t) => t.classList.remove("is-hinted"));
    target.classList.add("is-hinted");
    api.audio.playSfx("sparkle");
    setMessage(`${friendName(chosen.id)}正在发光的地方，看见了吗？`, "🔎");
    window.clearTimeout(hintTimer);
    hintTimer = window.setTimeout(() => target.classList.remove("is-hinted"), 3200);
  };

  slots.forEach((slot) => {
    slot.addEventListener("click", (event) => {
      event.stopPropagation();
      if (slot.classList.contains("is-found")) return;
      giveHint(slot.dataset.friend);
    });
  });
  hintButton.addEventListener("click", (event) => {
    event.stopPropagation();
    giveHint();
  });
  const onScenePointerLeave = () => {
    scene.style.setProperty("--mx", "55%");
    scene.style.setProperty("--my", "48%");
    scene.style.setProperty("--shift-x", "0px");
    scene.style.setProperty("--shift-y", "0px");
    scene.style.setProperty("--shift-fx", "0px");
    scene.style.setProperty("--shift-fy", "0px");
  };

  scene.addEventListener("pointermove", onScenePointerMove);
  scene.addEventListener("pointerdown", onScenePointerDown);
  scene.addEventListener("click", onSceneClick);
  scene.addEventListener("pointerleave", onScenePointerLeave);

  updateFoundHud();
  updateTime();
  clockTimer = window.setInterval(updateTime, 500);
  requestAnimationFrame(() => scene.classList.add("is-ready"));

  return () => {
    disposed = true;
    clearInterval(clockTimer);
    clearTimeout(hintTimer);
    clearTimeout(finishTimer);
    clearTimeout(messageTimer);
    scene.removeEventListener("pointermove", onScenePointerMove);
    scene.removeEventListener("pointerdown", onScenePointerDown);
    scene.removeEventListener("click", onSceneClick);
    scene.removeEventListener("pointerleave", onScenePointerLeave);
  };
}
