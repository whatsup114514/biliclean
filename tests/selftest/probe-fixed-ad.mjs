// Manual probe for the v1.0.3 fixed-ad fixture. Not part of npm test.
import { launchBiliClean, installFixtureRoutes, getServiceWorker, trackPage, getPageTabId, getStatus, setStorageSettings } from '../helpers/e2e-harness.mjs';
import { settingsWith, DEFAULT_SETTINGS } from '../helpers/extension-files.mjs';

const launch = await launchBiliClean();
try {
  const { context } = launch;
  await installFixtureRoutes(context);
  const sw = await getServiceWorker(context);
  await setStorageSettings(sw, { ...DEFAULT_SETTINGS });
  const page = context.pages()[0];
  const tracked = trackPage(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('https://www.bilibili.com/?qa-fixed-ad=1', { waitUntil: 'load' });
  await page.waitForTimeout(500);
  const snap = () => page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const vis = (el) => { if (!el) return null; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return { display: cs.display, visibility: cs.visibility, pointerEvents: cs.pointerEvents, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), visible: cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0 }; };
    return {
      fixedCard: vis(q('#qa-fixed-card')), btnAd: vis(q('#qa-btn-ad')), line: vis(q('#qa-fixed-line')),
      popAd: vis(q('#qa-fixed-pop-ad')), portalCard: vis(q('#qa-adcard-portal-card')), portal: vis(q('#qa-adcard-portal')),
      watchlater: vis(q('#qa-watchlater')), flex: vis(q('#qa-flexible-roll')), feed: vis(q('#qa-feed-roll')),
      unrelatedBtn: vis(q('#qa-unrelated-btn-ad')), unrelatedFixed: vis(q('#qa-unrelated-fixed-card')),
      hiddenAttrs: [...document.querySelectorAll('[data-biliclean-hidden]')].map((e) => ({ id: e.id, cls: e.className, attr: e.getAttribute('data-biliclean-hidden') })),
      state: window.__qaFixedAd,
      bodyScroll: { y: scrollY, h: document.documentElement.scrollHeight },
    };
  });
  console.log('DEFAULT', JSON.stringify(await snap(), null, 1));
  const tabId = await getPageTabId(sw, page);
  console.log('status', JSON.stringify(await getStatus(sw, tabId)));
  await page.screenshot({ path: 'artifacts/e2e/fixed-ad-probe-default.png' });

  await setStorageSettings(sw, settingsWith({ pageAds: false }));
  await page.waitForTimeout(500);
  console.log('PAGEADS OFF', JSON.stringify(await snap(), null, 1));
  await page.screenshot({ path: 'artifacts/e2e/fixed-ad-probe-pageads-off.png' });
  const center = await page.evaluate(() => { const r = document.querySelector('#qa-btn-ad').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  console.log('center', center, 'hit', await page.evaluate(({ x, y }) => { const e = document.elementFromPoint(x, y); return e ? e.tagName + '.' + e.className + ' / ' + e.id : null; }, center));
  await page.mouse.click(center.x, center.y);
  await page.waitForTimeout(100);
  console.log('after click state', JSON.stringify(await page.evaluate(() => window.__qaFixedAd)));
  await setStorageSettings(sw, { ...DEFAULT_SETTINGS });
  await page.waitForTimeout(500);
  console.log('BACK ON', JSON.stringify(await snap(), null, 1));
  await page.mouse.click(center.x, center.y);
  await page.waitForTimeout(100);
  console.log('after same-point click state', JSON.stringify(await page.evaluate(() => window.__qaFixedAd)));
  console.log('pageErrors', tracked.errors, tracked.consoleErrors);
} finally { await launch.close(); }
