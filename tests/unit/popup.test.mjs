// Acceptance: popup UI (jsdom, real popup HTML/CSS/JS from the extension),
// visible text/counts, switches, accessibility basics, persistence, and the
// non-Bilibili / content-script-unreachable states.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createJsdomBrowser } from '../helpers/jsdom-browser.mjs';
import { fixtureHtml, FIXTURE_URLS, EXPECTED_COUNTS } from '../helpers/fixtures.mjs';
import { isVisible, pollUntil } from '../helpers/visible.mjs';
import { assertPageClean, waitForEnabledCounts } from '../helpers/expect-status.mjs';
import {
  accessibleName,
  findSwitch,
  popupText,
  readStats,
  snapshotControls,
  statusText,
  switchIsKeyboardFocusable,
  switchState,
} from '../helpers/popup-controls.mjs';
import { settingsWith, EXPECTED_VERSION } from '../helpers/extension-files.mjs';

async function openWithPopup(t, name, extra = {}) {
  const browser = await createJsdomBrowser(extra);
  t.after(() => browser.close());
  const page = await browser.openContentPage({ html: fixtureHtml(name), url: FIXTURE_URLS[name] });
  t.after(() => page.close());
  const popup = await browser.openPopup();
  t.after(() => popup.close());
  return { browser, page, popup };
}

async function waitStatus(popup, expectedOrRegex, label = 'popup status') {
  return pollUntil(
    () => {
      const text = statusText(popup.document);
      if (expectedOrRegex instanceof RegExp) return expectedOrRegex.test(text ?? '') ? text : false;
      return text === expectedOrRegex ? text : false;
    },
    { timeout: 3000, label }
  );
}

async function waitStats(popup, expected, label = 'popup stats') {
  return pollUntil(
    () => {
      const s = readStats(popup.document);
      for (const [k, v] of Object.entries(expected)) {
        if (k === 'byCategory') {
          for (const [ck, cv] of Object.entries(v)) if (s.byCategory[ck] !== cv) return false;
        } else if (s[k] !== v) return false;
      }
      return s;
    },
    { timeout: 3000, label }
  );
}

test('popup: brand, five labelled switches, exact status and per-category counts', async (t) => {
  const { browser, page, popup } = await openWithPopup(t, 'home');
  assert.equal(await waitStatus(popup, '已清理 5 处推广'), '已清理 5 处推广');
  await waitStats(popup, { total: 5, byCategory: { promoVideos: 2, banners: 3, pageAds: 0, courseCards: 0 } });
  // The category counts must be visible to the user, not just present in hidden DOM.
  assert.equal(isVisible(popup.document.getElementById('stats-list')), true, 'stats list visible on a supported page');
  assert.equal(isVisible(popup.document.querySelector('[data-testid="stat-promoVideos"]')), true, 'per-category stat visible');

  const doc = popup.document;
  const text = popupText(doc);
  assert.match(text, /BiliClean/);
  assert.match(text, /哔哩净化/);
  assert.match(doc.documentElement.getAttribute('lang') ?? '', /^zh/i, 'popup must declare Chinese language');
  assert.match(doc.title ?? '', /BiliClean|哔哩净化/i);
  assert.ok(text.includes('v' + EXPECTED_VERSION), `popup should display current version v${EXPECTED_VERSION}`);
  assert.ok((doc.title ?? '').includes('v' + EXPECTED_VERSION), 'popup title mentions current version');
  for (const word of ['推广视频', '横幅', '广告', '课程']) {
    assert.ok(text.includes(word), `popup should name the category (${word})`);
  }

  const controls = snapshotControls(doc);
  const names = [];
  for (const key of ['master', 'promoVideos', 'banners', 'pageAds', 'courseCards']) {
    const c = controls[key];
    assert.ok(c, `switch ${key} exists (data-testid or labelled role=switch)`);
    assert.equal(c.state, true, `${key} defaults to on`);
    assert.equal(c.disabled, false, `${key} is not disabled by default`);
    assert.equal(c.focusable, true, `${key} is keyboard focusable`);
    assert.ok(c.name && c.name.length >= 2, `${key} has an accessible name`);
    names.push(c.name);
  }
  assert.equal(new Set(names).size, names.length, 'all switches have distinguishable accessible names');
  for (const key of ['promoVideos', 'banners', 'pageAds', 'courseCards']) {
    const el = findSwitch(doc, key);
    assert.ok(el.matches('input[type="checkbox"]') || el.getAttribute('role') === 'switch', `${key} exposes switch/checkbox semantics`);
  }
  assert.equal(findSwitch(doc, 'master').getAttribute('data-testid'), 'master-switch');
  for (const key of ['promoVideos', 'banners', 'pageAds', 'courseCards']) {
    assert.equal(findSwitch(doc, key).getAttribute('data-testid'), `switch-${key}`);
  }

  // All stat cells are pure numeric strings per the stable popup contract.
  for (const id of ['stat-total', 'stat-promoVideos', 'stat-banners', 'stat-pageAds', 'stat-courseCards']) {
    const el = doc.querySelector(`[data-testid="${id}"]`);
    assert.ok(el, `${id} exists`);
    assert.match(el.textContent.trim(), /^\d+$/, `${id} text is numeric`);
  }

  // No external resources were requested while rendering the popup.
  for (const url of popup.attemptedResources) {
    assert.ok(url.startsWith('chrome-extension://') || url.startsWith('data:'), `popup requested non-local resource: ${url}`);
  }
  assertPageClean(popup, 'popup');
  assertPageClean(page, 'popup content page');
  assert.deepEqual(popup.errors.map(String), []);
});

test('popup: toggling banners updates storage, content and popup counts; state persists into a new popup', async (t) => {
  const { browser, page, popup } = await openWithPopup(t, 'home');
  const doc = popup.document;
  await waitStatus(popup, '已清理 5 处推广');

  const banners = findSwitch(doc, 'banners');
  banners.click();
  await pollUntil(() => browser.getSettings()?.banners === false, { label: 'banners=false persisted' });
  await pollUntil(() => isVisible(page.document.querySelector('.bili-header__banner')), { label: 'banner visible after toggle' });
  await waitStatus(popup, '已清理 2 处推广', 'popup live status after banners off');
  await waitStats(popup, { total: 2, byCategory: { promoVideos: 2, banners: 0, pageAds: 0, courseCards: 0 } });
  assert.equal(switchState(banners), false, 'banners switch is off in the still-open popup');
  assert.equal(isVisible(page.document.getElementById('home-feed-02')), false, 'ads remain hidden');

  // Reopen popup: the stored settings must be reflected in the switch states.
  popup.close();
  const popup2 = await browser.openPopup();
  t.after(() => popup2.close());
  assert.equal(switchState(findSwitch(popup2.document, 'banners')), false);
  for (const key of ['master', 'promoVideos', 'pageAds', 'courseCards']) {
    assert.equal(switchState(findSwitch(popup2.document, key)), true, `${key} stays on after reopening`);
  }
  await waitStatus(popup2, '已清理 2 处推广');

  // Toggle back on through the reopened popup.
  findSwitch(popup2.document, 'banners').click();
  await pollUntil(() => browser.getSettings()?.banners === true, { label: 'banners=true' });
  await waitStatus(popup2, '已清理 5 处推广');
  await waitStats(popup2, { total: 5, byCategory: { banners: 3, promoVideos: 2 } });

  // Master off: everything restored, counts zero, popup says paused and shows zeros.
  findSwitch(popup2.document, 'master').click();
  await pollUntil(() => browser.getSettings()?.enabled === false, { label: 'enabled=false' });
  await waitStatus(popup2, /已暂停/, 'popup paused status');
  await waitStats(popup2, { total: 0, byCategory: { promoVideos: 0, banners: 0, pageAds: 0, courseCards: 0 } });
  for (const el of page.document.querySelectorAll('.bili-header__banner, .recommended-swipe, .floor-single-card, .bili-video-card')) {
    assert.equal(isVisible(el), true, 'all previously hidden elements visible after master off via popup');
  }
  assert.equal(switchState(findSwitch(popup2.document, 'master')), false);
  assert.equal(switchState(findSwitch(popup2.document, 'promoVideos')), true, 'category switch states remain intact under master off');

  // Master on again: full restore of filtering and popup text.
  findSwitch(popup2.document, 'master').click();
  await pollUntil(() => browser.getSettings()?.enabled === true, { label: 'enabled=true' });
  await waitStatus(popup2, '已清理 5 处推广');
  assert.equal(isVisible(page.document.querySelector('.bili-header__banner')), false);
  assert.equal(isVisible(page.document.getElementById('home-feed-08')), false);
  assertPageClean(popup2, 'popup after toggles');
  assert.deepEqual(browser.errors, []);
});

test('popup: promoVideos + courseCards toggles on search, and pageAds toggle on video', async (t) => {
  const { browser, page, popup } = await openWithPopup(t, 'search');
  await waitStatus(popup, '已清理 6 处推广');
  await waitStats(popup, { total: 6, byCategory: { promoVideos: 4, banners: 0, pageAds: 0, courseCards: 2 } });

  findSwitch(popup.document, 'promoVideos').click();
  await waitStatus(popup, '已清理 2 处推广');
  await waitStats(popup, { total: 2, byCategory: { promoVideos: 0, banners: 0, pageAds: 0, courseCards: 2 } });
  for (const id of ['search-cell-02', 'search-cell-04', 'search-cell-08', 'search-cell-10']) {
    assert.equal(isVisible(page.document.getElementById(id)), true, `${id} restored after popup promoVideos off`);
  }
  for (const id of ['search-cell-05', 'search-cell-11']) {
    assert.equal(isVisible(page.document.getElementById(id)), false, `${id} course still hidden`);
  }

  findSwitch(popup.document, 'courseCards').click();
  await waitStatus(popup, '当前页面很干净');
  await waitStats(popup, { total: 0, byCategory: { promoVideos: 0, banners: 0, pageAds: 0, courseCards: 0 } });
  assert.equal(isVisible(page.document.getElementById('search-cell-05')), true);
  assert.equal(isVisible(page.document.getElementById('search-cell-03')), true, 'keyword ordinary card always visible');

  findSwitch(popup.document, 'courseCards').click();
  await waitStatus(popup, '已清理 2 处推广');
  findSwitch(popup.document, 'promoVideos').click();
  await waitStatus(popup, '已清理 6 处推广');
  assert.equal(isVisible(page.document.getElementById('search-cell-02')), false);
  popup.close();

  // pageAds on a video page through the same popup UI.
  page.close();
  const video = await browser.openContentPage({ html: fixtureHtml('video'), url: FIXTURE_URLS.video, active: true });
  t.after(() => video.close());
  await waitForEnabledCounts(browser, video.id, EXPECTED_COUNTS.video, { label: 'video initial' });
  const popup2 = await browser.openPopup();
  t.after(() => popup2.close());
  await waitStatus(popup2, '已清理 6 处推广');
  await waitStats(popup2, { total: 6, byCategory: { promoVideos: 0, banners: 0, pageAds: 6, courseCards: 0 } });
  findSwitch(popup2.document, 'pageAds').click();
  await waitStatus(popup2, '当前页面很干净');
  for (const sel of ['#slide_ad', '.ad-report.strip-ad.left-banner', '.video-card-ad-small', '.video-page-special-card-small', '.video-page-game-card-small']) {
    assert.equal(isVisible(video.document.querySelector(sel)), true, `${sel} restored via popup pageAds off`);
  }
  assert.equal(isVisible(video.document.getElementById('bilibili-player')), true);
  findSwitch(popup2.document, 'pageAds').click();
  await waitStatus(popup2, '已清理 6 处推广');
  assert.equal(isVisible(video.document.getElementById('slide_ad')), false);
  assertPageClean(popup2, 'popup pageAds flow');
  assert.deepEqual(browser.errors, []);
});

test('popup: BILICLEAN_COUNT from the page refreshes an open popup without reopening it', async (t) => {
  const { browser, page, popup } = await openWithPopup(t, 'search');
  await waitStatus(popup, '已清理 6 处推广');
  const parsed = new page.window.DOMParser().parseFromString(fixtureHtml('search'), 'text/html');
  const cell = page.document.importNode(parsed.getElementById('search-cell-02'), true);
  cell.id = 'qa-popup-live-ad';
  page.document.getElementById('search-video-list').appendChild(cell);
  await waitStatus(popup, '已清理 7 处推广', 'popup refreshes from BILICLEAN_COUNT');
  await waitStats(popup, { total: 7, byCategory: { promoVideos: 5, courseCards: 2 } });
  assert.equal(isVisible(cell), false);
  cell.remove();
  await waitStatus(popup, '已清理 6 处推广', 'popup refreshes after ad removal');
  assert.ok(browser.fake.messages.some((m) => m.message?.type === 'BILICLEAN_COUNT'), 'content script emitted BILICLEAN_COUNT');
  assertPageClean(popup, 'popup live count');
});

test('popup on non-Bilibili page: shows the required hint, settings stay adjustable and persist', async (t) => {
  const browser = await createJsdomBrowser();
  t.after(() => browser.close());
  const page = await browser.openContentPage({ html: fixtureHtml('safe'), url: FIXTURE_URLS.safe });
  t.after(() => page.close());
  const popup = await browser.openPopup();
  t.after(() => popup.close());
  await waitStatus(popup, /打开哔哩哔哩网页后生效/);
  assert.equal(switchState(findSwitch(popup.document, 'master')), true);
  // Toggling must still work off-site and be written to chrome.storage.sync.settings.
  findSwitch(popup.document, 'banners').click();
  await pollUntil(() => browser.getSettings()?.banners === false, { label: 'banners=false on non-bilibili page' });
  assert.equal(switchState(findSwitch(popup.document, 'banners')), false);
  // safe.html's mirrored B站 structures remain visible (no content script there).
  assert.equal(isVisible(page.document.getElementById('safe-ad-report')), true);
  assertPageClean(popup, 'popup non-bilibili');
});

test('popup when content script is unreachable: reasonable refresh hint, not a crash, settings usable', async (t) => {
  const browser = await createJsdomBrowser();
  t.after(() => browser.close());
  // A bilibili tab created after the extension was installed / a page not yet
  // refreshed: the tab exists but no content world has been injected.
  const tab = browser.addUnreachableTab({ url: 'https://www.bilibili.com/video/BV1Qa4y1q7Qa', active: true });
  const popup = await browser.openPopup();
  t.after(() => popup.close());
  const text = await pollUntil(
    () => {
      const t = statusText(popup.document);
      return t && t !== '加载中' && t.length > 0 ? t : false;
    },
    { timeout: 2500, label: 'unreachable status hint' }
  );
  assert.match(text, /刷新|重新加载|重载/, `unreachable hint should suggest refreshing, got: ${text}`);
  assert.ok(popup.errors.length === 0, 'popup must not throw when the content script is unreachable');
  assert.deepEqual(popup.consoleErrors, []);
  // Controls stay usable even though status cannot be obtained.
  findSwitch(popup.document, 'banners').click();
  await pollUntil(() => browser.getSettings()?.banners === false, { label: 'settings writable when unreachable' });
  assert.equal(tab.active, true);
});
