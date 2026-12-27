# BiliClean · 哔哩净化 — 项目简报（v1.0）

## 角色与协作

- **项目经理 / 集成负责人（lead）**：需求、范围、接口、最终审核、打包交付。
- **实现子代理（builder）**：独占 `extension/` 源码目录，负责可加载的扩展实现与必要的实现笔记。
- **验收子代理（qa）**：独占 `tests/`、`docs/QA-REPORT.md` 等验收产物，依据本简报独立写验收用例；不得为了让测试通过而修改 `extension/`。发现缺陷交回 lead / builder 修复后复验。
- 目录所有权是硬边界。不要提交或修改另一个角色的文件；发现跨目录问题先报告 lead。

## 产品目标

为桌面 Chrome（Chromium 内核，建议 Chrome 120+）开发一款 Manifest V3 扩展，在 **哔哩哔哩网页版** 隐藏商业广告、带明确广告标记的推广视频，以及明确属于推广位的卡片/横幅，让信息流更干净，同时不误伤普通视频、搜索词中包含“广告”等字样的正常内容，不破坏播放与 SPA 站点功能。

产品名：**BiliClean · 哔哩净化**；版本 `1.0.0`；英文 slug `biliclean`。

### 必须实现

1. **推广视频/广告卡片**（`promoVideos`，默认开）
   - 首页、搜索页、视频页推荐列表、动态等当前支持的页面上，识别并隐藏带广告标记的视频卡片/推荐项。
   - 已实测（2026-12-26，未登录）：搜索页广告卡是 `.bili-video-card`，内部有 `.bili-video-card__stats--ad`（空文本 SVG 图标）；卡内链接可能仍有真实 BV 号并带 `creative_id`、`trackid`、`caid` 等投放参数，**不能以“没有 BV 号”或“必须出现 cm.bilibili.com”作为必要条件**。应隐藏其所在搜索网格单元（如包着它的 `col_*` 外层），不能留下空列，也不能隐藏整行/其他卡片。
   - 首页信息流常见结构 `.feed-card > .bili-feed-card > .bili-video-card.is-rcmd`；历史/其它场景可能有 `.bili-video-card__info--ad`、`svg.bili-video-card__info--creative-ad`、`.bili-video-card__stats--text` 中的“广告/赞助”等。只认明确广告徽标/广告投放信号，**不可按标题、UP 主名或正文关键词猜广告**。
   - 不删除 DOM。优先 `display:none !important` 之类的隐藏，让网格自然回流并保持 Vue/SPA 更新安全。
   - 可验证的辅助信号：指向 `cm.bilibili.com` 的卡片级链接、投放参数 `creative_id`、已知广告容器类名；多个弱信号组合时更稳。避免以单独的 `trackid`、`spmid`、`data-loc-id` 判定，以免误伤普通卡片。动态/直播区若没有足够把握，可保守不处理，但不得误伤正常内容。

2. **首页横幅 / 轮播 / 推广位**（`banners`，默认开）
   - 隐藏首页顶部广告横幅/轮播（当前静态页见 `.bili-header__banner`、`.vui_carousel`、`.carousel-area` 等）、首页轮播推荐 `.recommended-swipe`、分区推广卡 `.floor-single-card`。
   - 目标是隐藏广告位而不破坏顶部导航：不要隐藏整个 `header` 或主导航。必须用现场/夹具检查隐藏后布局合理、没有巨大空白/遮挡，必要时仅针对确认的广告层并做适当布局补偿。
   - 如果 `.bili-live-card` 等直播推荐并不属于“广告”，保守处理为可选/不默认隐藏，避免范围膨胀（不要求本版实现直播推荐过滤）。

3. **站内广告位 / 播放页广告**（`pageAds`，默认开）
   - 视频页、番剧页等位置的明确广告槽：`.ad-report` 及 `.strip-ad`、`.left-banner`、`.right-bottom-banner`、`.ad-floor-exp`、`.ad-floor-cover`、`#slide_ad`、`.slide-ad-exp`、`.slide-gg`、`.video-card-ad-small`、`.video-page-special-card-small`、`.video-page-game-card-small` 等已出现或公开实现使用的标记。
   - 隐藏整块广告容器（含外壳），避免留下灰色空白框；仅使用明确的广告槽标记，不能误伤推荐视频。
   - 不尝试拦截视频内容本身、片内植入广告，不做网络请求拦截（本版纯 DOM/CSS）。

4. **搜索课程推广**（`courseCards`，默认开）
   - 实测搜索页会插入 `.bili-video-card` 形态的付费课程商品卡，链接指向 `https://www.bilibili.com/cheese/play/...`，不一定有广告徽标。对**搜索页**卡片中含 `/cheese/play/` 链接的项隐藏所在网格单元；限制在搜索结果/课程卡片上下文，不能全站见链接就隐藏。
   - UI 单独开关，文案要说明这是“搜索页付费课程推广”，让用户可关闭以免误伤其主动找课的意图。

5. **设置与界面**
   - `chrome.storage.sync` 保存设置，键名 `settings`。默认值（必须一致）：
     ```json
     {
       "enabled": true,
       "promoVideos": true,
       "banners": true,
       "pageAds": true,
       "courseCards": true
     }
     ```
   - 扩展 popup（约 340px 宽，中文）：品牌名、总开关、四个分类开关、当前页面状态、清理数量。四个分类用 `promoVideos` / `banners` / `pageAds` / `courseCards` 作为稳定标识。
   - 在哔哩哔哩页面：显示“已清理 N 处推广”及分类数量（或等价清晰表达）；未发现时显示“当前页面很干净”。非哔哩哔哩页面：显示“打开哔哩哔哩网页后生效”，设置仍可调。内容脚本不可达（未刷新/受限页）时给出合理提示，不报错崩溃。
   - popup 的交互控件需可键盘操作、有可见焦点、`aria` 标注；同时支持亮/暗色（`prefers-color-scheme`），视觉精致但不花哨。
   - 设置切换立即生效：内容脚本监听 `chrome.storage.onChanged`，popup 也可在切换后主动通知活动标签页。关闭总开关后全部已隐藏元素恢复显示、计数清零；重新开启立即重新扫描。
   - 统计为本地当前页面数据，仅用于 popup 和可选角标，不上传。可隐藏节点需每个目标只计一次（嵌套广告容器不能重复计数）。
   - 可选但建议：通过 service worker 在扩展图标显示当前标签页清理数量角标。

6. **权限 / 隐私 / 兼容性**
   - Manifest V3；只申请必需权限。仅需 `storage`。不申请 `tabs`、`webRequest`、`<all_urls>`、cookies 等；`content_scripts` 限定为 Bilibili 域名（建议 `https://*.bilibili.com/*`，可加 `https://bilibili.com/*`）。静态资源、图标、脚本全部随扩展打包，禁止远程代码、外部字体/图片请求、任何遥测。
   - `run_at: document_start`，在页面首屏绘制前尽早工作；处理首页/搜索/视频/动态/番剧等 SPA 跳转（pushState/replaceState/popstate、DOM 重建）。不能用固定长轮询作为唯一机制。
   - 页面改版时 **fail-open**：不认识的布局不隐藏；单个规则异常不影响其它规则；console 不持续刷错误。不要为了抗改版使用脆弱的大范围 `:has(body ...)` 猜测。
   - 不直接 `remove()` 页面 DOM 节点（避免 Vue 虚拟 DOM 错位）；不要改写页面数据/网络返回，不做反检测绕过。
   - 所有用户可见文案中文；代码注释可中文或英文，但需清晰。

### 非目标（本版明确不做）

- 按内容语义/标题党/低质/个人喜好过滤自然推荐；过滤评论、弹幕、普通推荐视频、UP 主推广的商单内容。
- 拦截视频流/片内广告、修改播放器、下载视频、去水印、解锁地区限制。
- Firefox/移动端/非 Chromium 浏览器的兼容承诺。
- 自动更新服务、账号系统、云端规则、统计上报。

## 可测试接口建议（builder 尽量遵循，便于 QA 黑盒验收）

- 内容脚本监听 `chrome.runtime.onMessage`：
  - `{ "type": "BILICLEAN_GET_STATUS" }` → 返回 `{ ok: true, status: { supported: true, enabled: <bool>, counts: { total: <number>, byCategory: { promoVideos: <n>, banners: <n>, pageAds: <n>, courseCards: <n> } } } }`。
  - 页面不支持时可不响应（popup 捕获 `lastError`）。
- 内容脚本发现计数变化后向 runtime 发送 `{ "type": "BILICLEAN_COUNT", "count": <number> }`（由 service worker 用 `sender.tab.id` 更新角标，无需 tabs 权限）。
- popup 稳定测试属性建议：`data-testid` 使用 `master-switch`、`switch-promoVideos`、`switch-banners`、`switch-pageAds`、`switch-courseCards`、`status-text`、`stat-total`、`stat-promoVideos`、`stat-banners`、`stat-pageAds`、`stat-courseCards`。实现可以调整，但必须有稳定可读的名称/标识并在实现笔记记录。
- 页面元素可附带 `data-biliclean-hidden="<category>"`（或等价稳定属性）便于 QA 判断，但验收以“用户看不到/看得到”和 popup 数字为准，不绑定私有实现细节。

## 验收标准（QA 需覆盖）

1. **静态检查**：`manifest.json` 可解析；MV3；权限最小；所有 manifest 引用文件存在；无远程脚本/网络上报/动态 eval；扩展目录可被 Chromium 以 unpacked 方式加载且无 manifest/加载错误。
2. **真实夹具（基于真实 B 站结构的脱敏 HTML）**：至少首页信息流、搜索结果、视频播放页侧栏/广告、动态/SPA 切换场景。普通卡片、标题含“广告/推广/赞助”的普通视频、带普通 `spmid`/`trackid` 的普通视频必须保留；广告必须隐藏；网格单元必须整体隐藏且相邻正常卡正常；嵌套广告不能重复计数；不能误伤整行/整页。
3. **动态/SPA**：延迟插入广告卡被隐藏并更新计数；pushState/popstate 切换路由后新页面正常处理、计数重置；Vue 风格重渲染/替换节点后仍正常；关闭/开启、逐分类关闭/开启实时恢复/隐藏。
4. **正确性**：计数与可见隐藏目标一致，跨开关组合正确；总开关关闭后页面回到未过滤状态；脚本重复注入/异常不导致重复观察或双计数。
5. **真实浏览器冒烟（强烈要求）**：本机有 Edge Chromium（`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`），可用 Playwright/Chromium 或 CDP 加载 unpacked 扩展。用本地 HTTP fixture + host-resolver 映射到 `www.bilibili.com` / `search.bilibili.com`（或等效方式）验证 content script 真加载；打开 popup 或扩展页验证界面与设置持久化。若受环境限制无法做到某一步，记录实际命令、现象、可复现的替代证据，不要伪造通过。
6. **文档与打包**：README 含安装（chrome://extensions → 开发者模式 → 加载已解压的扩展程序）、使用、范围/已知限制、隐私、开发测试方法；交付 zip 可直接解压加载。QA 报告给出日期、环境、命令、通过/失败统计、缺陷与残余风险。

## 已调研证据（仅作参考，不是必须照抄的实现）

- 当前公开搜索页抓取（2026-12-26）：
  - 搜索 `python`，结果 ad 卡 `.bili-video-card` 内有 `.bili-video-card__stats--ad`；外层是 `div.col_3.col_xs_1_5.col_md_2.col_xl_1_7.mb_x40`；卡内链接是 `<a href="https://www.bilibili.com/video/BV...?...creative_id=...">`（真实 BV 链接）；`brand-ad-list` 容器在未登录快照为空，不能依赖。
  - 搜索 `考研网课` 等出现 `bili-video-card` 但链接到 `https://www.bilibili.com/cheese/play/...` 的课程商品卡，无广告徽标，位于规则网格中。
  - 搜索 `英语口语` 等还有独立 `.activity-card` 区域（`cheese/play` 推荐），需谨慎评估是否属于搜索结果内的课程推广；至少不要误伤普通视频。
- 当前公开视频页抓取（未登录）：存在 `.ad-report.strip-ad.left-banner`、`#slide_ad.slide-ad-exp`、`.ad-report.ad-floor-exp.right-bottom-banner`、`.video-page-special-card-small` 等节点；`.ad-report` 内有 `data-loc-id` 和 `data-target-url`，但不要单凭它们判断（普通元素也可见 `data-loc-id`）。
- 当前公开首页抓取（未登录，可能没有个性广告）：信息流为 `.feed-card > .bili-feed-card > .bili-video-card.is-rcmd`；顶部有 `.bili-header__banner`、`.vui_carousel`、`.carousel-area`、`data-loc-id`。未登录抓取不一定包含信息流广告，需用已知标记和夹具覆盖。
- 公开参考（只做研究，不要依赖运行时/复制整段代码，遵循许可与独立实现）：
  - [Misakadoge/bili-ad-filter README & userscript](https://cdn.jsdelivr.net/gh/Misakadoge/bili-ad-filter@main/README.md)（隐藏而非 remove；首页、视频页广告标记）
  - [Rev1a/bilibili-ad-blocker README](https://cdn.jsdelivr.net/gh/Rev1a/bilibili-ad-blocker@main/README.md)（MV3，首页/搜索/视频页规则）
  - [yukhughkui/bilibili-search-purify README](https://cdn.jsdelivr.net/gh/yukhughkui/bilibili-search-purify@main/README.md)（2026-12 搜索实测：空文本的 `stats--ad`、真实 BV、trackid/caid、课程商品卡每 6 位插入）
  - [Greasy Fork: 移除 Bilibili 推广广告卡片](https://greasyfork.icu/script.php?key=539675)（不要立即 remove 首页卡，可能造成图片/标题错位）

## 交付目录约定

```
extension/                 # 唯一可加载/打包的扩展目录（builder 负责）
tests/                     # QA 自动化测试、夹具、浏览器冒烟（qa 负责）
docs/QA-REPORT.md          # QA 验收报告（qa 负责）
docs/IMPLEMENTATION.md     # 实现摘要/已知限制（builder 负责，可选）
PROJECT_BRIEF.md           # 本文件（lead）
README.md                  # 面向用户的使用/安装/隐私/测试说明（lead 整合）
dist/                      # zip 打包产物（lead）
```
