// Acceptance: SPA navigation (pushState/replaceState/popstate), delayed ad
// insertion, Vue-style re-render, removal, toggling while nodes change, and
// duplicate content-script injection.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createJsdomBrowser } from '../helpers/jsdom-browser.mjs';
import { fixtureHtml, FIXTURE_URLS, SEARCH_AD_IDS, SEARCH_COURSE_IDS, SEARCH_NORMAL_IDS, EXPECTED_COUNTS } from '../helpers/fixtures.mjs';
import { isVisible } from '../helpers/visible.mjs';
import { assertDisabledCounts, assertEnabledCounts, assertPageClean, waitForDisabledCounts, waitForEnabledCounts } from '../helpers/expect-status.mjs';
import { settingsWith } from '../helpers/extension-files.mjs';

function cleanElement(page, fixture, selector) {
  const parsed = new page.window.DOMParser().parseFromString(fixtureHtml(fixture), 'text/html');
  const source = parsed.querySelector(selector);
  if (!source) throw new Error(`clean fixture part not found: ${fixture} ${selector}`);
  return page.document.importNode(source, true);
}

async function open(t, name, url = FIXTURE_URLS[name]) {
  const browser = await createJsdomBrowser();
  t.after(() => browser.close());
  const page = await browser.openContentPage({ html: fixtureHtml(name), url });
  t.after(() => page.close());
  await waitForEnabledCounts(browser, page.id, EXPECTED_COUNTS[name], { label: `${name} initial` });
  return { browser, page };
}

test('delayed insertion + removal + toggling while nodes change (search grid)', async (t) => {
  const { browser, page } = await open(t, 'search');
  const doc = page.document;
  const grid = doc.getElementById('search-video-list');

  // A brand-new ad cell inserted after the initial scan must be hidden and counted.
  const adCell = cleanElement(page, 'search', '#search-cell-02');
  adCell.id = 'qa-delayed-ad-1';
  grid.appendChild(adCell);
  await waitForEnabledCounts(browser, page.id, { total: 7, promoVideos: 5, courseCards: 2 }, { label: 'delayed ad appended' });
  assert.equal(isVisible(adCell), false, 'delayed ad grid cell must be hidden');
  assert.equal(doc.querySelectorAll('#search-video-list > .col_3').length, 13);

  // Removing a hidden target must decrement the count (not a sticky high-water mark).
  adCell.remove();
  await waitForEnabledCounts(browser, page.id, { total: 6, promoVideos: 4, courseCards: 2 }, { label: 'delayed ad removed' });

  // A delayed course card follows the same path and is categorized as courseCards.
  const courseCell = cleanElement(page, 'search', '#search-cell-05');
  courseCell.id = 'qa-delayed-course-1';
  grid.appendChild(courseCell);
  await waitForEnabledCounts(browser, page.id, { total: 7, promoVideos: 4, courseCards: 3 }, { label: 'delayed course appended' });
  assert.equal(isVisible(courseCell), false);
  courseCell.remove();
  await waitForEnabledCounts(browser, page.id, { total: 6, promoVideos: 4, courseCards: 2 }, { label: 'delayed course removed' });

  // With promoVideos off, a new ad is NOT hidden and not counted; enabling later hides it.
  await browser.setSettings(settingsWith({ promoVideos: false }));
  await waitForEnabledCounts(browser, page.id, { total: 2, promoVideos: 0, courseCards: 2 }, { label: 'promo off' });
  const adWhileOff = cleanElement(page, 'search', '#search-cell-04');
  adWhileOff.id = 'qa-ad-while-off';
  grid.appendChild(adWhileOff);
  await browser.flush(80);
  assert.equal(isVisible(adWhileOff), true, 'new ad must stay visible while promoVideos is off');
  assertEnabledCounts(await browser.status(page.id), { total: 2, promoVideos: 0, courseCards: 2 }, 'after insertion while off');
  await browser.setSettings(settingsWith());
  await waitForEnabledCounts(browser, page.id, { total: 7, promoVideos: 5, courseCards: 2 }, { label: 'promo back on rescans inserted ad' });
  assert.equal(isVisible(adWhileOff), false);

  // Master off restores everything (including the delayed node); new insertions stay
  // visible while off; master on hides/counts them.
  await browser.setSettings(settingsWith({ enabled: false }));
  await waitForDisabledCounts(browser, page.id, { label: 'master off' });
  for (const el of doc.querySelectorAll('#search-video-list > .col_3')) assert.equal(isVisible(el), true, 'all cells visible while master off');
  const adWhileMasterOff = cleanElement(page, 'search', '#search-cell-10');
  adWhileMasterOff.id = 'qa-ad-while-master-off';
  grid.appendChild(adWhileMasterOff);
  await browser.flush(80);
  assert.equal(isVisible(adWhileMasterOff), true, 'new ad must stay visible while master is off');
  await browser.setSettings(settingsWith());
  await waitForEnabledCounts(browser, page.id, { total: 8, promoVideos: 6, courseCards: 2 }, { label: 'master on rescans everything' });
  assert.equal(isVisible(adWhileMasterOff), false);
  for (const id of SEARCH_NORMAL_IDS) assert.equal(isVisible(doc.getElementById(id)), true, `normal ${id} stays visible`);
  for (const id of SEARCH_AD_IDS) assert.equal(isVisible(doc.getElementById(id)), false);
  for (const id of SEARCH_COURSE_IDS) assert.equal(isVisible(doc.getElementById(id)), false);

  assertPageClean(page, 'delayed insertion');
});

test('Vue-style rerender: replacing the whole feed or one card re-hides new ad nodes, counts stay exact', async (t) => {
  const { browser, page } = await open(t, 'home');
  const doc = page.document;
  const feed = doc.getElementById('home-feed-list');

  // Replace the entire feed with fresh, unfiltered nodes (as Vue re-render would).
  const cleanFeed = cleanElement(page, 'home', '#home-feed-list');
  feed.replaceWith(cleanFeed);
  await waitForEnabledCounts(browser, page.id, EXPECTED_COUNTS.home, { label: 'feed rerender' });
  assert.equal(doc.querySelectorAll('#home-feed-list > .feed-card').length, 10);
  for (const id of ['home-feed-02', 'home-feed-08']) assert.equal(isVisible(doc.getElementById(id)), false, `${id} re-hidden after rerender`);
  for (const id of ['home-feed-01', 'home-feed-03', 'home-feed-09', 'home-feed-10']) assert.equal(isVisible(doc.getElementById(id)), true);

  // Replace one ordinary card with an ad card (new node, never seen before).
  const injected = cleanElement(page, 'home', '#home-feed-02');
  injected.id = 'qa-injected-ad';
  doc.getElementById('home-feed-01').replaceWith(injected);
  await waitForEnabledCounts(browser, page.id, { total: 6, promoVideos: 3, banners: 3 }, { label: 'card replaced with ad' });
  assert.equal(isVisible(injected), false);
  assert.equal(doc.getElementById('home-feed-01'), null, 'old normal card was replaced by the test');

  injected.remove();
  await waitForEnabledCounts(browser, page.id, EXPECTED_COUNTS.home, { label: 'injected ad removed' });

  // Re-render the whole #app (banner DOM and feed together), keeping the same URL.
  const parsed = new page.window.DOMParser().parseFromString(fixtureHtml('home'), 'text/html');
  doc.getElementById('app').innerHTML = parsed.getElementById('app').innerHTML;
  await waitForEnabledCounts(browser, page.id, EXPECTED_COUNTS.home, { label: 'full app rerender' });
  assert.equal(isVisible(doc.querySelector('.bili-header__banner')), false, 'banner re-hidden in new #app');
  assert.equal(isVisible(doc.querySelector('.recommended-swipe')), false);
  assert.equal(isVisible(doc.querySelector('.bili-header__bar')), true);
  assert.equal(isVisible(doc.getElementById('home-feed-03')), true);
  assert.equal(isVisible(doc.getElementById('home-feed-02')), false);
  assertPageClean(page, 'vue rerender');
});

test('SPA pushState home -> video, then popstate back -> home; counts & visibility follow the route', async (t) => {
  const { browser, page } = await open(t, 'home');
  const doc = page.document;
  const win = page.window;

  // Router render: swap #app content and pushState (like Bilibili's SPA router).
  const videoParsed = new win.DOMParser().parseFromString(fixtureHtml('video'), 'text/html');
  doc.getElementById('app').innerHTML = videoParsed.getElementById('app').innerHTML;
  win.history.pushState({ qa: 'video' }, '', '/video/BV1Qa4y1q7Qa?spm_id_from=333.1007');
  assert.equal(win.location.pathname, '/video/BV1Qa4y1q7Qa');
  await waitForEnabledCounts(browser, page.id, EXPECTED_COUNTS.video, { label: 'after pushState to video' });
  for (const unit of ['video-left-banner', 'video-slide-ad', 'video-floor-ad', 'video-special-card', 'video-game-card', 'video-card-ad']) {
    assert.equal(isVisible(doc.querySelector(`[data-qa-unit="${unit}"]`)), false, `${unit} hidden after route switch`);
  }
  assert.equal(isVisible(doc.getElementById('bilibili-player')), true);
  assert.equal(isVisible(doc.getElementById('video-rec-03')), true);

  // The site router answers popstate by rendering the previous view; content script must rescan.
  const homeHtml = new win.DOMParser().parseFromString(fixtureHtml('home'), 'text/html').getElementById('app').innerHTML;
  win.addEventListener('popstate', () => {
    doc.getElementById('app').innerHTML = homeHtml;
  });
  win.history.back();
  await waitForEnabledCounts(browser, page.id, EXPECTED_COUNTS.home, { label: 'after popstate back to home' });
  assert.equal(win.location.pathname, '/');
  assert.equal(isVisible(doc.getElementById('bilibili-player')), false, 'video view is gone after popstate render');
  assert.equal(isVisible(doc.querySelector('.bili-header__banner')), false, 'home banner hidden again after popstate');
  assert.equal(isVisible(doc.getElementById('home-feed-02')), false);
  assert.equal(isVisible(doc.getElementById('home-feed-01')), true);

  // replaceState path: swap to video DOM and replaceState (no history entry added).
  doc.getElementById('app').innerHTML = videoParsed.getElementById('app').innerHTML;
  win.history.replaceState({ qa: 'video2' }, '', '/video/BV1Qa4y1q7Qa?from=replaceState');
  await waitForEnabledCounts(browser, page.id, EXPECTED_COUNTS.video, { label: 'after replaceState to video' });
  assert.equal(isVisible(doc.getElementById('video-left-banner')), false);
  assert.equal(isVisible(doc.querySelector('.bili-header__banner')), false);

  assertPageClean(page, 'spa route');
});

test('duplicate content-script injection does not double observers or double counts', async (t) => {
  const { browser, page } = await open(t, 'search');
  const doc = page.document;
  await browser.reinjectContentScripts(page);
  await browser.flush(120);
  assertEnabledCounts(await browser.status(page.id), EXPECTED_COUNTS.search, 'after second injection');
  assert.equal(doc.querySelectorAll('#search-video-list > .col_3').length, 12);

  // A new ad after double-injection increments by exactly one.
  const adCell = cleanElement(page, 'search', '#search-cell-02');
  adCell.id = 'qa-after-double-inject-ad';
  doc.getElementById('search-video-list').appendChild(adCell);
  await waitForEnabledCounts(browser, page.id, { total: 7, promoVideos: 5, courseCards: 2 }, { label: 'new ad after double injection' });
  assert.equal(isVisible(adCell), false);

  // Toggle path after double-injection.
  await browser.setSettings(settingsWith({ promoVideos: false }));
  await waitForEnabledCounts(browser, page.id, { total: 2, promoVideos: 0, courseCards: 2 }, { label: 'promo off after double injection' });
  for (const id of SEARCH_AD_IDS) assert.equal(isVisible(doc.getElementById(id)), true);
  assert.equal(isVisible(adCell), true);
  await browser.setSettings(settingsWith());
  await waitForEnabledCounts(browser, page.id, { total: 7, promoVideos: 5, courseCards: 2 }, { label: 'promo on after double injection' });
  assert.equal(isVisible(adCell), false);

  // Inject a third time and make sure still stable.
  await browser.reinjectContentScripts(page);
  await browser.flush(100);
  assertEnabledCounts(await browser.status(page.id), { total: 7, promoVideos: 5, courseCards: 2 }, 'after third injection');
  for (const id of SEARCH_NORMAL_IDS) assert.equal(isVisible(doc.getElementById(id)), true);
  assertPageClean(page, 'double injection');
});
