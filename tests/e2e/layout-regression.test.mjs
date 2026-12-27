// v1.0.1 regression: first-load home feed rows drift when Bilibili hydrates
// the grid with mixed direct-child types and the extension hides the carousel.
//
// Fixture CSS carries the real Bilibili grid/nth-of-type breakpoint rules
// (4 columns <1400px, 5 columns >=1400px; margin-top 40/22 (24) px at the same
// nth-of-type thresholds).  Only the layout is simulated; all text is synthetic.
//
// The v1.0.0 code is kept as a known-bad snapshot inside tests/fixtures/baselines
// and is run in the last test to prove these assertions really catch the bug.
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
  waitForCounts,
  waitForPageStatus,
  setStorageSettings,
  removeDirWithRetry,
} from '../helpers/e2e-harness.mjs';
import { DEFAULT_SETTINGS, settingsWith, WORKSPACE } from '../helpers/extension-files.mjs';
import { measureLayout, analyzeAlignedLayout, describeLayoutAnalysis, compareToBaseline, waitTwoFrames } from '../helpers/layout.mjs';

const LAYOUTS = [
  { fixture: 'layout-4col', width: 1280, columns: 4, visible: 17 },
  { fixture: 'layout-4col', width: 1366, columns: 4, visible: 17 },
  { fixture: 'layout-4col', width: 1399, columns: 4, visible: 17 },
  { fixture: 'layout-5col', width: 1400, columns: 5, visible: 23 },
  { fixture: 'layout-5col', width: 1440, columns: 5, visible: 23 },
  { fixture: 'layout-5col', width: 1600, columns: 5, visible: 23 },
];

const BASELINE_ZIP = path.join(WORKSPACE, 'tests', 'fixtures', 'baselines', 'BiliClean-v1.0.0.zip');
const BASELINE_SHA256 = 'df467ca4c04ea952a5c862dad03385f18225f4ac28d7e5ed3d76353751818502';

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

async function openLayout(t, width, slug) {
  const page = await context.newPage();
  t.after(async () => {
    try {
      await page.close();
    } catch {}
  });
  const tracked = trackPage(page);
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`https://www.bilibili.com/qa-${slug}.html`, { waitUntil: 'load' });
  return { page, tracked };
}

async function openBaselineOrigin(t, width, slug) {
  const page = await context.newPage();
  t.after(async () => {
    try {
      await page.close();
    } catch {}
  });
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`https://example.com/qa-${slug}.html`, { waitUntil: 'load' });
  await page.waitForTimeout(80);
  return page;
}

function assertAligned(m, columns, expectedVisible, label) {
  const a = analyzeAlignedLayout(m, columns);
  assert.deepEqual(a.issues, [], `${label}\n${describeLayoutAnalysis(a)}`);
  if (expectedVisible !== null && expectedVisible !== undefined) {
    assert.equal(a.visibleCount, expectedVisible, `${label}: visible direct-child count`);
  }
  return a;
}

for (const { fixture, width, columns, visible } of LAYOUTS) {
  test(`v1.0.1 layout: ${fixture} @${width}px (${columns} columns) — mixed direct children stay row-aligned after carousel hidden`, async (t) => {
    const { page, tracked } = await openLayout(t, width, fixture);
    const state = await waitForCounts(sw, page, { total: 4, banners: 4, promoVideos: 0, pageAds: 0, courseCards: 0 }, { timeout: 8000 });
    assert.equal(state.flat.enabled, true);
    await waitTwoFrames(page);
    await page.waitForTimeout(120);
    const m = await measureLayout(page);
    assert.equal(m.grid.display, 'grid');
    assert.equal(m.grid.feedFixedAttr, true, 'grid should be marked as compensated while the carousel is hidden');
    const a = assertAligned(m, columns, visible, `${fixture} @${width}`);
    // Every visible child must resolve to the correct column with zero extra top margin.
    for (const c of m.children.filter((x) => x.visible)) {
      assert.equal(c.marginTop, '0px', `${c.qaCard}: margin-top should be zeroed (was ${c.marginTop})`);
    }
    // Row top must advance by card height + the real 20px grid gap, every row.
    for (const row of a.rows) {
      if (row.gapBefore !== undefined) assert.ok(Math.abs(row.gapBefore - 20) <= 0.75, `row ${row.index}: gap ${row.gapBefore}`);
    }
    // The fixture deliberately mixes direct child types; assert that mix really is present and visible.
    const visibleClasses = new Set(m.children.filter((c) => c.visible).map((c) => c.cls.split(' ')[0]));
    for (const required of ['feed-card', 'bili-video-card', 'load-more-anchor']) {
      assert.ok(visibleClasses.has(required), `fixture should exercise visible direct .${required} (got ${[...visibleClasses]})`);
    }
    if (width >= 1400) assert.ok(visibleClasses.has('bili-feed-card'), '5-col fixture should exercise direct .bili-feed-card');
    assert.deepEqual(tracked.errors, [], 'pageerror');
    assert.deepEqual(tracked.consoleErrors, [], 'console.error');
  });
}

for (const { fixture, width, columns } of [LAYOUTS[0], LAYOUTS[4]]) {
  test(`v1.0.1 layout: banners OFF restores the unfiltered baseline layout (${fixture} @${width}px)`, async (t) => {
    const { page, tracked } = await openLayout(t, width, fixture);
    await waitForCounts(sw, page, { total: 4, banners: 4 }, { timeout: 8000 });
    await waitTwoFrames(page);
    const baseline = await openBaselineOrigin(t, width, fixture);
    const baselineM = await measureLayout(baseline);

    // Turn banners off: recommended-swipe (+ floor-single-card) must come back;
    // the grid compensation attribute must be removed; geometry must match the
    // no-extension page exactly (this is the user's "original layout").
    await setStorageSettings(sw, settingsWith({ banners: false }));
    await waitForCounts(sw, page, { total: 0, banners: 0 }, { timeout: 8000 });
    await waitTwoFrames(page);
    await page.waitForTimeout(150);
    const offM = await measureLayout(page);
    assert.equal(offM.children[0].visible, true, 'recommended-swipe visible again when banners off');
    assert.equal(offM.grid.feedFixedAttr, false, 'grid compensation removed when banners off');
    const diffs = compareToBaseline(offM, baselineM);
    assert.deepEqual(diffs, [], `banners-off layout differs from the no-extension baseline:\n${diffs.join('\n')}`);
    assert.ok(offM.children.some((c) => /floor-single-card/.test(c.cls) && c.visible), 'floor cards visible again when banners off');

    // Turning banners on again must restore the compensated, aligned state.
    await setStorageSettings(sw, { ...DEFAULT_SETTINGS });
    await waitForCounts(sw, page, { total: 4, banners: 4 }, { timeout: 8000 });
    await waitTwoFrames(page);
    await page.waitForTimeout(150);
    const onM = await measureLayout(page);
    assert.equal(onM.grid.feedFixedAttr, true);
    assert.ok(!onM.children[0].visible, 'recommended-swipe hidden again');
    assertAligned(onM, columns, fixture === 'layout-4col' ? 17 : 23, `${fixture} @${width} after banners on again`);
    assert.deepEqual(tracked.errors, []);
    assert.deepEqual(tracked.consoleErrors, []);
  });
}

for (const width of [1280, 1440]) {
  test(`v1.0.1 layout: staged/delayed hydration stays aligned at ${width}px (append → full mixed rerender → lazy append)`, async (t) => {
    const columns = width >= 1400 ? 5 : 4;
    const { page, tracked } = await openLayout(t, width, 'layout-hydrate');
    await waitForCounts(sw, page, { total: 1, banners: 1 }, { timeout: 8000 });
    await waitTwoFrames(page);
    let m = await measureLayout(page);
    assertAligned(m, columns, width >= 1400 ? 10 : 7, `hydrate @${width} stage 0 (SSR feed-cards only)`);

    const nextStage = async (stage, expectedCounts) => {
      assert.equal(await page.evaluate(() => window.__qaHydrate.next()), true);
      await page.waitForFunction((n) => window.__qaHydrate.stage === n, stage, { timeout: 5000 });
      await waitForCounts(sw, page, expectedCounts, { timeout: 8000 });
      // Give the content script's MutationObserver debounce (100ms) time to settle,
      // then require the *layout* itself to be aligned without forcing any rescan.
      await page.waitForTimeout(320);
      await waitTwoFrames(page);
      const mm = await measureLayout(page);
      assert.equal(mm.grid.feedFixedAttr, true, `stage ${stage}: grid compensation must survive hydration`);
      assertAligned(mm, columns, null, `hydrate @${width} stage ${stage}`).visibleCount;
      return mm;
    };

    // Stage 1 appends the real hydrated mix: bili-video-card / load-more-anchor / floor.
    m = await nextStage(1, { total: 4, banners: 4 });
    assert.equal(m.children.length, 24);

    // Stage 2 is a full Vue-style re-render with NO direct .feed-card at all.
    m = await nextStage(2, { total: 3, banners: 3 });
    assert.equal(await page.evaluate(() => document.querySelectorAll('#layout-grid > .feed-card').length), 0);
    assert.ok(m.children.some((c) => /bili-feed-card/.test(c.cls) && c.visible), 'stage 2 has visible direct .bili-feed-card');

    // Stage 3 is a lazy-loaded append after hydration.
    m = await nextStage(3, { total: 3, banners: 3 });
    assert.ok(m.children.length >= 28, 'stage 3 appended nodes');
    assert.deepEqual(tracked.errors, [], 'pageerror');
    assert.deepEqual(tracked.consoleErrors, [], 'console.error');
  });
}

test('regression proof: the known-bad v1.0.0 snapshot fails this layout test at 4 and 5 columns (22px/40px row splits)', async () => {
  assert.ok(fs.existsSync(BASELINE_ZIP), 'known-bad v1.0.0 baseline zip must be present under tests/fixtures/baselines');
  const sha = crypto.createHash('sha256').update(fs.readFileSync(BASELINE_ZIP)).digest('hex');
  assert.equal(sha, BASELINE_SHA256, 'baseline must be the exact v1.0.0 delivery zip');

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'biliclean-v100-baseline-'));
  let oldLaunch = null;
  try {
    new AdmZip(BASELINE_ZIP).extractAllTo(temp, true);
    oldLaunch = await launchBiliClean({ extensionDir: temp });
    await installFixtureRoutes(oldLaunch.context);
    const oldSw = await getServiceWorker(oldLaunch.context);
    const results = {};
    for (const { fixture, width, columns } of [
      { fixture: 'layout-4col', width: 1280, columns: 4 },
      { fixture: 'layout-5col', width: 1440, columns: 5 },
    ]) {
      const page = await oldLaunch.context.newPage();
      try {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`https://www.bilibili.com/qa-${fixture}.html`, { waitUntil: 'load' });
        const state = await waitForCounts(oldSw, page, { total: 4, banners: 4 }, { timeout: 8000 });
        await waitTwoFrames(page);
        await page.waitForTimeout(150);
        const m = await measureLayout(page);
        const a = analyzeAlignedLayout(m, columns);
        results[width] = { a, state: state.flat };
        assert.ok(a.issues.length > 0, `v1.0.0 baseline unexpectedly passes the layout check at ${width}px`);
        const split = a.issues.find((s) => /^row 2: same-row tops differ by/.test(s));
        assert.ok(split, `expected a row-2 top split in the v1.0.0 baseline at ${width}px; got:\n${a.issues.join('\n')}\n${describeLayoutAnalysis(a)}`);
        if (width === 1280) assert.match(split, /differ by 22px/, '4-col first-load symptom: 3 cards on top, 4th 22px lower');
        if (width === 1440) assert.match(split, /differ by 40px/, '5-col symptom: 4 cards on top, 5th 40px lower');
        assert.ok(m.grid.feedFixedAttr === true, 'v1.0.0 still had a (partial) feed-fixed attribute; the bug is its narrow CSS selector');
        assert.equal(m.children.filter((c) => c.visible).length < 30, true);
      } finally {
        await page.close().catch(() => {});
      }
    }
    console.log('v1.0.0 baseline reproduces:', Object.entries(results).map(([w, r]) => `${w}px -> ${r.a.issues[0]}`).join(' | '));
  } finally {
    if (oldLaunch) await oldLaunch.close();
    await removeDirWithRetry(temp);
  }
});
