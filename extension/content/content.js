/*
 * BiliClean · 哔哩净化 — content-script runtime.
 *
 * Responsibilities:
 *  - load settings from chrome.storage.sync (key: `settings`) and apply them
 *  - hide explicit ad targets with a data attribute (never remove DOM)
 *  - keep counts per page and broadcast total count changes to the worker
 *  - react to storage changes, messages, SPA navigation and DOM rebuilds
 *  - expose the testable BILICLEAN_GET_STATUS message
 */
(function biliCleanContentScript() {
  'use strict';

  const root = typeof window !== 'undefined' ? window : globalThis;
  const Rules = root.BiliCleanRules;
  if (!Rules) return;
  // Repeated injection must not add a second observer, timer or message
  // listener (which would double-count). The guard lives in the isolated
  // content-script world only; the page cannot see it.
  if (root.__biliCleanContentBooted) return;
  root.__biliCleanContentBooted = true;

  const HIDDEN_ATTR = 'data-biliclean-hidden';
  const BANNER_ATTR = 'data-biliclean-banner-collapsed';
  const FEED_ATTR = 'data-biliclean-feed-fixed';
  const HEADER_OFFSET_VAR = '--biliclean-header-offset';
  const SCAN_DELAY_MS = 100;
  const URL_WATCH_MS = 400;

  let settings = Rules.normalizeSettings(null);
  let settingsLoaded = false;
  let counts = Rules.createCounts();
  let countsSignature = signatureOf(counts);
  let scanTimer = null;
  let scanInProgress = false;
  let pendingScan = false;
  let lastUrl = location.href;
  let lastScanReason = 'boot';
  let layoutHeaders = new Set();
  let layoutFeeds = new Set();
  let domObserver = null;
  let urlWatchTimer = null;

  /* ------------------------------------------------------------------ */
  /* tiny helpers                                                         */
  /* ------------------------------------------------------------------ */

  function signatureOf(value) {
    const by = value && value.byCategory ? value.byCategory : {};
    return String(value ? value.total : 0) + '|' + Rules.CATEGORIES.map((key) => String(by[key] || 0)).join(',');
  }

  function cloneCounts(value) {
    return {
      total: value.total,
      byCategory: {
        promoVideos: value.byCategory.promoVideos,
        banners: value.byCategory.banners,
        pageAds: value.byCategory.pageAds,
        courseCards: value.byCategory.courseCards
      }
    };
  }

  function getStatus() {
    return {
      supported: true,
      enabled: settings.enabled,
      counts: cloneCounts(counts)
    };
  }

  function consumeRuntimeError() {
    try {
      // Reading lastError both marks it as checked and prevents Chrome from
      // logging unchecked-error noise when the worker is asleep / reloaded.
      if (chrome.runtime && chrome.runtime.lastError) return chrome.runtime.lastError;
    } catch (_) {
      /* extension context can be gone after an extension reload */
    }
    return null;
  }

  /* ------------------------------------------------------------------ */
  /* settings                                                             */
  /* ------------------------------------------------------------------ */

  function loadSettings(done) {
    let finished = false;
    const finish = (stored) => {
      if (finished) return;
      finished = true;
      const raw = stored && typeof stored === 'object' ? stored[Rules.STORAGE_KEY] : undefined;
      done(Rules.normalizeSettings(raw));
    };

    try {
      const maybePromise = chrome.storage.sync.get(Rules.STORAGE_KEY, (result) => {
        consumeRuntimeError();
        finish(result);
      });
      // Support promise-based storage mocks as well as Chrome's callback API.
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(finish, () => finish(null));
      }
    } catch (_) {
      finish(null);
    }
  }

  function onStorageChanged(changes, areaName) {
    if (areaName !== 'sync' || !changes || !Object.prototype.hasOwnProperty.call(changes, 'settings')) return;
    settings = Rules.normalizeSettings(changes.settings ? changes.settings.newValue : null);
    settingsLoaded = true;
    scanNow('storage');
  }

  /* ------------------------------------------------------------------ */
  /* hiding / layout                                                      */
  /* ------------------------------------------------------------------ */

  function clearHiddenAttributes() {
    for (const el of Array.from(document.querySelectorAll('[' + HIDDEN_ATTR + ']'))) {
      el.removeAttribute(HIDDEN_ATTR);
    }
  }

  function clearLayoutHints() {
    for (const header of layoutHeaders) {
      header.removeAttribute(BANNER_ATTR);
      try { header.style.removeProperty(HEADER_OFFSET_VAR); } catch (_) { /* ignore */ }
    }
    for (const feed of layoutFeeds) feed.removeAttribute(FEED_ATTR);
    layoutHeaders = new Set();
    layoutFeeds = new Set();
  }

  function applySelection(selected) {
    const desired = new Map();
    for (const candidate of selected) desired.set(candidate.el, candidate.category);

    // Remove stale marks first (covers restored switches and route changes).
    for (const el of Array.from(document.querySelectorAll('[' + HIDDEN_ATTR + ']'))) {
      if (!desired.has(el)) {
        el.removeAttribute(HIDDEN_ATTR);
      } else if (el.getAttribute(HIDDEN_ATTR) !== desired.get(el)) {
        el.setAttribute(HIDDEN_ATTR, desired.get(el));
      }
    }
    for (const [el, category] of desired) {
      if (el.getAttribute(HIDDEN_ATTR) !== category) el.setAttribute(HIDDEN_ATTR, category);
    }
  }

  function hasDirectChildClass(parent, className) {
    if (!parent) return false;
    for (const child of Array.from(parent.children || [])) {
      if (child.classList && child.classList.contains(className)) return true;
    }
    return false;
  }

  function findHeaderBar(header) {
    for (const child of Array.from(header.children || [])) {
      if (child.classList && (child.classList.contains('bili-header__bar') || child.classList.contains('bili-header__menu'))) return child;
    }
    return header.querySelector('.bili-header__bar, .bili-header__menu');
  }

  function applyLayoutHints(selected) {
    const nextHeaders = new Set();
    const nextFeeds = new Set();

    for (const candidate of selected) {
      const el = candidate.el;
      if (!el || el.nodeType !== 1) continue;

      if (el.classList && el.classList.contains('bili-header__banner')) {
        const header = el.closest ? el.closest('.bili-header') : null;
        if (header && header.querySelector('.bili-header__bar, .bili-header__menu')) nextHeaders.add(header);
      }

      if (el.classList && el.classList.contains('recommended-swipe')) {
        const grid = el.closest ? el.closest('.container.is-version8') : null;
        if (grid) {
          // Always fix the real homepage grid while its carousel is hidden,
          // even after Bilibili has replaced every .feed-card with another
          // direct-child shape (bili-feed-card / bili-video-card / ...).
          nextFeeds.add(grid);
        } else {
          // Minimal fixtures may omit `.container.is-version8`; only compensate
          // when the parent clearly looks like a feed grid of cards.
          const fallback = el.parentElement;
          if (fallback && (hasDirectChildClass(fallback, 'feed-card') ||
              hasDirectChildClass(fallback, 'bili-feed-card') ||
              hasDirectChildClass(fallback, 'bili-video-card') ||
              hasDirectChildClass(fallback, 'load-more-anchor'))) {
            nextFeeds.add(fallback);
          }
        }
      }
    }

    for (const header of layoutHeaders) {
      if (nextHeaders.has(header)) continue;
      header.removeAttribute(BANNER_ATTR);
      try { header.style.removeProperty(HEADER_OFFSET_VAR); } catch (_) { /* ignore */ }
    }
    for (const feed of layoutFeeds) {
      if (!nextFeeds.has(feed)) feed.removeAttribute(FEED_ATTR);
    }

    for (const header of nextHeaders) {
      if (!header.hasAttribute(BANNER_ATTR)) header.setAttribute(BANNER_ATTR, '');
      // The top bar is 64px high at desktop widths. Measure it when possible
      // so the channel row is pushed below the real (possibly fixed) bar.
      try {
        const bar = findHeaderBar(header);
        const height = bar ? Math.round(bar.getBoundingClientRect().height) : 0;
        if (height > 0 && height < 200) {
          header.style.setProperty(HEADER_OFFSET_VAR, height + 'px');
        } else if (!header.style.getPropertyValue(HEADER_OFFSET_VAR)) {
          header.style.setProperty(HEADER_OFFSET_VAR, '64px');
        }
      } catch (_) {
        /* a missing layout box in a test DOM is fine; CSS has a 64px fallback */
      }
    }
    for (const feed of nextFeeds) feed.setAttribute(FEED_ATTR, '');

    layoutHeaders = nextHeaders;
    layoutFeeds = nextFeeds;
  }

  /* ------------------------------------------------------------------ */
  /* scan / counts                                                        */
  /* ------------------------------------------------------------------ */

  function summarize(selected) {
    return Rules.countSelection(selected);
  }

  function broadcastCount() {
    try {
      chrome.runtime.sendMessage({ type: 'BILICLEAN_COUNT', count: counts.total }, () => {
        consumeRuntimeError();
      });
    } catch (_) {
      /* Extension was reloaded/disabled: stay quiet, page state is harmless. */
    }
  }

  function setCounts(next) {
    const previousTotal = counts.total;
    const nextSignature = signatureOf(next);
    const changed = nextSignature !== countsSignature;
    counts = next;
    countsSignature = nextSignature;
    // Avoid noisy initial zero broadcasts. Any change involving a non-zero
    // page count (including going back to zero) is sent to the worker/popup.
    if (changed && (next.total > 0 || previousTotal > 0)) broadcastCount();
  }

  function scanNow(reason) {
    if (scanTimer !== null) {
      clearTimeout(scanTimer);
      scanTimer = null;
    }
    if (!settingsLoaded) return;
    if (scanInProgress) {
      pendingScan = true;
      return;
    }

    scanInProgress = true;
    lastScanReason = reason || 'scan';
    try {
      let selected = [];
      if (settings.enabled) {
        try {
          const candidates = Rules.collectCandidates(document, settings, location);
          selected = Rules.resolveCandidates(candidates);
        } catch (_) {
          // Fail-open for an unexpected layout: restore everything rather than
          // hiding something we do not understand.
          selected = [];
        }
      }
      applySelection(selected);
      applyLayoutHints(selected);
      setCounts(summarize(selected));
    } catch (_) {
      // Absolute fail-open. Never thrash the console on every mutation.
      try { clearHiddenAttributes(); } catch (_) { /* ignore */ }
      try { clearLayoutHints(); } catch (_) { /* ignore */ }
      setCounts(Rules.createCounts());
    } finally {
      scanInProgress = false;
      if (pendingScan) {
        pendingScan = false;
        scheduleScan(0);
      }
    }
  }

  function scheduleScan(delay) {
    if (scanTimer !== null) return;
    const wait = typeof delay === 'number' && delay >= 0 ? delay : SCAN_DELAY_MS;
    scanTimer = setTimeout(() => {
      scanTimer = null;
      scanNow('mutation');
    }, wait);
  }

  /* ------------------------------------------------------------------ */
  /* navigation                                                           */
  /* ------------------------------------------------------------------ */

  function onNavigated() {
    // Route changed: the old page's counts must not leak into the new one.
    // Clear marks, publish zero, then let the (possibly still updating) DOM
    // trigger a fresh scan. A fresh scan immediately follows anyway.
    clearHiddenAttributes();
    clearLayoutHints();
    setCounts(Rules.createCounts());
    scheduleScan(0);
  }

  function checkUrlChanged() {
    let href;
    try { href = location.href; } catch (_) { return false; }
    if (href === lastUrl) return false;
    lastUrl = href;
    onNavigated();
    return true;
  }

  function handleHistorySignal() {
    if (checkUrlChanged()) return;
    scheduleScan(30);
  }

  function patchHistoryInIsolatedWorld() {
    // In Chrome the page runs in the MAIN world and uses its own History
    // methods; page-hook.js covers that. In single-world environments (jsdom
    // tests, some embeddings) this patch is what notifies us of pushState.
    try {
      for (const method of ['pushState', 'replaceState']) {
        const original = history[method];
        if (typeof original !== 'function') continue;
        history[method] = function patchedHistoryMethod() {
          const result = original.apply(this, arguments);
          try { handleHistorySignal(); } catch (_) { /* ignore */ }
          return result;
        };
      }
    } catch (_) {
      /* history may be frozen in exotic environments */
    }
  }

  /* ------------------------------------------------------------------ */
  /* observers / listeners                                                */
  /* ------------------------------------------------------------------ */

  function isRelevantAttributeTarget(el) {
    if (!el || el.nodeType !== 1) return false;
    try {
      if (el.closest && el.closest(Rules.CARD_ROOT_SELECTOR)) return true;
      if (el.closest && el.closest('.bili-header, .bili-header__bar, .feed-card, .bili-feed-card, .recommended-swipe, .vui_carousel, .carousel-area, .floor-single-card, .ad-report, .video-list, .search-page, .video-page-special-card-small, .video-page-game-card-small, .video-card-ad-small, .palette-button-adcard, .bili-dyn-card-video, .bili-dyn-card-ogv')) return true;
      const cls = typeof el.className === 'string' ? el.className : '';
      if (/(bili-|feed|carousel|swipe|floor|video-list|video-card|ad-report|ad-floor|slide-ad|palette-button|search-page)/.test(cls)) return true;
      if (el.tagName === 'A' && el.closest && el.closest(Rules.CARD_ROOT_SELECTOR)) return true;
    } catch (_) {
      return true;
    }
    return false;
  }

  function onMutations(records) {
    if (!settingsLoaded) return;
    for (const record of records) {
      if (record.type === 'childList') {
        scheduleScan();
        return;
      }
      if (record.type === 'attributes') {
        if (isRelevantAttributeTarget(record.target)) {
          scheduleScan();
          return;
        }
        continue;
      }
      if (record.type === 'characterData') {
        const parent = record.target && record.target.parentElement;
        if (parent && parent.closest && parent.closest('.bili-video-card')) {
          scheduleScan();
          return;
        }
      }
    }
  }

  function startDomObserver() {
    if (domObserver) return;
    try {
      domObserver = new MutationObserver(onMutations);
      domObserver.observe(document, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['class', 'href']
      });
    } catch (_) {
      domObserver = null;
    }
  }

  function onRuntimeMessage(message, _sender, sendResponse) {
    if (!message || typeof message !== 'object') return;
    try {
      if (message.type === 'BILICLEAN_GET_STATUS') {
        scanNow('status');
        sendResponse({ ok: true, status: getStatus() });
        return;
      }
      if (message.type === 'BILICLEAN_APPLY_SETTINGS') {
        settings = Rules.normalizeSettings(message.settings);
        settingsLoaded = true;
        scanNow('apply-settings');
        sendResponse({ ok: true, status: getStatus() });
        return;
      }
      if (message.type === 'BILICLEAN_REFRESH') {
        scanNow('refresh');
        sendResponse({ ok: true, status: getStatus() });
      }
    } catch (_) {
      try { sendResponse({ ok: false }); } catch (__) { /* port already closed */ }
    }
  }

  function start() {
    patchHistoryInIsolatedWorld();
    startDomObserver();

    window.addEventListener('popstate', handleHistorySignal, true);
    window.addEventListener('hashchange', handleHistorySignal, true);
    window.addEventListener('biliclean:locationchange', handleHistorySignal, true);
    window.addEventListener('resize', () => scheduleScan(150), { passive: true });
    window.addEventListener('pageshow', () => scheduleScan(0));
    window.addEventListener('load', () => scheduleScan(0), { once: true });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) scheduleScan(0);
    });
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => scheduleScan(0), { once: true });
    } else {
      scheduleScan(0);
    }

    try { chrome.runtime.onMessage.addListener(onRuntimeMessage); } catch (_) { /* ignore */ }
    try { chrome.storage.onChanged.addListener(onStorageChanged); } catch (_) { /* ignore */ }

    urlWatchTimer = setInterval(() => {
      try { checkUrlChanged(); } catch (_) { /* ignore */ }
    }, URL_WATCH_MS);

    loadSettings((loaded) => {
      if (settingsLoaded) return; // a storage event or message won the race
      settings = loaded;
      settingsLoaded = true;
      scanNow('init');
    });

    // Small debugging surface for QA. Chrome keeps it inside the isolated world.
    try {
      Object.defineProperty(root, '__biliClean', {
        configurable: true,
        value: {
          version: Rules.VERSION,
          getStatus,
          getSettings: () => Object.assign({}, settings),
          getLastScanReason: () => lastScanReason,
          rescan: () => { scanNow('manual'); return getStatus(); }
        }
      });
    } catch (_) { /* ignore */ }
  }

  start();
})();
