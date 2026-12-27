// v1.0.4 acceptance: live recommendation cards mixed into the homepage feed.
//
// Real DOM captured from the public unlogged home page (scratch/inline-live-found.json):
//   .container.is-version8 > .bili-feed-card
//     > .bili-live-card.is-rcmd.enable-no-interest
//         > .bili-live-card__wrap
//             > .bili-live-card__image--link[href*="live.bilibili.com"]
//             > .bili-live-card__info--living__text "直播中"
//             > .bili-live-card__info--tit / .v-inline-live-player
// It has no .bili-video-card at all and is different from the existing standalone
// "正在直播" section (.bili-live-card without .is-rcmd). v1.0.3 did not match it:
// the outer .bili-feed-card stayed visible. v1.0.4 adds the structural, scoped
// FEED_LIVE_SELECTOR and hides the whole wrapper as promoVideos (one count).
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

const BASELINE_ZIP = path.join(WORKSPACE, 'tests', 'fixtures', 'baselines', 'BiliClean-v1.0.3.zip');
const BASELINE_SHA256 = '7313cbf2fe0324d0dd6ef14ab665d0e29ea97ab3b9a2405709f3441b1505c01c';
const PURE_URL = 'https://www.bilibili.com/?qa-inline-live=1';
const SYNERGY_URL = 'https://www.bilibili.com/?qa-autofill=inline-live';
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

async function openPure(t) {
  const page = await context.newPage();
  t.after(async () => { try { await page.close(); } catch {} });
  const tracked = trackPage(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(PURE_URL, { waitUntil: 'load' });
  return { page, tracked };
}

async function openSynergy(t) {
  const page = await context.newPage();
  t.after(async () => { try { await page.close(); } catch {} });
  const tracked = trackPage(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(SYNERGY_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__qaFeed && typeof window.__qaFeed.visibleCardCount === 'function', null, { timeout: 3000 });
  return { page, tracked };
}

async function waitInlineHidden(page) {
  await page.waitForFunction(() => {
    const a = document.querySelector('#inline-live-wrap-1');
    const b = document.querySelector('#inline-live-wrap-2');
    return a && b && getComputedStyle(a).display === 'none' && getComputedStyle(b).display === 'none';
  }, null, { timeout: 3500 });
  await sleep(120);
}

async function waitInlineVisible(page) {
  await page.waitForFunction(() => {
    const a = document.querySelector('#inline-live-wrap-1');
    const b = document.querySelector('#inline-live-wrap-2');
    if (!a || !b) return false;
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    return getComputedStyle(a).display !== 'none' && getComputedStyle(b).display !== 'none' && ra.width > 0 && ra.height > 0 && rb.width > 0 && rb.height > 0;
  }, null, { timeout: 3500 });
  await sleep(120);
}

async function readPure(page) {
  return await page.evaluate(() => {
    const info = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return { exists: false, visible: false };
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return {
        exists: true,
        display: cs.display,
        visibility: cs.visibility,
        width: Math.round(r.width),
        height: Math.round(r.height),
        x: Math.round(r.x),
        y: Math.round(r.y),
        visible: cs.display !== 'none' && cs.visibility !== 'hidden' && cs.visibility !== 'collapse' && r.width > 0 && r.height > 0,
        attr: el.getAttribute('data-biliclean-hidden')
      };
    };
    const wr = (n) => {
      const w = document.querySelector('#inline-live-wrap-' + n);
      const live = document.querySelector('#inline-live-' + n);
      return {
        wrapper: info('#inline-live-wrap-' + n),
        live: info('#inline-live-' + n),
        inDom: !!w && !!live && live.parentElement === w,
        innerHiddenAttrs: w ? w.querySelectorAll('[data-biliclean-hidden]').length : -1,
        innerVideoCards: live ? live.querySelectorAll('.bili-video-card').length : -1,
        title: live ? (live.querySelector('.bili-live-card__info--tit')?.textContent || '').trim() : ''
      };
    };
    const guardIds = ['normal-direct-01', 'normal-feed-wrap-1', 'normal-wrapped-01', 'normal-live-text', 'nonrcmd-live-wrap', 'nonrcmd-live-in-grid', 'live-standalone-1'];
    const guards = {};
    for (const id of guardIds) guards[id] = info('#' + id);
    const textGuard = document.querySelector('#normal-live-text');
    return {
      hiddenRoots: [...document.querySelectorAll('[data-biliclean-hidden]')].map((e) => ({
        id: e.id, cls: String(e.className), category: e.getAttribute('data-biliclean-hidden')
      })),
      gridChildren: document.querySelector('#layout-grid')?.children.length,
      feedCards: document.querySelectorAll('#layout-grid > .bili-feed-card').length,
      wrappers: [wr(1), wr(2)],
      guards,
      textGuardTitle: (textGuard?.querySelector('.bili-video-card__info--tit')?.textContent || '').trim(),
      textGuardLiveHref: textGuard?.querySelector('a[href*="live.bilibili.com"]')?.getAttribute('href') || '',
      standaloneLiving: (document.querySelector('#live-standalone-1 .bili-live-card__info--living__text')?.textContent || '').trim(),
      standaloneHref: document.querySelector('#live-standalone-1 a[href*="live.bilibili.com"]')?.getAttribute('href') || ''
    };
  });
}

async function readFeed(page) {
  return await page.evaluate(() => {
    const f = window.__qaFeed;
    const info = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return { exists: false, visible: false };
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return { exists: true, display: cs.display, width: Math.round(r.width), height: Math.round(r.height), visible: cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0, attr: el.getAttribute('data-biliclean-hidden') };
    };
    return {
      visible: f.visibleCardCount(),
      ids: f.visibleCardIds(),
      batches: f.batches.map((b) => ({ ...b, kinds: b.kinds.slice() })),
      scrollEvents: f.scrollEvents,
      loadRequests: f.loadRequests,
      scrollY: window.scrollY,
      maxScrollY: f.maxScrollY,
      generation: f.generation,
      resets: f.resets,
      anchor: f.anchorInfo(),
      anchorExists: !!document.querySelector('#layout-grid > .load-more-anchor'),
      grid: f.gridInfo(),
      hiddenRoots: [...document.querySelectorAll('[data-biliclean-hidden]')].map((e) => ({ id: e.id, cls: String(e.className), category: e.getAttribute('data-biliclean-hidden') })),
      liveWrap: info('#autofill-live-wrap-1'),
      liveInner: info('#autofill-live-1'),
      liveInnerAttrs: document.querySelectorAll('#autofill-live-wrap-1 [data-biliclean-hidden]').length,
      liveInnerVideoCards: document.querySelectorAll('#autofill-live-wrap-1 .bili-video-card').length,
      pageErrors: f.errors.slice()
    };
  });
}

async function extensionStatus(page, worker = sw) {
  const tabId = await getPageTabId(worker, page);
  const res = await getStatus(worker, tabId);
  assert.ok(res && res.ok === true && res.status, `extension status unavailable: ${JSON.stringify(res)}`);
  return res.status;
}

async function waitAnchorRestored(page, timeout = 3500) {
  await page.waitForFunction(() => {
    const a = window.__qaFeed.anchorInfo();
    if (!a) return true;
    return a.position === 'static' && a.transform === 'none' && (!a.style || a.style.trim() === '') && !a.inViewport;
  }, null, { timeout });
}

function assertClean(tracked, label) {
  assert.deepEqual(tracked.errors, [], `${label}: pageerror events`);
  assert.deepEqual(tracked.consoleErrors, [], `${label}: console.error output`);
}

test('v1.0.4 inline-live: two .bili-feed-card wrappers holding > .bili-live-card.is-rcmd are hidden display:none and counted once each as promoVideos; normal videos and live/text/domain guards remain visible', async (t) => {
  const { page, tracked } = await openPure(t);
  await waitInlineHidden(page);
  const s = await readPure(page);

  assert.deepEqual(s.hiddenRoots.map((h) => h.id).sort(), ['inline-live-wrap-1', 'inline-live-wrap-2'], 'only the two outer feed-card wrappers carry data-biliclean-hidden');
  assert.equal(s.hiddenRoots.every((h) => h.category === 'promoVideos'), true);
  assert.equal(s.hiddenRoots.every((h) => h.cls === 'bili-feed-card'), true, 'hidden root is the outer .bili-feed-card, not the inner live card');
  assert.equal(s.gridChildren, 7, 'hide, do not remove: the grid still has its 7 direct children');
  assert.equal(s.feedCards, 4, 'normal-feed wrapper + two live wrappers + nonrcmd-live wrapper all stay in DOM');

  for (let i = 0; i < 2; i += 1) {
    const w = s.wrappers[i];
    assert.equal(w.inDom, true);
    assert.equal(w.wrapper.exists, true);
    assert.equal(w.wrapper.visible, false, `wrapper ${i + 1} must be invisible`);
    assert.equal(w.wrapper.display, 'none', `wrapper ${i + 1} must be display:none`);
    assert.equal(w.wrapper.width, 0, `wrapper ${i + 1} must not occupy grid space`);
    assert.equal(w.wrapper.height, 0);
    assert.equal(w.wrapper.attr, 'promoVideos');
    assert.equal(w.live.exists, true, 'the inner .bili-live-card is hidden, not removed');
    assert.equal(w.live.visible, false, `inner live card ${i + 1} must have zero rect via hidden wrapper`);
    assert.equal(w.live.width, 0);
    assert.equal(w.live.height, 0);
    assert.equal(w.innerHiddenAttrs, 0, 'inner live card/children must not be separately marked (wrapper wins; no double count)');
    assert.equal(w.innerVideoCards, 0, 'inline live card has no .bili-video-card');
    assert.match(w.title, /直播中/);
  }

  // Guards that must stay visible: direct normal video, wrapped normal video, text/live-link normal video,
  // non-rcmd live card inside a feed-card in the grid, standalone "正在直播" non-rcmd live card.
  for (const [id, g] of Object.entries(s.guards)) {
    assert.equal(g.exists, true, `${id} exists`);
    assert.equal(g.visible, true, `${id} must remain visible`);
    assert.equal(g.attr, null, `${id} must not be marked hidden`);
    assert.ok(g.width > 0 && g.height > 0, `${id} keeps its box`);
  }
  assert.match(s.textGuardTitle, /直播中/, 'ordinary .bili-video-card title contains 直播中 but stays visible');
  assert.match(s.textGuardLiveHref, /live\.bilibili\.com/, 'ordinary .bili-video-card link goes to live.bilibili.com but stays visible');
  assert.equal(s.standaloneLiving, '直播中');
  assert.match(s.standaloneHref, /live\.bilibili\.com/);

  const st = await extensionStatus(page);
  assert.equal(st.enabled, true);
  assert.deepEqual(st.counts, { total: 2, byCategory: { promoVideos: 2, banners: 0, pageAds: 0, courseCards: 0 } }, 'one promoVideos per hidden wrapper, no category spill / no double count');

  await sleep(700);
  const again = await readPure(page);
  assert.deepEqual(again.hiddenRoots.map((h) => h.id).sort(), ['inline-live-wrap-1', 'inline-live-wrap-2'], 'no timer/loop adds more after stable');
  assert.deepEqual(Object.fromEntries(Object.entries(again.guards).map(([id, g]) => [id, g.visible])), Object.fromEntries(Object.keys(again.guards).map((id) => [id, true])));
  assertClean(tracked, 'inline-live default');
  await page.screenshot({ path: path.join(WORKSPACE, 'tests', 'artifacts', 'e2e', 'inline-live-after.png') });
});

test('v1.0.4 inline-live: promoVideos off restores both live wrappers and the inner cards (0 hidden / 0 counts); on hides them again', async (t) => {
  const { page, tracked } = await openPure(t);
  await waitInlineHidden(page);
  assert.equal((await extensionStatus(page)).counts.byCategory.promoVideos, 2);

  await setStorageSettings(sw, settingsWith({ promoVideos: false }));
  await waitInlineVisible(page);
  let s = await readPure(page);
  assert.deepEqual(s.hiddenRoots, [], 'promoVideos off removes both hidden attributes (nothing else filters this pure fixture)');
  for (let i = 0; i < 2; i += 1) {
    assert.equal(s.wrappers[i].wrapper.display, 'block');
    assert.equal(s.wrappers[i].wrapper.visible, true);
    assert.equal(s.wrappers[i].wrapper.attr, null);
    assert.equal(s.wrappers[i].wrapper.width, 275);
    assert.equal(s.wrappers[i].wrapper.height, 228);
    assert.equal(s.wrappers[i].live.visible, true);
    assert.equal(s.wrappers[i].live.width, 273);
    assert.equal(s.wrappers[i].live.height, 226);
  }
  for (const [id, g] of Object.entries(s.guards)) assert.equal(g.visible, true, `${id} still visible when promoVideos off`);
  let st = await extensionStatus(page);
  assert.equal(st.enabled, true);
  assert.equal(st.counts.total, 0);
  assert.equal(st.counts.byCategory.promoVideos, 0);

  await setStorageSettings(sw, { ...DEFAULT_SETTINGS });
  await waitInlineHidden(page);
  s = await readPure(page);
  assert.deepEqual(s.hiddenRoots.map((h) => h.id).sort(), ['inline-live-wrap-1', 'inline-live-wrap-2']);
  assert.equal(s.wrappers.every((w) => w.wrapper.visible === false && w.wrapper.display === 'none'), true);
  st = await extensionStatus(page);
  assert.equal(st.counts.byCategory.promoVideos, 2);
  assertClean(tracked, 'inline-live promoVideos toggle');
});

test('v1.0.4 inline-live: master switch off restores wrappers/live cards; on hides them again; counts follow', async (t) => {
  const { page, tracked } = await openPure(t);
  await waitInlineHidden(page);

  await setStorageSettings(sw, settingsWith({ enabled: false }));
  await waitInlineVisible(page);
  let s = await readPure(page);
  assert.deepEqual(s.hiddenRoots, []);
  assert.equal(s.wrappers.every((w) => w.wrapper.visible === true && w.live.visible === true), true);
  const stOff = await extensionStatus(page);
  assert.equal(stOff.enabled, false);
  assert.equal(stOff.counts.total, 0);
  for (const [id, g] of Object.entries(s.guards)) assert.equal(g.visible, true, `${id} visible with master off`);

  await setStorageSettings(sw, { ...DEFAULT_SETTINGS });
  await waitInlineHidden(page);
  s = await readPure(page);
  assert.deepEqual(s.hiddenRoots.map((h) => h.id).sort(), ['inline-live-wrap-1', 'inline-live-wrap-2']);
  for (const [id, g] of Object.entries(s.guards)) assert.equal(g.visible, true, `${id} visible with master on`);
  const stOn = await extensionStatus(page);
  assert.equal(stOn.enabled, true);
  assert.equal(stOn.counts.byCategory.promoVideos, 2);
  assertClean(tracked, 'inline-live master toggle');
});

test('v1.0.4 inline-live × auto-fill: 4-col 8 slots (6 normal + 1 ad + 1 live wrapper) — live hidden and not counted; 6 visible loaded .bili-video-card triggers v1.0.2 auto-fill to exactly 8; stops; counts total 4', async (t) => {
  const { page, tracked } = await openSynergy(t);
  await page.waitForFunction(() => window.__qaFeed.visibleCardCount() === 6 && window.__qaFeed.batches.length === 0, null, { timeout: 2500 });
  const initial = await readFeed(page);
  assert.deepEqual(initial.ids, ['normal-01', 'normal-02', 'normal-03', 'normal-04', 'normal-05', 'normal-06']);
  assert.equal(initial.visible, 6, 'live card is not a .bili-video-card and must not be counted; the ad is hidden by badge => 6 loaded visible video cards');
  assert.equal(initial.batches.length, 0);
  assert.equal(initial.scrollEvents, 0);
  assert.equal(initial.scrollY, 0);
  assert.equal(initial.anchor.style, null);
  assert.equal(initial.anchor.position, 'static');
  assert.equal(initial.anchor.inViewport, false);
  assert.ok(initial.anchor.top > 800);
  assert.equal(initial.grid.columns.split(' ').length, 4);
  assert.equal(initial.grid.childCount, 10, 'swipe + 6 normal + 1 ad + live wrapper + anchor');
  assert.equal(initial.liveWrap.display, 'none');
  assert.equal(initial.liveWrap.visible, false);
  assert.equal(initial.liveInner.visible, false);
  assert.equal(initial.liveInnerAttrs, 0);
  assert.equal(initial.liveInnerVideoCards, 0);
  assert.deepEqual(initial.hiddenRoots.map((h) => `${h.id}:${h.category}`).sort(), ['autofill-live-wrap-1:promoVideos', 'autofill4-ad-01:promoVideos', 'autofill4-swipe:banners']);
  assert.ok(!initial.ids.some((id) => /live/i.test(id)));
  let st = await extensionStatus(page);
  assert.deepEqual(st.counts, { total: 3, byCategory: { promoVideos: 2, banners: 1, pageAds: 0, courseCards: 0 } }, 'before refill: ad 1 + live wrapper 1 promo; banner 1');

  await page.waitForFunction(() => window.__qaFeed.visibleCardCount() >= 8, null, { timeout: 9000 });
  await waitAnchorRestored(page);
  const after = await readFeed(page);
  assert.equal(after.visible, 8, 'v1.0.2 auto-fill completes the target with normal .bili-video-card');
  assert.deepEqual(after.ids, ['normal-01', 'normal-02', 'normal-03', 'normal-04', 'normal-05', 'normal-06', 'g0-b1-c1', 'g0-b1-c2']);
  assert.equal(after.batches.length, 1);
  assert.deepEqual(after.batches[0].kinds, ['normal', 'normal', 'ad']);
  assert.equal(after.grid.childCount, 13);
  assert.equal(after.scrollEvents, 1, 'the extension sends only the first needed scroll pulse; no repeated loop from the live wrapper');
  assert.equal(after.loadRequests, 1);
  assert.equal(after.scrollY, 0);
  assert.equal(after.maxScrollY, 0);
  assert.equal(after.anchor.position, 'static');
  assert.equal(after.anchor.transform, 'none');
  assert.equal((after.anchor.style || '').trim(), '');
  assert.equal(after.anchor.inViewport, false);
  assert.equal(after.liveWrap.display, 'none', 'live wrapper stays hidden after autofill');
  assert.equal(after.liveInner.visible, false);
  assert.equal(after.liveInnerAttrs, 0);
  assert.deepEqual(after.hiddenRoots.map((h) => `${h.id}:${h.category}`).sort(), [
    'autofill-live-wrap-1:promoVideos',
    'autofill4-ad-01:promoVideos',
    'autofill4-swipe:banners',
    'qa-auto-g0-b1-c3:promoVideos'
  ], 'new batch ad (c3) is hidden as promoVideos; live wrapper still not double-counted separately');
  st = await extensionStatus(page);
  assert.deepEqual(st.counts, { total: 4, byCategory: { promoVideos: 3, banners: 1, pageAds: 0, courseCards: 0 } }, 'promoVideos 3 = original ad 1 + live wrapper 1 + new ad 1');

  await sleep(350);
  const q1 = await readFeed(page);
  await sleep(2500);
  const q2 = await readFeed(page);
  assert.equal(q2.visible, 8);
  assert.equal(q2.batches.length, 1);
  assert.equal(q2.scrollEvents, q1.scrollEvents);
  assert.equal(q2.scrollY, 0);
  assert.equal(q2.maxScrollY, 0);
  assert.deepEqual(q2.hiddenRoots, q1.hiddenRoots);
  assert.deepEqual(q2.pageErrors, []);
  assert.equal((await extensionStatus(page)).counts.byCategory.promoVideos, 3, 'status rescan does not start more loading or double count');
  assertClean(tracked, 'inline-live synergy');
  await page.screenshot({ path: path.join(WORKSPACE, 'tests', 'artifacts', 'e2e', 'autofill-inline-live-after.png') });
});

test('v1.0.4 inline-live × auto-fill after success: promoVideos off restores live + ads (visible loaded becomes 10 >= target); on returns to 8; no extra batch, no scroll loop', async (t) => {
  const { page, tracked } = await openSynergy(t);
  await page.waitForFunction(() => window.__qaFeed.visibleCardCount() >= 8, null, { timeout: 9000 });
  await waitAnchorRestored(page);
  let s = await readFeed(page);
  assert.equal(s.visible, 8);
  assert.equal(s.batches.length, 1);
  assert.equal(s.scrollEvents, 1);

  await setStorageSettings(sw, settingsWith({ promoVideos: false }));
  await page.waitForFunction(() => window.__qaFeed.visibleCardCount() === 10 && getComputedStyle(document.querySelector('#autofill-live-wrap-1')).display !== 'none', null, { timeout: 3500 });
  await sleep(120);
  s = await readFeed(page);
  assert.equal(s.visible, 10, 'restored: 8 normal .bili-video-card + original ad + batch ad = all 10 visible loaded video cards');
  assert.equal(s.liveWrap.visible, true);
  assert.equal(s.liveWrap.display, 'block');
  assert.equal(s.liveInner.visible, true);
  assert.deepEqual(s.hiddenRoots.map((h) => `${h.id}:${h.category}`), ['autofill4-swipe:banners'], 'promoVideos off restores live wrapper and both ad cards; only hidden swipe remains');
  assert.equal(s.batches.length, 1, 'no further loading after restore (already >= target)');
  assert.equal(s.scrollEvents, 1);
  let st = await extensionStatus(page);
  assert.deepEqual(st.counts, { total: 1, byCategory: { promoVideos: 0, banners: 1, pageAds: 0, courseCards: 0 } });

  await setStorageSettings(sw, { ...DEFAULT_SETTINGS });
  await page.waitForFunction(() => window.__qaFeed.visibleCardCount() === 8 && getComputedStyle(document.querySelector('#autofill-live-wrap-1')).display === 'none', null, { timeout: 3500 });
  await sleep(120);
  s = await readFeed(page);
  assert.equal(s.visible, 8);
  assert.equal(s.liveWrap.display, 'none');
  assert.equal(s.liveInner.visible, false);
  assert.equal(s.batches.length, 1, 'turning promoVideos back on must not trigger another autofill batch');
  assert.equal(s.scrollEvents, 1, 'nor a new scroll event');
  assert.equal(s.scrollY, 0);
  assert.equal(s.maxScrollY, 0);
  assert.equal(s.anchor.position, 'static');
  assert.equal((s.anchor.style || '').trim(), '');
  st = await extensionStatus(page);
  assert.deepEqual(st.counts, { total: 4, byCategory: { promoVideos: 3, banners: 1, pageAds: 0, courseCards: 0 } });
  await sleep(1200);
  const later = await readFeed(page);
  assert.equal(later.visible, 8);
  assert.equal(later.batches.length, 1);
  assert.equal(later.scrollEvents, 1);
  assert.deepEqual(later.pageErrors, []);
  assertClean(tracked, 'inline-live auto-fill toggle');
});

test('regression proof: v1.0.3 baseline leaves inline live .bili-feed-card wrappers visible (and auto-fill does not hide them); v1.0.4 hides them', async () => {
  assert.ok(fs.existsSync(BASELINE_ZIP), 'v1.0.3 known-bad baseline zip must exist under tests/fixtures/baselines');
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(BASELINE_ZIP)).digest('hex'), BASELINE_SHA256, 'baseline must be the exact v1.0.3 delivery zip');
  const z = new AdmZip(BASELINE_ZIP);
  assert.equal(JSON.parse(z.getEntry('manifest.json').getData().toString('utf8')).version, '1.0.3');

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'biliclean-v103-inline-live-'));
  let oldLaunch = null;
  try {
    z.extractAllTo(temp, true);
    oldLaunch = await launchBiliClean({ extensionDir: temp });
    await installFixtureRoutes(oldLaunch.context);
    const oldSw = await getServiceWorker(oldLaunch.context);
    const page = await oldLaunch.context.newPage();
    try {
      const tracked = trackPage(page);
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(PURE_URL, { waitUntil: 'load' });
      await sleep(600);
      // Trigger a scan through the normal status message; old content script is ready by now.
      let st = null;
      for (let i = 0; i < 20; i += 1) {
        const tabId = await getPageTabId(oldSw, page);
        const res = await getStatus(oldSw, tabId);
        if (res && res.ok === true && res.status) { st = res.status; break; }
        await sleep(100);
      }
      assert.ok(st, 'v1.0.3 content script did not respond to status');
      const s = await readPure(page);
      assert.equal(s.hiddenRoots.length, 0, 'v1.0.3 does not hide inline live wrappers → new acceptance must fail');
      assert.equal(st.counts.byCategory.promoVideos, 0);
      assert.equal(s.wrappers.every((w) => w.wrapper.visible === true && w.live.visible === true), true, 'the real .bili-feed-card > .bili-live-card.is-rcmd stays visible and occupies layout in v1.0.3');
      assert.equal(s.wrappers[0].wrapper.display, 'block');
      assert.equal(s.wrappers[0].live.width, 273);
      await page.screenshot({ path: path.join(WORKSPACE, 'tests', 'artifacts', 'e2e', 'inline-live-v103-baseline.png') });

      // On the synergy fixture v1.0.3 still auto-fills to 8 (it counts only .bili-video-card), but the live wrapper remains visible.
      await page.goto(SYNERGY_URL, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__qaFeed && window.__qaFeed.visibleCardCount() === 6, null, { timeout: 3000 });
      await page.waitForFunction(() => window.__qaFeed.visibleCardCount() >= 8, null, { timeout: 9000 });
      await waitAnchorRestored(page);
      const oldFeed = await readFeed(page);
      assert.equal(oldFeed.visible, 8);
      assert.equal(oldFeed.batches.length, 1);
      assert.equal(oldFeed.liveWrap.display, 'block', 'v1.0.3 auto-fill leaves the live wrapper fully visible in the completed grid');
      assert.equal(oldFeed.liveWrap.visible, true);
      assert.equal(oldFeed.liveInner.visible, true);
      assert.deepEqual(oldFeed.hiddenRoots.map((h) => h.id).sort(), ['autofill4-ad-01', 'autofill4-swipe', 'qa-auto-g0-b1-c3'].sort(), 'v1.0.3 only hides swipe + ad cards, never the live wrapper');
      const tabId = await getPageTabId(oldSw, page);
      const oldStatus = await getStatus(oldSw, tabId);
      assert.ok(oldStatus && oldStatus.ok === true);
      assert.deepEqual(oldStatus.status.counts, { total: 3, byCategory: { promoVideos: 2, banners: 1, pageAds: 0, courseCards: 0 } }, 'v1.0.3 count omits the live wrapper');
      assert.deepEqual(tracked.errors, []);
      assert.deepEqual(tracked.consoleErrors, []);
    } finally {
      await page.close().catch(() => {});
    }
  } finally {
    if (oldLaunch) await oldLaunch.close();
    await removeDirWithRetry(temp);
  }
});
