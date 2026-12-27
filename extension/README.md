# BiliClean · 哔哩净化 — 扩展实现（v1.0.1）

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

## 隐私

不发起网络请求、无远程代码/字体/图片、无统计上报；设置仅存于浏览器 `chrome.storage.sync`；页面处理全在本机，隐藏后的页面节点仍留在 DOM 中。
