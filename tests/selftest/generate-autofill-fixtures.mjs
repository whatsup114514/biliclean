// Generates the deterministic v1.0.2 first-screen auto-fill fixtures.
// layout-4col.html: 8 card slots (6 normal + 2 explicit ad badges) -> 6 visible
// after the extension hides ads; its next batch is 2 normal + 1 ad => 8 visible.
// layout-5col.html: 10 slots (8 normal + 2 ads) -> 8 visible; next batch => 10.
// The load-more anchor sits below an 800px viewport at scrollY=0 (600px block).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures');

function card(kind, label, prefix) {
  // Direct .bili-video-card children are what Bilibili's hydrated grid also holds.
  // (At <1400px the real CSS hides .feed-card:nth-of-type(n+9), so using .feed-card
  // for all 8+ children would make one ordinary card disappear by site CSS.)
  return [
    `      <div class="bili-video-card is-rcmd" id="${prefix}-${label}" data-qa-card="${label}" data-qa-kind="${kind}">`,
    `        <div class="qa-thumb">${label}</div>`,
    `        <h3 class="bili-video-card__info--tit">${kind === 'ad' ? '推广卡片' : '普通推荐'} ${label}（脱敏）</h3>`,
    ...(kind === 'ad' ? ['        <div class="bili-video-card__info--ad">广告</div>'] : []),
    '      </div>',
  ].join('\n');
}

function page({ title, prefix, normals, ads, intro, withAnchor = true }) {
  const cardLines = [];
  let n = 1;
  let a = 1;
  // Interleave the two ad-marked slots inside the first two rows, like a feed that
  // was laid out with promoted items; hiding them must reduce 8/10 slots to 6/8.
  const sequence = [];
  for (let i = 1; i <= normals; i++) sequence.push(['normal', `normal-${String(i).padStart(2, '0')}`]);
  if (ads >= 1) sequence.splice(2, 0, ['ad', `ad-${String(a++).padStart(2, '0')}`]);
  if (ads >= 2) sequence.splice(5, 0, ['ad', `ad-${String(a++).padStart(2, '0')}`]);
  for (const [kind, label] of sequence) cardLines.push(card(kind, label, prefix));

  const anchor = withAnchor
    ? `      <div class="load-more-anchor" id="${prefix}-load-more" data-qa-card="load-more-anchor"><span class="qa-card-label">加载中…（load-more-anchor 脱敏）</span></div>`
    : '';
  return [
    '<!doctype html>',
    '<html lang="zh-CN">',
    '<head>',
    '  <meta charset="utf-8">',
    '  <meta name="viewport" content="width=device-width, initial-scale=1">',
    `  <title>${title}</title>`,
    '  <link rel="stylesheet" href="/qa-layout.css">',
    '  <link rel="stylesheet" href="/qa-autofill.css">',
    '</head>',
    '<body>',
    '  <div class="qa-above-fold" id="qa-above-fold">',
    `    <h1>${title}</h1>`,
    `    <p>${intro}</p>`,
    '    <button id="qa-refresh-feed" type="button">换一换</button>',
    '  </div>',
    '  <div class="recommended-container_floor-aside">',
    '    <div class="container is-version8" id="layout-grid">',
    `      <div class="recommended-swipe" id="${prefix}-swipe" data-qa-card="swipe">`,
    '        <div class="recommended-swipe-core">',
    '          <div class="swipe-card">推荐轮播 1（脱敏）</div>',
    '          <div class="swipe-card">推荐轮播 2（脱敏）</div>',
    '          <div class="swipe-card">推荐轮播 3（脱敏）</div>',
    '          <div class="swipe-card">推荐轮播 4（脱敏）</div>',
    '        </div>',
    '      </div>',
    ...cardLines,
    ...(anchor ? [anchor] : []),
    '    </div>',
    '  </div>',
    '  <script>',
    "    window.__QA_AUTOFILL_CONFIG = {",
    "      batches: [",
    "        [{ kind: 'normal' }, { kind: 'normal' }, { kind: 'ad' }],",
    "        [{ kind: 'normal' }, { kind: 'normal' }, { kind: 'normal' }, { kind: 'normal' }],",
    "        [{ kind: 'normal' }, { kind: 'normal' }, { kind: 'normal' }, { kind: 'normal' }]",
    '      ]',
    '    };',
    '  </script>',
    '  <script src="/qa-autofill.js"></script>',
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

const f4 = page({
  title: 'BiliClean 首屏自动补齐夹具 · 4 列',
  prefix: 'autofill4',
  normals: 6,
  ads: 2,
  intro: '1280 宽 · 4 列 · 首屏 8 个视频槽含 2 张广告，隐藏后仅 6 张普通视频；向下无滚动时 load-more-anchor 在 800px 视口下方。',
});
fs.writeFileSync(path.join(dir, 'autofill-4col.html'), f4);

const f4NoAnchor = f4.replace(
  /^      <div class="load-more-anchor"[^\n]*\n/m,
  ''
);
if (f4NoAnchor === f4) throw new Error('failed to build no-anchor variant');
fs.writeFileSync(path.join(dir, 'autofill-4col-noanchor.html'), f4NoAnchor.replace('4 列</title>', '4 列 · 无 anchor</title>'));

const f5 = page({
  title: 'BiliClean 首屏自动补齐夹具 · 5 列',
  prefix: 'autofill5',
  normals: 8,
  ads: 2,
  intro: '1440 宽 · 5 列 · 首屏 10 个视频槽含 2 张广告，隐藏后仅 8 张普通视频；目标为两行 10 张。',
});
fs.writeFileSync(path.join(dir, 'autofill-5col.html'), f5);

console.log('generated autofill-4col.html, autofill-4col-noanchor.html, autofill-5col.html');

const fShort = page({
  title: 'BiliClean 首屏自动补齐夹具 · 4 列 · 仅 6 张正常卡',
  prefix: 'autofillshort',
  normals: 6,
  ads: 0,
  intro: '1280 宽 · 4 列 · 6 张普通卡 + 0 广告；用于总开关关闭时不足 8 张也不得补齐的门控验证。',
});
fs.writeFileSync(path.join(dir, 'autofill-short-4col.html'), fShort);
console.log('generated autofill-short-4col.html');
