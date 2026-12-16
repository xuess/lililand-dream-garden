const FRIEND_META = {
  ladybug: { name: "点点", label: "小瓢虫", color: "#ff7f8f" },
  bee: { name: "蜜蜜", label: "小蜜蜂", color: "#f3b53d" },
  butterfly: { name: "蝶蝶", label: "小蝴蝶", color: "#b78ce1" },
  snail: { name: "慢慢", label: "小蜗牛", color: "#e49c61" },
  grasshopper: { name: "跳跳", label: "小蚱蜢", color: "#76c789" },
  firefly: { name: "亮亮", label: "小萤火虫", color: "#ffd05b" },
};

export const FRIEND_IDS = Object.keys(FRIEND_META);
export const FRIENDS = Object.entries(FRIEND_META).map(([id, meta]) => ({ id, ...meta }));

export function friendName(id) {
  return FRIEND_META[id]?.name || "虫虫朋友";
}

export function friendSvg(id, className = "") {
  const cls = className ? ` class="${className}"` : "";
  const shared = `xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"${cls}`;
  switch (id) {
    case "ladybug":
      return `<svg ${shared}>
        <defs>
          <radialGradient id="lb-shell" cx="42%" cy="28%" r="78%">
            <stop offset="0" stop-color="#ffabb5"/>
            <stop offset=".55" stop-color="#f26477"/>
            <stop offset="1" stop-color="#d63f5b"/>
          </radialGradient>
        </defs>
        <ellipse cx="60" cy="101" rx="33" ry="8" fill="#5a3d74" opacity=".15"/>
        <g stroke-linecap="round">
          <path d="M38 81L25 92M37 68L22 73M82 81L95 92M83 68L98 73" stroke="#503a58" stroke-width="4"/>
          <path d="M51 44C47 34 39 30 31 28M69 44C73 34 81 30 89 28" fill="none" stroke="#503a58" stroke-width="3.4"/>
          <circle cx="30" cy="27" r="4" fill="#ffd365"/>
          <circle cx="90" cy="27" r="4" fill="#ffd365"/>
          <ellipse cx="60" cy="76" rx="36" ry="29" fill="url(#lb-shell)"/>
          <path d="M60 50V103" stroke="#8e2d48" stroke-width="2.5" opacity=".55"/>
          <ellipse cx="60" cy="60" rx="23" ry="18" fill="#4b3550"/>
          <ellipse cx="53" cy="57" rx="7" ry="8.5" fill="#fffdf2"/>
          <ellipse cx="67" cy="57" rx="7" ry="8.5" fill="#fffdf2"/>
          <circle cx="54" cy="58" r="3.2" fill="#35233d"/>
          <circle cx="66" cy="58" r="3.2" fill="#35233d"/>
          <circle cx="55.2" cy="56.6" r="1.15" fill="#fff"/>
          <circle cx="67.2" cy="56.6" r="1.15" fill="#fff"/>
          <path d="M55 67c3 3 7 3 10 0" fill="none" stroke="#2d1b32" stroke-width="2.3"/>
          <circle cx="37" cy="73" r="5.5" fill="#4b3550" opacity=".9"/>
          <circle cx="82" cy="80" r="7" fill="#4b3550" opacity=".9"/>
          <circle cx="45" cy="91" r="4.5" fill="#4b3550" opacity=".9"/>
          <circle cx="77" cy="57" r="4" fill="#4b3550" opacity=".9"/>
          <path d="M35 60c3-11 13-18 26-19" fill="none" stroke="#fff" stroke-width="4" opacity=".22"/>
        </g>
      </svg>`;
    case "bee":
      return `<svg ${shared}>
        <defs>
          <linearGradient id="bee-body" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stop-color="#ffe38e"/>
            <stop offset="1" stop-color="#f4b63f"/>
          </linearGradient>
          <linearGradient id="bee-wing" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#e8fdff" stop-opacity=".92"/>
            <stop offset="1" stop-color="#b5e7ff" stop-opacity=".5"/>
          </linearGradient>
        </defs>
        <ellipse cx="60" cy="102" rx="31" ry="7" fill="#503d63" opacity=".14"/>
        <g>
          <ellipse cx="38" cy="49" rx="19" ry="14" fill="url(#bee-wing)" stroke="#c7f3ff" stroke-width="2" transform="rotate(-28 38 49)"/>
          <ellipse cx="82" cy="49" rx="19" ry="14" fill="url(#bee-wing)" stroke="#c7f3ff" stroke-width="2" transform="rotate(28 82 49)"/>
          <path d="M45 41C44 32 48 27 52 24M75 41c1-9-3-14-7-17" fill="none" stroke="#61484d" stroke-width="3" stroke-linecap="round"/>
          <circle cx="52" cy="23" r="3.5" fill="#ffcf5b"/>
          <circle cx="68" cy="23" r="3.5" fill="#ffcf5b"/>
          <ellipse cx="60" cy="77" rx="33" ry="26" fill="url(#bee-body)"/>
          <path d="M33 70c8 6 15 8 27 8 14 0 21-3 29-9M38 88c11 5 33 5 45-2" fill="none" stroke="#6b4c43" stroke-width="8" opacity=".8"/>
          <ellipse cx="47" cy="63" rx="6.5" ry="8" fill="#fffdf2"/>
          <ellipse cx="63" cy="63" rx="6.5" ry="8" fill="#fffdf2"/>
          <circle cx="48" cy="64" r="3" fill="#3b2b38"/>
          <circle cx="62" cy="64" r="3" fill="#3b2b38"/>
          <circle cx="49" cy="62.7" r="1" fill="#fff"/>
          <circle cx="63" cy="62.7" r="1" fill="#fff"/>
          <path d="M50 73c3 4 9 4 12 0" fill="none" stroke="#6a3d40" stroke-width="2.2" stroke-linecap="round"/>
          <circle cx="37" cy="76" r="6" fill="#ff9e9e" opacity=".45"/>
          <circle cx="76" cy="76" r="6" fill="#ff9e9e" opacity=".45"/>
          <path d="M94 80c5 1 8 4 9 9-5-1-8-4-9-9z" fill="#765446"/>
          <path d="M37 49c3-8 8-11 12-13" fill="none" stroke="#fff" stroke-width="3" opacity=".45" stroke-linecap="round"/>
        </g>
      </svg>`;
    case "butterfly":
      return `<svg ${shared}>
        <defs>
          <linearGradient id="bfly-pink" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#ffd3ea"/>
            <stop offset="1" stop-color="#f07db8"/>
          </linearGradient>
          <linearGradient id="bfly-lilac" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#dfccff"/>
            <stop offset="1" stop-color="#9d7ce2"/>
          </linearGradient>
        </defs>
        <ellipse cx="60" cy="104" rx="31" ry="6" fill="#4d3b67" opacity=".13"/>
        <path d="M57 53C44 25 20 23 16 42c-4 21 17 32 36 30" fill="url(#bfly-pink)" stroke="#fff0fb" stroke-width="3"/>
        <path d="M63 53C76 25 100 23 104 42c4 21-17 32-36 30" fill="url(#bfly-lilac)" stroke="#f5efff" stroke-width="3"/>
        <path d="M57 77C43 74 28 81 31 97c3 12 20 8 26-4" fill="#ffc28e" stroke="#fff1dd" stroke-width="3"/>
        <path d="M63 77c14-3 29 4 26 20-3 12-20 8-26-4" fill="#a7e3cf" stroke="#edfffa" stroke-width="3"/>
        <g opacity=".7">
          <circle cx="32" cy="43" r="6" fill="#fff2a8"/>
          <circle cx="88" cy="43" r="6" fill="#fff2a8"/>
          <circle cx="42" cy="58" r="3.5" fill="#fff"/>
          <circle cx="78" cy="58" r="3.5" fill="#fff"/>
          <circle cx="43" cy="88" r="3" fill="#fff4ce"/>
          <circle cx="77" cy="88" r="3" fill="#fff4ce"/>
        </g>
        <ellipse cx="60" cy="64" rx="7" ry="26" fill="#6c528d"/>
        <circle cx="60" cy="42" r="10" fill="#73578f"/>
        <ellipse cx="56.5" cy="40" rx="3.2" ry="4" fill="#fff"/>
        <ellipse cx="63.5" cy="40" rx="3.2" ry="4" fill="#fff"/>
        <circle cx="57" cy="41" r="1.6" fill="#392941"/>
        <circle cx="63" cy="41" r="1.6" fill="#392941"/>
        <path d="M55 47c3 2.6 7 2.6 10 0" fill="none" stroke="#3d2c49" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M55 33C50 24 44 21 38 20M65 33c5-9 11-12 17-13" fill="none" stroke="#694d88" stroke-width="2.5" stroke-linecap="round"/>
        <circle cx="37" cy="19" r="3.3" fill="#ffd266"/>
        <circle cx="83" cy="19" r="3.3" fill="#ffd266"/>
      </svg>`;
    case "snail":
      return `<svg ${shared}>
        <defs>
          <radialGradient id="snail-shell" cx="36%" cy="32%" r="75%">
            <stop offset="0" stop-color="#ffe0a8"/>
            <stop offset=".6" stop-color="#efa55e"/>
            <stop offset="1" stop-color="#cd7c42"/>
          </radialGradient>
        </defs>
        <ellipse cx="61" cy="101" rx="40" ry="8" fill="#523e68" opacity=".14"/>
        <path d="M18 89c0-11 9-17 20-17h41c8 0 14 5 14 12 0 9-9 14-23 14H31c-8 0-13-4-13-9z" fill="#f7dcbf" stroke="#e3bb98" stroke-width="2"/>
        <circle cx="34" cy="86" r="2" fill="#eab28e"/>
        <circle cx="49" cy="91" r="2" fill="#eab28e"/>
        <path d="M82 75c0-6 5-7 7-3" fill="none" stroke="#d9ab8b" stroke-width="2.5" stroke-linecap="round"/>
        <g transform="rotate(-8 66 62)">
          <circle cx="64" cy="61" r="35" fill="url(#snail-shell)" stroke="#b96e37" stroke-width="2.5"/>
          <path d="M65 61c0-9 7-14 15-13 10 2 13 15 5 21-9 7-23 1-23-9 0-8 8-12 14-9 5 3 4 10-1 12-4 1-7-2-5-5" fill="none" stroke="#b96e37" stroke-width="4" stroke-linecap="round"/>
          <path d="M41 46c5-10 14-16 23-18" fill="none" stroke="#fff" stroke-width="4" opacity=".35" stroke-linecap="round"/>
        </g>
        <path d="M88 86c7-2 14-8 17-16" fill="none" stroke="#f7dcbf" stroke-width="10" stroke-linecap="round"/>
        <path d="M103 70v-13M99 75v-14" fill="none" stroke="#f0cda9" stroke-width="3" stroke-linecap="round"/>
        <circle cx="104" cy="57" r="4" fill="#4b3557"/>
        <circle cx="99" cy="61" r="4" fill="#4b3557"/>
        <circle cx="105" cy="56" r="1.2" fill="#fff"/>
        <circle cx="100" cy="60" r="1.2" fill="#fff"/>
        <path d="M95 78c3 2 6 2 9 0" fill="none" stroke="#bd8e6f" stroke-width="2" stroke-linecap="round"/>
      </svg>`;
    case "grasshopper":
      return `<svg ${shared}>
        <defs>
          <linearGradient id="hopper-body" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#b8ed9c"/>
            <stop offset="1" stop-color="#6dc27e"/>
          </linearGradient>
        </defs>
        <ellipse cx="60" cy="103" rx="33" ry="6" fill="#4b3a62" opacity=".13"/>
        <g stroke-linecap="round">
          <path d="M42 76C23 74 15 88 20 100M78 75c14 4 20 13 18 23" fill="none" stroke="#488e60" stroke-width="6"/>
          <path d="M53 48C52 31 59 20 68 16M66 47c4-12 14-17 23-17" fill="none" stroke="#4e935d" stroke-width="2.7"/>
          <circle cx="69" cy="15" r="3" fill="#ffd467"/>
          <circle cx="90" cy="29" r="3" fill="#ffd467"/>
          <path d="M39 62c6-15 22-24 40-20 20 4 27 23 19 40-8 19-34 26-52 15-12-8-14-23-7-35z" fill="url(#hopper-body)" stroke="#559f69" stroke-width="2"/>
          <path d="M86 43c10 8 13 28 3 41-6 8-16 13-23 13" fill="none" stroke="#8fd892" stroke-width="5"/>
          <ellipse cx="76" cy="60" rx="9" ry="10" fill="#efffd9"/>
          <circle cx="78" cy="62" r="4" fill="#3c3145"/>
          <circle cx="79" cy="60.5" r="1.3" fill="#fff"/>
          <path d="M91 72c4 3 8 3 11 1" fill="none" stroke="#3d5c3d" stroke-width="2.2"/>
          <circle cx="90" cy="78" r="4.5" fill="#ffb2a2" opacity=".65"/>
          <path d="M48 72c7 10 20 16 31 15" fill="none" stroke="#f2fbb9" stroke-width="4" opacity=".5"/>
          <path d="M29 91l-8 6M91 92l7 8M45 98l-2 8" stroke="#4b865e" stroke-width="4"/>
        </g>
      </svg>`;
    case "firefly":
    default:
      return `<svg ${shared}>
        <defs>
          <radialGradient id="ff-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0" stop-color="#fff6b8" stop-opacity=".95"/>
            <stop offset=".5" stop-color="#ffd768" stop-opacity=".55"/>
            <stop offset="1" stop-color="#ffd768" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="ff-body" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#d6c2ff"/>
            <stop offset="1" stop-color="#9e80e8"/>
          </linearGradient>
        </defs>
        <circle cx="60" cy="82" r="37" fill="url(#ff-glow)"/>
        <ellipse cx="60" cy="104" rx="27" ry="5.5" fill="#4e3a67" opacity=".12"/>
        <ellipse cx="38" cy="51" rx="19" ry="12" fill="#e5fcff" opacity=".72" stroke="#cff5ff" stroke-width="2" transform="rotate(-30 38 51)"/>
        <ellipse cx="82" cy="51" rx="19" ry="12" fill="#e5fcff" opacity=".72" stroke="#cff5ff" stroke-width="2" transform="rotate(30 82 51)"/>
        <ellipse cx="60" cy="82" rx="24" ry="22" fill="#ffd86f"/>
        <path d="M41 75c4 17 32 21 40 2" fill="none" stroke="#f1b947" stroke-width="2.5" opacity=".6"/>
        <circle cx="60" cy="82" r="16" fill="#fff0a8" opacity=".7"/>
        <ellipse cx="60" cy="55" rx="24" ry="22" fill="url(#ff-body)" stroke="#8d70d3" stroke-width="2"/>
        <ellipse cx="50" cy="53" rx="7" ry="8.5" fill="#fffdf2"/>
        <ellipse cx="68" cy="53" rx="7" ry="8.5" fill="#fffdf2"/>
        <circle cx="51" cy="54" r="3.2" fill="#3b2a46"/>
        <circle cx="67" cy="54" r="3.2" fill="#3b2a46"/>
        <circle cx="52" cy="52.7" r="1.1" fill="#fff"/>
        <circle cx="68" cy="52.7" r="1.1" fill="#fff"/>
        <path d="M53 64c4 3.5 9 3.5 13 0" fill="none" stroke="#4b3054" stroke-width="2.2" stroke-linecap="round"/>
        <circle cx="40" cy="62" r="5" fill="#ff9fb5" opacity=".5"/>
        <circle cx="79" cy="62" r="5" fill="#ff9fb5" opacity=".5"/>
        <path d="M51 36c-4-10-10-14-17-15M69 36c4-10 10-14 17-15" fill="none" stroke="#7e62c1" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M64 27l2.2 5 5.4.6-4 3.5 1 5.3-4.6-2.8-4.7 2.8 1-5.3-4-3.5 5.5-.6z" fill="#ffe28a" transform="translate(14 -10) scale(.6)"/>
        <path d="M56 27l2.2 5 5.4.6-4 3.5 1 5.3-4.6-2.8-4.7 2.8 1-5.3-4-3.5 5.5-.6z" fill="#ffe28a" transform="translate(-6 -12) scale(.55)"/>
        <path d="M46 88c5 3 11 4 17 3" fill="none" stroke="#fff8d2" stroke-width="3" stroke-linecap="round" opacity=".8"/>
      </svg>`;
  }
}

function stampFlower() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 140">
    <ellipse cx="70" cy="124" rx="23" ry="5" fill="#4b3b64" opacity=".12"/>
    <path d="M69 74v45" stroke="#55a877" stroke-width="6" stroke-linecap="round"/>
    <path d="M68 93c-18-10-26-3-26 8 12 4 21 1 26-8zM70 100c15-10 24-3 24 7-11 5-20 2-24-7z" fill="#83cf91"/>
    <g>
      <ellipse cx="70" cy="34" rx="20" ry="25" fill="#ffb0cf"/>
      <ellipse cx="96" cy="55" rx="20" ry="25" fill="#ff8fba" transform="rotate(72 96 55)"/>
      <ellipse cx="84" cy="83" rx="20" ry="25" fill="#ffc4d9" transform="rotate(144 84 83)"/>
      <ellipse cx="56" cy="83" rx="20" ry="25" fill="#ff97c1" transform="rotate(216 56 83)"/>
      <ellipse cx="44" cy="55" rx="20" ry="25" fill="#ffbfd7" transform="rotate(288 44 55)"/>
      <circle cx="70" cy="59" r="19" fill="#ffd769"/>
      <circle cx="64" cy="54" r="4" fill="#ffeaa6" opacity=".8"/>
      <circle cx="77" cy="65" r="3" fill="#e6aa47" opacity=".5"/>
    </g>
  </svg>`;
}

function stampMushroom() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 140">
    <ellipse cx="70" cy="125" rx="32" ry="6" fill="#4b3b64" opacity=".12"/>
    <path d="M52 68h36l-5 48c-7 7-19 7-26 0z" fill="#ffefd3" stroke="#e5c7a5" stroke-width="3"/>
    <path d="M22 72c0-31 22-51 48-51s48 20 48 51c0 10-21 15-48 15S22 82 22 72z" fill="#ff8998"/>
    <path d="M34 54c8-17 22-26 36-27" fill="none" stroke="#ffd2d8" stroke-width="7" stroke-linecap="round" opacity=".6"/>
    <circle cx="45" cy="56" r="8" fill="#fff8e7"/>
    <circle cx="83" cy="44" r="10" fill="#fff8e7"/>
    <circle cx="101" cy="69" r="6" fill="#fff8e7"/>
    <circle cx="65" cy="77" r="5" fill="#fff8e7"/>
    <circle cx="44" cy="99" r="3" fill="#4b3555"/>
    <circle cx="63" cy="99" r="3" fill="#4b3555"/>
    <path d="M49 108c8 4 14 4 21 0" fill="none" stroke="#8d6150" stroke-width="2.5" stroke-linecap="round"/>
    <circle cx="35" cy="104" r="4" fill="#ffb3b3" opacity=".55"/>
    <circle cx="74" cy="104" r="4" fill="#ffb3b3" opacity=".55"/>
  </svg>`;
}

function stampStar() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 140">
    <defs><radialGradient id="st-glow" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="#fff9c8" stop-opacity=".95"/>
      <stop offset="1" stop-color="#ffd357" stop-opacity="0"/>
    </radialGradient></defs>
    <circle cx="70" cy="68" r="58" fill="url(#st-glow)"/>
    <path d="M70 18l14.5 30.7 33.8 4.4-24.7 23.5 6.3 33.5L70 94.2 40.1 110l6.3-33.5L21.7 53l33.8-4.4z" fill="#ffd450" stroke="#fff2ad" stroke-width="4" stroke-linejoin="round"/>
    <path d="M70 31l9.8 20.8 22.9 3-16.7 15.9 4.2 22.7L70 82.5 49.8 93.4l4.2-22.7L37.3 54.8l22.9-3z" fill="#ffe68f" opacity=".7"/>
    <circle cx="55" cy="54" r="5" fill="#fffbe8"/>
  </svg>`;
}

function stampHeart() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 140">
    <defs><linearGradient id="ht-grad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ffc1d8"/>
      <stop offset="1" stop-color="#ff7395"/>
    </linearGradient></defs>
    <ellipse cx="70" cy="122" rx="27" ry="6" fill="#4b3b64" opacity=".12"/>
    <path d="M70 119C34 95 18 73 18 52c0-21 25-32 42-17l10 10 10-10c17-15 42-4 42 17 0 21-16 43-52 67z" fill="url(#ht-grad)" stroke="#fff5f8" stroke-width="4"/>
    <path d="M34 48c2-9 9-13 17-12" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".5"/>
    <circle cx="48" cy="69" r="4" fill="#fff" opacity=".8"/>
    <circle cx="85" cy="55" r="3" fill="#fff" opacity=".55"/>
  </svg>`;
}

function stampRainbow() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 140">
    <ellipse cx="70" cy="122" rx="35" ry="6" fill="#4b3b64" opacity=".12"/>
    <g fill="none" stroke-linecap="round">
      <path d="M22 102a48 48 0 0 1 96 0" stroke="#ff8fa9" stroke-width="10"/>
      <path d="M31 102a39 39 0 0 1 78 0" stroke="#ffca79" stroke-width="10"/>
      <path d="M40 102a30 30 0 0 1 60 0" stroke="#ffe985" stroke-width="10"/>
      <path d="M49 102a21 21 0 0 1 42 0" stroke="#99e2ad" stroke-width="10"/>
      <path d="M58 102a12 12 0 0 1 24 0" stroke="#9ddcff" stroke-width="10"/>
    </g>
    <path d="M13 100c3-15 11-22 22-24 3 8 1 18-5 25zM127 100c-3-15-11-22-22-24-3 8-1 18 5 25z" fill="#fff6e8"/>
    <circle cx="42" cy="36" r="3" fill="#fff0a8"/>
    <circle cx="104" cy="50" r="2.5" fill="#fff0a8"/>
  </svg>`;
}

const STAMP_BUILDERS = {
  flower: stampFlower,
  mushroom: stampMushroom,
  star: stampStar,
  heart: stampHeart,
  rainbow: stampRainbow,
  ladybug: () => friendSvg("ladybug"),
  bee: () => friendSvg("bee"),
  butterfly: () => friendSvg("butterfly"),
  snail: () => friendSvg("snail"),
  firefly: () => friendSvg("firefly"),
};

export const STAMP_KEYS = Object.keys(STAMP_BUILDERS);

export function stampSvg(key) {
  const builder = STAMP_BUILDERS[key] || STAMP_BUILDERS.star;
  return builder();
}

export function svgToDataUrl(svg) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}

let stampPromise = null;

export async function preloadStamps(keys = STAMP_KEYS) {
  if (!stampPromise) {
    stampPromise = (async () => {
      const map = new Map();
      await Promise.all(
        STAMP_KEYS.map(async (key) => {
          const svg = stampSvg(key);
          try {
            const image = await loadImage(svgToDataUrl(svg));
            map.set(key, image);
          } catch {
            // The game remains usable with other stamps.
          }
        }),
      );
      return map;
    })();
  }
  const all = await stampPromise;
  if (keys.length === STAMP_KEYS.length) return all;
  const subset = new Map();
  keys.forEach((key) => {
    if (all.has(key)) subset.set(key, all.get(key));
  });
  return subset;
}

export function makeThumbnail(sourceCanvas, maxWidth = 480, maxHeight = 320) {
  if (!sourceCanvas) return null;
  const ratio = Math.min(maxWidth / sourceCanvas.width, maxHeight / sourceCanvas.height, 1);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sourceCanvas.width * ratio));
  canvas.height = Math.max(1, Math.round(sourceCanvas.height * ratio));
  const ctx = canvas.getContext("2d");
  ctx.drawImage(sourceCanvas, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.82);
}

export const MASCOT_ART = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
  <defs>
    <radialGradient id="mas-glow" cx="50%" cy="60%" r="50%">
      <stop offset="0" stop-color="#fff2b4" stop-opacity=".9"/>
      <stop offset="1" stop-color="#ffd35e" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="mas-body" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#d6c2ff"/>
      <stop offset="1" stop-color="#9c7be9"/>
    </linearGradient>
  </defs>
  <circle cx="100" cy="132" r="70" fill="url(#mas-glow)"/>
  <path d="M100 178c-3-16 5-30 20-37 13-6 25 2 19 13-8 14-25 22-39 24zM100 178c3-16-5-30-20-37-13-6-25 2-19 13 8 14 25 22 39 24z" fill="#e4fbff" opacity=".75" stroke="#cdf5ff" stroke-width="3"/>
  <ellipse cx="100" cy="135" rx="38" ry="34" fill="#ffd96e"/>
  <ellipse cx="100" cy="135" rx="25" ry="22" fill="#fff5be" opacity=".65"/>
  <ellipse cx="100" cy="88" rx="43" ry="39" fill="url(#mas-body)" stroke="#8f72d1" stroke-width="3"/>
  <ellipse cx="85" cy="84" rx="12" ry="15" fill="#fffdf3"/>
  <ellipse cx="115" cy="84" rx="12" ry="15" fill="#fffdf3"/>
  <circle cx="87" cy="86" r="5.5" fill="#3d2b4c"/>
  <circle cx="113" cy="86" r="5.5" fill="#3d2b4c"/>
  <circle cx="88.8" cy="84" r="1.8" fill="#fff"/>
  <circle cx="114.8" cy="84" r="1.8" fill="#fff"/>
  <path d="M93 105c5 4 10 4 15 0" fill="none" stroke="#52345f" stroke-width="3" stroke-linecap="round"/>
  <circle cx="68" cy="98" r="8" fill="#ffabc1" opacity=".55"/>
  <circle cx="132" cy="98" r="8" fill="#ffabc1" opacity=".55"/>
  <path d="M84 54c-8-18-20-24-33-26M116 54c8-18 20-24 33-26" fill="none" stroke="#8266c9" stroke-width="4" stroke-linecap="round"/>
  <path d="M52 30l3.5 8 8.7 1-6.4 5.6 1.7 8.5-7.5-4.4-7.4 4.4 1.6-8.5-6.4-5.6 8.8-1z" fill="#ffe184"/>
  <path d="M148 30l3.5 8 8.7 1-6.4 5.6 1.7 8.5-7.5-4.4-7.4 4.4 1.6-8.5-6.4-5.6 8.8-1z" fill="#ffe184"/>
  <path d="M70 127l5.4 11.8 12.9 1.5-9.5 8.4 2.5 12.6-11.3-6.4-11.3 6.4 2.5-12.6-9.5-8.4 12.9-1.5z" fill="#fff2b0" opacity=".8" transform="translate(30 -18) scale(.62)"/>
  <circle cx="51" cy="70" r="4" fill="#fff4b2" opacity=".8"/>
  <circle cx="150" cy="110" r="3" fill="#fff4b2" opacity=".7"/>
</svg>`;

export function mascotDataUrl() {
  return svgToDataUrl(MASCOT_ART);
}
