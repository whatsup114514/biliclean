// Generates the deterministic layout regression fixtures (layout-4col.html,
// layout-5col.html, layout-hydrate.html).  Kept in selftest/ for provenance;
// the generated HTML files are the test inputs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures');

function head(title) {
  return [
    '<!doctype html>',
    '<html lang="zh-CN">',
    '<head>',
    '  <meta charset="utf-8">',
    '  <meta name="viewport" content="width=device-width, initial-scale=1">',
    `  <title>${title}</title>`,
    '  <link rel="stylesheet" href="/qa-layout.css">',
    '</head>',
    '<body>',
    '<div id="app">',
    '  <h1 class="qa-page-title">BiliClean 首页 feed 布局回归夹具（脱敏）</h1>',
    '  <div class="recommended-container_floor-aside">',
    '    <div class="container is-version8" id="layout-grid">',
  ].join('\n');
}
function foot() {
  return ['    </div>', '  </div>', '</div>', '</body>', '</html>', ''].join('\n');
}

function swipe(prefix) {
  return [
    `      <div class="recommended-swipe" id="${prefix}-swipe" data-qa-card="swipe">`,
    '        <div class="recommended-swipe-core">',
    '          <div class="swipe-card">推荐轮播 1（脱敏）</div>',
    '          <div class="swipe-card">推荐轮播 2（脱敏）</div>',
    '          <div class="swipe-card">推荐轮播 3（脱敏）</div>',
    '          <div class="swipe-card">推荐轮播 4（脱敏）</div>',
    '        </div>',
    '      </div>',
  ].join('\n');
}

function innerCard(label) {
  return [
    `          <div class="bili-video-card is-rcmd">`,
    `            <div class="qa-thumb">${label}</div>`,
    `            <h3 class="bili-video-card__info--tit">普通推荐 ${label}（脱敏）</h3>`,
    '          </div>',
  ].join('\n');
}

function card(className, label, prefix, index) {
  const id = `${prefix}-${label}`;
  if (className === 'feed-card') {
    return [
      `      <div class="feed-card" id="${id}" data-qa-card="${label}">`,
      innerCard(label),
      '      </div>',
    ].join('\n');
  }
  if (className === 'bili-feed-card') {
    return [
      `      <div class="bili-feed-card" id="${id}" data-qa-card="${label}">`,
      innerCard(label),
      '      </div>',
    ].join('\n');
  }
  if (className === 'bili-video-card') {
    return [
      `      <div class="bili-video-card is-rcmd" id="${id}" data-qa-card="${label}">`,
      `        <div class="qa-thumb">${label}</div>`,
      `        <h3 class="bili-video-card__info--tit">普通推荐 ${label}（脱敏）</h3>`,
      '        <div class="qa-card-label">直接子项 .bili-video-card</div>',
      '      </div>',
    ].join('\n');
  }
  if (className === 'load-more-anchor') {
    return [
      `      <div class="load-more-anchor" id="${id}" data-qa-card="${label}">`,
      `        <span class="qa-card-label">load-more-anchor（脱敏）</span>`,
      '      </div>',
    ].join('\n');
  }
  if (className === 'floor-single-card') {
    return [
      `      <div class="floor-single-card" id="${id}" data-qa-card="${label}">`,
      `        <span class="qa-card-label">floor-single-card 分区推广卡（脱敏）</span>`,
      '      </div>',
    ].join('\n');
  }
  throw new Error(`unknown class ${className}`);
}

// 4-column (viewport < 1400) hydrated layout mirroring the live 1280 DOM:
//   swipe | feed-card x10 | floor | bili-video x3 | load-more | bili-video x3 |
//   floor | bili-video x3 | floor
// Plain site: 4 feed-cards fill the right 2x2 block; feed-cards 8-10 are hidden
// by Bilibili's own `.feed-card:nth-of-type(n+9)`; feed 5-7 + floor fill row 3.
const seq4 = [
  ...Array.from({ length: 10 }, (_, i) => ['feed-card', `feed-${String(i + 1).padStart(2, '0')}`]),
  ['floor-single-card', 'floor-01'],
  ['bili-video-card', 'video-01'],
  ['bili-video-card', 'video-02'],
  ['bili-video-card', 'video-03'],
  ['load-more-anchor', 'load-more-01'],
  ['bili-video-card', 'video-04'],
  ['bili-video-card', 'video-05'],
  ['bili-video-card', 'video-06'],
  ['floor-single-card', 'floor-02'],
  ['bili-video-card', 'video-07'],
  ['bili-video-card', 'video-08'],
  ['bili-video-card', 'video-09'],
  ['floor-single-card', 'floor-03'],
];

// 5-column (viewport >= 1400) hydrated layout with 9 feed-cards:
// plain: swipe(2x2) + feed 1-6 fill the right 3x2 block, then feed 7-9 +
// floor + bili-feed-card fill row 3 (all margin-top:40), then rows of 5 at 24.
const seq5 = [
  ...Array.from({ length: 9 }, (_, i) => ['feed-card', `feed-${String(i + 1).padStart(2, '0')}`]),
  ['floor-single-card', 'floor-01'],
  ['bili-feed-card', 'feedwrap-01'],
  ['bili-video-card', 'video-01'],
  ['bili-video-card', 'video-02'],
  ['bili-video-card', 'video-03'],
  ['load-more-anchor', 'load-more-01'],
  ['bili-video-card', 'video-04'],
  ['bili-video-card', 'video-05'],
  ['bili-video-card', 'video-06'],
  ['floor-single-card', 'floor-02'],
  ['bili-video-card', 'video-07'],
  ['bili-video-card', 'video-08'],
  ['bili-video-card', 'video-09'],
  ['floor-single-card', 'floor-03'],
  ['bili-video-card', 'video-10'],
  ['bili-video-card', 'video-11'],
  ['bili-video-card', 'video-12'],
];

for (const [name, prefix, seq] of [['layout-4col.html', 'layout4', seq4], ['layout-5col.html', 'layout5', seq5]]) {
  const body = seq.map(([cls, label]) => card(cls, label, prefix, 0)).join('\n');
  fs.writeFileSync(path.join(dir, name), `${head('BiliClean 布局回归夹具 · ' + prefix)}\n${swipe(prefix)}\n${body}\n${foot()}`);
  console.log(name, 'children=', seq.length + 1, 'swipe=1', 'hidden-by-own-css expected');
}

/* ---------------------------------------------------------------------------
 * Staged hydration fixture (4-col/5-col neutral; the test drives `next()`).
 * Stage 0: SSR = swipe + 10 .feed-card
 * Stage 1: append the remaining mixed children (same final DOM as layout-4col)
 * Stage 2: full re-render with NO direct .feed-card (bili-feed-card / bili-video-card / load-more / floor)
 * Stage 3: lazy-loaded append of more .bili-video-card + .load-more-anchor
 * ------------------------------------------------------------------------- */
const hydrateBody = [
  swipe('hydrate'),
  ...Array.from({ length: 10 }, (_, i) => card('feed-card', `feed-${String(i + 1).padStart(2, '0')}`, 'hydrate', 0)),
].join('\n');

const script = `
<script>
(function () {
  var grid = document.getElementById('layout-grid');
  var swipe = document.getElementById('hydrate-swipe');
  var stage = 0;
  var pending = false;

  function makeCard(className, label) {
    var el = document.createElement('div');
    el.className = className + (className === 'bili-video-card' ? ' is-rcmd' : '');
    el.setAttribute('data-qa-card', label);
    el.id = 'hydrate-' + label;
    if (className === 'feed-card' || className === 'bili-feed-card') {
      var inner = document.createElement('div');
      inner.className = 'bili-video-card is-rcmd';
      var thumb = document.createElement('div');
      thumb.className = 'qa-thumb';
      thumb.textContent = label;
      var title = document.createElement('h3');
      title.className = 'bili-video-card__info--tit';
      title.textContent = '普通推荐 ' + label + '（脱敏）';
      inner.appendChild(thumb);
      inner.appendChild(title);
      el.appendChild(inner);
    } else if (className === 'bili-video-card') {
      var t = document.createElement('div');
      t.className = 'qa-thumb';
      t.textContent = label;
      var h = document.createElement('h3');
      h.className = 'bili-video-card__info--tit';
      h.textContent = '普通推荐 ' + label + '（脱敏）';
      el.appendChild(t);
      el.appendChild(h);
    } else {
      var s = document.createElement('span');
      s.className = 'qa-card-label';
      s.textContent = label;
      el.appendChild(s);
    }
    return el;
  }

  function append(specs) {
    specs.forEach(function (spec) { grid.appendChild(makeCard(spec[0], spec[1])); });
  }

  function applyStage(next) {
    if (next === 1) {
      // Append the rest of the hydrated mixed DOM (same order as layout-4col).
      append([
        ['floor-single-card', 'floor-01'],
        ['bili-video-card', 'video-01'],
        ['bili-video-card', 'video-02'],
        ['bili-video-card', 'video-03'],
        ['load-more-anchor', 'load-more-01'],
        ['bili-video-card', 'video-04'],
        ['bili-video-card', 'video-05'],
        ['bili-video-card', 'video-06'],
        ['floor-single-card', 'floor-02'],
        ['bili-video-card', 'video-07'],
        ['bili-video-card', 'video-08'],
        ['bili-video-card', 'video-09'],
        ['floor-single-card', 'floor-03']
      ]);
    } else if (next === 2) {
      // Full re-render: no .feed-card direct children remain.
      var mix = [
        ['bili-feed-card', 's2-feedwrap-01'],
        ['bili-feed-card', 's2-feedwrap-02'],
        ['bili-feed-card', 's2-feedwrap-03'],
        ['bili-feed-card', 's2-feedwrap-04'],
        ['bili-feed-card', 's2-feedwrap-05'],
        ['bili-video-card', 's2-video-01'],
        ['bili-video-card', 's2-video-02'],
        ['bili-video-card', 's2-video-03'],
        ['bili-video-card', 's2-video-04'],
        ['load-more-anchor', 's2-load-01'],
        ['bili-feed-card', 's2-feedwrap-06'],
        ['bili-feed-card', 's2-feedwrap-07'],
        ['bili-feed-card', 's2-feedwrap-08'],
        ['bili-video-card', 's2-video-05'],
        ['bili-video-card', 's2-video-06'],
        ['bili-video-card', 's2-video-07'],
        ['floor-single-card', 's2-floor-01'],
        ['bili-video-card', 's2-video-08'],
        ['bili-video-card', 's2-video-09'],
        ['bili-video-card', 's2-video-10'],
        ['bili-video-card', 's2-video-11'],
        ['floor-single-card', 's2-floor-02']
      ];
      var nodes = mix.map(function (spec) { return makeCard(spec[0], spec[1]); });
      grid.replaceChildren(swipe, ...nodes);
    } else if (next === 3) {
      // Lazy-loaded chunk appended after hydration.
      append([
        ['bili-video-card', 's3-video-01'],
        ['bili-video-card', 's3-video-02'],
        ['bili-video-card', 's3-video-03'],
        ['bili-video-card', 's3-video-04'],
        ['bili-video-card', 's3-video-05'],
        ['load-more-anchor', 's3-load-01']
      ]);
    }
    stage = next;
    pending = false;
  }

  window.__qaHydrate = {
    get stage() { return stage; },
    next: function () {
      if (pending || stage >= 3) return false;
      pending = true;
      var target = stage + 1;
      // Delayed, chunked hydration (the test waits for the stage counter).
      setTimeout(function () { applyStage(target); }, 260);
      return true;
    }
  };
})();
</script>`;

fs.writeFileSync(path.join(dir, 'layout-hydrate.html'), `${head('BiliClean 布局回归夹具 · 分段 hydrate')}\n${hydrateBody}\n${foot()}\n${script}\n`);
console.log('layout-hydrate.html written');
