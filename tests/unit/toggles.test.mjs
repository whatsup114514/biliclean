// Acceptance: settings toggles work immediately through chrome.storage.sync
// (settings key) and reconcile visibility/counts per category and for the
// master switch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createJsdomBrowser } from '../helpers/jsdom-browser.mjs';
import { fixtureHtml, FIXTURE_URLS, HOME_UNITS, SEARCH_AD_IDS, SEARCH_COURSE_IDS, SEARCH_NORMAL_IDS, VIDEO_PAGE_AD_UNITS, EXPECTED_COUNTS } from '../helpers/fixtures.mjs';
import { isVisible } from '../helpers/visible.mjs';
import { assertDisabledCounts, assertEnabledCounts, assertPageClean, waitForDisabledCounts, waitForEnabledCounts } from '../helpers/expect-status.mjs';
import { settingsWith } from '../helpers/extension-files.mjs';

async function open(t, name) {
  const browser = await createJsdomBrowser();
  t.after(() => browser.close());
  const page = await browser.openContentPage({ html: fixtureHtml(name), url: FIXTURE_URLS[name] });
  t.after(() => page.close());
  return { browser, page };
}

const ALL_OFF = settingsWith({ enabled: false, promoVideos: false, banners: false, pageAds: false, courseCards: false });

test('default values come from the brief and fresh storage behaves as all-on', async (t) => {
  const browser = await createJsdomBrowser();
  t.after(() => browser.close());
  const page = await browser.openContentPage({ html: fixtureHtml('search'), url: FIXTURE_URLS.search });
  t.after(() => page.close());
  await waitForEnabledCounts(browser, page.id, EXPECTED_COUNTS.search, { label: 'fresh storage defaults' });
  const stored = browser.getSettings();
  if (stored !== undefined) {
    assert.deepEqual(stored, {
      enabled: true,
      promoVideos: true,
      banners: true,
      pageAds: true,
      courseCards: true,
    }, 'if defaults were persisted, they must match the brief exactly');
  }
});

test('search: promoVideos and courseCards toggle independently and immediately', async (t) => {
  const { browser, page } = await open(t, 'search');
  const doc = page.document;
  await waitForEnabledCounts(browser, page.id, EXPECTED_COUNTS.search, { label: 'initial' });

  await browser.setSettings(settingsWith({ promoVideos: false }));
  await waitForEnabledCounts(browser, page.id, { total: 2, promoVideos: 0, banners: 0, pageAds: 0, courseCards: 2 }, { label: 'promo off' });
  for (const id of SEARCH_AD_IDS) assert.equal(isVisible(doc.getElementById(id)), true, `${id} must be restored when promoVideos=false`);
  for (const id of SEARCH_COURSE_IDS) assert.equal(isVisible(doc.getElementById(id)), false, `${id} must stay hidden when only promoVideos=false`);
  for (const id of SEARCH_NORMAL_IDS) assert.equal(isVisible(doc.getElementById(id)), true);
  // Text/badges inside the restored ads are visible again (not just the wrapper).
  assert.equal(isVisible(doc.querySelector('#search-cell-02 .bili-video-card__stats--ad')), true);
  assert.equal(isVisible(doc.querySelector('#search-cell-04 .bili-video-card__info--ad')), true);

  await browser.setSettings(settingsWith({ promoVideos: true }));
  await waitForEnabledCounts(browser, page.id, EXPECTED_COUNTS.search, { label: 'promo on again' });
  for (const id of SEARCH_AD_IDS) assert.equal(isVisible(doc.getElementById(id)), false);

  await browser.setSettings(settingsWith({ courseCards: false }));
  await waitForEnabledCounts(browser, page.id, { total: 4, promoVideos: 4, courseCards: 0 }, { label: 'courses off' });
  for (const id of SEARCH_COURSE_IDS) assert.equal(isVisible(doc.getElementById(id)), true, `${id} must be restored when courseCards=false`);
  for (const id of SEARCH_AD_IDS) assert.equal(isVisible(doc.getElementById(id)), false, 'ads stay hidden when only courseCards=false');
  for (const id of SEARCH_NORMAL_IDS) assert.equal(isVisible(doc.getElementById(id)), true);

  // Unrelated category switches must not change search results.
  await browser.setSettings(settingsWith({ courseCards: false, banners: false, pageAds: false }));
  await browser.flush(60);
  assertEnabledCounts(await browser.status(page.id), { total: 4, promoVideos: 4, courseCards: 0, banners: 0, pageAds: 0 }, 'unrelated switches');

  await browser.setSettings(settingsWith({ courseCards: false, banners: true, pageAds: true }));
  await waitForEnabledCounts(browser, page.id, { total: 4, promoVideos: 4, courseCards: 0 }, { label: 'course only off' });
  for (const id of SEARCH_COURSE_IDS) assert.equal(isVisible(doc.getElementById(id)), true);
  for (const id of SEARCH_AD_IDS) assert.equal(isVisible(doc.getElementById(id)), false);

  await browser.setSettings(settingsWith());
  await waitForEnabledCounts(browser, page.id, EXPECTED_COUNTS.search, { label: 'all restored' });

  await browser.setSettings(settingsWith({ promoVideos: false, courseCards: false }));
  await waitForEnabledCounts(browser, page.id, { total: 0, promoVideos: 0, banners: 0, pageAds: 0, courseCards: 0 }, { label: 'all page categories off' });
  for (const cell of doc.querySelectorAll('#search-video-list > .col_3')) assert.equal(isVisible(cell), true, 'all 12 search cards visible when both categories are off');
  assertPageClean(page, 'search toggles');
});

test('home: banners and promoVideos toggle independently; navigation and live cards stay', async (t) => {
  const { browser, page } = await open(t, 'home');
  const doc = page.document;
  await waitForEnabledCounts(browser, page.id, EXPECTED_COUNTS.home, { label: 'home initial' });

  await browser.setSettings(settingsWith({ banners: false }));
  await waitForEnabledCounts(browser, page.id, { total: 2, promoVideos: 2, banners: 0 }, { label: 'banners off' });
  for (const unit of HOME_UNITS.banners) assert.equal(isVisible(doc.querySelector(`[data-qa-unit="${unit}"]`)), true, `${unit} restored when banners=false`);
  for (const unit of HOME_UNITS.banners) assert.equal(isVisible(doc.querySelector(`[data-qa-unit="${unit}"] .banner-slide, [data-qa-unit="${unit}"] .swipe-card, [data-qa-unit="${unit}"] .floor-title`)), true);
  for (const id of HOME_UNITS.promoAds) assert.equal(isVisible(doc.getElementById(id)), false, `${id} stays hidden when only banners=false`);
  assert.equal(isVisible(doc.querySelector('.bili-header__bar')), true);
  assert.equal(isVisible(doc.querySelector('.bili-live-card')), true);

  await browser.setSettings(settingsWith({ banners: true, promoVideos: false }));
  await waitForEnabledCounts(browser, page.id, { total: 3, promoVideos: 0, banners: 3 }, { label: 'promo off home' });
  for (const id of HOME_UNITS.promoAds) assert.equal(isVisible(doc.getElementById(id)), true, `${id} restored when promoVideos=false`);
  for (const unit of HOME_UNITS.banners) assert.equal(isVisible(doc.querySelector(`[data-qa-unit="${unit}"]`)), false, `${unit} hidden again`);
  assert.equal(isVisible(doc.querySelector('.bili-header__bar')), true);
  assert.equal(isVisible(doc.querySelector('.bili-live-card')), true);

  await browser.setSettings(settingsWith());
  await waitForEnabledCounts(browser, page.id, EXPECTED_COUNTS.home, { label: 'home all on' });
  assertPageClean(page, 'home toggles');
});

test('video: pageAds off restores every slot including nested ones; player stays untouched', async (t) => {
  const { browser, page } = await open(t, 'video');
  const doc = page.document;
  await waitForEnabledCounts(browser, page.id, EXPECTED_COUNTS.video, { label: 'video initial' });
  await browser.setSettings(settingsWith({ pageAds: false }));
  await waitForEnabledCounts(browser, page.id, { total: 0, pageAds: 0 }, { label: 'pageAds off' });
  for (const unit of VIDEO_PAGE_AD_UNITS) assert.equal(isVisible(doc.querySelector(`[data-qa-unit="${unit}"]`)), true, `${unit} restored`);
  for (const sel of ['#slide_ad .slide-gg', '.ad-report.ad-floor-exp .ad-floor-cover', '.ad-report.strip-ad.left-banner']) {
    assert.equal(isVisible(doc.querySelector(sel)), true, `${sel} restored`);
  }
  assert.equal(isVisible(doc.getElementById('bilibili-player')), true);
  assert.equal(isVisible(doc.getElementById('video-rec-01')), true);
  assert.equal(isVisible(doc.getElementById('video-rec-03')), true);
  await browser.setSettings(settingsWith());
  await waitForEnabledCounts(browser, page.id, EXPECTED_COUNTS.video, { label: 'pageAds on again' });
  assertPageClean(page, 'video toggles');
});

test('master off restores every hidden element and zeroes all counts; master on rescans and preserves category settings', async (t) => {
  const { browser, page } = await open(t, 'home');
  const doc = page.document;
  await waitForEnabledCounts(browser, page.id, EXPECTED_COUNTS.home, { label: 'home initial' });

  // First turn off banners only, then master-off/on must not reset that category.
  await browser.setSettings(settingsWith({ banners: false }));
  await waitForEnabledCounts(browser, page.id, { total: 2, banners: 0, promoVideos: 2 }, { label: 'banners off before master' });

  await browser.setSettings(settingsWith({ banners: false, enabled: false }));
  await waitForDisabledCounts(browser, page.id, { label: 'master off (home)' });
  for (const unit of [...HOME_UNITS.banners, ...HOME_UNITS.promoAds]) {
    const el = doc.getElementById(unit) ?? doc.querySelector(`[data-qa-unit="${unit}"]`);
    assert.ok(el);
    assert.equal(isVisible(el), true, `${unit} must be visible again when master is off`);
  }
  for (const el of doc.querySelectorAll('.bili-video-card, .recommended-swipe, .floor-single-card, .bili-header__banner')) {
    assert.equal(isVisible(el), true, 'no page element may remain hidden when master is off');
  }
  // Counts reset to zero, enabled=false.
  assertDisabledCounts(await browser.status(page.id), 'master off status');

  await browser.setSettings(settingsWith({ banners: false, enabled: true }));
  await waitForEnabledCounts(browser, page.id, { total: 2, banners: 0, promoVideos: 2 }, { label: 'master on restores category state' });
  for (const unit of HOME_UNITS.banners) assert.equal(isVisible(doc.querySelector(`[data-qa-unit="${unit}"]`)), true, 'banners stay off after master cycle');
  for (const id of HOME_UNITS.promoAds) assert.equal(isVisible(doc.getElementById(id)), false, 'promoVideos applied again after master cycle');
  assert.equal(isVisible(doc.querySelector('.bili-header__bar')), true);

  await browser.setSettings(settingsWith());
  await waitForEnabledCounts(browser, page.id, EXPECTED_COUNTS.home, { label: 'all on after master' });

  // Master off on the search fixture too: ad grid cells must reappear.
  const search = await browser.openContentPage({ html: fixtureHtml('search'), url: FIXTURE_URLS.search, active: true });
  t.after(() => search.close());
  await waitForEnabledCounts(browser, search.id, EXPECTED_COUNTS.search, { label: 'search initial' });
  await browser.setSettings(settingsWith({ enabled: false }));
  await waitForDisabledCounts(browser, search.id, { label: 'master off (search)' });
  for (const cell of search.document.querySelectorAll('#search-video-list > .col_3')) assert.equal(isVisible(cell), true);
  assertDisabledCounts(await browser.status(search.id), 'search master off');
  await browser.setSettings(settingsWith());
  await waitForEnabledCounts(browser, search.id, EXPECTED_COUNTS.search, { label: 'search master on' });
  assertPageClean(page, 'home master');
  assertPageClean(search, 'search master');
});

test('all-off settings object keeps the page in its unfiltered state', async (t) => {
  const browser = await createJsdomBrowser();
  t.after(() => browser.close());
  await browser.setSettings(ALL_OFF);
  const page = await browser.openContentPage({ html: fixtureHtml('search'), url: FIXTURE_URLS.search });
  t.after(() => page.close());
  await waitForDisabledCounts(browser, page.id);
  const doc = page.document;
  for (const cell of doc.querySelectorAll('#search-video-list > .col_3')) assert.equal(isVisible(cell), true);
  assertPageClean(page, 'all-off search');
});
