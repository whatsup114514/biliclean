# BiliClean 独立验收测试（QA）

本目录是 **BiliClean · 哔哩净化** 的黑盒验收套件，由 QA 独立编写与维护。它只读取 `<workspace>/extension/` 中的真实扩展文件，**不修改** `extension/`、`README.md`、`PROJECT_BRIEF.md` 或 builder 的实现笔记。

最终结论、环境、缺陷记录与残余风险见 [`docs/QA-REPORT.md`](../docs/QA-REPORT.md)。

当前验收目标版本：**v1.0.5**（`helpers/extension-files.mjs` 的 `EXPECTED_VERSION` / `EXPECTED_ZIP_NAME`；包含首页 feed 布局回归、首屏自动补齐、右侧固定游戏广告图标回归、信息流混入推荐直播卡回归、换一换 head 组揭卡回归）。v1.0.0 / v1.0.1 / v1.0.2 / v1.0.3 / v1.0.4 的验收结果见 QA 报告历史部分；v1.0.0～v1.0.4 zip 均保留在 `fixtures/baselines/` 作 known-bad 回归证明。

## 1. 运行

环境：Node.js 22（本机 v22.17.1）、Microsoft Edge（Chromium，本机 159.0.4402.78）。`playwright-core` 不会下载浏览器，直接启动本机 Edge；可用 `BILICLEAN_EDGE` 覆盖可执行文件路径。

```powershell
cd tests
npm install                 # 仅安装 QA 的 devDependencies，不进入扩展运行时
npm test                    # = npm run test:all：unit + e2e 全套，写 TAP 日志
npm run test:unit           # 静态检查 + 夹具自检 + jsdom 黑盒验收
npm run test:e2e            # Edge headless + 真实 unpacked 扩展 + 真实 action popup
npm run test:selftest       # 仅验证测试 harness 本身（合成扩展，不代表 BiliClean）
npm run test:list           # 打印测试清单
```

- 每条用例使用 Node 22 内置 `node:test`。`npm test` 由 `run-all.mjs` 顺序执行 `unit/*.test.mjs` 与 `e2e/*.test.mjs`，把 TAP 输出写到 `tests/artifacts/last-run-unit.tap`、`last-run-e2e.tap`，并在末尾汇总 tests/pass/fail/skipped。
- 若 `extension/manifest.json` 尚不存在，`npm test` 以退出码 2 明确失败（不会把缺扩展当成通过）。`test:selftest` 可在扩展未就绪时单独运行。
- `tests/unit/deliverables.test.mjs` 中与 README、QA 报告、`dist/BiliClean-v1.0.5.zip` 有关的用例在文件未交付时 **SKIP** 并打印原因；交付后会自动变成真实检查（zip 会实际解压并用 Edge 加载）。旧版本 zip 不会代替当前版本通过检查。
- 截图与 TAP 日志输出到 `tests/artifacts/`。`artifacts/e2e/` 的关键证据：`home-after.png`、`search-after.png`、`video-after.png`、`popup-light.png`、`popup-dark.png`、`popup-focus.png`。
- 验收测试完全离线：页面请求由 Playwright `context.route` 用本地脱敏夹具应答；任何除夹具之外的 http(s)/ws 请求会被记录并在用例中断言为空。另提供**可选、不参与 `npm test`** 的只读 live 诊断脚本（`selftest/live-home-probe.mjs`，仅用于采集线上 CSS 规则/复现线索；报告见 `fixtures/BILIBILI-LIVE-EVIDENCE.md`）。

## 2. 测试清单

### 2.1 unit（Node + jsdom，无真实浏览器）

| 文件 | 关注点 |
| --- | --- |
| `unit/fixtures.test.mjs` | 夹具自检：真实结构脱敏 HTML 中广告/正常卡/嵌套标记/cheese 链接的数量与特征，避免测试自说自话 |
| `unit/layout-fixtures.test.mjs` | **v1.0.1 布局回归夹具自检**：`layout-4col` / `layout-5col` 的混合直接子项序列（feed-card、bili-video-card、bili-feed-card、load-more-anchor、floor-single-card、recommended-swipe）、无广告徽标/creative_id 标记、以及 `layout-bilibili.css` 中真实 B 站 4/5 列断点、`:nth-of-type(n+6/n+8/n+13)`、40/22/24px margin、feed-card 隐藏规则的静态复核 |
| `unit/static.test.mjs` | manifest 可解析、MV3、名称/版本、仅 `storage` 权限、`content_scripts` 限定 bilibili 域名且 `document_start`、引用文件/图标/popup 资源存在、本地资源无外链、CSP 无 eval/远程、无 tabs/webRequest/cookies/`<all_urls>`；全部 JS 用 acorn 解析并 AST 扫描无 `fetch`/XHR/WebSocket/beacon/`eval`/`new Function`/远程 `import()`；SW 使用 `sender.tab` 而非 URL 过滤 |
| `unit/core-pages.test.mjs` | 默认全开：首页（2 广告 feed-card + 3 横幅位 → 5）、搜索（4 广告 + 2 课程 → 6）、视频页（6 个广告槽，含嵌套 `.slide-gg`/`.ad-floor-cover` → 6）、正常卡片/标题含“广告/推广/赞助”的普通视频/直播卡/播放器保留；动态页普通项保留且显式广告卡处理与计数一致；未知布局 fail-open（0 隐藏 0 计数）；站外页面不注入 |
| `unit/toggles.test.mjs` | 通过 `chrome.storage.sync` 的 `settings` 直接改设置（即 storage.onChanged 路径）：四分类独立开关、总开关全恢复并清零、重开保留分类状态、关闭/开启时新节点、互不影响的分类 |
| `unit/spa.test.mjs` | 延迟插入广告卡→隐藏且计数更新；移除→计数回落；Vue 风格整列表/单卡重渲染、整 `#app` 重渲染；`pushState` 首页→视频、`popstate` 回首页、`replaceState`；关闭分类/总开关时插入的新广告不被隐藏，重开后补处理；重复注入 content scripts 不双观察/双计数 |
| `unit/popup.test.mjs` | 真实 popup HTML/CSS/JS 在 jsdom + chrome-extension:// 下：品牌/中文/版本、5 个原生 checkbox `role=switch` 的 testid/可访问名称/键盘可聚焦/默认全开、状态文案与分类计数（含 `stats-list` 用户可见）、点击四个分类开关与总开关后 storage/popup/页面三者同步、重新打开 popup 反映持久化、BILICLEAN_COUNT 实时刷新、非 B 站文案与设置仍可调、内容脚本不可达的“刷新”提示、popup 不请求外部资源 |
| `unit/deliverables.test.mjs` | 交付物检查：README 必须包含安装（chrome://extensions → 开发者模式 → 加载已解压的扩展程序）、使用、范围/限制、隐私、测试方法；QA 报告与实现笔记存在；`dist/BiliClean-v1.0.5.zip`（按 `EXPECTED_ZIP_NAME`）含完整 MV3 扩展、manifest.version 为 `EXPECTED_VERSION`、引用文件齐全、解压后能被 Edge 加载并过滤首页（缺交付物时 SKIP） |
| `unit/autofill-fixtures.test.mjs` | **v1.0.2 首屏补齐夹具自检**：`autofill-4col`（swipe + 8 个直接 `.bili-video-card` 槽：6 正常+2 广告徽标 + anchor）、`autofill-5col`（10 槽：8+2）、`autofill-short-4col`（6 正常、0 广告）、`autofill-4col-noanchor`；剧本 `autofill.js` 只在 scroll 且 anchor 在视口时为有限批次队列 append、无自带 timer/滚动、支持 stall 与「换一换」重置；`autofill.css` 的 600px above-fold 把 anchor 放到 800px 视口下方 |
| `unit/fixed-ad-fixtures.test.mjs` | **v1.0.3 固定游戏广告图标夹具自检**：`fixed-ad.html` 真实链 `.palette-button-outer.palette-feed4 > .palette-button-inner > .palette-button-wrap > .fixed-card.is-bottom > .btn-ad(38px) + .line + .palette-button-adcard.pop-ad`、body 级 `.adcard` portal（pointer-events:none）及 `.palette-button-adcard.is-bottom`、正常 `.watchlater-pip-button`/`.flexible-roll-btn`/`.feed-roll-btn`、palette 外普通 `.btn-ad`/`.fixed-card`；`fixed-ad.js` 仅记录 `window.open`/click，无外链图/脚本 |
| `unit/inline-live-fixtures.test.mjs` | **v1.0.4 信息流推荐直播夹具自检**：两个真实形状 `.container.is-version8 > .bili-feed-card > .bili-live-card.is-rcmd.enable-no-interest`（含 wrap/image--link[href*=live.bilibili.com]/living__text 直播中/tit/v-inline-live-player，无 `.bili-video-card`）；普通直卡、包裹普通 `.bili-video-card` 的 `bili-feed-card`、标题含“直播中”且链接 live 域名的普通视频卡、grid 内非 `.is-rcmd` live、独立正在直播区 live 守卫；`autofill-inline-live` 6 正常+1 广告+1 live + anchor/loader，autofill 计数只认已加载可见 `.bili-video-card` |
| `unit/roll-head-fixtures.test.mjs` | **v1.0.5 换一换 head 组夹具自检**：`roll-head.html` 20 子项（swipe+10 direct `.feed-card`+8 old P `.bili-feed-card`+anchor），layout CSS 的真实 nth-of-type(n+9)/(n+12) 规则；初始 10 normal；swapA 1 login+6 visible normal+3 hidden normal；swapB 7 visible normal+hidden ad+2 hidden normal；`roll-head-5col` 24 子项（12 feed-card+10 P）、初始 12 normal、swap 1 login+9 visible+2 hidden；`roll-head-autofill` 10 head（2 登录+5 normal+#8 hidden normal+1 hidden login+1 hidden skeleton）+swipe+anchor 无 P、autofill loader；roll.js 只换 direct feed-card（不 wipe grid），支持 swap/rerender |
| `selftest/harness-selftest.test.mjs` | 仅验证 harness：用一个**合成** MV3 扩展证明 jsdom document_start 注入、popup↔tab 消息、storage 持久化路径工作。结果不代表 BiliClean |

### 2.2 e2e（Microsoft Edge headless + unpacked 扩展）

| 文件 | 用例要点 |
| --- | --- |
| `e2e/real-browser.test.mjs` | Edge 159 用 `--load-extension` 加载真实 `extension/`；SW 可访问；夹具通过 Playwright `context.route` 在真实 `https://www.bilibili.com/`、`https://search.bilibili.com/`、`https://t.bilibili.com/`、`https://example.com/` 源下提供。逐页用真实 `getBoundingClientRect`/`getComputedStyle` 验证：首页（导航、搜索框保留，header 收起为 nav 高度，main 紧贴 header，无行内空列，无横向溢出）；搜索（6 个剩余卡恰好 5+1 排列，无空列，隐藏单元不占位）；视频（播放器真实尺寸，广告槽全为 0×0/不可见，左右栏无残留大空白）；动态；未知布局 fail-open；站外不注入；直接 `chrome.storage.sync` 改动实时生效；SPA `pushState`/`popstate`/`replaceState`、延迟插入/移除、整 grid 重渲染；每页 pageerror/console.error 为空 |
| `e2e/popup.test.mjs` | 通过 SW `chrome.action.openPopup()` 打开**真实** action popup，再经 browser CDP attach（`Target.attachToTarget` 非 flatten）操作：状态文案与分类数量（可见 innerText/stat）；内容宽度 340（headless 视口可能因滚动条到 370）；5 个 switch 的 role/aria-labelledby 名称/可点击区域；真实 `Input.dispatchKeyEvent` 逐个 Tab（`:focus-visible` 3px outline）并在 promoVideos 上按 Space 切换（storage/页面状态/popup 文案同步）；真实鼠标点选分类与总开关；关闭回原样；重新打开 popup 从 storage 恢复；`Emulation.setEmulatedMedia` 验证深浅色背景/文字实际变化；慢加载 B 站 tab（无 content script）→“刷新”提示；非 B 站页面提示且开关仍可用；页面插入/移除广告→已打开 popup 实时更新；角标 5→清空→恢复（可选增强）；同 profile 完全重启 Edge 后 `chrome.storage.sync.settings` 仍为修改后的值 |
| `e2e/layout-regression.test.mjs` | **v1.0.1 首页 feed 错位回归（11 条）**：① 4 列夹具 @1280/@1366/@1399 与 5 列夹具 @1400/@1440/@1600 — 隐藏 recommended-swipe 后，真实 `getBoundingClientRect` 断言混合直接子项同一行 top 一致、每行从网格左缘开始、列宽正确、行间隙恰为真实 20px、margin-top 全 0、无横向溢出；② banners 关 → `recommended-swipe`/floor 恢复、feed-fixed 移除，全部子项几何与 `example.com` 同夹具无扩展基线逐项一致；banners 再开 → 恢复对齐；③ 分段 hydrate（SSR=swipe+10 feed-card → 延迟 append 混合子项 → 整 grid replaceChildren 且无任何 `.feed-card` → 懒加载 append）在 1280/1440 每一步都保持对齐；④ 回归有效性证明：加载 `fixtures/baselines/BiliClean-v1.0.0.zip` 已知坏包，同一断言在 1280 得到第 2 行第 4 张低 22px、在 1440 得到第 5 张低 40px，均必须失败（并断言具体差值） |
| `e2e/autofill.test.mjs` | **v1.0.2 首屏自动补齐（11 条）**：4列 @1280 初始可见6 → 自动补到 **恰 8**（batches=1，2正常+1广告）；5列 @1440 8→**10**（target=列数×2）；`scrollY`/`maxScrollY` 始终 0；anchor 只在尝试中临时 inline 变形，完成后 position static / transform none / inline style 空 / 回到折下；已足够（promoVideos off 8 可见）不补、再开→6→补；banners off 不补→on补；master off 的 short 夹具（真实只有6可见）不补→on补；非首页路径同 DOM 不补；home pushState→/video 不补、history.back→home 再补；无 anchor 无 scroll 事件/无补齐/静默（exhausted）；stall（anchor 在但 loader 永不返回）最多 3 次尝试×2 scroll=6 事件后静默、anchor 恢复；`换一换` 重置为 6 后再次补到 8、再停；known-bad v1.0.1 基线 proof：visible=6、2.6s 后仍 6、batches=0，手工把 anchor transform 进视口+scroll 才到 8 |
| `e2e/fixed-ad.test.mjs` | **v1.0.3 首页右侧固定游戏广告图标（5 条）**：默认 `.fixed-card` display:none/rect0（整 wrapper 隐藏、不占位）、`.btn-ad`/`img`/`.line`/`.pop-ad` 全不可见、portal `.palette-button-adcard` 隐藏；hiddenRoots 恰 `#qa-fixed-card` + `#qa-adcard-portal-card`（pageAds 2，嵌套不重复计）；`.adcard` 仍 pointer-events:none；全视口 8px `elementFromPoint` 采样无广告命中；五个正常控件（watchlater/flexible-roll/feed-roll/无关 btn-ad/无关 fixed-card）可见、真实点击记录且不触发 window.open；pageAds off → btn-ad 38×38/fixed-card/pop-ad/portal 大卡全恢复，点击 icon 触发 `window.open` 1 次，再 on 隐藏且**同一坐标再点不打开**；master off/on 全恢复/再隐藏、计数 0↔2；v1.0.2 baseline proof：旧版仅隐藏两个 `palette-button-adcard`，`.fixed-card` 与 `.btn-ad` 仍可见、命中、点击触发 `window.open`（旧版必失败） |
| `e2e/inline-live.test.mjs` | **v1.0.4 信息流推荐直播（6 条）**：两个 `.bili-feed-card > .bili-live-card.is-rcmd` 外卡 display:none/rect0、hiddenRoots 恰两外卡 `promoVideos`、inner 无单独 attr、GET_STATUS promoVideos2/total2；普通直卡、包裹普通视频的 feed-card、非 rcmd live（grid 内+独立正在直播区）、标题含“直播中”且带 live 链接的普通视频卡全保留且无 hidden attr；promoVideos off/on 与 master off/on 全恢复/再隐藏、0↔2；**auto-fill 协同**：4col 8 槽=6 normal+1 ad+1 live 隐藏后 visible6（live 不计 .bili-video-card）→ v1.0.2 自动补 1 批到恰 8、batches=1/scrollEvents=1/loadRequests=1/scrollY=0/anchor 恢复、隐藏 root 含 live 与 2 广告+swipe、计数 total4(promo3+banners1)，稳定无增长；成功后 promoVideos off→live与广告恢复 visible10、on→visible8，batches/scrollEvents 不变、无循环；v1.0.3 baseline proof：纯夹具 wrappers 可见（status promo0），协同夹具虽补到8但 wrapper 仍 block、status total3(promo2+banner1) |
| `e2e/roll-head.test.mjs` | **v1.0.5 换一换 head 组（8 条）**：初始 4col 10 `.feed-card` 只显7 → 只揭 #8 到8（#9/#10 仍隐藏、不超揭）、旧 P 从行3 起、global visible16 不触发 autofill；点击 `.feed-roll-btn .roll-btn` 只换10个 feed-card（旧 P 节点引用仍 connected）、swapA 1 登录+6可见 normal+3隐藏 normal → 恰揭 #8/#9 到8、#10 仍隐藏、旧 P 落行3（不再顶进前两排）；再换到 swapB 7可见 normal+hidden ad(#8)+2隐藏 normal → 广告保持 hidden promoVideos 不揭，只揭 #9 到8、#10 仍隐藏、status total2(promo1+banners1)；重复点击 3 groups + rerender 新节点仍只揭最少；banners off/master off 移除 revealed、还原 nth 隐藏（visible normal 6）→ on 再揭2，pushState 离开首页清除 → back 再揭；5col（1440×900）初始10=target 不揭 → 换后 login+9可见+2隐藏 → 只揭#11 到10、#12仍隐藏，再次换回0无 revealed；head 揭尽6<8 fallback：fb-v06被揭、login/skeleton 不计不揭 → v1.0.2 autofill 1批到8（batches1/scrollEvents1/loadRequests1/scrollY0/anchor 复原、status total2=banners1+promo1、稳定无重复）；v1.0.4 baseline：initial7、换后只6个新视频、hidden3无 reveal、旧P在行2补位、status total1 |

合计（v1.0.5 目标）：unit **60** 条（含 4 条 layout-fixtures、4 条 deliverables、6 条 autofill-fixtures、3 条 fixed-ad-fixtures、3 条 inline-live-fixtures、3 条 roll-head-fixtures）＋ e2e **56** 条（real-browser 8 + popup 7 + layout-regression 11 + autofill 11 + fixed-ad 5 + inline-live 6 + roll-head 8），共 **116** 条。实际数字与 SKIP 原因以 `npm test` 汇总及 TAP 日志为准。

## 3. 夹具（真实结构脱敏）

`fixtures/*.html` 是人工构造的脱敏 HTML，类名/层级按 PROJECT_BRIEF 的“已调研证据”对齐当前公开 B 站结构；所有标题、UP 名、BV 号、数字、广告文案均为虚构。`fixtures/fixture.css` 提供有几何意义的布局（header、五列 grid、左右栏等）；jsdom 不加载它（无布局），E2E 通过路由提供它。

| 夹具 URL | 期望（默认全开） | 构造要点 |
| --- | --- | --- |
| `https://www.bilibili.com/` → `home.html` | total 5 = promoVideos 2 + banners 3 | `.bili-header__banner > .vui_carousel > .carousel-area`（嵌套，应一次计数）；`.recommended-swipe`；`.floor-single-card`；10 个 `.feed-card`（其中 2 个带 `.bili-video-card__info--ad` / `svg.bili-video-card__info--creative-ad`，且 `.feed-card` 要整体隐藏）；8 个正常卡，其中 3 个标题含“广告/推广/赞助”，链接带 `trackid`/`spmid`/`data-loc-id`；4 个 `.bili-live-card` 不应被隐藏 |
| `https://search.bilibili.com/all?keyword=python` → `search.html` | total 6 = promoVideos 4 + courseCards 2 | `.search-page` + `.video-list.row > .col_3…` 12 格；广告 02（空文本 `.bili-video-card__stats--ad` SVG + 真实 BV 链接 + `creative_id`）、04（仅 `.bili-video-card__info--ad`，无 creative_id）、08（`svg.bili-video-card__info--creative-ad`）、10（`.bili-video-card__stats--text` 精确为“赞助”）；课程 05/11 为 `/cheese/play/` 链接、无广告徽标；正常 03/09/12 的标题/UP 名含广告关键词、链接带 trackid/spmid；空 `.brand-ad-list` 存在但不应依赖 |
| `https://www.bilibili.com/video/BV1Qa4y1q7Qa…` → `video.html` | total 6 = pageAds 6 | `.ad-report.strip-ad.left-banner`；`#slide_ad.slide-ad-exp > .slide-gg`（嵌套）；`.ad-report.ad-floor-exp.right-bottom-banner > .ad-floor-cover`（嵌套）；`.video-page-special-card-small`；`.video-page-game-card-small`；`.video-card-ad-small`；`.video-list` 以外的正常推荐 4 条（一条标题含“广告”，一条链接指向 `/cheese/play/` 以验证 courseCards 只在搜索上下文生效）；`#bilibili-player`、详情、评论保留 |
| `https://t.bilibili.com/` → `dynamic.html` | 保守：0 或显式广告 1（promoVideos） | 4 条动态：3 条普通（其中一条纯文本含广告关键词、一条内嵌普通视频），1 条内嵌带 `.bili-video-card__stats--ad` 的广告卡。按 brief 允许保守不处理；测试要求：要么完全未动且不计，要么隐藏并恰计 1，不能半隐藏/双计。当前构建为隐藏内嵌卡并计 1 |
| `https://www.bilibili.com/unknown-layout` → `unknown.html` | 0 | 全新类名 `.new-style-*`，文本含“广告”，无任何已知广告选择器 → fail-open，不隐藏任何东西、不报错 |
| `https://example.com/` → `safe.html` | 不注入 | 故意放同名 `.ad-report`、`.recommended-swipe`、`.bili-video-card__stats--ad`：content_scripts 只匹配 bilibili 域名，必须全保留 |

`data-qa-kind` / `data-qa-unit` / `data-qa-ad` 只是测试标注，扩展实现不使用它们；验收一律以计算样式/几何矩形、popup 文案与 storage 结果为准。

### 3.1 v1.0.1 布局回归专用夹具

- `layout-4col.html`：模拟真实 1280 首屏 hydrate 后的混合直接子项顺序 `SFFFFFFFFFFLVVVMVVVLVVVL`（S=recommended-swipe；F=feed-card×10；L=floor-single-card；V=bili-video-card；M=load-more-anchor）。无任何广告徽标/creative_id；只有 swipe 与 floor 属于 banners。在 <1400px 下，B 站自己的 `.feed-card:nth-of-type(n+9)` 隐藏 feed-08..10；无扩展原始页面每行对齐。加载 v1.0.0 时（隐藏 swipe/floor 后）第 2 行 `feed-05..07 top=299` vs `video-01 top=321`（差 22px，3+1）；其余行 gap=42px。
- `layout-5col.html`：≥1400px 的混合序列 `SFFFFFFFFFLBVVVMVVVLVVVLVVV`（9 个 feed-card、1 个 bili-feed-card、12 个 bili-video-card、3 个 floor、1 个 load-more + swipe）。无扩展时 5 列对齐（第 3 行 margin 40、第 4 行起 24）；v1.0.0 隐藏 swipe/floor 后第 2 行 `feed-06..09 top=299` vs `feedwrap-01 top=339`（差 40px，4+1），其后 gap=44px。
- `layout-bilibili.css`：从 2026-12-26 线上公开首页 CSS（`index-9ad29398.css`, SHA-256 `9ad29398…`）检索并复制的实际规则：4 列 <1400 / 5 列 ≥1400，`> *:nth-of-type(n+6){margin-top:40px}`、`.is-version8 > *:nth-of-type(n+13){margin-top:22px}`、5 列时的 `nth-of-type(5/6/7){margin-top:0}`、`n+8→40px`、`n+13→24px`、`.feed-card:nth-of-type(n+9/n+12){display:none}`、gap 20px、swipe 跨 2×2。为让几何断言无歧义，直接子卡片高度统一为 228px（真实首屏可能 228/244 混用；不变量不变）。取材详情与线上观察数据见 `fixtures/BILIBILI-LIVE-EVIDENCE.md`。
- `layout-hydrate.html`：SSR 初始 = swipe + 10 个 feed-card；页内 `window.__qaHydrate.next()` 每次延迟 260ms 推进一步并返回 false/true：1) append 剩余混合子项（到达 layout-4col 形状）→ 2) `grid.replaceChildren(swipe, ...22 个不含 .feed-card 的混合节点)` 整树重渲染 → 3) 懒加载 append 5 个 bili-video-card + 1 个 load-more-anchor。测试在每步 MutationObserver 防抖稳定后立即测量，绝不手动触发扩展重扫。
- `fixtures/baselines/BiliClean-v1.0.0.zip`：**已知坏包**（SHA-256 `df467ca4…51818502`，与当时 `dist/BiliClean-v1.0.0.zip` 一致）；仅作回归有效性证明，不是交付物。`helpers/layout.mjs` 提供 `measureLayout` / `analyzeAlignedLayout` / `compareToBaseline`。

### 3.2 v1.0.2 首屏自动补齐专用夹具

需求口径：首页刚打开、**用户未滚动**时，隐藏 2 张推广卡后只剩 6 个普通视频；应自动补到“列数 × 2”（4 列=8、5 列=10）。不是滚动触底的 6→8 增量，也不补轮播可见（banners off）/总开关 off 的页面。

- **触发 URL**：真实源根路径 + 查询参数（pathname 仍是 `/`，builder 的 `isAutofillHomePath` 接受 query/hash）：
  - `https://www.bilibili.com/?qa-autofill=4col` → `autofill-4col.html`：**8 个直接 `.bili-video-card` 槽**（每个有非空 `.bili-video-card__info--tit`，已加载口径），其中 2 张带 `.bili-video-card__info--ad`；隐藏后可见 6。`.recommended-swipe` 经 banners 隐藏、grid 有 `data-biliclean-feed-fixed`、anchor 为 `.container.is-version8 > .load-more-anchor`。页面顶部 `.qa-above-fold` 高 600px，使 anchor 在 800px 视口、scrollY=0 时 top=864（折下）。
  - `?qa-autofill=5col` → `autofill-5col.html`：10 个槽=8 正常+2 广告 → 隐藏后可见 8、target 10（5×2）。anchor top=864 @1440×800。
  - `?qa-autofill=short4col` → `autofill-short-4col.html`：只有 6 个正常 `.bili-video-card`、无广告，用来验证 master off 时“真实不足 8 也不得补”的 `enabled` 门控（master on 后同样 6 个可见再补到 8）。
  - `?qa-autofill=4col&qa-mode=noanchor` → `autofill-4col-noanchor.html`（无 anchor）；`qa-mode=stall` → 原 4col 页但 page scroll listener 永不应答（测重试冷却、最多 6 个 scroll 事件）。
  - 非首页路径同 DOM：`https://www.bilibili.com/qa-autofill-not-home.html?qa-autofill=4col`；另有 SPA `pushState('/video/…')` 后不补、`history.back()` 回首页再补的用例。
- **B 站式加载剧本**（`fixtures/autofill.js`）：唯一触发是 `window` 的 `scroll` 事件；只有 `.container.is-version8 > .load-more-anchor` 的 `getBoundingClientRect()` 与视口相交时，才在 30ms 后把下一批插到 anchor 之前。自身没有 timer/IntersectionObserver/scrollTo。批次用 `window.__QA_AUTOFILL_CONFIG.batches` 配置：batch1=`2 正常 + 1 带广告徽标的广告卡`（3 张，插入 4 列/5 列页后分别使可见到 8/10），batch2/3=4 张正常（若实现未在达标后停止会立即暴露过量加载）。`window.__qaFeed` 暴露只读计数器 `scrollEvents`/`loadRequests`/`batches`/`visibleCardCount`，以及 `anchorInfo`/`gridInfo`、`reset()`；`#qa-refresh-feed`“换一换”按钮点击后 `grid.innerHTML=初始 markup`（新节点、空 inline style）并重置批次队列（generation+1）。`qa-mode=stall` 仍统计 scroll 事件但不 append。
- **确定性断言**：`visibleCardCount` = grid 里 computed 可见的直接 `.bili-video-card` 数（不含 hidden 广告/banner/anchor）；目标达成后必须 `visible === 8（或10）`、`batches.length === 1`、`children = 初始槽+3`，再等 2.5s `visible`/`batches`/`scrollEvents` 均不增长；`scrollY===0 && maxScrollY===0`；anchor 完成后 inline style 为空、computed position `static`、transform `none`、`inViewport=false` 且 top 回到折下（≥1100）。测试只轮询页面自身 DOM 计数器，**不调用 chrome.runtime/tabs 状态接口**（避免测试自己诱发一次扫描/补齐）。
- **已知坏基线**：`fixtures/baselines/BiliClean-v1.0.1.zip`（与 v1.0.1 交付 zip 同哈希 `0a63bf7e…351b0e`）。proof 用例实测：v1.0.1 加载 4col 后 visible=6，等 2.6s 仍 6、batches=0、scrollEvents=0；随后手工把 anchor 设为 `position:relative; transform:translateY(-600px)` 并 dispatch scroll，fixture 30ms 后正常 append→visible=8、batches=1、scrollY=0——证明不是夹具不工作。

### 3.3 v1.0.3 首页右侧固定游戏广告图标夹具

`fixed-ad.html`（`https://www.bilibili.com/?qa-fixed-ad=1`，1280×800）复刻 2026-12-26 live 首页的 palette-button 链与 `FixedAdCard` 相关三态：

- 真实链：`.palette-button-outer.palette-feed4 > .palette-button-inner > .palette-button-wrap > .fixed-card.is-bottom`；关闭/频次受限态为 `fixed-card > .btn-ad(38×38, role=button, > picture.v-img.ad-img > img.ad-img) + .line`，其中 `.btn-ad` 点击记录 `window.open('https://game-ad.example.invalid/btn-ad')`（页面脚本把 `window.open` 替换为记录 stub，不联网）。fixed-card 内还带初始态 `.palette-button-adcard.pop-ad`（360×180）；body 级透明 `.adcard` portal 内带 `.palette-button-adcard.is-bottom`（360×180，`pointer-events:auto` 在广告子卡上，portal 本体 `pointer-events:none`）。两张大卡默认可被旧规则 `.palette-button-adcard` 隐藏。
- 正常控件并存：palette 内的 `.watchlater-pip-button`、`.flexible-roll-btn`，main 内的 `.feed-roll-btn`，以及 palette-button-wrap 之外的普通 `<button class="btn-ad" id="qa-unrelated-btn-ad">` 与 `<div class="fixed-card is-bottom" id="qa-unrelated-fixed-card">`。`fixed-ad.css` 按 live CSS 的 38px/16px line、底右 fixed palette、透明 portal 等尺寸/定位建模；`fixed-ad.js` 记录 `opens`/`adClicks`/`normalClicks`。
- 预期（v1.0.3）：默认隐藏根目标 2 个=`#qa-fixed-card`（含 btn-ad/line/pop-ad，嵌套不单独计）+ `#qa-adcard-portal-card`；`.fixed-card` computed display:none/rect 0；`.adcard` portal 保持透明 pointer-events:none。全视口 elementFromPoint 采样不得命中任何 `[data-qa-ad-click]`。pageAds off / master off → btn-ad 恢复 38×38、fixed-card 及两张大卡可见；pageAds/master 再开隐藏，计数 pageAds 2/total 2 ↔ 0。
- **已知坏基线**：`fixtures/baselines/BiliClean-v1.0.2.zip`（SHA-256 `46ca50e8…f5eefd`）。v1.0.2 仅 `.palette-button-adcard` 匹配：两张大卡已隐藏，但 `.fixed-card`/`.btn-ad` 仍可见可点；proof 用例真实点击其中心触发 `window.open`（`fixed-ad-v102-baseline.png` 记录旧版可见图标）。

### 3.4 v1.0.4 首页信息流混入直播推荐卡夹具

2026-12-27 lead 在公开未登录 live 首页滚动复现并抓到真实 DOM（`scratch/inline-live-found.json`）：外层 `.container.is-version8` 直接子项 `div.bili-feed-card` 内是 `.bili-live-card.is-rcmd.enable-no-interest`（含 `.bili-live-card__wrap`、`.bili-live-card__image--link[href*="live.bilibili.com"]`、`.bili-live-card__info--living__text`“直播中”、`.bili-live-card__info--tit`、`.v-inline-live-player`），**没有 `.bili-video-card`**；不同于旧 home fixture“正在直播”独立区域的普通 `.bili-live-card`（无 is-rcmd）。

- `inline-live.html`（`https://www.bilibili.com/?qa-inline-live=1`，1280×800；无 `.recommended-swipe`，不触发自动补齐）：4 列 `.container.is-version8#layout-grid` 内有 2 个目标 `.bili-feed-card > .bili-live-card.is-rcmd` 外卡；普通直卡 2 张、包裹普通 `.bili-video-card` 的 `.bili-feed-card` 1 个、标题含“直播中”且链接 live.bilibili.com 的普通 `.bili-video-card`、grid 内 `.bili-feed-card > .bili-live-card`（**无 is-rcmd**）1 个；grid 外独立“正在直播”区普通 `.bili-live-card` 1 个（无 is-rcmd、不在 grid 上下文）。所有图片为 data:，无外部资源。
- `autofill-inline-live.html`（`https://www.bilibili.com/?qa-autofill=inline-live`）：4 列首屏 8 槽 = 6 个普通 `.bili-video-card` + 1 个带 `.bili-video-card__info--ad` 的广告卡 + 1 个 `.bili-feed-card > .bili-live-card.is-rcmd` 直播外卡，另有 `recommended-swipe`、anchor、`autofill.js` + 同一批次配置（batch1=2 normal+1 ad）。默认隐藏广告与直播后，可见已加载 `.bili-video-card`=6（<target8）→ v1.0.2 自动补齐 1 批到 8。`autofill.js` 的计数自 v1.0.4 起只认 `grid.querySelectorAll('.bili-video-card')` 且需非空 `.bili-video-card__info--tit`（live 外卡不是 `.bili-video-card`、不计入；不再把 `.bili-feed-card` 自身当视频卡）。
- 预期（v1.0.4）：隐藏根是 `.bili-feed-card` 外层（`data-biliclean-hidden="promoVideos"`），inner live 不单独带 attr、不重复计；每 wrapper +1 promoVideos。`promoVideos:false` / 总开关关 → 两 wrapper 恢复 275×228、inner live 273×226；再开隐藏、计数 0↔2。协同夹具实测：初始 hidden roots=`autofill4-swipe(banners)`+`autofill4-ad-01`+`autofill-live-wrap-1(promoVideos)`，visible6；补后 visible8、新 ad c3 隐藏、status `total4 = promoVideos3 + banners1`；成功后 promoVideos off → visible10（已足，不再补）、on → visible8，batches 仍1、scrollEvents仍1。
- **已知坏基线**：`fixtures/baselines/BiliClean-v1.0.3.zip`（SHA-256 `7313cbf2…1505c01c`）。v1.0.3 无 `FEED_LIVE_SELECTOR`：纯夹具两 wrapper 可见、promoVideos0；协同夹具 v1.0.3 仍会（只数 .bili-video-card）补到 8 且 live wrapper 仍 display:block，status total3 promoVideos2+banners1（漏 live）。proof 用例包含两种加载；旧版必失败。截图 `inline-live-v103-baseline.png`。

### 3.5 v1.0.5 换一换 head 组揭卡夹具

Lead 自测真实 Edge v1.0.4（1280，带扩展）：点击 `.feed-roll-btn .roll-btn` 后，B 站只把 `.container.is-version8 > .feed-card`（10 个直接子项）整组替换；其中 1 张登录引导卡（无 `.bili-video-card`）、6 张可见 normal、3 张被 CSS `.container .feed-card:nth-of-type(n+9){display:none}` 隐藏的 normal。旧 P 区 `.bili-feed-card` 没被替换，第一张自动顶进第二排，用户看到只有 6 个新视频。v1.0.5 在 scan 时清旧 `data-biliclean-revealed="1"`，只对 direct `.feed-card` 的 head 组按 DOM 顺序揭最少的 nth-hidden 且含已加载 normal 的 card 到 target=列数×2（CSS `> .feed-card[data-biliclean-revealed]:not([data-biliclean-hidden]) {display:block!important}`，需要 grid 仍有 `data-biliclean-feed-fixed`）；隐藏广告（data-biliclean-hidden）永不揭；不改 hidden attr、不加 promoVideos 计数。

- `roll-head.html`（`https://www.bilibili.com/?qa-roll=4col`，1280×800）：grid 20 子项 = swipe + **10 direct `.feed-card`** + **8 old P `.bili-feed-card`** + anchor。`recommended-swipe` 是第一个 div → feed-card #1 是 nth-of-type 2，所以 nth(n+9) 隐藏 #8/#9/#10；初始 group0 = 10 normal（只显7→应只揭 #8 到8）。点击真实 `.feed-roll-btn .roll-btn` 由 `qa-roll.js` 只替换 10 个 direct feed-card（P 引用不动）：group1 = 登录卡(#1)+6 normal(#2–#7)+3 hidden normal(#8–#10)（应只揭 #8/#9 → 8，留 #10）；group2 = 7 visible normal(#1–#7)+hidden ad(#8，带 `.bili-video-card__info--ad`)+2 hidden normal(#9/#10)（广告被 promoVideos hidden、保留 hidden attr；应跳过 #8 只揭 #9 →8，留 #10）；再点击回 group0。`window.__qaRoll.rerender()` 用同一 group 重新建新节点，验证 MutationObserver 重扫重揭；`window.__qaRoll` 暴露 group/generation/swaps/rerenders。带 anchor+autofill.js，但 global visible >=16 → `batches=0/scrollEvents=0`（不重复 autofill）。
- `roll-head-5col.html`（`?qa-roll=5col`，1440×900）：24 子项 = swipe + **12 feed-card** + 10 old P + anchor；nth(n+12) 隐藏 #11/#12。group0 全 normal → 可见10 = target10，不揭；group1 = 登录卡 + 9 visible normal(#2–#10) + 2 hidden normal(#11/#12) → 只揭 #11 到 target10，留 #12。换回 group0 → revealed 清空。
- `roll-head-autofill.html`（`?qa-roll=autofill`，1280×800）：上方 `.qa-above-fold` 600px 使 anchor 在视口下；grid = swipe + **10 head feed-card**（#1 登录、#2–#6 共5 normal、#7 登录、#8 隐藏 normal、#9 隐藏登录、#10 隐藏 skeleton[.bili-video-card 无标题]）+ anchor，无 P。揭 #8 后 head 可见已加载 normal=6<8（登录/无标题/skeleton 不计、不可揭）→ v1.0.2 autofill 才启动，1 批=2 normal+1 ad → 可见8；batches1、scrollEvents1、loadRequests1、scrollY0、anchor 复原、status total2=banners1+promoVideos1。`autofill.js` 的计数仍只认可见已加载 `.bili-video-card`。
- **已知坏基线**：`fixtures/baselines/BiliClean-v1.0.4.zip`（SHA-256 `32ad678484e940eb8769f69811842b5c33f96edf44d308115fd69807e1636e55`）。v1.0.4 无 reveal：初始头组只显7；换一换后只显6个新 normal，3个 nth-hidden 仍 display:none，old P 在 row2 补位 → 必失败。截图 `roll-head-v104-baseline.png`。

## 4. Harness 结构

- `helpers/extension-files.mjs`：读取真实 manifest/content_scripts，匹配 URL（Chrome match pattern），不复制源码；常量 `EXTENSION_DIR`、默认设置。
- `helpers/chrome-mock.mjs`：`FakeExtensionBrowser` —— 模拟 `chrome.storage.sync/local/session`（promise+callback、`onChanged` 广播到所有上下文）、`runtime.sendMessage`/`onMessage`、`tabs.query/sendMessage`、`action` 角标、`windows`。刻意按 Chrome 语义处理权限：**未声明 `tabs` 且无该站 host 权限时，`tabs.Tab.url` 不返回**（内容脚本也不能用 `chrome.tabs`）——这条曾直接暴露 popup 的不可达提示缺陷。`runtime.sendMessage` 会调用所有监听者（只取第一个响应），与 Chrome 一致。
- `helpers/jsdom-browser.mjs`：用 jsdom 加载真实内容脚本：在 `<head>` 顶部插入 `<style>`（CSS）与 `<script>`（按 manifest 的 world 分组为 IIFE，组内文件共享作用域），让脚本在 document_start 看到 loading 文档；提供 `window.chrome` mock；Mozilla/Chrome 的 popup 用真实 `chrome-extension://<id>/<default_popup>` URL + 只允许本地扩展文件的 `ResourceLoader`；classic service worker 在 Node `vm` 中执行并触发 install/activate/onInstalled 监听者。提供 `status()/waitForStatus()/setSettings()/openPopup()/reinjectContentScripts()` 等黑盒辅助。
- `helpers/visible.mjs`：jsdom 可见性 = 元素仍连接且自身/祖先 computed `display` 非 none、visibility 非 hidden/collapse、content-visibility 非 hidden、opacity 非 0（jsdom 无布局）；提供 `pollUntil`。真实几何由 E2E 检查。
- `helpers/popup-controls.mjs`：按 `data-testid` → 原生 checkbox/role=switch + accessible name 的回退查找开关、读取状态/统计/文案。
- `helpers/e2e-harness.mjs`：Edge `launchPersistentContext`（`--disable-extensions-except` + `--load-extension` + headless）、夹具路由与请求日志、SW 获取、tab/status 读取、真实 DOM 可见性/矩形、页面错误收集、截图目录等。
- `helpers/cdp-popup.mjs`：`chrome.action.openPopup()` 打开的**真实** popup 不是 Playwright Page；用 browser-level CDP `Target.attachToTarget`（非 flatten）+ `Target.sendMessageToTarget` 驱动，`Runtime.evaluate` 读取 DOM，`Input.dispatchMouseEvent`/`Input.dispatchKeyEvent` 做真实鼠标/键盘输入，`Page.captureScreenshot`/`Emulation.setEmulatedMedia` 做截图与深浅色验证。
- `helpers/layout.mjs`：v1.0.1 布局几何测量与不变量断言（可见直接子项按列数分行、同行 top 一致、列左缘/列宽、行 gap=20、横向溢出、与无扩展基线逐项比对）。
- `helpers/e2e-harness.mjs` 的夹具路由还提供 `https://www.bilibili.com/qa-layout-{4col,5col,hydrate}.html`（及 `example.com` 同路径作为无扩展基线）与 `/qa-layout.css`；另按上节 query 提供 `autofill-*.html`（含 `?qa-autofill=inline-live`）、`/qa-autofill.css`、`/qa-autofill.js` 与非首页路径的 autofill 夹具；`/?qa-fixed-ad=1` → `fixed-ad.html` + `/qa-fixed-ad.{css,js}`；`/?qa-inline-live=1` → `inline-live.html` + `/qa-inline-live.css`；`/?qa-roll={4col,5col,autofill}` → `roll-head*.html` + `/qa-roll.{css,js}`。
- `selftest/probe-*.mjs`：排查 harness 的手工探针（非验收断言），保留作可复现记录；`selftest/synthetic-extension/` 是只用于 harness 自检的合成扩展。
- `selftest/live-home-probe.mjs`（**可选、需网络、不参与 npm test**）：只读打开公开首页，报告指定 viewport 下真实容器直接子项类名、grid 列、computed margin/top，并可 `--extension` 观察加载扩展后的情况；`selftest/probe-layout.mjs [--old|--new]` 可手工在坏基线与当前扩展上跑布局夹具；`selftest/generate-layout-fixtures.mjs` 是夹具生成脚本。

### 已知 harness 限制（在 QA 报告“残余风险”中也记录）

- jsdom 没有布局引擎，也只有一个 JS world：可见性仅按 CSS 计算，几何/遮挡/`getBoundingClientRect` 只能在 Edge E2E 验证；“isolated vs MAIN world” 用分组 IIFE 近似（夹具无页面脚本，不会与内容脚本共享变量）。
- jsdom 不执行 true Chrome 的 CSS 滚动条/视口行为，popup 的 340px 宽度与真实点击/键盘/深浅色以 E2E 为准。
- jsdom 的 service worker 只支持 classic 脚本（当前 manifest 是 classic）；E2E 加载真实 SW。
- E2E 用 Playwright `context.route` 提供夹具而不是 host-resolver：URL 源是真实的 `https://*.bilibili.com`，content_scripts 匹配、chrome.storage、chrome.action、SW、popup 都是真实 Chrome 行为；区别只是未经过 DNS/TLS 网络栈。所有网络请求都记录并断言仅访问夹具 URL。
- E2E 的 action popup 通过 SW 的 `chrome.action.openPopup()` 打开（Chrome 127+ 对普通扩展可用）；headless 屏幕高度受限，popup 视口有时为 370×514 并带竖向滚动（`.app`/body 仍为 340px），非产品布局缺陷。
- 确定性验收不做登录态/线上功能验证；只在取材时做了未登录只读 live 探针（`fixtures/BILIBILI-LIVE-EVIDENCE.md`）。真实站点实验组/改版风险仍无法由夹具完全代表；线上 1440 的 hydrated DOM 与 1280 并不相同，`layout-5col` 是为覆盖真实 5 列规则而构造的混合序列，不是某一时刻线上 DOM 的逐节点快照。
- 布局夹具把直接卡片高度统一为 228px、只保留 CSS 规则相关节点；不测真实图片懒加载、卡片内部高度差异、滚动后的 header 行为；行 top/列宽/行 gap 在夹具内是确定性的。
- 自动补齐夹具的“网络”是本地 30ms append，不是真实 B 站 API；批次固定 3 张（2 正常+1 广告）、共 3 批。它忠实模拟了「只有 anchor 在视口 + scroll 事件才加载」「初始滚动位置 0」「anchor 在折下」「换一换产生新节点」这些可观察前提，但不代表线上所有加载形态/列数/登录态广告数；线上 6 卡场景未由 QA 复现（builder/lead 的 live 观察见 QA 报告残余风险）。目标列数×2 由 builder 实现；5 列 10 由 `autofill-5col` 单独验证。
- v1.0.4 的推荐直播夹具是依据 lead 的公开 live 抓取重建的脱敏结构（不是 QA 独立 live 复现）；纯夹具没有 `.recommended-swipe`，因此只测 v1.0.4 隐藏/恢复/计数与守卫；协同夹具把 1 个 live 外卡混入首屏作为第 8 槽。夹具中的非推荐 live、标题含直播中的普通卡、live 链接普通卡是刻意负例；实际线上不同登录态/实验组可能出现不同 DOM/卡片结构，见 QA 报告残余风险。
- v1.0.5 的换一换夹具以 layout-bilibili.css 的真实 nth-of-type(n+9)/(n+12) CSS 决定可见性，初始 `recommended-swipe` 第一个 div 用于还原 live 中 feed-card 的 nth-of-type 偏移；夹具把 4col 的 10 个 head feed-card / 5col 的 12 个视为固定，再按 lead 抓到的换后结构（1 登录+6 可见+3 hidden 等）建模。真实线上 head 数量/登录卡位置/隐藏数量可能不同；本套件不验证 live 登录态下的实际点击（由 lead/builder 自测）。

## 5. 失败排查

1. 先看 `tests/artifacts/last-run-*.tap` 中失败的 subtest 与错误栈；`npm run test:unit -- --test-name-pattern="..."` 或 `node --test --test-concurrency=1 --test-name-pattern="关键字" e2e/popup.test.mjs` 可单独复跑。
2. E2E 需要 Edge 路径可执行；如不在默认路径，设置环境变量 `BILICLEAN_EDGE`。
3. 若扩展文件刚更新，重新 `npm test`；`unit/deliverables` 的 SKIP 会在 `README.md`、`docs/QA-REPORT.md`、`dist/BiliClean-v1.0.5.zip` 出现后自动启用。若版本升级，请同时改 `helpers/extension-files.mjs` 的 `EXPECTED_VERSION` / `EXPECTED_ZIP_NAME`（静态、popup、e2e 与交付检查都引用它）。
4. 不要把 `selftest/` 的通过当成产品通过，也不要把 SKIP 当成 PASS。
