# 首页 feed 布局回归 · 线上 B 站规则取材记录（2026-12-26）

本文件记录 QA 为 v1.0.1 布局回归夹具取材而做的**只读、未登录**线上观察。
它只用于证明夹具的网格/nth-of-type 规则与真实首页一致；确定性的验收测试
全部离线运行在 `layout-*.html` 夹具上，不依赖网络。

## 1. 获取方式

- 时间：2026-12-26（Asia/Singapore，UTC+8）下午
- 浏览器/工具：本机 Edge 159 headless（`selftest/live-home-probe.mjs`，只读打开公开首页，无登录、无写操作）；另以普通 GET 获取首页 HTML 与样式表。
- 首页 HTML：`https://www.bilibili.com/`（抓取时 162,484 字节，SHA-256 `47fc4ba1648b635a03db55f05389ea4c1ade696dda207b22b60716a710eef9cd`）
- 首页实际链接的样式表：`https://s1.hdslb.com/bfs/static/shanks/laputa-home/assets/index-9ad29398.css`（393,066 字节，SHA-256 `9ad29398e1d101ae75968dbedd48108fcac08c208efc27609dd43afebec28bed`）
- 原始下载与诊断输出留在 `tests/artifacts/`（不入库的关键证据副本）：`live-home.css`、`live-home.html`、`live-probe-plain-1280.log`、`live-probe-plain-1440.log`、`live-probe-ext-1280.log`、`e2e/live-plain-home.html`。

## 2. 真实样式表中的关键规则（从上述 CSS 中检索/解析）

```css
.recommended-container_floor-aside .container { grid-gap:20px }

/* <1400px：4 列；第 6 个直接子项起 margin-top:40px；第 13 个起 22px */
@media(max-width:1139.9px),
@media(min-width:1140px) and (max-width:1299.9px),
@media(min-width:1300px) and (max-width:1399.9px) {
  .recommended-container_floor-aside .container { display:grid; position:relative; width:100%; grid-template-columns:repeat(4,1fr) }
  .recommended-container_floor-aside .container > *:nth-of-type(n+6) { margin-top:40px }
  .recommended-container_floor-aside .container.is-version8 > *:nth-of-type(n+13) { margin-top:22px }
  .recommended-container_floor-aside .container .feed-card:nth-of-type(n+9) { display:none }
}

/* >=1400px：5 列；第 5/6/7 个子项 margin-top:0；第 8 个起 40px；第 13 个起 24px */
@media(min-width:1400px) and (max-width:1559.9px),
@media(min-width:1560px) and (max-width:2059.9px),
@media(min-width:2060px) {
  .recommended-container_floor-aside .container { display:grid; position:relative; width:100%; grid-template-columns:repeat(5,1fr) }
  .recommended-container_floor-aside .container > *:nth-of-type(5),
  .recommended-container_floor-aside .container > *:nth-of-type(6),
  .recommended-container_floor-aside .container > *:nth-of-type(7) { margin-top:0 }
  .recommended-container_floor-aside .container > *:nth-of-type(n+8) { margin-top:40px }
  .recommended-container_floor-aside .container.is-version8 > *:nth-of-type(n+13) { margin-top:24px }
  .recommended-container_floor-aside .container .feed-card:nth-of-type(n+12) { display:none }
}
```

（以上为便于阅读做了换行/合并等价格式；`layout-bilibili.css` 以同样数值和选择器语义复制这些规则。真实 CSS 中多余的宽高/向导/动画等无关规则未复制。）

## 3. 观察到的 hydrated 直接子项类型（1280×800，无扩展）

`document.querySelector('.recommended-container_floor-aside .container.is-version8').children`（24 个，div）：

| index | class | 说明 |
| ---: | --- | --- |
| 0 | `recommended-swipe` | 2×2 网格跨度，570×475px，左列 |
| 1–10 | `feed-card` | 10 个；其中第 8–10 个（div 第 9–11 个）被 B 站自己的 `nth-of-type(n+9)` 规则 display:none |
| 11 | `floor-single-card` | 与 feed-card 5–7 组成第 3 行（均 margin-top:40px） |
| 12–14 | `bili-video-card` | 第 4 行起 margin-top:22px |
| 15 | `load-more-anchor` | 同上 |
| 16–18 | `bili-video-card` |  |
| 19 | `floor-single-card` |  |
| 20–22 | `bili-video-card` |  |
| 23 | `floor-single-card` |  |

计算样式：grid `display:grid`，`grid-template-columns: 275px 275px 275px 275px`，`gap:20px`；可见各项的 `top` 在同一行全部相同（无扩展的原始页面是对齐的）：

| 行 | top | 构成 |
| ---: | ---: | --- |
| 1 | 255px | swipe + feed 1–2（swipe 跨两行） |
| 2 | 503px | feed 3–4 |
| 3 | 790px | feed 5–7 + floor-01（margin-top:40px，行距 = 228+40+20） |
| 4 | 1076px | bili-video-01..03 + load-more-01（margin-top:22px） |
| 5 | 1362px | bili-video-04..06 + floor-02 |
| 6 | 1647px | bili-video-07..09 + floor-03 |

1440×800 无扩展首页的补充确认：`grid-template-columns: 248px 248px 248px 248px 248px`、`gap:20px`、swipe 516×449 跨 2×2；前 6 个 feed-card 填满右 3×2 块，第 7–11 项（含第 11 个 `floor-single-card`）同为 margin-top:40px，第 12 项起为 24px——与上面的 >=1400px 规则一致。

## 4. 与夹具的对应和差异（有意为之）

- `layout-4col.html` 的 24 个直接子项顺序与上表完全一致（`SFFFFFFFFFFLVVVMVVVLVVVL`：S=swipe、F=feed-card、L=floor-single-card、V=bili-video-card、M=load-more-anchor）。
- 线上 1440 的 hydrated DOM 与 1280 并不完全相同（例如 1440 观察到 10 个 feed-card 的变体，且多次加载的实验组会变）。为稳定覆盖 5 列规则，`layout-5col.html` 使用「9 个 feed-card → floor → bili-feed-card → bili-video-card×3 → load-more → bili-video×3 → floor → bili-video×3 → floor → bili-video×3」的混合序列；它满足真实 CSS 的同一套规则，在无扩展原始布局下所有行对齐，而旧 v1.0.0 的部分补偿 `> .feed-card` 会在第 2 行产生 40px 分裂。夹具是对真实**规则**的忠实模拟，不是对某一时刻线上内容的快照。
- 夹具将所有直接卡片高度统一为 228px、设置相同的 20px gap；真实页面首屏卡片高度可能在 228/244px 间变化（排版/摘要），不影响本回归所验证的「同一行 top 必须一致、行间隙一致」不变量。
- 只有 `recommended-swipe` 与 `floor-single-card` 带 banner 类名，无广告徽标/creative_id 等 promo 标记：本夹具的扩展行为因此是「banners 默认开 → 隐藏 swipe + 3 个 floor；banners 关 → 全部恢复」。

## 5. 旧 v1.0.0 在夹具上的实测（QA，Edge 159 headless）

从 `tests/fixtures/baselines/BiliClean-v1.0.0.zip`（与 `dist/BiliClean-v1.0.0.zip` 同哈希 `df467ca4…51818502`）解压加载：

- `layout-4col.html` @1280：可见 17 项。第 2 行 `feed-05/06/07 top=299`，`video-01 top=321` → **同排第 4 张低 22px**（3+1）。第 3–5 行行间隙 42px（=20 gap + 22 margin）而非统一的 20px。`data-biliclean-feed-fixed` 已设置，但 v1.0.0 的 CSS 只命中 `> .feed-card`。
- `layout-5col.html` @1440：可见 23 项。第 2 行 `feed-06/07/08/09 top=299`，`feedwrap-01 top=339` → **第 5 张低 40px**（4+1）。后续行间隙 44px（=20+24）。
- v1.0.1（`> *` + `recommended-swipe` 位于 is-version8 时无条件 feed-fixed）：上述 6 个宽度（1280/1366/1399/1400/1440/1600）全部行 top 一致、所有行间隙 20px、margin-top 全为 0px。`e2e/layout-regression.test.mjs` 把它固化为自动断言，并把上面的旧版本失败作为 `regression proof` 用例保留。
