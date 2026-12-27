# BiliClean · 哔哩净化

> **AI 全程开发声明**：BiliClean（哔哩净化）由 **AI 全程开发**。DeepSeek Harness 中的 AI 项目经理（lead）负责需求分析、方案与验收标准、代码审阅、集成和发布；AI 实现子代理（builder）负责扩展编码与实现文档；AI 验收子代理（qa）负责独立编写并执行测试。人类用户仅提出需求、反馈问题并授权发布，未参与代码或测试的编写。详见 [AI 全程开发说明](docs/AI-DEVELOPMENT.md)。

**把注意力留给真正想看的内容。**

BiliClean（当前版本 **v1.0.5**）是一款面向桌面 Chrome / Edge 的 **Manifest V3** 扩展，用于隐藏哔哩哔哩网页版中的商业广告、带明确广告标记的推广视频与推广位。它只处理页面上的广告标记，不按标题、UP 主或内容喜好猜测，也不修改视频播放器、评论和弹幕。

GitHub 仓库：[whatsup114514/biliclean](https://github.com/whatsup114514/biliclean)　｜　[Releases](https://github.com/whatsup114514/biliclean/releases)

![BiliClean 弹窗（明亮模式）](docs/screenshots/popup-light.png)

## 功能

- **推广视频卡片**：隐藏首页、搜索、视频推荐与动态中带广告徽标或明确投放链接的卡片；同时隐藏混入首页推荐网格的直播推荐卡（`.bili-feed-card > .bili-live-card.is-rcmd`）；搜索页会连同所在网格单元一起隐藏，不留空列。
- **首页横幅与轮播**：隐藏首页顶部横幅、推荐轮播与分区推广卡，同时保留顶部导航、频道栏和普通视频卡片。
- **页面广告位**：隐藏视频页、番剧页等位置标注明确的站内广告槽和浮动广告卡，以及首页右侧 `FixedAdCard` 的大卡、悬浮卡和关闭后的 `.btn-ad` 小图标。
- **搜索课程推广**：隐藏搜索结果网格中的付费课程商品卡（链接含 `/cheese/play/`），可在弹窗中单独关闭。
- **首页首屏自动补齐**：隐藏首页轮播与推广后，如果首屏推荐不足两行（4 列时即 8 个普通视频卡），会临时把 `.load-more-anchor` 移入视口并触发 B 站自己的懒加载，不改变页面滚动位置；补到目标数量后立即停止。
- **“换一换”完整刷新**：B 站首屏的 `.feed-card` 推荐组本来会被响应式 CSS 按轮播占位布局截掉一部分；隐藏轮播后，扩展会把被截掉且仍属于本次刷新的正常视频卡按需放开，使初始首屏和每次“换一换”都至少补齐到当前列数×2 个新视频卡（4 列=8），且不会把广告重新放出来。
- **即时可控**：总开关加四个分类开关，切换立即生效，刷新后保留设置；弹窗显示当前页面各分类的清理数量，工具栏角标同步显示当前标签页的清理总数。
- **本地运行**：不发起网络请求，不加载远程代码，不收集或上传任何浏览数据。

| 弹窗（深色模式） | 搜索页夹具（隐藏后） |
| --- | --- |
| ![BiliClean 弹窗（深色模式）](docs/screenshots/popup-dark.png) | ![搜索页隐藏广告和课程推广后的网格](docs/screenshots/search-after.png) |

> 截图来自离线测试页面与真实 Edge 扩展环境；画面中的视频与账号均为脱敏夹具内容。

## 更新记录

### v1.0.5

- 修复点击“换一换”实际只刷新 6 个新视频卡的问题。B 站首屏的 10 个直接 `.feed-card` 推荐项中，部分新视频被适配旧轮播布局的响应式 CSS 隐藏，而旧的下方推荐会顶进空位，看起来只刷新了 6 个。
- 新增 head 组补齐：隐藏轮播后，统计 `.container.is-version8 > .feed-card` 中可见且已加载的普通视频卡，只把被 B 站 CSS 隐藏、仍含正常视频的最小数量恢复显示，达到当前列数×2 即停；不复活被广告规则隐藏的卡，不改默认设置或消息接口。
- 支持初始首屏与重复点击“换一换”后重新补齐、5 列目标 10、`banners` / 总开关 / 路由切换时清理；按需与 v1.0.2 的首屏懒加载补齐协同。
- 新增 11 项 head 换一换补齐回归（3 项夹具/静态检查 + 8 项真实 Edge E2E），并用 v1.0.4 基线证明旧版只显示 6 个新视频、旧推荐被顶入前两排。

### v1.0.4

- 修复首页推荐网格中混入的直播推荐卡（`.bili-feed-card > .bili-live-card.is-rcmd`）未被过滤的问题；隐藏整个 `.bili-feed-card` 网格单元，不留空位，并归入“推广视频”开关。
- 规则只匹配主推荐网格里的 `.bili-feed-card > .bili-live-card.is-rcmd` 真实结构，不按“直播中”文案或 `live.bilibili.com` 链接猜测；独立直播板块、普通视频卡和非推荐直播卡保留。
- 与 v1.0.2 首屏自动补齐协同：直播卡被隐藏后若已加载普通视频卡仍不足当前列数×2，继续自动补齐到目标。
- 新增 9 项信息流直播卡与自动补齐协同回归（3 项夹具/静态检查 + 6 项真实 Edge E2E），并用 v1.0.3 基线证明旧版会漏出直播 wrapper。

### v1.0.3

- 修复首页右侧固定游戏广告关闭/频次受限后的 `.btn-ad` 小图标仍可见、点击会打开广告页的问题；现在隐藏整个 `.palette-button-wrap .fixed-card` 广告容器及 `.palette-button-wrap .btn-ad`，并保留同区域稍后再看、换一换、刷新与回到顶部等正常按钮。
- 新增 8 项固定广告三态回归（3 项夹具/规则检查 + 5 项真实 Edge E2E），并用 v1.0.2 已知缺陷基线证明旧版小图标仍可点击、新版已消除。

### v1.0.2

- 新增首页首屏自动补齐：隐藏推广后可见视频卡不足“当前列数 × 2”（4 列为 8、5 列为 10）时，自动触发 B 站下一批推荐加载至目标数量；不滚动页面，加载后恢复 `.load-more-anchor` 的原样式与位置。
- 自动补齐只在首页、启用扩展且隐藏了推荐轮播后生效；每次不足状态最多 3 次尝试，目标达到、关闭开关、切换路由或加载不响应时都会停止或静默。
- 新增 17 项首页补齐与夹具检查（6 项 unit + 11 项真实 Edge E2E），并用 v1.0.1 基线验证旧版 6 卡不补、新版可补齐。

### v1.0.1

- 修复首次打开首页时，推荐轮播隐藏后，B 站网格中混排的 `.feed-card`、`.bili-video-card`、`.bili-feed-card`、`.load-more-anchor` 等直接子项残留不同顶部外边距（22px / 40px），导致第二排视频左右错位的问题；现在隐藏轮播期间统一网格内直接子项的顶边，行间距保持一致。
- 新增多列宽、分阶段 hydration、分类开关恢复原布局、旧版已知缺陷可复现的布局回归测试。

### v1.0.0

- 首个版本：推广视频卡片、首页横幅与轮播、页面广告位、搜索课程推广过滤，以及弹窗开关、统计和工具栏角标。

## 安装

系统要求：Windows / macOS / Linux 上的桌面 Chromium 浏览器，**Chrome 120 或更新版本**（也兼容同代 Edge）。无需构建，也无需安装任何运行时依赖。

### 使用发布包（推荐）

1. 下载发布包 [BiliClean-v1.0.5.zip](dist/BiliClean-v1.0.5.zip)（也可从 [GitHub Release](https://github.com/whatsup114514/biliclean/releases/tag/v1.0.5) 下载；校验值见 [dist/SHA256SUMS.txt](dist/SHA256SUMS.txt)）。
2. 将 zip 解压到一个独立文件夹，确认文件夹内直接包含 `manifest.json`。
3. 在 Chrome 地址栏打开 `chrome://extensions`，打开右上角的 **开发者模式**，点击 **加载已解压的扩展程序**，选择第 2 步的文件夹。Edge 对应页面为 `edge://extensions`。
4. 点击浏览器工具栏的拼图图标，将 **BiliClean · 哔哩净化** 固定到工具栏。
5. 打开哔哩哔哩页面，或**刷新已经打开的 B 站标签页**。扩展只会在页面加载时注入，所以安装前已打开的标签页需要刷新一次。

> 请加载“解压后的文件夹”，不要直接把 zip 或 `extension/` 压缩包拖进扩展管理页。

### 直接从源码加载

在 `chrome://extensions` 的“加载已解压的扩展程序”中选择本仓库的 [extension](extension/) 目录（包含 `manifest.json` 的那一层）即可。源码目录与发布包内容一致。

### 从旧版升级

将新版 `extension/` 文件夹（或新解压的发布包）替换到之前加载的位置，然后在 `chrome://extensions` 点击 BiliClean 卡片上的“重新加载”，再刷新已打开的哔哩哔哩页面。弹窗标题栏应显示 `v1.0.5`。

## 使用

点击工具栏里的 BiliClean 图标打开弹窗：

- 顶部状态卡显示当前页面是“已清理 N 处推广”“当前页面很干净”或已暂停；有结果时按分类展示数量。
- **总开关**关闭后，页面立即恢复原样，四个分类设置保留；重新打开即重新扫描当前页面。
- 四个分类开关默认全部开启，可分别控制：

| 开关 | 设置键 | 默认 | 会隐藏什么 |
| --- | --- | --- | --- |
| 推广视频 | `promoVideos` | 开 | 带明确广告徽标或投放参数/链接的视频卡片与推荐项，以及混入首页信息流的直播推荐卡 |
| 首页横幅 | `banners` | 开 | 首页顶部横幅、推荐轮播、首页推广位 |
| 页面广告 | `pageAds` | 开 | 播放页等位置明确标注的广告槽、浮动广告卡 |
| 搜索课程推广 | `courseCards` | 开 | 搜索结果网格中指向 `/cheese/play/` 的付费课程商品卡 |

- 设置保存在浏览器自己的 `chrome.storage.sync` 中（键名 `settings`）。登录 Chrome 同步账号时，由浏览器负责同步设置。
- 修改设置不需要刷新页面；在非 B 站页面也可以调整设置，将在打开 B 站页面后生效。
- 如果 B 站页面是在安装或更新扩展之前打开的，弹窗会提示刷新后再试。

## 判定原则与安全设计

BiliClean 宁愿漏掉一条不认识的广告，也不隐藏正常内容。规则只认可验证过的明确信号：

- 广告徽标：`.bili-video-card__stats--ad`、`.bili-video-card__info--ad`、`.bili-video-card__info--creative-ad`，或统计栏里完整的“广告 / 赞助 / 推广”文字；
- 卡片内的广告投放链接：`cm.bilibili.com` 或带 `creative_id` 查询参数；
- 已知的明确广告槽类名，例如 `.ad-report`、`#slide_ad`、`.video-card-ad-small`、`.palette-button-adcard` 等；
- 首页专属容器中的横幅与轮播；通用 `.vui_carousel` / `.carousel-area` 类名只在首页 header / 推荐轮播上下文中才会命中；
- 搜索上下文中，卡片内链接指向 `/cheese/play/` 的课程商品卡。

以下内容**不会**被当作广告：标题、UP 主名或简介里出现“广告”“推广”“赞助”等词；单独的 `trackid`、`spmid`、`caid` 或 `data-loc-id` 参数；视频播放器、评论区、弹幕、普通推荐卡片和直播推荐。

实现上只给命中元素加 `data-biliclean-hidden` 属性并用 CSS 隐藏，**从不删除页面 DOM 节点**，以免破坏 Vue 的列表更新导致图片、标题错位。规则按元素独立容错，单个规则异常或遇到未知版式时按 fail-open 处理：不隐藏、不持续刷控制台错误。

## 隐私与权限

| 项目 | 说明 |
| --- | --- |
| 权限 | `manifest.json` 中只申请 `storage`；没有 `tabs`、`webRequest`、`cookies`、`scripting`、`host_permissions` 或 `<all_urls>` |
| 注入范围 | 内容脚本只匹配 `bilibili.com` 及其子域名（另含对应的 HTTP 匹配，便于本地夹具测试）；不注入其它网站 |
| 网络 | 扩展不发起网络请求，不加载远程脚本、字体或图片；js、css、html、图标全部随扩展打包 |
| 数据 | 不收集、不上传；设置由浏览器存于 `chrome.storage.sync`；清理数量只存在页面内存与当前标签页的工具栏角标中 |
| 页面改动 | 只添加隐藏/布局用的 `data-biliclean-*` 属性、首页 header 的 CSS 变量和少量本地 CSS；关闭总开关即移除 |

## 范围与已知限制

- **只处理网页版 DOM 广告位**：不拦截网络请求，因此广告资源可能仍被页面请求；不处理视频片内广告、口播或 UP 主商单内容，也不做“低质/不感兴趣/标题党”等语义过滤。
- **依赖 B 站页面结构**：规则以 2026-12-26 的公开页面结构和脱敏夹具为依据。B 站改版后，不认识的布局会 fail-open（可能漏清，不会乱隐藏），需要按新 DOM 更新规则；登录态、番剧页、动态页等更多广告形态尚未逐一线上验证。
- **有意保守的范围**：不隐藏独立直播板块或其它非信息流位置的 `.bili-live-card`；不隐藏搜索页独立的 `.activity-card` 课程活动区；动态页仅处理卡片内带明确广告标记/投放链接的内容，不保证覆盖非卡片形态的带货推广。这些可在后续版本中单独评估。
- **计数含义**：显示的是“被隐藏的最外层 DOM 目标数量”，不是视觉上的广告位数；懒加载占位、预创建且高度为 0 的广告槽也可能计 1。嵌套广告只计一次。
- **弹窗提示**：为了保持权限最小化，不申请 `tabs` 或站点权限；无法读取 URL 时，无法区分“非 B 站页面”和“已打开 B 站但内容脚本不可达”，会显示同时涵盖两种情况的刷新提示。
- **布局补偿**：v1.0.1 修复了隐藏首页推荐轮播后，混合卡片类型的直接子项导致的行内错位，并保留顶部导航高度补偿。仍依赖 `.container.is-version8` 与直接子项的 `margin-top` 结构；窄屏/移动端未适配，站点大改导航或网格后可能需要更新。
- **首屏自动补齐**：依赖当前首页的 `.container.is-version8 > .load-more-anchor` 与页面自身的 scroll 懒加载监听。最多尝试 3 次（每次 2 个受限的合成 scroll 事件）；若 B 站改版或接口不响应，会静默停止，不会无限加载。计数只针对已加载的 `.bili-video-card`；无标题的正式卡或混入直播/其他卡型时可能延迟或比目标多加载一批，不会隐藏多加载的正常视频。真实登录态“首屏 6 卡”未在未登录 live 复现，使用真实结构夹具与公开首页机制验证。
- **固定广告图标**：v1.0.3 依赖首页侧栏的 `.palette-button-wrap .fixed-card` / `.palette-button-wrap .btn-ad` 上下文；只隐藏这一广告组件，不匹配 palette 外同名的普通控件。若 B 站把 `FixedAdCard` 移出侧栏容器或更换类名，需要按新 DOM 更新规则；透明 `.adcard` portal 保持 `pointer-events:none`，其可见广告子节点仍被隐藏。
- **信息流直播卡**：只匹配 `.container.is-version8 .bili-feed-card > .bili-live-card.is-rcmd` 这个首页网格结构；若 B 站更换容器类名、去掉 `.bili-feed-card` 外层或 `.is-rcmd`，该直播卡会再次漏出。为了不误伤标题或链接相关的普通视频，不使用“直播中”文案或 `live.bilibili.com` 单独判定。
- **“换一换”head 组补齐**：依赖 B 站首屏推荐组仍直接渲染 `.container.is-version8 > .feed-card`、用 CSS `display:none` 隐藏被响应式截掉的已加载卡片，以及轮播隐藏后网格仍为 CSS grid。只恢复含已加载正常 `.bili-video-card` 的 `.feed-card` 且只补到当前列数×2；被任意扩展规则隐藏的卡绝不恢复。若换一换结果里正常视频本身少于目标（例如未登录时登录引导卡占位导致 5 列只有 9 个普通视频且没有额外隐藏候选），不会凭空造卡；此时由剩余空位或全局懒加载补齐处理。
- **浏览器范围**：面向桌面 Chromium 120+，仅实测 Microsoft Edge 159（Chromium）与离线夹具；Firefox、Safari、移动端不在本版支持范围。
- **站点策略**：不绕过 B 站可能出现的反广告过滤提示、登录限制或地区限制。

更多规则细节与逐项残余风险见 [实现笔记](docs/IMPLEMENTATION.md) 和 [QA 验收报告](docs/QA-REPORT.md)。

## 测试与验收

本版由独立 QA 按 [项目简报](PROJECT_BRIEF.md) 编写并执行黑盒验收。**最终全量结果：116 / 116 项通过（0 失败、0 跳过）**，包括 60 项静态/规则/弹窗/布局、自动补齐、固定广告、信息流直播与换一换夹具/交付物检查和 56 项真实浏览器 E2E；完整环境、命令、证据与缺陷复验记录见 [QA 验收报告](docs/QA-REPORT.md)。

测试覆盖：

- Manifest V3、权限最小化、资源存在性、无远程请求/eval/上报的静态检查；
- 首页、搜索页、视频页、动态、未知版式、站外页面的脱敏夹具与 jsdom 黑盒断言；
- 延迟插入、Vue 风格重渲染、`pushState` / `popstate` / `replaceState`、重复注入与开关热更新；
- 用真实 Edge 以 unpacked 方式加载 `extension/`，验证可见性、布局回流、真实 `chrome.action` 弹窗与持久化；
- 首页网格布局回归：4 列 / 5 列、1140–1600px 多个宽度、混合直接子项、分段 hydration、开关恢复原布局，以及用 v1.0.0 已知缺陷基线证明断言确实能捕获错位；
- 首页首屏自动补齐：隐藏推广后 6 卡 → 自动加载到 8 卡（5 列 8 → 10）、不改变 scrollY、anchor 样式还原、不无限加载、开关与路由 gating、无 anchor / 加载不响应的冷却、“换一换”后再次补齐，以及 v1.0.1 不补齐的 known-bad 证据；
- 首页右侧固定广告三态：`.fixed-card` 大卡/悬浮卡/关闭后的 `.btn-ad` 图标均不可见、点击穿透不到广告，正常侧栏按钮保留；`pageAds` / 总开关 off 恢复，v1.0.2 旧版必失败；
- 首页信息流直播卡：主推荐网格的 `.bili-feed-card > .bili-live-card.is-rcmd` 整格隐藏、计 promoVideos；标题含“直播中”的普通视频、独立直播区、非推荐直播卡保留；promoVideos / 总开关 off 恢复；隐藏后自动补齐继续工作，v1.0.3 旧版必失败；
- “换一换”head 组：初始只揭被 B 站 nth CSS 隐藏的必要卡片至 8（4 列）或 10（5 列）、换一换后仅揭新的隐藏正常视频、广告隐藏卡绝不复活、旧 P 不再顶进前两排、重复换一换/重渲染/开关/路由清理、head 揭完仍不足时既有 autofill fallback，以及 v1.0.4 旧版 6 卡必失败；
- 把交付 zip 解压到临时目录后再用 Edge 加载，确认发布包可直接使用。

运行测试（Node.js 22+，Windows 默认使用本机 Edge；其它路径用 `BILICLEAN_EDGE` 指定）：

```powershell
cd tests
npm install
npm test                 # unit + e2e 全量，TAP 日志写入 tests/artifacts/
npm run test:unit        # 仅静态、夹具、jsdom 与交付物检查
npm run test:e2e         # 仅真实 Edge 浏览器测试
```

更详细的 harness 说明与失败排查见 [测试说明](tests/README.md)。测试用的真实结构脱敏夹具位于 [tests/fixtures](tests/fixtures/)，截图和 TAP 日志位于 [tests/artifacts](tests/artifacts/)。

## 项目结构

```text
.
├─ extension/                 可直接加载的 Manifest V3 扩展（无构建步骤）
│  ├─ manifest.json
│  ├─ content/                规则、内容脚本、隐藏/布局 CSS、SPA 导航 hook
│  ├─ background/             service worker：默认设置与角标
│  ├─ popup/                  中文弹窗界面
│  └─ icons/                  16 / 32 / 48 / 128 PNG 图标
├─ dist/
│  └─ BiliClean-v1.0.5.zip    发布包（解压后可“加载已解压的扩展程序”）
├─ tests/                     独立 QA 验收套件、夹具、日志与截图
├─ docs/
│  ├─ IMPLEMENTATION.md       规则、消息协议、实现证据与限制
│  ├─ QA-REPORT.md            验收结果、缺陷记录与残余风险
│  └─ screenshots/            文档截图
├─ PROJECT_BRIEF.md           需求、角色边界与验收标准
├─ README.md
└─ LICENSE                    MIT
```

## 开发说明

扩展没有构建步骤。修改 `extension/` 下的源文件后：

1. 在 `chrome://extensions` 点击 BiliClean 卡片上的“重新加载”。
2. 刷新已经打开的 B 站标签页。
3. 运行 `cd tests && npm test` 做完整回归；只改规则时也至少运行 `npm run test:unit`。
4. 发布前重新打包：将 `extension/` 内的内容作为 zip 根目录（确保 `manifest.json` 在根）压缩为 `dist/BiliClean-v1.0.5.zip`；升级版本时同步修改 `manifest.json` 的 `version`、文档与包名。

## 参考与致谢

规则研究参考了以下公开项目的实测与经验；本扩展为独立实现，运行时与这些项目无依赖：

- [Misakadoge/bili-ad-filter](https://cdn.jsdelivr.net/gh/Misakadoge/bili-ad-filter@main/README.md)：隐藏而非删除 DOM、首页与视频页广告标注。
- [Rev1a/bilibili-ad-blocker](https://cdn.jsdelivr.net/gh/Rev1a/bilibili-ad-blocker@main/README.md)：MV3 结构、首页/搜索/视频页规则。
- [yukhughkui/bilibili-search-purify](https://cdn.jsdelivr.net/gh/yukhughkui/bilibili-search-purify@main/README.md)：2026-12 搜索页实测，尤其是空文本 `stats--ad`、真实 BV 投放链接与 `/cheese/play/` 课程商品卡。
- [Greasy Fork：移除 Bilibili 推广广告卡片](https://greasyfork.icu/script.php?key=539675)：不建议直接立即 `remove()` 首页卡片，避免列表错位。

## 许可

[MIT](LICENSE) © 2026 BiliClean contributors

本项目由 AI 全程开发，完整分工、协作过程与核验记录见 [AI 全程开发说明](docs/AI-DEVELOPMENT.md)。
