# 莉莉兰的梦幻乐园

以《莉莉兰的小虫虫》的自然童话世界为灵感，为 2–10 岁小朋友制作的可互动游戏乐园。场景、角色、音效、粒子与插画都由代码现场生成，不依赖外部图片或音频素材；语音旁白为小米 MiMo TTS 预生成的本地音频，离线可播。

**在线试玩（GitHub Pages）：** <https://xuess.github.io/lililand-dream-garden/>

## 开始游玩

```bash
npm install
npm run dev
```

打开 `http://localhost:5188`。

构建静态版本：

```bash
npm run build
npm run preview
```

## GitHub Pages 部署

仓库已包含 `.github/workflows/deploy-pages.yml`：推送到 `main` 或手动运行 **Deploy to GitHub Pages** workflow，会自动执行 `npm ci`、`npm run build` 并把 `dist/` 发布到 GitHub Pages。

- **首次启用**：进入 GitHub 仓库 **Settings → Pages → Build and deployment → Source**，选择 **GitHub Actions**（仓库公开时免费；私有仓库需要相应套餐）。之后每次 push 会自动更新站点。
- **子路径适配**：构建使用 Vite `base: "./"` 相对资源路径；`manifest.webmanifest` 的 `id / start_url / scope` 与图标也均为相对地址；Service Worker 的预缓存列表是相对路径，并在运行时基于 `self.registration.scope` 解析所有缓存键。因此同一份 `dist/` 既能在 `http://localhost:5189/` 根路径运行，也能在 `https://xuess.github.io/lililand-dream-garden/` 子路径运行。
- **PWA / 离线 / 语音**：GitHub Pages 默认 HTTPS，Service Worker、离线缓存（41 个文件，含 32 条语音）与 iPad「添加到主屏幕」可直接工作，无需额外配置域名或路径。
- **本地验证子路径构建**：`npm run build` 后可用任意静态服务器把 `dist/` 挂到 `/lililand-dream-garden/` 下，或直接对线上站点运行 `BASE_URL=https://xuess.github.io/lililand-dream-garden/ npm run test:pwa` 与 `BASE_URL=... npm run test:voice`。
- `.nojekyll` 由构建脚本自动写入 `dist/`，不依赖 Jekyll 构建流程。

## 六个小世界

- **星光音乐会**：跟随节拍敲击四色小鼓，接住飞落的星光音符。
- **彩虹果冻拼图**：点选两块果冻拼图交换位置，拼完整幅莉莉兰插画，支持 2×2 / 3×3。
- **露珠弹弹乐**：拉动露珠弹弓收集星星；也可以轻点露珠，让闪闪帮你自动瞄准。
- **萤光森林寻宝**：点着手电筒在森林里找齐六位躲猫猫的虫虫朋友。
- **彩虹涂鸦坊**：彩虹笔、泡泡笔、星星笔、丰富颜色和印章，支持撤销、保存与完成创作。
- **虫虫小花园**：以等距视角建造自己的花园，种花、造蘑菇屋、放秋千和小池塘，布局会自动保存在本机。

## 设计细节

- 3D 花园由 Three.js 实时渲染，包含动态光影、Bloom、粒子萤火、云朵、热气球和可交互的虫虫朋友。
- 六个游戏分别覆盖节奏、拼图、物理弹射、寻找、绘画和建造玩法。
- 收集星星会逐步点亮许愿树；集齐 18 颗星星触发全园庆祝。
- 星星进度与自定义花园布局保存在浏览器本地存储中。
- 全站无广告、无内购、无外部链接，不收集个人信息。

## 性能策略

- 3D 花园采用固定像素预算（桌面约 205 万像素，iPad 约 150 万像素）：Retina / 4K 屏幕上自动降低 3D 内部渲染分辨率，DOM 文字与控件始终锐利。
- 只有在像素预算内且为精细指针设备时才启用 Bloom；更高分辨率直接使用手绘式叠加发光，视觉接近但开销更低。
- 进入花园后持续采集真实帧率；若连续低于约 41fps，会依次关闭 Bloom、降低内部渲染分辨率、关闭实时阴影，最后将 3D 背景降到 0.85×，不会让卡顿持续。
- 每个小游戏的画布按容器布局尺寸自适应并在离场时释放；贴图、拼图原画只生成一次；长时间游玩不会残留 DOM、定时器或重复动画循环。

## iPad 专项优化

在首屏绘制前通过 UA + 多点触控识别 iPad（包括 iPadOS 13+ 的桌面模式 UA），给 `<html>` 加上 `device-ipad`，布局与 3D 引擎同时切换：

**渲染与性能**

- iPad 关闭实时阴影、Bloom 与全部实时点光源，改由自发光材质和叠加光晕承担氛围。
- 去掉 `MeshPhysicalMaterial` 的透射通道（之前的露珠、翅膀会让整个不透明场景每帧多渲染一遍）；改为轻量半透明材质。
- 首帧前做静态合批：将小岛、花朵、许愿树、六个游戏小屋与闪闪身上不会动的 360 多个小物件按材质合并，3D 绘制调用从约 1228 降到约 370。
- 内部渲染预算降到约 150 万像素、DPR 上限 1.15；萤火、花瓣、光点精灵数量同步减少；隐藏的 3D 站牌贴图不再生成。
- CSS 侧移除覆盖在动态 WebGL 上的 `backdrop-filter` 实时模糊、噪点/发光混合层及游戏天空的模糊滤镜，改用略不透明的纯色玻璃，减少合成器开销。
- 帧率持续过低时自动从 1.15× → 1.0× → 0.85× 逐级降低内部渲染倍率，2D 界面始终清晰。

**触控与布局**

- 竖屏、横屏统一为底部单排 6 个游戏小屋，触控目标 44–56px；HUD、返回、关闭、模式切换等按钮全部放大到 44px 以上。
- 3D 场景触摸选点：忽略触摸移动产生的悬停、隐藏并钳制提示气泡、忽略光晕贴片；先按屏幕投影就近吸附小屋中心（约 60px 宽容），让小手指点在模型边缘也能准确进入对应游戏。
- 禁用 iPad 上粘滞的 `:hover` 位移，改为按压缩放反馈；阻止长按菜单、双击缩放与 Safari 捏合缩放。
- 适配安全区（`env(safe-area-inset-*)`）与 `100dvh`；监听 `ResizeObserver` + 旋转事件，游戏中旋转屏幕或进入 Split View 时画布与布局实时跟随。
- 各游戏 iPad 专属布局：拼图竖屏改为大棋盘 + 参考图条；涂鸦改为 12 色单排 + 双行工具坞；花园竖屏为 5×2 大图标；音乐小鼓加高到 84px；寻宝提示区与手电光斑放大。
- 隐藏 iPad Safari 不支持的全屏按钮与音乐游戏的键盘按键提示。

## 语音旁白（小米 MiMo TTS）

- 32 条中文旁白由 **小米 MiMo `mimo-v2.5-tts`** 预生成并随应用本地打包（`public/voice/*.mp3`，约 1.6MB），运行时**不调用任何在线接口、不需要 API Key**，离线也能播放。
- 角色音色：闪闪与旁白「冰糖」（甜美）、点点/蝶蝶「茉莉」、蜜蜜「苏打」、慢慢「白桦」。
- 旁白覆盖：进入乐园欢迎、闪闪与 4 位虫虫朋友的全部 15 句 3D 台词、许愿树点亮/提示、帮助说明、星星罐、六个游戏的玩法引导与结算鼓励。
- 播放经过应用已有的 Web Audio 上下文：首次触摸即可解锁（符合 iPadOS 自动播放策略）、跟随总静音开关、语音播放时自动压低背景摇篮曲音量；已解码音频只保留最近 4 条，兼顾 iPad 内存。
- 顶栏 / 游戏标题栏 / 落地页各有一个同步的「语音旁白」开关（💬 气泡图标），偏好保存在本机；关闭后所有引导与角色语音都会静默。总静音时再点旁白按钮，会同时恢复声音与旁白。
- 语音文案源文件：`src/data/voice-clips.json`；生成清单：`src/data/voice-manifest.json`；生成脚本：`scripts/generate-voice.mjs`（逻辑参考 `honglou-graph` 的 MiMo 脚本：Key 只从环境变量 / 本机未入库的 `.env.mimo` 或 `MIMO_KEY_FILE` 读取，不写入仓库）。

重新生成语音（按文案哈希增量，只补缺失/改动条目）：

```bash
# Key 可放在项目根目录 .env.mimo（已被 .gitignore 忽略），或通过环境变量传入
MIMO_KEY_FILE=/path/to/.env.mimo npm run voice:generate
node scripts/generate-voice.mjs --dry-run       # 查看待生成条目
node scripts/generate-voice.mjs --ids welcome --force
```

## 离线可玩与主屏幕安装（PWA）

- 生产构建自动生成 `manifest.webmanifest`、192/512/Maskable/Apple Touch 图标与版本化 Service Worker（`dist/sw.js`）。
- iPad 上用 Safari 打开后点「分享 → 添加到主屏幕」，即可从桌面图标进入**无浏览器地址栏的独立全屏窗口**，弥补 Safari 不支持元素全屏 API 的限制。
- 首次打开会预缓存全部应用外壳（HTML、JS、CSS、图标、清单）；之后**断网也能冷启动并完整游玩六个小游戏**，进度照常保存在本机。
- 联网时导航采用 network-first 获取最新版本，静态资源 cache-first；新版本激活时自动清理旧的 `lililand-shell-*` 缓存。
- 开发模式不注册 Service Worker，不影响 Vite 热更新；局域网非 HTTPS 预览会静默降级为在线模式。

## 安全与隐私加固

- 生产构建自动注入严格 CSP：`default-src 'self'`、脚本仅允许自身与首屏设备识别脚本的 SHA-256 哈希，禁用 `unsafe-inline` / `unsafe-eval` 脚本、`object`、外部 frame、表单提交与 `<base>` 改写；仅图片来源允许 `data:` / `blob:`。
- 不加载任何第三方字体、统计、广告或外部链接；`referrer` 设为 `no-referrer`，关闭电话号码自动识别。
- CSP 与第三方请求检查已纳入 `tests/pwa.mjs`，测试全程要求外部请求数为 0、控制台错误为 0。

## 稳定性与无障碍

- **WebGL 上下文自愈**：iPad Safari 因内存压力或切后台丢失 WebGL 上下文时，画面自动切到 CSS 魔法花园并显示友好提示；此时六个 2D 小游戏与进度完全可用。上下文恢复后自动重建渲染、清理提示并恢复帧率；若在游戏打开期间丢失，关闭游戏后再恢复也能正确继续。
- **系统「减弱动态效果」全链路生效**：不仅 CSS 过渡/循环动画停止，3D 花园也停止镜头视差、角色漂浮、花瓣萤火、花朵摆动与烟花；彩带、粒子、飞星、拼图交换缩放、花园环境动画同步关闭，保留核心玩法动画与即时状态变化。
- **屏幕阅读器播报**：新增 `#sr-status` 实时区域，播报进入乐园、打开游戏、结算成绩与返回花园；游戏标题/完成状态同步到 `document.title`，游戏层与星星罐的 `aria-label` 随状态更新。
- 支持在页面打开期间实时切换系统「减弱动态效果」设置。

## 测试

测试基于本机 Chrome 与 `playwright-core`，默认目标地址为开发服务 `http://127.0.0.1:5188/`。

```bash
npm run dev              # 终端 A

npm run test:functional  # 桌面 + 移动端完整玩法、持久化、焦点、下载
npm run test:stability   # 快速开关 36 次 + 结算重开循环、堆内存 / DOM / 监听器检查
npm run test:responsive  # 6 种设备尺寸的布局与控件可见性
npm run test:resize      # 游戏进行中改变窗口尺寸
npm run test:resilience  # WebGL 不可用、本地存储被禁用、离线、减弱动效
npm run test:ipad        # iPad 专用：6 种尺寸 + Split View、触控玩法、旋转、合批与像素预算、慢帧降级
npm run test:hardening   # WebGL 上下文丢失恢复、减弱动态效果、屏幕阅读器播报与标题/标签
npm run test:voice       # 语音旁白：32 条音频、同步开关、自动引导/结算播报、静音联动、持久化
npm run test:perf        # 3D 场景与六个小游戏的帧率 / 绘制压力测试
npm run test:adaptive-quality  # 模拟慢设备验证自动降级（仅开发模式）
```

测试生产构建：

```bash
npm run build && npm run preview   # http://localhost:5189（保持 preview 运行）
BASE_URL=http://127.0.0.1:5189/ npm run test:functional
BASE_URL=http://127.0.0.1:5189/ npm run test:stability
BASE_URL=http://127.0.0.1:5189/ npm run test:responsive
BASE_URL=http://127.0.0.1:5189/ npm run test:resize
BASE_URL=http://127.0.0.1:5189/ npm run test:resilience
BASE_URL=http://127.0.0.1:5189/ npm run test:ipad
BASE_URL=http://127.0.0.1:5189/ npm run test:hardening
BASE_URL=http://127.0.0.1:5189/ npm run test:voice
npm run test:pwa                    # 默认目标 http://127.0.0.1:5189，验证 manifest / CSP / SW / 离线冷启动与离线玩法
BASE_URL=http://127.0.0.1:5189/ npm run test:perf
```

`test:ipad` 与 `test:hardening` 在生产构建下仍会验证布局、触控玩法、上下文丢失恢复、减弱动效、无障碍与像素预算；依赖开发模式调试句柄的 3D 内部断言与慢帧降级模拟会自动跳过（生产包已剥离调试句柄）。`test:pwa` 只针对生产构建（开发模式不注册 Service Worker、不注入 CSP），并支持通过 `BASE_URL` 指向带路径前缀的站点（如 GitHub Pages）。

## 操作

鼠标、触屏均可。音乐游戏还可以使用键盘 `A / S / D / F` 或方向键。
