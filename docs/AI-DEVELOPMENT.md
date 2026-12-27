# AI 全程开发说明

**项目**：BiliClean · 哔哩净化 **v1.0.5** ｜ **开发日期**：2026-12-26（v1.0.0–v1.0.1）、2026-12-27（v1.0.2–v1.0.5 与发布） ｜ **公开发布**：2026-12-27  
**声明**：本项目由 AI 全程开发。人类用户仅提出产品需求、反馈使用问题并授权发布，没有参与代码、测试、界面或文档的编写。

## 需求与授权

用户提出的原始需求为：

> 请你作为项目经理帮忙开发一款去除网页版Bilibili广告和推广视频的Chrome插件。我只向你提出需求，而你作为项目经理可以分配子代理分别完成代码编写与测试验收的工作。已经授予你完全权限。

2026-12-26 交付 v1.0.0 后，用户反馈了首页布局问题：首次打开哔哩哔哩时第二排视频左右错位，刷新几次后会恢复。用户提供了实机截图，但未提供代码或测试。AI 团队在真实 Edge + 未登录首页上复现并定位根因，完成 v1.0.1 修复、新增回归测试并重新打包。

2026-12-27，用户授权将插件上传至其 GitHub 账号，并要求在仓库中注明项目由 AI 全程开发。

同日使用 v1.0.1 时，用户反馈首页首屏在隐藏推广后默认只显示 6 个视频卡，正常应显示 8 个（4 列 × 2 行），需要调整懒加载。用户经确认指“刚打开首页、尚未滚动时不足 8 个”。AI 团队在公开未登录首页实测了不改变滚动位置的 `.load-more-anchor` 预加载方式，builder 实现首页首屏自动补齐，qa 新增 17 项回归并将 v1.0.1 保留为 known-bad 基线，完成 v1.0.2 并更新 GitHub 仓库与 Release。

随后用户又发来截图：首页右侧“换一换”下方有一个小方形游戏广告（“三国志 王道天下”），点击会打开广告页。AI 项目经理从当前 B 站首页 JS 的 `FixedAdCard` 组件与 CSS 确认，这是大卡关闭/频次受限后显示的 `.fixed-card > .btn-ad` 38×38 图标；v1.0.2 仅隐藏了 `.palette-button-adcard`，漏了 `.fixed-card` 根与 `.btn-ad`。builder 用 `.palette-button-wrap .fixed-card` 与 `.palette-button-wrap .btn-ad` 做作用域限定的修复，qa 新增 8 项三态回归并用 v1.0.2 基线证明旧版仍可点开广告，完成 v1.0.3 并更新发布。

之后用户再发来截图：首页推荐网格第二排混入了一张“直播中”卡片，用户认为本不该出现。AI 项目经理在公开未登录首页滚动复现并抓到真实 DOM：主网格 `.container.is-version8 > .bili-feed-card` 内是 `.bili-live-card.is-rcmd`（没有 `.bili-video-card`），旧规则仅覆盖视频卡/广告徽标，所以漏出。builder 增加结构限定的 `FEED_LIVE_SELECTOR` 并归入 `promoVideos`、隐藏整个 `.bili-feed-card` wrapper；qa 新增 9 项直播卡与自动补齐协同回归，并以 v1.0.3 基线证明旧版漏出，完成 v1.0.4 并更新发布。

随后用户反馈：每次点击首页“换一换”，实际只刷新 6 个视频卡（正常应为 8）。AI 项目经理用真实 Edge 未登录首页给点击前的 DOM 节点打标并对比，发现 B 站将 `.container.is-version8` 的直接 `.feed-card` 推荐组（10 个）整组替换，其中 6 个可见正常视频、1 个登录引导卡、3 个正常视频被适配旧轮播布局的 `nth-of-type` CSS 隐藏；旧的下方 `.bili-feed-card` 顶进前两排，所以看起来只刷新 6 个。builder 新增 head 组补齐：只揭被 B 站 CSS 隐藏且仍属本次刷新的最小数量正常 `.feed-card`，补到列数×2；qa 新增 11 项换一换回归并以 v1.0.4 证明旧版 6 卡失败，完成 v1.0.5 并更新发布。

除上述需求、缺陷反馈与发布授权外，没有人工提供的代码、设计稿、测试用例、文案或实现约束。

## 参与角色与分工

| 角色 | 承担者 | 职责与产出 |
| --- | --- | --- |
| 项目经理 / 集成负责人 | **DeepSeek Harness 中的 AI 项目经理（lead）**，运行于 `deepseek-flash` 模型 | 需求拆解、范围与安全边界、编写 `PROJECT_BRIEF.md`、确定验收口径、分派子代理、审阅实现与证据、排查 v1.0.1 布局 / v1.0.2 首屏补齐 / v1.0.3 固定广告图标 / v1.0.4 信息流直播卡 / v1.0.5 换一换 head 组的根因、维护用户文档、生成发布包并完成发布 |
| 实现子代理（builder） | **AI 子代理** | 独立编写 `extension/` 下 14 个扩展文件与图标、`docs/IMPLEMENTATION.md`；完成 v1.0.1 网格布局修复、v1.0.2 首屏自动补齐状态机、v1.0.3 `FixedAdCard` 三态覆盖、v1.0.4 信息流直播卡结构规则与 v1.0.5 head 组揭卡补齐，并在真实 Edge 中做多宽度 live/夹具验证 |
| 验收子代理（qa） | **AI 子代理** | 独立设计验收矩阵、编写脱敏夹具与自动化测试并在真实 Edge 中执行；发现并记录 v1.0.0 的三项缺陷，编写 v1.0.1 的 15 项布局回归、v1.0.2 的 17 项首屏补齐检查、v1.0.3 的 8 项固定广告三态回归、v1.0.4 的 9 项信息流直播回归与 v1.0.5 的 11 项换一换补齐检查；产出 `tests/` 与 `docs/QA-REPORT.md`，不修改扩展源码 |
| 人类用户 | 需求方和发布授权方 | 提出产品需求、反馈布局与懒加载问题并授权上传 GitHub；不是开发者、测试者或文档作者 |

## 协作过程

1. **需求与简报**：AI 项目经理把产品需求展开为可实现、可验收的规格，明确四类过滤范围、权限最小化、隐私、计数与开关行为、失败开放策略、真实浏览器验收与交付物，并写入 [项目简报](../PROJECT_BRIEF.md)。
2. **并行分工**：AI 项目经理同时分派 builder 与 qa。builder 独占 `extension/`；qa 独占 `tests/` 与验收报告。目录所有权写入简报，验收方不得通过修改源码让测试通过。
3. **调研与实现**：builder 先对 2026-12-26 的公开 B 站首页、搜索页和视频页做结构抽查，再实现纯 JS/CSS/HTML 的 Manifest V3 扩展、中文弹窗、本地 PNG 图标与实现笔记。规则只认明确广告徽标、卡片级投放链接和已知广告槽，不按标题或 UP 主猜测。
4. **独立验收（v1.0.0）**：qa 编写脱敏真实结构夹具、jsdom 黑盒测试、真实 Edge 159 未打包扩展 E2E、真实 `chrome.action` 弹窗与 CDP 输入验证。验收期间发现并记录 3 个问题（不可达提示、属性重扫的未定义变量、弹窗分类统计不可见），均由 builder 修复后复验；v1.0.0 最终 56/56 通过。
5. **用户反馈与根因定位**：用户反馈首次打开首页时第二排卡片错位。AI 项目经理用真实 Edge 和未登录 `https://www.bilibili.com/` 复现：B 站 hydrate 后 `.container.is-version8` 的直接子项混用了 `.feed-card`、`.bili-feed-card`、`.bili-video-card`、`.load-more-anchor` 等类型；B 站按 `nth-of-type` 设置的 22px / 40px 顶部外边距只被旧规则从 `.feed-card` 上覆盖，非 `.feed-card` 子项仍带间距；刷新时 DOM 类型分布变化，所以偶发恢复。
6. **v1.0.1 修复与回归**：builder 把隐藏推荐轮播后的布局补偿改为作用于网格的所有直接子项，并补上 `.container.is-version8` 无条件标记逻辑；版本升到 1.0.1。qa 另建布局夹具（复刻公开首页 CSS 的断点、5/4 列、`nth-of-type` 规则与分段 hydration），新增 15 项布局回归，并把 v1.0.0 发布包保留为 `tests/fixtures/baselines/` 的 known-bad 基线，自动验证旧版在 1280px 出现 3+1 的 22px 错位、1440px 出现 4+1 的 40px 错位，而 1.0.1 在 1280/1366/1399/1400/1440/1600 全部对齐。
7. **v1.0.1 验收与发布**：冻结源码后由项目经理生成 v1.0.1 发布包，qa 重新执行全量验收：**71 项测试 71 通过，0 失败，0 跳过**（unit 45/45 + 真实 Edge E2E 26/26）。随后创建 GitHub 仓库、标签与 Release，附发布包及 SHA-256 校验文件。
8. **v1.0.2 首屏自动补齐**：用户反馈隐藏推广后首屏只显示 6 个普通视频卡，正常应为 4 列 × 2 行共 8 个。项目经理与用户澄清后，在真实 Edge 的公开未登录首页验证：B 站每次懒加载约 12 张、含广告；给 `.load-more-anchor` 临时加 `relative + transform` 移入视口并派发 `scroll` 事件可以触发下一批，且 `scrollY` 保持 0。builder 实现仅首页、仅隐藏轮播后的补齐状态机：按 computed 列数 × 2 设目标（4→8、5→10），等 DOM 稳定后测可见的已加载 `.bili-video-card`，不足则最多 3 次尝试（每次至多 2 个延迟 250ms 的 scroll，失败间隔 800/1200ms），达到目标、关闭开关、换页或 `换一换` 时正确收尾，样式还原。qa 新增 6 项夹具自检 + 11 项真实 Edge E2E，并证明 v1.0.1 基线在 4 列 6 卡时不补齐、v1.0.2 能补到 8。
9. **v1.0.2 验收与发布**：qa 在冻结源码与发布 zip 上重新执行全量验收：**88 项测试 88 通过，0 失败，0 跳过**（unit 51/51 + 真实 Edge E2E 37/37）。更新 GitHub `main`、标签 `v1.0.2` 与 Release，附发布包和 SHA-256 校验文件。
10. **v1.0.3 固定广告图标修复**：用户发来首页右侧红圈截图，指出小方形游戏广告点击会打开广告页。项目经理抓取并阅读首页 bundle `index-48c13370.js` 的 `FixedAdCard` 组件、对应 CSS 与已保存的 live DOM：大卡第一态被 `.palette-button-adcard` 覆盖，但关闭/频次受限后组件只渲染 `.fixed-card > .btn-ad`（38×38 图标、点击 `window.open(jump_url)`）与 `.line`，旧规则漏网。builder 在 `PAGE_AD_SELECTORS` 新增作用域限定的 `.palette-button-wrap .fixed-card`（主修复，整块广告 wrapper 隐藏、不留空白）与 `.palette-button-wrap .btn-ad`（防御 fallback），不全局匹配 `.fixed-card` 或 `.btn-ad`，不影响稍后再看、换一换、刷新、回到顶部等正常按钮；版本升 1.0.3。qa 新建三态夹具和 5 项真实 Edge E2E + 3 项静态/夹具检查，证明 v1.0.2 基线仍可见可点旧 `.btn-ad`、v1.0.3 隐藏且点击穿透不到广告。
11. **v1.0.3 验收与发布**：qa 在冻结源码与发布 zip 上重新执行全量验收：**96 项测试 96 通过，0 失败，0 跳过**（unit 54/54 + 真实 Edge E2E 42/42）。更新 GitHub `main`、标签 `v1.0.3` 与 Release，附发布包和 SHA-256 校验文件。
12. **v1.0.4 信息流直播卡修复**：用户发来首页红圈截图，指出推荐网格第二排混入了一张“直播中”卡片。项目经理在公开未登录 live 首页滚动复现并抓取 DOM：这是 `.container.is-version8 > .bili-feed-card > .bili-live-card.is-rcmd`（外层 `.bili-feed-card` 是网格直接子项，内层直播卡含 `.bili-live-card__wrap`、live.bilibili.com 图片链接、“直播中”标签，无 `.bili-video-card`）。builder 新增结构限定的 `FEED_LIVE_SELECTOR = '.container.is-version8 .bili-feed-card > .bili-live-card.is-rcmd'`，在 `promoVideos` 下把整个 `.bili-feed-card` wrapper 隐藏；不按文案/链接猜测，不隐藏独立直播区、普通视频卡或非推荐直播；popup 描述补充“混入信息流的直播”。qa 新增 3 项夹具/静态检查 + 6 项真实 Edge E2E（含隐藏直播后自动补齐到 8 的协同证明），并用 v1.0.3 基线证明旧版漏出直播 wrapper。
13. **v1.0.4 验收与发布**：qa 在冻结源码与发布 zip 上重新执行全量验收：**105 项测试 105 通过，0 失败，0 跳过**（unit 57/57 + 真实 Edge E2E 48/48）。更新 GitHub `main`、标签 `v1.0.4` 与 Release，附发布包和 SHA-256 校验文件。
14. **v1.0.5 换一换补齐**：用户反馈每次点击“换一换”实际只刷新 6 个视频卡（正常应为 8）。项目经理用真实 Edge 未登录首页在点击前给 DOM 节点打标，确认 B 站把主网格的直接 `.feed-card` head 组（10 个）整组替换：新组里 6 个可见正常视频、1 个登录引导卡、3 个已加载正常视频被旧轮播布局的 `.feed-card:nth-of-type(n+9){display:none}` 隐藏；下方旧 `.bili-feed-card` 被顶进前两排，所以看起来只刷新 6 个。builder 新增 `REVEAL_ATTR` 与 `applyHeadRevealHints`：仅首页且 feed-fixed 时，先清除旧标记，只统计直接 `.feed-card` 子项中可见且已加载的普通 `.bili-video-card`；不足列数×2 时按 DOM 顺序把被 B 站 CSS 隐藏、仍含已加载正常视频且未被扩展隐藏的最小数量 `.feed-card` 加上 `data-biliclean-revealed="1"`，由 scoped CSS 仅覆盖 `display:none` 为 `block !important`；只揭到刚好达标，广告隐藏卡永不复活，banners/master off、换页或换一换重渲染后自动重算清理；与 v1.0.2 全局自动补齐解耦且按需 fallback。
15. **v1.0.5 验收与发布**：qa 在冻结源码与发布 zip 上重新执行全量验收：**116 项测试 116 通过，0 失败，0 跳过**（unit 60/60 + 真实 Edge E2E 56/56）。更新 GitHub `main`、标签 `v1.0.5` 与 Release，附发布包和 SHA-256 校验文件。

## 可核验结果

| 项目 | 结果 | 证据 |
| --- | --- | --- |
| 自动化验收 | **116 / 116 通过**，0 失败，0 跳过（unit 60，e2e 56） | [QA 验收报告](QA-REPORT.md)、[测试说明](../tests/README.md) |
| v1.0.1 布局回归 | 4 列 @1280/1366/1399、5 列 @1400/1440/1600；分段 hydrate、banners 开关恢复原布局、旧版 known-bad 必失败 | [QA 验收报告](QA-REPORT.md) §5、§7 |
| v1.0.2 首屏补齐 | 4 列 6→8、5 列 8→10；scrollY 保持 0；anchor 样式还原；不无限加载；开关/路由/无 anchor/加载无响应/换一换；v1.0.1 known-bad 必失败 | [QA 验收报告](QA-REPORT.md) §5、§7 |
| v1.0.3 固定广告三态 | `.fixed-card` 大卡/悬浮卡/关闭后的 `.btn-ad` 全部隐藏；正常侧栏按钮保留；`pageAds`/总开关恢复；v1.0.2 known-bad 必失败 | [QA 验收报告](QA-REPORT.md) §5、§7 |
| v1.0.4 信息流直播卡 | `.bili-feed-card > .bili-live-card.is-rcmd` 整格隐藏、计 promoVideos；普通视频/独立直播/非推荐 live 保留；promoVideos 与总开关恢复；隐藏后自动补齐到 8；v1.0.3 known-bad 必失败 | [QA 验收报告](QA-REPORT.md) §5、§7 |
| v1.0.5 换一换补齐 | 初始/点击换一换后只揭最小数量的 B 站 CSS 隐藏新视频至 8（4 列）或 10（5 列）；hidden 广告不复活；旧 P 不顶进前两排；连续点击/重渲染/开关/路由清理；head 揭尽仍不足才走 v1.0.2 autofill；v1.0.4 known-bad 必失败 | [QA 验收报告](QA-REPORT.md) §5、§7 |
| 真实浏览器验收 | Windows 11 + Microsoft Edge 159.0.4402.78，真实未打包扩展、service worker、action popup、真实键盘输入 | `tests/e2e/`、`docs/QA-REPORT.md` |
| 发布包 | 14 个文件，54,848 bytes，zip 根目录直接含 `manifest.json`，v1.0.5 | [发布包](../dist/BiliClean-v1.0.5.zip)、[SHA-256](../dist/SHA256SUMS.txt) |
| 发布包验收 | 解压到临时目录后用真实 Edge 加载成功，首页夹具实际隐藏 5 个目标 | [QA 验收报告](QA-REPORT.md) §7 |
| 权限 | 仅 `storage`；无 `tabs`、`webRequest`、`host_permissions` 或远程代码 | `extension/manifest.json`、[实现说明](IMPLEMENTATION.md) |
| 真实站点抽查 | builder 对公开未登录首页/搜索/视频页面做只读结构抽查；v1.0.1 live 首页在 1140–1600px 多宽度、重复刷新、动态改宽和滚动加载下对齐；v1.0.2 live 首页 1280/1440 已加载卡数 ≥ 目标、未误触发补齐；lead 在 live 未登录首页临时隐藏 9 张已加载卡（可见已加载卡 15→6）后，扩展约 4 秒后自动加载下一批至可见 13、`scrollY` 保持 0、anchor 样式还原；v1.0.3 builder 用当前首页 JS/CSS 源证据 + live 注入 `.fixed-card > .btn-ad` 验证三态；v1.0.4 lead 在 live 未登录首页滚动复现真实 `.bili-feed-card > .bili-live-card.is-rcmd` 并抓取 DOM；v1.0.5 lead 用点击前后 DOM 打标复现换一换只换 6 个；builder live 1280 多次点击均补到 8（初始 7→8 只揭 1 个；换一换后 6→8 只揭 2 个，旧 P 留第3排） | [实现说明](IMPLEMENTATION.md) §9、§11–§14；QA 验收报告 §5 |

发布包 SHA-256：

```text
3b4e52d1949c4b8e1d55beb4b7805b8a44cc94dfb0ea066405821c1e3137bcf5
```

## 真实性与边界声明

- **AI 开发、无人工代写**：扩展代码、样式、图标、测试、夹具、README、实现说明、QA 报告与本说明均由 AI 生成；人类用户只提出需求、反馈问题并授权发布，没有人工编写的代码或测试需要单独署名。
- **真实浏览器验证**：自动化验收在 Windows 11 + Microsoft Edge 159 的真实未打包扩展环境中执行，并非只有静态模拟；测试页面使用本机夹具与 Playwright 路由，不登录线上账号、不依赖外网。
- **公开站点抽查**：开发过程中对公开未登录的 B 站首页、搜索页、视频页做过只读 DOM 抽查，并记录日期；这些页面实时变化，不作为可重复的自动化测试依赖。
- **未实测范围**：自动化浏览器验收只使用 Microsoft Edge 159（Chromium）与离线夹具；用户实机环境为 Chrome，但修复后的 v1.0.5 未在 Google Chrome 上重新执行自动化验收。用户登录态下“首屏 8 个槽中 2 个推广被隐藏后仅 6 卡”的精确状态未在未登录 live 复现，自动补齐由真实结构的脱敏夹具与公开未登录首页的加载机制验证；v1.0.3 的 `.btn-ad` 小图标未在未登录 live 中自然出现（来自首页 bundle/CSS 的真实组件结构 + live 注入状态与三态夹具）；v1.0.4 的 `.bili-feed-card > .bili-live-card.is-rcmd` 已在 live 未登录首页真实出现并抓取 DOM，之后用该真实结构的脱敏夹具与自动补齐协同用例验收；v1.0.5 的换一换 head 组已在 live 未登录首页打标复现（点击前 10 个 `.feed-card`，B 站 nth CSS 隐藏后 3 个），builder 实测 1280 连续换一换能补到 8；1440 live 若换一换返回 1 个登录引导卡+9 个正常视频且无隐藏候选，则只能显示 9（登录占位），不要强行造卡或重复加载。Firefox、Safari、移动端不在本版支持范围。登录态专属页面、番剧页、动态页的更多广告形态未逐一线上验证；不拦截网络请求，不处理片内广告、口播或 UP 主商单。
- **已知产品边界**：规则依赖当前 B 站 DOM；未识别的新版式采用失败开放（可能漏清，不会猜测隐藏）。详细限制与残余风险见 [README](../README.md)、[实现说明](IMPLEMENTATION.md) 与 [QA 验收报告](QA-REPORT.md)。

## 许可

本项目原创代码与文档采用 MIT License（见 [LICENSE](../LICENSE)）。项目不随包分发第三方代码或资源；公开研究与参考项目仅在 README 中列明，未复制其代码。
