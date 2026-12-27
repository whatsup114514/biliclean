// Static sanity of the v1.0.4 inline live recommendation fixtures.  The target
// DOM mirrors the public home capture (scratch/inline-live-found.json):
//   .container.is-version8 > .bili-feed-card > .bili-live-card.is-rcmd...
// with no .bili-video-card; ordinary wrapped videos, non-recommended live
// cards, and normal videos that only mention 直播中 / link to live.bilibili.com
// are guards that must stay untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { FIXTURE_DIR, fixtureHtml } from '../helpers/fixtures.mjs';

const pure = new JSDOM(fixtureHtml('inline-live')).window.document;
const synHtml = fixtureHtml('autofill-inline-live');
const syn = new JSDOM(synHtml).window.document;
const css = fs.readFileSync(path.join(FIXTURE_DIR, 'inline-live.css'), 'utf8').replace(/\s+/g, ' ');
const autoJs = fs.readFileSync(path.join(FIXTURE_DIR, 'autofill.js'), 'utf8');

test('inline-live fixture: two real-shaped .container.is-version8 > .bili-feed-card > .bili-live-card.is-rcmd wrappers (no .bili-video-card) with live link/living text/player', () => {
  const grid = pure.querySelector('.recommended-container_floor-aside > .container.is-version8#layout-grid');
  assert.ok(grid);
  assert.equal(grid.children.length, 7, '2 live wrappers + 2 normal direct + 1 normal wrapper + 1 nonrcmd live wrapper + 1 text-guard normal card');
  const wrappers = [...grid.querySelectorAll(':scope > .bili-feed-card')].filter((w) => w.querySelector(':scope > .bili-live-card.is-rcmd'));
  assert.deepEqual(wrappers.map((w) => w.id), ['inline-live-wrap-1', 'inline-live-wrap-2']);
  for (const w of wrappers) {
    const live = w.querySelector(':scope > .bili-live-card.is-rcmd');
    assert.ok(live);
    assert.equal(live.classList.contains('enable-no-interest'), true);
    assert.equal(live.querySelector('.bili-live-card__wrap') !== null, true);
    const imageLink = live.querySelector('.bili-live-card__image--link');
    assert.ok(imageLink);
    assert.match(imageLink.getAttribute('href'), /live\.bilibili\.com/);
    assert.ok(live.querySelector('.bili-live-card__info--living__text'));
    assert.equal(live.querySelector('.bili-live-card__info--living__text').textContent.trim(), '直播中');
    assert.ok(live.querySelector('.bili-live-card__info--tit'));
    assert.ok(live.querySelector('.v-inline-live-player'));
    assert.equal(live.querySelector('.bili-video-card'), null, 'inline live recommendation has no .bili-video-card');
  }
  // The pure fixture has no carousel/anchor/autofill script, so v1.0.2 auto-fill cannot interfere.
  assert.equal(pure.querySelector('.recommended-swipe'), null);
  assert.equal(pure.querySelector('.load-more-anchor'), null);
  assert.equal(pure.querySelector('script[src="/qa-autofill.js"]'), null);
});

test('inline-live guards: ordinary videos, wrapped ordinary video, 直播中 text + live link card, non-rcmd live in grid and standalone 正在直播 card all exist', () => {
  const grid = pure.querySelector('#layout-grid');
  // Ordinary direct cards + wrapped ordinary .bili-video-card
  for (const id of ['normal-direct-01', 'normal-wrapped-01', 'normal-direct-02']) {
    const el = pure.getElementById(id);
    assert.ok(el && el.classList.contains('bili-video-card'), `${id} ordinary video card`);
    assert.ok(el.querySelector('.bili-video-card__info--tit'));
    assert.equal(el.closest('.bili-live-card'), null);
  }
  assert.ok(pure.querySelector('#normal-feed-wrap-1.bili-feed-card > .bili-video-card#normal-wrapped-01'), 'a bili-feed-card wrapper holding only a normal video');
  assert.equal(pure.querySelector('#normal-feed-wrap-1 .bili-live-card.is-rcmd'), null);

  // Text/link guard: a normal video card whose own title includes 直播中 and links to live.bilibili.com
  const textGuard = pure.getElementById('normal-live-text');
  assert.ok(textGuard.classList.contains('bili-video-card'));
  assert.match(textGuard.querySelector('.bili-video-card__info--tit').textContent, /直播中/);
  const guardLink = textGuard.querySelector('a[href*="live.bilibili.com"]');
  assert.ok(guardLink, 'normal card carries a live.bilibili.com link (domain alone must not trigger the rule)');
  assert.equal(textGuard.querySelector('.bili-live-card'), null);

  // Non-recommended live card inside the same grid (inside a feed-card, but no is-rcmd)
  const inGrid = pure.getElementById('nonrcmd-live-in-grid');
  assert.ok(inGrid.classList.contains('bili-live-card'));
  assert.equal(inGrid.classList.contains('is-rcmd'), false);
  assert.equal(inGrid.parentElement.id, 'nonrcmd-live-wrap');
  assert.equal(inGrid.parentElement.classList.contains('bili-feed-card'), true);

  // Independent 正在直播 section, outside the is-version8 grid, ordinary .bili-live-card without is-rcmd
  const standalone = pure.getElementById('live-standalone-1');
  assert.ok(standalone.classList.contains('bili-live-card'));
  assert.equal(standalone.classList.contains('is-rcmd'), false);
  assert.equal(standalone.closest('.container.is-version8'), null);
  assert.equal(standalone.closest('#live-standalone-section') !== null, true);
  assert.equal(standalone.querySelector('.bili-live-card__info--living__text').textContent.trim(), '直播中');
  assert.match(standalone.querySelector('.bili-live-card__image--link').getAttribute('href'), /live\.bilibili\.com/);
  // Only the two intended wrappers qualify for the new rule in the pure fixture.
  assert.equal(pure.querySelectorAll('.container.is-version8 .bili-feed-card > .bili-live-card.is-rcmd').length, 2);
});

test('autofill-inline-live fixture: 4-col 8 slots = 6 normal + 1 ad + 1 live wrapper; anchor/loader config; autofill counter only counts loaded visible .bili-video-card', () => {
  const grid = syn.querySelector('.container.is-version8#layout-grid');
  assert.ok(grid);
  assert.equal(grid.children.length, 10, 'swipe + 8 slots + anchor');
  const cards = [...grid.querySelectorAll(':scope > .bili-video-card')];
  assert.equal(cards.length, 7, '6 normal + 1 ad are .bili-video-card');
  assert.equal(cards.filter((c) => c.querySelector('.bili-video-card__info--ad')).length, 1);
  assert.equal(cards.filter((c) => c.getAttribute('data-qa-kind') === 'normal').length, 6);
  const liveWrap = grid.querySelector(':scope > .bili-feed-card#autofill-live-wrap-1');
  assert.ok(liveWrap);
  assert.ok(liveWrap.querySelector(':scope > .bili-live-card.is-rcmd'));
  assert.equal(liveWrap.querySelector('.bili-video-card'), null, 'live wrapper contributes zero .bili-video-card');
  assert.equal(grid.querySelectorAll('.load-more-anchor').length, 1);
  assert.equal(grid.querySelectorAll('.recommended-swipe').length, 1);
  assert.match(fixtureHtml('autofill-inline-live'), /qa-autofill\.js/);
  assert.match(fixtureHtml('autofill-inline-live'), /qa-autofill\.css/);
  assert.match(fixtureHtml('autofill-inline-live'), /qa-inline-live\.css/);
  assert.match(fixtureHtml('autofill-inline-live'), /window\.__QA_AUTOFILL_CONFIG =/);
  // The fixture's counting helper follows the extension's v1.0.2/v1.0.4 target definition.
  assert.match(autoJs, /grid\.querySelectorAll\('\.bili-video-card'\)/);
  assert.match(autoJs, /bili-video-card__info--tit/);
  assert.equal(/querySelectorAll\(':scope > \.feed-card, :scope > \.bili-feed-card, :scope > \.bili-video-card'\)/.test(autoJs), false);
  assert.match(css, /\.bili-feed-card > \.bili-live-card \{ height: 100%;/);
  assert.match(css, /\.bili-live-card__info--living__text/);
});
