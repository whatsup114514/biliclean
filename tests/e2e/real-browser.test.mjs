// Real-browser acceptance (Microsoft Edge headless, unpacked extension loaded,
// fixtures served by Playwright routing under real https://*.bilibili.com URLs).
// Run with:  node --test --test-concurrency=1 "e2e/*.test.mjs"
import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import {
  launchBiliClean,
  installFixtureRoutes,
  getServiceWorker,
  extensionPopupUrl,
  trackPage,
  getPageTabId,
  getStatus,
  statusToFlat,
  waitForCounts,
  waitForPageStatus,
  visibility,
  isShown,
  isHidden,
  visibleCount,
  rectOf,
  boxesOf,
  storageSettings,
  setStorageSettings,
  getBadge,
  ensureArtifactDir,
  EDGE_PATH,
} from '../helpers/e2e-harness.mjs';
import {
  EXTENSION_DIR,
  EXPECTED_VERSION,
  readExtension,
  DEFAULT_SETTINGS,
  settingsWith,
} from '../helpers/extension-files.mjs';
import {
  EXPECTED_COUNTS,
  HOME_UNITS,
  SEARCH_AD_IDS,
  SEARCH_COURSE_IDS,
  SEARCH_NORMAL_IDS,
  VIDEO_PAGE_AD_UNITS,
  VIDEO_NORMAL_RECS,
  FIXTURE_URLS,
  fixtureHtml,
} from '../helpers/fixtures.mjs';

let launch;
let context;
let sw;
let popupUrl;
let ext;
let routeLog;
let artifacts;

before(async () => {
  ext = readExtension(EXTENSION_DIR);
  artifacts = ensureArtifactDir();
  launch = await launchBiliClean();
  context = launch.context;
  routeLog = await installFixtureRoutes(context);
  sw = await getServiceWorker(context);
  popupUrl = extensionPopupUrl(sw, ext.manifest);
});

after(async () => {
  await launch?.close();
});

beforeEach(async () => {
  await setStorageSettings(sw, { ...DEFAULT_SETTINGS });
});

async function newTrackedPage(t) {
  const page = await context.newPage();
  t.after(async () => {
    try {
      await page.close();
    } catch {}
  });
  const tracked = trackPage(page);
  return { page, tracked };
}

async function goto(page, name) {
  await page.goto(FIXTURE_URLS[name], { waitUntil: 'load' });
}

function assertClean(tracked, label) {
  assert.deepEqual(tracked.errors, [], `${label}: pageerror events`);
  assert.deepEqual(tracked.consoleErrors, [], `${label}: console.error output`);
}

function assertLayoutGrid(items, expectedRows, label) {
  // group visible cards into rows by y coordinate (tolerance 2px)
  const rows = [];
  for (const it of items) {
    let row = rows.find((r) => Math.abs(r.y - it.y) <= 2);
    if (!row) {
      row = { y: it.y, items: [] };
      rows.push(row);
    }
    row.items.push(it);
  }
  rows.sort((a, b) => a.y - b.y);
  assert.deepEqual(rows.map((r) => r.items.length), expectedRows, `${label}: visible cards must fill rows without holes`);
  const firstX = rows[0].items[0].x;
  for (const row of rows) {
    row.items.sort((a, b) => a.x - b.x);
    assert.ok(Math.abs(row.items[0].x - firstX) <= 1, `${label}: each row starts at the grid's left edge (no empty lead column)`);
    for (let i = 1; i < row.items.length; i++) {
      const gap = row.items[i].x - row.items[i - 1].right;
      assert.ok(gap >= -1 && gap <= 30, `${label}: gap between visible cards should be the normal grid gap (got ${gap}px)`);
    }
  }
  return rows;
}

test('Edge loads the unpacked extension; service worker responds and fixtures route over https', async (t) => {
  const manifest = await sw.evaluate(() => chrome.runtime.getManifest());
  assert.equal(manifest.manifest_version, 3);
  assert.match(manifest.name, /BiliClean/);
  assert.equal(manifest.version, EXPECTED_VERSION);
  assert.equal(new URL(sw.url()).protocol, 'chrome-extension:');
  assert.ok(popupUrl.startsWith('chrome-extension://'));
  assert.ok(process.platform === 'win32' ? EDGE_PATH.toLowerCase().includes('msedge.exe') : true);
  const { page } = await newTrackedPage(t);
  await goto(page, 'home');
  await waitForCounts(sw, page, { total: 5 }, { timeout: 7000 });
  assert.ok(routeLog.requests.some((u) => u.startsWith('https://')), 'https fixtures were requested');
  assert.deepEqual(routeLog.external, [], 'no external http(s)/ws requests should have been made');
  assert.deepEqual(routeLog.notFound, [], 'no fixture request should 404');
});

test('home: Edge hides 2 ad feed cards + 3 banner placements, keeps nav, cards and live tiles; layout has no gap', async (t) => {
  const { page, tracked } = await newTrackedPage(t);
  await goto(page, 'home');
  const state = await waitForCounts(sw, page, { total: 5, promoVideos: 2, banners: 3, pageAds: 0, courseCards: 0 }, { timeout: 7000 });
  assert.equal(state.flat.enabled, true);
  const tabId = state.tabId;

  for (const unit of HOME_UNITS.banners) {
    assert.equal(await visibleCount(page, `[data-qa-unit="${unit}"]`), 0, `${unit} hidden`);
  }
  assert.equal(await visibleCount(page, '.bili-header__banner'), 0);
  assert.equal(await isShown(page, '.bili-header__bar'), true);
  assert.equal(await isShown(page, '.bili-header__bar .brand-logo'), true);
  assert.equal(await isShown(page, '.bili-header__bar .nav-list a'), true);
  assert.equal(await isShown(page, '.bili-header__search input'), true);
  assert.equal(await visibleCount(page, '.feed-card[data-qa-kind="ad"]'), 0, 'both ad feed cards hidden');
  assert.equal(await visibleCount(page, '.feed-card[data-qa-kind="normal"]'), 8, 'all 8 ordinary feed cards visible');
  for (const id of HOME_UNITS.promoAds) assert.equal(await isShown(page, `#${id}`), false, `${id} hidden`);
  for (const id of ['home-feed-01', 'home-feed-03', 'home-feed-04', 'home-feed-05', 'home-feed-06', 'home-feed-07', 'home-feed-09', 'home-feed-10']) {
    assert.equal(await isShown(page, `#${id}`), true, `${id} ordinary card visible`);
  }
  for (const id of HOME_UNITS.promoSafe) assert.equal(await isShown(page, `#${id} .bili-video-card__info--tit`), true, `${id} keyword title visible`);
  assert.equal(await visibleCount(page, '.bili-live-card'), 4, 'live cards must remain visible (not an ad)');
  assert.equal(await page.evaluate(() => document.querySelectorAll('#home-feed-list > .feed-card').length), 10, 'no feed card removed from DOM');

  // Layout: the banner layer is gone, the nav is compensated to exactly its own height,
  // main content begins directly below the nav, and no visible card row has holes.
  const header = await rectOf(page, '.bili-header');
  const nav = await rectOf(page, '.bili-header__bar');
  const main = await rectOf(page, '#main-content');
  assert.ok(header.height <= 72, `header should collapse to the nav height (got ${header.height})`);
  assert.ok(Math.abs(header.height - nav.height) <= 1, 'header height after collapse equals nav height');
  assert.ok(Math.abs(main.y - header.bottom) <= 1, `main must begin right below header (main.y=${main.y}, header.bottom=${header.bottom})`);
  assert.ok(nav.y >= 0 && nav.bottom <= main.y + 1, 'nav must not overlap the feed');
  const visibleCards = (await boxesOf(page, '#home-feed-list > .feed-card')).filter((b) => b.width > 0 && b.height > 0);
  assert.equal(visibleCards.length, 8);
  assertLayoutGrid(visibleCards, [5, 3], 'home feed');
  const overflowX = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflowX <= 1, `no horizontal overflow after filtering (got ${overflowX}px)`);

  assertClean(tracked, 'home');
  await page.screenshot({ path: path.join(artifacts, 'home-after.png'), fullPage: true });

  // Badge mirroring is optional per the brief; record the observed behaviour.
  let badge = null;
  try {
    badge = await getBadge(sw, tabId);
  } catch {}
  t.diagnostic(`optional badge text for home tab: ${JSON.stringify(badge)}`);
});

test('search: Edge hides 4 ad + 2 cheese-course grid cells with reflow, leaves 6 ordinary cards and keyword titles', async (t) => {
  const { page, tracked } = await newTrackedPage(t);
  await goto(page, 'search');
  const state = await waitForCounts(sw, page, { total: 6, promoVideos: 4, banners: 0, pageAds: 0, courseCards: 2 }, { timeout: 7000 });

  for (const id of SEARCH_AD_IDS) assert.equal(await isShown(page, `#${id}`), false, `ad cell ${id} hidden`);
  for (const id of SEARCH_COURSE_IDS) assert.equal(await isShown(page, `#${id}`), false, `course cell ${id} hidden`);
  for (const id of SEARCH_NORMAL_IDS) {
    assert.equal(await isShown(page, `#${id}`), true, `ordinary cell ${id} visible`);
    assert.equal(await isShown(page, `#${id} .bili-video-card__info--tit`), true, `ordinary title ${id} visible`);
  }
  for (const id of ['search-cell-03', 'search-cell-09', 'search-cell-12']) {
    assert.equal(await isShown(page, `#${id}`), true, `ordinary card with ad keyword in title ${id} stays visible`);
  }
  assert.equal(await visibleCount(page, '#search-video-list > .col_3'), 6, 'exactly six visible grid cells in flow');
  assert.equal(await page.evaluate(() => document.querySelectorAll('#search-video-list > .col_3').length), 12, 'grid cells remain in DOM (no removal)');
  for (const sel of ['#search-video-list .bili-video-card__stats--ad', '.search-input', '.search-tabs']) {
    // The ad icon inside a hidden cell is not visible; search UI is visible.
    const expected = sel.startsWith('#search-video-list') ? 0 : 1;
    const got = await visibleCount(page, sel);
    if (sel === '.search-input') assert.equal(got, 1, 'search input visible');
    else if (sel === '.search-tabs') assert.equal(got, 1, 'search tabs visible');
    else assert.equal(got, expected, 'stats--ad icon inside hidden cells must not be visible');
  }

  const visibleCells = (await boxesOf(page, '#search-video-list > .col_3')).filter((b) => b.width > 0 && b.height > 0);
  assert.equal(visibleCells.length, 6);
  assertLayoutGrid(visibleCells, [5, 1], 'search grid');
  const overflowX = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflowX <= 1, `no horizontal overflow after filtering (got ${overflowX}px)`);
  assertClean(tracked, 'search');
  await page.screenshot({ path: path.join(artifacts, 'search-after.png'), fullPage: true });
});

test('video: Edge hides all 6 page-ad placements incl. nested markers, keeps player/recommendations, no leftover blanks', async (t) => {
  const { page, tracked } = await newTrackedPage(t);
  await goto(page, 'video');
  await waitForCounts(sw, page, { total: 6, promoVideos: 0, banners: 0, pageAds: 6, courseCards: 0 }, { timeout: 7000 });

  for (const sel of [
    '.ad-report', '.strip-ad', '.left-banner', '.right-bottom-banner', '.ad-floor-exp', '.ad-floor-cover',
    '#slide_ad', '.slide-ad-exp', '.slide-gg', '.video-card-ad-small', '.video-page-special-card-small', '.video-page-game-card-small',
  ]) {
    const v = await visibility(page, sel);
    assert.ok(v.total > 0, `fixture has ${sel}`);
    assert.equal(v.visible, 0, `${sel} must be hidden in Edge`);
  }
  for (const unit of VIDEO_PAGE_AD_UNITS) assert.equal(await visibleCount(page, `[data-qa-unit="${unit}"]`), 0, `${unit} hidden`);
  assert.equal(await isShown(page, '#video-title'), true);
  assert.equal(await isShown(page, '.video-desc'), true);
  assert.equal(await isShown(page, '.comment-container'), true);
  assert.equal(await isShown(page, '.video-site-header .nav-list a'), true);
  const player = await rectOf(page, '#bilibili-player');
  assert.ok(player.width > 500 && player.height > 250, `player has a real rendered box (${player.width}x${player.height})`);
  assert.equal(await visibleCount(page, '#related-list .video-page-card-small'), 4, 'all 4 recommendations visible');
  for (const id of VIDEO_NORMAL_RECS) assert.equal(await isShown(page, `#${id}`), true, `${id} visible`);
  assert.equal(await isShown(page, '#video-rec-03'), true, 'cheese link outside search context stays visible');
  assert.equal(await isShown(page, '#video-rec-02'), true, 'ordinary rec with 广告 in title stays visible');

  const toolbar = await rectOf(page, '.video-toolbar');
  const comments = await rectOf(page, '.comment-container');
  assert.ok(comments.y - toolbar.bottom < 70, `no large blank where the left ad slots were (gap ${comments.y - toolbar.bottom}px)`);
  const right = await rectOf(page, '.right-container');
  const firstRec = await rectOf(page, '#video-rec-01');
  assert.ok(firstRec.y - right.y < 6, `right column recommendations move up after hiding promo cards (gap ${firstRec.y - right.y}px)`);
  const overflowX = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflowX <= 1, `no horizontal overflow (got ${overflowX}px)`);
  assertClean(tracked, 'video');
  await page.screenshot({ path: path.join(artifacts, 'video-after.png'), fullPage: true });
});

test('dynamic: ordinary dynamic items stay visible; an explicitly ad-marked embedded card is handled consistently', async (t) => {
  const { page, tracked } = await newTrackedPage(t);
  await goto(page, 'dynamic');
  const { flat } = await waitForPageStatus(sw, page, (f) => f.total === 0 || f.total === 1, { timeout: 7000 });
  for (const id of ['dyn-normal-1', 'dyn-normal-text', 'dyn-normal-2']) {
    assert.equal(await isShown(page, `#${id}`), true, `ordinary dynamic item ${id} visible`);
  }
  assert.equal(await isShown(page, '#dyn-normal-1 .bili-video-card'), true, 'ordinary embedded video visible');
  assert.equal(await isShown(page, '#dyn-normal-text .bili-dyn-item__text'), true, 'ordinary dynamic text with keywords visible');
  const adVisible = await isShown(page, '#dyn-ad-marked .bili-video-card');
  if (adVisible) {
    assert.equal(flat.total, 0, 'if the dynamic ad is left untouched (conservative), it must not be counted');
    t.diagnostic('dynamic marked ad card: left visible (conservative allowed)');
  } else {
    assert.equal(flat.total, 1);
    assert.equal(flat.promoVideos, 1);
    t.diagnostic('dynamic marked ad card: hidden and counted as promoVideos');
  }
  assertClean(tracked, 'dynamic');
});

test('unknown layout fails open; non-Bilibili page is untouched and content script is not injected', async (t) => {
  const { page, tracked } = await newTrackedPage(t);
  await goto(page, 'unknown');
  const state = await waitForCounts(sw, page, { total: 0, promoVideos: 0, banners: 0, pageAds: 0, courseCards: 0 }, { timeout: 7000 });
  for (const id of ['unknown-card-1', 'unknown-card-2', 'unknown-card-3']) assert.equal(await isShown(page, `#${id}`), true, `${id} visible`);
  assert.equal(await isShown(page, '.new-style-carousel'), true);
  assert.equal(await visibleCount(page, '#unknown-card-1 a'), 1);
  assertClean(tracked, 'unknown');

  const safePage = (await newTrackedPage(t)).page;
  const safeTracked = trackPage(safePage);
  await safePage.goto('https://example.com/', { waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 400));
  for (const id of ['safe-ad-report', 'safe-recommended-swipe', 'safe-video-card']) assert.equal(await isShown(safePage, `#${id}`), true, `${id} untouched off-site`);
  assert.equal(await visibleCount(safePage, '.feed-card'), 1, 'mirrored feed ad structure untouched off-site');
  assertClean(safeTracked, 'example.com');
  const safeTabId = await getPageTabId(sw, safePage);
  const safeStatus = await getStatus(sw, safeTabId);
  assert.ok(safeStatus && safeStatus.__error, 'tabs.sendMessage must fail on a non-Bilibili page (no content script)');
});

test('direct chrome.storage.sync change (storage.onChanged path, no popup message) applies live in Edge', async (t) => {
  const { page, tracked } = await newTrackedPage(t);
  await goto(page, 'home');
  const { tabId } = await waitForCounts(sw, page, { total: 5 }, { timeout: 7000 });
  await setStorageSettings(sw, settingsWith({ promoVideos: false }));
  await waitForCounts(sw, page, { total: 3, promoVideos: 0, banners: 3 }, { timeout: 7000 });
  assert.equal(await isShown(page, '#home-feed-02'), true, 'promo card restored by storage change');
  assert.equal(await isShown(page, '#home-feed-08'), true);
  assert.equal(await isShown(page, '.bili-header__banner'), false, 'banners remain hidden');
  let res = await getStatus(sw, tabId);
  assert.equal(res.status.enabled, true);
  assert.deepEqual(res.status.counts, { total: 3, byCategory: { promoVideos: 0, banners: 3, pageAds: 0, courseCards: 0 } });
  await setStorageSettings(sw, { ...DEFAULT_SETTINGS });
  await waitForCounts(sw, page, { total: 5, promoVideos: 2, banners: 3 }, { timeout: 7000 });
  assert.equal(await isShown(page, '#home-feed-02'), false);
  assertClean(tracked, 'storage.onChanged');
});

test('SPA in Edge: pushState -> video, popstate -> home, replaceState, delayed insertion and Vue-style rerender keep counts right', async (t) => {
  const { page, tracked } = await newTrackedPage(t);
  await goto(page, 'home');
  await waitForCounts(sw, page, { total: 5 }, { timeout: 7000 });

  const videoApp = new JSDOM(fixtureHtml('video')).window.document.getElementById('app').innerHTML;
  const homeApp = new JSDOM(fixtureHtml('home')).window.document.getElementById('app').innerHTML;
  await page.evaluate((html) => {
    document.getElementById('app').innerHTML = html;
    history.pushState({ qa: 'video' }, '', '/video/BV1Qa4y1q7Qa?spm_id_from=333.1007');
  }, videoApp);
  await waitForCounts(sw, page, { total: 6, pageAds: 6, banners: 0, promoVideos: 0 }, { timeout: 7000 });
  assert.equal(await isShown(page, '#slide_ad'), false, 'video ad hidden after pushState');
  assert.equal(await isShown(page, '#bilibili-player'), true);
  assert.equal(await page.evaluate(() => location.pathname), '/video/BV1Qa4y1q7Qa');

  await page.evaluate((html) => {
    window.addEventListener('popstate', () => { document.getElementById('app').innerHTML = html; }, { once: true });
    history.back();
  }, homeApp);
  await waitForCounts(sw, page, { total: 5, banners: 3, promoVideos: 2 }, { timeout: 7000 });
  assert.equal(await page.evaluate(() => location.pathname), '/');
  assert.equal(await isShown(page, '.bili-header__banner'), false, 'banner hidden again after popstate render');
  assert.equal(await isShown(page, '#home-feed-02'), false);
  assert.equal(await isShown(page, '#bilibili-player'), false, 'old view is gone');

  await page.evaluate((html) => {
    document.getElementById('app').innerHTML = html;
    history.replaceState({ qa: 'video2' }, '', '/video/BV1Qa4y1q7Qa?from=replaceState');
  }, videoApp);
  await waitForCounts(sw, page, { total: 6, pageAds: 6 }, { timeout: 7000 });
  assert.equal(await isShown(page, '.video-page-game-card-small'), false);
  assert.equal(await isShown(page, '#bilibili-player'), true);

  // Search page: delayed ad cell insertion / removal and full grid rerender.
  await goto(page, 'search');
  await waitForCounts(sw, page, { total: 6, promoVideos: 4, courseCards: 2 }, { timeout: 7000 });
  const adCellHtml = new JSDOM(fixtureHtml('search')).window.document.getElementById('search-cell-02').outerHTML;
  await page.evaluate((html) => {
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    const cell = tpl.content.firstElementChild;
    cell.id = 'qa-e2e-delayed-ad';
    document.getElementById('search-video-list').appendChild(cell);
  }, adCellHtml);
  await waitForCounts(sw, page, { total: 7, promoVideos: 5, courseCards: 2 }, { timeout: 7000 });
  assert.equal(await isShown(page, '#qa-e2e-delayed-ad'), false, 'delayed ad must be hidden in Edge');
  await page.evaluate(() => document.getElementById('qa-e2e-delayed-ad')?.remove());
  await waitForCounts(sw, page, { total: 6, promoVideos: 4, courseCards: 2 }, { timeout: 7000 });

  // Vue-style full rerender of the feed grid (fresh unfiltered nodes).
  const cleanGrid = new JSDOM(fixtureHtml('search')).window.document.getElementById('search-video-list').outerHTML;
  await page.evaluate((html) => {
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    document.getElementById('search-video-list').replaceWith(tpl.content.firstElementChild);
  }, cleanGrid);
  await waitForCounts(sw, page, { total: 6, promoVideos: 4, banners: 0, pageAds: 0, courseCards: 2 }, { timeout: 7000 });
  assert.equal(await visibleCount(page, '#search-video-list > .col_3'), 6);
  assert.equal(await isShown(page, '#search-video-list #search-cell-02'), false);
  assert.equal(await isShown(page, '#search-video-list #search-cell-06'), true);

  assertClean(tracked, 'spa');
});
