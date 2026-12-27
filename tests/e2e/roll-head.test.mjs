// v1.0.5 acceptance: "点击 换一换 实际只刷新 6 个视频卡".
//
// Real unlogged home (lead Edge probe, 1280): clicking .feed-roll-btn .roll-btn
// replaces only the ten direct `.container.is-version8 > .feed-card` head cards.
// Bilibili's responsive CSS hides .feed-card:nth-of-type(n+9) at 4 columns
// (n+12 at 5 columns). After the swap, one visible slot is a login guide (no
// .bili-video-card), six are loaded normal video cards and the three CSS-hidden
// feed-cards contain normal loaded videos. Old P `.bili-feed-card` cards (not
// replaced) rise into the gap → the user sees only 6 new videos.
//
// v1.0.4 did not reveal the nth-hidden head cards. v1.0.5 adds a scan-time
// `data-biliclean-revealed="1"` marker on only the minimum nth-hidden direct
// `.feed-card`s that contain a loaded normal `.bili-video-card` so that the
// HEAD group reaches columns x 2 loaded visible videos. It never reveals our
// own data-biliclean-hidden ad cards, never touches P `.bili-feed-card`s, and
// works alongside the v1.0.2 global autofill after the head reveal.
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

const BASELINE_ZIP = path.join(WORKSPACE, 'tests', 'fixtures', 'baselines', 'BiliClean-v1.0.4.zip');
const BASELINE_SHA256 = '32ad678484e940eb8769f69811842b5c33f96edf44d308115fd69807e1636e55';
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

async function openRoll(t, { variant = '4col', width = 1280, height = 800 } = {}) {
  const page = await context.newPage();
  t.after(async () => { try { await page.close(); } catch {} });
  const tracked = trackPage(page);
  await page.setViewportSize({ width, height });
  await page.goto(`https://www.bilibili.com/?qa-roll=${variant}`, { waitUntil: 'domcontentloaded' });
  if (variant === 'autofill') {
    await page.waitForFunction(() => !!window.__qaFeed && typeof window.__qaFeed.visibleCardCount === 'function', null, { timeout: 3000 });
  } else {
    await page.waitForFunction(() => !!window.__qaRoll && !!window.__qaFeed, null, { timeout: 3000 });
  }
  return { page, tracked };
}

async function readRoll(page) {
  return await page.evaluate(() => {
    const grid = document.querySelector('#layout-grid');
    const isVis = (el) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return false;
      for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
        const cs = getComputedStyle(n);
        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return false;
      }
      return true;
    };
    const loaded = (card) => {
      const t = card.querySelector('.bili-video-card__info--tit');
      return !!(t && String(t.textContent || '').trim().length > 0);
    };
    const head = [...grid.children].filter((e) => e.classList.contains('feed-card'));
    const p = [...grid.children].filter((e) => e.classList.contains('bili-feed-card'));
    const visibleLoadedHeadIds = [];
    for (const fc of head) for (const card of fc.querySelectorAll('.bili-video-card')) {
      if (isVis(card) && loaded(card)) visibleLoadedHeadIds.push(card.getAttribute('data-qa-card'));
    }
    const rowTops = [...new Set(head.filter(isVis).map((e) => Math.round(e.getBoundingClientRect().top)))].sort((a, b) => a - b);
    const pTops = p.map((e) => Math.round(e.getBoundingClientRect().top)).filter((t) => t > 0);
    const gridCs = getComputedStyle(grid);
    const f = window.__qaFeed || null;
    const roll = window.__qaRoll || null;
    return {
      group: roll ? roll.groupIndex : null,
      generation: roll ? roll.generation : null,
      swaps: roll ? roll.swaps : null,
      rerenders: roll ? roll.rerenders : null,
      groupLabel: roll && roll.groups ? roll.groups[roll.groupIndex] : null,
      grid: {
        columns: gridCs.gridTemplateColumns,
        columnsCount: gridCs.gridTemplateColumns.split(' ').filter(Boolean).length,
        childCount: grid.children.length,
        feedFixed: grid.hasAttribute('data-biliclean-feed-fixed'),
        gap: gridCs.columnGap
      },
      headTotal: head.length,
      head: head.map((e) => ({
        id: e.id,
        kind: e.getAttribute('data-qa-kind'),
        display: getComputedStyle(e).display,
        visible: isVis(e),
        revealed: e.getAttribute('data-biliclean-revealed'),
        hidden: e.getAttribute('data-biliclean-hidden'),
        videoCards: e.querySelectorAll('.bili-video-card').length,
        innerHiddenAttrs: e.querySelectorAll('[data-biliclean-hidden]').length
      })),
      revealedIds: head.filter((e) => e.hasAttribute('data-biliclean-revealed')).map((e) => e.id),
      visibleLoadedHeadIds,
      hiddenHeadIds: head.filter((e) => !isVis(e)).map((e) => e.id),
      pCount: p.length,
      pFirstId: p[0] ? p[0].id : null,
      pFirstTop: p[0] ? Math.round(p[0].getBoundingClientRect().top) : null,
      pMinTop: pTops.length ? Math.min(...pTops) : null,
      rowTops,
      hiddenRoots: [...document.querySelectorAll('[data-biliclean-hidden]')].map((e) => ({ id: e.id, category: e.getAttribute('data-biliclean-hidden') })),
      anchor: f ? f.anchorInfo() : null,
      feed: f ? {
        visible: f.visibleCardCount(),
        ids: f.visibleCardIds(),
        batches: f.batches.map((b) => ({ ...b, kinds: b.kinds.slice() })),
        scrollEvents: f.scrollEvents,
        loadRequests: f.loadRequests,
        scrollY: window.scrollY,
        maxScrollY: f.maxScrollY,
        errors: f.errors.slice()
      } : null,
      pageErrors: roll ? roll.errors.slice() : []
    };
  });
}

async function extensionStatus(page, worker = sw) {
  const tabId = await getPageTabId(worker, page);
  const res = await getStatus(worker, tabId);
  assert.ok(res && res.ok === true && res.status, `extension status unavailable: ${JSON.stringify(res)}`);
  return res.status;
}

function assertClean(tracked, s, label) {
  assert.deepEqual(tracked.errors, [], `${label}: pageerror events`);
  assert.deepEqual(tracked.consoleErrors, [], `${label}: console.error output`);
  assert.deepEqual(s.pageErrors, [], `${label}: fixture errors`);
  assert.deepEqual(s.feed.errors, [], `${label}: fixture feed errors`);
}

// Visible head .feed-card count of loaded normal .bili-video-card; this is the
// count the v1.0.5 head reveal algorithm targets.
async function waitHeadCount(page, target, timeout = 4000) {
  await page.waitForFunction((n) => {
    const grid = document.getElementById('layout-grid');
    if (!grid) return false;
    const isVis = (el) => {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return false;
      for (let p = el; p && p.nodeType === 1; p = p.parentElement) {
        const cs = getComputedStyle(p);
        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return false;
      }
      return true;
    };
    let count = 0;
    for (const fc of [...grid.children].filter((e) => e.classList.contains('feed-card'))) {
      for (const card of fc.querySelectorAll('.bili-video-card')) {
        if (!isVis(card)) continue;
        const t = card.querySelector('.bili-video-card__info--tit');
        if (t && String(t.textContent || '').trim()) count += 1;
      }
    }
    return count >= n;
  }, target, { timeout });
}

async function waitGroupCount(page, group, target, timeout = 4000) {
  await page.waitForFunction((arg) => {
    if (!window.__qaRoll || window.__qaRoll.groupIndex !== arg.group) return false;
    const grid = document.getElementById('layout-grid');
    const isVis = (el) => {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return false;
      for (let p = el; p && p.nodeType === 1; p = p.parentElement) {
        const cs = getComputedStyle(p);
        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return false;
      }
      return true;
    };
    let count = 0;
    for (const fc of [...grid.children].filter((e) => e.classList.contains('feed-card'))) {
      for (const card of fc.querySelectorAll('.bili-video-card')) {
        if (!isVis(card)) continue;
        const t = card.querySelector('.bili-video-card__info--tit');
        if (t && String(t.textContent || '').trim()) count += 1;
      }
    }
    return count >= arg.target;
  }, { group, target }, { timeout });
}

function assertOldPBelowTopTwo(s, label) {
  assert.ok(s.rowTops.length >= 2, `${label}: at least two head rows (${JSON.stringify(s.rowTops)})`);
  const step = s.rowTops[1] - s.rowTops[0];
  assert.ok(step > 150 && step < 400, `${label}: row step expected ~248, got ${step}`);
  const thirdRowTop = s.rowTops[0] + 2 * step;
  assert.ok(s.pMinTop >= thirdRowTop - 2, `${label}: old P .bili-feed-card must start at row 3 or later (P min top=${s.pMinTop}, row3=${thirdRowTop}, rows=${JSON.stringify(s.rowTops)})`);
}

test('v1.0.5 roll-head initial (4col): 10 direct .feed-card only 7 visible via Bili nth-of-type(n+9) → extension reveals only #8 to reach 8 loaded head videos; #9/#10 stay hidden; old P starts row 3; no autofill scroll', async (t) => {
  const { page, tracked } = await openRoll(t, { variant: '4col' });
  await waitHeadCount(page, 8);
  await sleep(200);
  const s = await readRoll(page);

  assert.equal(s.group, 0);
  assert.equal(s.headTotal, 10);
  assert.equal(s.grid.columnsCount, 4);
  assert.equal(s.grid.childCount, 20, 'swipe + 10 head feed-card + 8 old P + anchor');
  assert.equal(s.grid.feedFixed, true);
  assert.deepEqual(s.revealedIds, ['roll-i-08'], 'only the 8th head feed-card should be revealed; target=4*2=8 and 7 were visible');
  assert.deepEqual(s.visibleLoadedHeadIds, Array.from({ length: 8 }, (_, i) => 'roll-i-' + String(i + 1).padStart(2, '0')));
  assert.deepEqual(s.hiddenHeadIds, ['roll-i-09', 'roll-i-10'], 'still hidden by Bili nth CSS: not over-revealed');
  for (const id of ['roll-i-09', 'roll-i-10']) {
    const h = s.head.find((x) => x.id === id);
    assert.equal(h.display, 'none');
    assert.equal(h.revealed, null);
    assert.equal(h.hidden, null);
  }
  const h8 = s.head.find((x) => x.id === 'roll-i-08');
  assert.equal(h8.revealed, '1');
  assert.equal(h8.hidden, null);
  assert.equal(h8.display, 'block');
  assert.equal(s.head.filter((h) => h.hidden !== null).length, 0);
  assert.deepEqual(s.hiddenRoots, [{ id: 'roll-swipe', category: 'banners' }]);

  assert.equal(s.pCount, 8);
  assert.equal(s.pFirstId, 'roll-p-01');
  assertOldPBelowTopTwo(s, 'initial');
  assert.equal(s.feed.visible, 16, 'global visible loaded videos = 8 head + 8 old P; v1.0.2 auto-fill must not run');
  assert.equal(s.feed.batches.length, 0);
  assert.equal(s.feed.scrollEvents, 0);
  assert.equal(s.feed.loadRequests, 0);
  assert.equal(s.feed.scrollY, 0);

  const st = await extensionStatus(page);
  assert.equal(st.enabled, true);
  assert.deepEqual(st.counts, { total: 1, byCategory: { promoVideos: 0, banners: 1, pageAds: 0, courseCards: 0 } }, 'revealed cards are visibility-only, not extra promo counts');

  await sleep(600);
  const again = await readRoll(page);
  assert.deepEqual(again.revealedIds, ['roll-i-08'], 'stable: no extra reveal on later scans');
  assert.equal(again.feed.batches.length, 0);
  assertClean(tracked, again, 'initial 4col');
  await page.screenshot({ path: path.join(WORKSPACE, 'tests', 'artifacts', 'e2e', 'roll-head-initial.png') });
});

test('v1.0.5 roll-head 换一换 (4col): clicking .feed-roll-btn .roll-btn replaces only the 10 feed-cards; new 1 login + 6 visible normal + 3 hidden normal → exactly 2 revealed to 8; old P pushed out of the first two rows', async (t) => {
  const { page, tracked } = await openRoll(t, { variant: '4col' });
  await waitHeadCount(page, 8);
  await page.evaluate(() => {
    window.__qaOldHeads = [...document.querySelectorAll('#layout-grid > .feed-card')];
    window.__qaOldP = [...document.querySelectorAll('#layout-grid > .bili-feed-card')];
  });
  await page.click('#qa-roll-btn');
  await waitGroupCount(page, 1, 8);
  await sleep(200);
  const s = await readRoll(page);

  assert.equal(s.group, 1);
  assert.equal(s.generation, 1);
  assert.equal(s.swaps, 1);
  assert.equal(s.headTotal, 10);
  assert.equal(s.head[0].id, 'roll-a-login');
  assert.equal(s.head[0].kind, 'login');
  assert.equal(s.head[0].videoCards, 0, 'login guide card has no .bili-video-card and must not count as a video');
  assert.equal(s.head[0].visible, true);
  assert.deepEqual(s.revealedIds, ['roll-a-v07', 'roll-a-v08'], 'exactly two hidden normal cards revealed to reach 8 (login card excluded)');
  assert.deepEqual(s.visibleLoadedHeadIds, Array.from({ length: 8 }, (_, i) => 'roll-a-v' + String(i + 1).padStart(2, '0')));
  assert.deepEqual(s.hiddenHeadIds, ['roll-a-v09'], 'third hidden normal stays hidden; not over-revealed');
  const h9 = s.head.find((x) => x.id === 'roll-a-v09');
  assert.equal(h9.display, 'none');
  assert.equal(h9.revealed, null);
  assert.equal(h9.hidden, null);
  assert.equal(s.head.find((x) => x.id === 'roll-a-v07').revealed, '1');
  assert.equal(s.head.find((x) => x.id === 'roll-a-v08').revealed, '1');
  assert.equal(s.head.filter((h) => h.hidden !== null).length, 0);
  assert.deepEqual(s.hiddenRoots, [{ id: 'roll-swipe', category: 'banners' }]);

  // DOM identity: all 10 old head nodes replaced; all 8 old P nodes are the same connected nodes (not replaced).
  const identity = await page.evaluate(() => ({
    oldHeadsConnected: window.__qaOldHeads.filter((e) => e.isConnected).length,
    oldPCount: window.__qaOldP.length,
    oldPStillSameConnected: window.__qaOldP.every((e) => e.isConnected && e.parentElement === document.getElementById('layout-grid') && e.classList.contains('bili-feed-card'))
  }));
  assert.equal(identity.oldHeadsConnected, 0, '换一换 must replace the whole .feed-card group');
  assert.equal(identity.oldPCount, 8);
  assert.equal(identity.oldPStillSameConnected, true, 'P .bili-feed-card nodes must not be replaced by 换一换');
  assert.equal(s.pCount, 8);
  assert.equal(s.pFirstId, 'roll-p-01');

  assert.equal(s.rowTops.length, 3, 'login + 8 normal head items occupy three rows at 4 columns');
  assertOldPBelowTopTwo(s, 'after swap A');
  assert.equal(s.pFirstTop, s.rowTops[2], 'old P starts at row 3 now (was pushed into row 2 in v1.0.4)');

  assert.equal(s.feed.visible, 16, '8 new visible normals + 8 old P videos; global count is already >= target so v1.0.2 autofill does not fire');
  assert.equal(s.feed.batches.length, 0);
  assert.equal(s.feed.scrollEvents, 0);
  assert.equal(s.feed.scrollY, 0);
  const st = await extensionStatus(page);
  assert.deepEqual(st.counts, { total: 1, byCategory: { promoVideos: 0, banners: 1, pageAds: 0, courseCards: 0 } }, 'reveal must not add promoVideos count');

  await sleep(600);
  const again = await readRoll(page);
  assert.deepEqual(again.revealedIds, ['roll-a-v07', 'roll-a-v08']);
  assert.equal(again.feed.batches.length, 0);
  assertClean(tracked, again, '换一换 group A');
  await page.screenshot({ path: path.join(WORKSPACE, 'tests', 'artifacts', 'e2e', 'roll-head-after-swap.png') });
});

test('v1.0.5 roll-head hidden ad guard: after second 换一换, an nth-hidden ad feed-card is promoVideos-hidden and never revealed; reveal skips it, shows only the next normal (#9) to reach 8 and leaves #10 hidden', async (t) => {
  const { page, tracked } = await openRoll(t, { variant: '4col' });
  await waitHeadCount(page, 8);
  await page.click('#qa-roll-btn');
  await waitGroupCount(page, 1, 8);
  await page.click('#qa-roll-btn');
  await waitGroupCount(page, 2, 8);
  await sleep(200);
  const s = await readRoll(page);

  assert.equal(s.group, 2);
  assert.equal(s.headTotal, 10);
  assert.deepEqual(s.revealedIds, ['roll-b-v08'], 'ad #8 must be skipped; only #9 revealed');
  assert.deepEqual(s.visibleLoadedHeadIds, Array.from({ length: 8 }, (_, i) => 'roll-b-v' + String(i + 1).padStart(2, '0')));
  assert.deepEqual(s.hiddenHeadIds.sort(), ['roll-b-ad', 'roll-b-v09'].sort());
  const ad = s.head.find((x) => x.id === 'roll-b-ad');
  assert.equal(ad.kind, 'ad');
  assert.equal(ad.hidden, 'promoVideos', 'hidden ad retains the original promoVideos attribute');
  assert.equal(ad.revealed, null, 'the reveal mechanism must never mark a data-biliclean-hidden ad');
  assert.equal(ad.display, 'none');
  assert.equal(ad.visible, false);
  assert.equal(ad.innerHiddenAttrs, 0, 'hidden attribute sits on the outer feed-card, not the inner video card');
  const v9 = s.head.find((x) => x.id === 'roll-b-v09');
  assert.equal(v9.display, 'none');
  assert.equal(v9.revealed, null);
  assert.equal(v9.hidden, null);
  assert.equal(s.head.find((x) => x.id === 'roll-b-v08').revealed, '1');
  assert.deepEqual(s.hiddenRoots.map((h) => `${h.id}:${h.category}`).sort(), ['roll-b-ad:promoVideos', 'roll-swipe:banners']);
  assert.equal(s.head.filter((h) => h.hidden !== null).length, 1, 'only the ad feed-card is hidden-attribute-marked in the head');

  assertOldPBelowTopTwo(s, 'after swap B');
  assert.equal(s.rowTops.length, 2);
  assert.equal(s.feed.visible, 16);
  assert.equal(s.feed.batches.length, 0);
  assert.equal(s.feed.scrollEvents, 0);
  const st = await extensionStatus(page);
  assert.deepEqual(st.counts, { total: 2, byCategory: { promoVideos: 1, banners: 1, pageAds: 0, courseCards: 0 } }, 'ad counts promoVideos 1; revealed normal cards add no hidden counts');

  await sleep(650);
  const again = await readRoll(page);
  assert.deepEqual(again.revealedIds, ['roll-b-v08']);
  assert.equal(again.head.find((x) => x.id === 'roll-b-ad').hidden, 'promoVideos');
  assert.equal(again.head.find((x) => x.id === 'roll-b-ad').display, 'none', 'ad never revived by later scans');
  assertClean(tracked, again, 'hidden ad guard');
  await page.screenshot({ path: path.join(WORKSPACE, 'tests', 'artifacts', 'e2e', 'roll-head-hidden-ad.png') });
});

test('v1.0.5 roll-head repeat / rerender: multiple 换一换 clicks cycle and re-reveal each fresh group; a same-group DOM rerender (new nodes) is re-filled; no stale markers accumulate', async (t) => {
  const { page, tracked } = await openRoll(t, { variant: '4col' });
  await waitHeadCount(page, 8);

  // initial group0: only #8 revealed
  let s = await readRoll(page);
  assert.deepEqual(s.revealedIds, ['roll-i-08']);

  await page.click('#qa-roll-btn');
  await waitGroupCount(page, 1, 8);
  s = await readRoll(page);
  assert.deepEqual(s.revealedIds, ['roll-a-v07', 'roll-a-v08']);
  assert.equal(s.generation, 1);

  await page.click('#qa-roll-btn');
  await waitGroupCount(page, 2, 8);
  s = await readRoll(page);
  assert.deepEqual(s.revealedIds, ['roll-b-v08']);
  assert.equal(s.generation, 2);

  await page.click('#qa-roll-btn');
  await waitGroupCount(page, 0, 8);
  await sleep(150);
  s = await readRoll(page);
  assert.equal(s.group, 0);
  assert.equal(s.generation, 3);
  assert.equal(s.swaps, 3);
  assert.deepEqual(s.revealedIds, ['roll-i-08'], 'back to initial group must reveal only #8; old group nodes are gone');
  assert.equal(s.head.every((h) => h.id.startsWith('roll-i-')), true);

  // Re-render the same group with fresh nodes (no click; mutation/re-render path).
  await page.evaluate(() => { window.__qaOldRerenderHeads = [...document.querySelectorAll('#layout-grid > .feed-card')]; window.__qaRoll.rerender(); });
  await page.waitForFunction(() => window.__qaRoll.generation === 4 && window.__qaRoll.rerenders === 1, null, { timeout: 3000 });
  await waitGroupCount(page, 0, 8);
  await sleep(150);
  s = await readRoll(page);
  assert.equal(s.group, 0);
  assert.equal(s.generation, 4);
  assert.equal(s.rerenders, 1);
  assert.equal(s.swaps, 3);
  assert.deepEqual(s.revealedIds, ['roll-i-08'], 'fresh rerendered nodes get their own reveal marker');
  const rerender = await page.evaluate(() => ({
    oldConnected: window.__qaOldRerenderHeads.filter((e) => e.isConnected).length,
    current: [...document.querySelectorAll('#layout-grid > .feed-card[data-biliclean-revealed]')].map((e) => e.id)
  }));
  assert.equal(rerender.oldConnected, 0, 'rerender truly replaced nodes');
  assert.deepEqual(rerender.current, ['roll-i-08']);
  assert.equal(s.feed.batches.length, 0);
  assert.equal(s.feed.scrollEvents, 0);
  assertClean(tracked, s, 'repeat / rerender');
});

test('v1.0.5 roll-head cleanup: banners off removes revealed markers and restores nth hiding; banners on re-reveals; master off also clears; navigation away clears; returning home re-reveals', async (t) => {
  const { page, tracked } = await openRoll(t, { variant: '4col' });
  await waitHeadCount(page, 8);
  await page.click('#qa-roll-btn');
  await waitGroupCount(page, 1, 8);
  await sleep(150);

  // banners off → swipe shown; feed-fixed removed; no revealed attr; nth CSS hides #8-10 again
  await setStorageSettings(sw, settingsWith({ banners: false }));
  await page.waitForFunction(() => document.querySelectorAll('#layout-grid [data-biliclean-revealed]').length === 0 && !document.querySelector('#layout-grid').hasAttribute('data-biliclean-feed-fixed'), null, { timeout: 3500 });
  await sleep(120);
  let s = await readRoll(page);
  assert.deepEqual(s.revealedIds, []);
  assert.equal(s.grid.feedFixed, false);
  assert.deepEqual(s.visibleLoadedHeadIds, ['roll-a-v01', 'roll-a-v02', 'roll-a-v03', 'roll-a-v04', 'roll-a-v05', 'roll-a-v06'], 'only 6 loaded normal videos (login card excluded); nth hiding restored');
  assert.deepEqual(s.hiddenHeadIds.sort(), ['roll-a-v07', 'roll-a-v08', 'roll-a-v09'].sort());
  for (const id of ['roll-a-v07', 'roll-a-v08', 'roll-a-v09']) {
    const h = s.head.find((x) => x.id === id);
    assert.equal(h.display, 'none');
    assert.equal(h.revealed, null);
  }
  assert.deepEqual(s.hiddenRoots, [], 'banners off unhides swipe; no ad hidden and no reveal attr');
  let st = await extensionStatus(page);
  assert.equal(st.counts.total, 0);
  assert.equal(s.feed.batches.length, 0);

  // banners on → re-reveal to 8 (same group nodes still there)
  await setStorageSettings(sw, { ...DEFAULT_SETTINGS });
  await waitGroupCount(page, 1, 8);
  await sleep(120);
  s = await readRoll(page);
  assert.equal(s.grid.feedFixed, true);
  assert.deepEqual(s.revealedIds, ['roll-a-v07', 'roll-a-v08']);
  assert.equal(s.head.find((x) => x.id === 'roll-a-v09').display, 'none');

  // master off → no reveal, nth hides #8-10, all hidden attributes removed
  await setStorageSettings(sw, settingsWith({ enabled: false }));
  await page.waitForFunction(() => document.querySelectorAll('#layout-grid [data-biliclean-revealed]').length === 0 && !document.querySelector('#layout-grid').hasAttribute('data-biliclean-feed-fixed'), null, { timeout: 3500 });
  await sleep(120);
  s = await readRoll(page);
  assert.deepEqual(s.revealedIds, []);
  assert.deepEqual(s.visibleLoadedHeadIds, ['roll-a-v01', 'roll-a-v02', 'roll-a-v03', 'roll-a-v04', 'roll-a-v05', 'roll-a-v06']);
  assert.deepEqual(s.hiddenHeadIds.sort(), ['roll-a-v07', 'roll-a-v08', 'roll-a-v09'].sort());
  assert.deepEqual(s.hiddenRoots, []);
  st = await extensionStatus(page);
  assert.equal(st.enabled, false);
  assert.equal(st.counts.total, 0);

  // master on → reveal again
  await setStorageSettings(sw, { ...DEFAULT_SETTINGS });
  await waitGroupCount(page, 1, 8);
  await sleep(120);
  s = await readRoll(page);
  assert.deepEqual(s.revealedIds, ['roll-a-v07', 'roll-a-v08']);

  // SPA route away → markers cleared (the old home DOM still sits in the page, but no longer home path)
  await page.evaluate(() => history.pushState({ qa: 'video' }, '', '/video/BV1QaRoll105'));
  await page.waitForFunction(() => document.querySelectorAll('#layout-grid [data-biliclean-revealed]').length === 0, null, { timeout: 3500 });
  await sleep(120);
  s = await readRoll(page);
  assert.equal(new URL(page.url()).pathname, '/video/BV1QaRoll105');
  assert.deepEqual(s.revealedIds, []);
  assert.equal(s.head.find((x) => x.id === 'roll-a-v07').display, 'none');
  assert.equal(s.head.find((x) => x.id === 'roll-a-v08').display, 'none');

  // back home → reveal again to 8
  await page.evaluate(() => history.back());
  await page.waitForFunction(() => location.pathname === '/', null, { timeout: 3000 });
  await waitGroupCount(page, 1, 8);
  await sleep(120);
  s = await readRoll(page);
  assert.deepEqual(s.revealedIds, ['roll-a-v07', 'roll-a-v08']);
  assert.equal(s.feed.batches.length, 0);
  assert.equal(s.feed.scrollEvents, 0);
  assertClean(tracked, s, 'cleanup toggles / route');
});

test('v1.0.5 roll-head 5col: 12 feed-cards (nth-of-type n+12 hides the last 2) — initial 10 visible is already target; after 换一换 1 login + 9 visible normal + 2 hidden normal → reveal only 1 to target 10; repeat returns to no reveal', async (t) => {
  const { page, tracked } = await openRoll(t, { variant: '5col', width: 1440, height: 900 });
  await page.waitForFunction(() => document.querySelector('#roll5-swipe').getAttribute('data-biliclean-hidden') === 'banners' && document.querySelector('#layout-grid').hasAttribute('data-biliclean-feed-fixed'), null, { timeout: 3500 });
  await sleep(250);
  let s = await readRoll(page);
  assert.equal(s.group, 0);
  assert.equal(s.headTotal, 12);
  assert.equal(s.grid.columnsCount, 5);
  assert.equal(s.grid.childCount, 24, 'swipe + 12 feed-card + 10 old P + anchor');
  assert.deepEqual(s.revealedIds, [], 'initial all-normal 12 with 5col nth(n+12) shows exactly 10 already = target; no reveal needed');
  assert.deepEqual(s.visibleLoadedHeadIds, Array.from({ length: 10 }, (_, i) => 'roll5-i-' + String(i + 1).padStart(2, '0')));
  assert.deepEqual(s.hiddenHeadIds, ['roll5-i-11', 'roll5-i-12']);
  assert.equal(s.pCount, 10);
  assertOldPBelowTopTwo(s, '5col initial');
  assert.equal(s.feed.visible, 20);
  assert.equal(s.feed.batches.length, 0);
  assert.equal(s.feed.scrollEvents, 0);

  await page.click('#qa-roll-btn');
  await waitGroupCount(page, 1, 10);
  await sleep(200);
  s = await readRoll(page);
  assert.equal(s.group, 1);
  assert.equal(s.headTotal, 12);
  assert.equal(s.grid.columnsCount, 5);
  assert.equal(s.head[0].id, 'roll5-a-login');
  assert.equal(s.head[0].kind, 'login');
  assert.equal(s.head[0].videoCards, 0);
  assert.deepEqual(s.revealedIds, ['roll5-a-v10'], 'only one nth-hidden normal card needed to reach 5*2=10');
  assert.deepEqual(s.visibleLoadedHeadIds, Array.from({ length: 10 }, (_, i) => 'roll5-a-v' + String(i + 1).padStart(2, '0')));
  assert.deepEqual(s.hiddenHeadIds, ['roll5-a-v11'], 'second hidden card remains hidden; no over-reveal at 5 columns');
  const h11 = s.head.find((x) => x.id === 'roll5-a-v11');
  assert.equal(h11.display, 'none');
  assert.equal(h11.revealed, null);
  assert.equal(s.head.find((x) => x.id === 'roll5-a-v10').revealed, '1');
  assert.equal(s.head.filter((h) => h.hidden !== null).length, 0);
  assert.deepEqual(s.hiddenRoots, [{ id: 'roll5-swipe', category: 'banners' }]);
  assert.equal(s.rowTops.length, 3);
  assertOldPBelowTopTwo(s, '5col after swap');
  assert.equal(s.pFirstTop, s.rowTops[2]);
  assert.equal(s.feed.visible, 20);
  assert.equal(s.feed.batches.length, 0);
  assert.equal(s.feed.scrollEvents, 0);
  const st = await extensionStatus(page);
  assert.deepEqual(st.counts, { total: 1, byCategory: { promoVideos: 0, banners: 1, pageAds: 0, courseCards: 0 } });

  await sleep(500);
  const again = await readRoll(page);
  assert.deepEqual(again.revealedIds, ['roll5-a-v10']);
  await page.screenshot({ path: path.join(WORKSPACE, 'tests', 'artifacts', 'e2e', 'roll-head-5col-after.png') });

  // second click returns to the all-normal group → reveal markers cleared (10 already visible)
  await page.click('#qa-roll-btn');
  await page.waitForFunction(() => window.__qaRoll.groupIndex === 0, null, { timeout: 3000 });
  await page.waitForFunction(() => document.querySelectorAll('#layout-grid [data-biliclean-revealed]').length === 0, null, { timeout: 3500 });
  await sleep(120);
  s = await readRoll(page);
  assert.equal(s.group, 0);
  assert.deepEqual(s.revealedIds, []);
  assert.deepEqual(s.visibleLoadedHeadIds, Array.from({ length: 10 }, (_, i) => 'roll5-i-' + String(i + 1).padStart(2, '0')));
  assert.equal(s.feed.batches.length, 0);
  assert.equal(s.feed.scrollEvents, 0);
  assertClean(tracked, s, '5col roll');
});

test('v1.0.5 roll-head × v1.0.2 autofill fallback: head can only reach 6 loaded visible cards after revealing fb-v06 (login/skeleton not revealable) → exactly one autofill batch brings global visible to 8; no duplicate loop', async (t) => {
  const { page, tracked } = await openRoll(t, { variant: 'autofill' });
  await page.waitForFunction(() => {
    const rev = document.querySelector('#fb-v06');
    return rev && rev.getAttribute('data-biliclean-revealed') === '1' && window.__qaFeed.visibleCardCount() === 6;
  }, null, { timeout: 3500 });
  const initial = await readRoll(page);
  assert.equal(initial.group, null, 'fallback fixture is static (no roll controller)');
  assert.equal(initial.headTotal, 10);
  assert.deepEqual(initial.revealedIds, ['fb-v06'], 'only the hidden loaded normal #8 is revealable; login/skeleton hidden cards are skipped');
  assert.deepEqual(initial.visibleLoadedHeadIds, ['fb-v01', 'fb-v02', 'fb-v03', 'fb-v04', 'fb-v05', 'fb-v06']);
  assert.deepEqual(initial.hiddenHeadIds.sort(), ['fb-login-3', 'fb-skeleton'].sort());
  assert.equal(initial.head.filter((h) => h.kind === 'login').length, 3);
  assert.equal(initial.head.filter((h) => h.kind === 'login').every((h) => h.videoCards === 0), true);
  const sk = initial.head.find((h) => h.kind === 'skeleton');
  assert.equal(sk.videoCards, 1, 'skeleton has a .bili-video-card but no loaded title so it is not counted/revealed');
  assert.equal(sk.revealed, null);
  assert.equal(sk.display, 'none');
  assert.equal(initial.visibleLoadedHeadIds.length, 6, 'head reveal alone is insufficient (<8)');

  assert.equal(initial.feed.visible, 6);
  assert.equal(initial.feed.batches.length, 0);
  assert.equal(initial.feed.scrollEvents, 0);
  assert.equal(initial.feed.scrollY, 0);
  assert.equal(initial.anchor.position, 'static');
  assert.equal(initial.anchor.style, null);
  assert.ok(initial.anchor.top > 800, `anchor ${initial.anchor.top} should be below the 800px fold before autofill`);
  assert.equal(initial.anchor.inViewport, false);
  assert.deepEqual(initial.hiddenRoots, [{ id: 'roll-fb-swipe', category: 'banners' }]);

  await page.waitForFunction(() => window.__qaFeed.visibleCardCount() >= 8, null, { timeout: 9000 });
  await page.waitForFunction(() => {
    const a = window.__qaFeed.anchorInfo();
    return a && a.position === 'static' && a.transform === 'none' && (!a.style || a.style.trim() === '') && !a.inViewport;
  }, null, { timeout: 3500 });
  await sleep(150);
  const after = await readRoll(page);

  assert.equal(after.feed.visible, 8, 'after head reveal (6) + one autofill batch (2 normal visible) = 8');
  assert.deepEqual(after.feed.ids, ['fb-v01', 'fb-v02', 'fb-v03', 'fb-v04', 'fb-v05', 'fb-v06', 'g0-b1-c1', 'g0-b1-c2']);
  assert.equal(after.feed.batches.length, 1);
  assert.deepEqual(after.feed.batches[0].kinds, ['normal', 'normal', 'ad']);
  assert.equal(after.feed.scrollEvents, 1);
  assert.equal(after.feed.loadRequests, 1);
  assert.equal(after.feed.scrollY, 0);
  assert.equal(after.feed.maxScrollY, 0);
  assert.equal(after.grid.childCount, 15, 'swipe + 10 head + anchor + 3 loaded batch cards');
  assert.deepEqual(after.revealedIds, ['fb-v06'], 'head reveal marker persists only on the one needed hidden feed-card; autofill cards live outside the head group');
  assert.deepEqual(after.hiddenHeadIds.sort(), ['fb-login-3', 'fb-skeleton'].sort());
  assert.deepEqual(after.hiddenRoots.map((h) => `${h.id}:${h.category}`).sort(), ['qa-auto-g0-b1-c3:promoVideos', 'roll-fb-swipe:banners'].sort());
  assert.equal(after.anchor.position, 'static');
  assert.equal((after.anchor.style || '').trim(), '');
  assert.equal(after.anchor.inViewport, false);
  assert.ok(after.anchor.top >= 1100, `anchor should be back below two rows (top=${after.anchor.top})`);
  const st = await extensionStatus(page);
  assert.deepEqual(st.counts, { total: 2, byCategory: { promoVideos: 1, banners: 1, pageAds: 0, courseCards: 0 } }, 'only the new autofill ad is promoVideos; head reveal adds no count');

  await sleep(350);
  const q1 = await readRoll(page);
  await sleep(2500);
  const q2 = await readRoll(page);
  assert.equal(q2.feed.visible, 8);
  assert.equal(q2.feed.batches.length, 1, 'no second autofill batch / no duplicate fill loop');
  assert.equal(q2.feed.scrollEvents, q1.feed.scrollEvents);
  assert.equal(q2.feed.scrollEvents, 1);
  assert.deepEqual(q2.revealedIds, ['fb-v06']);
  assertClean(tracked, q2, 'head + autofill fallback');
  await page.screenshot({ path: path.join(WORKSPACE, 'tests', 'artifacts', 'e2e', 'roll-head-autofill-after.png') });
});

test('regression proof: v1.0.4 baseline after 换一换 shows only 6 new head videos and old P .bili-feed-card fills row 2 (bug); no reveal marker exists', async () => {
  assert.ok(fs.existsSync(BASELINE_ZIP), 'v1.0.4 known-bad baseline zip must exist under tests/fixtures/baselines');
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(BASELINE_ZIP)).digest('hex'), BASELINE_SHA256, 'baseline must be the exact v1.0.4 delivery zip');
  const z = new AdmZip(BASELINE_ZIP);
  assert.equal(JSON.parse(z.getEntry('manifest.json').getData().toString('utf8')).version, '1.0.4');

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'biliclean-v104-roll-head-'));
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
      await page.goto('https://www.bilibili.com/?qa-roll=4col', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !!window.__qaRoll && !!window.__qaFeed, null, { timeout: 3000 });
      // wait until the old extension has hidden the carousel / set feed-fixed
      await page.waitForFunction(() => document.querySelector('#roll-swipe').getAttribute('data-biliclean-hidden') === 'banners' && document.querySelector('#layout-grid').hasAttribute('data-biliclean-feed-fixed'), null, { timeout: 3500 });
      await sleep(300);
      let s = await readRoll(page);
      assert.equal(s.group, 0);
      assert.deepEqual(s.revealedIds, [], 'v1.0.4 has no reveal mechanism');
      assert.deepEqual(s.visibleLoadedHeadIds, Array.from({ length: 7 }, (_, i) => 'roll-i-' + String(i + 1).padStart(2, '0')), 'v1.0.4 initial only shows 7 head videos (not the 8 target)');
      assert.deepEqual(s.hiddenHeadIds, ['roll-i-08', 'roll-i-09', 'roll-i-10']);
      assert.equal(s.pFirstTop, s.rowTops[1], 'initial v1.0.4: old P is already pushed into row 2');

      await page.click('#qa-roll-btn');
      await page.waitForFunction(() => window.__qaRoll.groupIndex === 1, null, { timeout: 3000 });
      await sleep(700);
      s = await readRoll(page);
      assert.equal(s.group, 1);
      assert.equal(s.headTotal, 10);
      assert.deepEqual(s.revealedIds, [], 'v1.0.4 cannot reveal the nth-hidden head cards');
      assert.deepEqual(s.visibleLoadedHeadIds, Array.from({ length: 6 }, (_, i) => 'roll-a-v' + String(i + 1).padStart(2, '0')), 'v1.0.4 after 换一换: only 6 new videos (login card excluded)');
      assert.deepEqual(s.hiddenHeadIds, ['roll-a-v07', 'roll-a-v08', 'roll-a-v09'], 'the 3 new hidden normal feed-cards stay display:none');
      assert.equal(s.pFirstTop, s.rowTops[1], 'v1.0.4 bug: old P .bili-feed-card rolls up into row 2');
      assert.equal(s.pMinTop, s.rowTops[1]);
      assert.equal(s.pMinTop < s.rowTops[0] + 2 * (s.rowTops[1] - s.rowTops[0]), true);
      assert.equal(s.feed.visible, 14, 'v1.0.4: 6 new head videos + 8 old P videos');
      assert.equal(s.feed.batches.length, 0);
      assert.equal(s.feed.scrollEvents, 0);
      const tabId = await getPageTabId(oldSw, page);
      const oldStatus = await getStatus(oldSw, tabId);
      assert.ok(oldStatus && oldStatus.ok === true);
      assert.deepEqual(oldStatus.status.counts, { total: 1, byCategory: { promoVideos: 0, banners: 1, pageAds: 0, courseCards: 0 } });
      assert.deepEqual(tracked.errors, []);
      assert.deepEqual(tracked.consoleErrors, []);
      await page.screenshot({ path: path.join(WORKSPACE, 'tests', 'artifacts', 'e2e', 'roll-head-v104-baseline.png') });
    } finally {
      await page.close().catch(() => {});
    }
  } finally {
    if (oldLaunch) await oldLaunch.close();
    await removeDirWithRetry(temp);
  }
});
