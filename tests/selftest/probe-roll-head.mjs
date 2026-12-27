// Manual probe for v1.0.5 roll-head fixtures. Not part of npm test.
import { launchBiliClean, installFixtureRoutes, getServiceWorker, trackPage, setStorageSettings, getPageTabId, getStatus } from '../helpers/e2e-harness.mjs';
import { DEFAULT_SETTINGS, settingsWith } from '../helpers/extension-files.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const launch = await launchBiliClean();
try {
  const { context } = launch;
  await installFixtureRoutes(context);
  const sw = await getServiceWorker(context);
  await setStorageSettings(sw, { ...DEFAULT_SETTINGS });
  const page = await context.newPage();
  const tracked = trackPage(page);
  let statusSeq = 0;
  const info = () => page.evaluate(() => {
    const grid = document.querySelector('#layout-grid');
    if (!grid) return { noGrid: true, url: location.href };
    const isVis = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); if (r.width <= 0 || r.height <= 0) return false; for (let n = el; n && n.nodeType === 1; n = n.parentElement) { const c = getComputedStyle(n); if (c.display === 'none' || c.visibility === 'hidden' || c.visibility === 'collapse') return false; } return true; };
    const loaded = (c) => { const t = c.querySelector('.bili-video-card__info--tit'); return !!(t && t.textContent.trim()); };
    const head = [...grid.children].filter((e) => e.classList.contains('feed-card'));
    const p = [...grid.children].filter((e) => e.classList.contains('bili-feed-card'));
    const hv = [];
    for (const fc of head) for (const c of fc.querySelectorAll('.bili-video-card')) if (isVis(c) && loaded(c)) hv.push(c.getAttribute('data-qa-card'));
    const tops = [...new Set(head.filter(isVis).map((e) => Math.round(e.getBoundingClientRect().top)))].sort((a, b) => a - b);
    return {
      url: location.href,
      group: window.__qaRoll ? window.__qaRoll.groupIndex : null,
      generation: window.__qaRoll ? window.__qaRoll.generation : null,
      swaps: window.__qaRoll ? window.__qaRoll.swaps : null,
      headCount: head.length,
      head: head.map((e) => ({ id: e.id, kind: e.getAttribute('data-qa-kind'), disp: getComputedStyle(e).display, vis: isVis(e), rev: e.getAttribute('data-biliclean-revealed'), hid: e.getAttribute('data-biliclean-hidden'), top: Math.round(e.getBoundingClientRect().top) })),
      revealed: head.filter((e) => e.hasAttribute('data-biliclean-revealed')).map((e) => e.id),
      visibleLoadHead: hv,
      pCount: p.length,
      pTops: [...new Set(p.map((e) => Math.round(e.getBoundingClientRect().top)))].slice(0, 5),
      pFirst: p[0] ? { id: p[0].id, top: Math.round(p[0].getBoundingClientRect().top), display: getComputedStyle(p[0]).display, revealed: p[0].getAttribute('data-biliclean-revealed'), hidden: p[0].getAttribute('data-biliclean-hidden') } : null,
      rowTops: tops,
      hiddenRoots: [...document.querySelectorAll('[data-biliclean-hidden]')].map((e) => ({ id: e.id, cat: e.getAttribute('data-biliclean-hidden') })),
      feedFixed: grid.hasAttribute('data-biliclean-feed-fixed'),
      feed: window.__qaFeed ? { visible: window.__qaFeed.visibleCardCount(), ids: window.__qaFeed.visibleCardIds(), batches: window.__qaFeed.batches.length, scrollEvents: window.__qaFeed.scrollEvents, loadRequests: window.__qaFeed.loadRequests, scrollY: scrollY, anchor: window.__qaFeed.anchorInfo(), grid: window.__qaFeed.gridInfo() } : null
    };
  });
  const status = async () => {
    const tabId = await getPageTabId(sw, page);
    const res = await getStatus(sw, tabId);
    return res.ok ? res.status.counts : res;
  };

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('https://www.bilibili.com/?qa-roll=4col', { waitUntil: 'load' });
  await sleep(1000);
  console.log('MAIN-4 INITIAL', JSON.stringify(await info(), null, 1));
  console.log('status', JSON.stringify(await status()));
  await page.screenshot({ path: 'artifacts/e2e/roll-head-probe-initial.png' });

  for (const label of ['click1-groupA', 'click2-groupB', 'click3-group0']) {
    await page.click('#qa-roll-btn');
    await sleep(1000);
    console.log('MAIN-4 ' + label, JSON.stringify(await info(), null, 1));
    console.log('status', JSON.stringify(await status()));
    if (label === 'click1-groupA') await page.screenshot({ path: 'artifacts/e2e/roll-head-probe-groupA.png' });
    if (label === 'click2-groupB') await page.screenshot({ path: 'artifacts/e2e/roll-head-probe-groupB.png' });
  }
  await page.evaluate(() => window.__qaRoll.rerender());
  await sleep(700);
  console.log('MAIN-4 rerender', JSON.stringify(await info(), null, 1));

  await page.goto('https://www.bilibili.com/?qa-roll=5col', { waitUntil: 'load' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(700);
  console.log('MAIN-5 INITIAL', JSON.stringify(await info(), null, 1));
  await page.click('#qa-roll-btn');
  await sleep(1000);
  console.log('MAIN-5 click1-groupA', JSON.stringify(await info(), null, 1));
  console.log('status', JSON.stringify(await status()));
  await page.screenshot({ path: 'artifacts/e2e/roll-head-5col-probe.png' });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('https://www.bilibili.com/?qa-roll=autofill', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__qaFeed, null, { timeout: 3000 });
  for (const ms of [0, 500, 1200, 2500, 4000]) {
    await sleep(ms === 0 ? 0 : 300);
    console.log('AUTOFILL-FALLBACK +' + ms, JSON.stringify(await info()));
  }
  console.log('status', JSON.stringify(await status()));
  console.log('errors', tracked.errors, tracked.consoleErrors);
} finally { await launch.close(); }
