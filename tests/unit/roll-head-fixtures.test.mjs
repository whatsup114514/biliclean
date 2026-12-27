// Static sanity of the v1.0.5 "换一换 only refreshes 6 videos" head-group
// fixtures.  The actual nth-of-type hiding comes from the copied Bilibili CSS
// in layout-bilibili.css; these tests verify the DOM shape, the swap groups and
// the fallback head contents (login/skeleton exclusion).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { FIXTURE_DIR, fixtureHtml } from '../helpers/fixtures.mjs';

const rollCss = fs.readFileSync(path.join(FIXTURE_DIR, 'roll-head.css'), 'utf8');
const rollJs = fs.readFileSync(path.join(FIXTURE_DIR, 'roll-head.js'), 'utf8');
const layoutCss = fs.readFileSync(path.join(FIXTURE_DIR, 'layout-bilibili.css'), 'utf8');

function getConfig(doc) {
  const script = [...doc.querySelectorAll('script')].map((s) => s.textContent || '').find((t) => t.includes('window.__QA_ROLL_CONFIG'));
  assert.ok(script, 'QA_ROLL_CONFIG script exists');
  return JSON.parse(script.match(/window\.__QA_ROLL_CONFIG = (\{.*\});/)[1]);
}

test('roll-head (4col): 10 direct .feed-card head group + 8 old P .bili-feed-card + swipe/anchor — nth-of-type n+9 CSS hides exactly the last 3; swap groups match the real post-click state', () => {
  const html = fixtureHtml('roll-head');
  const doc = new JSDOM(html).window.document;
  const grid = doc.querySelector('#layout-grid');
  assert.ok(grid.classList.contains('is-version8'));
  assert.equal(grid.children.length, 20, 'swipe + 10 feed-card + 8 bili-feed-card + anchor');
  const head = [...grid.children].filter((e) => e.classList.contains('feed-card'));
  const p = [...grid.children].filter((e) => e.classList.contains('bili-feed-card'));
  assert.equal(head.length, 10);
  assert.equal(p.length, 8);
  assert.equal(head.every((e) => e.parentElement === grid), true);
  assert.equal(p.every((e) => e.parentElement === grid), true);
  assert.equal(head[0].className, 'feed-card', 'no bili-feed-card mix-up');
  assert.equal(grid.children[0].classList.contains('recommended-swipe'), true, 'swipe is the first direct div => feed-card #1 is nth-of-type 2');
  assert.ok(grid.querySelector(':scope > .load-more-anchor'));

  // nth-of-type rules copied from Bilibili: 4col hides .feed-card:nth-of-type(n+9).
  assert.match(layoutCss, /\.container \.feed-card:nth-of-type\(n\+9\) \{ display: none; \}/);
  assert.match(layoutCss, /\.container \.feed-card:nth-of-type\(n\+12\) \{ display: none; \}/);

  // Initial all-normal group: no ad / login mix; 10 direct feed-card nodes.
  for (let i = 1; i <= 10; i += 1) {
    const fc = doc.getElementById('roll-i-' + String(i).padStart(2, '0'));
    assert.ok(fc, 'initial slot exists');
    assert.equal(fc.getAttribute('data-qa-kind'), 'normal');
    assert.equal(fc.querySelectorAll('.bili-video-card').length, 1);
    assert.equal(fc.querySelector('.bili-video-card__info--tit').textContent.trim().length > 0, true);
  }

  const cfg = getConfig(doc);
  assert.equal(cfg.groups.length, 3);
  assert.equal(cfg.groups[0].slots.length, 10);
  assert.equal(cfg.groups[0].slots.every((s) => s.kind === 'normal'), true);
  assert.equal(cfg.groups[1].slots.length, 10);
  assert.equal(cfg.groups[1].slots.filter((s) => s.kind === 'login').length, 1);
  assert.equal(cfg.groups[1].slots.filter((s) => s.kind === 'normal').length, 9);
  assert.equal(cfg.groups[1].slots[0].kind, 'login');
  assert.equal(cfg.groups[1].slots[0].id, 'roll-a-login');
  // after-swap: first 7 = login + 6 normal; slots 8-10 = hidden normal (Bili nth)
  assert.deepEqual(cfg.groups[1].slots.slice(1, 7).map((s) => s.id), ['roll-a-v01', 'roll-a-v02', 'roll-a-v03', 'roll-a-v04', 'roll-a-v05', 'roll-a-v06']);
  assert.deepEqual(cfg.groups[1].slots.slice(7).map((s) => s.id), ['roll-a-v07', 'roll-a-v08', 'roll-a-v09']);

  // hidden ad guard group: 7 visible normal; hidden slot 8 is an ad feed-card, 9-10 normal
  assert.equal(cfg.groups[2].slots.length, 10);
  assert.equal(cfg.groups[2].slots[7].kind, 'ad');
  assert.equal(cfg.groups[2].slots[7].id, 'roll-b-ad');
  assert.equal(cfg.groups[2].slots.filter((s) => s.kind === 'normal').length, 9);
  assert.equal(cfg.groups[2].slots.filter((s) => s.kind === 'login').length, 0);
  assert.deepEqual(cfg.groups[2].slots.slice(8).map((s) => s.id), ['roll-b-v08', 'roll-b-v09']);

  assert.match(html, /class="feed-roll-btn" id="qa-feed-roll"/);
  assert.match(html, /class="roll-btn" id="qa-roll-btn"[^>]*>.*?换一换/);
  assert.match(html, /qa-roll\.css/);
  assert.match(html, /qa-roll\.js/);
  assert.match(html, /qa-autofill\.js/);
  assert.match(rollJs, /state\.swap = function/);
  assert.match(rollJs, /state\.rerender = function/);
  assert.match(rollJs, /qa-roll-btn/);
  assert.match(rollJs, /classList\.contains\('feed-card'\)/);
  // 换一换 only replaces direct .feed-card children, never P .bili-feed-card
  assert.equal(/replaceChild|innerHTML\s*=/.test(rollJs), false, 'roll controller inserts/removes feed-card nodes in place (does not wipe grid)');
  assert.match(rollCss, /\.qa-login-guide/);
  assert.match(rollCss, /\.qa-skeleton-card/);
});

test('roll-head-5col: 12 direct feed-card (nth-of-type n+12 hides last 2) + 10 P + swipe/anchor; groups: initial all-normal 12, after swap 1 login + 9 visible normal + 2 hidden normal', () => {
  const html = fixtureHtml('roll-head-5col');
  const doc = new JSDOM(html).window.document;
  const grid = doc.querySelector('#layout-grid');
  assert.equal(grid.children.length, 24, 'swipe + 12 feed-card + 10 bili-feed-card + anchor');
  const head = [...grid.children].filter((e) => e.classList.contains('feed-card'));
  const p = [...grid.children].filter((e) => e.classList.contains('bili-feed-card'));
  assert.equal(head.length, 12);
  assert.equal(p.length, 10);
  assert.equal(grid.children[0].classList.contains('recommended-swipe'), true);
  const cfg = getConfig(doc);
  assert.equal(cfg.groups.length, 2);
  assert.equal(cfg.groups[0].slots.length, 12);
  assert.equal(cfg.groups[0].slots.every((s) => s.kind === 'normal'), true);
  assert.equal(cfg.groups[1].slots.length, 12);
  assert.equal(cfg.groups[1].slots[0].kind, 'login');
  assert.equal(cfg.groups[1].slots.filter((s) => s.kind === 'normal').length, 11);
  assert.deepEqual(cfg.groups[1].slots.slice(10).map((s) => s.id), ['roll5-a-v10', 'roll5-a-v11']);
  for (let i = 1; i <= 12; i += 1) {
    const fc = doc.getElementById('roll5-i-' + String(i).padStart(2, '0'));
    assert.ok(fc && fc.querySelector('.bili-video-card__info--tit'));
    assert.equal(fc.getAttribute('data-qa-slot'), String(i));
  }
  assert.match(html, /5 列/);
  assert.match(html, /qa-roll\.js/);
});

test('roll-head-autofill fallback: 10 head feed-cards = 2 visible login + 5 normal + 1 hidden loaded normal (#8) + 1 hidden login + 1 hidden skeleton; no P; anchor + autofill loader present', () => {
  const html = fixtureHtml('roll-head-autofill');
  const doc = new JSDOM(html).window.document;
  const grid = doc.querySelector('#layout-grid');
  assert.equal(grid.children.length, 12, 'swipe + 10 feed-card + anchor; no P group');
  const head = [...grid.children].filter((e) => e.classList.contains('feed-card'));
  assert.equal(head.length, 10);
  assert.equal(grid.querySelectorAll(':scope > .bili-feed-card').length, 0);
  assert.equal(head.map((e) => e.getAttribute('data-qa-kind')).join(','), 'login,normal,normal,normal,normal,normal,login,normal,login,skeleton');
  assert.equal(head.filter((e) => e.getAttribute('data-qa-kind') === 'login').length, 3);
  for (const fc of head.filter((e) => e.getAttribute('data-qa-kind') === 'login')) {
    assert.equal(fc.querySelector('.bili-video-card'), null, 'login guide has no .bili-video-card');
    assert.ok(fc.querySelector('.qa-login-guide'));
  }
  const skeleton = head.find((e) => e.getAttribute('data-qa-kind') === 'skeleton');
  assert.ok(skeleton.querySelector('.bili-video-card.qa-skeleton-card'));
  assert.ok(skeleton.querySelector('.bili-video-card__skeleton'));
  assert.equal(skeleton.querySelector('.bili-video-card__info--tit'), null, 'skeleton has no loaded title');
  assert.equal((skeleton.textContent || '').trim(), '', 'skeleton carries no text fallback that could look loaded');
  assert.deepEqual(head.slice(1, 6).map((e) => e.id), ['fb-v01', 'fb-v02', 'fb-v03', 'fb-v04', 'fb-v05']);
  assert.equal(head[7].id, 'fb-v06');
  assert.equal(head[8].id, 'fb-login-3');
  assert.equal(head[9].id, 'fb-skeleton');

  assert.match(html, /qa-above-fold/);
  assert.match(html, /qa-autofill\.css/);
  assert.match(html, /qa-autofill\.js/);
  assert.match(html, /window\.__QA_AUTOFILL_CONFIG/);
  assert.match(html, /class="load-more-anchor" id="roll-fb-load-more"/);
  assert.equal(html.includes('window.__QA_ROLL_CONFIG'), false);
  assert.equal(html.includes('qa-roll.js'), false, 'fallback is a static initial state, no click/swap controller needed');
});
