// Static sanity of the v1.0.3 fixed game-ad icon fixture: it must reproduce the
// real Bilibili palette-button chain and the closed FixedAdCard state, plus the
// ordinary controls that a scoped selector must not touch.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { FIXTURE_DIR, fixtureHtml } from '../helpers/fixtures.mjs';

const html = fixtureHtml('fixed-ad');
const doc = new JSDOM(html).window.document;
const css = fs.readFileSync(path.join(FIXTURE_DIR, 'fixed-ad.css'), 'utf8').replace(/\s+/g, ' ');
const js = fs.readFileSync(path.join(FIXTURE_DIR, 'fixed-ad.js'), 'utf8');

test('fixed-ad fixture: real palette-button chain and closed FixedAdCard state (.fixed-card.is-bottom > .btn-ad 38x38 + .line)', () => {
  const outer = doc.querySelector('.palette-button-outer.palette-feed4');
  assert.ok(outer, 'palette-button-outer.palette-feed4 exists');
  const wrap = outer.querySelector('.palette-button-inner > .palette-button-wrap');
  assert.ok(wrap, 'chain: palette-button-outer > palette-button-inner > palette-button-wrap');
  const fixed = wrap.querySelector(':scope > .fixed-card.is-bottom');
  assert.ok(fixed, '.fixed-card.is-bottom is a direct child of palette-button-wrap (live structure)');
  const btnAd = fixed.querySelector(':scope > .btn-ad');
  assert.ok(btnAd, '.btn-ad is inside fixed-card');
  const img = btnAd.querySelector('img.ad-img');
  assert.ok(img, '.btn-ad contains img.ad-img');
  assert.match(img.getAttribute('src'), /^data:image\/svg\+xml,/);
  assert.equal(btnAd.getAttribute('data-qa-ad-click'), 'btn-ad');
  assert.equal(btnAd.getAttribute('role'), 'button');
  assert.ok(fixed.querySelector(':scope > .line'), '.line divider exists');
  assert.ok(fixed.querySelector(':scope > .palette-button-adcard.pop-ad'), '.palette-button-adcard.pop-ad exists inside fixed-card (initial state)');
  assert.equal(doc.querySelectorAll('.palette-button-wrap .fixed-card').length, 1);
});

test('fixed-ad fixture: old adcard portal + initial pop-ad + normal palette buttons + non-palette controls coexist', () => {
  assert.equal(doc.querySelectorAll('.palette-button-adcard').length, 2, 'portal adcard + pop-ad');
  const portal = doc.querySelector('body > .adcard');
  assert.ok(portal, '.adcard portal is at body level');
  assert.ok(portal.querySelector('.fixed-card-inner > .palette-button-adcard.is-bottom'), 'portal adcard chain');
  assert.equal(portal.querySelector('.palette-button-adcard').getAttribute('data-qa-ad-click'), 'adcard-portal');
  const wrap = doc.querySelector('.palette-button-wrap');
  assert.ok(wrap.querySelector('.watchlater-pip-button'), 'watchlater-pip-button in palette');
  assert.ok(wrap.querySelector('.flexible-roll-btn'), 'flexible-roll-btn in palette');
  assert.ok(doc.querySelector('.feed-roll-btn'), 'feed-roll-btn normal button outside palette');
  for (const sel of ['#qa-watchlater', '#qa-flexible-roll', '#qa-feed-roll']) {
    const el = doc.querySelector(sel);
    assert.ok(el, `${sel} exists`);
    assert.equal(el.getAttribute('data-qa-normal-click') !== null, true);
  }
  // Scope guards: same class names outside palette-button-wrap must not match the new selectors.
  const unrelatedBtn = doc.querySelector('#qa-unrelated-btn-ad');
  const unrelatedFixed = doc.querySelector('#qa-unrelated-fixed-card');
  assert.ok(unrelatedBtn.matches('.btn-ad'));
  assert.equal(unrelatedBtn.closest('.palette-button-wrap'), null, 'unrelated .btn-ad is outside palette-button-wrap');
  assert.ok(unrelatedFixed.matches('.fixed-card.is-bottom'));
  assert.equal(unrelatedFixed.closest('.palette-button-wrap'), null, 'unrelated .fixed-card is outside palette-button-wrap');
  assert.equal(doc.querySelectorAll('.palette-button-wrap .btn-ad').length, 1, 'only the ad .btn-ad is inside the palette wrap');
});

test('fixed-ad fixture CSS/JS: 38px btn-ad, 360x180 old adcards, transparent non-intercepting adcard portal, no external loads, recorded window.open clicks', () => {
  assert.match(css, /\.fixed-card \.btn-ad \{ width: 38px; height: 38px; margin: 6px 0;/);
  assert.match(css, /\.fixed-card \.line \{ margin: 12px; width: 16px;/);
  assert.match(css, /\.palette-button-adcard \{ position: absolute; bottom: 30px; width: 360px; height: 180px;/);
  assert.match(css, /\.adcard \{ position: fixed; inset: 0; z-index: 10001; background: transparent; pointer-events: none;/);
  assert.match(js, /window\.open = function/);
  assert.match(js, /data-qa-ad-click/);
  assert.match(js, /data-qa-normal-click/);
  assert.equal(/<img[^>]+src="https?:/i.test(html), false, 'all fixture images are data: URLs (no network)');
  assert.equal(/<script[^>]+src="https?:/i.test(html), false, 'fixture scripts are local only');
  assert.match(html, /<script src="\/qa-fixed-ad\.js"><\/script>/);
  assert.match(html, /<link rel="stylesheet" href="\/qa-fixed-ad\.css">/);
});
