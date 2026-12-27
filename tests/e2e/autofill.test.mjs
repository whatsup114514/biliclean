// v1.0.2 acceptance: first-screen auto-fill.
//
// User need: with the extension on, the unlogged home feed initially shows only
// 6 normal videos after the 2 promoted slots are hidden; the first screen should
// show 4 columns x 2 rows = 8 without the user scrolling.  Target = visible
// columns x 2 (5 columns -> 10).  The fixtures model Bilibili's real loader:
// a page scroll listener appends the next batch only when the direct-child
// `.container.is-version8 > .load-more-anchor` intersects the viewport at the
// time of a scroll event.  At scrollY=0 the anchor is below an 800px viewport,
// so nothing loads unless the extension drives it without scrolling the page.
import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import AdmZip from 'adm-zip';
import {
  launchBiliClean,
  installFixtureRoutes,
  getServiceWorker,
  trackPage,
  setStorageSettings,
  removeDirWithRetry,
  getPageTabId,
  getStatus,
} from '../helpers/e2e-harness.mjs';
import { DEFAULT_SETTINGS, settingsWith, WORKSPACE } from '../helpers/extension-files.mjs';

const BASELINE_ZIP = path.join(WORKSPACE, 'tests', 'fixtures', 'baselines', 'BiliClean-v1.0.1.zip');
const BASELINE_SHA256 = '0a63bf7e811c314ee2e49c55aa14929b04239df06aeb48cb543535b7af351b0e';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let launch;
let context;
let sw;

before(async () => {
  launch = await launchBiliClean();
  context = launch.context;
  await installFixtureRoutes(context);
  sw = await getServiceWorker(context);
});

after(async () => {
  await launch?.close();
});

beforeEach(async () => {
  await setStorageSettings(sw, { ...DEFAULT_SETTINGS });
});

function autofillUrl({ variant = '4col', mode = null, notHome = false } = {}) {
  const q = new URLSearchParams({ 'qa-autofill': variant });
  if (mode) q.set('qa-mode', mode);
  return notHome
    ? `https://www.bilibili.com/qa-autofill-not-home.html?${q}`
    : `https://www.bilibili.com/?${q}`;
}

async function openAutofill(t, { width = 1280, variant = '4col', mode = null, notHome = false } = {}) {
  const page = await context.newPage();
  t.after(async () => {
    try {
      await page.close();
    } catch {}
  });
  const tracked = trackPage(page);
  await page.setViewportSize({ width, height: 800 });
  const url = autofillUrl({ variant, mode, notHome });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__qaFeed && typeof window.__qaFeed.visibleCardCount === 'function', null, { timeout: 3000 });
  return { page, tracked, url };
}

async function state(page) {
  return await page.evaluate(() => {
    const f = window.__qaFeed;
    return {
      visible: f.visibleCardCount(),
      ids: f.visibleCardIds(),
      anchor: f.anchorInfo(),
      anchorExists: !!document.querySelector('#layout-grid > .load-more-anchor'),
      grid: f.gridInfo(),
      scrollEvents: f.scrollEvents,
      loadRequests: f.loadRequests,
      batches: f.batches.map((b) => ({ ...b, kinds: b.kinds.slice() })),
      scrollY: window.scrollY,
      maxScrollY: f.maxScrollY,
      generation: f.generation,
      resets: f.resets,
      pageErrors: f.errors.slice()
    };
  });
}

async function waitVisible(page, expected, timeout = 2500) {
  await page.waitForFunction((n) => window.__qaFeed.visibleCardCount() === n, expected, { timeout });
}

async function waitAtLeast(page, min, timeout = 9000) {
  await page.waitForFunction((n) => window.__qaFeed.visibleCardCount() >= n, min, { timeout });
}

async function waitAnchorRestored(page, timeout = 3500) {
  await page.waitForFunction(() => {
    const a = window.__qaFeed.anchorInfo();
    if (!a) return true;
    return a.position === 'static' && a.transform === 'none' && (!a.style || a.style.trim() === '') && !a.inViewport;
  }, null, { timeout });
}

function assertClean(tracked, s, label) {
  assert.deepEqual(tracked.errors, [], `${label}: pageerror events`);
  assert.deepEqual(tracked.consoleErrors, [], `${label}: console.error output`);
  assert.deepEqual(s.pageErrors, [], `${label}: fixture page errors`);
}

async function extensionStatus(page) {
  const tabId = await getPageTabId(sw, page);
  const res = await getStatus(sw, tabId);
  assert.ok(res && res.ok === true && res.status, `extension status unavailable: ${JSON.stringify(res)}`);
  return res.status;
}

// After the target has been reached: everything must stay frozen (no further
// batch, no further scroll event).  We sample after giving the extension time
// to restore its anchor style, then wait another 2.5s.
async function assertQuiescentAfterFill(page, { visible, batches, label }) {
  await sleep(350);
  const a = await state(page);
  await sleep(2500);
  const b = await state(page);
  assert.equal(b.visible, visible, `${label}: visible card count must stay at the target (${a.visible} -> ${b.visible})`);
  assert.equal(b.batches.length, batches, `${label}: batch count must not grow after target reached (${a.batches.length} -> ${b.batches.length})`);
  assert.equal(b.scrollEvents, a.scrollEvents, `${label}: no more scroll events after the attempt has stopped (${a.scrollEvents} -> ${b.scrollEvents})`);
  assert.deepEqual(b.batches, a.batches, `${label}: batch metadata changed after target was reached`);
  assert.equal(b.scrollY, 0, `${label}: user scrollY must remain 0`);
  assert.equal(b.maxScrollY, 0, `${label}: page must never have been scrolled, even transiently`);
  if (b.anchor) {
    assert.equal(b.anchor.position, 'static', `${label}: anchor position restored`);
    assert.equal(b.anchor.transform, 'none', `${label}: anchor transform restored`);
    assert.equal((b.anchor.style || '').trim(), '', `${label}: anchor inline style must be empty at rest, got ${JSON.stringify(b.anchor.style)}`);
    assert.equal(b.anchor.inViewport, false, `${label}: anchor must be below the fold again`);
  }
  return b;
}

test('v1.0.2 autofill @1280 (4 columns): 6 visible normal cards auto-fill to 8 without scrolling; stop at target; anchor restored', async (t) => {
  const { page, tracked } = await openAutofill(t, { width: 1280, variant: '4col' });
  await waitVisible(page, 6);
  const initial = await state(page);
  assert.equal(initial.grid.columns.split(' ').length, 4, `expected 4 grid columns, got ${initial.grid.columns}`);
  assert.deepEqual(initial.ids, ['normal-01', 'normal-02', 'normal-03', 'normal-04', 'normal-05', 'normal-06']);
  assert.equal(initial.grid.childCount, 10, 'SSR: swipe + 8 cards + anchor');
  assert.equal(initial.batches.length, 0, 'nothing loaded at scrollY=0 before the extension acts');
  assert.equal(initial.scrollEvents, 0);
  assert.equal(initial.scrollY, 0);
  assert.equal(initial.anchor.position, 'static');
  assert.equal(initial.anchor.inViewport, false, 'anchor starts below the 800px fold');
  assert.ok(initial.anchor.top > 800, `anchor top ${initial.anchor.top} should be below 800`);
  assert.equal(initial.anchor.style, null, 'fixture anchor starts with no inline style');

  // Polling only the page's own DOM/counters — never chrome.runtime/tabs
  // messages, which would force an extra content-script scan.
  await waitAtLeast(page, 8, 9000);
  await waitAnchorRestored(page);
  const after = await state(page);
  assert.equal(after.grid.columns.split(' ').length, 4);
  assert.equal(after.visible, 8, 'must end exactly at 4 columns x 2 rows');
  assert.deepEqual(after.ids, ['normal-01', 'normal-02', 'normal-03', 'normal-04', 'normal-05', 'normal-06', 'g0-b1-c1', 'g0-b1-c2']);
  assert.equal(after.batches.length, 1, 'exactly one batch (2 normal + 1 ad) should be loaded');
  assert.deepEqual(after.batches[0].kinds, ['normal', 'normal', 'ad']);
  assert.equal(after.batches[0].count, 3);
  assert.equal(after.grid.childCount, 13, '3 new cards inserted before the anchor');
  assert.ok(after.scrollEvents >= 1 && after.scrollEvents <= 6, `scroll attempts should be bounded, got ${after.scrollEvents}`);
  assert.equal(after.loadRequests, 1, 'the fixture loader should answer exactly one scroll request');
  assert.equal(after.scrollY, 0);
  assert.equal(after.maxScrollY, 0);
  assert.equal(after.anchor.position, 'static');
  assert.equal(after.anchor.transform, 'none');
  assert.equal((after.anchor.style || '').trim(), '');
  assert.equal(after.anchor.inViewport, false);
  assert.ok(after.anchor.top >= 1100, `anchor should be in normal flow below 2 rows (top=${after.anchor.top})`);

  const stable = await assertQuiescentAfterFill(page, { visible: 8, batches: 1, label: '@1280' });
  // The newly appended card includes one ad-marked card: it must be hidden and
  // counted once, without double counting the pre-existing two ads or banner.
  const st = await extensionStatus(page);
  assert.deepEqual(st.counts, { total: 4, byCategory: { promoVideos: 3, banners: 1, pageAds: 0, courseCards: 0 } }, '@1280: hidden-count after auto-fill');
  await sleep(300);
  const still = await state(page);
  assert.equal(still.visible, 8, 'reading status must not trigger another batch');
  assert.equal(still.batches.length, 1);
  assertClean(tracked, stable, '@1280 autofill');
  await page.screenshot({ path: path.join(WORKSPACE, 'tests', 'artifacts', 'e2e', 'autofill-4col-after.png') });
});

test('v1.0.2 autofill @1440 (5 columns): 8 visible normal cards auto-fill to 10 (5x2); stop at target', async (t) => {
  const { page, tracked } = await openAutofill(t, { width: 1440, variant: '5col' });
  await waitVisible(page, 8);
  const initial = await state(page);
  assert.equal(initial.grid.columns.split(' ').length, 5, `expected 5 grid columns, got ${initial.grid.columns}`);
  assert.equal(initial.grid.childCount, 12, 'SSR: swipe + 10 cards + anchor');
  assert.equal(initial.batches.length, 0);
  assert.equal(initial.anchor.inViewport, false);
  assert.equal(initial.scrollY, 0);

  await waitAtLeast(page, 10, 9000);
  await waitAnchorRestored(page);
  const after = await state(page);
  assert.equal(after.visible, 10, '5 columns x 2 rows = 10 target');
  assert.equal(after.batches.length, 1);
  assert.equal(after.grid.childCount, 15);
  assert.ok(after.ids.includes('g0-b1-c1') && after.ids.includes('g0-b1-c2'));
  assert.equal(after.scrollY, 0);
  assert.equal(after.maxScrollY, 0);
  assert.ok(after.scrollEvents >= 1 && after.scrollEvents <= 6);
  const stable = await assertQuiescentAfterFill(page, { visible: 10, batches: 1, label: '@1440' });
  const st = await extensionStatus(page);
  assert.deepEqual(st.counts, { total: 4, byCategory: { promoVideos: 3, banners: 1, pageAds: 0, courseCards: 0 } }, '@1440: hidden-count after auto-fill');
  await sleep(300);
  const still = await state(page);
  assert.equal(still.visible, 10);
  assert.equal(still.batches.length, 1);
  assertClean(tracked, stable, '@1440 autofill');
  await page.screenshot({ path: path.join(WORKSPACE, 'tests', 'artifacts', 'e2e', 'autofill-5col-after.png') });
});

test('v1.0.2 autofill: already showing >= target (promoVideos off => 8 visible) does not load; turning promoVideos on leaves 6 and fills to 8', async (t) => {
  await setStorageSettings(sw, settingsWith({ promoVideos: false }));
  const { page, tracked } = await openAutofill(t, { width: 1280, variant: '4col' });
  await waitVisible(page, 8);
  // swipe hidden (banners on) but the 2 ad-marked cards stay visible => 8 visible >= target
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.recommended-swipe')).display === 'none', null, { timeout: 2500 });
  await sleep(1800);
  let s = await state(page);
  assert.equal(s.visible, 8);
  assert.equal(s.batches.length, 0, 'no preload when the first screen already has 8 visible cards');
  assert.equal(s.scrollEvents, 0);
  assert.equal(s.loadRequests, 0);

  await setStorageSettings(sw, { ...DEFAULT_SETTINGS });
  await waitVisible(page, 6, 2500);
  await waitAtLeast(page, 8, 9000);
  await waitAnchorRestored(page);
  s = await state(page);
  assert.equal(s.visible, 8);
  assert.equal(s.batches.length, 1);
  assert.equal(s.scrollY, 0);
  assertClean(tracked, await assertQuiescentAfterFill(page, { visible: 8, batches: 1, label: 'promoVideos re-enabled' }), 'promoVideos toggle');
});

test('v1.0.2 autofill: banners OFF (carousel visible) does not fill; banners ON fills from 6 to 8', async (t) => {
  await setStorageSettings(sw, settingsWith({ banners: false }));
  const { page, tracked } = await openAutofill(t, { width: 1280, variant: '4col' });
  await waitVisible(page, 6);
  await sleep(1800);
  let s = await state(page);
  assert.equal(s.visible, 6);
  assert.equal(s.batches.length, 0, 'banners off must disable auto-fill even though only 6 normal cards are visible');
  assert.equal(s.scrollEvents, 0);
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.recommended-swipe')).display !== 'none'), true, 'carousel visible means banners off');

  await setStorageSettings(sw, { ...DEFAULT_SETTINGS });
  await waitAtLeast(page, 8, 9000);
  await waitAnchorRestored(page);
  s = await state(page);
  assert.equal(s.visible, 8);
  assert.equal(s.batches.length, 1);
  assert.equal(s.grid.feedFixed, true);
  assertClean(tracked, await assertQuiescentAfterFill(page, { visible: 8, batches: 1, label: 'banners re-enabled' }), 'banners toggle');
});

test('v1.0.2 autofill: master switch OFF never fills even when fewer than 8 cards are visible; master ON then fills', async (t) => {
  // short-4col fixture has only 6 normal cards and no ads, so "master off" really
  // is below the target (an implementation that forgets the enabled gate would
  // preload here).  With master on the same 6 visible cards must be filled.
  await setStorageSettings(sw, settingsWith({ enabled: false }));
  const { page, tracked } = await openAutofill(t, { width: 1280, variant: 'short4col' });
  await waitVisible(page, 6);
  await sleep(2000);
  let s = await state(page);
  assert.equal(s.visible, 6);
  assert.equal(s.batches.length, 0, 'master off must not preload');
  assert.equal(s.scrollEvents, 0);

  await setStorageSettings(sw, { ...DEFAULT_SETTINGS });
  await waitAtLeast(page, 8, 9000);
  await waitAnchorRestored(page);
  s = await state(page);
  assert.equal(s.visible, 8);
  assert.equal(s.batches.length, 1);
  assert.equal(s.scrollY, 0);
  assertClean(tracked, await assertQuiescentAfterFill(page, { visible: 8, batches: 1, label: 'master re-enabled' }), 'master toggle');
});

test('v1.0.2 autofill: a non-home path with the same home-like DOM does not fill', async (t) => {
  const { page, tracked } = await openAutofill(t, { width: 1280, variant: '4col', notHome: true });
  await waitVisible(page, 6);
  assert.equal(new URL(page.url()).pathname, '/qa-autofill-not-home.html');
  await sleep(2300);
  const s = await state(page);
  assert.equal(s.visible, 6, 'non-home path must not auto-fill');
  assert.equal(s.batches.length, 0);
  assert.equal(s.scrollEvents, 0);
  assert.equal(s.grid.columns.split(' ').length, 4);
  assertClean(tracked, s, 'non-home path');
});

test('v1.0.2 autofill: leaving home via pushState disables auto-fill; navigating back home re-enables it', async (t) => {
  // Start with banners off so nothing fills while we are still on the home URL.
  await setStorageSettings(sw, settingsWith({ banners: false }));
  const { page, tracked } = await openAutofill(t, { width: 1280, variant: '4col' });
  await waitVisible(page, 6);
  await sleep(1200);
  let s = await state(page);
  assert.equal(s.batches.length, 0);

  await page.evaluate(() => history.pushState({ qa: 'video' }, '', '/video/BV1Qa4y1q7Qa'));
  await page.waitForTimeout(250);
  await setStorageSettings(sw, { ...DEFAULT_SETTINGS }); // banners on => swipe hidden, 6 visible
  await sleep(2000);
  s = await state(page);
  assert.equal(new URL(page.url()).pathname, '/video/BV1Qa4y1q7Qa');
  assert.equal(s.visible, 6, 'same DOM/6 visible cards but path is not home => must not fill');
  assert.equal(s.batches.length, 0);
  assert.equal(s.scrollEvents, 0);

  await page.evaluate(() => history.back());
  await page.waitForFunction(() => location.pathname === '/', null, { timeout: 3000 });
  await waitAtLeast(page, 8, 9000);
  await waitAnchorRestored(page);
  s = await state(page);
  assert.equal(s.visible, 8);
  assert.equal(s.batches.length, 1);
  assert.equal(s.scrollY, 0);
  assertClean(tracked, await assertQuiescentAfterFill(page, { visible: 8, batches: 1, label: 'returned home' }), 'SPA route');
});

test('v1.0.2 autofill: without a load-more anchor there is no endless scrolling/timer; page stays at 6 with no errors', async (t) => {
  const { page, tracked } = await openAutofill(t, { width: 1280, variant: '4col', mode: 'noanchor' });
  await waitVisible(page, 6);
  assert.equal((await state(page)).anchorExists, false);
  await sleep(3600); // builder's no-anchor exhaustion is ~2.7s; give extra margin
  let s = await state(page);
  assert.equal(s.visible, 6);
  assert.equal(s.anchorExists, false);
  assert.equal(s.batches.length, 0);
  assert.equal(s.scrollEvents, 0, 'no anchor => no scroll events should be fired');
  await sleep(2200);
  const later = await state(page);
  assert.equal(later.batches.length, 0);
  assert.equal(later.scrollEvents, s.scrollEvents, 'must be quiet after exhausted');
  assert.equal(later.visible, 6);
  assert.equal(later.scrollY, 0);
  assertClean(tracked, later, 'no anchor');
});

test('v1.0.2 autofill: if the loader never appends, retries are bounded (<=6 scroll events) and then cooldown stops; anchor is restored', async (t) => {
  const { page, tracked } = await openAutofill(t, { width: 1280, variant: '4col', mode: 'stall' });
  await waitVisible(page, 6);

  // Wait until no scroll event has happened for a full quiet window (the
  // builder's attempt gaps are 800ms and 1200ms, so 2000ms means exhausted).
  const start = Date.now();
  let last = -1;
  let changedAt = Date.now();
  while (Date.now() - start < 16000) {
    const count = await page.evaluate(() => window.__qaFeed.scrollEvents);
    if (count !== last) {
      last = count;
      changedAt = Date.now();
    }
    if (last >= 0 && Date.now() - changedAt >= 2000) break;
    await sleep(100);
  }
  assert.ok(last >= 1, 'stall fixture should still trigger at least one attempt while the anchor exists');
  assert.ok(last <= 6, `at most 3 attempts x 2 scroll events = 6 scroll events, got ${last}`);
  const s = await state(page);
  assert.equal(s.visible, 6, 'stall mode never appends; visible stays 6');
  assert.equal(s.batches.length, 0);
  assert.equal(s.anchor.position, 'static', 'anchor style restored after giving up');
  assert.equal(s.anchor.transform, 'none');
  assert.equal((s.anchor.style || '').trim(), '');
  assert.equal(s.anchor.inViewport, false);
  assert.equal(s.scrollY, 0);

  await sleep(2500);
  const later = await state(page);
  assert.equal(later.scrollEvents, last, 'no further scroll events after cooldown/exhausted');
  assert.equal(later.batches.length, 0);
  assert.equal(later.visible, 6);
  assert.equal(later.scrollY, 0);
  assertClean(tracked, later, 'stall');
});

test('v1.0.2 autofill: 换一换 / feed re-render that resets to 6 visible triggers another fill, then stops again', async (t) => {
  const { page, tracked } = await openAutofill(t, { width: 1280, variant: '4col' });
  await waitAtLeast(page, 8, 9000);
  await waitAnchorRestored(page);
  let s = await state(page);
  assert.equal(s.batches.length, 1);

  await page.click('#qa-refresh-feed');
  await page.waitForFunction(() => window.__qaFeed.generation === 1, null, { timeout: 3000 });
  // New nodes: the initial 8 slots return (ads briefly visible until the content
  // script's rescan); the auto-fill must kick in again and reach 8 once more.
  await page.waitForFunction(() => window.__qaFeed.generation === 1 && window.__qaFeed.batches.length === 2 && window.__qaFeed.visibleCardCount() === 8, null, { timeout: 9000 });
  await waitAnchorRestored(page);
  s = await state(page);
  assert.equal(s.resets, 1);
  assert.equal(s.visible, 8);
  assert.equal(s.batches.length, 2);
  assert.equal(s.batches[1].generation, 1);
  assert.equal(s.batches[1].count, 3);
  assert.equal(s.scrollY, 0);
  assert.equal(s.maxScrollY, 0);
  assert.equal(s.grid.childCount, 13);
  assertClean(tracked, await assertQuiescentAfterFill(page, { visible: 8, batches: 2, label: '换一换 refill' }), 'refresh feed');
});

test('regression proof: the v1.0.1 baseline stays at 6 visible cards (does not auto-fill); the same fixture loads normally once its anchor is brought into view and scrolled', async () => {
  assert.ok(fs.existsSync(BASELINE_ZIP), 'v1.0.1 known-bad baseline zip must exist under tests/fixtures/baselines');
  const sha = crypto.createHash('sha256').update(fs.readFileSync(BASELINE_ZIP)).digest('hex');
  assert.equal(sha, BASELINE_SHA256, 'baseline must be the exact v1.0.1 delivery zip');
  const baselineManifest = JSON.parse(new AdmZip(BASELINE_ZIP).getEntry('manifest.json').getData().toString('utf8'));
  assert.equal(baselineManifest.version, '1.0.1');

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'biliclean-v101-autofill-'));
  let oldLaunch = null;
  try {
    new AdmZip(BASELINE_ZIP).extractAllTo(temp, true);
    oldLaunch = await launchBiliClean({ extensionDir: temp });
    await installFixtureRoutes(oldLaunch.context);
    const oldSw = await getServiceWorker(oldLaunch.context);
    const page = await oldLaunch.context.newPage();
    try {
      const tracked = trackPage(page);
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto('https://www.bilibili.com/?qa-autofill=4col', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__qaFeed && window.__qaFeed.visibleCardCount() === 6, null, { timeout: 3000 });
      // Even without any scroll, the v1.0.1 content script hides the 2 ads and
      // the carousel; v1.0.1 has no auto-fill → still 6 after waiting.
      await page.waitForTimeout(2600);
      let s = await state(page);
      assert.equal(s.visible, 6, 'v1.0.1 must fail the new acceptance: 6 visible cards, no auto-fill');
      assert.equal(s.batches.length, 0);
      assert.equal(s.scrollEvents, 0);
      assert.equal(s.scrollY, 0);
      assert.equal(s.anchor.inViewport, false);

      // Prove the fixture itself is a working Bilibili-like lazy loader: put
      // the anchor into the viewport with a relative transform + scroll event.
      await page.evaluate(() => {
        const a = document.querySelector('#layout-grid > .load-more-anchor');
        a.style.position = 'relative';
        a.style.transform = 'translateY(-600px)';
        window.dispatchEvent(new Event('scroll'));
      });
      await page.waitForFunction(() => window.__qaFeed.visibleCardCount() === 8, null, { timeout: 3000 });
      s = await state(page);
      assert.equal(s.visible, 8);
      assert.equal(s.batches.length, 1);
      assert.equal(s.scrollY, 0, 'even the fixture loader itself never scrolls the page');
      assert.equal(s.grid.childCount, 13);
      assertClean(tracked, s, 'v1.0.1 baseline');
      // Clean up the manual inline style.
      await page.evaluate(() => document.querySelector('#layout-grid > .load-more-anchor').removeAttribute('style'));
    } finally {
      await page.close().catch(() => {});
    }
  } finally {
    if (oldLaunch) await oldLaunch.close();
    await removeDirWithRetry(temp);
  }
});
