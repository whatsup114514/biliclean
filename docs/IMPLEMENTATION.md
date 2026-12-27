# BiliClean · 哔哩净化 — 实现笔记（v1.0.5）

日期：2026-12-27（v1.0.5 换一换/head 组补齐；v1.0.4 信息流直播推荐卡修复；v1.0.3 固定广告图标修复；v1.0.2 首屏自动补齐；v1.0.1 布局修复于 2026-12-26）  
实现目录：`extension/`（唯一可加载目录）  
本文件由 builder 维护，记录实现接口、判定规则、验证证据与已知限制。面向用户的安装/使用说明见根目录 `README.md`（由 lead 整合）。

> **v1.0.1 变更摘要**：修复隐藏首页轮播后、grid 直接子项类型混合时（`.feed-card` / `.bili-feed-card` / `.bili-video-card` / `.load-more-anchor`）同排卡片顶边错位 22/40px 的问题。补偿 CSS 从只作用于 `> .feed-card` 改为作用于 `.container.is-version8[data-biliclean-feed-fixed] > *`；`data-biliclean-feed-fixed` 只由当前仍被隐藏的 `.recommended-swipe` 驱动，不再依赖容器里必须还有 `.feed-card`。其余接口、消息、默认设置、权限均不变；版本号同步为 1.0.1（manifest、rules、popup、README、本文件）。

> **v1.0.2 变更摘要**：新增“首页首屏自动补齐”——仅在真实首页路径且 `banners` 隐藏了推荐轮播、`enabled` 为 true 时，测量 feed grid 列数与可见已加载普通视频卡数量，不足 `列数×2` 时用临时 anchor 位移 + `window` scroll 事件触发 B 站自己的 load-more，不改变 `scrollY`；有严格次数/冷却/取消上限，不新增存储设置或消息接口。其余规则/接口/默认设置/权限不变；版本号同步为 1.0.2（manifest、rules、popup、README、本文件）。

> **v1.0.3 变更摘要**：修复首页右侧悬浮“换一换”下方的 38×38 游戏广告图标漏网。`PAGE_AD_SELECTORS` 新增作用域限定的 `.palette-button-wrap .fixed-card`（整块隐藏 B 站 `FixedAdCard` 组件在关闭/频次受限状态下的仅广告 wrapper，连同 `.btn-ad` / `.line` / 空壳）与 `.palette-button-wrap .btn-ad`（防御 fallback）。不改动 `.watchlater-pip-button` / `.flexible-roll-btn` / `.feed-roll-btn` / `.roll-btn`，也不匹配 palette 之外的独立 `.fixed-card` / `.btn-ad`。其余规则、接口、默认设置、权限不变；版本号同步为 1.0.3。

> **v1.0.4 变更摘要**：首页主推荐网格 `.container.is-version8` 中会混入 `.bili-feed-card > .bili-live-card.is-rcmd`（没有 `.bili-video-card`）；v1.0.3 的 `promoVideos` 只覆盖视频卡/广告标记，漏掉了它。v1.0.4 在 `promoVideos` 下新增明确结构规则 `FEED_LIVE_SELECTOR = '.container.is-version8 .bili-feed-card > .bili-live-card.is-rcmd'`，用 `findHideTarget(liveCard)` 隐藏整个 `.bili-feed-card`（或 `.feed-card`）外层；独立区域的普通 `.bili-live-card` 保持不变。不按“直播中”文字或 live.bilibili.com 链接判定；不新增设置键/消息；v1.0.2 首屏自动补齐只统计 `.bili-video-card`，不受影响。popup 仅将 `promoVideos` 描述更新为“带广告标记的视频、推荐卡片与混入信息流的直播”。版本号同步为 1.0.4。

> **v1.0.5 变更摘要**：修复点击首页“换一换”后只看到 6 个新视频（4 列应 8 个）——B 站用 `nth-of-type` CSS 把部分已加载的 `.feed-card`（head 推荐组）设为 `display:none`，隐藏轮播后没有放开，旧 `.bili-feed-card` P 项被顶进前两排。新增 content.js `applyHeadRevealHints()` + `data-biliclean-revealed="1"` 属性（仅 direct `.container.is-version8 > .feed-card`）+ CSS 揭示规则：每次 scan 先清旧标记，统计 head 组内可见已加载正常 `.bili-video-card`，不足 `列数×2` 时按 DOM 顺序只揭示被 B 站 CSS 隐藏的最小数量（跳过 `[data-biliclean-hidden]` 广告卡），达到目标即停；每次 scan 自动重算，换一换替换整组后无需 click 监听。揭示只改显示、不改隐藏计数/消息/默认设置；v1.0.2 全局 autofill 仍只统计全局可见已加载 `.bili-video-card`，揭示后再决定是否需要 load-more。版本号同步为 1.0.5；其余规则/接口/默认设置/权限不变。

## 1. 交付文件

| 文件 | 作用 |
| --- | --- |
| `extension/manifest.json` | MV3 清单；`version: 1.0.5`；`permissions: ["storage"]`；无 `host_permissions` / `tabs` / `webRequest` / cookies |
| `extension/content/rules.js` | 纯规则层：设置归一化、候选收集、嵌套消解、计数（无副作用，暴露 `globalThis.BiliCleanRules`） |
| `extension/content/content.js` | 内容脚本运行时：读取设置、写隐藏属性、观察 DOM/SPA、计数与消息、v1.0.2 首屏自动补齐状态机 |
| `extension/content/content.css` | 隐藏规则与首页布局补偿（只由数据属性驱动） |
| `extension/content/page-hook.js` | MAIN world 的极小导航钩子：监听 `history.pushState/replaceState` 并派发 `biliclean:locationchange` DOM 事件；不访问 `chrome.*` |
| `extension/background/service-worker.js` | 首次安装写入默认 settings；通过 `sender.tab.id` 维护每标签页角标；`tabs.onUpdated` 清/刷角标 |
| `extension/popup/popup.html` | 340px 中文 popup 结构、稳定 `data-testid`、ARIA、inline SVG 图标 |
| `extension/popup/popup.css` | 亮/暗色（`prefers-color-scheme`）、开关样式、可见焦点、forced-colors / reduced-motion |
| `extension/popup/popup.js` | popup 控制逻辑：设置读写、活动页状态、热更新、降级提示 |
| `extension/icons/icon16.png`, `icon32.png`, `icon48.png`, `icon128.png` | Pillow 本地绘制的漏斗+星光图标；全部为 PNG，manifest 引用均存在 |
| `extension/README.md` | 给开发者的短实现说明 |

没有构建步骤，全部是随扩展打包的纯 JS/CSS/HTML/PNG；没有远程脚本、远程字体、图片、eval、`new Function` 或遥测请求。

## 2. 权限与匹配范围

- `manifest.permissions` 只有 `["storage"]`；没有声明 `host_permissions`、`tabs`、`webRequest`、`cookies`、`scripting`。
- `content_scripts` 的 `matches`：`https://*.bilibili.com/*`、`https://bilibili.com/*` 以及对应的 `http://` 两条。真实 B 站为 HTTPS；HTTP 两条仅用于让 host-resolver + 本地 HTTP fixture 也能加载内容脚本，仍严格限定在 Bilibili 域名。未使用 `<all_urls>`。
- 两条 `content_scripts` 都 `run_at: document_start`、`all_frames: false`：一条 isolated 世界先 `rules.js` 后 `content.js` 并带 `content.css`；一条 `world: "MAIN"` 只带 `page-hook.js`。
- `minimum_chrome_version: 120`（MV3 service worker、promise/回调混合兼容可用；`world: "MAIN"` 为 Chrome 111+）。
- 扩展不发起任何网络请求。`chrome.storage.sync` 由浏览器自身决定是否同步，扩展不接触同步后端。

## 3. 设置模型

- 存储：`chrome.storage.sync`，键名 `settings`，值必须是布尔对象。默认值（`rules.js` / `popup.js` / `service-worker.js` 三处保持一致）：

```json
{
  "enabled": true,
  "promoVideos": true,
  "banners": true,
  "pageAds": true,
  "courseCards": true
}
```

- 读取与归一化：缺失、非布尔、部分字段都用默认值补齐（`normalizeSettings`）。未知键被忽略。
- 首次安装：service worker 的 `onInstalled` 检查 `settings`，缺失时写入默认值；已有的部分/非法值会被归一化写回。
- popup 保存：每次切换写回完整 `settings` 对象；写入串行排队，失败时页脚短暂显示“设置保存失败，请稍后再试”。
- 内容脚本在初始化时读一次 setting；之后只依赖 `chrome.storage.onChanged`（`areaName === 'sync'` 且 `changes.settings`）热更新，另有 popup 主动发的 `BILICLEAN_APPLY_SETTINGS` 作为第二条实时路径。两条路径都是幂等的全量重扫。
- 关闭总开关后：所有 `data-biliclean-hidden` 与布局提示属性被移除，计数归零并广播 `count: 0`；四个分类的已保存值保持不变。打开后立即重新扫描。

## 4. 消息协议

### 4.1 popup → content（`chrome.tabs.sendMessage`）

| 消息 | 响应 | 说明 |
| --- | --- | --- |
| `{ "type": "BILICLEAN_GET_STATUS" }` | `{ ok: true, status: { supported: true, enabled: boolean, counts: { total: number, byCategory: { promoVideos, banners, pageAds, courseCards } } } }` | 处理前会同步重扫一次当前 DOM，所以 DOM 变化后立即查询也能拿到最新结果；字段与 brief 完全一致，无多余字段 |
| `{ "type": "BILICLEAN_APPLY_SETTINGS", "settings": { ... } }` | `{ ok: true, status: <同上> }` | popup 保存 settings 后主动推送；content 归一化后立即应用并重扫（不写 storage） |
| `{ "type": "BILICLEAN_REFRESH" }` | `{ ok: true, status: <同上> }` | 可选的手动重扫接口，popup 默认不用 |

内容脚本对不认识的 `message.type` 不响应，异常时 `sendResponse({ ok: false })`。没有 `GET_STATUS` 的页面（非 B 站 / 受限页 / 尚未刷新）会由 `chrome.tabs.sendMessage` 的回调 `runtime.lastError` 体现为不可达，popup 捕获处理，不会抛未处理异常。

### 4.2 content → runtime（`chrome.runtime.sendMessage`）

- 计数变化时发送 `{ "type": "BILICLEAN_COUNT", "count": <number> }`（只带 brief 约定的两个字段）。
- 触发条件：`total/byCategory` 签名改变，且旧 total > 0 或新 total > 0（不发送初始的 0，避免噪声；从 0 → 正数、正数 → 0、正数内部变化都会发）。
- service worker 用 `sender.tab.id` 更新该 tab 的角标并 `sendResponse({ ok: true })`；没有 tab 的消息不处理。
- 同一时刻只有 service worker 与（若打开的）popup 监听；popup 收到同一 tab 的 `BILICLEAN_COUNT` 后防抖重取 `GET_STATUS`。

### 4.3 DOM 标记（稳定属性）

- `[data-biliclean-hidden="<category>"]`：当前被隐藏的根目标。CSS：`display: none !important`。只由 content.js 添加/移除，**从不 remove DOM 节点**。`category` 为 `promoVideos` / `banners` / `pageAds` / `courseCards` 之一。
- 布局提示（不加在 `[data-biliclean-hidden]` 上，不计入数量）：
  - `.bili-header[data-biliclean-banner-collapsed]`：隐藏了 `.bili-header__banner` 且 header 内存在 `.bili-header__bar` 时添加；同时把主导航高度写到内联 CSS 变量 `--biliclean-header-offset`（实测 64px）。
  - `.container.is-version8[data-biliclean-feed-fixed]`：隐藏了 `.recommended-swipe` 的首页 feed 容器时添加。
  - `.container.is-version8 > .feed-card[data-biliclean-revealed="1"]`（v1.0.5）：仅当 feed-fixed 存在时，对被 B 站 `nth-of-type` 规则隐藏但已加载正常视频的 head `.feed-card` 添加，配合 CSS `display:block !important` 揭示；不是隐藏目标、不计入 counts、GET_STATUS 不变；每次 scan 清空后重算。
- 调试接口（isolated world 内，页面 MAIN world 看不到）：`window.__biliCleanContentBooted === true`（重复注入 guard）、`window.__biliClean` 提供 `version / getStatus / getSettings / getLastScanReason / rescan`。`rules.js` 暴露 `window.BiliCleanRules`（规则函数、选择器、默认设置）。

## 5. 判定规则（按分类）

候选最终只隐藏一个“根目标”。普通视频是否保留**只看明确广告信号**，不看标题、UP 主、简介，也不看单独出现的 `trackid` / `spmid` / `data-loc-id` / `caid`。

### 5.1 `promoVideos`（推广视频，默认开）

满足任一明确信号即视为推广视频卡（`rules.js`）：

1. 卡片内有广告徽标/明确广告文案：
   - `.bili-video-card__stats--ad`（当前搜索页实测为 `.bili-video-card__stats--ad`，可能空文本或“广告”）
   - `.bili-video-card__info--ad`
   - `.bili-video-card__info--creative-ad` / `svg.bili-video-card__info--creative-ad`
   - `.bili-video-card__stats--text` 的完整去空白文本**恰好等于** `广告` / `赞助` / `推广`（当前首页普通卡的 stats--text 是播放量/点赞数字，不会命中）
2. 卡片自身范围内的 `<a href>` 指向 `cm.bilibili.com`，或 URL 查询参数含 `creative_id`。仅对卡片形态容器（`.bili-video-card`、`.video-page-card-small`、`.bili-dyn-card-video`、`.bili-dyn-card-ogv`、`.video-card` 等）做这类链接扫描；卡片外的普通链接不处理。
3. **v1.0.4** 首页主推荐网格中混入的直播推荐卡：精确结构选择器 `.container.is-version8 .bili-feed-card > .bili-live-card.is-rcmd`（`.bili-live-card` 必须是 `.bili-feed-card` 的**直接子项**，`.bili-feed-card` 位于主网格 `.container.is-version8` 内）。命中后用 `findHideTarget(liveCard, context)` 隐藏整个 `.bili-feed-card` 网格包装（若存在外层 `.feed-card` 则其为 `.feed-card`），计 `promoVideos` 1。仅此结构；不按通用 `.bili-live-card`、`直播中` 文本或 `live.bilibili.com` 链接判定；独立“正在直播”区域的普通 `.bili-live-card` 不匹配，保持显示。
4. 不使用：`bili-video-card__info--rcmd-label`（当前实测是“3千点赞”高亮，不是广告）、标题/UP 主/正文关键词、无 BV 号、`trackid`、`spmid`、`data-loc-id`、单独 `caid`。

**隐藏目标（卡片 → 根元素）**：
- 搜索网格：`.video-list.row > *`（当前为 `div.col_3.col_xs_1_5.col_md_2.col_xl_1_7.mb_x40`）；在搜索上下文中找不到该 grid 时，向上最多 5 层找 `col_*` 且只含 1 个 `.bili-video-card` 的 grid 单元。
- 首页信息流：`.feed-card`（包含 `.bili-feed-card > .bili-video-card`）；懒加载时若无 `.feed-card` 则 `.bili-feed-card`。
- 首页信息流直播推荐（v1.0.4）：同上，由 `findHideTarget(liveCard)` 返回完整 `.bili-feed-card`（若其包在 `.feed-card` 中则 `.feed-card`）外层，整个网格单元消失、自然回流；不会只隐藏内层 `.bili-live-card`。
- 动态列表：`.bili-dyn-list__item`（若存在）；否则卡片自身。
- 其他：卡片自身（如 `.video-page-card-small`、`.video-card` 等）。
- 实测结果：当前搜索页 3 个广告卡的 `stats--ad` 与真实 BV 链接（带 `creative_id`）都被识别，且隐藏的确实是父级 `col_3...` 而不是整行；首页普通卡的 `stats--text` 数字未被当作广告。

### 5.2 `banners`（首页横幅，默认开）

- 只有在**首页上下文**下才启用本分类：
  - URL host 为 `www.bilibili.com` / `bilibili.com` 且 pathname 为 `/`、`/index.html`、`/index.shtml`；或
  - DOM 里有首页特征 `.recommended-swipe`、`.recommended-container_floor-aside`、`.feed2`、`.bili-feed4-layout`、`.bili-header--large .bili-header__channel`（用于 `fixture.html` 之类非根路径的本地首页夹具）。
- 候选（均要求首页上下文）：
  - `.bili-header__banner`（仅此广告横幅层，不隐藏 `.bili-header` / `.bili-header__bar` / `.bili-header__channel`）
  - `.recommended-swipe`
  - `.floor-single-card`
  - `.vui_carousel`、`.carousel-area`：**通用 VUI 类名**，只在其祖先落在 `.bili-header` / `.bili-header__banner` / `.recommended-swipe` / `.feed2` / `.bili-feed4` / `.bili-feed4-layout` / `.container.is-version8` / `.recommended-container_floor-aside` 时才纳入。
- 不处理 `.bili-live-card`（直播推荐）与首页普通视频卡；`.bili-live-card` 可能在 feed 中保留。
- **布局补偿**（已用真实首页 1440/1280/1100/900 宽与 Edge E2E 验证）：
  - 隐藏 `.bili-header__banner` 后，header 的绝对定位 `.bili-header__bar`（64px）会与 `.bili-header__channel` 重叠。content.js 给 header 加 `data-biliclean-banner-collapsed`，CSS 用 `padding-top: var(--biliclean-header-offset, 64px) !important` 下移 channel；实测 header 高度 265 → 174（1440 宽）、feed 顶边 265 → 174，导航不重叠。
  - 白色导航文字原本压在横幅图上，横幅消失后需要深色底：仅当 header 没有 Bilibili 自己的 `.bili-header--slide-down` 时，给顶栏加深蓝紫渐变；滚动后 Bilibili 自己切为白底深色字的固定栏，选择器 `:not(.bili-header--slide-down)` 自动让位（实测顶部导航文字可见，滚动后仍可读）。
  - 隐藏 `.recommended-swipe` 后，feed 网格重排，Bilibili 自带的 `.recommended-container_floor-aside .container > *:nth-of-type(n+6) { margin-top: 40px }` / `n+13 { margin-top: 22px }` 仍作用于网格直接子项。**关键：直接子项类型会随渲染阶段/刷新变化**——初始快照常是清一色 `.feed-card`，随后会混入 `.bili-feed-card`、`.bili-video-card`、`.load-more-anchor` 等。v1.0.0 只把 `> .feed-card` 的 `margin-top` 归零，其它类型仍带 22/40px，于是同排卡片顶边错位（v1.0.1 复现：1280px 时第二排 top 412 的 `.feed-card` 与 top 434 的 `.bili-video-card` 差 22px；1140–1399 用户场景同排左右差约 40px）。
  - **v1.0.1 修复**：给隐藏 `.recommended-swipe` 所在的 `.container.is-version8` 加 `data-biliclean-feed-fixed`（不再要求容器内还有 `.feed-card`），CSS 对所有直接子项统一归零：`.container.is-version8[data-biliclean-feed-fixed] > * { margin-top: 0 !important }`。这样任何列数/宽度、任何直接子项类型组合下，同一网格行顶边一致、行间距统一为 grid 的 20px。`banners` 关闭或总开关关闭时，属性被移除、不匹配该 CSS，页面恢复 B 站原布局；没有其它页面/容器命中该属性选择器。
- 真实首页一次未登录 E2E：总 11（banners 9 + pageAds 2；floor-single-card 懒加载数量随时间会变）。关闭 `banners` 后这些元素全部恢复、header 补偿属性移除。

### 5.3 `pageAds`（站内广告位 / 播放页广告，默认开）

- 选择器（任一命中；同一个元素被多个选择器命中只算一次）：
  `.ad-report`, `.strip-ad`, `.left-banner`, `.right-bottom-banner`, `.ad-floor-exp`, `.ad-floor-cover`, `#slide_ad`, `.slide-ad-exp`, `.slide-gg`, `.video-card-ad-small`, `.video-page-special-card-small`, `.video-page-game-card-small`，以及真实首页实测新增的 `.palette-button-adcard`（右下角浮动广告卡，带 `pop-ad` / `ad-img` 的明确广告容器）；**v1.0.3** 再新增 `.palette-button-wrap .fixed-card` 与 `.palette-button-wrap .btn-ad`（右侧固定广告组件的 btn-ad 图标状态，详见 §12）。
- 隐藏的是元素自身（广告槽整个容器），不隐藏其父级推荐栏。当前视频页 E2E 隐藏到：`.ad-report.strip-ad.left-banner`、`#slide_ad.slide-ad-exp`、`.video-page-special-card-small`、`.ad-report.ad-floor-exp.right-bottom-banner`，共 4 个、与弹窗状态一致；推荐列表与播放器不受影响。`#slide_ad` 在无填充时高度本身为 0，仍作为已识别广告槽计数。
- 不使用 `.video-page-card-small`（普通推荐卡）作为广告判据；只有它带 `creative_id`/cm 链接时才由 `promoVideos` 的投放链接规则处理。

### 5.4 `courseCards`（搜索课程推广，默认开）

- 仅当处于搜索上下文时启用：host 为 `search.bilibili.com`，或 `www.bilibili.com` 的 `/search...` 路径，或 DOM 中存在 `.search-page` / `.search-all-list` / `.search-page-wrapper` / `.search-content`（用于本地夹具）。
- 判据：`.bili-video-card` 内任意 `<a href>` 解析后的 Bilibili 域 URL pathname 以 `/cheese/play/` 开头；隐藏其所在网格单元（同上 `findHideTarget` 是 `col_*` 一格），不隐藏整行。
- 独立 `.activity-card`（含 cheese/play 的课程推荐活动区）**不隐藏**：它不属于视频卡片形态的搜索结果，处理它容易误伤运营/课程内容与范围扩大；在笔记和限制中明确记录。
- 实测当前搜索页：3 个带广告徽标的推广卡 + 4 个 cheese 课程卡；`promoVideos=3, courseCards=4, total=7`（一次运行观察，实时广告会变）。普通视频卡保留（观察视口内 visibleCards 35/42）。

### 5.5 嵌套与重复计数消解

- 候选以元素为键去重；同一元素被多分类/多选择器/多徽标命中只保留一个候选。
- `resolveCandidates` 按 DOM 深度升序（外层优先）扫描：如果候选元素的祖先已是选中目标，则丢弃该候选。即：**每个被隐藏的根目标只计一次**；被外层覆盖的嵌套广告容器（例如 `.ad-report.ad-floor-exp.right-bottom-banner` 同时命中 4 个选择器、或父 `.ad-report` 里还有 `.ad-report`）不重复计数。
- 同一元素同时候选多个分类时，按 `banners > pageAds > promoVideos > courseCards` 取一个分类（例如广告徽标 + cheese 链接的混合卡：两个分类都开时计 `promoVideos`）。
- 分类被关闭后，仍开启的分类会重新获得原本被它覆盖的候选（同一混合卡若 `promoVideos` 关闭、`courseCards` 开，则计 `courseCards`）。这是有意行为：用户关掉一个类别，不应让它仍命中另一类别的广告漏出来。`total = Σ byCategory` 恒成立。
- 总数与分类数只基于本次成功隐藏的根目标；不包含布局补偿属性；不计重复。`setCounts` 只发送 count，popup 自己通过 `GET_STATUS` 取分类细分。

## 6. 生命周期 / DOM 观察 / SPA

- 初始化：`document_start` 立即注册消息/存储监听、DOM 观察、URL 监听；`chrome.storage.sync.get('settings')` 回调/ Promise 完成后首次全量扫描（等待设置避免关闭状态的用户看到闪烁）。设置读取失败时按默认值运行。
- 变更触发（合并为最多每 100ms 一次的重扫，`scanTimer` 不重置，防抖不饿死）：
  - `MutationObserver(document, { childList, subtree, characterData, attributes, attributeFilter: ['class','href'] })`。childList 一律安排重扫；characterData 只在 `.bili-video-card` 内时；class/href 属性只在目标位于卡片/首页广告相关容器，或其 class 名包含相关关键词时。自己的 `data-biliclean-*` 属性不在 filter 中，不会自激。
  - `DOMContentLoaded`、`load`、`pageshow`、`visibilitychange`（变为可见）、`resize`（更新 header 高度）都会安排重扫。
  - 设置：`storage.onChanged` 与 `BILICLEAN_APPLY_SETTINGS` 同步重扫。
  - 消息 `GET_STATUS` 请求也会先同步重扫。
- SPA 导航：
  - MAIN world `page-hook.js` hook `history.pushState/replaceState`，派发 `biliclean:locationchange`；content 监听它及 `popstate`、`hashchange`，并有一个 400ms 的 URL 比较轮询兜底（不是唯一机制）。
  - 在 isolated world 也包一层 `history.pushState/replaceState`（对 Chrome 页面通常不生效，但 jsdom 等单 world 环境与测试可直接捕获）。
  - 检测到 `location.href` 变化：清空当前隐藏属性与布局提示、计数归零（旧页面 total>0 时广播 0）、`scheduleScan(0)` 重扫新 DOM；Vue 后续替换/重建 DOM 由 observer 再次触发。新页面广告重新计数。
- Vue/框架重渲染替换节点：`data-biliclean-hidden` 随旧节点消失，新节点在下一次扫描被识别；若新增/替换未触发过滤条件，childList 会兜底。
- 重复注入保护：`window.__biliCleanContentBooted` 单例；重复执行 `content.js` 直接 return，不重复加 listener/observer/计时器、不双计。`page-hook.js` 有 `window.__biliCleanPageHookInstalled` 单例。
- 失败策略：异常只吞掉（不持续刷 console）；`scanNow` 顶层 catch 会移除所有隐藏属性并按 0 计数，保证 fail-open；规则按选择器分组各自 safe query，一个 selector 失败不影响其它规则。`collectCandidates` 若抛错则本次按空处理（恢复全部隐藏）。
- 只读页面 DOM / 属性：从不 `.remove()` 页面节点，不修改页面数据/网络/播放器；仅添加 data-* 属性与 header 的内联 `--biliclean-header-offset` 变量（disable 时移除）。

## 7. Popup 接口与状态

- 文件：`extension/popup/popup.html`（可直接作为 `chrome-extension://<id>/popup/popup.html` 打开），无内联脚本（CSP 友好），脚本 `popup.js` 在末尾。
- 稳定 `data-testid`（与 brief 一致）：
  - 开关（原生 `<input type="checkbox" role="switch">`，可直接 `.checked` / `.click()` / 键盘 Space）：`master-switch`、`switch-promoVideos`、`switch-banners`、`switch-pageAds`、`switch-courseCards`
  - 状态：`status-text`（`role="status" aria-live="polite" aria-atomic="true"`）
  - 计数（`textContent` 为纯数字字符串）：`stat-total`、`stat-promoVideos`、`stat-banners`、`stat-pageAds`、`stat-courseCards`
- 每个开关都通过 `aria-labelledby` 关联可见中文标签、`aria-describedby` 关联说明；`<label for>` 可点击；`:focus-visible` 3px 焦点圈；`:focus:not(:focus-visible)` 不显示多余轮廓。`prefers-color-scheme: dark` 整套 CSS 变量切换；`prefers-reduced-motion` 关闭过渡；`forced-colors` 有回退描边。
- 页面状态文案（`status-text` 完整 textContent）：
  - 哔哩页、content 可达、enabled、total>0：`已清理 N 处推广`
  - 哔哩页、可达、enabled、total=0：`当前页面很干净`
  - 哔哩页、可达、enabled=false：`已暂停清理，页面恢复原样`；`stat-*` 全为 0
  - 非哔哩页（`tabs.query` 能拿到 URL 且明确非 B 站；或 tab.id 不存在）：`打开哔哩哔哩网页后生效`
  - content 不可达且 tab.url 未知（真实 Chrome 只申请 storage 时的常见情况）：`打开哔哩哔哩网页后生效；若已打开 B 站页面，请刷新后重试`（同时给出非 B 站与“已打开但需刷新”两种提示）
  - content 不可达且 tab.url 明确是 B 站：`暂时无法连接此页面，请刷新后重试`
  - 初始读取中：`正在读取当前页面…`
  - 其他 `#page-kind` 小标签：`哔哩哔哩` / `未在哔哩哔哩` / `尚未连接` / `读取中`
- 只有 `pageState === 'ready'` 时显示总数块与分类 `dl#stats-list`；其他模式两者 `hidden`，但 `stat-*` 的 textContent 仍重置为 `0`（便于测试读取）。master off 时显示统计（全 0）。
- 非 B 站/不可达时设置仍可操作并写入 storage；不影响其它页面。四个分类开关在 master off 时仍可切换（不禁用）。
- popup 初始化：读 settings → `tabs.query({active,currentWindow})`（无需 tabs 权限）→ 对有 tab 的情况 `tabs.sendMessage(GET_STATUS)`；`tab.url` 不可见时不靠它判断，直接以消息是否成功区分 ready/unreachable。监听 `chrome.runtime.onMessage` 的 `BILICLEAN_COUNT`（sender.tab.id 匹配当前 tab 时防抖重取状态）与 `storage.onChanged`。
- 所有 chrome API 调用做了 callback + Promise 双兼容封装（`callChrome`），并读 `runtime.lastError` 防未检查错误；所有异常被捕获显示状态，不崩溃、不打印未处理 Promise。
- popup 不调用 `chrome.action.openPopup`；由 manifest `action.default_popup` 打开。

## 8. Service worker / 角标

- `onInstalled`：读取 `settings`，不存在则写入默认值；存在但部分/非法则归一化写回。
- `onMessage`：仅处理 `BILICLEAN_COUNT`；取 `sender.tab.id`（不读 URL/title）；设角标文本：`0` → 空字符串，`1..999` → 数字，`>999` → `999+`；正数时设蓝色 `#2f7cf6` 背景；`sendResponse({ok:true})`。
- `tabs.onUpdated`（`tabs` 权限无需申请，只读非敏感的 `changeInfo.status`）：
  - `loading` → 清该 tab 角标（导航去非 B 站页不会残留旧数字）；
  - `complete` → 通过 `chrome.tabs.sendMessage(tabId, GET_STATUS)` 再对一次账并 `setBadge`。这个兜底是因为实测 Bilibili 搜索页一次导航会出现多次 `loading`，最后一次 `loading` 可能在 content 初始计数之后才到并清掉刚设的角标；`complete` 复核后角标恢复与当前 total 一致（修复后 E2E badge 7 = total 7）。
- 角标只反映该 tab 当前 total；关总开关时 content 广播 0，worker 清空。不持久化到 storage，不跨 tab 聚合。

## 9. 自测记录（builder，2026-12-26）

环境：Windows，Node v22.17.1；自测脚本放在 `%TEMP%\biliclean-research`（未写入 `tests/`，该目录由 QA 所有）；jsdom；Microsoft Edge 159.0.4402.78 以 unpacked 方式加载 `extension/`。

| 检查 | 结果/证据 |
| --- | --- |
| `node --check`（rules.js / content.js / page-hook.js / service-worker.js / popup.js） | 全部通过（exit 0） |
| manifest JSON 解析（Node `JSON.parse`；Windows PowerShell 5 的 `Get-Content` 默认编码读 UTF-8 中文会显示乱码，不是清单错误） | 通过：MV3、v1.0.0（v1.0.1 版本号已同步，见 §9.1）、permissions `["storage"]`、无 host_permissions |
| manifest 全部引用/图标存在；扫描远程脚本/fetch/XHR/eval/WebSocket | 14 个引用 0 缺失；无远程代码/网络请求模式 |
| jsdom 内容脚本自测（真实 `rules.js`+`content.js`，CSS 注入） | 66 条断言通过：搜索页 8 处（含混合广告+课程卡只按优先级计一次、嵌套/多徽标不重复、标题含广告/单独 trackid/spmid/caid 不误伤、`.activity-card` 不隐藏、卡片外 creative_id 链接不触发）；首页 7 处（banner/swipe/floor + 4 promo；header/channel/normal/live 保留；布局属性）；视频页 13 处（12 个 pageAds 多选择器同元素/嵌套 → 1 个根计 1；creative_id 推荐卡 promo 1）；热更新逐分类/总开关恢复与重新隐藏；延迟插入 260ms 内隐藏并计数；移除归 0；class 变为 `bili-video-card__stats--ad` 后识别；`pushState` + DOM 重建后新页 pageAds=1 再归 0；重复 eval content.js 不增加监听器 |
| jsdom popup 自测（真实 popup.html + popup.js） | 65 条断言通过：`data-testid`/label/aria 完整性；ready 计数渲染；分类切换写 storage + 发 APPLY_SETTINGS + 状态刷新；master off 显示已暂停且全计数 0、开关不 disabled；clean 文案；未知 URL 不可达同时含“打开哔哩哔哩网页后生效”和“刷新”；known 非 B 站精确文案且不 sendMessage；known B 站不可达文案；部分 settings 归一化；storage.onChanged 更新复选框并刷新状态 |
| 首页 banner 范围自测 | 搜索页/视频页的通用 `.vui_carousel/.carousel-area` 不隐藏；首页 root URL 下上下文外的 `.vui_carousel` 不隐藏；首页 header banner 隐藏；非首页即使有 `.bili-header--large` 但无 channel 不隐藏；非根路径但含真实首页标记的首页 fixture 可隐藏 |
| Edge unpacked 真浏览器 E2E（headless=new persistent context，`--load-extension=extension`；live 网络页面 + 真实 service worker / content / extension popup 页面；v1.0.0 基线） | 加载成功；SW URL `chrome-extension://kihlginfemmhfbkcanmfdhcpncflkibk/background/service-worker.js`；`chrome.runtime.getManifest()` 1.0.0（基线）、permissions 只有 storage；安装后 storage 写入默认 settings（5 个键：enabled、promoVideos、banners、pageAds、courseCards） |

Edge E2E 实测观察（未登录、实时页面会变，仅作一次运行证据）：

- 首页 `https://www.bilibili.com/`（1280×800）：`GET_STATUS` total 11 = banners 9 + pageAds 2；`[data-biliclean-hidden]` 节点数 11 与 total 相等；banner/recommended-swipe/多张懒加载 floor-single-card/2 个 palette-button-adcard 被隐藏；header、bar、channel 均未隐藏；header 计算 padding-top 64px、header 高度 164、feed 顶边 164、导航文字白色在深色补偿条上可读；滚动后页面自己的 `.bili-header--slide-down` 样式接管。角标 `11`。
- 通过 service worker `chrome.storage.sync.set` 把 enabled 设 false：500ms 内页面 `[data-biliclean-hidden]` 为 0、状态 enabled false、counts 全 0、badge 空；再设 true：hidden 恢复 11、total 11、badge 11。
- 搜索 `https://search.bilibili.com/all?keyword=python`：total 7 = promoVideos 3 + courseCards 4；7 个 `[data-biliclean-hidden]` 全部是 `.video-list.row` 的直接子单元 `col_3...`，parentCls 均为 `video-list row`；42 张 `.bili-video-card` 中 35 张保持可见（含所有普通视频）；grid 行本身未被隐藏。badge 7 = total 7（service worker `complete` 对账修复后复测通过）。
- 视频页 `https://www.bilibili.com/video/BV1rpWjevEip/`（实时广告填充会变，以下为观察到的组合）：前几轮观察到 4 个 pageAds（多一个 `.ad-report.strip-ad.left-banner`），最终一轮为 3 个 = `.slide-ad-exp`（`#slide_ad`）＋`.video-page-special-card-small`＋`.ad-report.ad-floor-exp.right-bottom-banner`；hidden 节点数=total=3、badge=3；`#slide_ad` computed display none；普通推荐卡未误伤。
- 直接打开 `chrome-extension://<id>/popup/popup.html`（340px 视口；`.app` 实测高度 480px，小于 Chrome popup 600px 高度上限）：11 个 testid 齐全；5 个开关 role=switch、checked 初始 true、标签正确；非 B 站 tab 时显示 `打开哔哩哔哩网页后生效`、stats/total hidden；真实点击 `switch-banners` → storage.sync 中 `banners:false`，再点回 `true`；`prefers-color-scheme: dark` 截图与亮色均正常。`chrome.action.openPopup()` 可从 SW 调用成功（CDP target 列表出现第二个 popup target），但 Playwright 的 `context.pages()` 不暴露该 action popup 页面，故 action popup 的 ready 状态在本机由 QA 的 E2E 验证；本实现的 jsdom popup 已覆盖 ready 渲染与所有状态。

复现命令（自测脚本为临时文件，不在交付目录）：
- `node --check extension/content/rules.js` 等 5 个 JS 文件；
- `node %TEMP%\biliclean-research\selftest-content.cjs`（66 assertions）；
- `node %TEMP%\biliclean-research\selftest-popup.cjs`（65 assertions）；
- `node %TEMP%\biliclean-research\selftest-scope.cjs`；
- `node %TEMP%\biliclean-research\e2e-full.cjs`（Edge persistent context，live 页面）。

### 9.1 v1.0.1 首页网格错位修复验证（2026-12-26）

**修复前复现（live Edge 159 headless，1280×800，未登录 `https://www.bilibili.com/`，加载当前扩展）**：

- 约 0.5s 时 `.recommended-container_floor-aside .container.is-version8` 的直接可见子项已混合：4 个 `.feed-card`（我们归零 margin-top），紧接着 3 个 `.feed-card`（top 412，高 250，mt 0）与 1 个 `.bili-video-card`（top 434，mt 22）——同排顶边差 22px；后续行是 `.bili-video-card` / `.load-more-anchor`（mt 22）。1.3s 时同样的 22px 错位仍在（`.bili-feed-card` 出现在低位卡的位置），与 lead 的 live 复现一致；这也是“刷新几次偶发恢复”的原因——若初始快照全是 `.feed-card`，v1.0.0 的旧选择器恰好够用。
- 根因：B 站 `.recommended-container_floor-aside .container > *:nth-of-type(n+6)`（margin-top 40px）/`n+13`（22px）仍作用于隐藏轮播后的直接子项，而 v1.0.0 补偿规则只覆盖了 `> .feed-card`。同时旧 JS 的 `hasDirectChildClass(feed,'feed-card')` 门槛在 direct children 不再含 `.feed-card` 时也会漏加 `data-biliclean-feed-fixed`。

**修复后验证脚本**：`node %TEMP%\biliclean-research\verify-layout.cjs`（Edge persistent context + unpacked `extension/`，live 首页；采样条件为 grid 已激活、direct children ≥4 且 `data-biliclean-feed-fixed` 存在；每次采样都断言：每行 top 差 ≤1px、相邻行距 = 20px、每行无重复列、所有可见 direct children 的 computed margin-top = 0、`data-biliclean-feed-fixed` 存在、`.recommended-swipe` 隐藏）。

| 断点 | 列数 | 采样数（每 250ms，6s） | 行数 / 可见项 | 混合类型非 `.feed-card` 项 | 结果 |
| --- | ---: | ---: | ---: | ---: | --- |
| 1140 / 1200 / 1280 / 1366 / 1399 | 4（grid 列宽 240/255/275/280/280px） | 各 23 | 各 7 行 / 26 项 | 各 19 | 0 个采样有问题；行距 20px |
| 1400 / 1440 / 1600 | 5（grid 列宽 240/248/248px） | 各 23 | 各 7 行 / 35 项 | 各 25 | 0 个采样有问题；行距 20px |

- 所有 8 个宽度都实测出现 `feed-card | bili-feed-card | bili-video-card | load-more-anchor` 混合直接子项；全部通过。top 首行 164（1140–1366）或 174（1399+，B 站自己的 header 高度变化）。
- 重复刷新：1280×800 连续 4 次 reload，每次从 grid 激活起每 200ms 采样 5s（各 24 samples），均 `bad=0`、`mixed=true`。
- 延迟插入/滚动加载：1280×800 向下滚动 4 次（每次 1200px、等待 1.4s），可见 direct children 35 → 44 → 53 → 62，行数 9 → 11 → 14 → 16，每次均对齐、行距 20px、margin-top 全 0；混合子项仍为 `.feed-card` / `.bili-feed-card` / `.bili-video-card` / `.load-more-anchor`。
- 动态改宽度（同一页面不刷新）：`verify-resize.cjs` 依次 `1280 → 1440 → 1140 → 1399 → 1400 → 1600 → 1200 → 1280`，每次等 0.9s 与 1.8s 两次审计；4/5 列切换（列宽 240/248/255/275/280px）后均 `ok=true`、行距 20px、全部可见 direct children margin-top=0、`data-biliclean-feed-fixed` 保持存在。`resize` 监听 + 通用属性 CSS 均无需重新加属性。
- 开关恢复：通过 SW `chrome.storage.sync.set` 把 `banners:false` → `data-biliclean-feed-fixed` 为 false、`.recommended-swipe` 可见、76 个可见 direct children 恢复非零 margin-top（B 站原值）；`banners:true` → 属性恢复且全部行对齐；`enabled:false` → 属性和轮播隐藏属性都移除（页面恢复），`enabled:true` → 对齐重新生效。
- 版本 & 回归：`manifest.version`、`BiliCleanRules.VERSION`、popup 静态文本与 `renderVersion` fallback 全部 1.0.1；`node --check` 5 个 JS 通过；jsdom 内容脚本 66 断言、popup 65 断言、banner 范围用例全过；v1.0.1 改后重新完整跑 `e2e-full.cjs`（live 首页/搜索/视频页 + 真 popup 页 + 总开关热更新 + 角标）通过（搜索广告实时变化：该轮 total 5 = promoVideos 1 + courseCards 4，badge 5；视频页该轮 4 个 pageAds，badge 4）。QA 的自测若把版本 1.0.0 写死，需要 QA 侧更新为 1.0.1（tests/ 由 QA 所有，builder 不修改）。

## 10. 已知限制 / 残余风险

1. **依赖 B 站 class 名**：改版后某些广告会漏掉（fail-open），不会错误隐藏不认识的布局；需要按新 DOM 更新 `rules.js` 选择器。本次 live 证据是 2026-12-26 未登录的首页/搜索/普通视频页；登录态、动态信息流、番剧页、活动页的广告形态未逐一实测。
2. **动态页**：没有可用的未登录动态页快照；通用 `.bili-video-card`/`.bili-dyn-card-video` 等带明确广告徽标或投放链接的卡片会按 `promoVideos` 处理（有 `.bili-dyn-list__item` 时隐藏整条，否则隐藏卡片本身，计数与 `[data-biliclean-hidden]` 一致）。不保证覆盖动态页所有非卡片形态的推广（如独立商品/直播推广）。按 QA 约定“保守不处理允许，但计数须一致”。
3. **`.activity-card` 不隐藏**：搜索页独立课程活动区（含 cheese/play 的推荐位）不视为 `.bili-video-card` 商品卡，未纳入 `courseCards`；`courseCards` 只处理搜索结果网格里的付费课程商品卡。用户主动搜课时可关掉该开关。
4. **计数含义**：计数是“当前被隐藏的最外层 DOM 目标数”，不是视觉广告位数。B 站有些懒加载/预创建槽位（如多张空 `.floor-single-card`、两个 `palette-button-adcard` 节点其中一个初始 `display:none`）在 DOM 中已经存在，隐藏时会被计入；空 `#slide_ad` 这类 0 高广告槽也会计 1。嵌套只计最外层。关闭某个分类后，原被它覆盖的混合目标可能重新归到另一个开启分类（总隐藏效果不变、分类数字迁移）。
5. **popup 的 URL 可见性**：只申请 `storage`（无 `tabs`/host_permissions），真实 Chrome 的 `tab.url` 对普通 tab 不可见，因此 content 不可达且 URL 未知时只能给出兼顾非 B 站与“已打开 B 站但未刷新”的合并提示；用 known URL 的精确区分只在测试/具备 host 权限时生效。无法自动刷新页面（也没有 scripting/tabs reload）；提示用户手动刷新。
6. **`.vui_carousel` 等通用类名只在首页上下文命中**；非首页的其它轮播（即便它们也是推广位）不会被 `banners` 处理，这是为避免误伤。
7. **布局补偿是经验值**：header 64px 来自当前桌面样式，并通过 `getBoundingClientRect` 动态测量；如果 B 站大改导航高度/结构，`--biliclean-header-offset` 变量或 `.container.is-version8[data-biliclean-feed-fixed] > * { margin-top: 0 }` 规则可能不匹配（例如改为不在直接子级上加 margin、或换用新的网格容器 class），出现间距不完美但不隐藏内容；届时需要更新 `content.css` / `applyLayoutHints`。v1.0.1 的通用直接子项规则已覆盖当前所有已知卡片类型与任意列数，不处理手机窄屏。
8. **只做 DOM 隐藏**：不拦截广告请求，广告资源仍可能下载；不处理视频内嵌/口播/UP 主商单；不修改播放器。
9. **B 站反广告检测**：实时首页的 `.recommended-swipe` 里曾出现“该内容被 AdBlock 类插件屏蔽…”之类占位文本；隐藏 `.recommended-swipe` 时一并不可见，但 B 站可能针对隐藏做其它提示或布局变化，未做对抗/绕过。
10. **浏览器范围**：只面向桌面 Chromium 120+ Chrome/Edge；Firefox/Safari 未测。`world:"MAIN"` 需要 Chrome 111+。HTTP 匹配仅为本地 fixture 支持，不代表产品支持 B 站 HTTP 旧端。
11. **自动角标对账**：service worker 在 `tabs.onUpdated complete` 发 `GET_STATUS` 对账，在 B 站搜索页多次 loading 的场景中修复了角标为空的竞态；如页面在 complete 之后才懒加载广告，仍由 `BILICLEAN_COUNT` 消息更新。角标上限显示 999+。
12. **测试边界**：builder 自测使用 jsdom（合成真实结构夹具）与 live Edge E2E；独立验收用例、夹具和 QA 报告由 QA 负责（`tests/`、`docs/QA-REPORT.md`）。真实 action popup 的 ready 状态在本机未由 builder 的 Playwright 获取（CDP 能看到 target，但 `context.pages()` 未暴露），由 QA 的 CDP E2E 独立验证。

## 11. v1.0.2 — 首页首屏自动补齐

### 11.1 需求与范围

用户反馈：刚打开首页、尚未滚动时，隐藏推广后只看到 6 个普通视频（4 列×2 行应 8 个），希望自动让 B 站补齐，而不是留空。v1.0.2 在**仅首页**做“如果推荐网格首屏可见普通视频卡不足 `列数×2`，自动触发下一批 load-more”的补齐；没有新增存储设置、没有新增消息类型、没有改变原有计数/隐藏规则。

严格触发条件（`measureAutofill()` 全部满足才进入状态机）：

1. `settingsLoaded && settings.enabled === true`；
2. **首页路径**：`location.hostname` 为 `www.bilibili.com` 或 `bilibili.com`，且 `location.pathname` 为 `/`、`/index.html`、`/index.shtml`。query/hash 不影响（`https://www.bilibili.com/?qa-autofill=4col` 可用）；**非首页路径即使 DOM 含完整首页结构（`.container.is-version8`、隐藏 `.recommended-swipe`、`data-biliclean-feed-fixed`）也不会补齐**；
3. 存在带 `data-biliclean-feed-fixed` 的 grid（优先 `.container.is-version8`），且其内部 `.recommended-swipe` 仍带 `data-biliclean-hidden`（即当前 `banners` 确实隐藏了推荐轮播；`banners:false` / 总开关关 / 路由切换后该属性会被现有扫描移除）；
4. grid 的 computed `display` 为 `grid` / `inline-grid`，且 `grid-template-columns` 能解析出 ≥1 列（Chrome 下为已解析的 px 轨道；也兼容未解析的 `repeat(N, ...)`）。算不出列数则 fail-open 不补。

### 11.2 目标与计数口径

- `columns = 解析 grid-template-columns 的轨道数`（1–49 才接受，异常值视为无法识别）。
- `target = columns × 2`：4 列 → 8，5 列 → 10；其它正列数同理（如 2 列 → 4，3 列 → 6）。
- `count` 只数 grid 内 `querySelectorAll('.bili-video-card')` 中满足以下条件的卡：
  - 自身及祖先不在 `[data-biliclean-hidden]` 中，祖先/自身无 `hidden`，computed `display !== none`、`visibility !== hidden/collapse`；
  - **已加载**：有非空 `.bili-video-card__info--tit` 文本（或该节点的 `title` 属性）；简化夹具 fallback 为非空 `h1–h4` / `a[title]`；无标题但在 `.bili-video-card__skeleton` 内的占位返回 null；最后 fallback 到非空 `img[alt]` / 非空 textContent（仅对没有 skeleton 的简化卡）。
- 隐藏广告卡（祖先带 `data-biliclean-hidden`）、skeleton/无标题占位、`load-more-anchor`、`floor-single-card`、banner、推荐轮播都不计入 count。
- `pending` = grid 内可见、没有已加载标题的 `.bili-video-card` 数（skeleton/占位）；进入状态 key，用于延长 settle。
- `stateKey` = `columns | target | count | pending | anchor是否存在 | 每张已加载卡的(WeakMap 元素ID + ':' + 标题 + '|' + href)` 拼接。元素 ID 在 DOM 替换后重新生成，标题相同的新节点也算新状态（覆盖“换一换”原样重建）。
- 若 `count >= target`：状态机 `autofillCancelAll()`（清 timer、恢复临时样式），不排任何 timer；所以 8 张正常/4 列或 10 张/5 列不再加载；`promoVideos:false` 时广告可见变为 8 张也自然不补。

### 11.3 状态机 / 阈值 / 取消重试

实现位于 `content/content.js` 的 autofill 段落，状态 `autofillState.phase ∈ idle | settling | pulsing | retrying | exhausted`，每时刻至多一个 timeout（`autofillState.timer`）。

| 项 | 值/行为 |
| --- | --- |
| 初始 settle | 状态 key 首次出现/变化后 **700ms** 不变化才开始首次尝试；若 `pending > 0`（有可见未加载占位/skeleton）则 settle 延长为 **2500ms**；任何状态 key 变化（含 skeleton 变成已加载、列数变化、anchor 出现/消失、卡片新增/替换）都会取消原 timer、恢复 anchor、`attempts=0` 并重新 settle。避免加载中只有 skeleton 时误触发。 |
| 每次尝试 | 给 grid 的直接子项 `.load-more-anchor` 保存并临时设置 5 个 inline 属性（important）：`position:relative; transform:translateY(-shift px); opacity:0; pointer-events:none; z-index:-1`；立即 `window.dispatchEvent(new Event('scroll'))`，250ms 后再派发一次；临时样式保持 **500ms** 后恢复。`shift = anchorRect.top − targetTop`，`targetTop` 取 grid top+8，并夹在视口内（`8 ≤ targetTop ≤ innerHeight − anchorHeight − 8`，不可行时取 8）。不改 `scrollY`/滚动位置、不用 `position:fixed`、不 remove DOM。 |
| 提前取消第二次 scroll | 250ms 的第二次事件前重新 `measureAutofill()`：若 `count ≥ target`、状态 key 变化或条件失效，则先 `evaluateAutofill()`（会清 timer、恢复 anchor style、不再派发第二个 scroll）。实测 QA 夹具第一批 2 正常+1 广告追加后（30ms 后），只派发 **1 次 scroll** 就提前结束。 |
| 尝试次数 | 每个不足状态最多 **3 次**；第 1 次失败后等 **800ms** 第 2 次，第 2 次失败后等 **1200ms** 第 3 次；第 3 次失败（或 anchor 缺失）→ `exhausted`，无 timer、无 scroll、anchor style 已恢复。从状态首次进入不足起：有 anchor 约 0.7+0.5+0.8+0.5+1.2+0.5 ≈ **4.2s** 后完全静默；无 anchor 不发 scroll，约 0.7+0.8+1.2 ≈ **2.7s** 后 exhausted。 |
| 完成 | 任意一次扫描/250ms 复查测到 `count ≥ target` → `autofillCancelAll()`：清 timer、恢复 anchor 原 inline 属性值/priority（原无 style 属性则移回无属性）、`attempts=0`；不会继续派发 scroll/加载。 |
| 条件失效 | `enabled:false`、`banners:false`（`feed-fixed` 被移除/`.recommended-swipe` 不再隐藏）、总开关/路由/SPA 导航、无 grid、列数无法解析 → `autofillCancelAll()`；`onNavigated()` 与 `pagehide` 也主动清理。扫描顶层异常/自动补齐异常同样 fail-open 并清理。 |
| 再次不足 | 达标后若 DOM 减少/替换（“换一换”、B 站重填）→ 新 stateKey（元素 ID/标题集合变化）→ 重新 settle 700ms → 再次最多 3 次尝试。exhausted 状态下若 DOM/状态不变则永不重启，只有状态 key 变化才重新开始。 |
| 时间上限/防泄漏 | 全局没有 interval（除既有 400ms URL watch）；autofill 只有一个 timeout，所有分支均 `autofillClearTimer()`；`autofillCancelAll()` 总能恢复 anchor。无 anchor 时 `autofillStartAttempt` 计入一次尝试并走同样的重试/耗尽路径，不派发 scroll。 |

实现细节（便于复核）：

- `snapshotAutofillAnchorStyle` / `restoreAutofillAnchorStyle` 保存 5 个属性的原值+priority，并记录原 `style` 属性是否存在；原无 `style` 时恢复会 `removeAttribute('style')`，DOM 回到 byte-level 原样。
- autofill 只在 `scanNow()` 成功后调用 `evaluateAutofill()`；定时回调里会重新 `measureAutofill()`，不依赖过期状态。
- 触发 scroll 只用 `window.dispatchEvent(new Event('scroll'))`（与 B 站自己的 window scroll listener 对齐）；不向 `document` 派发、不调用 `window.scrollTo`。
- 没有新增 DOM 标记（anchor 只临时 inline style）、没有新增存储键/消息类型；`window.__biliClean.getAutofillPhase()` 仅作为 isolated-world 调试只读接口。
- 首页路径判断对 autofill 单独严格实现（`isAutofillHomePath`）；`Rules.isHomeContext()` 的结构 fallback 仍用于既有 `banners` 规则（v1.0.1 行为未改）。因此非首页路径上的完整首页 DOM 仍可能被 `banners` 隐藏轮播，但**不会**触发 autofill。

### 11.4 验证证据（2026-12-27，builder）

测试环境：Edge 159.0.4402.78 headless persistent context + unpacked `extension/`；QA 的本地夹具 `tests/fixtures/autofill-{4col,5col,4col-noanchor,short-4col}.html` + `autofill.js` 由 Playwright route 在真实 `https://www.bilibili.com/` 源上应答（未改 tests/）。验证脚本：`%TEMP%\biliclean-research\verify-autofill.cjs`、`verify-autofill-extra.cjs`。

| 场景 | 实测结果 |
| --- | --- |
| 4 列 @1280 `?qa-autofill=4col`（初始 6 正常 + 2 隐藏广告，anchor top 864 < 视口 800） | 初始 `visible=6, batches=0, scrollEvents=0`；自动在约 **0.65s** 后完成 1 批（批次 2 正常+1 广告）；下一扫描隐藏新广告后 `visible=8`；最终 `batches=1, loadRequests=1, scrollEvents=1`，再等 2.6s 无新增；`scrollY=maxScrollY=0`；anchor `style=null, position=static, transform=none, top=1112`（恢复折下）；页面 errors=[] |
| 5 列 @1440 `?qa-autofill=5col`（初始 8 正常 + 2 隐藏广告） | 初始 visible=8 (<target 10)；自动 1 批后先 11（新广告尚未被扫描隐藏）再 10；最终 `batches=1, scrollEvents=1, visible=10`；再等 2.4s 稳定，scrollY=0，anchor 恢复 |
| 4 列 no-anchor `?qa-autofill=4col&qa-mode=noanchor` | 4.5s 后 `scrollEvents=0, batches=0, visible=6, loadRequests=0`；`scrollY=0`（无 anchor 走 3 次失败计数并 exhausted，不发 scroll） |
| stall `?qa-autofill=4col&qa-mode=stall`（anchor 可见但不追加） | 观察到恰好 `scrollEvents=6`（3 次×2）；`batches=0, visible=6, loadRequests=0`；+1.6s 时 anchor `style=null, position=static, transform=none, inViewport=false`；+3.8s 后 scrollEvents 仍为 6；`scrollY=0` |
| 换一换（成功补齐后点 `#qa-refresh-feed`，`grid.replaceChildren` 原样重建 6 可见 + 2 广告） | 重置后 `visible=6`；自动重新 1 批 → 新广告隐藏后 `visible=8`；`batches` 从 1→2，`scrollEvents` 从 1→2；再等 2.2s 无新增；anchor 恢复；scrollY=0 |
| 非首页路径 `https://www.bilibili.com/qa-autofill-not-home.html?qa-autofill=4col`（DOM 与首页夹具相同） | 3.3s 后 `batches=0, scrollEvents=0, visible=6`；无任何补齐（banner 结构仍需隐藏，但 autofill 严格按 pathname 拒绝） |
| `banners:false` @4 列夹具 | `feedFixed=false`、`batches=0, scrollEvents=0, visible=6`（广告仍由 promoVideos 隐藏），scrollY=0；不补 |
| 总开关 `enabled:false` @ short-4col（6 正常、无广告） | `feedFixed=false, batches=0, scrollEvents=0, visible=6`；+1.6s 后仍 0 事件；不补 |
| `promoVideos:false` @4 列（广告可见 → 8 张） | visible=8（target=8），`batches=0, scrollEvents=0`，scrollY=0；不补 |
| 8 正常卡 @4 列（用 5col 夹具在 1280 视口 = 8 可见、4 列） | 等待 2.6s：`visible=8, batches=0, scrollEvents=0`；不额外加载 |
| 动态改宽度：8 正常 @4 列 → 1440（5 列） | 1280 时 0 批；setViewport 1440 后 target=10、visible=8<10 → 自动 1 批到 visible=10、scrollEvents=1；再等 2.2s 稳定；改回 1280 后 10≥8 不再加载 |
| 中途关闭 banners（stall 模式下首次 scroll 后） | 立即 `anchor.style=null, position=static, transform=none`、`feedFixed=false`；此后 2.3s 无更多 scrollEvents（保持 1）、scrollY=0 |
| 达成后关闭总开关 | 无额外加载（batches 保持 1），scrollY 保持 0 |
| live 首页（未登录）1280/1440 各等待 5s | `feedFixed=true`，anchor `style=null/position=static`，`scrollY=0`；`loadedVisible=18`（1280 目标 8、1440 目标 10，均达标故未触发）；pageerrors=0；现有隐藏/角标正常（1280 total 12 = banners 9 + pageAds 2 + promoVideos 1；1440 total 14 = banners 9 + pageAds 1 + promoVideos 4） |

回归：`node --check`（5 个 JS）全部通过；旧 jsdom 内容脚本 66 断言、popup 65 断言、banner 范围用例（含 autofill 初始化时为 null/island）全部通过；manifest 引用/权限仍为 `["storage"]`、无 host_permissions；v1.0.2 版本号已同步 manifest / `BiliCleanRules.VERSION` / popup 静态与 fallback / README / 本文件。QA 的独立旧版 known-bad proof（v1.0.1 zip 上 6 卡不补）由 QA 执行。

### 11.5 v1.0.2 新增已知限制

- 补齐依赖 B 站 `.load-more-anchor` + window scroll listener 的加载器行为；若 B 站改版或加载器不从 synthetic scroll 加载，最多按 3 次尝试后静默 exhausted，不报错、不永久轮询。真实登录态下“8 槽 - 2 广告 = 6 正常”的完整用户场景未能由未登录 live 复现（未登录 live 初始 loadedVisible 已 ≥18），用 QA 的本地真实结构夹具验证。
- 仅当 `display:grid` 且可解析列数时才补齐；无法识别列数的布局 fail-open，不会猜列数。
- `target = 列数×2`；若首页该网格混入非 `.bili-video-card` 的其他推荐（如直播卡、floor 卡）不会被计入 count，因此在少数登录/实验分组下可能比“视觉上的 8 个槽”多加载一批（任务允许额外 ≥target 正常卡，不隐藏）。
- `pending` 以“可见无标题 `.bili-video-card`”近似 skeleton/加载占位；若 B 站改为无标题的正式卡（如纯图卡），settle 会用 2500ms 并在 3 次后 exhaust，可能延迟/漏补。
- 状态 key 包含可见卡元素身份；若 B 站持续在不足状态下整体重建卡片（真实“换一换”或反复重渲染），每次新状态都会重新开始 3 次预算（这是“换一换后再次补齐”的前提）；DOM 不变时不会重启任何 timer。后台标签页计时器会被浏览器节流，补齐可能延后；用户回到前台后仍按状态机执行/取消。
- synthetic `window` `scroll` 事件也会触发页面上其它监听 scroll 的逻辑（如懒加载图片/顶栏状态）；频率被严格限制（每次尝试最多 2 次、每不足状态最多 3 次），且不改 `scrollY`。

## 12. v1.0.3 — 首页右侧 FixedAdCard 小图标漏网修复

### 12.1 问题与源证据（2026-12-27）

用户 2560×1600 截图显示：首页“换一换”下方有一个约 38–40px 的方形游戏广告图标（“三国志 王道天下”），点击会打开广告页，v1.0.2 没有隐藏它。

Lead 提供的当前未登录首页 JS bundle `https://s1.hdslb.com/bfs/static/shanks/laputa-home/assets/index-48c13370.js` 中 `FixedAdCard` 组件已确认（builder 也已抓取该 bundle 独立复核）：

- 组件根节点：`<div :class="['fixed-card', { 'is-bottom': !o.value }]">`，只在 `a.value || o.value`（大卡显示中或已关闭/频次受限后的小图标状态）存在。
- **第一态（大卡）**：`Teleport to body` 渲染 `div.adcard > div.fixed-card-inner > div.palette-button-adcard.is-bottom`（内含 `v-img.ad-img`、`exit-icon`、`detail-button`）；同一根节点内还有 hover 用的 `.palette-button-adcard.pop-ad`。
- **关闭/频次受限状态（`o.value=true`）**：根节点内渲染 `.btn-ad`（`onClick` 调 `window.open(jump_url)`，内含 `VImg.ad-img width=40 height=40`）以及 `.line`。真实 CSS（`index-9ad29398.css`）为 `.fixed-card .btn-ad[data-v-3f6f0f2e]{width:38px;height:38px;margin:6px 0;cursor:pointer;border-radius:8px}`、`.fixed-card .line...`；`.adcard` 是 `position:fixed; inset:0; background:transparent; pointer-events:none; z-index:10001` 的透明 portal 包装（`.fixed-card-inner` 100%×100%，`.palette-button-adcard` 才 `pointer-events:auto`）。
- v1.0.2 live DOM（`https://www.bilibili.com/`，1280×800）实测：`.palette-button-wrap` 的子项为 `div.fixed-card.is-bottom`、`div.watchlater-pip-button`、`div.flexible-roll-btn.hidden.refresh`、`div.storage-box.hidden`、`div.to-top-btn.hidden.to-top`。该次未登录访问处于无 `.btn-ad` 的频次状态（`document.querySelectorAll('.btn-ad')` = 0），但 `FixedAdCard` 根 `.fixed-card.is-bottom` 仍在 DOM（v1.0.2 仅隐藏了其内 `.palette-button-adcard.pop-ad`，因此该根节点剩余高度为 0 或在小图标状态下留下 38px 可点按钮）。用户截图即后者的 `.btn-ad` 状态。
- **根因**：`PAGE_AD_SELECTORS` 只有 `.palette-button-adcard`，没有覆盖 `FixedAdCard` 根 `.fixed-card`，也没有覆盖其 `.btn-ad` 图标态；`line` / 空壳自然也不会被隐藏。

### 12.2 修复内容

- 在 `extension/content/rules.js` 的 `PAGE_AD_SELECTORS` 末尾新增两条**作用域限定**选择器：
  - `.palette-button-wrap .fixed-card`（主修复）：整块隐藏仅用于固定广告的 FixedAdCard wrapper，进而隐藏 `.btn-ad`（38×38）、`.line`、hover 的 `.palette-button-adcard.pop-ad` 和任何空壳；被隐藏的 wrapper 不占位（display:none !important），无需改 CSS。
  - `.palette-button-wrap .btn-ad`（防御 fallback）：若未来/夹具只留下 `.btn-ad` 而缺少 `.fixed-card` 父级，仍在 palette 范围内隐藏并计一次。
- 不采用全局 `.fixed-card` / `.btn-ad`；不涉及 `.watchlater-pip-button`、`.flexible-roll-btn`、`.feed-roll-btn`、`.roll-btn`、`.storage-box`、`.to-top-btn`；不使用任何广告文案/游戏名关键词。不扩大为 `.palette-button-outer` 范围（保持 lead 建议的 `palette-button-wrap` 上下文；live 与夹具中 fixed-card 都在 wrap 内）。
- 三态覆盖：
  1. 初始大卡 `.adcard` portal：其内 `.palette-button-adcard.is-bottom` 继续由 v1.0.2 的 `.palette-button-adcard` 隐藏（`.adcard` 自身是透明 fixed、`pointer-events:none` 的包装，不新增隐藏、不拦截点击、不占文档流）。
  2. hover pop-ad：`.fixed-card` 外层被隐藏（pop-ad 嵌套，不再单独标 attr；仍不可见）；若 pop-ad 不在 fixed-card 内，仍由 `.palette-button-adcard` 规则命中。
  3. 关闭/频次受限的 `.btn-ad` 小图标 + `.line`：`.fixed-card` 整块隐藏；`.btn-ad` 无法点击、无 rect；`line` 空壳一并消失。
- 计数：`resolveCandidates` 保留最外层——`.palette-button-wrap .fixed-card` 与内部 `.btn-ad`/`.palette-button-adcard.pop-ad` 同时命中时，只对 `.fixed-card` 计 `pageAds` 1 次；`.palette-button-wrap .btn-ad` 是否被内部选中均不重复。portal 的 `.palette-button-adcard.is-bottom` 是独立目标，和 live v1.0.2 一样各计一次。live v1.0.3 观察 pageAds 仍为 2（`.fixed-card.is-bottom` + `.palette-button-adcard.is-bottom`），v1.0.2 为（`.palette-button-adcard.pop-ad` + `.palette-button-adcard.is-bottom`）——总数一致，只是第一项从嵌套 pop-ad 上移到外层 wrapper。
- `pageAds:false` / 总开关关闭：现有 scan 会移除 `data-biliclean-hidden`，`fixed-card`、`btn-ad`、pop-ad、portal 大卡全部恢复可点；重新开启后重新隐藏。无新存储、消息、权限、设置。

### 12.3 验证证据（builder，2026-12-27）

环境：Windows，Node 22.17.1；Microsoft Edge 159.0.4402.78 headless + unpacked `extension/`；临时脚本在 `%TEMP%\biliclean-research`（未写入 `tests/`）。

1. **jsdom rules/内容脚本测试** (`selftest-v103-fixed.cjs`, **33 条断言全过**)：构造完整三态 + 负例，初始隐藏 6 个 pageAds 根目标：`#fc-closed`（btn-ad+line，内部 btn-ad 无单独 attr）、`#fc-lineonly`（只有 line）、`#fc-empty`（无广告内容）、`#fc-hover`（pop-ad，内部无单独 attr）、portal `.palette-button-adcard.is-bottom`、loose `.palette-button-wrap .btn-ad`。断言：`#fc-closed` display none；`.watchlater-pip-button`、`.flexible-roll-btn`、`.feed-roll-btn`/`.roll-btn`、`.to-top-btn`、palette 外 `#neg-fixed`（`.fixed-card.is-bottom`）与 `#neg-loose`（`.btn-ad`）均保留且没有 hidden attr；`.adcard` 透明 wrapper 保留但子项隐藏；`pageAds:false` → hidden 全清 0、全部恢复；`pageAds:true` → 6 个根重新隐藏；`enabled:false` → 全恢复；`enabled:true` → 6 个重新隐藏，总计恰 6 个 attr。
2. **Edge 真实渲染夹具测试** (`verify-v103-fixed.cjs`, **15 条断言全过**)：本地 route 到 `https://www.bilibili.com/?qa-fixed-ad=1`，真实扩展的 content script 与 content.css 生效。初始 `[data-biliclean-hidden]` = 6 个（同上），`#fc-closed` computed `display:none`、rect 0×0，`#btn-ad` 无 rect 不可见，hover pop-ad / portal 大卡 / loose btn-ad 均不可见；`.watchlater-pip-button`、`.feed-roll-btn`/`.roll-btn` 可见可点；palette 外的 `#neg-fc` 与 `#neg-btn` 可见可点；`GET_STATUS` pageAds=6。`pageAds:false` → hidden 0，`#fc-closed`/`#btn-ad`/portal 大卡/loose 按钮显示（#btn-ad 38×38），真实点击 `#btn-ad` 触发 `window.open('https://ad.example/landing')`，点击 watchlater/roll/neg-btn 正常；`pageAds:true` → 6 个根再次隐藏、btn-ad 0×0、不触发 open；`enabled:false` → hidden 0 恢复；`enabled:true` → 再次隐藏；正常按钮与 negatives 始终可见。
3. **live 页面注入验证** (`verify-v103-live.cjs`)：v1.0.3 加载未登录 `https://www.bilibili.com/` 后，原有 `.palette-button-wrap > .fixed-card.is-bottom` 已带 `data-biliclean-hidden="pageAds"` 且 display none / rect 0；v1.0.2 的嵌套 `.palette-button-adcard.pop-ad` 不再单独带 attr（外层 fixed-card 胜，仍被祖先隐藏）；portal `.palette-button-adcard.is-bottom` 保持 hidden；`.adcard` 仍为透明 `pointer-events:none` wrapper；`.watchlater-pip-button`、`.feed-roll-btn`/`.roll-btn`、`.flexible-roll-btn`、`.storage-box`、`.to-top-btn` 均无 hidden attr、保持原可见性。向 palette wrap 注入 `div.fixed-card.is-bottom > .btn-ad(38×38, click→window.open) + .line`，600ms 内被扫描识别：`hiddenAttr=pageAds`、display none、fixed-card/btn-ad rect 均 0，`GET_STATUS` pageAds 2→3（只多 1），`total` 11→12；`pageAds:false` 后属性移除、fixed-card 恢复 display block、btn-ad 38×38，Playwright 真实点击成功调用 `window.open('https://ad.example/injected')`；`pageAds:true` 后重新 hidden / rect 0 / 无打开；隐藏后 palette 顶部的 `elementFromPoint` 不再落在广告上；页面 `pageerror` 0。
4. 回归：`node --check` 5 个 JS 仍全过；旧 jsdom 66/65 断言与 banner 范围用例全过；manifest JSON/14 个引用/permissions `["storage"]`/无 host_permissions；版本同步 manifest/rules VERSION/popup HTML 与 JS fallback/css 注释/README/本文件 = 1.0.3（extension 内历史段落保留 v1.0.1/v1.0.2 修复说明与旧版本号）。

### 12.4 v1.0.3 新增限制 / 注意

- 修复依赖 `.palette-button-wrap` 上下文与 `.fixed-card` / `.btn-ad` 类名（当前 bundle `FixedAdCard` 与 live DOM 已验证）。若 B 站把 FixedAdCard 移出 palette wrap 或换类名，该广告图标会再次漏网；因为只做 scoped 匹配，不会误伤 palette 外的同名学生控件。`palette-button-wrap` 内若未来出现非广告的 `.fixed-card` / `.btn-ad` 也会被隐藏（当前该组件只属于 FixedAdCard）。
- `.adcard` 的透明 fixed 全屏 wrapper 本身不隐藏（保留 pointer-events:none 的原行为）；其内唯一可见的 `.palette-button-adcard.is-bottom` 已被隐藏。若 B 站未来把 `.adcard` 的 pointer-events 改回 auto 或加入可见背景，需要再评估是否把 portal 外层加入规则。
- 不同登录态/实验组可能选择 FixedAdCard 的其他状态；本次未登录 live 没有 `.btn-ad` 节点，用 live 注入状态 + 本地真实结构夹具验证三态；未获得真实“三国志”广告投放时的截图证据。
- 不按广告文案/游戏名过滤；不处理其它未知类的悬浮图标；不拦截网络请求（图标资源仍可能被下载，只是不显示、不占位、不可点）。

## 13. v1.0.4 — 首页信息流混入的直播推荐卡

### 13.1 问题与证据

- 用户 4 列首页截图：第二排第 4 张不是视频，而是“直播中”直播卡片（直播封面 + 直播中标签），本不该出现在普通推荐视频网格中。
- Lead 真实公开未登录首页滚动抓取：`scratch/inline-live-found.json`（复跑 `scratch/live-inline-live-probe2.mjs`，2026-12-27）记录了主推荐网格第 16 个子项 `div.bili-feed-card`（约 275×228），其 HTML 为：
  - `.container.is-version8` 的**直接子项** `div.bili-feed-card`；
  - 内部直接子项 `div.bili-live-card.is-rcmd.enable-no-interest`（没有 `.bili-video-card`），含 `.bili-live-card__wrap`、`.bili-live-card__image--link[href*="live.bilibili.com"]`、`.bili-live-card__info--living__text` 文本“直播中”、`.bili-live-card__info--tit`、`.v-inline-live-player` 等；
  - 该 wrapper 文本包含“不感兴趣…直播中…”（此文本不是判定依据）。
- v1.0.3 `promoVideos` 只覆盖广告徽标/文案与卡片级投放链接，且 `CARD_ROOT_SELECTOR` 是 `.bili-video-card` / 视频页小卡等，没有 `.bili-live-card`；因此该直播推荐卡（其 wrapper 甚至没有 `.bili-video-card`）不被任何现有规则命中，保留在网格中。
- 产品此前的边界：独立“正在直播”区域的普通 `.bili-live-card` 要保留，直播推荐不属于原 `promoVideos` 范围；v1.0.4 只新增**首页主推荐网格内混入的推荐直播卡**这一明确结构场景。

### 13.2 修复内容（`extension/content/rules.js`）

- 新增并导出 `FEED_LIVE_SELECTOR = '.container.is-version8 .bili-feed-card > .bili-live-card.is-rcmd'`。
  - `.bili-feed-card` 必须是主推荐网格 `.container.is-version8` 的后代（当前 live 是直接子项；选择器不强制直接，以容忍 `.feed-card > .bili-feed-card` 之类的已有 feed 包法——此时 `findHideTarget` 会隐藏更外层 `.feed-card`）。
  - `.bili-live-card` 必须同时有 `.is-rcmd`，且是 `.bili-feed-card` 的**直接子项**（`>`）。
  - 不读取/匹配文本“直播中”、`href` 是否含 `live.bilibili.com`、标题、UP 主或播放器节点；不按通用 `.bili-live-card` 匹配。
- 在 `collectCandidates` 的 `if (settings.promoVideos)` 内、现有“广告徽标”与“卡片级投放链接”两条规则之后新增第 3 条：对 `safeQueryAll(doc, FEED_LIVE_SELECTOR)` 的每张直播卡调用 `findHideTarget(liveCard, context)` 并 `addCandidate(map, target, 'promoVideos', 'feed-live-card')`。
- **隐藏目标**：共享 `findHideTarget` 对首页 feed 先返回最近 `.feed-card`，否则 `.bili-feed-card`。对 lead 的真实 DOM（`.container.is-version8 > .bili-feed-card > .bili-live-card.is-rcmd`）返回并隐藏整个 `.bili-feed-card` 网格单元，不是只隐藏内层 live 卡；网格自然回流，wrapper 内 live 卡/封面/“直播中”标签/内联播放器/空壳全部消失且不占位。若 live 卡被包在 `.feed-card` 中则隐藏外层 `.feed-card`（同样整体网格单元）。
- **不匹配（保留）**：
  - 独立“正在直播”区域的 `.bili-live-card`（无论是否带 `is-rcmd`，不在 `.container.is-version8 .bili-feed-card` 内）；
  - `.bili-live-card.is-rcmd` 直接位于 `.container.is-version8` 下但没有 `.bili-feed-card` 外层；或 `.bili-feed-card` 不在 `.container.is-version8` 内；
  - `.bili-feed-card > .bili-live-card` 不带 `.is-rcmd`；
  - `.bili-feed-card` 中装的是普通 `.bili-video-card`（即使标题含“直播中”且链接到 `live.bilibili.com`，只要没有既有广告徽标/投放链接信号）；
  - 任意区域普通 `.bili-video-card`。
- **分类与计数**：归 `promoVideos`（不新增设置键、不改默认设置；popup 文案 label 仍为“推广视频”，description 改为“带广告标记的视频、推荐卡片与混入信息流的直播”）。每个 live wrapper 由 `addCandidate` 记一次；同一 `.bili-feed-card` 内若出现多张 `.bili-live-card.is-rcmd`，map 以同一 wrapper 为键只保留一个候选；内部 live 卡没有独立候选（也不在 `CARD_ROOT_SELECTOR` 中），因此 `promoVideos` 只 +1。既有广告视频卡仍按原规则贡献 count。`pageAds`/banners 规则未动。
- **与 v1.0.2 自动补齐协同**：`measureAutofill` 只统计可见已加载 `.bili-video-card`（有非空标题），从不统计 `.bili-live-card`；v1.0.4 没有改它的目标/重试/清理逻辑。直播 wrapper 被隐藏后，若同屏 `visibleLoaded(.bili-video-card) < 列数×2`，下一次 `evaluateAutofill`（scan 后）会看到同一计数不足状态并照常走 settle 700ms / 尝试 1–3 次 / 达标停止；`.bili-live-card` 及其 wrapper 不出现在 `stateKey` 的卡片签名/pending 中，所以隐藏 live 不会引起 key 反复变化或死循环。若 visible 视频卡已 ≥ target，则不补（正确）。`promoVideos:false` 时该规则不收集，live 卡与原有广告一起恢复；`banners:false` 只影响轮播，不影响 promoVideos 的直播结构规则；master off 全部恢复。未改任何 JavaScript 运行时逻辑（仅 rules 收集器加一段规则 + popup 描述 + 版本）。

### 13.3 验证证据（builder，2026-12-27，未改 tests/）

1. **jsdom 新测试** `selftest-v104-feed-live.cjs`：**31 条断言全过**。真实结构精简夹具（`container.is-version8` → `bili-feed-card > bili-live-card.is-rcmd.enable-no-interest`，含 `live.bilibili.com` 链接、“直播中”文本、in-line live player 等）验证：
   - 初始 hidden 根仅 3 个：`#feed-live`（`.bili-feed-card` → promoVideos）、`#feed-live-wrapped`（`.feed-card > .bili-feed-card > .bili-live-card.is-rcmd` → 外层 `.feed-card` promoVideos）、`#feed-ad`（既有广告视频）；内部 `#liveCard` 与外层内 `.bili-feed-card` 没有单独 attr；总 `/` 计数 total 3、byCategory promoVideos 3、banners/pageAds/courseCards 0。
   - 以下全部无 hidden attr 且保留：`#feed-normal-video`（普通视频）、`#feed-normal-live-title`（标题含“直播中”且链接 `live.bilibili.com` 的普通 `.bili-video-card`）、`#feed-nonrcmd-live`（无 is-rcmd）、`#feed-ad2`（标题含广告/推广但无信号）、`#loose-live-in-grid`（网格内无 bili-feed-card 的 live-rcmd）、`#outside-grid`/`#outside-live`（网格外 bili-feed-card live）、`#ind-live` 与 `#ind-rcmd-live`（独立正在直播区，含/不含 is-rcmd 均保留）。
   - 分类隔离：`banners:false` 不影响 promoVideos 仍 3；`promoVideos:false` → total 0、hidden attr 0、`#feed-live` computed display 恢复可见；`promoVideos:true` → 重新 hidden 3；`enabled:false` → 全恢复；`enabled:true` → 3 个重新 hidden。
2. **Edge 真实渲染 + v1.0.2 自动补齐协同夹具** (`verify-v104-autofill-live.cjs`, **全部 PASS**)：1280×800，4 列主 grid（真实 CSS `display:grid; grid-template-columns:repeat(4,1fr); gap:20px`）+ `.recommended-swipe` + 6 正常 `.bili-video-card` + 1 广告 `.bili-video-card`（`info--ad`）+ 1 `.bili-feed-card > .bili-live-card.is-rcmd` + 下方 `.load-more-anchor`（视口外）；window scroll listener 只有当 anchor 进视口且收到 scroll 才 30ms 后 append 一批（2 正常视频 + 1 广告视频）。
   - 初始（250ms）：hidden = `[swipe, ad01, feed-live]`，`feed-live` attr=`promoVideos`、display none、内部 live 无单独 attr；可见已加载 `.bili-video-card` = **6**；feed-fixed=true；grid columns 4。
   - 自动补齐在约 **0.64s** 后完成：hidden 变 `[swipe, ad01, feed-live, qa-b1ad]`，可见已加载视频卡 = **8**，`scrollEvents=1, batches=['b1'], loadRequests=1, scrollY=0`，anchor 恢复 style=null/static/none、回折下；GET_STATUS **total 4 = banners 1（swipe）+ promoVideos 3（旧广告 1 + 直播 wrapper 1 + 新广告 1）**；继续等 2s 无更多 batch/scroll。
   - `promoVideos:false`：hidden 只剩 `[swipe]`，`feed-live` attr=null、display block（恢复），旧/新广告可见；可见已加载 `.bili-video-card`=10（≥8）所以没有新增 autofill（batches 仍 1、scroll 仍 1）；GET_STATUS total1 = banners1。`promoVideos:true`：重新 hidden live+2 广告，visibleLoaded=8，batches 仍 1，GET_STATUS total4 / promoVideos3。pageerror 0。
3. 回归：`node --check` 5 个 JS 全过；旧 jsdom 内容脚本 66 断言、popup 65 断言、banner 范围用例、v1.0.3 固定广告 33 断言全过；manifest JSON、14 个引用、permissions `["storage"]`、无 host_permissions；版本 manifest/rules VERSION/popup HTML 与 JS fallback/CSS 注释/README/本文件 = 1.0.4；popup promoVideos-desc 文本已更新。`rules.js` 导出 `FEED_LIVE_SELECTOR`。

### 13.4 v1.0.4 新增限制 / 注意

- 仅精确结构 `.container.is-version8 .bili-feed-card > .bili-live-card.is-rcmd` 命中；若 B 站改版（主网格容器 class、外层 `.bili-feed-card`、或移除 `is-rcmd` 类）该直播卡会再次漏网，按 fail-open 不会错误隐藏其他内容。若主网格内直播卡改成其他包装/无 `.bili-feed-card`，本版保守保留，需要新结构证据再扩规则。
- 不按“直播中”文字或 `live.bilibili.com` 链接判定，所以普通 `.bili-video-card` 标题/链接含这些内容不会误伤；反过来带有直播语义但没有上述类的卡片也不会被隐藏。
- `promoVideos` 关闭时直播推荐卡与所有广告一起恢复；`banners` 开关不会单独控制该规则（归 promoVideos 的语义）。独立正在直播区/非推荐直播/网格外 live 卡保留（按需求）。
- 与 v1.0.2 补齐的协同依赖“只数 `.bili-video-card`”的既有口径：v1.0.4 只是让直播 wrapper 从可见网格里消失，`visibleLoaded` 原本就不把直播卡算入，因此不会额外触发/阻止补齐；若首屏视频卡原本已 ≥ target，隐藏直播不会强制额外加载。真实登录态带该直播卡的首页 live 复现由 lead 截图/抓取佐证；未登录 live 本次未再复抓（fixture 用 lead 抓取的精简真实结构 + 注入验证）。

## 14. v1.0.5 — “换一换”/首屏 head `.feed-card` 组补齐

### 14.1 问题与根因（Lead live 复现 + builder live 复核）

- 用户：点击首页“换一换”后只刷新出 6 个新视频卡，4 列应 8 个。
- Lead 在真实 Edge 未登录首页（v1.0.4，1280×800，带扩展）复现：点击 `.feed-roll-btn .roll-btn` 后，B 站把 **直接子项索引 1–10 的 10 个 `.feed-card`（head.recommend 组）整组替换**；新 10 个 `.feed-card` 中 1 个登录引导卡（无 `.bili-video-card`）、6 个当前可见正常视频 `.bili-video-card`、另 3 个有已加载正常标题的 `.bili-video-card` 但被 B 站自己的响应式 CSS `@media (min-width:1140px)... .container .feed-card:nth-of-type(n+9){display:none}` 隐藏（它们**没有** `data-biliclean-hidden`，不是我们隐藏的）。原第二轮第一个旧 `.bili-feed-card`（P 区）被顶进第二排空位，所以用户只看到 6 个新视频。
- builder 在 v1.0.4 live 1280×800 复测初始页：`.container.is-version8` 有 10 个 direct `.feed-card`，B 站 CSS 隐藏 slot 8/9/10（feed-card 的 nth-of-type 9/10/11；slot1 是 `recommended-swipe`），`headVisibleLoaded=7`；旧的 `.bili-feed-card`（P 区）top=659 进入第二排第 4 格。点击换一换后 `headVisibleLoaded=6`、被 B 站 CSS 隐藏的 3 个正常视频仍在 DOM（display:none），P 区仍补在第二排。1440（5 列）初始 10 个 head 全部可见、`headVisibleLoaded=10`（B 站 CSS 在该断点为 `nth-of-type(n+12)`）。
- 根因：v1.0.1 隐藏轮播并把直接子项 margin-top 归零、使网格回流，但没有恢复被 B 站 `nth-of-type` 规则隐藏的 head `.feed-card`；v1.0.2 全局 autofill 只看可见 `.bili-video-card`，而 P 区旧视频让全局可见数 ≥ 8，所以 autofill 也不会为此 load-more。它在换一换后稳定地只显示 6 个新视频 + 前方旧 P。

### 14.2 机制（`content/content.js` + `content/content.css`）

- **标记/CSS**：`REVEAL_ATTR = 'data-biliclean-revealed'`，值为 `"1"`，只加在 direct `.container.is-version8 > .feed-card`。CSS：
  ```css
  .container.is-version8[data-biliclean-feed-fixed] > .feed-card[data-biliclean-revealed]:not([data-biliclean-hidden]) { display: block !important; }
  ```
  `:not([data-biliclean-hidden])` 保证不会复活我们隐藏的广告/推广卡；只在 feed-fixed（轮播确实被隐藏）上下文生效。不是隐藏目标、不改变 `promoVideos`/`pageAds`/banners 计数，不写入 `data-biliclean-hidden`。
- **资格**：`settingsLoaded && settings.enabled`；严格首页 path `isAutofillHomePath()`（host www/bilibili，path `/`、`/index.html`、`/index.shtml`，query/hash 不限）；存在 `.container.is-version8[data-biliclean-feed-fixed]`（即 banners on 且推荐轮播被隐藏；banners off/master off/路由偏离时该属性已被现有 layout 逻辑移除/清除）；computed 列数可解析。与 `promoVideos` 开关无关（但带 `data-biliclean-hidden` 的 feed-card 永不揭）。
- **每次 scan 的算法**（`applyHeadRevealHints()`，在 `scanNow` 中 `applyLayoutHints(selected)` 之后、`setCounts` / `evaluateAutofill` 之前同步调用）：
  1. `clearHeadReveals()` 移除文档中所有 `[data-biliclean-revealed]`（每次全量重算，绝不累积标记）。
  2. `grid.children` 中 `classList.contains('feed-card')` 的**直接** `.feed-card` 组成 head 组（不含 `.bili-feed-card` P 区、不含 `.bili-video-card`、直播卡等）。
  3. `visibleLoaded` = head 组内、对每个 `.bili-video-card`：`getLoadedCardSignature(card) !== null`（有非空标题/回退内容；skeleton 或登录引导卡无 `.bili-video-card` 或空标题 → 不计）且 `isAutofillCardVisible(card)`（无 `[data-biliclean-hidden]` 祖先、display/visibility 可见、非 hidden）。`target = getAutofillColumns(grid) × 2`（4 列 8，5 列 10）。
  4. 若 `visibleLoaded >= target` 直接 return（不揭任何卡）。否则按 DOM 顺序遍历 head feed-card：跳过 `closest('[data-biliclean-hidden]')`；清除旧标记后 `getComputedStyle(feedCard).display === 'none'` 才算被 B 站 CSS 隐藏；必须 `feedCardHasLoadedVideo(feedCard)`（含至少一张有标题的 `.bili-video-card`）；给它 `setAttribute(REVEAL_ATTR,'1')`，然后重新统计；若 `visibleLoaded` 没有增加（如规则未生效）就立刻 `removeAttribute` 并跳过（fail-safe）；一旦 `visibleLoaded >= target` 立即停止。只揭到刚好达标、不多揭；被我们隐藏的广告卡不会被揭。
- **触发/换一换**：无 click 监听。换一换整组替换 10 个 `.feed-card` 节点是 childList mutation → 既有 MutationObserver 100ms 防抖 scan；`applyHeadRevealHints` 每次重新清旧标记并统计新节点，自动按需要揭。点击后从 DOM 替换到揭完只需下一次 scan（通常 ~0.1s 量级）；重复点击/连续 generation 同样自动重算（旧节点已消失，新节点无旧 marker）。点击后的 "login guide" 卡无 `.bili-video-card`，不计数但正常显示；我们按正常视频卡数补足 target。
- **清理条件**：`clearLayoutHints()` 调用 `clearHeadReveals()`（`onNavigated`、顶层 fail-open 都走它）；`pagehide` 也清 reveal；`applyHeadRevealHints` 每次 scan 开头清空。banners off / master off → scan 移除 grid 的 `data-biliclean-feed-fixed`（原逻辑）→ 无资格 → reveal 属性清空，Bili 原 `display:none` 生效；重新启用后再下一次 scan 重新按需揭。只动 `data-biliclean-revealed`，不改 Bili CSS、不动 feed-fixed/hidden 属性。
- **与 v1.0.2 全局 autofill 协同**：顺序 = reveal → `evaluateAutofill()`。autofill 的 `measureAutofill` 仍统计**整个 grid** 可见已加载 `.bili-video-card`（现在包含刚揭出的 head 卡）；head 揭示目标是**head 组专用** `列数×2`。所以：head 揭到 target 后，autofill 看到全局计数 ≥ target → `autofillCancelAll()`，不预加载（若之前无 timer 则继续无 timer）；若 head 候选全部揭尽后全局仍 < target → 既有 autofill 照常 settle 700ms / 最多 3 次尝试 load-more；若全局已 ≥8（例如旧 P 很多视频）而 head 不足，reveal 仍按 head 计数继续揭到 8（有候选时），autofill 因全局已达标不额外加载。换一换时 reveal 不会与 autofill 抢跑：同一 scan 先完成 reveal，再评估 autofill；autofill stateKey 里仍只有可见 `.bili-video-card` 的签名/pending，不含 reveal attr（因此揭示本身不会触发 key 反复变化）。揭后若仍不足，autofill 所见的全局可见计数才是唯一 load-more 依据。若一批后仍 < target，v1.0.2 会因新卡改变 state key 允许下一次（每状态最多 3 次，总上限不变）。
- 未新增设置键、消息类型、权限或默认值；popup 无需新增 UI（本机制自动运行）。

### 14.3 验证证据（builder，2026-12-27）

1. **live 真实未登录首页 1280×800**（`verify-v105-live.cjs`，v1.0.5 扩展；真实 `https://www.bilibili.com/`）：
   - 初始：head 10 个 `.feed-card`，`headVisibleLoaded` = **8**（v1.0.4 为 7）；`data-biliclean-revealed` 恰好 **1** 个（head slot 8 / 0-based idx 7），slot 9/10 仍 `display:none` 且无 attr；`hiddenRoot` 只含原 swipe =1（reveal 不增加 hidden 计数）；旧 P 第一张 top=**659**（gridTop=164；row3 阈值 164+2×248=660，1px 舍入内）→ 旧 P 从第二排被推到第三排；`scrollY=0`。
   - 第 1 次点击 `.feed-roll-btn .roll-btn` 后：新 10 个 head `.feed-card` 中 1 个登录引导卡可见但不计、visibleLoaded = **8**、`revealed=2`（DOM 顺序的具体 slot 8/9），第 3 个隐藏正常槽（slot 10）仍 `display:none` 且无 attr；旧 P 第一张 top=659 = row3（不再进前两排）；scrollY=0；0.8s 后仍 8 / revealed 2。
   - 第 2 次点击后：再次自动补到 visibleLoaded=8、revealed=2，旧 P 仍 row3；0.7s 稳定；第 3 次点击（测试中循环回 state1）仍到 8。
   - 1440（另起 live 运行）：初始 5 列、head 10、visibleLoaded=10、`revealed=0`（自然已满足 target10；reveal 清空）。某次点击后 B 站给 1 个登录引导卡 + 9 个正常视频（无隐藏候选）：静态可见 head=10 个 `.feed-card`（1 login+9 视频），visibleLoaded=9、revealed=0、旧 P 仍 row3；这是 target10 在仅 9 个正常视频时不可达的情形（见 §14.4），在不含登录卡时 1440 初始/点击均 10。**QA 的确定性 5col fixture（1 login+9 visible normal+2 hidden normal）下可见 loaded=10、revealed=1**（见下一项）。
   - 注：一次 v1.0.5 live 测试脚本在“点击2 后 resize 到 1440”的断言遇到该随机 login 卡（visibleLoaded 9 而不是硬编码 10）；1280 核心断言全过；该现象是 5 列只有 9 个 normal 视频不可达 target 的限制，非 reveal 回归。100% 确定性的 4/5 列断言见 Edge fixture。
2. **确定性 Edge 真实渲染夹具** `verify-v105-head-fixture.cjs`：**25 条断言全过**（路由到真实 https Bilibili 源，unpacked 扩展 + 真实 CSS/DOM）。夹具：4 列 @1280；swipe + 10 direct `.feed-card` + 8 旧 P `.bili-feed-card` + `换一换` 按钮；Bili 风格响应式 CSS：≤1399 `#grid>.feed-card:nth-of-type(n+9){display:none}`，≥1400 `n+12`。状态 0=10 normal；状态1=login+6 visible normal+3 hidden normal；状态2=login+6 visible normal+hidden[ad,norm,norm]；点击循环 1→2→1。
   - 初始：visibleLoaded=8、revealed=1（仅 slot8）；slot9/10 仍 display none 无 attr；旧 P row3（pFirstTop 1096 ≥ row3Top 1092）；hiddenRoot=1（仅 swipe）。
   - click1（state1）：visibleLoaded=8、revealed=2（slot8/9 DOM 顺序）；login 可见但不计数；slot10 仍 hidden；旧 P row3；scrollY=0。
   - click2（state2）：ad 槽（slot8）带 `data-biliclean-hidden="promoVideos"`、display none、`revealed=false`（不复活）；revealed=2 恰为 slot9/10 两个 normal；hiddenRoot=2（swipe+ad，证明 reveal 不加 hidden 计数）；旧 P row3；再 click3→state1 又自动补 8（revealed slot8/9）。
   - banners off：`revealedCount=0`、`feedFixed=false`；banners on：恢复 visibleLoaded8/revealed2。master off：reveal 清空、hiddenRoot=0（恢复原页面；Bili CSS 下该状态可见加载 head 6<8，不会被补充）；master on：revealed2 恢复。
   - 5col 单独页面 1440：grid columns=5、12 个 direct feed-card（1 login+9 visible normal+2 hidden normal，swipe + n+12 CSS）、visibleLoaded=10、revealedCount=1 仅 slot11、slot12 仍 display none 无 attr。pageerror=0。
3. 回归：`node --check` 5 个 JS 全过；旧 jsdom 内容脚本 66 断言、popup 65 断言、banner 范围用例、v1.0.3 fixed-ad 33 断言、v1.0.4 feed-live 31 断言全过；manifest JSON / 14 引用 / permissions `["storage"]` / 无 host_permissions；版本 manifest/rules VERSION/popup HTML 与 JS fallback/CSS 注释/README/本文件 = 1.0.5。

### 14.4 v1.0.5 新增限制 / 注意

- 机制依赖 B 站用 CSS `display:none`（`nth-of-type` 响应式规则）隐藏**已加载**的 direct `.feed-card`，且这些卡在 `.container.is-version8` 直接子级。若 B 站改为不渲染/不加载这些卡、换容器/换类、或把 head 卡移到嵌套 wrapper，本规则会找不到候选（fail-open，不误隐藏），需要新结构证据再扩展。
- 判定“被 B 站 CSS 隐藏”用清除 reveal 后的 `getComputedStyle(feedCard).display === 'none'`（满足 lead 的“被 nth CSS display:none”诉求）；如果未来 B 站有非广告原因把已加载正常视频 `.feed-card` 设为 display:none，也可能会被本机制揭示到 target 内（仅正常视频、不会复活我们隐藏的广告卡；目前 live 仅见 nth-of-type 情形）。
- 目标只数 head 组内的正常 `.bili-video-card`。当 head 组里出现登录引导卡时（点击换一换常见：1 login +6 visible+3 hidden normal），4 列要揭 2 个 hidden 才能到 visibleLoaded=8；此时 9 个可见 head 项里含 1 个 login 卡，**8 个新视频有 1 个会在第 3 排**，但旧 P 已被推到第 3 排之后（不再占前两排）。5 列若只有 9 个正常视频（1 login +9）且没有隐藏候选，则 visibleLoaded 最高 9 < target10；我们不会多揭/强行加载，旧 P 也仍在第3排；此残差来自可用 normal 视频数量本身。若全局可见数量 < target，v1.0.2 autofill 仍会按旧规则用 `load-more` 补齐。
- 每次 scan 都会清空并重算 `data-biliclean-revealed`，会有少量样式重算；不创建新 timer/observer/事件监听，无累积计数/属性。每次重加后重新 `getComputedStyle` 验证是否真的增加了可见数，未增加就移除 attr，不会无限循环。
- 换一换后旧 P 被推到第3排、不会“补进前两排”；但仅靠本机制不保证“前两排全是新视频”（login 引导卡占位情况下 8 个新视频中 1 个在第3排是正常结果）。与 v1.0.2 共用全局计数，不修改 autofill 的 target（仍为全局列数×2）/阈值/重试逻辑。
