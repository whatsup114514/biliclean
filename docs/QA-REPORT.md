# BiliClean · 哔哩净化 — QA 验收报告（v1.0.5）

- **日期**：2026-12-27（Asia/Singapore，UTC+8）
- **验收角色**：独立 QA（仅写 `tests/` 与 `docs/QA-REPORT.md`；未修改 `extension/`、`README.md`、`dist/`、`docs/AI-DEVELOPMENT.md`、`PROJECT_BRIEF.md`）
- **被测版本**：BiliClean **v1.0.5**（`extension/manifest.json` 的 `version`）
- **最终结论**：**通过 —— 最终全量 116/116 用例通过（fail 0、skip 0）**。unit 60/60（静态 + 夹具自检 + jsdom 黑盒 + 布局夹具 + 自动补齐夹具 + 固定广告夹具 + 信息流直播夹具 + **换一换 head 组夹具** + 交付物）；e2e 56/56（Edge 159 真实 unpacked 扩展、真实 action popup、v1.0.1 布局回归 11 条、v1.0.2 首屏自动补齐 11 条、v1.0.3 固定游戏广告图标 5 条、v1.0.4 信息流推荐直播卡 6 条、**v1.0.5 换一换 head 组 8 条**）。v1.0.5 zip 已解压并由 Edge 实际加载验证。
- **本轮修复（QA-D08）**：点击“换一换”实际只刷新 6 个新视频卡。Lead 在真实 Edge v1.0.4（1280）自测：B 站只替换 `.container.is-version8 > .feed-card` 的 10 个直接子项（head 组）——1 张登录引导卡（无 `.bili-video-card`）、6 张可见 normal、3 张被 CSS `.feed-card:nth-of-type(n+9){display:none}` 隐藏的 normal；旧 P 区 `.bili-feed-card` 没被替换，第一张顶进第二排补位。v1.0.5 新增 head 组揭卡：`data-biliclean-revealed="1"` 只给 direct `.feed-card` 中按 DOM 顺序最少量的、被 Bili nth CSS 隐藏且含已加载 normal 的卡，补到 head 组可见已加载 normal = 列数×2；隐藏广告永不揭；换一换/重渲染后重算；banners off / master off / 换页清除（§8、§10）。
- **前轮修复保留**：**QA-D07**（v1.0.4 信息流混入推荐直播）在 §7、**QA-D06**（v1.0.3 首页右侧固定游戏广告 `.btn-ad` 漏网）在 §6、**QA-D05**（v1.0.2 首屏 6 卡→自动补齐到 4 列×2 = 8、5 列→10）在 §5、**QA-D04**（v1.0.1 首页 feed 混排布局）在 §5.4、§10；v1.0.5 全量回归 116/116 通过。
- **历史**：v1.0.0 最终 56/56、v1.0.1 最终 71/71、v1.0.2 最终 88/88、v1.0.3 最终 96/96、v1.0.4 最终 105/105（§15）。五个旧版 zip 均保留在 `tests/fixtures/baselines/` 作为 known-bad 回归证明；v1.0.4 在新增换一换验收上 **换后只显示 6 个新视频、旧 P 补位、必须失败**且已实测失败（§8.5）。

## 1. 环境与命令

| 项目 | 值 |
| --- | --- |
| OS | Windows 11 Pro（Windows_NT 10.0.26200，arm64） |
| Node.js | v22.17.1（内置 `node:test`） |
| 浏览器 | Microsoft Edge 159.0.4402.78（Chromium），`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe` |
| QA 依赖（tests devDependencies） | playwright-core 1.66.1、jsdom 26.1.0、acorn 8.19.2、adm-zip 0.6.1 |
| 被测扩展 | `extension/` unpacked 加载（v1.0.5 源码）；交付物检查另行解压 `dist/BiliClean-v1.0.5.zip` 后加载 |
| 网络 | 确定性验收全程离线（Playwright `context.route` 应答夹具，断言无外部请求）；`selftest/live-*.mjs` 只读线上探针不参与 `npm test` |

最终执行（工作目录 `<workspace>/tests`）：

```powershell
npm install
npm test                         # run-all.mjs：unit 60 + e2e 56；TAP 写到 tests/artifacts/
# 单独执行：
npm run test:unit
npm run test:e2e
npm run test:selftest            # 仅 harness 自检（合成扩展，不计入产品验收）
npm run test:list
```

- 最终汇总（2026-12-27 18:56 左右）：`tests=116 pass=116 fail=0 skipped=0 cancelled=0 todo=0`。
- TAP：`tests/artifacts/last-run-unit.tap`（60/60）、`tests/artifacts/last-run-e2e.tap`（56/56）。
- 截图（v1.0.5 实际渲染，完整刷新）：`tests/artifacts/e2e/popup-light.png`、`popup-dark.png`、`popup-focus.png`（标题栏 `v1.0.5`）、`home-after.png`、`search-after.png`、`video-after.png`；`autofill-4col-after.png`、`autofill-5col-after.png`；旧版证据 `fixed-ad-v102-baseline.png`、`inline-live-v103-baseline.png`、`roll-head-v104-baseline.png`；`inline-live-after.png`、`autofill-inline-live-after.png`；**新增** `roll-head-initial.png`、`roll-head-after-swap.png`、`roll-head-hidden-ad.png`、`roll-head-5col-after.png`、`roll-head-autofill-after.png`。
- 版本常量集中在 `tests/helpers/extension-files.mjs`：`EXPECTED_VERSION = '1.0.5'`、`EXPECTED_ZIP_NAME = 'BiliClean-v1.0.5.zip'`；static/popup/e2e/deliverables 全部引用它，popup 还额外断言页面显示当前版本号。
- E2E 用 Playwright `context.route` 在真实 `https://www.bilibili.com` / `https://search.bilibili.com` / `https://t.bilibili.com` 源下本地应答夹具（不是 host-resolver）：content_scripts 匹配、`chrome.storage`、service worker、`chrome.action` popup 都走真实 Chrome 扩展机制；未登录、未抓取登录态页面。

## 2. 被测构建与交付物快照（v1.0.5）

扩展源码（2026-12-27 18:45–18:49 落盘；SHA-256 前 16 位，括号内字节数）：

| 文件 | SHA-256 前缀 |
| --- | --- |
| `extension/manifest.json`（1516） | `03FC2CA49FBC4598` |
| `extension/content/rules.js`（19585） | `FC36CBEB44EB6384` |
| `extension/content/content.js`（37045） | `913D5D8C42F4F5C9` |
| `extension/content/content.css`（2131） | `479F875C0893577E` |
| `extension/content/page-hook.js`（1142） | `A743F9BD100529DC`（未变） |
| `extension/background/service-worker.js`（4214） | `C0719143A9681E9D`（未变） |
| `extension/popup/popup.html`（6092） | `7EC8D79009D4F81A` |
| `extension/popup/popup.css`（11167） | `4A681661D7A119A1` |
| `extension/popup/popup.js`（13051） | `42A17C79BB7C9F87` |
| `extension/README.md`（7679） | `2C28EE213AE89411` |
| `docs/IMPLEMENTATION.md`（88784，builder 实现笔记） | `F82DA2057411FFE3` |

相对 v1.0.4 的实质变化：**`content/content.js` 新增 v1.0.5 head 组揭卡逻辑** —— `REVEAL_ATTR='data-biliclean-revealed'`、`getDirectHeadFeedCards()`、`countVisibleLoadedHeadVideos()`、`applyHeadRevealHints()`、`clearHeadReveals()`；scanNow 在 applyLayoutHints 后/ setCounts & evaluateAutofill 前调用 `applyHeadRevealHints`；clearLayoutHints/onNavigated 等清 reveal。`content/content.css` 新增 `... [data-biliclean-revealed]:not([data-biliclean-hidden]) {display:block!important}` 规则并升版本注释；`rules.js`、`popup/*`、`manifest` 主要版本号同步（`promoVideos` 说明/`FEED_LIVE_SELECTOR` 保留）；`extension/README.md` 6380→7679、IMPLEMENTATION 74199→88784 新增 v1.0.5 设计/验证/限制（§14）。权限、设置键、消息接口未改；v1.0.2 autofill 状态机与 v1.0.4 FEED_LIVE_SELECTOR 保留（content.js 的改动叠加在其上）。

**交付 zip（v1.0.5 最终）**：

- `dist/BiliClean-v1.0.5.zip`：**54,848 字节、14 个 entry**，manifest 在 zip 根，正斜杠路径；SHA-256 **`3b4e52d1949c4b8e1d55beb4b7805b8a44cc94dfb0ea066405821c1e3137bcf5`**（与 lead 提供、`dist/SHA256SUMS.txt` 一致）。
- zip 内 manifest 为 MV3、`version: 1.0.5`、名称 `BiliClean · 哔哩净化`；popup HTML 含 `v1.0.5`；`content/content.js` 含 `data-biliclean-revealed`；全部引用文件/popup/icons 存在、非空。
- 交付测试已把 zip 解压到临时目录并用 Edge 159 `--load-extension` 实际加载：SW 可访问、首页夹具 `total 5（promoVideos 2 + banners 3）`、`.bili-header__banner` 计算 `display:none`。
- `dist/BiliClean-v1.0.0/` 是 lead 维护的用户 Chrome 当前 unpacked 安装目录（目录名保留旧名，内容已由 lead 原地同步到 1.0.5）；QA **未改动**它，也不把它当作版本断言对象。
- 根 `README.md` 21,632 字节（v1.0.5 更新记录/换一换功能与限制/116 项结果，含 1440 登录卡占位限制）、`docs/AI-DEVELOPMENT.md` 18,907 字节（lead 维护）、`docs/IMPLEMENTATION.md` 88,784 字节（含 §14 v1.0.5）；QA 核对 README 的最终数字 116/116（60 + 56）与实际一致。`docs/screenshots/` 由 lead 从 QA 更新后的 v1.0.5 截图复制。
- 回归基线（QA 留存，仅测试用）：`tests/fixtures/baselines/BiliClean-v1.0.4.zip`（53,184 字节，SHA-256 `32ad6784…e1636e55`，本轮新增）、`BiliClean-v1.0.3.zip`（52,464 字节，SHA-256 `7313cbf2…1505c01c`）、`BiliClean-v1.0.2.zip`（51,878 字节，SHA-256 `46ca50e8…f5eefd`）、`BiliClean-v1.0.1.zip`（47,440 字节，SHA-256 `0a63bf7e…351b0e`）、`BiliClean-v1.0.0.zip`（46,825 字节，SHA-256 `df467ca4…51818502`）。

## 3. 最终运行统计

| 套件 | tests | pass | fail | skipped | 组成 |
| --- | ---: | ---: | ---: | ---: | --- |
| unit（静态 + 夹具 + jsdom + 交付物） | 60 | 60 | 0 | 0 | fixtures 6、static 9、layout-fixtures 4、autofill-fixtures 6、fixed-ad-fixtures 3、inline-live-fixtures 3、**roll-head-fixtures 3**、core-pages 6、toggles 6、spa 4、popup 6、deliverables 4 |
| e2e（Edge 真实浏览器） | 56 | 56 | 0 | 0 | real-browser 8、popup 7、layout-regression 11、autofill 11、fixed-ad 5、inline-live 6、**roll-head 8** |
| **合计** | **116** | **116** | **0** | **0** | `npm test`：`tests=116 pass=116 fail=0 skipped=0` |

中间态：v1.0.5 zip / README 落盘前，unit 60 中 58 pass、2 skip（deliverables 的 zip 静态检查与解压加载），e2e 56/56 pass，合计 114 pass / 2 skip；zip 落盘后自动转 PASS，得到最终 116/116。最终日志以 `tests/artifacts/last-run-*.tap` 为准。

## 4. 验收覆盖矩阵（对应 PROJECT_BRIEF 验收标准）

| # | 验收标准 | 覆盖用例（节选） | 结果 |
| --- | --- | --- | --- |
| 1 | 静态：MV3、权限最小、引用文件存在、无远程脚本/上报/eval、Chromium 可加载 | `unit/static.test.mjs`（9 条，manifest.version=1.0.5）：仅 `storage` 权限、content_scripts 限 bilibili 域、document_start、popup/图标/SW 引用存在、无外链资源与 CSP 违规、acorn 全量 AST 扫描无 fetch·XHR·WebSocket·beacon·eval·new Function·远程 import；`unit/fixed-ad-fixtures.test.mjs`、`unit/inline-live-fixtures.test.mjs`、`unit/roll-head-fixtures.test.mjs` 静态检查夹具（含 real nth-of-type CSS）；`e2e` 加载检查（manifest.version 断言 1.0.5） | 通过 |
| 2 | 真实结构脱敏夹具：首页信息流、搜索、视频、动态；广告隐藏、词含“广告/推广/赞助”的普通卡保留、嵌套不重复计数、整格隐藏 | `unit/fixtures.test.mjs`（6）、`unit/core-pages.test.mjs`（6：默认计数 home 5 / search 6 / video 6，嵌套 outermost 去重，动态、未知布局 fail-open，站外不注入）、`e2e/real-browser.test.mjs` 对应真实几何场景 | 通过 |
| 3 | 动态/SPA：延迟插入、pushState/popstate、Vue 重渲染、开关实时恢复 | `unit/spa.test.mjs`（4）、`unit/toggles.test.mjs`（6）；`e2e` pushState→video / popstate→home / replaceState、延迟插入/移除、整 grid 重渲染 | 通过 |
| 4 | 正确性：计数一致、跨开关、总开关回原样、重复注入不双计 | `unit/toggles.test.mjs`、`unit/spa.test.mjs` 重复注入、`unit/popup.test.mjs`、`e2e/popup.test.mjs`；status `total == Σ byCategory`；自动补齐后 GET_STATUS 断言新广告被隐藏且只计一次（total 4 = promoVideos 3 + banners 1）；固定广告夹具 pageAds=2 = 外层 `.fixed-card` 根 + portal `.palette-button-adcard` 根（内部 btn-ad/pop-ad 不单独计）；信息流直播夹具每个 outer `.bili-feed-card` 计 promoVideos 1（inner `.bili-live-card` 不单独计），默认 total2，promoVideos/master off 0→on 2；**v1.0.5 revealed 仅改变可见性、不增 hidden attr/计数**：初始/换一换后 status 仍 total1 banners1，hidden-ad 组 total2=promoVideos1+banners1，隐藏广告始终 display none/data-biliclean-hidden=promoVideos | 通过 |
| 5 | 真实浏览器冒烟：unpacked 加载、本地夹具、content script 真加载、打开 popup、界面与持久化 | `e2e/real-browser.test.mjs`（8）、`e2e/popup.test.mjs`（7）：真实 `chrome.action.openPopup` + CDP attach、真实鼠标/键盘、深浅色、内容宽 340（headless 视口 370）、分类计数可见、非 B 站/不可达提示、BILICLEAN_COUNT 实时刷新、角标、同 profile 重启持久化 | 通过 |
| 6 | 文档与打包：README 安装/使用/范围/隐私/测试；zip 可解压加载；QA 报告 | `unit/deliverables.test.mjs`（4）：README 内容、QA 报告/实现笔记、**1.0.5** zip 完整性与 manifest.version=1.0.5、解压 zip 用 Edge 加载并隐藏首页 5 个目标 | 通过 |
| 7 | v1.0.1 布局回归：混合直接子项隐藏轮播后同行对齐/gap 一致/无溢出；多宽度列数；banners 关恢复原布局；分段 hydrate 仍对齐；旧 v1.0.0 必失败 | `unit/layout-fixtures.test.mjs`（4）；`e2e/layout-regression.test.mjs`（11）；在 v1.0.5 上仍全部通过 | 通过 |
| 8 | **v1.0.2 首屏自动补齐**：6 卡→≥8（4列×2）、5列→10；scrollY 保持 0；anchor 恢复；达标即停；开关/路径门控；无 anchor/加载失败冷却停止；换一换再次补齐；旧 v1.0.1 6 卡不补必失败；计数/旧回归不冲突 | `unit/autofill-fixtures.test.mjs`（6）、`e2e/autofill.test.mjs`（11）；在 v1.0.5 上仍全部通过 | 通过 |
| 9 | **v1.0.3 首页右侧固定游戏广告图标**：隐藏 `.palette-button-wrap .fixed-card` 整块（含 `.btn-ad` 38×38、`.line`、pop-ad）与旧 portal `.palette-button-adcard`；不占位、无命中点、点击不打开广告；watchlater/flexible-roll/feed-roll 正常保留；pageAds off/master off 全恢复、再开隐藏；scope 外普通 `.btn-ad`/`.fixed-card` 不误伤；旧 v1.0.2 该图标仍可见可点（必失败） | `unit/fixed-ad-fixtures.test.mjs`（3）、`e2e/fixed-ad.test.mjs`（5）；在 v1.0.5 上仍全部通过 | 通过 |
| 10 | **v1.0.4 首页信息流混入推荐直播卡**：`.container.is-version8 > .bili-feed-card > .bili-live-card.is-rcmd` 时整个外层 `.bili-feed-card` 隐藏（`data-biliclean-hidden="promoVideos"`）、每个 wrapper 计 1 不重复；普通视频/包裹普通视频的 wrapper/非 `.is-rcmd` 直播/独立“正在直播”区/标题含“直播中”且带 live 域名的普通视频卡全部保留；promoVideos off 与总开关 off 全恢复；与 v1.0.2 自动补齐协同：6 可见普通卡（live 不计）→ 自动补到恰 8，无重复计数/无循环；旧 v1.0.3 该外卡仍可见（必失败） | `unit/inline-live-fixtures.test.mjs`（3）、`e2e/inline-live.test.mjs`（6）；在 v1.0.5 上仍全部通过 | 通过 |
| 11 | **v1.0.5 换一换 head 组揭卡**：4列 10 direct `.feed-card` 仅显7 → 只揭 #8 到 target8；换一换只替换 10 个 feed-card、旧 P 保留 → 新组 1 登录+6 可见 normal+3 hidden normal → 恰揭 #8/#9 到8、#10仍隐藏、旧P落 row3；hidden ad 组 7 normal + hidden ad + 2 hidden normal → 跳过 hidden ad 只揭 #9 到8、#10仍隐藏；重复换一换/rerender新节点重揭、不残留；banners off/master off/换页清 revealed 且 nth 恢复、再开重揭；5列初始10=target不揭、换后登录+9可见+2hidden → 只揭1到 target10；fallback head 揭尽6<8 → v1.0.2 autofill 1批到8不再重复；旧 v1.0.4 换后只6个新视频、旧 P 补进第二排（必失败） | `unit/roll-head-fixtures.test.mjs`（3）、`e2e/roll-head.test.mjs`（8） | **通过（新验收 + known-bad 证明）** |

## 5. v1.0.2 首页首屏自动补齐：需求、夹具、证据

### 5.1 用户需求与口径

用户澄清：“今天使用这个插件的时候，我发现页面的懒加载需要调整一下。页面默认一次显示 6 个视频卡，正常应该显示 8 个。” → **刚打开首页、未滚动时，隐藏推广后只有 6 个普通视频；希望自动补到 4 列×2 行 = 8 个**，不是滚动触底时把每批 6 变 8。QA 与 builder 最终确认的实现口径：

- **target = 当前 feed grid 的 computed 列数 × 2**：4 列=8、5 列=10（其它正列数同理；列数解析失败/非 grid 不补）。
- 触发前提：`settings.enabled === true`；首页路径（`www.bilibili.com`/`bilibili.com` 的 `/`、`/index.html`、`/index.shtml`，query/hash 随意）；存在 `.container.is-version8[data-biliclean-feed-fixed]` 且 `.recommended-swipe` 仍带 `data-biliclean-hidden`（即 banners 开且轮播确实被隐藏）。banners off、总开关 off、切离首页路径 → 取消/不触发。
- 计数口径：grid 内 computed 可见、不是隐藏节点、且有非空 `.bili-video-card__info--tit`（或其 fallback 标题）的 `.bili-video-card` 为“已加载可见卡”；隐藏广告、banner、floor、load-more-anchor、skeleton/无标题占位不计。
- 停止/重试：状态稳定 700ms 后首次尝试（有可见未加载 skeleton 时延长到 2500ms）；最多 3 次尝试，每次最多 2 个 `window scroll` 事件（0/250ms，下一事件前重新测量，达标即不发），500ms 后恢复 anchor 原 inline 样式；失败间隔 800ms / 1200ms，第 3 次后 exhausted 且不再设 timer；状态 key 变化（新卡、换一换、列数变化、anchor 出现/消失等）重置 attempts；key 含每张卡的 WeakMap 元素身份 + 标题/href 签名，因此 `replaceChildren` 后同样文案也识别为新状态。
- 机制：临时给当前 grid 的直接子 `.load-more-anchor` 设 inline `position:relative; transform:translateY(-shift); opacity:0; pointer-events:none; z-index:-1`（important）使其几何上进入视口；派发 `window` 的 `scroll` 事件；随后恢复原 inline 值与 priority（原无 style 则移除 style 属性）。不改 scrollY、不 position:fixed、不依赖 IntersectionObserver。

### 5.2 独立夹具（真实 Edge、离线、确定性）

文件在 `tests/fixtures/`：`autofill-4col.html`、`autofill-5col.html`、`autofill-short-4col.html`、`autofill-4col-noanchor.html`、`autofill.css`、`autofill.js`；配 `layout-bilibili.css`（真实 B 站 4/5 列断点、nth-of-type margin、20px gap、swipe 2×2），`tests/e2e/autofill.test.mjs` 与 `tests/unit/autofill-fixtures.test.mjs`。

- **URL**：真实源根路径 + query（pathname 仍为 `/`）：`https://www.bilibili.com/?qa-autofill=4col` / `5col` / `short4col` / `4col&qa-mode=noanchor` / `4col&qa-mode=stall`；非首页同 DOM 用 `https://www.bilibili.com/qa-autofill-not-home.html?qa-autofill=4col`。
- **`autofill-4col.html`（1280×800）**：swipe + **8 个直接 `.bili-video-card` 槽**（每个有非空 `.bili-video-card__info--tit`；其中 2 张带 `.bili-video-card__info--ad` 广告徽标）+ `.container.is-version8 > .load-more-anchor`。用直接 `.bili-video-card`（真实 hydrated 类型），避免 B 站 `.feed-card:nth-of-type(n+9){display:none}` 在 4 列下额外藏掉普通槽。banners 开时 swipe/2 广告被扩展隐藏 → 可见=6。顶部 `.qa-above-fold` 高 600px，anchor 初始 top=864（800px 视口下方，inViewport=false），inline style=null。
- **`autofill-5col.html`（1440×800）**：10 个槽=8 正常+2 广告 → 可见 8、target 10；anchor top=864。
- **`autofill-short-4col.html`**：仅 6 个正常卡、0 广告（用于 master off 时真实 visible=6 < 8 的 enabled 门控：若不判 enabled 就会错误补齐）。
- **`autofill-4col-noanchor.html`**：同 4col 的 8 槽但完全没有 anchor。
- **页面加载器（`autofill.js`）**：唯一加载触发是 `window` 的 `scroll` listener；只有 anchor `getBoundingClientRect()` 与视口相交且队列非空，才在 30ms 后把下一批插到 anchor 之前（模拟 B 站异步加载）。自身无 timer/IntersectionObserver/scrollTo。批次：batch1=2 正常+1 带广告徽标的广告卡（3 张），batch2/3 各 4 张正常。`qa-mode=stall` 时 listener 仍计 scroll 次数但永不应答；`window.__qaFeed` 暴露只读计数与 `anchorInfo()`；`#qa-refresh-feed`“换一换”按钮将 grid 恢复初始 markup（新节点、无 inline 样式）并重置批次队列（generation+1）。测试只轮询页面自身 DOM 计数器，**不调用 chrome.runtime/tabs 状态接口去诱发补齐**；只在达标并稳定后另查一次 GET_STATUS 验证计数。

### 5.3 验收结果（Edge 159，真实渲染，全自动断言）

| 场景 | 实测结果 |
| --- | --- |
| 4 列 @1280 默认 | 初始可见 6（`normal-01..06`）、batches=0、scrollEvents=0、anchor top=864/inViewport=false；自动补齐后 **visible 恰 8**（`normal-01..06` + `g0-b1-c1/c2`）、**batches=1**、batch=2 正常+1 广告、grid childCount 10→13、scrollEvents=1、loadRequests=1、**scrollY=maxScrollY=0**、anchor inline style 空/position static/transform none/top=1112/inViewport=false；2.5s 后再采样 visible/batches/scrollEvents 均无变化；GET_STATUS：total 4 = promoVideos 3 + banners 1。 |
| 5 列 @1440 默认 | 初始可见 8、target=10；补齐后 visible **10**、batches=1、childCount 12→15、scrollEvents=1、scrollY=0、anchor 恢复（top=1112）；稳定后无新增；GET_STATUS 同上 total 4。 |
| 已足够（promoVideos off） | banners 仍开、swipe 隐藏，但 2 张广告未隐藏 → 可见 8 = target；等 1.8s 无 batch/无 scroll；把 promoVideos 打开 → 可见 6 → 自动补到 8（batches=1）。 |
| banners off | 轮播可见、仅 6 可见（<target）；等 1.8s 仍 visible 6、batches=0、scrollEvents=0；banners 再开 → 补到 8。 |
| master off（short4col，真实 6<8） | enabled=false 时 visible 6，等 2s 仍无 batch/无 scroll；enabled=true 且 banners on → 自动补到 8。验证 enabled 是必要条件，不只是靠数量门槛。 |
| 非首页路径同 DOM | `/qa-autofill-not-home.html?qa-autofill=4col`：visible 6、2.3s 后 batches=0、scrollEvents=0。 |
| SPA 路由 | home 上先 banners off（不补）；`history.pushState('/video/BV…')` 后 banners on（同 home DOM、6 可见、feedFixed=true）等 2s 仍 visible 6/batches 0/scroll 0；`history.back()` 回 `/` 后自动补齐到 8（batches=1），scrollY=0。 |
| 无 anchor | 等 3.6s（builder exhausted ≈2.7s）仍 visible 6、batches=0、scrollEvents=0、无页内错误；再等 2.2s 计数不变（无 timer 事件）。 |
| stall（anchor 在但 loader 永不返回） | 最多 3 次尝试×2 scroll = **scrollEvents 6** 后静默；visible 6、batches=0；anchor 恢复 static/none/inline style 空、回到折下；再等 2.5s scrollEvents 不再增长；scrollY=0。 |
| “换一换”/推荐流重填 | 成功补齐（batches=1）后点击 `#qa-refresh-feed`：grid 被替换成初始 8 槽（新节点）、generation=1；扩展重新测量→再补一批→**visible 8、batches=2、childCount 13**、scrollY=0；2.5s 后 batches/scrollEvents 不再增长。 |
| 旧版 v1.0.1 基线 proof | 从 `tests/fixtures/baselines/BiliClean-v1.0.1.zip` 解压加载：4col fixture 加载后 visible 6，等 **2.6s 仍 6**、batches=0、scrollEvents=0、scrollY=0（**6 卡不补齐 → 新验收失败**）。随后手工 `anchor.style.position='relative'; transform='translateY(-600px)'` + dispatch scroll，fixture 30ms 后正常 append → visible=8、batches=1、scrollY=0——证明夹具加载器有效而非死页。 |

补充：`unit/autofill-fixtures.test.mjs` 静态核对 4col=swipe+8 槽(6正常+2广告徽标)+anchor、5col=swipe+10 槽+anchor、short4col 仅 6 正常无广告、noanchor 无 anchor、所有槽是直接 `.bili-video-card` 且有非空标题、`autofill.js` 只在 scroll+anchor 在视口时加载且无 timer/自滚动、CSS 有 600px above-fold 等（6 条全部通过）。

### 5.4 旧基线有效性与已知坏版本

- `tests/e2e/autofill.test.mjs` 的 regression proof 先校验 v1.0.1 baseline zip 的 SHA-256 `0a63bf7e…351b0e` 与 `manifest.version === '1.0.1'`；在 v1.0.1 上通过的是“**不补齐**”的断言（visible 仍 6），随后用手工 anchor 变换 + scroll 证明夹具能加载到 8。换到 v1.0.2 同一自动验收断言则从 6 自动到 8。
- 同理 `e2e/layout-regression.test.mjs` 的 v1.0.0 baseline proof 仍在 v1.0.5 上必须失败（1280 第 2 行差 22px、1440 差 40px）并已通过该 proof；v1.0.1 的 11 条布局回归在 v1.0.5 上全部通过。

### 5.5 线上观察与限制（非验收前提）

- 用户报告的“首屏 6 卡”未由 QA 在未登录 live 页面独立复现；lead 的未登录 live 首页当时是 36 个直接子项/25 张可见卡（已≥target），说明与登录态广告数/首屏 DOM 有关。QA 的确定性验收以离线夹具精确控制“隐藏 2 广告后仅 6 可见、anchor 在折下、只响应 scroll”的条件。
- Builder 自述对 live 首页（1280/1440 加载 5s）结果为 `loadedVisible=18 ≥ target`，anchor style 为 null、scrollY=0、无错误、不触发补齐；并实测了多宽度/多次 reload/动态宽度/滚动到 62 项等场景（属 builder 自述，不是 QA 独立复现）。
- 线上 B 站真实的懒加载实现可能同时用 IntersectionObserver/其它事件；本夹具忠实模拟的是 “anchor 进入视口 + window scroll 事件 → 异步 append” 这一经 lead/builder 验证的关键路径。若真实站点不响应合成 scroll，本功能可能不生效（fail-open 不破坏页面）；需要真实站点抽样回归。

## 6. v1.0.3 首页右侧固定游戏广告图标：需求、夹具、证据

### 6.1 现象、根因与三态（QA-D06）

用户截图红圈：首页 4 列网格右侧、“换一换”下方、刷新按钮上方，一个约 38–40px 的小方形游戏广告（“三国志 王道天下”），点击会打开广告页。Lead 从当前首页 JS bundle 的 `FixedAdCard` 与公开 CSS 独立查得根因，builder 复核：

- **初始大卡态**：组件 `Teleport to body` 渲染 `div.adcard > .fixed-card-inner > .palette-button-adcard.is-bottom`（内含 `.v-img.ad-img` / `.exit-icon` / `.detail-button`，360×180）；同时 `.palette-button-wrap > .fixed-card.is-bottom` 内有 hover 用的 `.palette-button-adcard.pop-ad`。
- **关闭/频次受限态**：同一个组件根 `<div class="fixed-card is-bottom">` 内渲染 **`.btn-ad`（38×38，`cursor:pointer`，点击 `window.open(jump_url)`，内含 `VImg.ad-img`）** 与 **`.line`** 分隔线。此时大卡 `.palette-button-adcard` 不可见（无 `display:none` 父级时被旧规则命中）；v1.0.2 的 `PAGE_AD_SELECTORS` 只有 `.palette-button-adcard`，既不匹配 `.fixed-card` 也不匹配 `.btn-ad`，因此小图标仍可见、可点，可能留下 `.fixed-card` / `.line` 空壳。
- **真实 DOM 链（2026-12-26 live 快照 + lead 提供的当前 bundle）**：`.palette-button-outer.palette-feed4 > .palette-button-inner > .palette-button-wrap > .fixed-card.is-bottom`，同级还有 `.watchlater-pip-button`、`.flexible-roll-btn`（另有 `.storage-box`、`.to-top-btn` 等）；主区域有 `.feed-roll-btn`。`.adcard` portal 本身是覆盖全屏的**透明 `pointer-events:none` 包装**（`.fixed-card-inner` 100%×100%，仅内层 `.palette-button-adcard` 可点），不是要隐藏的广告节点。
- **v1.0.2 live 观察**：未登录首页快照中 `.fixed-card.is-bottom` 存在、其内 `.palette-button-adcard.pop-ad` 被旧规则隐藏，但该次没有 `.btn-ad` 节点（频次/实验态差异）；用户截图是出现 `.btn-ad` 的状态。QA 的验收用真实结构夹具（下节）+ v1.0.2 已知缺陷基线验证，不依赖线上广告恰好投放出该游戏。

### 6.2 v1.0.3 修复口径

- `extension/content/rules.js` 的 `PAGE_AD_SELECTORS` 新增（**均 scoped，不是全局**）：
  - `.palette-button-wrap .fixed-card` —— 主修复：把 FixedAdCard 整个 wrapper 标为 `pageAds` 并 `display:none !important`，其内 `.btn-ad`、`.line`、`.palette-button-adcard.pop-ad` 与任何空壳一并不可见、不占位；
  - `.palette-button-wrap .btn-ad` —— 防御 fallback：若 palette 内出现无 `.fixed-card` 父级的孤立 `.btn-ad` 也命中。
- 保留原 `.palette-button-adcard`（portal 大卡/Hover 卡）；不隐藏 `.adcard` 透明包装；不扩大到 `.palette-button-outer`/全局；**没有新的 JS/CSS 逻辑**，`content/content.js` 与 v1.0.2 字节相同。
- 计数：`resolveCandidates` 取最外层 —— palette 内 `.fixed-card`（内带 btn-ad/pop-ad）只计 `pageAds` 1；portal `.palette-button-adcard.is-bottom` 独立计 1（与 v1.0.2 的 pageAds 总数一致，只是第一项从嵌套 pop-ad 上移到 wrapper）；`.btn-ad` 不重复计。
- pageAds off / 总开关 off：现有 scan 清掉 `data-biliclean-hidden`，fixed-card/btn-ad/pop-ad/portal 全恢复，再开重新隐藏；无新存储/消息/权限/设置。

### 6.3 独立夹具（真实 Edge、离线、1280×800）

`tests/fixtures/fixed-ad.html` + `fixed-ad.css` + `fixed-ad.js`（路由 `https://www.bilibili.com/?qa-fixed-ad=1`；测试 `tests/e2e/fixed-ad.test.mjs` 5 条、`tests/unit/fixed-ad-fixtures.test.mjs` 3 条静态自检）：

- 真实链 `.palette-button-outer.palette-feed4 > .palette-button-inner > .palette-button-wrap > .fixed-card.is-bottom`；`fixed-card` 同时含（为一次覆盖三态）`.btn-ad`（38×38，含 `picture.v-img.ad-img > img.ad-img`，`data-qa-ad-click` 按钮）、`.line`（16px 分隔线）、`.palette-button-adcard.pop-ad`（360×180）；body 级透明 `.adcard` portal（`pointer-events:none`）内是 `.palette-button-adcard.is-bottom`（360×180，子卡 `pointer-events:auto`）。夹具的 CSS 取 live CSS 的 38×38 btn-ad、16px line、360×180 大卡、底右 fixed palette 等尺寸/定位；实际站点三态条件渲染，夹具为覆盖所有节点同时放入。
- 正常控件并存：palette 内的 `.watchlater-pip-button`、`.flexible-roll-btn`，main 内的 `.feed-roll-btn`（“换一换”）；以及 palette-button-wrap **之外**的普通 `<button class="btn-ad" id="qa-unrelated-btn-ad">普通工具</button>` 与 `<div class="fixed-card is-bottom" id="qa-unrelated-fixed-card">普通说明卡</div>`（验证新选择器 scoped 不误伤）。
- `fixed-ad.js` 仅记录：把 `window.open` 替换为记录 stub（不联网）、点击 `[data-qa-ad-click]` 时记录 `adClicks` 并调用 `window.open('https://game-ad.example.invalid/<id>')`，点击 `[data-qa-normal-click]` 记录 `normalClicks`；图片均为 data: SVG，无外部资源请求。`fixed-ad.html` 没有 feed grid，不触发 v1.0.2 自动补齐。

### 6.4 验收结果（v1.0.3 源码 / Edge 159，全部真实渲染断言）

| 场景 | 实测结果 |
| --- | --- |
| 默认 pageAds on | `[data-biliclean-hidden]` 根恰 2 个：`#qa-fixed-card`（fixed-card，`pageAds`）与 `#qa-adcard-portal-card`（portal adcard，`pageAds`）；`.btn-ad`/`.pop-ad` 不再单独带 attr；GET_STATUS=`total 2, pageAds 2`（其它分类 0）。`#qa-fixed-card` computed **`display:none`、rect 0×0**；`.btn-ad`、`#qa-btn-ad-img`、`.line`、`.palette-button-adcard.pop-ad`、portal `.palette-button-adcard.is-bottom` 全部不可见/rect 0（仍留在 DOM，非 remove）；`.adcard` 仍 pointer-events:none。 |
| 命中与点击 | 对 1280×800 视口每 8px 采样 `document.elementFromPoint`，**没有任何点命中 `[data-qa-ad-click]`**。没有触发 window.open。 |
| 正常按钮保留 | `#qa-watchlater` 40×40、`#qa-flexible-roll` 40×40、`#qa-feed-roll` 92×36 均可见；`#qa-unrelated-btn-ad`、`#qa-unrelated-fixed-card` 可见；真实 Playwright 点击四个正常控件 → `normalClicks=['watchlater','flexible-roll','feed-roll','unrelated-btn-ad']`、`opens=[]`、`adClicks=[]`。 |
| pageAds off → on | off：`fixed-card` display 恢复（高 75）、`.btn-ad` **38×38**、`.line`、pop-ad/portal 大卡 360×180 全部可见，widgets 仍可见；center `elementFromPoint` 命中 `IMG.ad-img`（在 `.btn-ad` 内）。真实鼠标点击 center → `window.open('…/btn-ad')`、`opens=1`。再 on：固定卡/btn-ad/line/pop-ad/portal 大卡全隐藏，**在同一 viewport 坐标再点**：命中不再是 ad、`opens` 仍为 1（没有再次打开广告）；计数 pageAds 2。 |
| master off → on | off：`enabled=false`、`total 0`、`pageAds 0`，fixed-card/btn-ad/pop-ad/portal 大卡/正常按钮全恢复；on：重新隐藏，正常按钮保留，`pageAds 2`，全视口无广告命中。 |
| scope 负例 | palette 外普通 `.btn-ad` 与 `.fixed-card.is-bottom` 始终可见、可点（`normalClicks=['unrelated-btn-ad']`、无 opens）；`.palette-button-wrap .fixed-card` 全页只有 1 个（广告的）；隐藏根中仅 1 个 `fixed-card`。 |
| v1.0.2 已知缺陷基线 | 读取 `tests/fixtures/baselines/BiliClean-v1.0.2.zip`（SHA-256 校验 `46ca50e8…f5eefd`，manifest=1.0.2）解压后用 Edge 加载同一夹具：旧版已隐藏 **两个** `.palette-button-adcard`（`#qa-fixed-pop-ad` 与 `#qa-adcard-portal-card`），但 `#qa-fixed-card` **仍可见**、`.btn-ad` **38×38 可见**、img/line 可见；全视口采样命中 `btn-ad`；真实点击其中心触发 `window.open('…/btn-ad')`（`opens=1`）。旧版在这套新断言上必失败。截图：`tests/artifacts/e2e/fixed-ad-v102-baseline.png`。 |

静态自检（3 条）：真实 palette 链与 `.fixed-card.is-bottom > .btn-ad(38px) + .line`、两张大卡/`.adcard` portal 结构、正常按钮与 palette 外两个负例的 scoped 边界、CSS 尺寸与 `pointer-events:none`、脚本只记录无外链源。新增测试与 v1.0.2 baseline proof 在全量 96 条中通过。

### 6.5 线上观察（builder 自述，不替代 QA 独立证据）与边界

- Builder 在未登录 live 首页（当前态没有 `.btn-ad`）实测：加载 v1.0.3 后 `.palette-button-wrap > .fixed-card.is-bottom` 已带 `pageAds` hidden（display none/rect 0），portal `.palette-button-adcard.is-bottom` 仍 hidden，正常 palette 按钮/watchlater/roll 未动；向 live palette **注入** `.fixed-card > .btn-ad + .line` 后 600ms 内隐藏，GET_STATUS `pageAds 2→3`、`total 11→12`（只计 1）、pageAds off 后真实点击成功 `window.open('https://ad.example/injected')`、再 on 又隐藏，pageerror 0。这些是 builder 自述，非 QA 独立执行；QA 的独立证据见 §6.4。
- 真实验收边界：QA 未在线上抓到“三国志 王道天下”真实广告投放状态，也不能保证所有登录态/实验组；修复依赖当前类名/层级（见 §12）。真实 `.btn-ad` 在 live 未登录快照中不存在，因此以真实结构夹具 + v1.0.2 已知缺陷基线 + builder live 注入为组合证据。

## 7. v1.0.4 首页信息流混入直播推荐卡：需求、夹具、证据

### 7.1 现象、真实 DOM 与根因（QA-D07）

用户新截图：首页 4 列网格第二排第 4 张是“直播中”卡片（主播封面+直播中徽标），红圈指出“本不该出现的直播卡片”。Lead 已在公开未登录 live 首页滚动复现并抓到真实 DOM（`scratch/inline-live-found.json`，复跑 `scratch/live-inline-live-probe2.mjs`）：

- 外层是 `.container.is-version8` 的**直接子项** `div.bili-feed-card`；内部是 `div.bili-live-card.is-rcmd.enable-no-interest`，含 `.bili-live-card__wrap`、`.bili-live-card__image--link[href*="live.bilibili.com"]`、`.bili-live-card__info--living__text`（文本“直播中”）、`.bili-live-card__info--tit`、`.v-inline-live-player`；**完全没有 `.bili-video-card`**。
- 它不同于旧 `home` fixture 的“正在直播”独立区域：后者是普通 `.bili-live-card`（**不带 `.is-rcmd`**，也不在 `.container.is-version8` 推荐网格内）。
- v1.0.3 的 promoVideos 只有两类命中：`.bili-video-card` 的广告徽标/精确广告文字（AD_BADGE_SELECTOR），以及 `CARD_ROOT_SELECTOR`（`.bili-video-card` 等）的 ad-link；没有针对推荐直播卡的结构化选择器。这个 inline live 卡既无 `.bili-video-card`，也无广告徽标/creative_id，因此未被隐藏、整张外卡留在网格里——这是**选择器覆盖缺口**，不是文本/域名误判。

### 7.2 v1.0.4 修复口径

- `extension/content/rules.js` 新增导出常量 **`FEED_LIVE_SELECTOR = '.container.is-version8 .bili-feed-card > .bili-live-card.is-rcmd'`**；在 `settings.promoVideos` 开启时遍历匹配，用共享 `findHideTarget(liveCard)` 找到其外卡 `.bili-feed-card`（若 `.bili-feed-card` 还嵌在 `.feed-card` 中则取外层 `.feed-card`），`addCandidate(..., 'promoVideos', 'feed-live-card')` → 整外卡 `data-biliclean-hidden="promoVideos"`、`display:none !important`。
- 规则纯结构化：要求 `.bili-live-card.is-rcmd` 是 `.bili-feed-card` 的直接子项，且 `.bili-feed-card` 位于 `.container.is-version8` 内（不要求是 grid 直接子项）；不读 `textContent`、不读 `href`、不看“直播中”、不按 live.bilibili.com 域名判定。普通 `.bili-video-card`（标题含“直播中”且带 live 链接也一样，除非另有原广告徽标/广告链接信号）不匹配；`.bili-feed-card` 内若是普通 `.bili-video-card` 或非 `.is-rcmd` 的 `.bili-live-card` 也保留；`.bili-live-card.is-rcmd` 无 `.bili-feed-card` 外层或不在 `.container.is-version8` 内不匹配。
- 计数：每个被隐藏的 `.bili-feed-card`（或 `.feed-card`）根目标只计 `promoVideos` 1；内部 `.bili-live-card` 无单独 `data-biliclean-hidden`、不单独计；同一 wrapper 多张 live 也只一个 map 候选。与既有广告视频卡按 byCategory 相加。
- 无新 JS/CSS 逻辑：`content/content.js` 与 v1.0.2/v1.0.3 字节相同；自动补齐仍由 v1.0.2 状态机按可见已加载 `.bili-video-card` 计数（`collectAutofillCards` 用 `grid.querySelectorAll('.bili-video-card')`），live 卡本身没有 `.bili-video-card`、不会被当目标；外卡隐藏后可见计数下降 → `evaluateAutofill` 进入同一不足 episode → 沿用原有 3 次尝试/冷却逻辑，不因 live 反复变 key 循环。
- `popup/popup.html` + `popup.js` 的 `promoVideos` 说明文字改为“带广告标记的视频、推荐卡片与混入信息流的直播”（label 仍“推广视频”）；无新存储键、消息接口、权限或设置项。

### 7.3 独立夹具（真实 Edge、离线、1280×800）

新增 `tests/fixtures/inline-live.html` + `inline-live.css`，`autofill-inline-live.html`（沿用 `autofill.js` / `autofill.css` / `layout-bilibili.css`）；测试 `tests/e2e/inline-live.test.mjs`（6 条）与 `tests/unit/inline-live-fixtures.test.mjs`（3 条静态自检）。

- **纯夹具** `https://www.bilibili.com/?qa-inline-live=1`：4 列 `.container.is-version8#layout-grid` 有 7 个直接子项 —— 2 个目标 `.bili-feed-card > .bili-live-card.is-rcmd.enable-no-interest`（完整子结构：wrap / image--link[live.bilibili.com] / living__text“直播中” / info--tit / v-inline-live-player；无 `.bili-video-card`），2 张普通直卡 `.bili-video-card`，1 个包裹普通 `.bili-video-card` 的 `.bili-feed-card`（正常 wrapper，不得隐藏），1 个 grid 内 `.bili-feed-card > .bili-live-card`（**无 `.is-rcmd`**，负例），1 张普通 `.bili-video-card#normal-live-text`（标题含“直播中”且 `<a href="https://live.bilibili.com/...">`，负例）。grid 外独立“正在直播”区还有普通 `.bili-live-card#live-standalone-1`（无 is-rcmd、不在 is-version8）。无 `.recommended-swipe`，所以不触发 v1.0.2 自动补齐。所有图片为 data:，无外部资源。
- **协同夹具** `https://www.bilibili.com/?qa-autofill=inline-live`：4 列首屏 8 槽 = 6 个普通 `.bili-video-card` + 1 个带 `.bili-video-card__info--ad` 的广告视频卡 + 1 个 `.bili-feed-card > .bili-live-card.is-rcmd` 直播外卡；另有 `.recommended-swipe`、`.load-more-anchor`、同 v1.0.2 的 `autofill.js` 与批次配置（batch1=2 normal+1 ad；batch2/3=4 normal）。`autofill.js` 自本版起 `visibleCardCount` 只数 `grid.querySelectorAll('.bili-video-card')` 中 computed 可见且有非空 `.bili-video-card__info--tit` 的卡（不再把 `.bili-feed-card` 自身当视频卡）——与 builder 的 `.bili-video-card` 目标口径一致，也确保 live 外卡不计入。

### 7.4 验收结果（v1.0.4 源码 / Edge 159，全部真实渲染断言）

| 场景 | 实测结果 |
| --- | --- |
| 默认纯夹具 | `[data-biliclean-hidden]` 恰 2 个 = `#inline-live-wrap-1`、`#inline-live-wrap-2`（均 outer `.bili-feed-card`，`promoVideos`）；两 wrapper computed **display:none、rect 0×0**，inner `.bili-live-card` 仍存在但经祖先不可见/rect 0、**无单独 hidden attr**、内部 `.bili-video-card` 数量 0；grid 直接子项仍 7（hidden 不 remove）。GET_STATUS=`total 2, promoVideos 2, banners 0, pageAds 0, courseCards 0`。等 700ms 后 hidden roots/守卫可见性不变。 |
| 守卫全保留 | `normal-direct-01/02`、`normal-feed-wrap-1`（包裹普通视频的 `.bili-feed-card` 可见且无 attr）、`normal-wrapped-01`、`normal-live-text`（title 含“直播中”，链接 live.bilibili.com）、`nonrcmd-live-wrap`、`nonrcmd-live-in-grid`（无 is-rcmd）、`live-standalone-1`（独立正在直播区，无 is-rcmd）全部 computed 可见且 `data-biliclean-hidden=null`；没有因文本/域名单独误伤普通内容。无 pageerror/console.error。 |
| promoVideos off → on | off：hiddenRoots=[]，两 wrapper display:block、275×228，inner live 可见 273×226，守卫均可见；GET_STATUS enabled true、total 0。on：两 wrapper 再 display:none、hiddenRoots 2、promoVideos 2。 |
| master off → on | off：enabled false、counts total 0，两 wrapper/inner live 恢复可见，守卫可见；on：再隐藏 2 roots，promoVideos 2，守卫仍可见。 |
| 协同·初始 | `visibleCardCount=6`、ids=`normal-01..normal-06`（无 live 项）、batches=[]、scrollEvents=0、scrollY=0；4 列，grid childCount 10（swipe + 6 normal + 1 ad + live wrapper + anchor），anchor style null / static / none / top=864 / inViewport=false；hiddenRoots = `autofill4-swipe:banners`、`autofill4-ad-01:promoVideos`、`autofill-live-wrap-1:promoVideos`；GET_STATUS `total 3 = promoVideos 2 + banners 1`。 |
| 协同·自动补齐 | 等后 visible 恰 8（ids normal-01..06 + g0-b1-c1/c2）；**batches=1**（kinds `normal,normal,ad`）、loadRequests=1、**scrollEvents=1**、grid childCount=13、scrollY=maxScrollY=0；anchor 恢复 `style:null/static/none/top1112/inViewport=false`；新自动广告 c3 带 `promoVideos`，hiddenRoots 4 个（swipe、ad-01、live wrapper、qa-auto-g0-b1-c3）；GET_STATUS after=`total 4 = promoVideos 3（原 ad1 + live 外卡1 + 新 ad1）+ banners 1`。等 2.5s 后 visible 仍 8、batches 仍 1、scrollEvents 不变。 |
| 协同·成功后开关 | promoVideos off：live wrapper 恢复 display:block/inner live 可见、广告恢复 → visible 10（≥target）、hiddenRoots 仅 autofill4-swipe(banners)、batches 仍 1、scrollEvents 仍 1、total1(banners1)。再 on：live 隐藏、visible 恰 8、hiddenRoots 回 4 项、batches 仍 1、scrollEvents 仍 1、scrollY=0、total4；等 1.2s 无新 batch/无 scroll 循环。 |

静态自检（3 条）全部通过：纯夹具 2 个目标外卡的真实子结构（无 `.bili-video-card`、live 链接/直播中/player 存在）、全部守卫结构（普通直卡/普通包裹卡/标题与 live 链接负例/非 is-rcmd 内嵌与外卡区）、协同夹具的 6+1+1 槽/anchor/loader 配置与 autofill 计数只认 `.bili-video-card` 且需非空标题。旧 96 条（含 autofill 11、fixed-ad 5、layout 11、popup 7）在 v1.0.4 全量 105 条中全部保留通过。

### 7.5 v1.0.3 已知缺陷基线 proof

- 读取 `tests/fixtures/baselines/BiliClean-v1.0.3.zip` 并校验 SHA-256 `7313cbf2…1505c01c`、manifest.version=1.0.3；解压到临时目录用 Edge 加载。
- **纯夹具**（旧版）：等 600ms 并通过 GET_STATUS 触发扫描后，hiddenRoots=0、status `promoVideos 0`；两个 `.bili-feed-card` wrapper 均 visible/display:block（占 275×228），inner live 可见 273×226 → 旧版未隐藏信息流直播卡。截图 `tests/artifacts/e2e/inline-live-v103-baseline.png`。
- **协同夹具**（旧版）：旧版仍会（因它只数 `.bili-video-card`）自动补齐 1 批到 visible=8，但 hiddenRoots 只有 `autofill4-swipe`、`autofill4-ad-01`、`qa-auto-g0-b1-c3`，**live wrapper 仍 display:block/可见**，status `total 3 = promoVideos 2（原 ad+新 ad）+ banners 1`（漏 live 的计数）。新版对同一夹具隐藏 live 并计 3 个 promoVideos → 旧版在新验收断言上必须失败。

### 7.6 线上观察与边界

- Lead 在公开未登录 live 首页滚动复现并抓取了真实 DOM（`scratch/inline-live-found.json`；当日 5:56 左右）；QA 未独立执行 live 滚动抓取，夹具是基于该抓取重建的脱敏结构，并额外加入文本/域名/非 rcmd/包裹普通视频等负例。真实站点不同登录态/实验组的推荐直播可能有不同外层/类名（例如没有 is-rcmd、`.feed-card` 包装、或动态延迟插入）；当前规则只匹配已验证结构，若 B 站改版可能再次漏网或不再命中（fail-open，不误伤普通内容）。
- 修复选择器依赖 `.container.is-version8` + `.bili-feed-card` 直接子 `.bili-live-card.is-rcmd`；它不要求外层一定是 grid 直接子（可被 `.feed-card` 包裹时取外层 `.feed-card` 隐藏），也不按首页 pathname 限制（结构匹配即隐藏）。若未来 grid 内出现非推广的 `.bili-live-card.is-rcmd`，也会被隐藏（按当前组件语义 is-rcmd 即信息流推荐直播）。
- 协同验收用 1280×800、4 列、本地 30ms 批次加载器；仅覆盖 1 live + 1 ad + 6 normal 的 8 槽场景及成功后开关，不代表所有线上列数/懒加载形态/登录态。详见 §12 残余风险。

## 8. v1.0.5 “换一换”head 组揭卡：需求、夹具、证据

### 8.1 现象、真实替换与根因（QA-D08）

用户反馈：**点击“换一换”实际只刷新 6 个视频卡**。Lead 在真实 Edge v1.0.4（1280，带扩展）自测并定位：点击 `.feed-roll-btn .roll-btn` 后，B 站只把 `.container.is-version8` 的 **10 个直接 `.feed-card` 子项（head 组）**整组替换 —— 1 张登录引导卡（无 `.bili-video-card`）、6 张可见正常 `.bili-video-card`、3 张有正常标题但被 B 站 CSS `@media(min-width:1140px){ .container .feed-card:nth-of-type(n+9){display:none} }` 隐藏的 `.bili-video-card`。旧 P 区的第一个 `.bili-feed-card` 不在替换范围内，自动顶进第二排空位，于是用户肉眼只看到 6 个新视频（后面是旧 P 视频）。Lead 将 `:not([data-biliclean-hidden])` 的隐藏 `.feed-card` 临时 `display:block!important` 后隐藏的新视频会出现；只揭前 2 个即可得到 8 个新视频（未登录另有登录卡占 1 个格子，按视频卡计 8）。首屏初始 `.feed-card` 组同样 10 个只显示 7 个；换一换只替换 `.feed-card` 组，`.bili-feed-card` 是后续 feed P。

- 现场证据：`scratch/live-roll-probe.mjs` + `.log`、`live-roll-reveal-probe.mjs` + `.log`、`live-roll-after.png`、`live-roll-revealed.png`（lead 的 live 探针，不在 QA tests 范围）。
- 根因：v1.0.4 没有 head 组揭卡逻辑。被 B 站 nth-of-type CSS 隐藏的新 `.feed-card` 一直是 `display:none`；v1.0.2 自动补齐的计数是**全局**可见已加载 `.bili-video-card`，而旧 P 区有 8 个旧可见视频，换后全局为 6+8=14 ≥ 目标 8，因此自动补齐也不会启动。结果是 6 个新视频 + 旧 P 占位，不是网络加载失败。

### 8.2 v1.0.5 修复口径

- `extension/content/content.js` 新增 `REVEAL_ATTR = 'data-biliclean-revealed'`、`clearHeadReveals()`、`getDirectHeadFeedCards()`、`countVisibleLoadedHeadVideos()`、`feedCardHasLoadedVideo()`、`applyHeadRevealHints()`；在 `scanNow` 中 `applyLayoutHints` 之后、`setCounts`/`evaluateAutofill` 之前调用。每次 scan 先移除全页旧 `data-biliclean-revealed`，再按当前 DOM 从零计算。
- 资格：`settingsLoaded && settings.enabled`；严格首页路径（`isAutofillHomePath`）；存在 `.container.is-version8[data-biliclean-feed-fixed]`；computed 列数可解析；**只直接 `.feed-card` 子项**（P `.bili-feed-card`、直播、anchor 等不参与）；target=列数×2。
- 计数：遍历每个 head `.feed-card` 内 `.bili-video-card`，用 `getLoadedCardSignature(card) !== null`（非空标题/标题回退，无标题 skeleton/占位返回 null）+ `isAutofillCardVisible(card)`（不在 `[data-biliclean-hidden]` 祖先内、display/visibility 可见、有尺寸）；登录引导卡无 `.bili-video-card`，不计。head 可见已加载 normal < target 时，按 DOM 顺序遍历 head `.feed-card`：
  1. `closest('[data-biliclean-hidden]')` → 跳过（永不复活我们自己的广告/直播隐藏卡）；
  2. 清除 reveal 后 `getComputedStyle(feedCard).display === 'none'` 才算 B 站 nth CSS 隐藏（不能隐藏普通可见卡）；
  3. 必须含已加载 `.bili-video-card`；加 `data-biliclean-revealed="1"` → 重新计数 → 若无增加则撤回该标记；一旦计数 ≥ target 停止。
- CSS（content.css）：`.container.is-version8[data-biliclean-feed-fixed] > .feed-card[data-biliclean-revealed]:not([data-biliclean-hidden]) { display:block !important; }` —— 需要 feed-fixed（banners on，轮播已隐藏）且绝不是我们 hidden 的卡。
- 清理：`clearHeadReveals()` 也在 `clearLayoutHints()` 内（`onNavigated`/fail-open 会调）；banners off / 总开关 off → `data-biliclean-feed-fixed` 被移除 → 不揭，旧 nth 隐藏恢复；重新 on → 下一次 scan 重新按需揭。换一换替换整组节点 → MutationObserver 100ms 防抖重扫 → 旧节点消失、新 10 个节点重算；无点击监听器、不硬编码 B 站点击逻辑。
- 只改 visibility：`data-biliclean-revealed` 不是 hidden、不加 `data-biliclean-hidden`、不进 selected、不计 promoVideos/pageAds；隐藏属性的卡不会因 reveal CSS `:not([data-biliclean-hidden])` 或 JS 检查而复活。
- 与 v1.0.2 autofill 的顺序：`reveal → evaluateAutofill`。autofill 仍是**全局**可见已加载 `.bili-video-card` 计数（现在包含刚揭出的 head 卡）；若全局 ≥ 8（旧 P 视频很多），head 仍按 head 自己计数继续揭到 target，autofill 看到 global≥8 → 不 load；若 head 揭尽仍 < target 且 global < 8 → 既有 autofill 正常 700ms settle 后加载。无新存储键、消息接口、权限或设置。

### 8.3 独立夹具（真实 Edge、离线）

新增 `tests/fixtures/roll-head.html`、`roll-head-5col.html`、`roll-head-autofill.html`、`roll-head.css`、`roll-head.js`；测试 `tests/e2e/roll-head.test.mjs`（8 条）与 `tests/unit/roll-head-fixtures.test.mjs`（3 条静态自检）；生成脚本 `tests/selftest/generate-roll-head-fixtures.mjs`。真实 B 站 nth-of-type CSS 来自 `layout-bilibili.css`：4 列 `.feed-card:nth-of-type(n+9)`、5 列 `n+12`；`recommended-swipe` 是第一个 div，所以 feed-card #1 的 nth-of-type 是 2，4 列的 10 张恰好隐藏最后 3 张（#8/#9/#10），5 列的 12 张恰好隐藏最后 2 张（#11/#12）。

- **`roll-head.html`**（`https://www.bilibili.com/?qa-roll=4col`，1280×800）：grid 20 子项 = `recommended-swipe` + **10 direct `.feed-card`** + **8 old P `.bili-feed-card`**（每张含普通 `.bili-video-card`）+ `load-more-anchor`；含 `autofill.js`（`window.__qaFeed`）但 global visible≥target 不会触发。`roll-head.js` 模拟真实换一换：**只替换 10 个 direct `.feed-card`**（旧 P 节点、swipe、anchor 均不动），暴露 `window.__qaRoll.groupIndex/generation/swaps/rerenders`，支持 `swap()` 与 `rerender()`（同组新节点）。3 个 group：
  - group0 `initial-all-normal`：10 normal；
  - group1 `swapA-login-6-visible-3-hidden-normal`：#1 login + #2–#7 6 normal + #8–#10 3 hidden normal（v07/v08/v09）；
  - group2 `swapB-7-visible-hidden-ad-2-hidden-normal`：#1–#7 7 normal + #8 hidden ad（含 `.bili-video-card__info--ad` 广告徽标，id `roll-b-ad`）+ #9 local normal（v08）+ #10 local normal（v09）。
  初始 DOM 由生成器写成 group0，点击按钮后 `roll.js` 用新节点重建 group1/2，再次点击循环回 group0。
- **`roll-head-5col.html`**（`?qa-roll=5col`，1440×900）：24 子项 = swipe + **12 direct `.feed-card`** + 10 old P + anchor。group0 12 全 normal（5 列 nth(n+12) 隐藏 #11/#12 → 显示 10 = target10）；group1 = login（#1）+ 9 normal（#2–#10）+ 2 hidden normal（`roll5-a-v10`/`roll5-a-v11`，#11/#12）→ 应只揭 #11（v10）到 10，v11 保留隐藏。再点击回 group0。
- **`roll-head-autofill.html`**（`?qa-roll=autofill`，1280×800）：上方 `.qa-above-fold` 600px 使 anchor 初始在 800px 视口下方；grid = swipe + **10 head `.feed-card`** + anchor（无 P）。head 槽按顺序 = login、5 normal（fb-v01..05）、login、normal（fb-v06，#8）、login（#9）、skeleton（#10，具 `.bili-video-card` 但无标题/文字，只作占位）。初始被 nth 隐藏的 #8/#9/#10 中只有 #8 含已加载 normal → 应收敛揭 #8，head 可见已加载 normal = 6 < 8；登录卡/无标题 skeleton 不计、也不揭。
- 上述夹具的所有文本/ID 均为脱敏合成；图片/脚本只本地 data:/route；无外网请求。

### 8.4 验收结果（v1.0.5 源码 / Edge 159，全部真实渲染断言）

| 场景 | 实测结果 |
| --- | --- |
| 4col 初始（group0） | grid 20 子项，4 列；`data-biliclean-revealed` 只在 `#roll-i-08`（`="1"`）；可见已加载 head normal 恰 8（i-01..i-08），#9/#10 仍 `display:none` 且无 reveal/hidden attr（**只揭最少，不多揭**）；`hiddenRoots` 仅 `roll-swipe`(banners)；旧 P 8 张可见，`pFirstTop=617`，`rowTops=[121,369]`、step 248 → 第 3 排阈值617（旧 P 从第 3 排开始）；`window.__qaFeed.visibleCardCount=16`、batches0/scrollEvents0；GET_STATUS `total 1, banners 1`（reveal 不增计数）；600ms 后稳定。 |
| 换一换 → group1（4col） | 旧 10 个 head 节点全部 disconnected；旧 8 个 P `.bili-feed-card` 引用仍 connected 且同父（**只换 feed-card**）；`roll-a-login` 可见且无 `.bili-video-card`；只揭 `roll-a-v07`、`roll-a-v08`；可见已加载 head normal 恰 8（a-v01..v08）；`roll-a-v09` 仍 display:none、无 reveal（**只揭2，不多揭**）；`rowTops=[121,369,617]`、`pFirstTop=617`(row3)、旧 P 不再被顶进前两排；global visible16、batches0/scrollEvents0；status total1/banners1；600ms 稳定。 |
| 再换 → group2（hidden ad） | `roll-b-ad` 被 promoVideos 标 hidden，仍 `display:none`、无 reveal、inner 无单独 hidden attr；跳过它只揭 `roll-b-v08` → 可见 head normal 8（b-v01..b-v08）；`roll-b-v09` 仍隐藏无 reveal；hiddenRoots=`roll-b-ad:promoVideos`+`roll-swipe:banners`；GET_STATUS `total 2 = promoVideos 1 + banners 1`；old P 仍 row3；global16、无 autofill scroll；650ms 后广告仍不复活。 |
| 重复换一换 + rerender | 连续点击 3 次：group 1→2→0，分别 revealed=`a-v07/a-v08`→`b-v08`→`i-08`、generation1→2→3，每步 visible head normal8、旧 P row3；`window.__qaRoll.rerender()` 在 group0 建全新节点（generation4/rerenders1，旧节点 disconnected）→ 只揭 `roll-i-08`，无旧标记残留；batches0/scrollEvents0。 |
| 开关/路由清理 | banners off：revealed=[]、feedFixed=false、可见已加载 head normal=6（a-v01..v06）、a-v07/v08/v09 均 display:none（原 nth 限制恢复）、hiddenRoots=[]、total0；banners on → revealed=`a-v07/a-v08`；enabled=false：revealed=[]、visible6、hiddenRoots=[]、enabled false/total0 → on 再 revealed2；`history.pushState('/video/BV1QaRoll105')` → revealed=[]、a-v07/a-v08 display:none（仍无 reveal）；`history.back()` → 回 `/` 重新 revealed2；全程 batches0/scrollEvents0。 |
| 5列（1440×900） | grid24、columnsCount=5；初始 group0（12 normal）revealed=[]、可见 head normal10（i-01..i-10）、hidden i-11/i-12、旧 P row3、global20、无 autofill scroll。点击 → group1：login+#2–#10 9 normal；**只揭 `roll5-a-v10`** → 可见 head normal10；`roll5-a-v11` 仍 display:none 无 reveal；rowTops 3 行、pFirstTop=617(row3)；status total1/banners1、global20、无 scroll。再点回 group0 → revealed=[]、可见10。 |
| head 揭尽仍不足 → v1.0.2 自动补齐（fallback） | 初始：只揭 `fb-v06`、可见已加载 head normal6（fb-v01..v06；含 3 个 login 无 video、1 个 skeleton 有 .bili-video-card 无标题不 loaded），hidden `fb-login-3`/`fb-skeleton` 无 reveal；anchor style:null/static/top1112/inViewport:false；`window.__qaFeed.visibleCardCount=6`、batches[]/scrollEvents0、hiddenRoots 仅 swipe(banners)。等后：可见恰 8（fb-v01..06 + g0-b1-c1/c2，正常2+广告1批次）、batches=1、scrollEvents=1、loadRequests=1、scrollY/maxScrollY=0、grid.childCount15（1+10+1+3）、anchor 复原（style空/static/none/inViewport false/top≥1100）；revealed 仍只有 fb-v06；hiddenRoots=`roll-fb-swipe:banners`+`qa-auto-g0-b1-c3:promoVideos`；status `total 2 = promoVideos 1 + banners 1`；再等 2.5s 无第二批/无额外 scroll。 |

静态自检（3 条）：4col 10 head 的槽位/分组（初始全 normal；swapA login+6+3 hidden；swapB 7+hidden ad+2 hidden）、5col 12 head 及 2 组、fallback head 的 login/skeleton 计数边界与 anchor/loader 配置；并验证 layout-bilibili.css 的 nth(n+9)/(n+12) 规则、`roll.js` 只换 `.feed-card` 非整 grid。全部通过。旧 105 条（含 autofill 11、fixed-ad 5、inline-live 6、layout 11、popup 7、deliverables4）在 v1.0.5 中全部保留通过。

### 8.5 v1.0.4 已知缺陷基线 proof

- 读取 `tests/fixtures/baselines/BiliClean-v1.0.4.zip`，校验 SHA-256 `32ad678484e940eb8769f69811842b5c33f96edf44d308115fd69807e1636e55` 与 manifest.version=1.0.4；解压到临时目录、用 Edge 159 加载 `?qa-roll=4col`。
- **初始（旧版）**：revealed=[]、可见已加载 head normal = 7（roll-i-01..07）、i-08/i-09/i-10 仍 hidden；`pFirstTop = rowTops[1]`（旧 P 已在第二排）→ 首屏本身就只有 7 个新视频，达不到 8。
- **点击换一换后（旧版）**：group1 已替换（roll-a-login 等新节点），但 revealed=[]；可见已加载 head normal 仅 **6**（a-v01..a-v06，login 不算）；a-v07/a-v08/a-v09 仍 `display:none`；`pFirstTop = rowTops[1]`、`pMinTop=row2`（旧 P `.bili-feed-card` 被顶进第二排补位）→ 用户看到“只刷新6个新视频”。`window.__qaFeed.visibleCardCount=14`、batches0、scrollEvents0、status `total 1, banners 1`。
- 该旧版输出正好命中 QA-D08 的要件；新版同夹具头组可见 8、旧 P 在 row3。基线截图：`tests/artifacts/e2e/roll-head-v104-baseline.png`。**旧版必失败**。

### 8.6 线上观察、残差与边界

- **Builder live 自述（非 QA 独立执行）**：1280 真实首页 v1.0.5 初始/第1次点击/第2次点击/第3次均达 8（初始 reveal1；点击后 login 情况 reveal2，slot10 保持隐藏；old P top=659=gridTop164+row3 阈值；scrollY=0）。1440 live 某次点击出现 login 引导卡（1 login + 9 normal，**无隐藏候选**）→ visibleLoaded=9、revealed=0、old P 仍 row3。这是“结果里正常视频本身只有9个且没有 nth-hidden 候选，无法凭空造卡到 target10”的**结构性残差**，已写入 `docs/IMPLEMENTATION.md` §14.4 与 README 限制；不是漏揭。QA 的 5col 确定夹具（12 head 含 2 隐藏候选）换后 target10/reveal1 通过是另一分支。
- **QA 未独立 live 复现**：QA 的换一换夹具按 lead 的 live 抓取与描述重建（10 个 4col head feed-card / 12 个 5col head / 1 登录卡 / 3 hidden 等），真实站点不同登录态、实验组、推荐 API 返回的卡片数量/隐藏数可能不同；若 B 站改 nth 规则、类名或 head 不是 direct `.feed-card`，揭卡可能不生效（不会误伤普通内容）；若某次换一换结果里已加载 normal 总数（含可揭隐藏卡）少于列数×2（如 1440 的 9 normal 情况），只会揭尽所有可揭 normal，不能达到目标。 
- **夹具边界**：4col/5col 以 `recommended-swipe` 作为第一个 div 还原 live 的 nth-of-type 偏移；5col 使用 12 个 feed-card（live 可能不同数量）。fallback 用固定的 10 head（2 visible login + #8 hidden normal + hidden login + hidden skeleton）且无 P；仅验证揭尽后 global<8 走一次 v1.0.2 autofill（批后恰8），不代表所有懒加载批次数/真实 API 延迟。所有测试离线、未点击 live 广告、不联网；真实登录态卡片结构差异仍需线上抽样。详见 §12 残余风险。

## 9. 其它功能的行为证据（v1.0.5 全量回归，真实 Edge）

- **首页广告/横幅**：默认 5（promoVideos 2 + banners 3）；`.bili-header__banner` 隐藏、nav/logo/搜索框保留；header 收起为 nav 高度 60、`#main-content` 紧贴；8 个普通 feed-card 可见、2 个广告 feed-card 隐藏但仍在 DOM；4 个 `.bili-live-card` 保留；无横向溢出（`e2e/real-browser.test.mjs`）。
- **搜索**：默认 6（promoVideos 4 + courseCards 2）；12 个 `.col_3` 格中可见 6 个（5+1），4 个广告格与 2 个 `/cheese/play/` 课程格整格隐藏且未 remove；关键词标题普通卡保留；无溢出。
- **视频页**：默认 6 pageAds；brief 的 12 个广告选择器全部无可见元素（含嵌套 `.slide-gg`、`.ad-floor-cover`）；`#bilibili-player` 真实渲染框 >500×250，标题/简介/4 条推荐可见；含 cheese 链接或标题含“广告”的普通推荐保留；右栏/评论区无残留大空白。
- **SPA / hydrate / 重渲染**：pushState→video、popstate→home、replaceState 都正确；延迟插入广告格计数 6→7、移除 7→6；整 grid/整 `#app` 重建后仍正确；重复注入不双计；动态页普通项保留、明确广告徽标的内嵌卡隐藏并计 promoVideos=1（brief 允许保守，断言接受一致的未处理状态）。
- **v1.0.1 布局回归**：1280/1366/1399（4 列）与 1400/1440/1600（5 列）混合直接子项同行 top 一致、`margin-top:0`、行 gap 20px、无横向溢出；banners 关与无扩展基线逐项一致；分段 hydrate（含无任何 `.feed-card` 的整树重渲染）仍对齐；全部 11 条在 v1.0.5 继续通过。
- **popup 真实界面**：标题栏 `v1.0.5`；状态“已清理 5 处推广”、分类行可见（推广视频 2 / 首页横幅 3 / 页面广告 0 / 搜索课程 0）；body/`#app` 340px（headless 视口 370×514 因滚动条/可用高度）；5 个 `role=switch` checkbox 有可访问名称；Tab 逐项 outline 3px solid；Space 切 promoVideos → storage false、文案“已清理 3 处推广”；深浅色实测背景/文字变化；鼠标切分类/总开关、重开读取持久化、总开关“已暂停清理…”与计数全 0 均通过。promoVideos 说明文字仍为“带广告标记的视频、推荐卡片与混入信息流的直播”，label 仍“推广视频”。截图已刷新为 v1.0.5。
- **持久化 / 通知 / 角标**：banners=false 后同 profile 完全重启 Edge 设置仍在、首页隐藏状态正确；页面插入/移除广告时已打开 popup 实时从 6→7→6（BILICLEAN_COUNT）；直接改 `chrome.storage.sync` 即时生效；角标 5→空→5。
- **不可达/非 B 站**：挂起请求的 B 站新 tab（无 content script）→ popup 含“刷新”的提示；非 B 站页面 → 含“打开哔哩哔哩网页后生效”的提示且开关仍可写入 storage。
- **错误/噪声**：所有 jsdom 用例 page.error/console.error 为空；E2E 每页 pageerror/console.error 为空；E2E 请求日志无夹具外 http(s)/ws 请求、无 404。
- **旧版专项回归**：v1.0.2 首屏自动补齐 11 条在 v1.0.5 仍全部通过（`autofill.js` 计数只认可见已加载 `.bili-video-card`，旧 fixtures 全过）；v1.0.3 固定广告 5 条、v1.0.4 信息流直播 6 条仍全部通过；旧版 105 条整体无退化。

## 10. 缺陷与复验记录

| 编号 | 版本 / 严重度 | 现象与复现 | 原因与修复 | 复验 |
| --- | --- | --- | --- | --- |
| **QA-D08** | **v1.0.5 / 中（用户可见功能缺陷：“换一换”只刷新 6 个新视频）** | 用户反馈：“点击 换一换 实际只刷新 6 个视频卡”。Lead 真实 Edge v1.0.4（1280，带扩展）自测：点击 `.feed-roll-btn .roll-btn` 后，B 站只替换 `.container.is-version8 > .feed-card` 的 10 个直接子项（head 组）：1 张 login guide（无 `.bili-video-card`）+ 6 张可见 normal + 3 张有正常标题、被 `.container .feed-card:nth-of-type(n+9){display:none}` 隐藏的 normal。旧 P `.bili-feed-card` 不替换、第一张顶进 row2 补位 → 只见 6 个新视频。复现：`node --test --test-concurrency=1 --test-name-pattern="regression proof" e2e/roll-head.test.mjs`；`scratch/live-roll-probe.mjs`（lead live）。v1.0.4：初始 head 可见7；换后可见6、3张 hidden 仍 display:none、revealed[]、旧 P top=rowTops[1]；global visible14、batches0/scroll0 | v1.0.4 没有 head 组揭卡逻辑；v1.0.2 autofill 只按**全局**可见已加载 `.bili-video-card` 计数（换后 6+旧 P8=14 ≥ 8）不会加载。v1.0.5 `content.js` 新增 `REVEAL_ATTR='data-biliclean-revealed'`、`applyHeadRevealHints()`，在 scanNow 中 applyLayoutHints 后 / evaluateAutofill 前执行：先清全页 reveal；只统计 direct `.feed-card` 内可见已加载 normal `.bili-video-card`（登录/无标题/skeleton 不计）；不足列数×2 时按 DOM 顺序对清除 reveal 后 computed display:none、不在 `[data-biliclean-hidden]` 祖先内、含已加载 normal 的 `.feed-card` 加 reveal 并重新计数，达到即停，未生效即回退；new CSS `... [data-biliclean-revealed]:not([data-biliclean-hidden]){display:block!important}` 仅在 grid 有 `data-biliclean-feed-fixed` 时生效；clearLayoutHints/onNavigated/每次 scan 清 reveal；实际 reveal 在 autofill 之前 | **已修复并复验**：新增 3 unit + 8 e2e 全 PASS。4col 初始10只显7 → 只揭 #8 到8（#9/#10仍隐藏）；换后 login + 6可见 normal + 3 hidden normal → 恰揭 #8/#9 到8（#10仍隐藏）、旧 P 从 row2 落 row3；再换 group2 = 7正常 + hidden ad #8 + 2隐藏 normal → 广告保留 promoVideos hidden（无 reveal/不显示），跳过它只揭 #9 到8、#10仍隐藏、status total2=promo1+banner1；重复3次+rerender新节点均只揭所需；banners off/master off 清 reveal、nth 恢复（可见normal6）→ 再开重揭2；pushState 离开清 → back 重揭2；5col 初始10=target不揭，换后 login+9可见+2hidden → 只揭 #11 到10、#12仍隐藏；fallback head 揭尽6<8 → v1.0.2 autofill 1批到8（batches1/scrollEvents1/scrollY0/anchor复原）无重复；v1.0.4 baseline 换后只6新视频、旧 P 在 row2 补位、无 revealed（必失败）。全量 116/116 通过；旧 105 条全部保留通过 |
| **QA-D07** | **v1.0.4 / 中（用户可见的推荐流内容漏网：混入直播推荐）** | 用户新截图：首页 4 列网格第二排第 4 张是“直播中”卡片（主播封面+直播中徽标），本不该出现在推荐流。Lead 在公开未登录 live 首页滚动复现并抓取真实 DOM（`scratch/inline-live-found.json`；复跑 `scratch/live-inline-live-probe2.mjs`）：`.container.is-version8 > .bili-feed-card > .bili-live-card.is-rcmd.enable-no-interest`（含 wrap / live 链接 / 直播中文本 / tit / v-inline-live-player，无 `.bili-video-card`）。复现：`node --test --test-concurrency=1 --test-name-pattern="regression proof" e2e/inline-live.test.mjs`；`node selftest/probe-inline-live.mjs`。v1.0.3：纯夹具 hiddenRoots=0、promoVideos0、两 wrapper visible；协同夹具虽补到8但 live wrapper 仍 display:block，status total3(promo2+banner1)漏 live | v1.0.3 的 promoVideos 只按 `.bili-video-card` 广告徽标/精确广告文字或 `CARD_ROOT_SELECTOR` 的 ad-link 匹配；inline 推荐直播没有 `.bili-video-card`，也无广告徽标/creative link，因此不命中。v1.0.4 在 rules.js 新增结构化 scoped `FEED_LIVE_SELECTOR = '.container.is-version8 .bili-feed-card > .bili-live-card.is-rcmd'`，对每个匹配 live 卡用 `findHideTarget` 隐藏整个外层 `.bili-feed-card`（嵌在 `.feed-card` 中则取 `.feed-card`），每 wrapper 计 promoVideos 1；不读文本/href，不匹配非 is-rcmd/普通视频/独立直播；无 JS/CSS 逻辑改动 | **已修复并复验**：新增 3 unit + 6 e2e 全 PASS。默认 hiddenRoots 恰两 outer wrapper=#inline-live-wrap-1/2（promoVideos）、display:none/rect0、inner 不单独 attr/无 .bili-video-card，status total2/promo2；普通直卡、普通包裹卡、标题含直播中且带 live 链接普通卡、grid 内非 rcmd live、独立正在直播区非 rcmd live 全可见无 attr；promoVideos off/master off 全恢复（wrapper 275×228、inner 273×226、counts0），on 再隐藏（2）；协同 visible6→恰8（自动补1批）、batches1/scrollEvents1/loadRequests1/scrollY0、anchor 恢复、hiddenRoots 4 含 live、status total4(promo3+banner1)、稳定无循环；成功后 promoVideos off→visible10、on→8、batches1/scrollEvents1 不变；v1.0.3 baseline 旧版外卡可见/漏计数（必失败）。v1.0.4 全量 105/105 通过；v1.0.5 回归仍通过（旧 96 条全保留通过） |
| **QA-D06** | **v1.0.3 / 中（用户可见的广告漏网，可点击打开广告页）** | 用户截图：首页右侧“换一换”下/刷新按钮上约 38–40px 小方形游戏广告（“三国志 王道天下”），点击打开广告页。复现：`node --test --test-concurrency=1 --test-name-pattern="regression proof" e2e/fixed-ad.test.mjs`（v1.0.2 baseline）；`node selftest/probe-fixed-ad.mjs`。v1.0.2 同一真实结构夹具：`.palette-button-adcard` 大卡已隐藏，但 `.fixed-card` / `.btn-ad` 38×38 仍可见、可命中，点击触发 `window.open` 1 次 | B 站 `FixedAdCard` 关闭/频次受限态根节点 `.fixed-card.is-bottom` 渲染 `.btn-ad`（点击 `window.open(jump_url)`）+`.line`；v1.0.2 的 `PAGE_AD_SELECTORS` 只有 `.palette-button-adcard`，没覆盖 `.btn-ad`/wrapper。v1.0.3 在 rules.js 新增 scoped `.palette-button-wrap .fixed-card`（整块隐藏，连同 btn-ad/line/pop-ad/空壳，不占位）与 `.palette-button-wrap .btn-ad`（fallback）；保留旧 `.palette-button-adcard` 与透明 `.adcard` portal；没有 JS/CSS 逻辑改动 | **已修复并复验**：新增 3 条 unit + 5 条 e2e 全 PASS。默认 hidden 根恰 2=#qa-fixed-card + portal adcard，pageAds 2；fixed-card display:none/rect0，btn-ad/img/line/pop-ad 全不可见，全视口无命中；watchlater/flexible-roll/feed-roll 与 palette 外普通 `.btn-ad`/`.fixed-card` 可见可点；pageAds off/master off 完整恢复（btn-ad 38×38，点击真实 icon 触发 window.open 1 次），再开隐藏且同一坐标再点不打开；scope 外不误伤；v1.0.2 baseline 旧版可见/命中/可点（必须失败）。v1.0.3 全量 96/96 通过；v1.0.4/v1.0.5 回归仍通过（v1.0.2 的 QA-D05/88 条及更早回归全部保留通过） |
| **QA-D05** | **v1.0.2 / 中（用户可见的功能缺口）** | 用户反馈：使用插件后首页刚打开、未滚动时只显示 6 个普通视频；期望 4×2=8。复现：`node --test --test-concurrency=1 --test-name-pattern="regression proof" e2e/autofill.test.mjs`（v1.0.1 baseline 6 卡；或 `node selftest/probe-autofill.mjs --baseline --width 1280 --wait 2600`）。`autofill-4col` 初始 8 槽含 2 明确广告徽标，扩展隐藏后 visible=6，v1.0.1 等 2.6s 仍 6、batches=0、scrollEvents=0 | v1.0.1 只做隐藏，没有首屏补齐；B 站懒加载只在 anchor 进视口 + scroll 事件时加载，用户未滚动就不会多出卡。v1.0.2 在 content.js 新增状态机：首页路径 + enabled + feed-fixed + 隐藏 swipe 时按 computed 列数×2 计算 target；不足则把直接子 anchor 临时 relative+transform 移入视口（opacity 0/pointer-events none/z-index -1）、0/250ms 派发 scroll，约 700ms settle、最多 3 次尝试（间隔 800/1200ms）、达标/条件失效立即取消并恢复 anchor inline style、skeleton 时延长 settle；状态 key 含卡片元素身份+标题/href 签名以响应换一换/重渲染 | **已修复并复验**：新增 6 条 unit + 11 条 e2e 全 PASS；4列 6→8、5列 8→10；scrollY/maxScrollY 始终 0；anchor 恢复；batches 恰 1 后不再增长；banners/master/足够/非首页/SPA 路由均不补、重开后能补；noanchor/stall 冷却停止；换一换再次补齐；旧 v1.0.1 baseline 6 卡不补必失败。v1.0.2 全量 88/88 通过；v1.0.4/v1.0.5 回归仍通过 |
| QA-D04 | v1.0.1 / 中-高（用户可见布局缺陷，首次加载偶发） | 首次打开首页，隐藏推荐轮播后第二排错位（1280 3+1 差 22px、1440 4+1 差 40px；用户截图 2+2）；刷新几次可恢复。复现：`e2e/layout-regression.test.mjs` 的 v1.0.0 proof | B 站 `.container.is-version8` 直接子项 nth-of-type 留 40/22/24px margin-top；hydrate 后为 feed-card/bili-feed-card/bili-video-card/load-more-anchor 混合；v1.0.0 补偿只对 `> .feed-card` 且要求直接 feed-card 存在。v1.0.1 改 `> *{margin-top:0!important}`，swipe 位于 is-version8 时无条件 feed-fixed | 已修复；v1.0.5 上 11 条布局回归 + v1.0.0 known-bad proof 仍通过 |
| QA-D01 | v1.0.0 / 中（需求缺口） | 无 content script 的 B 站 tab 只显示“打开哔哩哔哩网页后生效”，无刷新提示。复现：`--test-name-pattern="content script is unreachable" unit/popup.test.mjs`、`--test-name-pattern="no reachable content script" e2e/popup.test.mjs` | 仅 storage 权限下 `tab.url` 不返回，失败一律归 unsupported。builder 改为组合提示“打开哔哩哔哩网页后生效；若已打开 B 站页面，请刷新后重试”，不加权限 | 已修复；v1.0.5 回归通过 |
| QA-D02 | v1.0.0 / 低（潜在错误被吞） | content.js 的 `isRelevantAttributeTarget()` 引用未定义 `CARD_ROOT_SELECTOR`，每次属性变化抛 ReferenceError 被 catch 后 return true，退化为全量重扫 | rules.js 导出 `CARD_ROOT_SELECTOR`，content.js 改用 `Rules.CARD_ROOT_SELECTOR` | 已修复；v1.0.5 回归/静态检查通过 |
| QA-D03 | v1.0.0 / 中（需求缺口） | 真实 popup 初始只有总数，无四分类计数行；DOM 有但隐藏于初始 `hidden` 的 `#stats-list` | render 误对 stat 映射对象 `dom.stats` 设 hidden；builder 改对 `dom.statsList` 设置。QA 新增可见性断言 | 已修复；v1.0.5 popup 截图与断言通过 |
| — | 测试工具自身问题（非产品） | jsdom mock 只调用第一个应答的 runtime 监听者；E2E 慢 tab route 挂起位置；badge 空串轮询；deliverables 的 adm-zip entry API；list-tests 漏参数化用例 | 均已修正并复跑 | — |

## 11. 交付物验收结果（v1.0.5，全部 PASS）

1. **`README.md`** — PASS。21,632 字节，v1.0.5 更新记录/换一换揭卡功能与限制/安装升级说明/`BiliClean-v1.0.5.zip` 链接/最终 116 项数据与实测一致（116/116 = 60 unit + 56 e2e）；README 写明用户当前 `dist/BiliClean-v1.0.0/` 安装目录的升级方法；同时说明 1440 登录占位等残差。
2. **`dist/BiliClean-v1.0.5.zip`** — PASS（2 条）：54,848 字节、14 entries、manifest 在根且 `version: 1.0.5`；全部 manifest 引用文件/popup/icons 存在非空；SHA-256 `3b4e52d1949c4b8e1d55beb4b7805b8a44cc94dfb0ea066405821c1e3137bcf5` 与 lead 和 `SHA256SUMS.txt` 一致；解压到临时目录后 Edge 以 `--load-extension` 加载：SW 正常、首页夹具 total 5、banner 计算 display none。
3. **`docs/IMPLEMENTATION.md`** — 88,784 字节，已含 v1.0.5 换一换 head 组揭卡/协同/1440 残差/已知限制（§14），以及 v1.0.4 信息流直播、v1.0.3 固定广告、v1.0.2 自动补齐设计；存在性/非空检查 PASS。
4. **`docs/QA-REPORT.md`** — 本文件（v1.0.5 重写）；存在性与必需章节检查 PASS。
5. **最终 `npm test`** — PASS：`tests=116 pass=116 fail=0 skipped=0`（unit 60、e2e 56）。
6. **未由 QA 修改**：`extension/`、根 `README.md`、`dist/`、`docs/AI-DEVELOPMENT.md` 均由 lead/builder 落盘；QA 只在 `tests/` 与 `docs/QA-REPORT.md` 写入。`docs/screenshots/` 由 lead 从 QA 刷新后的 v1.0.5 截图复制。

## 12. 残余风险与已知限制

- **v1.0.5 换一换揭卡依赖 B 站的 nth-of-type CSS、直接 `.feed-card` 结构与 feed-fixed**：只在严格首页 + enabled + `.container.is-version8[data-biliclean-feed-fixed]`（banners on 且轮播隐藏）+ 可解析列数时生效；只处理 direct `.feed-card`。若 B 站换 class、把卡片移到别的 wrapper、改变 nth 隐藏规则、或轮播不隐藏（feed-fixed 缺失），揭卡会失效（fail-open，不会误伤普通内容）；若换一换结果中的已加载 normal 总量（含可揭 hidden 候选）本身少于列数×2，只能揭尽候选，无法达到目标——**1440 live 已见 1 login + 9 normal 且无 hidden 候选 → visibleLoaded=9、revealed=0、old P 仍 row3**（builder 自述，README/IMPLEMENTATION §14.4 已记录），不是漏揭。5col 夹具（12 head，含 2 hidden 候选）目标10/reveal1 通过是另一分支。
- **v1.0.5 的 live 验证来自 lead/builder，不是 QA 独立 live**：Lead 的 1280 v1.0.4 live 探针抓到换一换的 10 个 feed-card（1 login+6 可见 normal+3 hidden normal）与旧 P 补位；builder 自述 v1.0.5 live 1280 初始/第1/2/3次均达8（初始 reveal1；点击后 login 情况 reveal2，slot10 保持隐藏；old P top=659=gridTop164+row3 阈值；scrollY=0）。QA 的 `roll-head*` 夹具按这些观测重建（4col 10 个 head；5col 12 个；fallback 10 个），并做隐藏广告/登录/skeleton/旧 P/DOM rerender 等组合；不同登录态/实验组/推荐 API 返回的卡片数量与隐藏数可能不同，不能保证全部线上场景。
- **v1.0.5 与 v1.0.2 autofill 协同的场景边界**：reveal 先于 autofill；autofill 仍是**全局**可见已加载 `.bili-video-card` 计数；若旧 P 很多（global≥8）则 head 仍按 head 自己计数揭到 target，autofill 不 load（主夹具验证 batches0/scroll0、global16）；若 head 揭尽仍 <8 且 global<8 → 既有 autofill 才按 700ms settle 加载（fallback 夹具：揭后6、加载1批2normal+1ad后恰8，batches1/scrollEvents1，再等2.5s无第二批）。该 fallback 用本地 30ms 加载器且无 P、固定 10 head；不代表所有真实批次数/延迟/多次换一换；若真实一批后仍<8，v1.0.2 可能按状态 key 再次尝试（既定策略），不能承诺只1批。 
- **v1.0.4 信息流直播修复依赖 live 抓取中的类名/层级**：规则只命中 `.container.is-version8 .bili-feed-card > .bili-live-card.is-rcmd`（live 卡必须是 `.bili-feed-card` 的直接子项；`.bili-feed-card` 不要求是 grid 直接子，嵌在 `.feed-card` 时隐藏外层 `.feed-card`）。若 B 站改类名、把直播放进别的 wrapper、或推荐直播不带 `.is-rcmd`，该卡可能仍漏网；反过来若 `.container.is-version8` 内未来出现非推广的 `.bili-live-card.is-rcmd`，也会被隐藏（按当前组件语义 is-rcmd 即信息流推荐直播）。规则不按文本/域名判定，因此普通内容中的“直播中”/live 链接不会单独触发。
- **真实信息流直播卡来自 lead 的 live 抓取，不是 QA 独立 live 复现**：Lead 2026-12-27 在公开未登录首页滚动复现并保存 `scratch/inline-live-found.json`（真实 DOM：`.bili-feed-card > .bili-live-card.is-rcmd.enable-no-interest`）；QA 据此重建脱敏夹具并加入普通视频/非 rcmd/文本+live 链接/独立正在直播等负例。未由 QA 在真实登录态/不同实验组/推荐流翻页中独立抽样；真实站点仍可能因投放策略、广告位 DOM 变化而出现其它 variant。该抓取脚本属于 lead 的 scratch 目录（不在 QA 的 `tests/` 范围内，未修改）。
- **v1.0.4 协同验收的场景边界**：仅 1280×800、4 列、1 live + 1 ad + 6 normal + 1 swipe + anchor；本地 30ms 批次加载器、batch1=2 normal+1 ad。验证了 live 不被计入 `.bili-video-card`、隐藏后触发 v1.0.2 自动补齐到恰 8、status total4（promo3+banner1）、成功后 promoVideos off→10/on→8 不再加 batch/scroll 循环；不代表其它列数、多个 live、多个广告、真实网络延迟/skeleton/多次换一换等所有组合。`autofill.js` 计数自本版改为只认可见已加载 `.bili-video-card`（旧 11 条 autofill 仍全过）。
- **固定广告修复依赖 B 站当前类名与 palette 上下文**：新规则只匹配 `.palette-button-wrap` 后代中的 `.fixed-card` / `.btn-ad`。若 B 站把 `FixedAdCard` 移出 palette wrap、改类名或改组件结构，图标可能再次漏网；反之，若未来 palette wrap 内出现非广告的 `.fixed-card`/`.btn-ad`，也会被保守隐藏（当前该组件只属于 FixedAdCard）。没有按游戏名称/文案匹配，不做全站 `.fixed-card`/`.btn-ad` 扫描。`.palette-button-wrap .btn-ad` 独立 fallback 在实际夹具中嵌套于 `.fixed-card`，QA 未单独构造无 fixed-card 父级的孤立 `.btn-ad` 夹具（builder 自述 jsdom 覆盖 loose btn-ad）；主修复路径已通过。
- **真实“三国志 王道天下”图标并非 QA live 复现**：2026-12-26/27 的未登录 live 快照处于没有 `.btn-ad` 的频次状态（只有 `.fixed-card.is-bottom` 空壳/隐 pop-ad）；用户截图是出现 `.btn-ad` 的状态。QA 用真实结构夹具（同时放入三态节点）+ v1.0.2 已知缺陷基线 + builder 自述 live 注入验证；没有拿到真实游戏投放时该图标的 live 截图/点击证据。不同登录态、广告投放频率或实验组可能有别种 DOM/隐藏方式。
- **固定广告夹具边界**：为覆盖三态，夹具在同一个 `.fixed-card` 内同时放 `.btn-ad`、`.line`、`.palette-button-adcard.pop-ad`，并同时放 portal 大卡；实际站点按条件渲染/切换。因此本套件验证的是每个状态的可见性、命中、点击与开关恢复，不验证真实状态切换动画/时序；CSS 尺寸来自公开首页 CSS，不保证真实线上全部祖先样式/阴影/像素级一致。测试的 `window.open` 被页面 stub 记录，不验证真实广告跳转域名可达性。
- **线上 6 卡场景并非 QA live 复现**：用户报告的 6 卡依赖登录态广告数/首屏 DOM；lead 未登录 live 是 25 可见卡，QA 未独立抓取到 6 卡线上状态。v1.0.2 验收是在离线、真实结构假定的 `autofill-4col`（8 槽含 2 广告）上证明“不足→补齐”；真实线上若广告数/包装不同，触发前提（feed-fixed + hidden swipe）与可见计数仍应生效，但需要真实站点抽样回归。Builder 自述 live 首页 loadedVisible=18≥target 未触发补齐、多宽度/reload 皆正常；属 builder 自述，非 QA 独立证据。
- **自动补齐夹具的模拟边界**：加载器是本地 30ms append、3 个固定批次（batch1=2 正常+1 广告、batch2/3=4 正常）；只为“anchor 在视口 + scroll 事件”的 B 站式懒加载建模，不代表真实 API/网络延迟、skeleton 数量、其它懒加载触发（IntersectionObserver/分页等）。真实站点若改懒加载事件或 anchor 结构，可能不生效（fail-open，不破坏页面，但用户补齐需求会落空）；需 live 验证/更新夹具。
- **时序与 UI 观察**：settle 700ms / skeleton 2500ms / 3 次尝试×2 scroll / 重试 800/1200ms 是 builder 自定口径；QA 验收按此写死观察窗口（stall 等约 16s、稳定 2.5s）。线上 CPU 慢/主线程阻塞/浏览器节流可能使实际出现时间更晚，不属本套件证明范围。临时 anchor 样式期间（≤500ms/次）anchor 视觉透明、被移入视口，用户或屏幕阅读器可能短暂看不到/感知不到 anchor；未做无障碍/闪烁像素验证，但 scrollY、滚动条、布局位置保持不变（anchor 仅 relative transform，relative 不改变流布局）。
- **线上其它行为（同前版）**：真实 B 站 DOM 层级/类名/实验组可能变；unlogged live 1440 与 1280 hydrated DOM 不同；`layout-5col` 是覆盖真实 5 列规则构造的混合序列，不是某一时刻线上逐节点快照；布局补偿只验证夹具几何（`.container.is-version8`/nth 规则），真实 sticky header/滚动后 header 等未 live 全验证。搜索 `.activity-card` cheese 推荐不隐藏（brief 允许保守）；独立“正在直播”区域/非 `.is-rcmd` 的直播推荐仍保留（v1.0.4 只在 `.container.is-version8` 内隐藏 `.bili-feed-card > .bili-live-card.is-rcmd`）；动态徽标卡当前隐藏计 1（保守也允许）；视频未真实播放；只实测 Edge 159 Chromium/Windows arm64，其他 Chrome 版本、macOS/Linux、Firefox/移动端未测（后两者非目标）；`chrome.storage.sync` 只验证同机同 profile 完全重启后持久化，未登录同步账号/跨设备未验证；性能/长时间 soak/内存未量化；popup headless 视口 370×514 且可滚动（内容 340px），真实屏幕/字体差异未像素回归；content_scripts 匹配含 http/https 的 bilibili 域名、无 host_permissions/tabs、仅 storage 权限。
- **自动补齐依赖可见/已加载检测**：title 空或缺少 `.bili-video-card__info--tit` 的简化卡可能被当作 skeleton/占位而不计入 target；真实 B 站若改标题类名需更新。skeleton 场景只在 builder 自述/代码中，未见独立夹具专门覆盖；本套件用有标题的已加载卡。
- **用户 Chrome 安装目录**：`dist/BiliClean-v1.0.0/` 目录名旧（v1.0.0）但内容已由 lead 同步 v1.0.5；QA 未改动、不删除。若用户从目录直接加载需要按 README 在 chrome://extensions 重新加载并刷新 B 站页面；不同浏览器缓存/旧 content script 可能仍显示旧版本（popup 标题应显示 v1.0.5）。

## 13. 证据索引（v1.0.5）

- 说明与运行方式：`tests/README.md`
- 测试：`tests/unit/*.test.mjs`（60 条：fixtures 6、static 9、layout-fixtures 4、autofill-fixtures 6、fixed-ad-fixtures 3、inline-live-fixtures 3、roll-head-fixtures 3、core-pages 6、toggles 6、spa 4、popup 6、deliverables 4）；`tests/e2e/*.test.mjs`（56：real-browser 8、popup 7、layout-regression 11、autofill 11、fixed-ad 5、inline-live 6、roll-head 8）；`tests/selftest/` 3 条 harness 自检不计产品通过
- v1.0.5 换一换 head 组夹具：`tests/fixtures/roll-head.html`、`roll-head-5col.html`、`roll-head-autofill.html`、`roll-head.css`、`roll-head.js`；测试 `tests/e2e/roll-head.test.mjs`、`tests/unit/roll-head-fixtures.test.mjs`；生成/探针 `tests/selftest/generate-roll-head-fixtures.mjs`、`probe-roll-head.mjs`；lead live 来源 `scratch/live-roll-probe.{mjs,log}`、`live-roll-reveal-probe.{mjs,log}`（不属 tests/）
- v1.0.4 信息流直播夹具：`tests/fixtures/inline-live.html`、`inline-live.css`、`autofill-inline-live.html`；测试 `tests/e2e/inline-live.test.mjs`、`tests/unit/inline-live-fixtures.test.mjs`；生成/探针 `tests/selftest/generate-autofill-inline-live.mjs`、`probe-inline-live.mjs`；live DOM 来源 `scratch/inline-live-found.json`（lead 抓取，不属 tests/）
- v1.0.3 固定游戏广告图标夹具：`tests/fixtures/fixed-ad.html`、`fixed-ad.css`、`fixed-ad.js`；测试 `tests/e2e/fixed-ad.test.mjs`、`tests/unit/fixed-ad-fixtures.test.mjs`；探针 `tests/selftest/probe-fixed-ad.mjs`（非验收断言）
- v1.0.2 首屏补齐夹具：`tests/fixtures/autofill-{4col,5col,short-4col,4col-noanchor}.html`、`autofill.js`、`autofill.css`；测试 `tests/e2e/autofill.test.mjs`、`tests/unit/autofill-fixtures.test.mjs`；生成/探针 `tests/selftest/generate-autofill-fixtures.mjs`、`probe-autofill.mjs`
- 布局夹具（v1.0.1）：`tests/fixtures/layout-{4col,5col,hydrate}.html`、`layout-bilibili.css`、`BILIBILI-LIVE-EVIDENCE.md`、`tests/helpers/layout.mjs`；夹具 URL 路由在 `tests/helpers/e2e-harness.mjs`（`?qa-autofill=…` 含 `inline-live`、`?qa-fixed-ad=1`、`?qa-inline-live=1`、`?qa-roll={4col,5col,autofill}` 及 css/js）
- Known-bad 基线：`tests/fixtures/baselines/BiliClean-v1.0.4.zip`（SHA-256 `32ad6784…e1636e55`，本轮新增）、`BiliClean-v1.0.3.zip`（SHA-256 `7313cbf2…1505c01c`）、`BiliClean-v1.0.2.zip`（SHA-256 `46ca50e8…f5eefd`）、`BiliClean-v1.0.1.zip`（SHA-256 `0a63bf7e…351b0e`）、`BiliClean-v1.0.0.zip`（SHA-256 `df467ca4…51818502`）
- TAP：`tests/artifacts/last-run-unit.tap`、`tests/artifacts/last-run-e2e.tap`
- 截图：`tests/artifacts/e2e/popup-light.png`、`popup-dark.png`、`popup-focus.png`（v1.0.5）、`home-after.png`、`search-after.png`、`video-after.png`、`autofill-4col-after.png`、`autofill-5col-after.png`、`fixed-ad-v102-baseline.png`、`inline-live-after.png`、`autofill-inline-live-after.png`、`inline-live-v103-baseline.png`、`roll-head-v104-baseline.png`；**新增** `roll-head-initial.png`、`roll-head-after-swap.png`、`roll-head-hidden-ad.png`、`roll-head-5col-after.png`、`roll-head-autofill-after.png`；探针截图 `fixed-ad-probe-*.png`、`inline-live-probe-*.png`、`roll-head-probe-*.png`；线上取材 `live-*.png`、`tests/artifacts/live-home.{html,css}`、`scratch/inline-live-found.{json,png}`、`scratch/live-roll-*.png`
- 探针（非验收断言）：`tests/selftest/probe-roll-head.mjs`、`probe-inline-live.mjs`、`probe-fixed-ad.mjs`、`probe-autofill.mjs`、`live-home-probe.mjs`、`probe-layout.mjs`、`probe-real.mjs`、`probe-keyboard.mjs` 等

## 14. 验收命令与复跑提示

```powershell
cd tests
npm test                          # 全套 unit 60 + e2e 56 = 116；TAP 见 artifacts/last-run-*.tap
npm run test:unit -- --test-name-pattern="roll-head"   # 或单独：
node --test --test-concurrency=1 e2e/roll-head.test.mjs
node --test --test-concurrency=1 unit/roll-head-fixtures.test.mjs
node --test --test-concurrency=1 e2e/inline-live.test.mjs
node --test --test-concurrency=1 unit/inline-live-fixtures.test.mjs
node --test --test-concurrency=1 e2e/fixed-ad.test.mjs
node --test --test-concurrency=1 unit/fixed-ad-fixtures.test.mjs
node --test --test-concurrency=1 e2e/autofill.test.mjs
node --test --test-concurrency=1 e2e/layout-regression.test.mjs
node --test --test-concurrency=1 unit/autofill-fixtures.test.mjs
node selftest/probe-roll-head.mjs                        # v1.0.5 源码手工探针（4col/5col/fallback）
node selftest/probe-inline-live.mjs                      # v1.0.4 源码手工探针（纯夹具/协同夹具）
node selftest/probe-fixed-ad.mjs                         # v1.0.3 源码手工探针（默认/pageAds off 切换）
node selftest/probe-autofill.mjs --baseline --width 1280 --wait 2600   # 旧 v1.0.1 6 卡不补的手工证据
```

若 `dist/BiliClean-v1.0.5.zip` 不在，`npm test` 的 deliverables 两条会 SKIP 并打印 `dist/BiliClean-v1.0.5.zip not delivered yet`（不能算 PASS）；重新落盘后再次 `npm test` 即会解压加载校验。版本升级时同时改 `tests/helpers/extension-files.mjs` 的 `EXPECTED_VERSION` / `EXPECTED_ZIP_NAME`。

## 15. 历史验收摘要

- **v1.0.4**（2026-12-27，105/105 = unit 57 + e2e 48）：修复 QA-D07 首页信息流混入推荐直播卡（`.container.is-version8 > .bili-feed-card > .bili-live-card.is-rcmd` 外卡 promoVideos 隐藏），新增 3 unit inline-live-fixtures + 6 e2e inline-live；zip 53,184 bytes，SHA-256 `32ad6784…e1636e55`；源码快照 manifest `9497B248AD6F175D`、rules `C32481FAFF19417F`、content.js `92BDD250425735A7`、content.css `4F2A809DDF0457BA`、popup.html `128C77F7CA0BF7E0`。v1.0.4 zip 保留在 `tests/fixtures/baselines/BiliClean-v1.0.4.zip`；在本轮换一换验收上换后只见 6 个新视频、旧 P 补进 row2 必失败（§8.5），旧 105 条在 v1.0.5 上全部保留通过。
- **v1.0.3**（2026-12-27，96/96 = unit 54 + e2e 42）：修复 QA-D06 首页右侧固定游戏广告图标漏网（`FixedAdCard` 关闭态 `.fixed-card > .btn-ad`），新增 3 unit fixed-ad-fixtures + 5 e2e fixed-ad；zip 52,464 bytes，SHA-256 `7313cbf2…1505c01c`；源码快照 manifest `467BD1C16AEE3634`、rules `911665014ED6AABF`、content.js `92BDD250425735A7`、content.css `FA395C2515D572A5`、popup.html `48E043637716C50B`。v1.0.3 zip 保留在 `tests/fixtures/baselines/BiliClean-v1.0.3.zip`；在 v1.0.4 信息流直播验收上外卡仍可见必失败（§7.5），旧 96 条在 v1.0.5 上全部保留通过。
- **v1.0.2**（2026-12-27，88/88 = unit 51 + e2e 37）：新增首页首屏自动补齐，修复 QA-D05（6 卡不补 → 4列8、5列10；不滚动、anchor 复原、冷却、换一换等）；新增 6 unit autofill-fixtures + 11 e2e autofill。zip 51,878 bytes，SHA-256 `46ca50e8…f5eefd`；源码快照 manifest `5D988130…`、rules `A0128446…`、content.js `92BDD250…`、content.css `9906D3A0…`、popup.html `D9E16E09…`。v1.0.2 zip 保留在 `tests/fixtures/baselines/BiliClean-v1.0.2.zip`；在 v1.0.3 固定广告验收上 `.btn-ad` 仍可见可点必失败（§6.4），旧 88 条在 v1.0.5 上全部保留通过。
- **v1.0.1**（2026-12-26，71/71 = unit 45 + e2e 26）：修复 QA-D04 首页 feed 混排布局错位，新增 15 条布局回归（4 个 unit + 11 个 e2e）；zip 47,440 bytes，SHA-256 `0a63bf7e…351b0e`；源码快照 manifest `8F414574…`、content.js `F70092FD…`、content.css `017A9C43…`、rules `B76F4C75…`。v1.0.1 zip 保留在 `tests/fixtures/baselines/BiliClean-v1.0.1.zip`，在 v1.0.2 首屏补齐验收上 6 卡不补失败（§5.4）；旧 71 条在 v1.0.5 上全部保留通过。
- **v1.0.0**（2026-12-26，56/56 = unit 41 + e2e 15）：首个交付；zip 46,825 bytes，SHA-256 `df467ca4…51818502`；修复过 QA-D01/D02/D03；在 v1.0.1 布局回归上失败（QA-D04）作为已知坏包证明。旧源码哈希快照保留于 `tests/fixtures/baselines/BiliClean-v1.0.0.zip`。
- 每个版本的最终 zip 都以 `extension/` 同快照源码为准；最新快照/交付请看 §2 与 §11。
