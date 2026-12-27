# BiliClean · 哔哩净化 — QA 验收报告（v1.0.1）

- **日期**：2026-12-26（Asia/Singapore，UTC+8）
- **验收角色**：独立 QA（仅写 `tests/` 与 `docs/QA-REPORT.md`；未修改 `extension/`、`README.md`、`dist/`、`PROJECT_BRIEF.md`）
- **被测版本**：BiliClean **v1.0.1**（`extension/manifest.json` 的 `version`）
- **最终结论**：**通过 —— 最终全量 71/71 用例通过（fail 0、skip 0）**。unit 45/45（静态 + 夹具自检 + jsdom 黑盒 + 布局夹具自检 + 交付物）、e2e 26/26（Edge 159 真实 unpacked 扩展、真实 action popup、v1.0.1 布局回归 11 条）。v1.0.1 zip 已解压并由 Edge 实际加载验证。
- **历史**：v1.0.0 交付验收为 56/56 通过（§11）；v1.0.0 的已知坏包仍保留在 `tests/fixtures/baselines/`，在新布局回归上**必须失败**且确实失败（§5、§7 QA-D04）。
- **本轮修复的缺陷**：首页首次加载在隐藏推荐轮播后，hydrate 混合直接子项导致同一行卡片顶部错位（1280px 3+1 差 22px；1440px 4+1 差 40px），见 §5 与 QA-D04。

## 1. 环境与命令

| 项目 | 值 |
| --- | --- |
| OS | Windows 11 Pro（Windows_NT 10.0.26200，arm64） |
| Node.js | v22.17.1（内置 `node:test`） |
| 浏览器 | Microsoft Edge 159.0.4402.78（Chromium），`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe` |
| QA 依赖（tests devDependencies） | playwright-core 1.66.1、jsdom 26.1.0、acorn 8.19.2、adm-zip 0.6.1 |
| 被测扩展 | `extension/` unpacked 加载（v1.0.1 源码）；交付物检查另行解压 `dist/BiliClean-v1.0.1.zip` 后加载 |
| 网络 | 确定性验收全程离线（Playwright `context.route` 应答夹具，断言无外部请求）；仅有取材用只读 live 探针（不参与 npm test，见 §5.4） |

最终执行（工作目录 `<workspace>/tests`）：

```powershell
npm install
npm test                         # run-all.mjs：unit 45 + e2e 26；TAP 写到 tests/artifacts/
# 单独执行：
npm run test:unit
npm run test:e2e
npm run test:selftest            # 仅 harness 自检（合成扩展，不计入产品验收）
npm run test:list
```

- 最终汇总：`tests=71 pass=71 fail=0 skipped=0 cancelled=0 todo=0`（2026-12-26 15:36 左右）。
- TAP：`tests/artifacts/last-run-unit.tap`（45/45）、`tests/artifacts/last-run-e2e.tap`（26/26）。
- 截图（v1.0.1 实际渲染）：`tests/artifacts/e2e/home-after.png`、`search-after.png`、`video-after.png`、`popup-light.png`、`popup-dark.png`、`popup-focus.png`（popup 截图已刷新为 v1.0.1，标题栏显示 `v1.0.1`）。
- 说明：E2E 用 Playwright 路由在真实 `https://www.bilibili.com` / `https://search.bilibili.com` / `https://t.bilibili.com` 源下本地应答夹具（不是 host-resolver）；content_scripts 匹配、`chrome.storage`、service worker、`chrome.action` popup 都走真实 Chrome 扩展机制。未登录、未抓取登录态页面。

## 2. 被测构建与交付物快照（v1.0.1）

扩展源码（2026-12-26 15:30 左右 v1.0.1 落盘；SHA-256 前 16 位，括号内为字节数）：

| 文件 | SHA-256 前缀 |
| --- | --- |
| `extension/manifest.json`（1516） | `8F41457466E98C32` |
| `extension/content/rules.js`（17898） | `B76F4C75A380AC5B` |
| `extension/content/content.js`（17835） | `F70092FD4A39245C` |
| `extension/content/content.css`（1607） | `017A9C43AA9B2D6B` |
| `extension/content/page-hook.js`（1142） | `A743F9BD100529DC` |
| `extension/background/service-worker.js`（4214） | `C0719143A9681E9D` |
| `extension/popup/popup.html`（6065） | `9814722785F328C9` |
| `extension/popup/popup.css`（11167） | `BE8AA424604B724B` |
| `extension/popup/popup.js`（13051） | `EE1FD89762640699` |
| `extension/README.md`（3416） | `4115E04A635CB923` |

相对 v1.0.0 的实质文件变化：`manifest.json`（1.0.1）、`content/rules.js`（VERSION 1.0.1）、`content/content.js`（feed-fixed 无条件标记 `.container.is-version8`）、`content/content.css`（`> *` 取代 `> .feed-card`）、`popup/popup.html`（静态 v1.0.1）、`popup/popup.js`（fallback 1.0.1）、`extension/README.md`。`docs/IMPLEMENTATION.md` 37,582 字节已同步。

**交付 zip（v1.0.1 最终）**：

- `dist/BiliClean-v1.0.1.zip`：**47,440 字节、14 个 entry**，manifest 在 zip 根，正斜杠路径；SHA-256 **`0a63bf7e811c314ee2e49c55aa14929b04239df06aeb48cb543535b7af351b0e`**（与 lead 提供一致）。
- zip 内 manifest 为 MV3、`version: 1.0.1`、名称 `BiliClean · 哔哩净化`；9 个源码/清单文件与 popup/icons 全部存在、非空；`popup/popup.html` 含 v1.0.1。
- 交付测试已把 zip 解压到临时目录并用 Edge 159 `--load-extension` 实际加载：SW 可访问、首页夹具 `total 5（promoVideos 2 + banners 3）`、`.bili-header__banner` 计算 `display:none`。（完整应用加载走同一 zip 的逻辑等价源码在 `extension/` 的全部 E2E。）
- `dist/BiliClean-v1.0.0/` 是 lead 维护的用户当前 unpacked 安装目录（内容已原地升到 1.0.1，目录名保留旧名）。QA **未改动**它，也不把它当作版本断言对象；deliverables 只按 `EXPECTED_ZIP_NAME = BiliClean-v1.0.1.zip` 取包。旧 `dist/BiliClean-v1.0.0.zip` 已不在 dist；QA 在测试目录保留了同哈希的 known-bad 基线（见 §5）。
- 根 `README.md` 13,629 字节（已升 v1.0.1，更新记录/zip 链接/升级说明/71 项结果），`docs/IMPLEMENTATION.md` 37,582 字节，均由 lead / builder 提供；QA 的 deliverable 检查已通过。

## 3. 最终运行统计

| 套件 | tests | pass | fail | skipped | 组成 |
| --- | ---: | ---: | ---: | ---: | --- |
| unit（静态 + 夹具 + jsdom + 交付物） | 45 | 45 | 0 | 0 | fixtures 6、static 9、layout-fixtures 4、core-pages 6、toggles 6、spa 4、popup 6、deliverables 4 |
| e2e（Edge 真实浏览器） | 26 | 26 | 0 | 0 | real-browser 8、popup 7、**layout-regression 11** |
| **合计** | **71** | **71** | **0** | **0** | `npm test` 汇总 `tests=71 pass=71 fail=0 skipped=0` |

中间态：在 v1.0.1 zip 落盘前曾得到 unit 45 中 43 pass / 2 skip（deliverables 的 zip 静态检查与解压加载），e2e 26/26 pass；zip 落盘后自动转 PASS 并得到上面的 71/71。最终日志以 `tests/artifacts/last-run-*.tap` 为准。

## 4. 验收覆盖矩阵（对应 PROJECT_BRIEF 验收标准）

| # | 验收标准 | 覆盖用例（节选） | 结果 |
| --- | --- | --- | --- |
| 1 | 静态：MV3、权限最小、引用文件存在、无远程脚本/上报/eval、Chromium 可加载 | `unit/static.test.mjs`（9 条，manifest.version 断言 1.0.1）：仅 `storage` 权限、content_scripts 限 bilibili 域、document_start、popup/图标/SW 引用存在、无外链资源与 CSP 违规、acorn 全量 AST 扫描无 fetch·XHR·WebSocket·beacon·eval·new Function·远程 import；`e2e` 加载检查 | 通过 |
| 2 | 真实结构脱敏夹具：首页信息流、搜索、视频、动态；广告隐藏、词含“广告/推广/赞助”的普通卡保留、嵌套不重复计数、整格隐藏 | `unit/fixtures.test.mjs`（6）、`unit/core-pages.test.mjs`（6：默认计数 home 5 / search 6 / video 6，嵌套 outermost 去重，动态、未知布局 fail-open，站外不注入）、`e2e/real-browser.test.mjs` 对应真实几何场景 | 通过 |
| 3 | 动态/SPA：延迟插入、pushState/popstate、Vue 重渲染、开关实时恢复 | `unit/spa.test.mjs`（4）、`unit/toggles.test.mjs`（6）；`e2e` pushState→video / popstate→home / replaceState、延迟插入/移除、整 grid 重渲染 | 通过 |
| 4 | 正确性：计数一致、跨开关、总开关回原样、重复注入不双计 | `unit/toggles.test.mjs`、`unit/spa.test.mjs` 重复注入、`unit/popup.test.mjs`、`e2e/popup.test.mjs`（storage/popup/页面三处同步、总开关清零）；status `total == Σ byCategory` | 通过 |
| 5 | 真实浏览器冒烟：unpacked 加载、本地夹具、content script 真加载、打开 popup、界面与持久化 | `e2e/real-browser.test.mjs`（8）、`e2e/popup.test.mjs`（7）：真实 `chrome.action.openPopup` + CDP attach、真实鼠标/键盘、深浅色、340 内容宽（headless 视口可到 370）、分类计数可见、非 B 站/不可达提示、BILICLEAN_COUNT 实时刷新、角标、同 profile 完全重启持久化 | 通过 |
| 6 | 文档与打包：README 安装/使用/范围/隐私/测试；zip 可解压加载；QA 报告 | `unit/deliverables.test.mjs`（4）：README 内容、QA 报告/实现笔记、**1.0.1** zip 完整性与 manifest.version=1.0.1、解压 zip 用 Edge 加载并隐藏首页 5 个目标（`tests/README.md` 说明） | 通过 |
| 7 | **v1.0.1 布局回归**：混合直接子项隐藏轮播后同行对齐/行 gap 一致/无横向溢出；多宽度列数；banners 关恢复原布局；延迟/分段 hydrate 仍对齐；旧 v1.0.0 必失败 | `unit/layout-fixtures.test.mjs`（4）；`e2e/layout-regression.test.mjs`（11，见 §5） | **通过（新回归 + known-bad 证明）** |

## 5. v1.0.1 首页 feed 布局错位：根因、修复与验收

### 5.1 用户现象与根因

用户反馈：首次打开 B 站首页时推荐流第二排卡片不对齐（有的列高、有的列低约 40px），刷新几次恢复正常。Lead 在真实 Edge 159、1280×800、未登录首页复现：约 1.5s 后 `.recommended-container_floor-aside .container.is-version8` 的直接子项变成混合类型（前面若干 `.feed-card`，后面 `.bili-feed-card` / `.bili-video-card` / `.load-more-anchor` 等）。B 站自己的 CSS 用直接子项的 `:nth-of-type` 设置 `margin-top:40px`（第 6/8 个起）与 `margin-top:22px`（4 列）/`24px`（5 列）（第 13 个起）。v1.0.0 的隐藏轮播补偿只有：

```css
.container.is-version8[data-biliclean-feed-fixed] > .feed-card { margin-top: 0 !important; }
```

因此混合子项中非 `.feed-card` 的元素仍带 40/22/24px 顶部 margin，同一行被拆成不同 top；同时旧 `content.js` 只有在 `.container.is-version8` 还有直接 `.feed-card` 时才加 `data-biliclean-feed-fixed`，整树重渲染为别的类型时会失去补偿。轮播被隐藏后，原本依附 2×2 轮播占位的自动排布重排，旧补偿与真实 B 站规则的差异就在第 2 行爆发。

**v1.0.1 修复**（builder，QA 未改扩展）：

- `content/content.css`：`.container.is-version8[data-biliclean-feed-fixed] > * { margin-top: 0 !important; }`（所有直接子项，不仅 `.feed-card`）。
- `content/content.js`：隐藏的 `.recommended-swipe` 位于 `.container.is-version8` 时无条件加 `feed-fixed`；无该容器的极小夹具保留「父元素有 feed-card/bili-feed-card/bili-video-card/load-more-anchor 才补偿」的 fallback。
- 其它功能未改；版本同步 1.0.1（manifest、rules.VERSION、popup 静态/fallback、扩展 README、IMPLEMENTATION）。

### 5.2 独立布局回归夹具（离线、确定性、真实 Edge）

- `tests/fixtures/layout-bilibili.css`：**按线上 B 站首页 CSS 复制关键规则**（2026-12-26 未登录公开页 `https://www.bilibili.com/` 实际引用的 `index-9ad29398.css`，393,066 字节，SHA-256 `9ad29398…`）：4 列 <1400px 的 `> *:nth-of-type(n+6)→40px`、`.is-version8 > *:nth-of-type(n+13)→22px`、`.feed-card:nth-of-type(n+9){display:none}`；5 列 ≥1400px 的 `nth-of-type(5/6/7)→0`、`n+8→40px`、`n+13→24px`、`.feed-card:nth-of-type(n+12){display:none}`；`gap:20px`、`recommended-swipe` 跨 2×2。卡片直接子项高度统一 228px，使「同一行 top 必须一致、行 gap 必须恰为 20px」无歧义。取材记录与线上观察见 `tests/fixtures/BILIBILI-LIVE-EVIDENCE.md`。
- `layout-4col.html`：1280 首屏 hydrate 后的混合顺序 `SFFFFFFFFFFLVVVMVVVLVVVL`（S=swipe；F=feed-card×10；L=floor-single-card；V=bili-video-card；M=load-more-anchor），共 24 个直接子项。无广告徽标/creative_id，只有 swipe+3 floor 是 banners。原站规则下 feed-08..10 由 `nth-of-type(n+9)` 隐藏；无扩展时每行对齐。
- `layout-5col.html`：≥1400 的 5 列混合序列 `SFFFFFFFFFLBVVVMVVVLVVVLVVV`（9 feed-card、1 bili-feed-card、12 bili-video-card、3 floor、1 load-more + swipe），共 27 个直接子项。无扩展时 5 列对齐（第 3 行 margin 40、第 4 行起 24）。
- `layout-hydrate.html`：初始 SSR = swipe + 10 feed-card；`window.__qaHydrate.next()` 每步延迟 260ms：① append 剩余混合子项（到达 layout-4col 形状）→ ② `grid.replaceChildren(swipe, …22 个无任何 .feed-card 的混合节点)` 整树重渲染 → ③ 懒加载 append 5 个 bili-video-card + 1 个 load-more-anchor。测试在每步 MutationObserver 防抖（100ms）后直接测量，**不手动触发扩展重扫**。
- 真实 Edge 测试对可见直接子项做**几何不变量**断言：按列数分块后同一块 top 一致（容差 0.75px）、列左缘/列宽正确、行间 gap = 20px、所有可见项 `margin-top:0px`、网格与文档无横向溢出；并验证夹具中确实有可见的 `feed-card`、`bili-video-card`、`load-more-anchor`、`bili-feed-card` 混合类型参与（防止空测）。

### 5.3 结果（Edge 159 headless，真实渲染）

| 场景 | v1.0.1 | 已知坏 v1.0.0 基线（同断言） |
| --- | --- | --- |
| layout-4col @1280 / 1366 / 1399（4 列） | 6 个宽度全部通过（见下）；17 个可见项，行 4/4/4/4/1，margin-top 全 0，gap 全 20px | @1280：可见 17 项；第 2 行 `feed-05/06/07 top=299` vs `video-01 top=321`，**第 4 张低 22px（3+1）**；第 3–5 行 gap=42px（20+22） |
| layout-5col @1400 / 1440 / 1600（5 列） | 23 个可见项，行 5/5/5/5/3，margin-top 全 0，gap 全 20px | @1440：可见 23 项；第 2 行 `feed-06/07/08/09 top=299` vs `feedwrap-01 top=339`，**第 5 张低 40px（4+1）**；后续行 gap=44px（20+24） |
| banners 关（`chrome.storage.sync.settings.banners=false`） | recommended-swipe 与 floor 恢复、`feed-fixed` 属性移除；所有直接子项（可见/隐藏）几何、display、margin 与 `example.com` 同夹具**无扩展基线逐项一致**（layout-4col @1280 与 layout-5col @1440） | — |
| banners 再开 | 对齐恢复（17/23 可见项，行 top 一致，gap=20） | — |
| 分段 hydrate @1280 / @1440 | 第 0/1/2/3 步每一步对齐；stage 2 验证 DOM 已无直接 `.feed-card` 仍对齐；stage 3 懒加载后仍对齐 | — |

- **回归有效性证明（自动化）**：`tests/e2e/layout-regression.test.mjs` 最后一条测试从 `tests/fixtures/baselines/BiliClean-v1.0.0.zip`（与旧 `dist/BiliClean-v1.0.0.zip` **同哈希** `df467ca4c04ea952a5c862dad03385f18225f4ac28d7e5ed3d76353751818502`，仅作 known-bad 基线）解压加载旧代码，在同一夹具上把上述失败固化为断言：必须出现「row 2 tops differ by 22px」（1280）和「…by 40px」（1440）；当前 v1.0.1 同一断言必须无 issue。该 proof 用例已通过，说明新回归确实能抓到原 bug。
- banner 关闭时的基线页不是伪造的预期，而是把**同一 HTML/CSS** 放到 `https://example.com/qa-layout-*.html`（content_scripts 不匹配，扩展未注入）渲染出的逐项几何；v1.0.1 关闭 banners 后与其差值为空。

### 5.4 线上只读取材（非验收前提）

QA 用可选脚本 `tests/selftest/live-home-probe.mjs` 在未登录 Edge 159 headless 中只读打开公开首页（1280×800、1440×800）：确认 1280 hydrated 容器为 24 个直接子项（顺序同上表）、`grid-template-columns:275px 275px 275px 275px`、`gap:20px`、各 nth-of-type margin 值；1440 为 5 列 248px、swipe 2×2。并下载了线上 HTML（162,484 字节）与 CSS（393,066 字节，SHA-256 `9ad29398…`）核对了上述规则原文。Builder 也自述在 live Edge 上验证了修复（4 列 1140/1200/1280/1366/1399、5 列 1400/1440/1600 采样、1280 连续 reload ×4、滚动加载至 62 项、动态改宽度 ×8 次、banners 开关恢复等）；这些 live 结论由 builder 自述，**QA 没有独立复现全部 live 操作**，仅用于旁证。确定性的结论全部来自离线夹具（§5.2–5.3）。

## 6. 其它功能的行为证据（v1.0.1 全量回归，真实 Edge）

- **首页广告/横幅**：默认 5（promoVideos 2 + banners 3）；`.bili-header__banner` 隐藏、nav/logo/搜索框保留；header 收起为 nav 高度 60、`#main-content` 紧贴；8 个普通 feed-card 可见、2 个广告 feed-card 隐藏但仍在 DOM；1 个 `.bili-live-card` 场景 4 个直播卡保留；无横向溢出（`e2e/real-browser.test.mjs`）。
- **搜索**：默认 6（promoVideos 4 + courseCards 2）；12 个 `.col_3` 格中可见 6 个（5+1），4 个广告格和 2 个 `/cheese/play/` 课程格整格隐藏且未被 remove；标题/UP 含“广告/推广/赞助”的 3 个普通卡保留；无溢出。
- **视频页**：默认 6 pageAds；brief 的 12 个广告选择器全部无可见元素（包括嵌套 `.slide-gg`、`.ad-floor-cover`）；`#bilibili-player` 真实渲染框 >500×250，标题/简介/4 条推荐可见；含 cheese 链接或标题含“广告”的普通推荐保留；右栏与评论区无残留大空白。
- **SPA / hydrate / 重渲染**：pushState → video、popstate → home、replaceState 都正确切换计数与隐藏；延迟插入广告格计数 6→7、移除 7→6；整 grid/整 `#app` 重建后仍正确；重复注入不双计；动态页普通项保留，明确带广告徽标的内嵌卡被隐藏并计 promoVideos=1（动态的保守处理在 brief 允许范围内）。
- **popup 真实界面**（真实 `chrome.action.openPopup`，CDP attach）：标题栏 `v1.0.1`；状态“已清理 5 处推广”、分类行可见（推广视频 2 / 首页横幅 3 / 页面广告 0 / 搜索课程 0）；body/`#app` 340px（headless 视口因高度受限滚动条为 370×514）；5 个 `role=switch` checkbox 有可访问名称；Tab 逐个聚焦且 outline 3px solid；Space 切 promoVideos → storage false、文案“已清理 3 处推广”、status promoVideos 0；再次 Space 恢复。深浅色实测 `rgb(242,245,251)` ↔ `rgb(14,20,30)`。鼠标切分类/总开关、重开 popup 读取持久化、总开关“已暂停清理…”与计数全 0、开关状态保留均通过。
- **持久化 / 通知**：Banners=false 后同 profile 完全重启 Edge，`chrome.storage.sync.settings` 仍保留、首页重新加载布局/隐藏状态正确；页面插入/移除广告时已打开 popup 实时从 6→7→6（BILICLEAN_COUNT 路径）；直接改 `chrome.storage.sync` 不经过 popup 消息也即时生效；角标 5→空→5。
- **不可达/非 B 站**：真实 Edge 中挂起请求的 B 站新 tab（请求未返回，无 content script）→ popup 给出含“刷新”的提示；非 B 站页面 → 含“打开哔哩哔哩网页后生效”的提示且开关仍可点击写入 storage。
- **错误/噪声**：所有 jsdom 用例 page.error/console.error 为空；E2E 每页 pageerror/console.error 为空；E2E 请求日志无夹具外 http(s)/ws 请求、无 404。

## 7. 缺陷与复验记录

| 编号 | 版本/严重度 | 现象与复现 | 原因与修复 | 复验 |
| --- | --- | --- | --- | --- |
| **QA-D04** | **v1.0.1 / 中-高（用户可见布局缺陷，首次加载偶发）** | 首次打开 B 站首页，隐藏推荐轮播后第二排卡片不同 top（3+1 差 22px @1280；4+1 差 40px @1440；用户截图 2+2）；刷新数次可恢复。复现：`node --test --test-concurrency=1 e2e/layout-regression.test.mjs`（其中 regression proof 使用 known-bad v1.0.0 基线）；手动 `node selftest/probe-layout.mjs --old --width 1280` / `--old --width 1440 --fixture layout-5col` | B 站以 `.container.is-version8` 做 CSS Grid，直接子项的 `:nth-of-type` 设 margin-top 40/22/24px；hydrate 后直接子项为 feed-card / bili-feed-card / bili-video-card / load-more-anchor 混合；v1.0.0 的补偿 CSS 只对 `> .feed-card`、content.js 又要求仍存在直接 .feed-card 才加 `feed-fixed` → 同排非 feed-card 仍带 margin。v1.0.1 改为 `> *{margin-top:0!important}`，并在 swipe 位于 is-version8 时无条件加 feed-fixed | **已修复并复验**：11 条布局回归（6 宽度、banners 基线、hydrate 4 步、old-baseline fail proof）全部 PASS；old v1.0.0 实测 1280 top=299→321、1440 top=299→339，gap 42/44；v1.0.1 全宽度 margin-top 0、top 一致、gap 20。全部 71 条通过 |
| QA-D01 | v1.0.0 / 中（需求缺口，用户可见） | B 站 tab 无 content script 时 popup 只显示“打开哔哩哔哩网页后生效”，无刷新提示。复现：`--test-name-pattern="content script is unreachable" unit/popup.test.mjs`、`--test-name-pattern="no reachable content script" e2e/popup.test.mjs` | 仅 storage 权限（无 tabs/host）时 `tab.url` 不返回，popup 将 URL 未知的 sendMessage 失败一律归为 unsupported。builder 改为组合提示“打开哔哩哔哩网页后生效；若已打开 B 站页面，请刷新后重试”，不加权限 | 已修复；jsdom + 真实慢加载 tab 用例在 v1.0.1 仍通过 |
| QA-D02 | v1.0.0 / 低（潜在错误，被 catch 吞） | `content/content.js` 的 `isRelevantAttributeTarget()` 引用未定义的 `CARD_ROOT_SELECTOR`（在 rules.js IIFE 内）→ 每次属性变化抛错被吞并 return true，退化成全量属性重扫 | rules.js 导出 `CARD_ROOT_SELECTOR`，content.js 改用 `Rules.CARD_ROOT_SELECTOR` | 代码复核 + v1.0.1 全套回归通过 |
| QA-D03 | v1.0.0 / 中（需求缺口，用户可见） | 真实 popup 初始截图/innerText 里只有总数，没有四个分类计数行；DOM 存在但隐藏在初始 `hidden` 的 `#stats-list` 中 | `render()` 误对 stat 元素映射对象 `dom.stats` 设 hidden；builder 改为对 `dom.statsList` 设置。QA 新增可见性断言（`stats-list` 非 hidden、innerText 含四分类行） | 已修复；v1.0.1 popup 截图显示分类统计，相关断言通过 |
| — | 测试工具自身问题（非产品） | jsdom mock 曾只调用第一个应答的 runtime 监听者；E2E 慢 tab 用例的 route 挂起位置不对；badge 轮询把空串当假值；deliverables 的 adm-zip entry API；list-tests 漏参数化/缩进用例 | 均已修正并复跑；未修改扩展代码 | — |

## 8. 交付物验收结果（v1.0.1，全部 PASS）

1. **`README.md`** — PASS。13,629 字节、v1.0.1 更新记录/安装含 chrome://extensions → 开发者模式 → 加载已解压的扩展程序/升级说明/使用/隐私/限制/测试方法/`BiliClean-v1.0.1.zip` 链接/71 项结果均与最终数据一致（QA 核对）。README 说明的 unpacked 升级路径（旧 `dist/BiliClean-v1.0.0/` 目录内容已由 lead 更新为 1.0.1，目录名保留）不在 QA 写入范围内。
2. **`dist/BiliClean-v1.0.1.zip`** — PASS（2 条）：47,440 字节、14 entries、manifest 在根；manifest.version 1.0.1；全部引用文件/popup/icons 存在非空；SHA-256 `0a63bf7e…351b0e` 与 lead 一致；解压到临时目录后 Edge 以 `--load-extension` 加载成功，首页夹具 total 5、banner 计算 display none。
3. **`docs/IMPLEMENTATION.md`** — 37,582 字节已同步 v1.0.1；存在性/非空检查 PASS。
4. **`docs/QA-REPORT.md`** — 本文件；存在性与必需章节检查 PASS。
5. **最终 `npm test`** — PASS：`tests=71 pass=71 fail=0 skipped=0`（unit 45、e2e 26）。

## 9. 残余风险与已知限制

- **夹具 vs 线上 B 站**：核心验收仍是脱敏夹具。v1.0.1 的布局回归取材于线上公开 HTML/CSS（§5.4），并保留了真实规则与混合子项；但线上实验组/DOM 顺序随加载变动（QA 线上 1280 与 1440 的 hydrated DOM 不同），`layout-5col` 是为覆盖 5 列规则构造的混合序列，不是某一时刻线上 DOM 的逐节点快照。真实站点改版、未登录/登录态差异、活动卡/直播等更多形态无法由夹具穷尽；若新结构无已知广告标记会 fail-open（可能漏清，不会隐藏）。
- **布局夹具的抽象**：卡片高度统一 228px、只保留 grid/nth-of-type 相关节点；不验证真实图片懒加载引起的行高不同、字体度量、滚动后 header 的 sticky 行为、header 高度补偿和 `.container.is-version8*` 之外的历史布局。B 站未来若改变网格类名/断点/margin 规则，需要更新夹具与规则。Builder 自述的 live 多宽度/reload/滚动加载验证并非 QA 独立复现。
- **范围取舍**：搜索页独立 `.activity-card` 的 cheese 推荐不隐藏（builder 已知限制，brief 允许保守）；直播推荐 `.bili-live-card` 保持可见；动态页的带徽标内嵌广告卡当前会隐藏并计 1，brief 也允许保守不处理（断言接受两种一致状态）。
- **视频播放未真实播放**：E2E 只验证播放器容器存在与真实尺寸，没有视频流；不拦截片内广告/视频流（非目标）。“不破坏播放”仅由 DOM 保留与播放器存在间接支持。
- **浏览器范围**：只实测 Edge 159（Chromium、Windows arm64）；未测 Chrome 各版本、macOS/Linux、Firefox/移动端（后两者非目标）。`minimum_chrome_version:120`、`world:MAIN` 在旧内核的加载未验证。
- **同步存储**：只验证同机同 profile 完全重启 Edge 后 `chrome.storage.sync` 持久化；未登录同步账号，未验证跨设备同步、配额/失败路径。
- **性能/长驻**：未做长时间 soak、CPU/内存测量；扫描有 100ms 防抖、URL 轮询 400ms；v1.0.1 新增 `> *` 规则无额外运行时扫描，但大规模/高频 DOM 变更下的观察器开销未量化。Builder 自述 live 滚动至 62 项、动态改宽度 8 次 ok，不属 QA 独立测试。
- **Popup 可视环境**：headless 真实 action popup 视口为 370×514 且内容可竖向滚动（`.app`/body 340px）；有足够高度的真实桌面屏预期完整展示；不同系统滚动条/字体渲染差异未做像素回归。
- **权限与 http 匹配**：content_scripts 同时匹配 http/https 的 `*.bilibili.com/*` 与 `bilibili.com/*`；无 host_permissions、无 tabs，仅 `storage` 权限。plain HTTP 上的 B 站页面也会注入纯 DOM 过滤器；扩展不发送页面数据、不申请网络权限。若安全评审要求只可 https 可删掉 http 两行（本次 E2E 用 route 不依赖 http）。
- **测试覆盖面**：静态 AST 扫描针对当前写法；真实内容脚本 isolated world 与页面脚本的交互由 E2E 的真实扩展机制覆盖，jsdom 使用单 world + 分组 IIFE 近似，没有布局引擎（布局只在 Edge 验证）。`selftest/` 的 3 条合成扩展自检不计产品通过。
- **安装副本**：交付阶段另有用户本机用于 Chrome“加载已解压的扩展程序”的安装目录（不在公开仓库与本报告自动化 deliverables 的 zip 断言内）；QA 未删除或移动；升级说明要求替换或同步为 v1.0.1 后 reload 扩展并刷新页面。

## 10. 证据索引（v1.0.1）

- 说明与运行方式：`tests/README.md`
- 测试：`tests/unit/*.test.mjs`（45 条：fixtures 6、static 9、layout-fixtures 4、core-pages 6、toggles 6、spa 4、popup 6、deliverables 4）；`tests/e2e/*.test.mjs`（26：real-browser 8、popup 7、layout-regression 11）；`tests/selftest/` 3 条 harness 自检不计产品通过
- 布局夹具：`tests/fixtures/layout-4col.html`、`layout-5col.html`、`layout-hydrate.html`、`layout-bilibili.css`、`BILIBILI-LIVE-EVIDENCE.md`、`tests/helpers/layout.mjs`
- Known-bad 基线：`tests/fixtures/baselines/BiliClean-v1.0.0.zip`（SHA-256 `df467ca4…51818502`；仅回归证明用）
- TAP：`tests/artifacts/last-run-unit.tap`、`tests/artifacts/last-run-e2e.tap`
- 截图：`tests/artifacts/e2e/home-after.png`、`search-after.png`、`video-after.png`、`popup-light.png`、`popup-dark.png`、`popup-focus.png`（v1.0.1）；公开首页的线上取材原始截图与 HTML 仅用于开发期核对，未随仓库发布。
- 探针（非验收断言）：`tests/selftest/live-home-probe.mjs`、`probe-layout.mjs`、`generate-layout-fixtures.mjs`、`probe-real.mjs`、`probe-keyboard.mjs` 等

## 11. v1.0.0 历史验收摘要（2026-12-26 14:36 左右）

- v1.0.0 交付时最终全量 **56/56 通过**（unit 41：static 9、fixtures 6、core-pages 6、toggles 6、spa 4、popup 6、deliverables 4；e2e 15：real-browser 8、popup 7），zip 46,825 字节、14 entries、SHA-256 `df467ca4c04ea952a5c862dad03385f18225f4ac28d7e5ed3d76353751818502` 已解压加载验证。v1.0.0 期间发现并修复的 QA-D01（不可达提示）、QA-D02（CARD_ROOT_SELECTOR 未定义）、QA-D03（分类 stats 不可见）均已复验。
- v1.0.0 的源码哈希快照（供追溯）：manifest `E64190F536B75BBD`、rules `71DF6D289D5E50C7`、content.js `DB727BC02C4330E6`、content.css `4B842575A313889F`、SW `C0719143A9681E9D`、popup.html `A32EE8C297D476AC`、popup.css `7CF61A79A4EAA1A9`、popup.js `225489E3F9C34C28`。
- 该版本在 v1.0.1 新增的布局回归上**失败**（已验证；见 §5.3、QA-D04），这正是 v1.0.1 发布的原因。旧版本全部其它功能的 56 条验收在 v1.0.1 上全部保留并继续通过。
