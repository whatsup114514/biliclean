# BiliClean · 哔哩净化 — 扩展实现（v1.0.5）

这是可直接“加载已解压的扩展程序”的 Chrome Manifest V3 目录。用户安装、使用与隐私说明见仓库根目录的 `README.md`；接口、规则、验证证据与已知限制见 `../docs/IMPLEMENTATION.md`。

## 加载

1. 打开 `chrome://extensions/` 或 `edge://extensions/`，启用“开发者模式”。
2. 点击“加载已解压的扩展程序”，选择本 `extension/` 目录（包含 `manifest.json` 的这一层）。
3. 打开或刷新哔哩哔哩页面；已打开的 B 站页面需要刷新一次才会注入新版内容脚本。

## 实现速览

- `manifest.json`：MV3；`permissions` 只有 `storage`；无 `tabs`、`webRequest`、`host_permissions`；内容脚本仅匹配 Bilibili 域名（含 HTTP 仅供本地 fixture），`run_at: document_start`。
- `content/rules.js` → `content/content.js`：设置读取、广告目标识别、用 `data-biliclean-hidden="<category>"` + `display:none !important` 隐藏（从不 remove DOM）、嵌套只计最外层、MutationObserver + storage 热更新 + SPA 导航处理。
- `content/content.css`：隐藏规则，以及首页 banner / 轮播隐藏后的导航与网格布局补偿。
- `content/page-hook.js`（MAIN world）：只把 `history.pushState/replaceState` 等转成 DOM 事件，供 SPA 即时重扫。
- `background/service-worker.js`：`chrome.storage.sync.settings` 默认值初始化；按 `sender.tab.id` 维护角标（loading 清除、complete 对账）。
- `popup/popup.html|css|js`：340px 中文界面，总开关 + 四个分类开关，`role="switch"`、可见焦点、`aria-live` 状态，亮/暗色；稳定 `data-testid` 见实现笔记。
- `icons/icon{16,32,48,128}.png`：本地生成，全部随扩展打包。

## 设置（`chrome.storage.sync` → `settings`）

```json
{ "enabled": true, "promoVideos": true, "banners": true, "pageAds": true, "courseCards": true }
```

## 消息（`chrome.runtime` / `chrome.tabs.sendMessage`）

- popup → content：`BILICLEAN_GET_STATUS` → `{ ok: true, status: { supported: true, enabled, counts: { total, byCategory } } }`。
- content → runtime：`BILICLEAN_COUNT` → `{ type, count }`（计数变化时；service worker 据此更新角标）。
- 可选：`BILICLEAN_APPLY_SETTINGS`（popup 切换后主动应用完整 settings）、`BILICLEAN_REFRESH`（强制重扫）。

## 修改后

没有构建步骤；改完源文件后在扩展管理页点“重新加载”，并刷新已打开的 B 站标签页。检查语法可用 `node --check content/content.js`（以及其余 JS 文件）；manifest 为 UTF-8 JSON。

## v1.0.1 修复

隐藏首页轮播后，`.container.is-version8` 的直接子项会混合出现 `.feed-card` / `.bili-feed-card` / `.bili-video-card` / `.load-more-anchor`；B 站自带的 `nth-of-type` 规则仍会给非 `.feed-card` 子项加 22/40px 的 `margin-top`，造成同排卡片高低不一。v1.0.1 在 `data-biliclean-feed-fixed` 存在时对所有直接子项统一 `margin-top: 0 !important`，并让该属性只随被隐藏的 `.recommended-swipe` 添加/移除；`banners` 或总开关关闭后不加属性、不改网格间距。

## v1.0.2 首屏自动补齐

仅当首页推荐轮播被 `banners` 隐藏（`.container.is-version8[data-biliclean-feed-fixed]`，且 `.recommended-swipe` 仍带 `data-biliclean-hidden`）、`settings.enabled` 且当前路径是首页时：按 grid 计算列数，目标 = 列数×2（4 列 8，5 列 10）；统计 grid 内**可见、已加载**的 `.bili-video-card`（有非空标题；隐藏广告、skeleton 占位、banner、anchor 不计）。不足时先等测量状态稳定（默认 700ms；有可见未加载占位时 2500ms），然后给 `.container.is-version8 > .load-more-anchor` 临时设置 `position:relative; transform:translateY(-shift); opacity:0; pointer-events:none; z-index:-1` 并派发 `window` 的 `scroll` 事件（最多每次 2 回、间隔 250ms、临时样式保持 500ms 后/达标即恢复原 inline 值），从而让 B 站自己的加载器加载下一批而不改变 `scrollY`。每个不足状态最多 3 次尝试（失败间隔 800ms / 1200ms），随后 exhausted 停表；卡片身份/数量、列数或 anchor 变化（含“换一换”）会开始新一轮。`banners` off、总开关 off、非首页路径、非 grid 或没有 anchor 都不会触发/立即清理，没有新增存储设置或消息接口。更精确的阈值与验证见 `../docs/IMPLEMENTATION.md` §11。

## v1.0.3 右侧固定广告图标漏网修复

首页侧边栏 `FixedAdCard`（B 站当前首页 JS bundle `index-48c13370.js`）在关闭/频次受限状态会渲染 `.palette-button-wrap > .fixed-card`，其中是 38×38 的 `.btn-ad > img.ad-img` 以及 `.line`；v1.0.2 只匹配 `.palette-button-adcard`，漏掉了这个纯图标状态。v1.0.3 在 `PAGE_AD_SELECTORS` 增加作用域限定的 `.palette-button-wrap .fixed-card`（整块隐藏仅用于固定广告的 wrapper，连同 btn-ad / line / 空壳，不占位）与 `.palette-button-wrap .btn-ad`（防御性 fallback）。不会匹配孤立的 `.fixed-card` / `.btn-ad`，也不涉及 `watchlater-pip-button`、`flexible-roll-btn`、`feed-roll-btn`、`roll-btn`；`pageAds:false` / 总开关关闭时恢复。依据与验证见 `../docs/IMPLEMENTATION.md` §12。

## v1.0.4 首页信息流混入的直播推荐卡

首页 `.container.is-version8` 主推荐网格中出现的直播推荐卡（直接子项 `.bili-feed-card > .bili-live-card.is-rcmd`，没有 `.bili-video-card`）由 v1.0.4 归入 `promoVideos` 隐藏。规则是明确结构选择器 `.container.is-version8 .bili-feed-card > .bili-live-card.is-rcmd`，隐藏整个 `.bili-feed-card`（或外层 `.feed-card`）网格包装，使网格自然回流；**独立区域的普通 `.bili-live-card` 保持不变**。不按“直播中”文本或 `live.bilibili.com` 链接判定；不新增设置/消息。v1.0.2 首屏自动补齐只统计 `.bili-video-card`，不会把直播卡当作视频卡，隐藏直播 wrapper 后的缺口仍由现有补齐状态机处理。详见 `../docs/IMPLEMENTATION.md` §13。

## v1.0.5 “换一换”/首屏 head `.feed-card` 组补齐

点击首页“换一换”后 B 站只替换 direct `.feed-card`（head 组）10 个节点，其中部分新卡被 B 站 `nth-of-type(n+9)` 响应式规则 `display:none`（最初为轮播占位设计），v1.0.1 隐藏轮播后没放开；旧 `.bili-feed-card` P 项被顶进第二排，所以只看见 6 个新视频。v1.0.5 每次 scan 先清旧 `data-biliclean-revealed`，只统计 `.container.is-version8` 的**直接 `.feed-card` 子项**内可见已加载正常 `.bili-video-card`（排除 `data-biliclean-hidden`、登录引导卡、skeleton、P 区/直播卡），不足 `computed 列数×2` 时按 DOM 顺序对“被 B 站 CSS display:none 且含已加载正常视频卡”的 `.feed-card` 依次加 `data-biliclean-revealed="1"`，CSS 在 feed-fixed 下 `display:block !important`（`:not([data-biliclean-hidden])` 防复活），只揭到刚好达标。`banners` off/总开关 off/离开首页时清空属性；换一换替换整组后下一次 scan 自动重算，无需 click 监听。揭示只改可见性、不加入隐藏计数/不改消息/设置；v1.0.2 全局 autofill 仍按整体可见已加载 `.bili-video-card` 计数（揭示后若已达标就不 load-more）。详见 `../docs/IMPLEMENTATION.md` §14。

## 隐私

不发起网络请求、无远程代码/字体/图片、无统计上报；设置仅存于浏览器 `chrome.storage.sync`；页面处理全在本机，隐藏后的页面节点仍留在 DOM 中。
