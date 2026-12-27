// Fixture sanity: makes sure the "real-structure" desensitised fixtures contain
// what the acceptance cases assume (independent of the extension implementation).
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { fixtureHtml } from '../helpers/fixtures.mjs';

function dom(name) {
  return new JSDOM(fixtureHtml(name)).window.document;
}

test('home fixture: 2 marked feed ads, 8 ordinary cards, 3 banner placements, live cards kept', () => {
  const doc = dom('home');
  const cards = [...doc.querySelectorAll('#home-feed-list > .feed-card')];
  assert.equal(cards.length, 10);
  assert.equal(doc.querySelectorAll('#home-feed-list > .feed-card[data-qa-kind="ad"]').length, 2);
  assert.equal(doc.querySelectorAll('#home-feed-list > .feed-card[data-qa-kind="normal"]').length, 8);
  assert.equal(doc.querySelectorAll('[data-qa-unit]').length, 3);
  assert.equal(doc.querySelectorAll('.bili-live-card').length, 4);
  assert.ok(doc.querySelector('.bili-header__bar .nav-list'), 'navigation exists');
  assert.ok(doc.querySelector('.bili-header__banner .vui_carousel .carousel-area'), 'nested banner structure exists');

  const ads = [...doc.querySelectorAll('#home-feed-list > .feed-card[data-qa-kind="ad"]')];
  const ad1 = ads.find((el) => el.id === 'home-feed-02');
  const ad2 = ads.find((el) => el.id === 'home-feed-08');
  assert.ok(ad1.querySelector('.bili-video-card__info--ad'), 'info--ad badge exists');
  assert.ok(ad2.querySelector('svg.bili-video-card__info--creative-ad'), 'creative-ad svg exists');
  assert.ok(ad2.querySelector('a[href*="creative_id="]'), 'creative_id link exists');

  // Ordinary cards whose title contains ad keywords and which carry trackid/spmid must exist.
  const keywordCards = [...doc.querySelectorAll('#home-feed-list .bili-video-card__info--tit')].filter((el) =>
    /广告|推广|赞助/.test(el.textContent)
  );
  assert.ok(keywordCards.length >= 3, 'at least 3 ordinary keyword cards');
  for (const tit of keywordCards) {
    const card = tit.closest('.feed-card');
    assert.equal(card.getAttribute('data-qa-kind'), 'normal', `keyword card ${card.id} must be ordinary`);
    assert.equal(card.querySelector('.bili-video-card__info--ad, .bili-video-card__stats--ad, .bili-video-card__info--creative-ad'), null);
  }
  const keywordLinks = [...doc.querySelectorAll('#home-feed-list .feed-card[data-qa-kind="normal"] a[href]')];
  assert.ok(keywordLinks.some((a) => a.getAttribute('href').includes('trackid=')), 'normal links carry trackid');
  assert.ok(keywordLinks.some((a) => a.getAttribute('href').includes('spmid=')), 'normal links carry spmid');
  assert.ok([...doc.querySelectorAll('[data-loc-id]')].length >= 3, 'data-loc-id present on ads and ordinary items');
});

test('search fixture: 5-column grid with 4 ad cells, 2 cheese course cells, 6 ordinary cells', () => {
  const doc = dom('search');
  assert.ok(doc.querySelector('.search-page'), 'search context marker exists');
  assert.ok(doc.querySelector('.video-list.row'), 'search grid exists');
  const cells = [...doc.querySelectorAll('.video-list.row > .col_3')];
  assert.equal(cells.length, 12);
  assert.deepEqual(cells.map((c) => c.getAttribute('data-qa-kind')), ['normal', 'ad', 'normal', 'ad', 'course', 'normal', 'normal', 'ad', 'normal', 'ad', 'course', 'normal']);
  assert.equal(doc.querySelectorAll('.video-list.row > .col_3[data-qa-kind="ad"]').length, 4);
  assert.equal(doc.querySelectorAll('.video-list.row > .col_3[data-qa-kind="course"]').length, 2);

  // The signature observed search ad: real BV link + creative_id and an empty-text stats--ad svg.
  const c02 = doc.getElementById('search-cell-02');
  assert.match(c02.querySelector('a').getAttribute('href'), /\/video\/BV\w+/);
  assert.match(c02.querySelector('a').getAttribute('href'), /creative_id=/);
  const badge = c02.querySelector('.bili-video-card__stats--ad');
  assert.ok(badge);
  assert.equal(badge.textContent.trim(), '', 'stats--ad is an empty-text icon');

  // Badge-only ad (no creative_id, no cm link) must still be covered by the fixture.
  const c04 = doc.getElementById('search-cell-04');
  assert.ok(c04.querySelector('.bili-video-card__info--ad'));
  assert.equal(c04.querySelector('[href*="creative_id="]'), null);
  assert.equal(c04.querySelector('[href*="cm.bilibili.com"]'), null);

  // Cheese course cards use real BV-less /cheese/play links and no ad badge.
  for (const id of ['search-cell-05', 'search-cell-11']) {
    const cell = doc.getElementById(id);
    assert.match(cell.querySelector('a').getAttribute('href'), /\/cheese\/play\//);
    assert.equal(cell.querySelector('[class*="stats--ad"], .bili-video-card__info--ad, .bili-video-card__info--creative-ad, .bili-video-card__stats--text'), null);
  }

  // Ordinary keyword cards contain 广告/推广/赞助 in title or owner text only.
  for (const id of ['search-cell-03', 'search-cell-09', 'search-cell-12']) {
    const cell = doc.getElementById(id);
    assert.equal(cell.getAttribute('data-qa-kind'), 'normal');
    assert.match(cell.textContent, /广告|推广|赞助/);
    assert.equal(cell.querySelector('[href*="creative_id="], [href*="cm.bilibili.com"], [href*="/cheese/play/"]'), null);
    assert.equal(cell.querySelector('[class*="stats--ad"], .bili-video-card__info--ad, .bili-video-card__info--creative-ad, .bili-video-card__stats--text'), null);
  }
  assert.ok([...doc.querySelectorAll('#search-video-list a[href]')].some((a) => a.getAttribute('href').includes('trackid=')), 'trackid on ordinary links');
  assert.ok([...doc.querySelectorAll('#search-video-list a[href]')].some((a) => a.getAttribute('href').includes('spmid=')), 'spmid on ordinary links');
  assert.ok(doc.querySelector('.brand-ad-list'), 'empty brand-ad-list container present (must not be required)');
});

test('video fixture: 6 distinct page-ad placements incl. nested ad markers, 4 ordinary recommendations', () => {
  const doc = dom('video');
  const units = [...doc.querySelectorAll('[data-qa-unit^="video-"]')];
  assert.equal(units.length, 6);
  assert.ok(doc.getElementById('bilibili-player'), 'player exists');
  assert.match(doc.querySelector('.video-title').textContent, /普通视频/);
  assert.match(doc.querySelector('.video-desc').textContent, /广告.*赞助.*推广/);

  const classes = [
    '.ad-report.strip-ad.left-banner',
    '#slide_ad.slide-ad-exp',
    '.ad-report.ad-floor-exp.right-bottom-banner',
    '.video-card-ad-small',
    '.video-page-special-card-small',
    '.video-page-game-card-small',
  ];
  for (const sel of classes) assert.ok(doc.querySelector(sel), `exists: ${sel}`);

  // Nested ad containers (must be counted once as part of their outer unit).
  assert.ok(doc.querySelector('#slide_ad .slide-gg'), 'slide-gg nested in #slide_ad');
  assert.ok(doc.querySelector('.ad-report.ad-floor-exp .ad-floor-cover'), 'ad-floor-cover nested in ad-floor-exp');

  const recs = [...doc.querySelectorAll('#related-list .video-page-card-small')];
  assert.equal(recs.length, 4);
  assert.ok(recs.some((r) => r.querySelector('a[href*="cheese/play/"]')), 'cheese link outside search context exists');
  assert.ok(recs.some((r) => /广告/.test(r.querySelector('.rec-title').textContent)), 'ordinary rec title with 广告 exists');
  assert.ok(recs.some((r) => r.querySelector('a[href*="trackid="]')), 'ordinary rec carries trackid');
  for (const r of recs) {
    assert.equal(r.querySelector('.ad-report, [class*="-ad-small"], .video-page-special-card-small, .video-page-game-card-small'), null);
  }
});

test('dynamic fixture: ordinary dynamic items + one explicitly ad-marked embedded card', () => {
  const doc = dom('dynamic');
  const items = [...doc.querySelectorAll('.bili-dyn-list__items > .bili-dyn-item')];
  assert.equal(items.length, 4);
  const adItem = doc.getElementById('dyn-ad-marked');
  assert.ok(adItem.querySelector('.bili-video-card__stats--ad'));
  assert.match(adItem.querySelector('a').getAttribute('href'), /creative_id=/);
  const normalItems = [...doc.querySelectorAll('.bili-dyn-item[data-qa-kind="normal"]')];
  assert.equal(normalItems.length, 3);
  assert.ok(normalItems.some((el) => /广告/.test(el.textContent) && /推广/.test(el.textContent) && /赞助/.test(el.textContent)), 'ordinary dyn text includes ad keywords');
  assert.ok(doc.querySelector('#dyn-normal-1 .bili-video-card'), 'ordinary embedded video card exists');
});

test('safe / unknown fixtures: off-site page mirrors ad classes; unknown Bilibili layout has no known ad hook', () => {
  const safe = dom('safe');
  assert.ok(safe.querySelector('.ad-report'));
  assert.ok(safe.querySelector('.bili-video-card__stats--ad'));
  assert.ok(safe.querySelector('.recommended-swipe'));

  const unknown = dom('unknown');
  for (const sel of [
    '.ad-report', '.strip-ad', '.left-banner', '.right-bottom-banner', '.ad-floor-exp', '.ad-floor-cover',
    '#slide_ad', '.slide-ad-exp', '.slide-gg', '.bili-video-card', '.recommended-swipe', '.floor-single-card',
    '.bili-header__banner', '.video-page-special-card-small', '.video-card-ad-small',
  ]) {
    assert.equal(unknown.querySelector(sel), null, `unknown fixture must not contain ${sel}`);
  }
  assert.match(unknown.body.textContent, /广告/);
});

test('all fixtures have unique element ids and reference the local fixture stylesheet', () => {
  for (const name of ['home', 'search', 'video', 'dynamic', 'unknown']) {
    const doc = dom(name);
    const ids = [...doc.querySelectorAll('[id]')].map((el) => el.id);
    assert.equal(new Set(ids).size, ids.length, `duplicate id in ${name}.html`);
    assert.ok(doc.querySelector('link[rel="stylesheet"][href="/qa-fixture.css"]'), `${name} uses fixture.css`);
  }
  const safe = dom('safe');
  assert.equal(safe.querySelector('link[rel="stylesheet"][href="/qa-fixture.css"]'), null, 'safe.html is self-contained');
});
