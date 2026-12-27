// Static sanity of the v1.0.1 home-feed layout regression fixtures: the mixed
// direct-child shapes and the real Bilibili grid breakpoint rules must actually
// be present, otherwise the Edge tests could pass vacuously.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { FIXTURE_DIR, fixtureHtml } from '../helpers/fixtures.mjs';

const css = fs.readFileSync(path.join(FIXTURE_DIR, 'layout-bilibili.css'), 'utf8');
const squash = (s) => s.replace(/\s+/g, ' ');

function gridOf(name) {
  const doc = new JSDOM(fixtureHtml(name)).window.document;
  const grid = doc.querySelector('.recommended-container_floor-aside .container.is-version8');
  return { doc, grid };
}
function classOf(el) {
  return String(el.className).trim().split(/\s+/)[0];
}

test('layout-4col fixture: live-like mixed direct children (swipe, 10 feed-card, floor, bili-video-card, load-more-anchor)', () => {
  const { grid } = gridOf('layout-4col');
  assert.ok(grid, '.recommended-container_floor-aside .container.is-version8 exists');
  const kids = [...grid.children];
  assert.equal(kids.length, 24);
  assert.equal(classOf(kids[0]), 'recommended-swipe');
  const sequence = kids.map((el) => ({ 'feed-card': 'F', 'bili-video-card': 'V', 'floor-single-card': 'L', 'load-more-anchor': 'M', 'bili-feed-card': 'B', 'recommended-swipe': 'S' })[classOf(el)] ?? '?').join('');
  assert.equal(sequence, 'SFFFFFFFFFFLVVVMVVVLVVVL', 'must mirror the observed 1280 hydrated order');
  assert.deepEqual(
    Object.fromEntries(['feed-card', 'bili-video-card', 'floor-single-card', 'load-more-anchor', 'recommended-swipe'].map((c) => [c, kids.filter((k) => classOf(k) === c).length])),
    { 'feed-card': 10, 'bili-video-card': 9, 'floor-single-card': 3, 'load-more-anchor': 1, 'recommended-swipe': 1 }
  );
  // No ad markers: the only elements the extension may hide in this fixture are the banner placements.
  assert.equal(grid.querySelectorAll('.bili-video-card__stats--ad, .bili-video-card__info--ad, .bili-video-card__info--creative-ad, .bili-video-card__stats--text').length, 0);
  assert.equal(grid.querySelectorAll('a[href*="creative_id="], a[href*="cm.bilibili.com"], a[href*="/cheese/place"], a[href*="/cheese/play/"]').length, 0);
  // Every item has a stable QA id and the mixed types are direct children, not wrappers inside .feed-card.
  assert.equal(new Set(kids.map((k) => k.getAttribute('data-qa-card'))).size, 24);
  assert.ok(kids.some((k) => classOf(k) === 'bili-video-card'));
  assert.ok(kids.some((k) => classOf(k) === 'load-more-anchor'));
});

test('layout-5col fixture: 5-column shape with 9 feed-cards then bili-feed-card/bili-video-card/load-more-anchor', () => {
  const { grid } = gridOf('layout-5col');
  const kids = [...grid.children];
  assert.equal(kids.length, 27);
  const sequence = kids.map((el) => ({ 'feed-card': 'F', 'bili-video-card': 'V', 'floor-single-card': 'L', 'load-more-anchor': 'M', 'bili-feed-card': 'B', 'recommended-swipe': 'S' })[classOf(el)] ?? '?').join('');
  assert.equal(sequence, 'SFFFFFFFFFLBVVVMVVVLVVVLVVV');
  assert.equal(kids.filter((k) => classOf(k) === 'feed-card').length, 9);
  assert.equal(kids.filter((k) => classOf(k) === 'bili-feed-card').length, 1);
  assert.equal(kids.filter((k) => classOf(k) === 'floor-single-card').length, 3);
  assert.equal(grid.querySelectorAll('.bili-video-card__stats--ad, .bili-video-card__info--ad, .bili-video-card__info--creative-ad, .bili-video-card__stats--text').length, 0);
});

test('layout-hydrate fixture: SSR = swipe + 10 feed-card; script exposes 3 delayed mixed stages', () => {
  const { doc, grid } = gridOf('layout-hydrate');
  const kids = [...grid.children];
  assert.equal(kids.length, 11);
  assert.equal(classOf(kids[0]), 'recommended-swipe');
  assert.equal(kids.slice(1).every((k) => classOf(k) === 'feed-card'), true);
  const script = [...doc.querySelectorAll('script')].map((s) => s.textContent).join('\n');
  assert.match(script, /window\.__qaHydrate/);
  assert.match(script, /setTimeout\([^,]+, 260\)/, 'stages are delayed asynchronously');
  for (const cls of ['bili-feed-card', 'bili-video-card', 'load-more-anchor', 'floor-single-card']) assert.ok(script.includes(`'${cls}'`), `hydrate script mentions ${cls}`);
  assert.match(script, /grid\.replaceChildren\(swipe, \.\.\.nodes\)/, 'stage 2 replaces all feed-card direct children');
});

test('layout CSS faithfully includes the real Bilibili breakpoint/nth-of-type rules for both 4 and 5 columns', () => {
  const s = squash(css);
  // 4-column rules (<1400px): 40px from 6th sibling, 22px from 13th, feed-card hidden from 9th.
  assert.match(s, /> \*:nth-of-type\(n\+6\) \{ margin-top: 40px; \}/);
  assert.match(s, /\.container\.is-version8 > \*:nth-of-type\(n\+13\) \{ margin-top: 22px; \}/);
  assert.match(s, /\.feed-card:nth-of-type\(n\+9\) \{ display: none; \}/);
  assert.match(s, /grid-template-columns: repeat\(4, 1fr\)/);
  // 5-column rules (>=1400px): 5/6/7 zero, 8+ 40px, 13+ 24px, feed-card hidden from 12th.
  assert.match(s, /> \*:nth-of-type\(5\), \.recommended-container_floor-aside \.container > \*:nth-of-type\(6\), \.recommended-container_floor-aside \.container > \*:nth-of-type\(7\) \{ margin-top: 0; \}/);
  assert.match(s, /> \*:nth-of-type\(n\+8\) \{ margin-top: 40px; \}/);
  assert.match(s, /\.container\.is-version8 > \*:nth-of-type\(n\+13\) \{ margin-top: 24px; \}/);
  assert.match(s, /\.feed-card:nth-of-type\(n\+12\) \{ display: none; \}/);
  assert.match(s, /grid-template-columns: repeat\(5, 1fr\)/);
  for (const mq of ['max-width: 1139.9px', 'min-width: 1140px', 'max-width: 1299.9px', 'min-width: 1300px', 'max-width: 1399.9px', 'min-width: 1400px', 'max-width: 1559.9px', 'min-width: 1560px', 'max-width: 2059.9px', 'min-width: 2060px']) {
    assert.ok(s.includes(mq), `breakpoint present: ${mq}`);
  }
  // The swipe tile spans 2 columns x 2 rows (live: 570x475 @1280 / 516x449 @1440).
  assert.match(s, /grid-column: span 2;/);
  assert.match(s, /grid-row: span 2;/);
  assert.match(s, /gap: 20px;/);
  // All direct child card types share one height (228px) so row alignment/gap has one meaning.
  assert.match(s, /height: 228px;/);
});
