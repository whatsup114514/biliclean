// v1.0.3 acceptance: the homepage right-hand fixed game-ad icon that slipped
// through after Bilibili rendered FixedAdCard's closed/frequency-limited state.
//
// Real DOM (public 2026-12-26 home, unlogged):
//   body > .adcard > .fixed-card-inner > .palette-button-adcard.is-bottom
//   .palette-button-outer.palette-feed4 > .palette-button-inner >
//     .palette-button-wrap > .fixed-card.is-bottom
//        > .btn-ad (38x38, img.ad-img, window.open(jump_url)) + .line
//        > .palette-button-adcard.pop-ad (initial state hidden by its own rule)
//   .palette-button-wrap > .watchlater-pip-button / .flexible-roll-btn
//   main > .feed-roll-btn
// v1.0.2 matched only .palette-button-adcard, so the closed-state .btn-ad stayed
// visible/clickable inside .fixed-card. v1.0.3 adds scoped pageAds selectors
// `.palette-button-wrap .fixed-card` (whole wrapper) and `.palette-button-wrap .btn-ad`.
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

const BASELINE_ZIP = path.join(WORKSPACE, 'tests', 'fixtures', 'baselines', 'BiliClean-v1.0.2.zip');
const BASELINE_SHA256 = '46ca50e89e3507c815ec4dfadb2fcc02a5e3713f62c32d18f3c3479423f5eefd';
const FIXTURE_URL = 'https://www.bilibili.com/?qa-fixed-ad=1';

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

async function openFixedAd(t) {
  const page = await context.newPage();
  t.after(async () => {
    try {
      await page.close();
    } catch {}
  });
  const tracked = trackPage(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(FIXTURE_URL, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__qaFixedAd && document.querySelector('#qa-fixed-card'), null, { timeout: 3000 });
  return { page, tracked };
}

async function readState(page) {
  return await page.evaluate(() => {
    const vis = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return { exists: false, visible: false };
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const visible = cs.display !== 'none' && cs.visibility !== 'hidden' && cs.visibility !== 'collapse' && Number(cs.opacity) !== 0 && r.width > 0 && r.height > 0;
      return {
        exists: true,
        display: cs.display,
        visibility: cs.visibility,
        pointerEvents: cs.pointerEvents,
        visible,
        x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height)
      };
    };
    return {
      fixedCard: vis('#qa-fixed-card'),
      btnAd: vis('#qa-btn-ad'),
      btnImg: vis('#qa-btn-ad-img'),
      line: vis('#qa-fixed-line'),
      popAd: vis('#qa-fixed-pop-ad'),
      portalCard: vis('#qa-adcard-portal-card'),
      portal: vis('#qa-adcard-portal'),
      watchlater: vis('#qa-watchlater'),
      flexible: vis('#qa-flexible-roll'),
      feedRoll: vis('#qa-feed-roll'),
      unrelatedBtnAd: vis('#qa-unrelated-btn-ad'),
      unrelatedFixedCard: vis('#qa-unrelated-fixed-card'),
      inDom: {
        fixedCard: !!document.querySelector('#qa-fixed-card'),
        btnAd: !!document.querySelector('#qa-fixed-card > #qa-btn-ad'),
        btnImg: !!document.querySelector('#qa-btn-ad-img'),
        line: !!document.querySelector('#qa-fixed-card > #qa-fixed-line'),
        popAd: !!document.querySelector('#qa-fixed-pop-ad'),
        portalCard: !!document.querySelector('#qa-adcard-portal-card'),
      },
      hiddenRoots: [...document.querySelectorAll('[data-biliclean-hidden]')].map((e) => ({
        id: e.id, cls: String(e.className), category: e.getAttribute('data-biliclean-hidden')
      })),
      clicks: {
        opens: window.__qaFixedAd.opens.slice(),
        adClicks: window.__qaFixedAd.adClicks.slice(),
        normalClicks: window.__qaFixedAd.normalClicks.slice()
      }
    };
  });
}

async function waitHidden(page) {
  await page.waitForFunction(() => {
    const f = document.querySelector('#qa-fixed-card');
    const p = document.querySelector('#qa-adcard-portal-card');
    return f && p && getComputedStyle(f).display === 'none' && getComputedStyle(p).display === 'none';
  }, null, { timeout: 3500 });
  // let the scan apply all attributes
  await page.waitForTimeout(120);
}

async function waitRestored(page) {
  await page.waitForFunction(() => {
    const f = document.querySelector('#qa-fixed-card');
    const b = document.querySelector('#qa-btn-ad');
    const p = document.querySelector('#qa-adcard-portal-card');
    return f && b && p && getComputedStyle(f).display !== 'none' && b.getBoundingClientRect().width === 38 && b.getBoundingClientRect().height === 38 && getComputedStyle(p).display !== 'none';
  }, null, { timeout: 3500 });
  await page.waitForTimeout(120);
}

async function extensionStatus(page, worker = sw) {
  const tabId = await getPageTabId(worker, page);
  const res = await getStatus(worker, tabId);
  assert.ok(res && res.ok === true && res.status, `extension status unavailable: ${JSON.stringify(res)}`);
  return res.status;
}

async function adHitPoints(page) {
  return await page.evaluate(() => {
    const hits = [];
    const seen = new Set();
    for (let y = 6; y < window.innerHeight; y += 8) {
      for (let x = 6; x < window.innerWidth; x += 8) {
        const el = document.elementFromPoint(x, y);
        if (!el) continue;
        const ad = el.closest('[data-qa-ad-click]');
        if (!ad) continue;
        const key = ad.getAttribute('data-qa-ad-click');
        if (!seen.has(key)) {
          seen.add(key);
          hits.push({ id: key, x, y, tag: el.tagName, cls: String(el.className) });
        }
      }
    }
    return hits;
  });
}

test('v1.0.3 fixed-ad: palette FixedAdCard closed state (.fixed-card > .btn-ad + .line) and both old adcards are hidden; normal palette buttons stay visible/clickable; no ad hit-point remains', async (t) => {
  const { page, tracked } = await openFixedAd(t);
  await waitHidden(page);
  const s = await readState(page);

  // whole FixedAdCard wrapper and its children (icon, img, divider, hidden pop-ad) are gone
  assert.equal(s.fixedCard.visible, false, 'wrapper .fixed-card must be invisible');
  assert.equal(s.fixedCard.display, 'none', 'wrapper .fixed-card should be display:none (not merely covered)');
  assert.equal(s.fixedCard.width, 0, 'wrapper .fixed-card must not occupy layout space');
  assert.equal(s.fixedCard.height, 0);
  assert.equal(s.btnAd.visible, false, '.btn-ad ad icon must be invisible');
  assert.equal(s.btnAd.width, 0);
  assert.equal(s.btnAd.height, 0);
  assert.equal(s.btnImg.visible, false);
  assert.equal(s.btnImg.width, 0);
  assert.equal(s.line.visible, false, '.line empty shell must be hidden');
  assert.equal(s.line.height, 0);
  assert.equal(s.popAd.visible, false, '.palette-button-adcard.pop-ad must stay hidden');
  assert.equal(s.portalCard.visible, false, 'adcard portal .palette-button-adcard.is-bottom must stay hidden');
  // The transparent portal layer itself may stay (real CSS), but it must never intercept clicks.
  assert.equal(s.portal.exists, true);
  assert.equal(s.portal.pointerEvents, 'none', '.adcard portal must remain pointer-events:none');
  // hidden, not removed
  for (const key of Object.keys(s.inDom)) assert.equal(s.inDom[key], true, `${key} must still exist in DOM (hide, do not remove)`);
  assert.deepEqual(s.hiddenRoots.map((h) => h.id).sort(), ['qa-adcard-portal-card', 'qa-fixed-card'].sort());

  // normal palette / feed controls remain fully visible
  for (const key of ['watchlater', 'flexible', 'feedRoll', 'unrelatedBtnAd', 'unrelatedFixedCard']) {
    assert.equal(s[key].visible, true, `${key} must remain visible`);
    assert.equal(s[key].width > 0 && s[key].height > 0, true, `${key} keeps a real hit area`);
  }
  assert.equal(s.watchlater.width, 40);
  assert.equal(s.flexible.width, 40);
  assert.equal(s.feedRoll.width, 92);

  // no viewport sample point hits any ad node, despite the ad nodes still existing
  assert.deepEqual(await adHitPoints(page), [], 'no elementFromPoint sample may land on an ad icon/card');
  assert.deepEqual(s.clicks.opens, []);

  // normal controls are actually clickable (not blocked by a leftover invisible layer)
  await page.locator('#qa-watchlater').click();
  await page.locator('#qa-flexible-roll').click();
  await page.locator('#qa-feed-roll').click();
  await page.locator('#qa-unrelated-btn-ad').click();
  const afterClicks = (await readState(page)).clicks;
  assert.deepEqual(afterClicks.normalClicks, ['watchlater', 'flexible-roll', 'feed-roll', 'unrelated-btn-ad']);
  assert.deepEqual(afterClicks.opens, [], 'clicking normal controls must never open the ad');
  assert.deepEqual(afterClicks.adClicks, []);

  const st = await extensionStatus(page);
  assert.deepEqual(st.counts, { total: 2, byCategory: { promoVideos: 0, banners: 0, pageAds: 2, courseCards: 0 } }, 'pageAds count = fixed-card root + portal adcard root (fixed-card children not double-counted)');
  assert.deepEqual(tracked.errors, []);
  assert.deepEqual(tracked.consoleErrors, []);
});

test('v1.0.3 fixed-ad: pageAds OFF restores .fixed-card/.btn-ad/.line and both big adcards; clicking the real icon opens the ad; pageAds ON hides it again and the same click point no longer opens the ad', async (t) => {
  const { page, tracked } = await openFixedAd(t);
  await waitHidden(page);

  await setStorageSettings(sw, settingsWith({ pageAds: false }));
  await waitRestored(page);
  let s = await readState(page);
  for (const key of ['fixedCard', 'btnAd', 'btnImg', 'line', 'popAd', 'portalCard']) {
    assert.equal(s[key].visible, true, `${key} must be visible again when pageAds=false`);
  }
  assert.equal(s.btnAd.width, 38, '.btn-ad restored to its real 38x38 size');
  assert.equal(s.btnAd.height, 38);
  assert.ok(s.fixedCard.height >= 70, `fixed-card restored with icon + divider (height=${s.fixedCard.height})`);
  assert.equal(s.popAd.width, 360);
  assert.equal(s.portalCard.width, 360);
  assert.equal(s.portal.pointerEvents, 'none');
  for (const key of ['watchlater', 'flexible', 'feedRoll', 'unrelatedBtnAd', 'unrelatedFixedCard']) assert.equal(s[key].visible, true, `${key} still visible with pageAds=false`);
  let st = await extensionStatus(page);
  assert.equal(st.counts.byCategory.pageAds, 0, 'no pageAds filtered when pageAds=false');
  assert.equal(st.enabled, true);

  // Real click on the restored .btn-ad advertises a window.open(jump_url) call.
  const center = await page.evaluate(() => {
    const r = document.querySelector('#qa-btn-ad').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  const hit = await page.evaluate(({ x, y }) => {
    const el = document.elementFromPoint(x, y);
    return el ? { inBtnAd: !!el.closest('#qa-btn-ad'), tag: el.tagName, cls: String(el.className) } : null;
  }, center);
  assert.equal(hit.inBtnAd, true, 'center of .btn-ad must be hit-testable in restored state');
  await page.mouse.click(center.x, center.y);
  await page.waitForTimeout(80);
  s = await readState(page);
  assert.equal(s.clicks.opens.length, 1, 'restored ad icon click must call window.open exactly once');
  assert.match(s.clicks.opens[0], /game-ad\.example\.invalid\/btn-ad$/);
  assert.deepEqual(s.clicks.adClicks, ['btn-ad']);

  // Turn pageAds back on: everything is hidden again; clicking the same viewport
  // coordinates must not reach any ad / call window.open again.
  await setStorageSettings(sw, { ...DEFAULT_SETTINGS });
  await waitHidden(page);
  s = await readState(page);
  assert.equal(s.btnAd.visible, false);
  assert.equal(s.fixedCard.visible, false);
  assert.equal(s.popAd.visible, false);
  assert.equal(s.portalCard.visible, false);
  const hitAfter = await page.evaluate(({ x, y }) => {
    const el = document.elementFromPoint(x, y);
    return el ? { inAd: !!el.closest('[data-qa-ad-click]'), tag: el.tagName, cls: String(el.className) } : null;
  }, center);
  assert.equal(hitAfter.inAd, false, 'after re-hiding, the old icon centre must not hit an ad');
  await page.mouse.click(center.x, center.y);
  await page.waitForTimeout(80);
  const afterClick = await readState(page);
  assert.equal(afterClick.clicks.opens.length, 1, 'clicking the old icon coordinates must not open the ad again');
  assert.equal(afterClick.clicks.adClicks.length, 1);
  st = await extensionStatus(page);
  assert.equal(st.counts.byCategory.pageAds, 2, 're-enabled pageAds counts both ad roots again');
  assert.deepEqual(tracked.errors, []);
  assert.deepEqual(tracked.consoleErrors, []);
});

test('v1.0.3 fixed-ad: master switch OFF restores the same fixed-ad structure; ON hides it again; counts follow', async (t) => {
  const { page, tracked } = await openFixedAd(t);
  await waitHidden(page);
  assert.equal((await extensionStatus(page)).counts.byCategory.pageAds, 2);

  await setStorageSettings(sw, settingsWith({ enabled: false }));
  await waitRestored(page);
  let s = await readState(page);
  for (const key of ['fixedCard', 'btnAd', 'popAd', 'portalCard', 'watchlater', 'flexible', 'feedRoll']) {
    assert.equal(s[key].visible, true, `${key} restored with master off`);
  }
  let st = await extensionStatus(page);
  assert.equal(st.enabled, false);
  assert.equal(st.counts.total, 0);
  assert.equal(st.counts.byCategory.pageAds, 0);

  await setStorageSettings(sw, { ...DEFAULT_SETTINGS });
  await waitHidden(page);
  s = await readState(page);
  for (const key of ['fixedCard', 'btnAd', 'popAd', 'portalCard']) assert.equal(s[key].visible, false, `${key} hidden again after master on`);
  for (const key of ['watchlater', 'flexible', 'feedRoll', 'unrelatedBtnAd']) assert.equal(s[key].visible, true, `${key} stays visible after master on`);
  st = await extensionStatus(page);
  assert.equal(st.enabled, true);
  assert.equal(st.counts.byCategory.pageAds, 2);
  assert.deepEqual(await adHitPoints(page), []);
  assert.deepEqual(tracked.errors, []);
  assert.deepEqual(tracked.consoleErrors, []);
});

test('v1.0.3 fixed-ad: the new selectors are scoped to palette-button-wrap — unrelated .btn-ad / .fixed-card outside it are not harmed; normal buttons remain clickable', async (t) => {
  const { page, tracked } = await openFixedAd(t);
  await waitHidden(page);
  let s = await readState(page);
  assert.equal(s.unrelatedBtnAd.visible, true, 'ordinary .btn-ad outside palette-button-wrap must not be hidden');
  assert.equal(s.unrelatedFixedCard.visible, true, 'ordinary .fixed-card outside palette-button-wrap must not be hidden');
  assert.ok(s.unrelatedBtnAd.width > 0 && s.unrelatedFixedCard.width > 0);

  // They are genuinely clickable and not covered by the hidden fixed-card.
  await page.locator('#qa-unrelated-btn-ad').click();
  const after = (await readState(page)).clicks;
  assert.deepEqual(after.normalClicks, ['unrelated-btn-ad']);
  assert.deepEqual(after.opens, []);
  // The hidden palette fixed-card is the only .fixed-card in a palette wrap that disappears.
  const paletteFixedCount = await page.evaluate(() => document.querySelectorAll('.palette-button-wrap .fixed-card').length);
  assert.equal(paletteFixedCount, 1);
  assert.equal(s.hiddenRoots.filter((h) => /fixed-card/.test(h.cls)).length, 1);
  assert.deepEqual(tracked.errors, []);
  assert.deepEqual(tracked.consoleErrors, []);
});

test('regression proof: v1.0.2 baseline leaves the palette .fixed-card > .btn-ad visible and clickable (opens the ad); visible old adcards are already hidden', async () => {
  assert.ok(fs.existsSync(BASELINE_ZIP), 'v1.0.2 known-bad baseline zip must exist under tests/fixtures/baselines');
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(BASELINE_ZIP)).digest('hex'), BASELINE_SHA256, 'baseline must be the exact v1.0.2 delivery zip');
  const z = new AdmZip(BASELINE_ZIP);
  assert.equal(JSON.parse(z.getEntry('manifest.json').getData().toString('utf8')).version, '1.0.2');

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'biliclean-v102-fixed-ad-'));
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
      await page.goto(FIXTURE_URL, { waitUntil: 'load' });
      await page.waitForFunction(() => window.__qaFixedAd && document.querySelector('#qa-btn-ad'));
      // v1.0.2 already hides the two .palette-button-adcard elements...
      await page.waitForFunction(() => {
        const a = document.querySelector('#qa-fixed-pop-ad');
        const b = document.querySelector('#qa-adcard-portal-card');
        return a && b && getComputedStyle(a).display === 'none' && getComputedStyle(b).display === 'none';
      }, null, { timeout: 3000 });
      await page.waitForTimeout(120);
      let s = await readState(page);
      assert.equal(s.popAd.visible, false);
      assert.equal(s.portalCard.visible, false);
      // ...but the closed-state .fixed-card and .btn-ad remain visible & clickable.
      assert.equal(s.fixedCard.visible, true, 'v1.0.2 must fail the new acceptance: .fixed-card still visible');
      assert.equal(s.btnAd.visible, true, 'v1.0.2 must fail: .btn-ad still visible');
      assert.equal(s.btnAd.width, 38);
      assert.equal(s.btnAd.height, 38);
      assert.equal(s.btnImg.visible, true, 'the ad icon img is visible in v1.0.2');
      assert.equal(s.line.visible, true);
      const hits = await adHitPoints(page);
      assert.ok(hits.some((h) => h.id === 'btn-ad'), `v1.0.2 must expose a hit-testable btn-ad hotspot; got ${JSON.stringify(hits)}`);
      const center = await page.evaluate(() => {
        const r = document.querySelector('#qa-btn-ad').getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      await page.screenshot({ path: path.join(WORKSPACE, 'tests', 'artifacts', 'e2e', 'fixed-ad-v102-baseline.png') });
      await page.mouse.click(center.x, center.y);
      await page.waitForTimeout(100);
      s = await readState(page);
      assert.equal(s.clicks.opens.length, 1, 'clicking the visible v1.0.2 .btn-ad triggers window.open');
      assert.match(s.clicks.opens[0], /game-ad\.example\.invalid\/btn-ad$/);
      assert.deepEqual(s.clicks.adClicks, ['btn-ad']);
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
