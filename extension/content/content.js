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
  const REVEAL_ATTR = 'data-biliclean-revealed';
  const HEADER_OFFSET_VAR = '--biliclean-header-offset';
  const SCAN_DELAY_MS = 100;
  const URL_WATCH_MS = 400;

  /* Homepage first-screen auto-fill (v1.0.2). Only when the recommended
   * carousel is hidden we temporarily bring `.load-more-anchor` into view and
   * dispatch scroll events to let Bilibili load another batch. All numbers are
   * deliberately bounded: a shortage episode gets at most 3 attempts. */
  const AUTOFILL_SETTLE_MS = 700;
  const AUTOFILL_SKELETON_SETTLE_MS = 2500;
  const AUTOFILL_SCROLL_GAP_MS = 250;
  const AUTOFILL_MAX_SCROLLS_PER_ATTEMPT = 2;
  const AUTOFILL_MAX_ATTEMPTS = 3;
  const AUTOFILL_RETRY_DELAYS_MS = [800, 1200];
  const AUTOFILL_ANCHOR_PROPS = ['position', 'transform', 'opacity', 'pointer-events', 'z-index'];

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

  const autofillCardIds = new WeakMap();
  let autofillNextCardId = 1;
  const autofillState = {
    phase: 'idle', // idle | settling | pulsing | retrying | exhausted
    key: null,
    grid: null,
    attempts: 0,
    timer: null,
    pulse: null // { anchor, savedStyle, events } while the temporary anchor styles are applied
  };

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
    try { clearHeadReveals(); } catch (_) { /* ignore */ }
    for (const header of layoutHeaders) {
      header.removeAttribute(BANNER_ATTR);
      try { header.style.removeProperty(HEADER_OFFSET_VAR); } catch (_) { /* ignore */ }
    }
    for (const feed of layoutFeeds) feed.removeAttribute(FEED_ATTR);
    layoutHeaders = new Set();
    layoutFeeds = new Set();
  }

  function clearHeadReveals() {
    for (const el of Array.from(document.querySelectorAll('[' + REVEAL_ATTR + ']'))) {
      el.removeAttribute(REVEAL_ATTR);
    }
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
  /* homepage first-screen auto-fill                                     */
  /* ------------------------------------------------------------------ */

  function isAutofillHomePath() {
    try {
      const host = String(location.hostname || '').toLowerCase();
      const pathname = String(location.pathname || '/');
      return (host === 'www.bilibili.com' || host === 'bilibili.com') &&
        (pathname === '/' || pathname === '/index.html' || pathname === '/index.shtml');
    } catch (_) {
      return false;
    }
  }

  function autofillCardId(card) {
    let id = autofillCardIds.get(card);
    if (!id) {
      id = autofillNextCardId;
      autofillNextCardId += 1;
      autofillCardIds.set(card, id);
    }
    return id;
  }

  function isAutofillCardVisible(card) {
    if (!card || card.nodeType !== 1) return false;
    try {
      if (card.closest && card.closest('[' + HIDDEN_ATTR + ']')) return false;
    } catch (_) {
      return false;
    }
    let node = card;
    while (node && node.nodeType === 1) {
      if (node.hasAttribute && node.hasAttribute('hidden')) return false;
      let cs = null;
      try { cs = window.getComputedStyle(node); } catch (_) { cs = null; }
      if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse')) return false;
      node = node.parentElement;
    }
    return true;
  }

  /**
   * Loaded-card signature, or null for a skeleton/placeholder. We prefer
   * Bilibili's real title node; the fallbacks keep simple local fixtures and
   * future minor markup changes working without ever counting skeletons.
   */
  function getLoadedCardSignature(card) {
    let title = '';
    try {
      const titleEl = card.querySelector('.bili-video-card__info--tit');
      if (titleEl) title = String(titleEl.textContent || titleEl.getAttribute('title') || '').replace(/\s+/g, ' ').trim();
      if (!title) {
        const heading = card.querySelector('h1, h2, h3, h4');
        if (heading) title = String(heading.textContent || '').replace(/\s+/g, ' ').trim();
      }
      if (!title) {
        const titledLink = card.querySelector('a[title]');
        if (titledLink) title = String(titledLink.getAttribute('title') || '').replace(/\s+/g, ' ').trim();
      }
      if (!title && card.querySelector('.bili-video-card__skeleton')) return null;
      if (!title) {
        const image = card.querySelector('img[alt]');
        if (image) title = String(image.getAttribute('alt') || '').trim();
      }
      if (!title) title = String(card.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 160);
    } catch (_) {
      return null;
    }
    if (!title) return null;
    let href = '';
    try {
      const link = card.querySelector('a[href]');
      if (link) href = link.getAttribute('href') || '';
    } catch (_) { href = ''; }
    return title + '|' + href;
  }

  function parseGridColumnCount(template) {
    if (!template || template === 'none') return 0;
    const text = String(template).trim();
    if (!text || text === 'none') return 0;
    // In a real browser the computed value is already resolved into pixel
    // tracks; some non-browser DOM implementations keep `repeat(N, ...)`.
    const repeatMatch = text.match(/^repeat\(\s*(\d+)\s*,/i);
    if (repeatMatch) {
      const count = parseInt(repeatMatch[1], 10);
      return count > 0 && count < 50 ? count : 0;
    }
    let count = 0;
    let token = '';
    let depth = 0;
    for (let i = 0; i < text.length; i += 1) {
      const ch = text.charAt(i);
      if (ch === '(' || ch === '[') depth += 1;
      else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
      if (/\s/.test(ch) && depth === 0) {
        if (token) { count += 1; token = ''; }
      } else {
        token += ch;
      }
    }
    if (token) count += 1;
    return count > 0 && count < 50 ? count : 0;
  }

  function getAutofillColumns(grid) {
    try {
      const cs = window.getComputedStyle(grid);
      if (!cs || (cs.display !== 'grid' && cs.display !== 'inline-grid')) return 0;
      return parseGridColumnCount(cs.gridTemplateColumns);
    } catch (_) {
      return 0;
    }
  }

  function findAutofillAnchor(grid) {
    if (!grid) return null;
    for (const child of Array.from(grid.children || [])) {
      if (!child.classList || !child.classList.contains('load-more-anchor')) continue;
      try {
        const cs = window.getComputedStyle(child);
        if (!cs || cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return null;
      } catch (_) {
        return null;
      }
      return child;
    }
    return null;
  }

  function collectAutofillCards(grid) {
    const loaded = [];
    let pending = 0;
    let nodes = [];
    try { nodes = Array.from(grid.querySelectorAll('.bili-video-card')); } catch (_) { nodes = []; }
    for (const card of nodes) {
      if (!isAutofillCardVisible(card)) continue;
      const signature = getLoadedCardSignature(card);
      if (signature === null) {
        pending += 1;
        continue;
      }
      loaded.push({ el: card, marker: autofillCardId(card) + ':' + signature });
    }
    return { loaded, pending };
  }

  /**
   * Measure whether the current page needs a first-screen refill. Returns null
   * unless settings are on, we are on the real homepage path, the hidden
   * carousel has marked this grid, and the grid exposes a positive column
   * count. Column-count fallback is intentionally absent: guessing here would
   * risk starting scroll-triggered loading on an unknown layout.
   */
  function measureAutofill() {
    if (!settingsLoaded || !settings.enabled) return null;
    if (!isAutofillHomePath()) return null;
    let grids;
    try { grids = document.querySelectorAll('[' + FEED_ATTR + ']'); } catch (_) { return null; }
    if (!grids || grids.length === 0) return null;
    let grid = null;
    for (const el of Array.from(grids)) {
      if (el && el.isConnected && el.classList && el.classList.contains('container') && el.classList.contains('is-version8')) {
        grid = el;
        break;
      }
    }
    if (!grid) {
      for (const el of Array.from(grids)) {
        if (el && el.isConnected) { grid = el; break; }
      }
    }
    if (!grid) return null;
    let swipe = null;
    try { swipe = grid.querySelector('.recommended-swipe'); } catch (_) { swipe = null; }
    if (!swipe || !swipe.hasAttribute(HIDDEN_ATTR)) return null;

    const columns = getAutofillColumns(grid);
    if (!columns) return null;
    const target = columns * 2;
    const info = collectAutofillCards(grid);
    const anchor = findAutofillAnchor(grid);
    const signature = info.loaded.map((item) => item.marker).join('\n');
    const stateKey = [
      columns,
      target,
      info.loaded.length,
      info.pending,
      anchor ? 'a' : 'n',
      signature
    ].join('|');
    return {
      grid,
      columns,
      target,
      count: info.loaded.length,
      pending: info.pending,
      anchor,
      stateKey
    };
  }

  function dispatchAutofillScroll() {
    try { window.dispatchEvent(new Event('scroll')); } catch (_) { /* ignore */ }
  }

  function snapshotAutofillAnchorStyle(anchor) {
    const saved = [];
    for (const name of AUTOFILL_ANCHOR_PROPS) {
      saved.push({
        name,
        value: anchor.style.getPropertyValue(name),
        priority: anchor.style.getPropertyPriority(name)
      });
    }
    return saved;
  }

  function restoreAutofillAnchorStyle(anchor, saved) {
    if (!anchor || !anchor.style || !saved) return;
    for (const entry of saved) {
      try {
        if (entry.value === '') anchor.style.removeProperty(entry.name);
        else anchor.style.setProperty(entry.name, entry.value, entry.priority);
      } catch (_) { /* ignore */ }
    }
    // If the anchor had no inline style at all, remove the now-empty attribute
    // too so the DOM is byte-for-byte back to its original state.
    if (saved.hadStyleAttribute === false) {
      try {
        if ((anchor.getAttribute('style') || '').trim() === '') anchor.removeAttribute('style');
      } catch (_) { /* ignore */ }
    }
  }

  function applyAutofillAnchorStyle(anchor, grid) {
    const rect = anchor.getBoundingClientRect();
    const gridRect = grid.getBoundingClientRect();
    const viewportHeight = window.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 0;
    let targetTop = gridRect.top + 8;
    if (viewportHeight > 0) {
      const bottomLimit = viewportHeight - Math.max(0, rect.height) - 8;
      if (bottomLimit >= 8) targetTop = Math.min(targetTop, bottomLimit);
      else targetTop = 8;
    }
    if (!Number.isFinite(targetTop) || targetTop < 8) targetTop = 8;
    let shift = rect.top - targetTop;
    if (!Number.isFinite(shift)) shift = 0;
    anchor.style.setProperty('position', 'relative', 'important');
    anchor.style.setProperty('transform', 'translateY(' + (-shift) + 'px)', 'important');
    anchor.style.setProperty('opacity', '0', 'important');
    anchor.style.setProperty('pointer-events', 'none', 'important');
    anchor.style.setProperty('z-index', '-1', 'important');
  }

  function autofillClearTimer() {
    if (autofillState.timer !== null) {
      clearTimeout(autofillState.timer);
      autofillState.timer = null;
    }
  }

  function autofillRestoreAnchor() {
    if (!autofillState.pulse) return;
    const pulse = autofillState.pulse;
    autofillState.pulse = null;
    restoreAutofillAnchorStyle(pulse.anchor, pulse.savedStyle);
  }

  function autofillCancelAll() {
    autofillClearTimer();
    autofillRestoreAnchor();
    autofillState.phase = 'idle';
    autofillState.key = null;
    autofillState.grid = null;
    autofillState.attempts = 0;
  }

  function autofillSchedule(delay, handler) {
    autofillClearTimer();
    autofillState.timer = setTimeout(() => {
      autofillState.timer = null;
      try {
        handler();
      } catch (_) {
        autofillCancelAll();
      }
    }, delay);
  }

  function autofillFinishAttempt() {
    autofillRestoreAnchor();
    if (autofillState.attempts >= AUTOFILL_MAX_ATTEMPTS) {
      autofillState.phase = 'exhausted';
      return;
    }
    autofillState.phase = 'retrying';
    const index = Math.min(Math.max(autofillState.attempts - 1, 0), AUTOFILL_RETRY_DELAYS_MS.length - 1);
    autofillSchedule(AUTOFILL_RETRY_DELAYS_MS[index], autofillOnRetryTimer);
  }

  function autofillStartAttempt(ctx) {
    autofillState.attempts += 1;
    const anchor = ctx && ctx.anchor;
    if (!anchor || !anchor.isConnected) {
      autofillFinishAttempt();
      return;
    }
    const savedStyle = snapshotAutofillAnchorStyle(anchor);
    savedStyle.hadStyleAttribute = anchor.hasAttribute('style');
    try {
      applyAutofillAnchorStyle(anchor, ctx.grid);
    } catch (_) {
      restoreAutofillAnchorStyle(anchor, savedStyle);
      autofillFinishAttempt();
      return;
    }
    autofillState.phase = 'pulsing';
    autofillState.pulse = { anchor, savedStyle, events: 1 };
    dispatchAutofillScroll();
    autofillSchedule(AUTOFILL_SCROLL_GAP_MS, autofillOnPulseTimer);
  }

  function autofillOnSettleTimer() {
    if (autofillState.phase !== 'settling') return;
    let ctx = null;
    try { ctx = measureAutofill(); } catch (_) { ctx = null; }
    if (!ctx || ctx.count >= ctx.target || ctx.stateKey !== autofillState.key || ctx.grid !== autofillState.grid) {
      evaluateAutofill();
      return;
    }
    autofillStartAttempt(ctx);
  }

  function autofillOnRetryTimer() {
    if (autofillState.phase !== 'retrying') return;
    let ctx = null;
    try { ctx = measureAutofill(); } catch (_) { ctx = null; }
    if (!ctx || ctx.count >= ctx.target || ctx.stateKey !== autofillState.key || ctx.grid !== autofillState.grid) {
      evaluateAutofill();
      return;
    }
    if (autofillState.attempts >= AUTOFILL_MAX_ATTEMPTS) {
      autofillState.phase = 'exhausted';
      return;
    }
    autofillStartAttempt(ctx);
  }

  function autofillOnPulseTimer() {
    if (autofillState.phase !== 'pulsing' || !autofillState.pulse) return;
    let ctx = null;
    try { ctx = measureAutofill(); } catch (_) { ctx = null; }
    if (!ctx || ctx.count >= ctx.target || ctx.stateKey !== autofillState.key || ctx.grid !== autofillState.grid) {
      // Already satisfied (or no longer eligible): stop before dispatching
      // another scroll event and restore the anchor's original inline style.
      evaluateAutofill();
      return;
    }
    if (autofillState.pulse.events < AUTOFILL_MAX_SCROLLS_PER_ATTEMPT) {
      autofillState.pulse.events += 1;
      dispatchAutofillScroll();
      autofillSchedule(AUTOFILL_SCROLL_GAP_MS, autofillOnPulseTimer);
      return;
    }
    autofillFinishAttempt();
  }

  /**
   * Called after every full scan (and only then). It never creates a timer
   * for an unchanged exhausted shortage; a new shortage state (new cards,
   * "换一换", new column count, anchor appearing, ...) starts a new episode.
   */
  function evaluateAutofill() {
    let ctx = null;
    try { ctx = measureAutofill(); } catch (_) { ctx = null; }
    if (!ctx || ctx.count >= ctx.target) {
      autofillCancelAll();
      return;
    }
    const sameState = autofillState.key === ctx.stateKey && autofillState.grid === ctx.grid;
    if (!sameState) {
      autofillClearTimer();
      autofillRestoreAnchor();
      autofillState.key = ctx.stateKey;
      autofillState.grid = ctx.grid;
      autofillState.attempts = 0;
      autofillState.phase = 'settling';
      autofillSchedule(ctx.pending > 0 ? AUTOFILL_SKELETON_SETTLE_MS : AUTOFILL_SETTLE_MS, autofillOnSettleTimer);
      return;
    }
    if (autofillState.phase === 'idle') {
      autofillState.phase = 'settling';
      autofillSchedule(ctx.pending > 0 ? AUTOFILL_SKELETON_SETTLE_MS : AUTOFILL_SETTLE_MS, autofillOnSettleTimer);
    }
  }

  /* ------------------------------------------------------------------ */
  /* v1.0.5: homepage head .feed-card group reveal (换一换 / first screen) */
  /* ------------------------------------------------------------------ */

  function getDirectHeadFeedCards(grid) {
    const cards = [];
    if (!grid) return cards;
    for (const child of Array.from(grid.children || [])) {
      if (child.classList && child.classList.contains('feed-card')) cards.push(child);
    }
    return cards;
  }

  function countVisibleLoadedHeadVideos(headCards) {
    let count = 0;
    for (const feedCard of headCards) {
      let cards = [];
      try { cards = Array.from(feedCard.querySelectorAll('.bili-video-card')); } catch (_) { cards = []; }
      for (const card of cards) {
        if (getLoadedCardSignature(card) === null) continue;
        if (!isAutofillCardVisible(card)) continue;
        count += 1;
      }
    }
    return count;
  }

  function feedCardHasLoadedVideo(feedCard) {
    let cards = [];
    try { cards = Array.from(feedCard.querySelectorAll('.bili-video-card')); } catch (_) { cards = []; }
    for (const card of cards) {
      if (getLoadedCardSignature(card) !== null) return true;
    }
    return false;
  }

  /**
   * Bilibili's responsive CSS hides some direct head `.feed-card` items via
   * `.container .feed-card:nth-of-type(n+9)` (4-col) / n+12 (5-col) because
   * the carousel used to occupy the first two rows. With the carousel hidden,
   * those loaded cards stay display:none and old `.bili-feed-card` P items
   * rise into the first two rows. Every scan recomputes from scratch: clear
   * our previous reveal marks, count visible loaded normal video cards in the
   * DIRECT `.feed-card` group only, then reveal (DOM order) only the minimum
   * Bili-CSS-hidden, not-ad-hidden, loaded normal cards needed to reach
   * columns x 2. Revealed cards are never promoAd targets and only change
   * visibility; hidden counts / GET_STATUS are untouched.
   */
  function applyHeadRevealHints() {
    clearHeadReveals();
    if (!settingsLoaded || !settings.enabled) return;
    if (!isAutofillHomePath()) return;
    const grid = document.querySelector('.container.is-version8[' + FEED_ATTR + ']');
    if (!grid) return;
    const columns = getAutofillColumns(grid);
    if (!columns) return;
    const target = columns * 2;
    const headCards = getDirectHeadFeedCards(grid);
    let visibleCount = countVisibleLoadedHeadVideos(headCards);
    if (visibleCount >= target) return;

    for (const feedCard of headCards) {
      if (visibleCount >= target) break;
      // Never revive a card our own hiding rules removed (ads, feed live...).
      if (feedCard.closest('[' + HIDDEN_ATTR + ']')) continue;
      let cs = null;
      try { cs = window.getComputedStyle(feedCard); } catch (_) { cs = null; }
      // Only cards hidden by Bilibili's own CSS (nth-of-type display:none).
      if (!cs || cs.display !== 'none') continue;
      if (!feedCardHasLoadedVideo(feedCard)) continue;
      feedCard.setAttribute(REVEAL_ATTR, '1');
      const after = countVisibleLoadedHeadVideos(headCards);
      if (after <= visibleCount) {
        // The reveal rule did not take effect (unexpected layout): revert and
        // move on instead of accumulating marks or loop-revealing.
        feedCard.removeAttribute(REVEAL_ATTR);
        continue;
      }
      visibleCount = after;
    }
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
      try {
        applyHeadRevealHints();
      } catch (_) {
        try { clearHeadReveals(); } catch (__) { /* ignore */ }
      }
      setCounts(summarize(selected));
      try { evaluateAutofill(); } catch (_) { autofillCancelAll(); }
    } catch (_) {
      // Absolute fail-open. Never thrash the console on every mutation.
      try { clearHiddenAttributes(); } catch (_) { /* ignore */ }
      try { clearLayoutHints(); } catch (_) { /* ignore */ }
      try { autofillCancelAll(); } catch (_) { /* ignore */ }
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
    autofillCancelAll();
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
    window.addEventListener('pagehide', () => {
      try { autofillCancelAll(); } catch (_) { /* ignore */ }
      try { clearHeadReveals(); } catch (_) { /* ignore */ }
    });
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
          getAutofillPhase: () => autofillState.phase,
          rescan: () => { scanNow('manual'); return getStatus(); }
        }
      });
    } catch (_) { /* ignore */ }
  }

  start();
})();
