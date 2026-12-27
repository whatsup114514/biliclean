// Static sanity of the v1.0.2 first-screen auto-fill fixtures.  The fixture model
// is deliberately Bilibili-like: direct .bili-video-card children (no .feed-card,
// which would be display:none after the 8th child under the real <1400px CSS),
// an anchor below an 800px fold, a scroll listener that only loads when the
// anchor intersects the viewport during a scroll event, and a finite batch queue.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { FIXTURE_DIR, fixtureHtml } from '../helpers/fixtures.mjs';

const js = fs.readFileSync(path.join(FIXTURE_DIR, 'autofill.js'), 'utf8');
const css = fs.readFileSync(path.join(FIXTURE_DIR, 'autofill.css'), 'utf8');

function load(name) {
  const doc = new JSDOM(fixtureHtml(name)).window.document;
  const grid = doc.getElementById('layout-grid');
  return { doc, grid };
}
function cards(grid) {
  return [...grid.children].filter((el) => el.matches('.bili-video-card, .feed-card, .bili-feed-card'));
}
function classOf(el) {
  return String(el.className).trim().split(/\s+/)[0];
}

test('autofill-4col: 8 card slots (6 normal + 2 explicit ad badges) + swipe + anchor; direct card type is .bili-video-card', () => {
  const { grid } = load('autofill-4col');
  assert.ok(grid);
  assert.equal(grid.children.length, 10, 'swipe + 8 cards + load-more-anchor');
  assert.equal(grid.children[0].classList.contains('recommended-swipe'), true);
  assert.equal(grid.children[grid.children.length - 1].classList.contains('load-more-anchor'), true);
  const c = cards(grid);
  assert.equal(c.length, 8);
  assert.equal(c.filter((el) => el.getAttribute('data-qa-kind') === 'normal').length, 6);
  assert.equal(c.filter((el) => el.getAttribute('data-qa-kind') === 'ad').length, 2);
  assert.equal(grid.querySelectorAll('.bili-video-card__info--ad').length, 2, '2 explicit ad badges (extension hides those slots)');
  assert.equal(grid.querySelectorAll('.feed-card').length, 0, 'using .feed-card for the 8th+ slot would be hidden by real Bilibili nth-of-type(n+9) CSS');
  assert.equal(grid.querySelectorAll('.bili-video-card').length, 8, 'all 8 slots are direct .bili-video-card and have non-empty titles');
  for (const el of c) {
    assert.ok((el.querySelector('.bili-video-card__info--tit')?.textContent ?? '').trim().length > 0, 'each card has a title (loaded criterion)');
    assert.equal(el.matches('#layout-grid > .bili-video-card'), true);
  }
  assert.equal(grid.querySelector(':scope > .load-more-anchor').querySelector('.qa-card-label') !== null, true);
  assert.match(fixtureHtml('autofill-4col'), /qa-layout\.css/);
  assert.match(fixtureHtml('autofill-4col'), /qa-autofill\.css/);
  assert.match(fixtureHtml('autofill-4col'), /qa-autofill\.js/);
});

test('autofill-5col: 10 card slots (8 normal + 2 ads) + swipe + anchor; batch config reaches 10 visible', () => {
  const { grid } = load('autofill-5col');
  assert.equal(grid.children.length, 12);
  const c = cards(grid);
  assert.equal(c.length, 10);
  assert.equal(c.filter((el) => el.getAttribute('data-qa-kind') === 'normal').length, 8);
  assert.equal(c.filter((el) => el.getAttribute('data-qa-kind') === 'ad').length, 2);
  assert.equal(grid.querySelectorAll('.bili-video-card__info--ad').length, 2);
  assert.equal(grid.querySelectorAll('.feed-card').length, 0);
  for (const line of ['batches: [', 'normal', 'ad']) assert.ok(fixtureHtml('autofill-5col').includes(line));
});

test('autofill-short-4col: only 6 normal cards and no ads — a real below-target state for master-off gating', () => {
  const { grid } = load('autofill-short-4col');
  assert.equal(grid.children.length, 8, 'swipe + 6 cards + anchor');
  const c = cards(grid);
  assert.equal(c.length, 6);
  assert.equal(c.every((el) => el.getAttribute('data-qa-kind') === 'normal'), true);
  assert.equal(grid.querySelectorAll('.bili-video-card__info--ad').length, 0);
  assert.ok(grid.querySelector(':scope > .load-more-anchor'));
});

test('autofill-4col-noanchor: same 8 slots but no load-more anchor at all', () => {
  const { grid } = load('autofill-4col-noanchor');
  assert.equal(grid.children.length, 9, 'swipe + 8 cards, no anchor');
  assert.equal(grid.querySelector(':scope > .load-more-anchor'), null);
  assert.equal(cards(grid).length, 8);
});

test('autofill.js: Bilibili-like scroll listener needs anchor in viewport + scroll event; finite batches; stall + reset + no scrolling', () => {
  assert.match(js, /addEventListener\('scroll'/);
  assert.match(js, /anchorInViewport\(\)/);
  assert.match(js, /if \(mode === 'stall'\) return;/);
  assert.match(js, /if \(!queue\.length\) return;/);
  assert.match(js, /setTimeout\(/);
  assert.match(js, /state\.reset = function/);
  assert.match(js, /qa-refresh-feed/);
  assert.match(js, /addEventListener\('click'/);
  assert.match(js, /window\.scrollY/);
  assert.equal(/window\.scrollTo\(|scrollIntoView\(/.test(js), false, 'the fixture must not scroll the page itself');
  assert.equal(/new\s+IntersectionObserver|IntersectionObserver\s*\(/.test(js), false, 'fixture intentionally requires a scroll event, not IntersectionObserver');
});

test('autofill.css: the above-fold block is 600px so the anchor starts below an 800px viewport at scrollY=0', () => {
  assert.match(css.replace(/\s+/g, ' '), /\.qa-above-fold \{ height: 600px;/);
  // layout-bilibili.css provides the real Bilibili nth-of-type rules and 20px gap;
  // autofill pages link both stylesheets (asserted in the fixture tests).
});
