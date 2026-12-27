// Acceptance: default-on filtering on desensitised real-structure fixtures.
// User-perspective visibility is checked through computed CSS, not private APIs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createJsdomBrowser } from '../helpers/jsdom-browser.mjs';
import { fixtureHtml, FIXTURE_URLS, HOME_UNITS, SEARCH_AD_IDS, SEARCH_COURSE_IDS, SEARCH_NORMAL_IDS, VIDEO_PAGE_AD_UNITS, VIDEO_NORMAL_RECS, EXPECTED_COUNTS } from '../helpers/fixtures.mjs';
import { isVisible, pollUntil } from '../helpers/visible.mjs';
import { assertEnabledCounts, assertPageClean, waitForEnabledCounts } from '../helpers/expect-status.mjs';

async function open(t, name, storage = {}) {
  const browser = await createJsdomBrowser({ storage });
  t.after(() => browser.close());
  const page = await browser.openContentPage({ html: fixtureHtml(name), url: FIXTURE_URLS[name] });
  t.after(() => page.close());
  return { browser, page };
}

function hidden(doc, el, label) {
  assert.ok(el, `${label}: element not found`);
  assert.equal(isVisible(el), false, `${label}: must be hidden from the user`);
}
function shown(doc, el, label) {
  assert.ok(el, `${label}: element not found`);
  assert.equal(isVisible(el), true, `${label}: must remain visible`);
}

test('home: marks only the 2 ad feed cards, hides the 3 banner placements, keeps nav and live cards', async (t) => {
  const { browser, page } = await open(t, 'home');
  const doc = page.document;
  await waitForEnabledCounts(browser, page.id, EXPECTED_COUNTS.home, { label: 'home' });

  // Banner placements: top banner (incl. nested carousel), recommended swipe, floor promo card.
  for (const unit of HOME_UNITS.banners) {
    const el = doc.querySelector(`[data-qa-unit="${unit}"]`);
    hidden(doc, el, `home banner unit ${unit}`);
    assert.equal(el.isConnected, true, `${unit}: must still be in the DOM (hide, do not remove)`);
  }
  // The top banner must be gone as a layer, not just its inner slide.
  hidden(doc, doc.querySelector('.bili-header__banner'), 'top banner');
  shown(doc, doc.querySelector('.bili-header__bar'), 'top navigation bar');
  shown(doc, doc.querySelector('.bili-header__bar .brand-logo'), 'header brand');
  shown(doc, doc.querySelector('.bili-header__bar .nav-list a'), 'first nav link');
  shown(doc, doc.querySelector('.bili-header__search input'), 'header search input');

  // Ads are hidden together with their grid cell, ordinary cards untouched.
  for (const id of HOME_UNITS.promoAds) {
    const card = doc.getElementById(id);
    hidden(doc, card, `ad feed-card ${id}`);
    hidden(doc, card.querySelector('.bili-video-card'), `ad card inner ${id}`);
    assert.equal(card.isConnected, true, `${id}: no DOM removal`);
  }
  for (const id of ['home-feed-01', 'home-feed-03', 'home-feed-04', 'home-feed-05', 'home-feed-06', 'home-feed-07', 'home-feed-09', 'home-feed-10']) {
    shown(doc, doc.getElementById(id), `normal feed-card ${id}`);
  }
  for (const id of HOME_UNITS.promoSafe) {
    shown(doc, doc.getElementById(id).querySelector('.bili-video-card__info--tit'), `keyword title ${id}`);
  }
  assert.equal(doc.querySelectorAll('#home-feed-list > .feed-card').length, 10, 'feed cards must not be removed from the DOM');
  const liveCards = [...doc.querySelectorAll('.bili-live-card')];
  assert.equal(liveCards.length, 4);
  for (const el of liveCards) shown(doc, el, 'live card (not an ad by brief)');

  assertPageClean(page, 'home page');
  assertPageClean({ errors: browser.rec.errors, consoleErrors: [] }, 'jsdom workspace / service worker');
});

test('search: hides 4 ad and 2 cheese-course grid cells, keeps 6 ordinary cards including keyword titles', async (t) => {
  const { browser, page } = await open(t, 'search');
  const doc = page.document;
  await waitForEnabledCounts(browser, page.id, EXPECTED_COUNTS.search, { label: 'search' });

  const grid = doc.getElementById('search-video-list');
  assert.equal(grid.children.length, 12, 'no grid cell may be removed from the DOM');

  for (const id of SEARCH_AD_IDS) {
    const cell = doc.getElementById(id);
    hidden(doc, cell, `ad grid cell ${id}`);
    assert.equal(cell.isConnected, true, `${id}: still in DOM`);
    // no inner piece may remain visible (e.g. only hiding an inner badge would be wrong)
    for (const el of cell.querySelectorAll('*')) {
      if (el.closest('svg')) continue;
      assert.equal(isVisible(el), false, `${id}: descendant ${el.className || el.tagName} must not remain visible`);
    }
  }
  for (const id of SEARCH_COURSE_IDS) {
    const cell = doc.getElementById(id);
    hidden(doc, cell, `cheese course cell ${id}`);
    assert.equal(cell.isConnected, true, `${id}: still in DOM`);
  }
  for (const id of SEARCH_NORMAL_IDS) {
    const cell = doc.getElementById(id);
    shown(doc, cell, `ordinary search cell ${id}`);
    shown(doc, cell.querySelector('.bili-video-card'), `ordinary search card ${id}`);
    shown(doc, cell.querySelector('.bili-video-card__info--tit'), `ordinary search title ${id}`);
  }
  // Visible keyword titles that contain 广告/推广/赞助 must not be hidden.
  for (const id of ['search-cell-03', 'search-cell-09', 'search-cell-12']) {
    assert.match(doc.getElementById(id).textContent, /广告|推广|赞助/);
    shown(doc, doc.getElementById(id), `keyword ordinary card ${id}`);
  }
  // The search header and tabs are not ads.
  shown(doc, doc.querySelector('.search-input'), 'search input');
  shown(doc, doc.querySelector('.search-tabs'), 'search tabs');

  const visibleCells = [...grid.children].filter((c) => isVisible(c));
  assert.equal(visibleCells.length, 6, 'exactly the 6 ordinary cards remain in the flow');

  assertPageClean(page, 'search page');
  assertPageClean({ errors: browser.rec.errors, consoleErrors: [] }, 'jsdom workspace / service worker');
});

test('video: hides all 6 page-ad placements including nested markers, keeps player and recommendations', async (t) => {
  const { browser, page } = await open(t, 'video');
  const doc = page.document;
  await waitForEnabledCounts(browser, page.id, EXPECTED_COUNTS.video, { label: 'video' });

  for (const unit of VIDEO_PAGE_AD_UNITS) {
    const el = doc.querySelector(`[data-qa-unit="${unit}"]`);
    hidden(doc, el, `video page-ad unit ${unit}`);
    assert.equal(el.isConnected, true, `${unit}: still in DOM`);
  }
  // Every explicitly named ad-slot selector from the brief must be hidden.
  for (const sel of [
    '.ad-report', '.strip-ad', '.left-banner', '.right-bottom-banner', '.ad-floor-exp', '.ad-floor-cover',
    '#slide_ad', '.slide-ad-exp', '.slide-gg', '.video-card-ad-small', '.video-page-special-card-small', '.video-page-game-card-small',
  ]) {
    const matches = [...doc.querySelectorAll(sel)];
    assert.ok(matches.length > 0, `fixture lacks ${sel}`);
    for (const el of matches) assert.equal(isVisible(el), false, `${sel} must not remain visible`);
  }

  shown(doc, doc.querySelector('#video-title'), 'video title');
  shown(doc, doc.getElementById('bilibili-player'), 'player container');
  shown(doc, doc.querySelector('.video-desc'), 'video description');
  shown(doc, doc.querySelector('.comment-container'), 'comment section');
  shown(doc, doc.querySelector('.video-site-header .nav-list a'), 'video page navigation');
  for (const id of VIDEO_NORMAL_RECS) {
    shown(doc, doc.getElementById(id), `ordinary recommendation ${id}`);
  }
  // The cheese link in a video-page recommendation is NOT a search course card.
  const cheeseRec = doc.getElementById('video-rec-03');
  assert.match(cheeseRec.querySelector('a').getAttribute('href'), /\/cheese\/play\//);
  shown(doc, cheeseRec, 'cheese link outside search context (scope guard)');
  shown(doc, doc.getElementById('video-rec-02'), 'ordinary recommendation whose title contains 广告');

  assertPageClean(page, 'video page');
  assertPageClean({ errors: browser.rec.errors, consoleErrors: [] }, 'jsdom workspace / service worker');
});

test('dynamic: ordinary dynamic items and embedded ordinary video stay visible; marked ad handling is consistent', async (t) => {
  const { browser, page } = await open(t, 'dynamic');
  const doc = page.document;
  await pollUntil(
    async () => {
      try {
        const res = await browser.status(page.id);
        return res?.ok && res.status?.supported === true;
      } catch {
        return false;
      }
    },
    { label: 'dynamic page status' }
  );
  const res = await browser.status(page.id);
  assertEnabledCounts(res, { banners: 0, pageAds: 0, courseCards: 0 }, 'dynamic');
  for (const id of ['dyn-normal-1', 'dyn-normal-text', 'dyn-normal-2']) {
    shown(doc, doc.getElementById(id), `ordinary dynamic item ${id}`);
    for (const textEl of doc.getElementById(id).querySelectorAll('.bili-dyn-item__text')) shown(doc, textEl, `ordinary dynamic text ${id}`);
  }
  shown(doc, doc.querySelector('#dyn-normal-1 .bili-video-card'), 'ordinary embedded video card in dynamic');
  shown(doc, doc.getElementById('dyn-normal-1').querySelector('.bili-video-card__info--tit'), 'ordinary embedded video title');
  shown(doc, doc.querySelector('#dyn-normal-text .bili-dyn-item__text'), 'ordinary dynamic text containing 广告/推广/赞助');

  const adItem = doc.getElementById('dyn-ad-marked');
  const adCard = adItem.querySelector('.bili-video-card');
  assert.ok(adCard.querySelector('.bili-video-card__stats--ad'));
  // Brief allows dynamic/live areas to be handled conservatively.  Either the
  // marked inner card is hidden AND counted once, or it is left untouched and
  // not counted — partial hiding / double counting is never acceptable.
  const adHandled = !isVisible(adCard) || !isVisible(adItem);
  if (adHandled) {
    assertEnabledCounts(res, { promoVideos: 1, total: 1 }, 'dynamic with marked ad handled');
    t.diagnostic('动态内嵌带广告徽标卡：已隐藏（counts promoVideos=1）');
  } else {
    assert.equal(isVisible(adCard), true, 'if not handled, the dynamic ad card should be left untouched (conservative fail-open)');
    assertEnabledCounts(res, { total: 0, promoVideos: 0 }, 'dynamic marked ad not handled (conservative allowed)');
    t.diagnostic('动态内嵌带广告徽标卡：未处理（brief 允许对动态保守不处理）');
  }

  assertPageClean(page, 'dynamic page');
});

test('unknown Bilibili layout: fail-open, nothing hidden, zero counts, no console noise', async (t) => {
  const { browser, page } = await open(t, 'unknown');
  const doc = page.document;
  await waitForEnabledCounts(browser, page.id, { total: 0, promoVideos: 0, banners: 0, pageAds: 0, courseCards: 0 }, { label: 'unknown layout' });
  for (const id of ['unknown-card-1', 'unknown-card-2', 'unknown-card-3']) {
    shown(doc, doc.getElementById(id), `unknown layout card ${id}`);
    for (const link of doc.getElementById(id).querySelectorAll('a')) shown(doc, link, `unknown layout link in ${id}`);
  }
  shown(doc, doc.querySelector('.new-style-carousel'), 'unknown new-style carousel');
  await page.flush(120);
  assert.equal(doc.getElementById('unknown-card-1').isConnected, true);
  assertPageClean(page, 'unknown layout page');
});

test('non-Bilibili page: content scripts are not injected, mirrored ad markup stays visible', async (t) => {
  const { browser, page } = await open(t, 'safe');
  await page.flush(60);
  const doc = page.document;
  for (const id of ['safe-ad-report', 'safe-recommended-swipe', 'safe-video-card']) {
    shown(doc, doc.getElementById(id), `off-site element ${id}`);
  }
  for (const el of doc.querySelectorAll('.feed-card, .bili-feed-card, .bili-video-card')) {
    assert.equal(isVisible(el), true, 'off-site mirrored ad structure must not be touched');
  }
  await assert.rejects(() => browser.status(page.id), /Receiving end does not exist/, 'content script must not run on example.com');
  assert.equal([...browser.fake.contexts].filter((c) => c.kind === 'content').every((c) => c.events.message._listeners.length === 0), true);
  assertPageClean(page, 'safe page');
});
