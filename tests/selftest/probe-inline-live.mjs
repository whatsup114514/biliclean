// Manual probe for v1.0.4 inline-live fixtures. Not part of npm test.
import { launchBiliClean, installFixtureRoutes, getServiceWorker, trackPage, setStorageSettings, getPageTabId, getStatus } from '../helpers/e2e-harness.mjs';
import { DEFAULT_SETTINGS, settingsWith } from '../helpers/extension-files.mjs';

const launch = await launchBiliClean();
try {
  const { context } = launch;
  await installFixtureRoutes(context);
  const sw = await getServiceWorker(context);
  await setStorageSettings(sw, { ...DEFAULT_SETTINGS });
  const page = await context.newPage();
  const tracked = trackPage(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  const info = async () => page.evaluate(() => {
    const $ = (s) => document.querySelector(s);
    const vis = (el) => { if (!el) return null; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return { display: cs.display, w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y), visible: cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0 }; };
    return {
      hiddenRoots: [...document.querySelectorAll('[data-biliclean-hidden]')].map((e) => ({ id: e.id, cls: String(e.className), cat: e.getAttribute('data-biliclean-hidden') })),
      wrap1: vis($('#inline-live-wrap-1') || $('#autofill-live-wrap-1')),
      live1: vis($('#inline-live-1') || $('#autofill-live-1')),
      normalDirect1: vis($('#normal-direct-01')),
      normalWrapped: vis($('#normal-wrapped-01') || $('#normal-feed-wrap-1')),
      normalLiveText: vis($('#normal-live-text')),
      nonrcmdInGrid: vis($('#nonrcmd-live-in-grid')),
      nonrcmdWrap: vis($('#nonrcmd-live-wrap')),
      standalone: vis($('#live-standalone-1')),
      feedState: window.__qaFeed ? { visible: window.__qaFeed.visibleCardCount(), ids: window.__qaFeed.visibleCardIds(), batches: window.__qaFeed.batches, scrollEvents: window.__qaFeed.scrollEvents, scrollY: window.scrollY, maxScrollY: window.__qaFeed.maxScrollY, generation: window.__qaFeed.generation, anchor: window.__qaFeed.anchorInfo(), grid: window.__qaFeed.gridInfo(), errors: window.__qaFeed.errors } : null,
      pageErrors: window.__qaInlineLiveErrors || []
    };
  });
  const statusOf = async () => { const tabId = await getPageTabId(sw, page); return await getStatus(sw, tabId); };

  await page.goto('https://www.bilibili.com/?qa-inline-live=1', { waitUntil: 'load' });
  await page.waitForTimeout(700);
  console.log('PURE DEFAULT', JSON.stringify(await info(), null, 1));
  console.log('PURE STATUS', JSON.stringify(await statusOf()));
  await page.screenshot({ path: 'artifacts/e2e/inline-live-probe-default.png' });

  await setStorageSettings(sw, settingsWith({ promoVideos: false }));
  await page.waitForTimeout(500);
  console.log('PURE PROMO OFF', JSON.stringify(await info(), null, 1));
  await page.screenshot({ path: 'artifacts/e2e/inline-live-probe-promo-off.png' });
  await setStorageSettings(sw, { ...DEFAULT_SETTINGS });
  await page.waitForTimeout(500);

  await page.goto('https://www.bilibili.com/?qa-autofill=inline-live', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__qaFeed, null, { timeout: 3000 });
  for (const ms of [0, 200, 600, 1200, 3000, 5000]) {
    if (ms) await page.waitForTimeout(ms - (globalThis.__prev || 0));
    globalThis.__prev = ms;
    console.log('SYNERGY +' + ms, JSON.stringify(await info()));
    if (ms === 0 || ms === 600) console.log(' status', JSON.stringify(await statusOf()));
  }
  await page.screenshot({ path: 'artifacts/e2e/inline-live-probe-autofill.png' });
  console.log('pageErrors', tracked.errors, tracked.consoleErrors);
} finally { await launch.close(); }
