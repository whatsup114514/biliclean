// Real-browser acceptance for the REAL action popup (chrome.action.openPopup
// from the service worker, driven over browser CDP) and settings persistence.
import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { JSDOM } from 'jsdom';
import {
  launchBiliClean,
  installFixtureRoutes,
  getServiceWorker,
  extensionPopupUrl,
  trackPage,
  getPageTabId,
  getStatus,
  waitForCounts,
  visibility,
  isShown,
  visibleCount,
  storageSettings,
  setStorageSettings,
  getBadge,
  ensureArtifactDir,
  removeDirWithRetry,
} from '../helpers/e2e-harness.mjs';
import { EXTENSION_DIR, readExtension, DEFAULT_SETTINGS, settingsWith } from '../helpers/extension-files.mjs';
import { FIXTURE_URLS, fixtureHtml, EXPECTED_COUNTS, SEARCH_AD_IDS } from '../helpers/fixtures.mjs';
import { openRealPopup, normalizeText } from '../helpers/cdp-popup.mjs';
import { pollUntil } from '../helpers/visible.mjs';

let launch;
let context;
let sw;
let popupUrl;
let artifacts;

before(async () => {
  artifacts = ensureArtifactDir();
  const ext = readExtension(EXTENSION_DIR);
  launch = await launchBiliClean();
  context = launch.context;
  await installFixtureRoutes(context);
  sw = await getServiceWorker(context);
  popupUrl = extensionPopupUrl(sw, ext.manifest);
});

after(async () => {
  await launch?.close();
});

beforeEach(async () => {
  await setStorageSettings(sw, { ...DEFAULT_SETTINGS });
});

async function newPage(t) {
  const page = await context.newPage();
  t.after(async () => {
    try {
      await page.close();
    } catch {}
  });
  return page;
}

async function openPopup(t) {
  const popup = await openRealPopup(context, sw, popupUrl);
  t.after(async () => {
    try {
      await popup.close();
    } catch {}
  });
  return popup;
}

async function waitPopupText(popup, expected, { timeout = 4500 } = {}) {
  return await pollUntil(
    async () => {
      let text;
      try {
        text = normalizeText(await popup.text());
      } catch {
        return false;
      }
      if (typeof expected === 'string') return text.includes(expected) ? text : false;
      return expected.test(text) ? text : false;
    },
    { timeout, label: `popup text ${expected}` }
  );
}

async function waitPopupExact(popup, expected, { timeout = 4500 } = {}) {
  return await pollUntil(
    async () => {
      const t = normalizeText(await popup.textOf('[data-testid="status-text"]'));
      return t === expected ? t : false;
    },
    { timeout, label: `popup status-text === ${expected}` }
  );
}

async function stat(popup, id) {
  return normalizeText(await popup.textOf(`[data-testid="${id}"]`));
}

async function waitPopupStats(popup, expected, { timeout = 4500 } = {}) {
  return await pollUntil(
    async () => {
      const values = {};
      for (const [key, value] of Object.entries(expected)) {
        const got = await stat(popup, key);
        if (got !== String(value)) return false;
        values[key] = got;
      }
      return values;
    },
    { timeout, label: `popup stats ${JSON.stringify(expected)}` }
  );
}

async function waitStored(predicate, { timeout = 3000 } = {}) {
  return pollUntil(async () => {
    const s = await storageSettings(sw);
    return s && predicate(s) ? s : false;
  }, { timeout, label: 'chrome.storage.sync settings' });
}

test('real action popup: 340px, counts/status, accessible switches, keyboard Tab+Space and dark mode', async (t) => {
  const page = await newPage(t);
  const tracked = trackPage(page);
  await page.goto(FIXTURE_URLS.home, { waitUntil: 'load' });
  const { tabId } = await waitForCounts(sw, page, { total: 5, promoVideos: 2, banners: 3 }, { timeout: 7000 });

  const popup = await openPopup(t);
  await waitPopupExact(popup, '已清理 5 处推广');
  await waitPopupStats(popup, { 'stat-total': 5, 'stat-promoVideos': 2, 'stat-banners': 3, 'stat-pageAds': 0, 'stat-courseCards': 0 });

  // Layout metrics of the REAL popup window opened by the action.
  const light = await popup.metrics();
  assert.ok(light.innerWidth >= 330 && light.innerWidth <= 390, `popup width should be about 340px (got ${light.innerWidth})`);
  assert.ok(Math.abs(light.bodyWidth - 340) <= 1, 'popup content width is 340px');
  assert.ok(Math.abs((await popup.evaluate("document.getElementById('app').getBoundingClientRect().width")) - 340) <= 1, 'popup app content width is 340px');
  assert.ok(light.scrollWidth <= light.innerWidth + 1, 'no horizontal overflow in popup');
  // Category counts must actually be readable (not merely present in hidden DOM).
  assert.equal(await popup.evaluate("document.getElementById('stats-list').hidden"), false, 'category stats list is shown for a Bilibili page');
  const popupTextVisible = normalizeText(await popup.text());
  assert.match(popupTextVisible, /推广视频\s*2/, 'visible category count 推广视频 2');
  assert.match(popupTextVisible, /首页横幅\s*3/, 'visible category count 首页横幅 3');
  assert.match(popupTextVisible, /页面广告\s*0/);
  assert.match(popupTextVisible, /搜索课程\s*0/);

  // Accessible switch semantics through the real accessibility API of DOM attributes.
  const switches = await popup.evaluate(`([...document.querySelectorAll('input[type="checkbox"]')]).map(el => {
    const label = el.getAttribute('aria-labelledby') ? document.getElementById(el.getAttribute('aria-labelledby')) : el.closest('label');
    const r = el.getBoundingClientRect();
    return { testid: el.getAttribute('data-testid'), role: el.getAttribute('role'), name: label ? label.textContent.trim() : (el.getAttribute('aria-label') || ''), checked: el.checked, w: r.width, h: r.height };
  })`);
  assert.equal(switches.length, 5, 'exactly five switches');
  assert.deepEqual(switches.map((s) => s.testid), ['master-switch', 'switch-promoVideos', 'switch-banners', 'switch-pageAds', 'switch-courseCards']);
  assert.equal(switches.every((s) => s.role === 'switch'), true, 'all switches have role=switch');
  assert.equal(new Set(switches.map((s) => s.name)).size, 5, 'switch names are distinct');
  assert.equal(switches.every((s) => s.name.length >= 2), true, 'switch names are non-empty');
  assert.equal(switches.every((s) => s.checked === true), true, 'all default on');
  assert.equal(switches.every((s) => s.w > 20 && s.h > 10), true, 'all switches render a real hit area');

  // Keyboard traversal: Tab through every switch, visible :focus-visible outline, Space toggles.
  const start = await popup.activeElement();
  assert.ok(start.tag === 'BODY' || start.tag === 'HTML' || start.tag === 'MAIN' || start.testid === null, 'focus starts outside the switches');
  const seen = [];
  let toggledBySpace = false;
  for (let i = 0; i < 9 && seen.length < 5; i++) {
    await popup.pressKey('Tab');
    const active = await popup.activeElement();
    if (!active?.testid) continue;
    if (!seen.includes(active.testid)) seen.push(active.testid);
    assert.equal(active.focusVisible, true, `${active.testid}: keyboard focus should be :focus-visible`);
    assert.notEqual(active.outlineStyle, 'none', `${active.testid}: visible focus outline must exist`);
    assert.ok(parseFloat(active.outlineWidth) >= 2, `${active.testid}: focus outline width (${active.outlineWidth})`);
    if (seen.length === 1) await popup.screenshot(path.join(artifacts, 'popup-focus.png'));
    if (active.testid === 'switch-promoVideos' && !toggledBySpace) {
      toggledBySpace = true;
      await popup.pressKey(' ');
      const stored = await waitStored((s) => s.promoVideos === false);
      assert.equal(stored.promoVideos, false);
      assert.equal(await popup.evaluate('document.querySelector("[data-testid=switch-promoVideos]").checked'), false);
      await waitPopupExact(popup, '已清理 3 处推广');
      const res = await getStatus(sw, tabId);
      assert.deepEqual(res.status.counts, { total: 3, byCategory: { promoVideos: 0, banners: 3, pageAds: 0, courseCards: 0 } });
      // toggle it back on with Space
      await popup.pressKey(' ');
      await waitStored((s) => s.promoVideos === true);
      await waitPopupExact(popup, '已清理 5 处推广');
      assert.equal(await popup.evaluate('document.querySelector("[data-testid=switch-promoVideos]").checked'), true);
    }
  }
  assert.equal(toggledBySpace, true, 'promoVideos was reached and toggled with Space');
  assert.deepEqual([...seen].sort(), ['master-switch', 'switch-banners', 'switch-courseCards', 'switch-pageAds', 'switch-promoVideos'].sort(), 'all five switches reachable by Tab');

  // Dark mode actually changes the rendered colors of the real popup.
  await popup.setColorScheme('dark');
  await pollUntil(async () => (await popup.metrics()).bg !== light.bg, { label: 'dark mode background' });
  const dark = await popup.metrics();
  assert.notEqual(dark.bg, light.bg, 'prefers-color-scheme: dark must change popup background');
  assert.notEqual(dark.color, light.color, 'prefers-color-scheme: dark must change popup text color');
  assert.ok(dark.scrollWidth <= dark.innerWidth + 1, 'no horizontal overflow in dark mode');
  await popup.screenshot(path.join(artifacts, 'popup-dark.png'));
  await popup.setColorScheme('light');
  await pollUntil(async () => (await popup.metrics()).bg === light.bg, { label: 'light mode restored' });
  await popup.screenshot(path.join(artifacts, 'popup-light.png'));
  assert.equal(await popup.isOpen(), true, 'popup remained open through CDP inspection');

  await popup.close();
  assert.deepEqual(tracked.errors, []);
  assert.deepEqual(tracked.consoleErrors, []);
});

test('real action popup: mouse/focus toggles apply live on search (promoVideos/courseCards) and master; state persists across reopen', async (t) => {
  const page = await newPage(t);
  const tracked = trackPage(page);
  await page.goto(FIXTURE_URLS.search, { waitUntil: 'load' });
  const { tabId } = await waitForCounts(sw, page, { total: 6, promoVideos: 4, courseCards: 2 }, { timeout: 7000 });
  let popup = await openPopup(t);
  await waitPopupExact(popup, '已清理 6 处推广');

  // Mouse click on promoVideos.
  await popup.click('[data-testid="switch-promoVideos"]');
  await waitStored((s) => s.promoVideos === false);
  await waitPopupExact(popup, '已清理 2 处推广');
  await waitPopupStats(popup, { 'stat-total': 2, 'stat-promoVideos': 0, 'stat-courseCards': 2, 'stat-banners': 0, 'stat-pageAds': 0 });
  let res = await getStatus(sw, tabId);
  assert.deepEqual(res.status.counts, { total: 2, byCategory: { promoVideos: 0, banners: 0, pageAds: 0, courseCards: 2 } });
  await popup.close();
  for (const id of SEARCH_AD_IDS) assert.equal(await isShown(page, `#${id}`), true, `${id} restored in real renderer after popup switch`);
  assert.equal(await visibleCount(page, '#search-video-list > .col_3'), 10, '6 ordinary + 4 restored ads visible, 2 course cells still hidden');

  // Reopen: switch state came from chrome.storage.sync; turn courseCards off too -> clean state.
  popup = await openPopup(t);
  await waitPopupExact(popup, '已清理 2 处推广');
  assert.equal(await popup.evaluate('document.querySelector("[data-testid=switch-promoVideos]").checked'), false, 'reopened popup reflects stored switch');
  await popup.click('[data-testid="switch-courseCards"]');
  await waitStored((s) => s.courseCards === false);
  await waitPopupExact(popup, '当前页面很干净');
  await waitPopupStats(popup, { 'stat-total': 0, 'stat-promoVideos': 0, 'stat-banners': 0, 'stat-pageAds': 0, 'stat-courseCards': 0 });
  await popup.close();
  assert.equal(await visibleCount(page, '#search-video-list > .col_3'), 12, 'all twelve cards visible when both page categories are off');

  // Turn both categories back on with mouse clicks in a fresh popup.
  popup = await openPopup(t);
  await waitPopupExact(popup, '当前页面很干净');
  await popup.click('[data-testid="switch-courseCards"]');
  await waitPopupExact(popup, '已清理 2 处推广');
  await popup.click('[data-testid="switch-promoVideos"]');
  await waitPopupExact(popup, '已清理 6 处推广');
  await popup.close();
  assert.equal(await visibleCount(page, '#search-video-list > .col_3'), 6);
  assert.equal(await isShown(page, '#search-cell-02'), false);

  // Master switch off: everything back, counts zero, popup text says paused; category state kept.
  popup = await openPopup(t);
  await waitPopupExact(popup, '已清理 6 处推广');
  await popup.click('[data-testid="master-switch"]');
  await waitStored((s) => s.enabled === false);
  await waitPopupText(popup, /已暂停/);
  await waitPopupStats(popup, { 'stat-total': 0, 'stat-promoVideos': 0, 'stat-banners': 0, 'stat-pageAds': 0, 'stat-courseCards': 0 });
  res = await getStatus(sw, tabId);
  assert.equal(res.status.enabled, false);
  assert.equal(res.status.counts.total, 0);
  await popup.close();
  assert.equal(await visibleCount(page, '#search-video-list > .col_3'), 12, 'master off restores every card');

  popup = await openPopup(t);
  await waitPopupText(popup, /已暂停/);
  assert.equal(await popup.evaluate('document.querySelector("[data-testid=master-switch]").checked'), false);
  assert.equal(await popup.evaluate('document.querySelector("[data-testid=switch-promoVideos]").checked'), true, 'category switch state survives master off');
  await popup.click('[data-testid="master-switch"]');
  await waitPopupExact(popup, '已清理 6 处推广');
  await popup.close();
  assert.equal(await visibleCount(page, '#search-video-list > .col_3'), 6, 'master on re-applies filters');
  res = await getStatus(sw, tabId);
  assert.equal(res.status.enabled, true);
  assert.equal(res.status.counts.total, 6);
  assert.deepEqual(tracked.errors, []);
  assert.deepEqual(tracked.consoleErrors, []);
});

test('real action popup on non-Bilibili page: required hint, switches still usable', async (t) => {
  const page = await newPage(t);
  const tracked = trackPage(page);
  await page.goto('https://example.com/', { waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 300));
  const popup = await openPopup(t);
  await waitPopupText(popup, /打开哔哩哔哩网页后生效/);
  const switches = await popup.evaluate('[document.querySelector("[data-testid=master-switch]").checked, ...[...document.querySelectorAll("[data-testid^=switch-]")].map(e=>e.checked)]');
  assert.deepEqual(switches, [true, true, true, true, true]);
  await popup.click('[data-testid="switch-banners"]');
  const stored = await waitStored((s) => s.banners === false);
  assert.equal(stored.banners, false);
  assert.equal(await popup.evaluate('document.querySelector("[data-testid=switch-banners]").checked'), false);
  await popup.close();
  assert.equal(await isShown(page, '#safe-ad-report'), true, 'off-site ad-like fixture untouched');
  assert.deepEqual(tracked.errors, []);
  assert.deepEqual(tracked.consoleErrors, []);
});

test('real action popup when the Bilibili tab has no reachable content script (slow/restricted): shows a refresh hint', async (t) => {
  const page = await newPage(t);
  let releaseRoute;
  const release = new Promise((r) => {
    releaseRoute = r;
  });
  let arrivedResolve;
  const arrived = new Promise((r) => {
    arrivedResolve = r;
  });
  const slowUrl = 'https://www.bilibili.com/slow-video';
  // Hold the navigation response: the tab exists at a bilibili URL but no
  // content script has been injected yet (equivalent to a not-refreshed tab).
  await page.route(slowUrl, async (route) => {
    arrivedResolve();
    await release;
    await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fixtureHtml('video') });
  });
  let popup = null;
  let gotoPromise = null;
  try {
    gotoPromise = page.goto(slowUrl, { waitUntil: 'load' }).catch((e) => e);
    await Promise.race([arrived, new Promise((_, rej) => setTimeout(() => rej(new Error('slow tab request did not arrive')), 5000))]);
    await page.bringToFront();
    popup = await openPopup(t);
    let hint = null;
    try {
      hint = await pollUntil(
        async () => {
          const t = normalizeText(await popup.textOf('[data-testid="status-text"]'));
          if (!t || t.includes('正在读取') || t.includes('读取中')) return false;
          return t;
        },
        { timeout: 3000, label: 'unreachable hint' }
      );
    } catch (e) {
      hint = await popup.textOf('[data-testid="status-text"]');
    }
    assert.match(hint, /刷新|重新加载|重载/, `a Bilibili tab without a content script must get a refresh hint, got: ${hint}`);
    assert.equal(await popup.exists('[data-testid="master-switch"]'), true, 'popup UI is intact when unreachable');
    await popup.close();
    popup = null;
  } finally {
    try {
      if (popup) await popup.close();
    } catch {}
    releaseRoute();
    try {
      if (gotoPromise) await gotoPromise;
    } catch {}
    try {
      await page.unroute(slowUrl);
    } catch {}
  }
});

test('optional badge mirrors the per-tab cleaned count and clears when the master switch is turned off', async (t) => {
  const page = await newPage(t);
  await page.goto(FIXTURE_URLS.home, { waitUntil: 'load' });
  const { tabId } = await waitForCounts(sw, page, { total: 5 }, { timeout: 7000 });
  const badge5 = await pollUntil(async () => {
    const b = await getBadge(sw, tabId);
    return b === '5' ? b : false;
  }, { timeout: 3000, label: 'badge 5' });
  assert.equal(badge5, '5');
  await setStorageSettings(sw, settingsWith({ enabled: false }));
  const cleared = await pollUntil(async () => {
    const b = await getBadge(sw, tabId);
    return b === '' ? { cleared: true } : false;
  }, { timeout: 3000, label: 'badge cleared on master off' });
  assert.equal(cleared.cleared, true);
  await setStorageSettings(sw, settingsWith());
  await pollUntil(async () => (await getBadge(sw, tabId)) === '5', { timeout: 3000, label: 'badge restored' });
});

test('an open real popup refreshes its counts when the page inserts/removes an ad (BILICLEAN_COUNT route)', async (t) => {
  const page = await newPage(t);
  const tracked = trackPage(page);
  await page.goto(FIXTURE_URLS.search, { waitUntil: 'load' });
  await waitForCounts(sw, page, { total: 6, promoVideos: 4, courseCards: 2 }, { timeout: 7000 });
  const popup = await openPopup(t);
  await waitPopupExact(popup, '已清理 6 处推广');
  const cellHtml = new JSDOM(fixtureHtml('search')).window.document.getElementById('search-cell-02').outerHTML;
  // Mutate the page from a separate CDP session without touching popup focus.
  await page.evaluate((html) => {
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    const cell = tpl.content.firstElementChild;
    cell.id = 'qa-popup-live-ad';
    document.getElementById('search-video-list').appendChild(cell);
  }, cellHtml);
  await waitPopupExact(popup, '已清理 7 处推广', { timeout: 5000 });
  await waitPopupStats(popup, { 'stat-total': 7, 'stat-promoVideos': 5, 'stat-courseCards': 2 });
  assert.equal(await isShown(page, '#qa-popup-live-ad'), false);
  await page.evaluate(() => document.getElementById('qa-popup-live-ad')?.remove());
  await waitPopupExact(popup, '已清理 6 处推广', { timeout: 5000 });
  assert.equal(await popup.isOpen(), true, 'popup stayed open while the background page mutated');
  await popup.close();
  assert.deepEqual(tracked.errors, []);
  assert.deepEqual(tracked.consoleErrors, []);
});

test('settings persist in chrome.storage.sync across a full Edge relaunch with the same profile', async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'biliclean-persist-'));
  let first = null;
  let second = null;
  try {
    first = await launchBiliClean({ userDataDir: profile });
    await installFixtureRoutes(first.context);
    const sw1 = await getServiceWorker(first.context);
    const ext = readExtension(EXTENSION_DIR);
    const p1 = first.context.pages()[0] ?? (await first.context.newPage());
    await p1.goto(FIXTURE_URLS.home, { waitUntil: 'load' });
    await waitForCounts(sw1, p1, { total: 5 }, { timeout: 7000 });
    const popup1 = await openRealPopup(first.context, sw1, extensionPopupUrl(sw1, ext.manifest));
    await pollUntil(async () => normalizeText(await popup1.textOf('[data-testid="status-text"]')) === '已清理 5 处推广', { timeout: 4000, label: 'popup ready before persist toggle' });
    await popup1.click('[data-testid="switch-banners"]');
    await pollUntil(async () => {
      const s = await sw1.evaluate(async () => (await chrome.storage.sync.get('settings')).settings);
      return s && s.banners === false && s.promoVideos === true && s.enabled === true;
    }, { timeout: 3000, label: 'banners=false stored before restart' });
    await popup1.close();
    await first.close({ keepProfile: true });
    first = null;

    second = await launchBiliClean({ userDataDir: profile });
    await installFixtureRoutes(second.context);
    const sw2 = await getServiceWorker(second.context);
    const stored = await sw2.evaluate(async () => (await chrome.storage.sync.get('settings')).settings);
    assert.deepEqual(stored, {
      enabled: true,
      promoVideos: true,
      banners: false,
      pageAds: true,
      courseCards: true,
    }, 'settings survive an Edge relaunch with the same profile');
    const p2 = second.context.pages()[0] ?? (await second.context.newPage());
    await p2.goto(FIXTURE_URLS.home, { waitUntil: 'load' });
    await waitForCounts(sw2, p2, { total: 2, banners: 0, promoVideos: 2 }, { timeout: 7000 });
    assert.equal(await isShown(p2, '.bili-header__banner'), true, 'banner is visible after restart because the stored setting is off');
    assert.equal(await isShown(p2, '#home-feed-02'), false, 'promoVideos still applied after restart');
    const popup2 = await openRealPopup(second.context, sw2, extensionPopupUrl(sw2, ext.manifest));
    await pollUntil(async () => normalizeText(await popup2.textOf('[data-testid="status-text"]')) === '已清理 2 处推广', { timeout: 4000, label: 'popup after restart' });
    assert.equal(await popup2.evaluate('document.querySelector("[data-testid=switch-banners]").checked'), false);
    await popup2.close();
  } finally {
    try {
      if (first) await first.close();
    } catch {}
    try {
      if (second) await second.close();
    } catch {}
    await removeDirWithRetry(profile);
  }
});
