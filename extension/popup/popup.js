/*
 * BiliClean · 哔哩净化 — popup controller.
 * Vanilla JS, no remote code, no telemetry. All copy is Chinese.
 */
(function biliCleanPopup() {
  'use strict';

  const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    promoVideos: true,
    banners: true,
    pageAds: true,
    courseCards: true
  });
  const CATEGORY_KEYS = Object.freeze(['promoVideos', 'banners', 'pageAds', 'courseCards']);
  const SWITCH_TESTIDS = Object.freeze({
    enabled: 'master-switch',
    promoVideos: 'switch-promoVideos',
    banners: 'switch-banners',
    pageAds: 'switch-pageAds',
    courseCards: 'switch-courseCards'
  });
  const DEFAULT_FOOTER = '仅在本机处理 · 不收集、不上传任何数据';

  const dom = {};
  const inputs = {};
  let settings = normalizeSettings(null);
  let currentTabId = null;
  let tabUrlKnown = false;
  let tabIsBilibili = false;
  let pageState = 'loading'; // loading | ready | unsupported | unreachable
  let pageStatus = null;
  let refreshTimer = null;
  let refreshSeq = 0;
  let saveChain = Promise.resolve();
  let footerTimer = null;

  /* ------------------------------------------------------------------ */
  /* helpers                                                              */
  /* ------------------------------------------------------------------ */

  function normalizeSettings(raw) {
    const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const out = {};
    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      out[key] = typeof source[key] === 'boolean' ? source[key] : DEFAULT_SETTINGS[key];
    }
    return out;
  }

  function zeroCounts() {
    return { total: 0, byCategory: { promoVideos: 0, banners: 0, pageAds: 0, courseCards: 0 } };
  }

  function readCounts(status) {
    const counts = status && status.counts;
    const no = zeroCounts();
    if (!counts || typeof counts !== 'object') return no;
    for (const key of CATEGORY_KEYS) {
      const value = counts.byCategory && typeof counts.byCategory[key] === 'number' ? counts.byCategory[key] : 0;
      no.byCategory[key] = Math.max(0, Math.floor(value));
    }
    no.total = typeof counts.total === 'number' ? Math.max(0, Math.floor(counts.total)) : CATEGORY_KEYS.reduce((sum, key) => sum + no.byCategory[key], 0);
    return no;
  }

  function isBilibiliUrl(url) {
    if (typeof url !== 'string' || url === '') return false;
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
      const host = parsed.hostname.toLowerCase();
      return host === 'bilibili.com' || host.endsWith('.bilibili.com');
    } catch (_) {
      return false;
    }
  }

  /**
   * Wrap a Chrome API that supports either callbacks or promises from mocks.
   * Resolves with the callback value, rejects when runtime.lastError is set.
   */
  function callChrome(invoke) {
    return new Promise((resolve, reject) => {
      let settled = false;
      let callback;
      const settleResolve = (value) => {
        if (settled) return;
        settled = true;
        resolve(value);
      };
      const settleReject = (error) => {
        if (settled) return;
        settled = true;
        reject(error instanceof Error ? error : new Error(String(error || 'chrome api error')));
      };
      callback = (value) => {
        let lastError = null;
        try { lastError = chrome.runtime && chrome.runtime.lastError; } catch (_) { /* ignore */ }
        if (lastError) {
          settleReject(new Error(lastError.message || String(lastError)));
        } else {
          settleResolve(value);
        }
      };
      try {
        const maybePromise = invoke(callback);
        if (maybePromise && typeof maybePromise.then === 'function') {
          maybePromise.then(settleResolve, settleReject);
        }
      } catch (error) {
        settleReject(error);
      }
    });
  }

  function storageGetSettings() {
    return callChrome((callback) => chrome.storage.sync.get('settings', callback));
  }

  function storageSetSettings(value) {
    return callChrome((callback) => chrome.storage.sync.set({ settings: value }, callback));
  }

  function tabsQueryActive() {
    return callChrome((callback) => chrome.tabs.query({ active: true, currentWindow: true }, callback));
  }

  function tabSendMessage(tabId, message) {
    return callChrome((callback) => chrome.tabs.sendMessage(tabId, message, callback));
  }

  /* ------------------------------------------------------------------ */
  /* rendering                                                            */
  /* ------------------------------------------------------------------ */

  function setText(el, text) {
    if (el && el.textContent !== String(text)) el.textContent = String(text);
  }

  function renderSwitches() {
    for (const key of Object.keys(inputs)) {
      const input = inputs[key];
      if (input) input.checked = !!settings[key];
    }
    if (dom.app) dom.app.classList.toggle('is-paused', !settings.enabled);
  }

  function render() {
    renderSwitches();
    const counts = pageState === 'ready' && settings.enabled
      ? readCounts(pageStatus)
      : zeroCounts();

    const showCounts = pageState === 'ready';
    if (dom.statsList) dom.statsList.hidden = !showCounts;
    if (dom.total) dom.total.hidden = !showCounts;

    setText(dom.statTotal, counts.total);
    for (const key of CATEGORY_KEYS) setText(dom.stats[key], counts.byCategory[key]);

    let text;
    let kindText;
    if (pageState === 'ready') {
      kindText = '哔哩哔哩';
      if (!settings.enabled) text = '已暂停清理，页面恢复原样';
      else if (counts.total > 0) text = '已清理 ' + counts.total + ' 处推广';
      else text = '当前页面很干净';
    } else if (pageState === 'unsupported') {
      kindText = '未在哔哩哔哩';
      text = '打开哔哩哔哩网页后生效';
    } else if (pageState === 'unreachable') {
      kindText = '尚未连接';
      // With only the `storage` permission Chrome does not expose tab.url for
      // arbitrary tabs, so a failed message cannot distinguish "not a Bilibili
      // page" from "Bilibili page whose content script is not ready". Give one
      // hint that is useful in both cases (and never needs extra permissions).
      text = tabUrlKnown
        ? '暂时无法连接此页面，请刷新后重试'
        : '打开哔哩哔哩网页后生效；若已打开 B 站页面，请刷新后重试';
    } else {
      kindText = '读取中';
      text = '正在读取当前页面…';
    }
    setText(dom.statusText, text);
    setText(dom.pageKind, kindText);
    if (dom.app) dom.app.dataset.pageState = pageState;
  }

  function renderVersion() {
    let version = '1.0.4';
    try {
      const manifest = chrome.runtime.getManifest();
      if (manifest && manifest.version) version = manifest.version;
    } catch (_) { /* keep fallback */ }
    if (dom.version) dom.version.textContent = 'v' + version;
    document.title = 'BiliClean · 哔哩净化 v' + version;
  }

  function showFooterNotice(message, isError) {
    if (!dom.footerNote) return;
    if (footerTimer !== null) clearTimeout(footerTimer);
    dom.footerNote.textContent = message;
    dom.footerNote.classList.toggle('is-error', !!isError);
    footerTimer = setTimeout(() => {
      footerTimer = null;
      if (dom.footerNote) {
        dom.footerNote.textContent = DEFAULT_FOOTER;
        dom.footerNote.classList.remove('is-error');
      }
    }, 3200);
  }

  /* ------------------------------------------------------------------ */
  /* page status                                                          */
  /* ------------------------------------------------------------------ */

  function scheduleStatusRefresh(delay) {
    if (refreshTimer !== null) clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      refreshTimer = null;
      refreshStatus();
    }, typeof delay === 'number' ? delay : 20);
  }

  async function refreshStatus() {
    const seq = ++refreshSeq;
    if (currentTabId === null) {
      pageState = 'unsupported';
      pageStatus = null;
      render();
      return;
    }
    if (tabUrlKnown && !tabIsBilibili) {
      pageState = 'unsupported';
      pageStatus = null;
      render();
      return;
    }
    try {
      const response = await tabSendMessage(currentTabId, { type: 'BILICLEAN_GET_STATUS' });
      if (seq !== refreshSeq) return;
      if (!response || response.ok !== true || !response.status || !response.status.counts) {
        throw new Error('BiliClean content script returned an unexpected reply');
      }
      pageStatus = response.status;
      pageState = 'ready';
      render();
    } catch (_) {
      if (seq !== refreshSeq) return;
      pageStatus = null;
      // Either a Bilibili tab without a live content script (not refreshed
      // yet, a restricted document, loaded before installation) or a tab
      // whose URL we cannot see without the `tabs` permission. `render` picks
      // a combined, honest hint when the URL is unknown.
      pageState = 'unreachable';
      render();
    }
  }

  /* ------------------------------------------------------------------ */
  /* switches / persistence                                               */
  /* ------------------------------------------------------------------ */

  function onSwitchChange(key) {
    const input = inputs[key];
    if (!input) return;
    const next = Object.assign({}, settings);
    next[key] = !!input.checked;
    settings = next;
    // Optimistic render: e.g. switching the master off immediately shows the
    // paused state with all counts at zero while the content script applies it.
    render();

    saveChain = saveChain.catch(() => {}).then(async () => {
      try {
        await storageSetSettings(next);
      } catch (_) {
        showFooterNotice('设置保存失败，请稍后再试', true);
        return;
      }
      if (currentTabId !== null) {
        try {
          await tabSendMessage(currentTabId, { type: 'BILICLEAN_APPLY_SETTINGS', settings: next });
        } catch (_) {
          /* The page may be unreachable; refreshStatus will show the hint. */
        }
      }
      scheduleStatusRefresh(15);
    });
  }

  function attachListener(target, type, handler) {
    try { target.addEventListener(type, handler); } catch (_) { /* ignore */ }
  }

  async function init() {
    dom.app = document.getElementById('app');
    dom.statusText = document.querySelector('[data-testid="status-text"]');
    dom.statTotal = document.querySelector('[data-testid="stat-total"]');
    dom.stats = {};
    for (const key of CATEGORY_KEYS) {
      dom.stats[key] = document.querySelector('[data-testid="stat-' + key + '"]');
    }
    dom.statsList = document.getElementById('stats-list');
    dom.total = document.getElementById('total-wrap');
    dom.pageKind = document.getElementById('page-kind');
    dom.version = document.getElementById('version');
    dom.footerNote = document.getElementById('footer-note');

    for (const key of Object.keys(SWITCH_TESTIDS)) {
      const input = document.querySelector('[data-testid="' + SWITCH_TESTIDS[key] + '"]');
      inputs[key] = input;
      if (input) {
        attachListener(input, 'change', () => onSwitchChange(key));
      }
    }

    renderVersion();

    // React to changes coming from another popup, another synced device, or
    // the worker.
    try {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== 'sync' || !changes || !changes.settings) return;
        settings = normalizeSettings(changes.settings.newValue);
        render();
        scheduleStatusRefresh(10);
      });
    } catch (_) { /* ignore */ }
    try {
      chrome.runtime.onMessage.addListener((message, sender) => {
        if (!message || message.type !== 'BILICLEAN_COUNT') return;
        if (sender && sender.tab && sender.tab.id === currentTabId) scheduleStatusRefresh(15);
      });
    } catch (_) { /* ignore */ }

    try {
      const stored = await storageGetSettings();
      settings = normalizeSettings(stored ? stored.settings : null);
    } catch (_) {
      settings = normalizeSettings(null);
    }
    render();

    try {
      const tabs = await tabsQueryActive();
      const tab = Array.isArray(tabs) ? tabs[0] : null;
      if (tab && typeof tab.id === 'number') {
        currentTabId = tab.id;
        if (typeof tab.url === 'string' && tab.url !== '') {
          tabUrlKnown = true;
          tabIsBilibili = isBilibiliUrl(tab.url);
        }
      }
    } catch (_) {
      currentTabId = null;
    }

    if (currentTabId === null || (tabUrlKnown && !tabIsBilibili)) {
      pageState = 'unsupported';
      pageStatus = null;
      render();
      return;
    }
    await refreshStatus();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
