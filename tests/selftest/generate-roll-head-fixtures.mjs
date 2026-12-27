// Generates the v1.0.5 "换一换 only refreshes 6 videos" head-group fixtures.
// Run from tests/: node selftest/generate-roll-head-fixtures.mjs
import fs from 'node:fs';
import path from 'node:path';

const outDir = path.resolve('fixtures');
const normal = (id) => ({ id, kind: 'normal' });
const login = (id) => ({ id, kind: 'login' });
const ad = (id) => ({ id, kind: 'ad' });
const skeleton = (id) => ({ id, kind: 'skeleton' });
const pad = (n) => String(n).padStart(2, '0');

const groups4 = [
  { label: 'initial-all-normal', slots: Array.from({ length: 10 }, (_, i) => normal('roll-i-' + pad(i + 1))) },
  {
    label: 'swapA-login-6-visible-3-hidden-normal',
    slots: [
      login('roll-a-login'),
      ...Array.from({ length: 6 }, (_, i) => normal('roll-a-v' + pad(i + 1))),
      ...Array.from({ length: 3 }, (_, i) => normal('roll-a-v' + pad(i + 7)))
    ]
  },
  {
    label: 'swapB-7-visible-hidden-ad-2-hidden-normal',
    slots: [
      ...Array.from({ length: 7 }, (_, i) => normal('roll-b-v' + pad(i + 1))),
      ad('roll-b-ad'),
      normal('roll-b-v08'),
      normal('roll-b-v09')
    ]
  }
];
const groups5 = [
  { label: 'initial-12-all-normal', slots: Array.from({ length: 12 }, (_, i) => normal('roll5-i-' + pad(i + 1))) },
  {
    label: 'swap-login-9-visible-2-hidden-normal',
    slots: [
      login('roll5-a-login'),
      ...Array.from({ length: 9 }, (_, i) => normal('roll5-a-v' + pad(i + 1))),
      ...Array.from({ length: 2 }, (_, i) => normal('roll5-a-v' + pad(i + 10)))
    ]
  }
];
const fallbackSlots = [
  login('fb-login-1'),
  ...Array.from({ length: 5 }, (_, i) => normal('fb-v' + pad(i + 1))),
  login('fb-login-2'),
  normal('fb-v06'),
  login('fb-login-3'),
  skeleton('fb-skeleton')
];

function feedCardHtml(slot, groupIndex, slotIndex) {
  const attrs = `data-qa-card="${slot.id}" data-qa-kind="${slot.kind}" data-qa-slot="${slotIndex + 1}" data-qa-group="${groupIndex}"`;
  if (slot.kind === 'login') {
    return `      <div class="feed-card" id="${slot.id}" ${attrs}>\n        <div class="qa-login-guide"><div class="qa-login-title">登录后收获更多精彩（脱敏）</div><div class="qa-login-desc">解锁更多感兴趣的内容</div><span class="qa-login-btn">立即登录</span></div>\n      </div>`;
  }
  if (slot.kind === 'skeleton') {
    return `      <div class="feed-card" id="${slot.id}" ${attrs}>\n        <div class="bili-video-card is-rcmd qa-skeleton-card" data-qa-card="${slot.id}" data-qa-kind="skeleton"><div class="bili-video-card__skeleton"></div></div>\n      </div>`;
  }
  const title = slot.kind === 'ad' ? `推广卡片 ${slot.id}（脱敏）` : `普通视频 ${slot.id}（脱敏）`;
  const badge = slot.kind === 'ad' ? '\n          <div class="bili-video-card__info--ad">广告</div>' : '';
  return `      <div class="feed-card" id="${slot.id}" ${attrs}>\n        <div class="bili-video-card is-rcmd" data-qa-card="${slot.id}" data-qa-kind="${slot.kind}">\n          <div class="qa-thumb">${slot.id}</div>\n          <h3 class="bili-video-card__info--tit">${title}</h3>${badge}\n        </div>\n      </div>`;
}

function pCardsHtml(prefix, count) {
  const rows = [];
  for (let i = 1; i <= count; i += 1) {
    const id = prefix + pad(i);
    rows.push(`      <div class="bili-feed-card" id="${id}" data-qa-card="${id}" data-qa-kind="old-p">\n        <div class="bili-video-card is-rcmd" data-qa-card="${id}" data-qa-kind="old-p">\n          <div class="qa-thumb">${id}</div>\n          <h3 class="bili-video-card__info--tit">旧 P 区视频 ${id}（脱敏）</h3>\n        </div>\n      </div>`);
  }
  return rows.join('\n');
}

function swipeHtml(id) {
  const cards = [1, 2, 3, 4].map((n) => `          <div class="swipe-card">推荐轮播 ${n}（脱敏）</div>`).join('\n');
  return `      <div class="recommended-swipe" id="${id}" data-qa-card="swipe">\n        <div class="recommended-swipe-core">\n${cards}\n        </div>\n      </div>`;
}

function anchorHtml(id) {
  return `      <div class="load-more-anchor" id="${id}" data-qa-card="load-more-anchor"><span class="qa-card-label">加载中…（load-more-anchor 脱敏）</span></div>`;
}

const baseAutofillConfig = `    window.__QA_AUTOFILL_CONFIG = {\n      batches: [\n        [{ kind: 'normal' }, { kind: 'normal' }, { kind: 'ad' }],\n        [{ kind: 'normal' }, { kind: 'normal' }, { kind: 'normal' }, { kind: 'normal' }],\n        [{ kind: 'normal' }, { kind: 'normal' }, { kind: 'normal' }, { kind: 'normal' }]\n      ]\n    };`;

function mainPage({ title, heading, desc, groups, pPrefix, pCount, swipeId, groupIndex }) {
  const headHtml = groups[0].slots.map((slot, i) => feedCardHtml(slot, 0, i)).join('\n');
  const cfg = JSON.stringify({ groups: groups.map((g) => ({ label: g.label, slots: g.slots.map((s) => ({ id: s.id, kind: s.kind })) })) });
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <link rel="stylesheet" href="/qa-layout.css">
  <link rel="stylesheet" href="/qa-autofill.css">
  <link rel="stylesheet" href="/qa-roll.css">
</head>
<body>
  <header class="qa-roll-bar">
    <h1>${heading}</h1>
    <p>${desc}</p>
    <div class="qa-roll-controls">
      <div class="feed-roll-btn" id="qa-feed-roll">
        <button class="roll-btn" id="qa-roll-btn" type="button"><span class="roll-btn-text">换一换</span></button>
      </div>
      <span class="qa-roll-generation" id="qa-roll-generation">group ${groupIndex} · generation 0</span>
    </div>
  </header>
  <div class="recommended-container_floor-aside">
    <div class="container is-version8" id="layout-grid">
${swipeHtml(swipeId)}
${headHtml}
${pCardsHtml(pPrefix, pCount)}
${anchorHtml('roll-load-more')}
    </div>
  </div>
  <script>
    window.__QA_ROLL_CONFIG = ${cfg};
${baseAutofillConfig}
  </script>
  <script src="/qa-autofill.js"></script>
  <script src="/qa-roll.js"></script>
</body>
</html>
`;
}

const roll4 = mainPage({
  title: 'BiliClean v1.0.5 换一换 head 组夹具 · 4 列',
  heading: 'BiliClean · 换一换只换 .feed-card head 组夹具（4 列，脱敏）',
  desc: '10 个直接 .feed-card；B 站 nth-of-type(n+9) 只显示前 7。初始全部 normal → 应揭 1 到 8；点击换一换替换整组（P 区 .bili-feed-card 不动）。',
  groups: groups4,
  pPrefix: 'roll-p-',
  pCount: 8,
  swipeId: 'roll-swipe',
  groupIndex: 0
});
const roll5 = mainPage({
  title: 'BiliClean v1.0.5 换一换 head 组夹具 · 5 列',
  heading: 'BiliClean · 换一换只换 .feed-card head 组夹具（5 列，脱敏）',
  desc: '12 个直接 .feed-card；B 站 5 列 nth-of-type(n+12) 只显示前 10。初始全 normal 已 10；换一换后 1 登录卡 + 9 可见 normal + 2 隐藏 normal → 应只揭 1 到 target 10。',
  groups: groups5,
  pPrefix: 'roll5-p-',
  pCount: 10,
  swipeId: 'roll5-swipe',
  groupIndex: 0
});

const fallbackHead = fallbackSlots.map((slot, i) => feedCardHtml(slot, 0, i)).join('\n');
const fallback = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>BiliClean v1.0.5 head 揭完仍不足 → v1.0.2 autofill 协同夹具（4 列）</title>
  <link rel="stylesheet" href="/qa-layout.css">
  <link rel="stylesheet" href="/qa-autofill.css">
  <link rel="stylesheet" href="/qa-roll.css">
</head>
<body>
  <div class="qa-above-fold" id="qa-above-fold">
    <h1>head 揭完仍不足 → v1.0.2 自动补齐协同夹具（4 列）</h1>
    <p>10 个 head .feed-card：前 7 槽 = 2 登录卡 + 5 正常视频；第 8 槽为隐藏正常视频（可揭 1）；第 9 槽隐藏登录卡、第 10 槽隐藏 skeleton（均不可揭）。揭后 head 可见 normal = 6 &lt; 8 → 才由 v1.0.2 自动补齐 1 批到 8。</p>
  </div>
  <div class="recommended-container_floor-aside">
    <div class="container is-version8" id="layout-grid">
${swipeHtml('roll-fb-swipe')}
${fallbackHead}
${anchorHtml('roll-fb-load-more')}
    </div>
  </div>
  <script>
${baseAutofillConfig}
  </script>
  <script src="/qa-autofill.js"></script>
</body>
</html>
`;

fs.writeFileSync(path.join(outDir, 'roll-head.html'), roll4);
fs.writeFileSync(path.join(outDir, 'roll-head-5col.html'), roll5);
fs.writeFileSync(path.join(outDir, 'roll-head-autofill.html'), fallback);
console.log('generated roll-head.html, roll-head-5col.html, roll-head-autofill.html');
