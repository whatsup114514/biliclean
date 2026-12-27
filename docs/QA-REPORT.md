# BiliClean · 哔哩净化 — QA 验收报告（v1.0.3）

- **日期**：2026-12-27（Asia/Singapore，UTC+8）
- **验收角色**：独立 QA（仅写 `tests/` 与 `docs/QA-REPORT.md`；未修改 `extension/`、`README.md`、`dist/`、`docs/AI-DEVELOPMENT.md`、`PROJECT_BRIEF.md`）
- **被测版本**：BiliClean **v1.0.3**（`extension/manifest.json` 的 `version`）
- **最终结论**：**通过 —— 最终全量 96/96 用例通过（fail 0、skip 0）**。unit 54/54（静态 + 夹具自检 + jsdom 黑盒 + 布局夹具 + 自动补齐夹具 + 固定广告夹具 + 交付物）；e2e 42/42（Edge 159 真实 unpacked 扩展、真实 action popup、v1.0.1 布局回归 11 条、v1.0.2 首屏自动补齐 11 条、**v1.0.3 首页固定游戏广告图标 5 条**）。v1.0.3 zip 已解压并由 Edge 实际加载验证。
- **本轮修复（QA-D06）**：首页右侧“换一换”下方、刷新按钮上方的约 38–40px 小方形游戏广告（“三国志 王道天下”）在关闭/频次受限后仍可见、可点击打开广告页。根因是 B 站 `FixedAdCard` 该状态渲染 `.fixed-card > .btn-ad`，而 v1.0.2 的选择器只有 `.palette-button-adcard`，没覆盖 `.btn-ad`/wrapper。v1.0.3 用作用域限定的 `.palette-button-wrap .fixed-card`（整块隐藏）与 `.palette-button-wrap .btn-ad` 覆盖；正常按钮与 palette 外同名控件不受影响（§6、§8）。
- **前轮修复保留**：**QA-D05**（v1.0.2 首页首屏 6 卡→自动补齐到 4 列×2 = 8、5 列→10；v1.0.1 6 卡不补必失败）与 **QA-D04**（v1.0.1 首页 feed 混排布局）的设计、夹具与证据仍保留在 §5；v1.0.3 全量回归 96/96 通过。
- **历史**：v1.0.0 最终 56/56、v1.0.1 最终 71/71、v1.0.2 最终 88/88（§13）。三个旧版 zip 均保留在 `tests/fixtures/baselines/` 作为 known-bad 回归证明；v1.0.2 在新增固定广告验收上 **`.btn-ad` 仍可见/可点、必须失败**且已实测失败（§6.4）。

## 1. 环境与命令

| 项目 | 值 |
| --- | --- |
| OS | Windows 11 Pro（Windows_NT 10.0.26200，arm64） |
| Node.js | v22.17.1（内置 `node:test`） |
| 浏览器 | Microsoft Edge 159.0.4402.78（Chromium），`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe` |
| QA 依赖（tests devDependencies） | playwright-core 1.66.1、jsdom 26.1.0、acorn 8.19.2、adm-zip 0.6.1 |
| 被测扩展 | `extension/` unpacked 加载（v1.0.3 源码）；交付物检查另行解压 `dist/BiliClean-v1.0.3.zip` 后加载 |
| 网络 | 确定性验收全程离线（Playwright `context.route` 应答夹具，断言无外部请求）；`selftest/live-*.mjs` 只读线上探针不参与 `npm test` |

最终执行（工作目录 `<workspace>/tests`）：

```powershell
npm install
npm test                         # run-all.mjs：unit 54 + e2e 42；TAP 写到 tests/artifacts/
# 单独执行：
npm run test:unit
npm run test:e2e
npm run test:selftest            # 仅 harness 自检（合成扩展，不计入产品验收）
npm run test:list
```

- 最终汇总（2026-12-27 17:30 左右）：`tests=96 pass=96 fail=0 skipped=0 cancelled=0 todo=0`。
- TAP：`tests/artifacts/last-run-unit.tap`（54/54）、`tests/artifacts/last-run-e2e.tap`（42/42）。
- 截图（v1.0.3 实际渲染，完整刷新）：`tests/artifacts/e2e/popup-light.png`、`popup-dark.png`、`popup-focus.png`（标题栏 `v1.0.3`）、`home-after.png`、`search-after.png`、`video-after.png`；`autofill-4col-after.png`（1280×800，补齐后）、`autofill-5col-after.png`（1440×800，补到 10）；新增旧版证据 `fixed-ad-v102-baseline.png`（v1.0.2 .btn-ad 可见状态）。另有探针截屏 `fixed-ad-probe-default.png` / `fixed-ad-probe-pageads-off.png`。
- 版本常量集中在 `tests/helpers/extension-files.mjs`：`EXPECTED_VERSION = '1.0.3'`、`EXPECTED_ZIP_NAME = 'BiliClean-v1.0.3.zip'`；static/popup/e2e/deliverables 全部引用它，popup 还额外断言页面显示当前版本号。
- E2E 用 Playwright `context.route` 在真实 `https://www.bilibili.com` / `https://search.bilibili.com` / `https://t.bilibili.com` 源下本地应答夹具（不是 host-resolver）：content_scripts 匹配、`chrome.storage`、service worker、`chrome.action` popup 都走真实 Chrome 扩展机制；未登录、未抓取登录态页面。

## 2. 被测构建与交付物快照（v1.0.3）

扩展源码（2026-12-27 17:22–17:25 落盘；SHA-256 前 16 位，括号内字节数）：

| 文件 | SHA-256 前缀 |
| --- | --- |
| `extension/manifest.json`（1516） | `467BD1C16AEE3634` |
| `extension/content/rules.js`（18358） | `911665014ED6AABF` |
| `extension/content/content.js`（33140） | `92BDD250425735A7`（与 v1.0.2 相同） |
| `extension/content/content.css`（1607） | `FA395C2515D572A5` |
| `extension/content/page-hook.js`（1142） | `A743F9BD100529DC`（未变） |
| `extension/background/service-worker.js`（4214） | `C0719143A9681E9D`（未变） |
| `extension/popup/popup.html`（6065） | `48E043637716C50B` |
| `extension/popup/popup.css`（11167） | `642293DE8C72290C` |
| `extension/popup/popup.js`（13051） | `CBC2EFA45A0487C5` |
| `extension/README.md`（5572） | `B63139C6E67E4967` |
| `docs/IMPLEMENTATION.md`（62224，builder 实现笔记） | `22BBAE7662E7E708` |

相对 v1.0.2 的实质变化：**只有 `extension/content/rules.js` 的业务逻辑变化** —— `PAGE_AD_SELECTORS` 新增 `.palette-button-wrap .fixed-card`（主修复，整块隐藏 FixedAdCard wrapper）与 `.palette-button-wrap .btn-ad`（scoped 防御 fallback）；`content/content.js` 未改（仍是 v1.0.2 首屏自动补齐状态机）；`content.css` 仅版本注释变化（规则未变）；版本号同步 manifest/rules.VERSION/popup html+js fallback/css 注释/扩展 README/IMPLEMENTATION 为 1.0.3。权限、设置、消息接口、其它规则均未改。

**交付 zip（v1.0.3 最终）**：

- `dist/BiliClean-v1.0.3.zip`：**52,464 字节、14 个 entry**，manifest 在 zip 根，正斜杠路径；SHA-256 **`7313cbf2fe0324d0dd6ef14ab665d0e29ea97ab3b9a2405709f3441b1505c01c`**（与 lead 提供、`dist/SHA256SUMS.txt` 一致）。
- zip 内 manifest 为 MV3、`version: 1.0.3`、名称 `BiliClean · 哔哩净化`；popup HTML 含 `v1.0.3`；`content/rules.js` 含 scoped 新选择器；全部引用文件/popup/icons 存在、非空。
- 交付测试已把 zip 解压到临时目录并用 Edge 159 `--load-extension` 实际加载：SW 可访问、首页夹具 `total 5（promoVideos 2 + banners 3）`、`.bili-header__banner` 计算 `display:none`。
- `dist/BiliClean-v1.0.0/` 是 lead 维护的用户 Chrome 当前 unpacked 安装目录（目录名保留旧名，内容已由 lead 原地同步到 1.0.3）；QA **未改动**它，也不把它当作版本断言对象。
- 根 `README.md` 17,637 字节（v1.0.3 更新记录/固定广告功能与限制/96 项结果）、`docs/AI-DEVELOPMENT.md` 13,162 字节（lead 维护）、`docs/IMPLEMENTATION.md` 62,224 字节（含 §12 v1.0.3）；QA 核对 README 的最终数字 96/96（54 + 42）与实际一致。`docs/screenshots/` 由 lead 从 QA 更新后的 v1.0.3 截图复制。
- 回归基线（QA 留存，仅测试用）：`tests/fixtures/baselines/BiliClean-v1.0.2.zip`（51,878 字节，SHA-256 `46ca50e8…f5eefd`，本轮新增）、`BiliClean-v1.0.1.zip`（47,440 字节，SHA-256 `0a63bf7e…351b0e`）、`BiliClean-v1.0.0.zip`（46,825 字节，SHA-256 `df467ca4…51818502`）。

## 3. 最终运行统计

| 套件 | tests | pass | fail | skipped | 组成 |
| --- | ---: | ---: | ---: | ---: | --- |
| unit（静态 + 夹具 + jsdom + 交付物） | 54 | 54 | 0 | 0 | fixtures 6、static 9、layout-fixtures 4、autofill-fixtures 6、**fixed-ad-fixtures 3**、core-pages 6、toggles 6、spa 4、popup 6、deliverables 4 |
| e2e（Edge 真实浏览器） | 42 | 42 | 0 | 0 | real-browser 8、popup 7、layout-regression 11、autofill 11、**fixed-ad 5** |
| **合计** | **96** | **96** | **0** | **0** | `npm test`：`tests=96 pass=96 fail=0 skipped=0` |

中间态：v1.0.3 zip / README 落盘前，unit 54 中 52 pass、2 skip（deliverables 的 zip 静态检查与解压加载），e2e 42/42 pass，合计 94 pass / 2 skip；zip 落盘后自动转 PASS，得到最终 96/96。最终日志以 `tests/artifacts/last-run-*.tap` 为准。

## 4. 验收覆盖矩阵（对应 PROJECT_BRIEF 验收标准）

| # | 验收标准 | 覆盖用例（节选） | 结果 |
| --- | --- | --- | --- |
| 1 | 静态：MV3、权限最小、引用文件存在、无远程脚本/上报/eval、Chromium 可加载 | `unit/static.test.mjs`（9 条，manifest.version=1.0.3）：仅 `storage` 权限、content_scripts 限 bilibili 域、document_start、popup/图标/SW 引用存在、无外链资源与 CSP 违规、acorn 全量 AST 扫描无 fetch·XHR·WebSocket·beacon·eval·new Function·远程 import；`unit/fixed-ad-fixtures.test.mjs` 静态检查新选择器夹具；`e2e` 加载检查（manifest.version 断言 1.0.3） | 通过 |
| 2 | 真实结构脱敏夹具：首页信息流、搜索、视频、动态；广告隐藏、词含“广告/推广/赞助”的普通卡保留、嵌套不重复计数、整格隐藏 | `unit/fixtures.test.mjs`（6）、`unit/core-pages.test.mjs`（6：默认计数 home 5 / search 6 / video 6，嵌套 outermost 去重，动态、未知布局 fail-open，站外不注入）、`e2e/real-browser.test.mjs` 对应真实几何场景 | 通过 |
| 3 | 动态/SPA：延迟插入、pushState/popstate、Vue 重渲染、开关实时恢复 | `unit/spa.test.mjs`（4）、`unit/toggles.test.mjs`（6）；`e2e` pushState→video / popstate→home / replaceState、延迟插入/移除、整 grid 重渲染 | 通过 |
| 4 | 正确性：计数一致、跨开关、总开关回原样、重复注入不双计 | `unit/toggles.test.mjs`、`unit/spa.test.mjs` 重复注入、`unit/popup.test.mjs`、`e2e/popup.test.mjs`；status `total == Σ byCategory`；自动补齐后 GET_STATUS 断言新广告被隐藏且只计一次（total 4 = promoVideos 3 + banners 1）；固定广告夹具 pageAds=2 = 外层 `.fixed-card` 根 + portal `.palette-button-adcard` 根（内部 btn-ad/pop-ad 不单独计），pageAds/master off 0 → on 2 | 通过 |
| 5 | 真实浏览器冒烟：unpacked 加载、本地夹具、content script 真加载、打开 popup、界面与持久化 | `e2e/real-browser.test.mjs`（8）、`e2e/popup.test.mjs`（7）：真实 `chrome.action.openPopup` + CDP attach、真实鼠标/键盘、深浅色、内容宽 340（headless 视口 370）、分类计数可见、非 B 站/不可达提示、BILICLEAN_COUNT 实时刷新、角标、同 profile 重启持久化 | 通过 |
| 6 | 文档与打包：README 安装/使用/范围/隐私/测试；zip 可解压加载；QA 报告 | `unit/deliverables.test.mjs`（4）：README 内容、QA 报告/实现笔记、**1.0.3** zip 完整性与 manifest.version=1.0.3、解压 zip 用 Edge 加载并隐藏首页 5 个目标 | 通过 |
| 7 | v1.0.1 布局回归：混合直接子项隐藏轮播后同行对齐/gap 一致/无溢出；多宽度列数；banners 关恢复原布局；分段 hydrate 仍对齐；旧 v1.0.0 必失败 | `unit/layout-fixtures.test.mjs`（4）；`e2e/layout-regression.test.mjs`（11）；在 v1.0.3 上仍全部通过 | 通过 |
| 8 | **v1.0.2 首屏自动补齐**：6 卡→≥8（4列×2）、5列→10；scrollY 保持 0；anchor 恢复；达标即停；开关/路径门控；无 anchor/加载失败冷却停止；换一换再次补齐；旧 v1.0.1 6 卡不补必失败；计数/旧回归不冲突 | `unit/autofill-fixtures.test.mjs`（6）、`e2e/autofill.test.mjs`（11）；在 v1.0.3 上仍全部通过 | 通过 |
| 9 | **v1.0.3 首页右侧固定游戏广告图标**：隐藏 `.palette-button-wrap .fixed-card` 整块（含 `.btn-ad` 38×38、`.line`、pop-ad）与旧 portal `.palette-button-adcard`；不占位、无命中点、点击不打开广告；watchlater/flexible-roll/feed-roll 正常保留；pageAds off/master off 全恢复、再开隐藏；scope 外普通 `.btn-ad`/`.fixed-card` 不误伤；旧 v1.0.2 该图标仍可见可点（必失败） | `unit/fixed-ad-fixtures.test.mjs`（3）、`e2e/fixed-ad.test.mjs`（5） | **通过（新验收 + known-bad 证明）** |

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
- 同理 `e2e/layout-regression.test.mjs` 的 v1.0.0 baseline proof 仍在 v1.0.3 上必须失败（1280 第 2 行差 22px、1440 差 40px）并已通过该 proof；v1.0.1 的 11 条布局回归在 v1.0.3 上全部通过。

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
- 真实验收边界：QA 未在线上抓到“三国志 王道天下”真实广告投放状态，也不能保证所有登录态/实验组；修复依赖当前类名/层级（见 §10）。真实 `.btn-ad` 在 live 未登录快照中不存在，因此以真实结构夹具 + v1.0.2 已知缺陷基线 + builder live 注入为组合证据。

## 7. 其它功能的行为证据（v1.0.3 全量回归，真实 Edge）

- **首页广告/横幅**：默认 5（promoVideos 2 + banners 3）；`.bili-header__banner` 隐藏、nav/logo/搜索框保留；header 收起为 nav 高度 60、`#main-content` 紧贴；8 个普通 feed-card 可见、2 个广告 feed-card 隐藏但仍在 DOM；4 个 `.bili-live-card` 保留；无横向溢出（`e2e/real-browser.test.mjs`）。
- **搜索**：默认 6（promoVideos 4 + courseCards 2）；12 个 `.col_3` 格中可见 6 个（5+1），4 个广告格与 2 个 `/cheese/play/` 课程格整格隐藏且未 remove；关键词标题普通卡保留；无溢出。
- **视频页**：默认 6 pageAds；brief 的 12 个广告选择器全部无可见元素（含嵌套 `.slide-gg`、`.ad-floor-cover`）；`#bilibili-player` 真实渲染框 >500×250，标题/简介/4 条推荐可见；含 cheese 链接或标题含“广告”的普通推荐保留；右栏/评论区无残留大空白。
- **SPA / hydrate / 重渲染**：pushState→video、popstate→home、replaceState 都正确；延迟插入广告格计数 6→7、移除 7→6；整 grid/整 `#app` 重建后仍正确；重复注入不双计；动态页普通项保留、明确广告徽标的内嵌卡隐藏并计 promoVideos=1（brief 允许保守，断言接受一致的未处理状态）。
- **v1.0.1 布局回归**：1280/1366/1399（4 列）与 1400/1440/1600（5 列）混合直接子项同行 top 一致、`margin-top:0`、行 gap 20px、无横向溢出；banners 关与无扩展基线逐项一致；分段 hydrate（含无任何 `.feed-card` 的整树重渲染）仍对齐；全部 11 条在 v1.0.3 继续通过。
- **popup 真实界面**：标题栏 `v1.0.3`；状态“已清理 5 处推广”、分类行可见（推广视频 2 / 首页横幅 3 / 页面广告 0 / 搜索课程 0）；body/`#app` 340px（headless 视口 370×514 因滚动条/可用高度）；5 个 `role=switch` checkbox 有可访问名称；Tab 逐项 outline 3px solid；Space 切 promoVideos → storage false、文案“已清理 3 处推广”；深浅色实测背景/文字变化；鼠标切分类/总开关、重开读取持久化、总开关“已暂停清理…”与计数全 0 均通过。截图已刷新为 v1.0.3。
- **持久化 / 通知 / 角标**：banners=false 后同 profile 完全重启 Edge 设置仍在、首页隐藏状态正确；页面插入/移除广告时已打开 popup 实时从 6→7→6（BILICLEAN_COUNT）；直接改 `chrome.storage.sync` 即时生效；角标 5→空→5。
- **不可达/非 B 站**：挂起请求的 B 站新 tab（无 content script）→ popup 含“刷新”的提示；非 B 站页面 → 含“打开哔哩哔哩网页后生效”的提示且开关仍可写入 storage。
- **错误/噪声**：所有 jsdom 用例 page.error/console.error 为空；E2E 每页 pageerror/console.error 为空；E2E 请求日志无夹具外 http(s)/ws 请求、无 404。

## 8. 缺陷与复验记录

| 编号 | 版本 / 严重度 | 现象与复现 | 原因与修复 | 复验 |
| --- | --- | --- | --- | --- |
| **QA-D06** | **v1.0.3 / 中（用户可见的广告漏网，可点击打开广告页）** | 用户截图：首页右侧“换一换”下/刷新按钮上约 38–40px 小方形游戏广告（“三国志 王道天下”），点击打开广告页。复现：`node --test --test-concurrency=1 --test-name-pattern="regression proof" e2e/fixed-ad.test.mjs`（v1.0.2 baseline）；`node selftest/probe-fixed-ad.mjs`。v1.0.2 同一真实结构夹具：`.palette-button-adcard` 大卡已隐藏，但 `.fixed-card` / `.btn-ad` 38×38 仍可见、可命中，点击触发 `window.open` 1 次 | B 站 `FixedAdCard` 关闭/频次受限态根节点 `.fixed-card.is-bottom` 渲染 `.btn-ad`（点击 `window.open(jump_url)`）+`.line`；v1.0.2 的 `PAGE_AD_SELECTORS` 只有 `.palette-button-adcard`，没覆盖 `.btn-ad`/wrapper。v1.0.3 在 rules.js 新增 scoped `.palette-button-wrap .fixed-card`（整块隐藏，连同 btn-ad/line/pop-ad/空壳，不占位）与 `.palette-button-wrap .btn-ad`（fallback）；保留旧 `.palette-button-adcard` 与透明 `.adcard` portal；没有 JS/CSS 逻辑改动 | **已修复并复验**：新增 3 条 unit + 5 条 e2e 全 PASS。默认 hidden 根恰 2=#qa-fixed-card + portal adcard，pageAds 2；fixed-card display:none/rect0，btn-ad/img/line/pop-ad 全不可见，全视口无命中；watchlater/flexible-roll/feed-roll 与 palette 外普通 `.btn-ad`/`.fixed-card` 可见可点；pageAds off/master off 完整恢复（btn-ad 38×38，点击真实 icon 触发 window.open 1 次），再开隐藏且同一坐标再点不打开；scope 外不误伤；v1.0.2 baseline 旧版可见/命中/可点（必须失败）。全量 96/96 通过；v1.0.2 的 QA-D05/88 条及更早回归全部保留通过 |
| **QA-D05** | **v1.0.2 / 中（用户可见的功能缺口）** | 用户反馈：使用插件后首页刚打开、未滚动时只显示 6 个普通视频；期望 4×2=8。复现：`node --test --test-concurrency=1 --test-name-pattern="regression proof" e2e/autofill.test.mjs`（v1.0.1 baseline 6 卡；或 `node selftest/probe-autofill.mjs --baseline --width 1280 --wait 2600`）。`autofill-4col` 初始 8 槽含 2 明确广告徽标，扩展隐藏后 visible=6，v1.0.1 等 2.6s 仍 6、batches=0、scrollEvents=0 | v1.0.1 只做隐藏，没有首屏补齐；B 站懒加载只在 anchor 进视口 + scroll 事件时加载，用户未滚动就不会多出卡。v1.0.2 在 content.js 新增状态机：首页路径 + enabled + feed-fixed + 隐藏 swipe 时按 computed 列数×2 计算 target；不足则把直接子 anchor 临时 relative+transform 移入视口（opacity 0/pointer-events none/z-index -1）、0/250ms 派发 scroll，约 700ms settle、最多 3 次尝试（间隔 800/1200ms）、达标/条件失效立即取消并恢复 anchor inline style、skeleton 时延长 settle；状态 key 含卡片元素身份+标题/href 签名以响应换一换/重渲染 | **已修复并复验**：新增 6 条 unit + 11 条 e2e 全 PASS；4列 6→8、5列 8→10；scrollY/maxScrollY 始终 0；anchor 恢复；batches 恰 1 后不再增长；banners/master/足够/非首页/SPA 路由均不补、重开后能补；noanchor/stall 冷却停止；换一换再次补齐；旧 v1.0.1 baseline 6 卡不补必失败。v1.0.2 全量 88/88 通过；v1.0.3 回归仍通过 |
| QA-D04 | v1.0.1 / 中-高（用户可见布局缺陷，首次加载偶发） | 首次打开首页，隐藏推荐轮播后第二排错位（1280 3+1 差 22px、1440 4+1 差 40px；用户截图 2+2）；刷新几次可恢复。复现：`e2e/layout-regression.test.mjs` 的 v1.0.0 proof | B 站 `.container.is-version8` 直接子项 nth-of-type 留 40/22/24px margin-top；hydrate 后为 feed-card/bili-feed-card/bili-video-card/load-more-anchor 混合；v1.0.0 补偿只对 `> .feed-card` 且要求直接 feed-card 存在。v1.0.1 改 `> *{margin-top:0!important}`，swipe 位于 is-version8 时无条件 feed-fixed | 已修复；v1.0.3 上 11 条布局回归 + v1.0.0 known-bad proof 仍通过 |
| QA-D01 | v1.0.0 / 中（需求缺口） | 无 content script 的 B 站 tab 只显示“打开哔哩哔哩网页后生效”，无刷新提示。复现：`--test-name-pattern="content script is unreachable" unit/popup.test.mjs`、`--test-name-pattern="no reachable content script" e2e/popup.test.mjs` | 仅 storage 权限下 `tab.url` 不返回，失败一律归 unsupported。builder 改为组合提示“打开哔哩哔哩网页后生效；若已打开 B 站页面，请刷新后重试”，不加权限 | 已修复；v1.0.3 回归通过 |
| QA-D02 | v1.0.0 / 低（潜在错误被吞） | content.js 的 `isRelevantAttributeTarget()` 引用未定义 `CARD_ROOT_SELECTOR`，每次属性变化抛 ReferenceError 被 catch 后 return true，退化为全量重扫 | rules.js 导出 `CARD_ROOT_SELECTOR`，content.js 改用 `Rules.CARD_ROOT_SELECTOR` | 已修复；v1.0.3 回归/静态检查通过 |
| QA-D03 | v1.0.0 / 中（需求缺口） | 真实 popup 初始只有总数，无四分类计数行；DOM 有但隐藏于初始 `hidden` 的 `#stats-list` | render 误对 stat 映射对象 `dom.stats` 设 hidden；builder 改对 `dom.statsList` 设置。QA 新增可见性断言 | 已修复；v1.0.3 popup 截图与断言通过 |
| — | 测试工具自身问题（非产品） | jsdom mock 只调用第一个应答的 runtime 监听者；E2E 慢 tab route 挂起位置；badge 空串轮询；deliverables 的 adm-zip entry API；list-tests 漏参数化用例 | 均已修正并复跑 | — |

## 9. 交付物验收结果（v1.0.3，全部 PASS）

1. **`README.md`** — PASS。17,637 字节，v1.0.3 更新记录/固定广告修复与限制/安装升级说明/`BiliClean-v1.0.3.zip` 链接/最终 96 项数据与实测一致（96/96 = 54 unit + 42 e2e）；README 写明用户当前 `dist/BiliClean-v1.0.0/` 安装目录的升级方法。
2. **`dist/BiliClean-v1.0.3.zip`** — PASS（2 条）：52,464 字节、14 entries、manifest 在根且 `version: 1.0.3`；全部 manifest 引用文件/popup/icons 存在非空；SHA-256 `7313cbf2fe0324d0dd6ef14ab665d0e29ea97ab3b9a2405709f3441b1505c01c` 与 lead 和 `SHA256SUMS.txt` 一致；解压到临时目录后 Edge 以 `--load-extension` 加载：SW 正常、首页夹具 total 5、banner 计算 display none。
3. **`docs/IMPLEMENTATION.md`** — 62,224 字节，已含 v1.0.3 固定广告三态/新选择器/计数/已知限制（§12）与 v1.0.2 自动补齐设计；存在性/非空检查 PASS。
4. **`docs/QA-REPORT.md`** — 本文件（v1.0.3 重写）；存在性与必需章节检查 PASS。
5. **最终 `npm test`** — PASS：`tests=96 pass=96 fail=0 skipped=0`（unit 54、e2e 42）。
6. **未由 QA 修改**：`extension/`、根 `README.md`、`dist/`、`docs/AI-DEVELOPMENT.md` 均由 lead/builder 落盘；QA 只在 `tests/` 与 `docs/QA-REPORT.md` 写入。`docs/screenshots/` 由 lead 从 QA 刷新后的 v1.0.3 截图复制。

## 10. 残余风险与已知限制

- **固定广告修复依赖 B 站当前类名与 palette 上下文**：新规则只匹配 `.palette-button-wrap` 后代中的 `.fixed-card` / `.btn-ad`。若 B 站把 `FixedAdCard` 移出 palette wrap、改类名或改组件结构，图标可能再次漏网；反之，若未来 palette wrap 内出现非广告的 `.fixed-card`/`.btn-ad`，也会被保守隐藏（当前该组件只属于 FixedAdCard）。没有按游戏名称/文案匹配，不做全站 `.fixed-card`/`.btn-ad` 扫描。`.palette-button-wrap .btn-ad` 独立 fallback 在实际夹具中嵌套于 `.fixed-card`，QA 未单独构造无 fixed-card 父级的孤立 `.btn-ad` 夹具（builder 自述 jsdom 覆盖 loose btn-ad）；主修复路径已通过。
- **真实“三国志 王道天下”图标并非 QA live 复现**：2026-12-26/27 的未登录 live 快照处于没有 `.btn-ad` 的频次状态（只有 `.fixed-card.is-bottom` 空壳/隐 pop-ad）；用户截图是出现 `.btn-ad` 的状态。QA 用真实结构夹具（同时放入三态节点）+ v1.0.2 已知缺陷基线 + builder 自述 live 注入验证；没有拿到真实游戏投放时该图标的 live 截图/点击证据。不同登录态、广告投放频率或实验组可能有别种 DOM/隐藏方式。
- **固定广告夹具边界**：为覆盖三态，夹具在同一个 `.fixed-card` 内同时放 `.btn-ad`、`.line`、`.palette-button-adcard.pop-ad`，并同时放 portal 大卡；实际站点按条件渲染/切换。因此本套件验证的是每个状态的可见性、命中、点击与开关恢复，不验证真实状态切换动画/时序；CSS 尺寸来自公开首页 CSS，不保证真实线上全部祖先样式/阴影/像素级一致。测试的 `window.open` 被页面 stub 记录，不验证真实广告跳转域名可达性。
- **线上 6 卡场景并非 QA live 复现**：用户报告的 6 卡依赖登录态广告数/首屏 DOM；lead 未登录 live 是 25 可见卡，QA 未独立抓取到 6 卡线上状态。v1.0.2 验收是在离线、真实结构假定的 `autofill-4col`（8 槽含 2 广告）上证明“不足→补齐”；真实线上若广告数/包装不同，触发前提（feed-fixed + hidden swipe）与可见计数仍应生效，但需要真实站点抽样回归。Builder 自述 live 首页 loadedVisible=18≥target 未触发补齐、多宽度/reload 皆正常；属 builder 自述，非 QA 独立证据。
- **自动补齐夹具的模拟边界**：加载器是本地 30ms append、3 个固定批次（batch1=2 正常+1 广告、batch2/3=4 正常）；只为“anchor 在视口 + scroll 事件”的 B 站式懒加载建模，不代表真实 API/网络延迟、skeleton 数量、其它懒加载触发（IntersectionObserver/分页等）。真实站点若改懒加载事件或 anchor 结构，可能不生效（fail-open，不破坏页面，但用户补齐需求会落空）；需 live 验证/更新夹具。
- **时序与 UI 观察**：settle 700ms / skeleton 2500ms / 3 次尝试×2 scroll / 重试 800/1200ms 是 builder 自定口径；QA 验收按此写死观察窗口（stall 等约 16s、稳定 2.5s）。线上 CPU 慢/主线程阻塞/浏览器节流可能使实际出现时间更晚，不属本套件证明范围。临时 anchor 样式期间（≤500ms/次）anchor 视觉透明、被移入视口，用户或屏幕阅读器可能短暂看不到/感知不到 anchor；未做无障碍/闪烁像素验证，但 scrollY、滚动条、布局位置保持不变（anchor 仅 relative transform，relative 不改变流布局）。
- **线上其它行为（同前版）**：真实 B 站 DOM 层级/类名/实验组可能变；unlogged live 1440 与 1280 hydrated DOM 不同；`layout-5col` 是覆盖真实 5 列规则构造的混合序列，不是某一时刻线上逐节点快照；布局补偿只验证夹具几何（`.container.is-version8`/nth 规则），真实 sticky header/滚动后 header 等未 live 全验证。搜索 `.activity-card` cheese 推荐不隐藏（brief 允许保守）；直播推荐保留；动态徽标卡当前隐藏计 1（保守也允许）；视频未真实播放；只实测 Edge 159 Chromium/Windows arm64，其他 Chrome 版本、macOS/Linux、Firefox/移动端未测（后两者非目标）；`chrome.storage.sync` 只验证同机同 profile 完全重启后持久化，未登录同步账号/跨设备未验证；性能/长时间 soak/内存未量化；popup headless 视口 370×514 且可滚动（内容 340px），真实屏幕/字体差异未像素回归；content_scripts 匹配含 http/https 的 bilibili 域名、无 host_permissions/tabs、仅 storage 权限。
- **自动补齐依赖可见/已加载检测**：title 空或缺少 `.bili-video-card__info--tit` 的简化卡可能被当作 skeleton/占位而不计入 target；真实 B 站若改标题类名需更新。skeleton 场景只在 builder 自述/代码中，未见独立夹具专门覆盖；本套件用有标题的已加载卡。
- **用户 Chrome 安装目录**：`dist/BiliClean-v1.0.0/` 目录名旧（v1.0.0）但内容已由 lead 同步 v1.0.3；QA 未改动、不删除。若用户从目录直接加载需要按 README 在 chrome://extensions 重新加载并刷新 B 站页面；不同浏览器缓存/旧 content script 可能仍显示旧版本（popup 标题应显示 v1.0.3）。

## 11. 证据索引（v1.0.3）

- 说明与运行方式：`tests/README.md`
- 测试：`tests/unit/*.test.mjs`（54 条：fixtures 6、static 9、layout-fixtures 4、autofill-fixtures 6、fixed-ad-fixtures 3、core-pages 6、toggles 6、spa 4、popup 6、deliverables 4）；`tests/e2e/*.test.mjs`（42：real-browser 8、popup 7、layout-regression 11、autofill 11、fixed-ad 5）；`tests/selftest/` 3 条 harness 自检不计产品通过
- v1.0.3 固定游戏广告图标夹具：`tests/fixtures/fixed-ad.html`、`fixed-ad.css`、`fixed-ad.js`；测试 `tests/e2e/fixed-ad.test.mjs`、`tests/unit/fixed-ad-fixtures.test.mjs`；探针 `tests/selftest/probe-fixed-ad.mjs`（非验收断言）
- v1.0.2 首屏补齐夹具：`tests/fixtures/autofill-{4col,5col,short-4col,4col-noanchor}.html`、`autofill.js`、`autofill.css`；测试 `tests/e2e/autofill.test.mjs`、`tests/unit/autofill-fixtures.test.mjs`；生成/探针 `tests/selftest/generate-autofill-fixtures.mjs`、`probe-autofill.mjs`
- 布局夹具（v1.0.1）：`tests/fixtures/layout-{4col,5col,hydrate}.html`、`layout-bilibili.css`、`BILIBILI-LIVE-EVIDENCE.md`、`tests/helpers/layout.mjs`；夹具 URL 路由在 `tests/helpers/e2e-harness.mjs`（`?qa-autofill=…`、`?qa-fixed-ad=1` 及 css/js）
- Known-bad 基线：`tests/fixtures/baselines/BiliClean-v1.0.2.zip`（SHA-256 `46ca50e8…f5eefd`，本轮新增）、`BiliClean-v1.0.1.zip`（SHA-256 `0a63bf7e…351b0e`）、`BiliClean-v1.0.0.zip`（SHA-256 `df467ca4…51818502`）
- TAP：`tests/artifacts/last-run-unit.tap`、`tests/artifacts/last-run-e2e.tap`
- 截图：`tests/artifacts/e2e/popup-light.png`、`popup-dark.png`、`popup-focus.png`（v1.0.3）、`home-after.png`、`search-after.png`、`video-after.png`、`autofill-4col-after.png`、`autofill-5col-after.png`、`fixed-ad-v102-baseline.png`（v1.0.2 .btn-ad 可见证据）；探针截图 `fixed-ad-probe-default.png`、`fixed-ad-probe-pageads-off.png`；线上取材 `live-*.png`、`tests/artifacts/live-home.{html,css}`
- 探针（非验收断言）：`tests/selftest/probe-fixed-ad.mjs`、`probe-autofill.mjs`、`live-home-probe.mjs`、`probe-layout.mjs`、`probe-real.mjs`、`probe-keyboard.mjs` 等

## 12. 验收命令与复跑提示

```powershell
cd tests
npm test                          # 全套 unit 54 + e2e 42 = 96；TAP 见 artifacts/last-run-*.tap
npm run test:unit -- --test-name-pattern="fixed-ad"   # 或单独：
node --test --test-concurrency=1 e2e/fixed-ad.test.mjs
node --test --test-concurrency=1 unit/fixed-ad-fixtures.test.mjs
node --test --test-concurrency=1 e2e/autofill.test.mjs
node --test --test-concurrency=1 e2e/layout-regression.test.mjs
node --test --test-concurrency=1 unit/autofill-fixtures.test.mjs
node selftest/probe-fixed-ad.mjs                         # v1.0.3 源码手工探针（默认/pageAds off 切换）
node selftest/probe-autofill.mjs --baseline --width 1280 --wait 2600   # 旧 v1.0.1 6 卡不补的手工证据
```

若 `dist/BiliClean-v1.0.3.zip` 不在，`npm test` 的 deliverables 两条会 SKIP 并打印 `dist/BiliClean-v1.0.3.zip not delivered yet`（不能算 PASS）；重新落盘后再次 `npm test` 即会解压加载校验。版本升级时同时改 `tests/helpers/extension-files.mjs` 的 `EXPECTED_VERSION` / `EXPECTED_ZIP_NAME`。

## 13. 历史验收摘要

- **v1.0.2**（2026-12-27，88/88 = unit 51 + e2e 37）：新增首页首屏自动补齐，修复 QA-D05（6 卡不补 → 4列8、5列10；不滚动、anchor 复原、冷却、换一换等）；新增 6 unit autofill-fixtures + 11 e2e autofill。zip 51,878 bytes，SHA-256 `46ca50e8…f5eefd`；源码快照 manifest `5D988130…`、rules `A0128446…`、content.js `92BDD250…`、content.css `9906D3A0…`、popup.html `D9E16E09…`。v1.0.2 zip 保留在 `tests/fixtures/baselines/BiliClean-v1.0.2.zip`；在本轮固定广告验收上 `.btn-ad` 仍可见可点必失败（§6.4），旧 88 条在 v1.0.3 上全部保留通过。
- **v1.0.1**（2026-12-26，71/71 = unit 45 + e2e 26）：修复 QA-D04 首页 feed 混排布局错位，新增 15 条布局回归（4 个 unit + 11 个 e2e）；zip 47,440 bytes，SHA-256 `0a63bf7e…351b0e`；源码快照 manifest `8F414574…`、content.js `F70092FD…`、content.css `017A9C43…`、rules `B76F4C75…`。v1.0.1 zip 保留在 `tests/fixtures/baselines/BiliClean-v1.0.1.zip`，在 v1.0.2 首屏补齐验收上 6 卡不补失败（§5.4）；旧 71 条在 v1.0.3 上全部保留通过。
- **v1.0.0**（2026-12-26，56/56 = unit 41 + e2e 15）：首个交付；zip 46,825 bytes，SHA-256 `df467ca4…51818502`；修复过 QA-D01/D02/D03；在 v1.0.1 布局回归上失败（QA-D04）作为已知坏包证明。旧源码哈希快照保留于 `tests/fixtures/baselines/BiliClean-v1.0.0.zip`。
- 每个版本的最终 zip 都以 `extension/` 同快照源码为准；最新快照/交付请看 §2 与 §9。
