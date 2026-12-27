/*
 * BiliClean · 哔哩净化 — DOM detection rules (pure functions, no side effects).
 *
 * Loaded before content.js in the content-script world. Also exposes
 * globalThis.BiliCleanRules for debugging and for the extension's own tests.
 *
 * Design rules:
 *  - Only explicit advertising markers are trusted. Titles, uploader names,
 *    plain `trackid`, `spmid` and `data-loc-id` are never signals.
 *  - Nothing is removed from the DOM; callers only mark the returned elements.
 *  - A card is represented by the whole grid cell / feed wrapper when known,
 *    so hiding it never leaves an empty grid column.
 *  - Nested candidates are collapsed to the outermost target and counted once.
 */
(function initBiliCleanRules(global) {
  'use strict';

  const VERSION = '1.0.4';
  const STORAGE_KEY = 'settings';
  const CATEGORIES = Object.freeze(['promoVideos', 'banners', 'pageAds', 'courseCards']);
  // Lower number wins when two enabled categories point at the exact same target.
  const CATEGORY_PRIORITY = Object.freeze({ banners: 1, pageAds: 2, promoVideos: 3, courseCards: 4 });
  const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    promoVideos: true,
    banners: true,
    pageAds: true,
    courseCards: true
  });

  /* ------------------------------------------------------------------ */
  /* Settings / counts                                                    */
  /* ------------------------------------------------------------------ */

  function normalizeSettings(raw) {
    const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    return {
      enabled: typeof source.enabled === 'boolean' ? source.enabled : DEFAULT_SETTINGS.enabled,
      promoVideos: typeof source.promoVideos === 'boolean' ? source.promoVideos : DEFAULT_SETTINGS.promoVideos,
      banners: typeof source.banners === 'boolean' ? source.banners : DEFAULT_SETTINGS.banners,
      pageAds: typeof source.pageAds === 'boolean' ? source.pageAds : DEFAULT_SETTINGS.pageAds,
      courseCards: typeof source.courseCards === 'boolean' ? source.courseCards : DEFAULT_SETTINGS.courseCards
    };
  }

  function createCounts() {
    return {
      total: 0,
      byCategory: { promoVideos: 0, banners: 0, pageAds: 0, courseCards: 0 }
    };
  }

  function countSelection(selected) {
    const counts = createCounts();
    for (const candidate of selected) {
      if (candidate && counts.byCategory[candidate.category] !== undefined) {
        counts.byCategory[candidate.category] += 1;
        counts.total += 1;
      }
    }
    return counts;
  }

  /* ------------------------------------------------------------------ */
  /* Selectors                                                            */
  /* ------------------------------------------------------------------ */

  // Explicit ad slots (video page, bangumi page, ...). Kept in sync with
  // PROJECT_BRIEF plus the live-validated floating `.palette-button-adcard`.
  // v1.0.3: Bilibili's homepage `FixedAdCard` component renders its closed /
  // frequency-limited state as `.fixed-card` (holding `.btn-ad` + `.line`)
  // inside the side palette. Hide the whole ad-only wrapper (and `.btn-ad` as
  // a defensive scoped fallback); never a bare page-wide `.fixed-card` /
  // `.btn-ad`, so other palette buttons and unrelated controls stay intact.
  const PAGE_AD_SELECTORS = Object.freeze([
    '.ad-report',
    '.strip-ad',
    '.left-banner',
    '.right-bottom-banner',
    '.ad-floor-exp',
    '.ad-floor-cover',
    '#slide_ad',
    '.slide-ad-exp',
    '.slide-gg',
    '.video-card-ad-small',
    '.video-page-special-card-small',
    '.video-page-game-card-small',
    '.palette-button-adcard',
    '.palette-button-wrap .fixed-card',
    '.palette-button-wrap .btn-ad'
  ]);

  // Homepage banners / carousels / promotion slots.
  const BANNER_SELECTORS = Object.freeze([
    '.bili-header__banner',
    '.vui_carousel',
    '.carousel-area',
    '.recommended-swipe',
    '.floor-single-card'
  ]);

  // Badge-like elements that live inside an advertising card.
  const AD_BADGE_SELECTOR = [
    '.bili-video-card__stats--ad',
    '.bili-video-card__info--ad',
    '.bili-video-card__info--creative-ad',
    '.bili-video-card__stats--text'
  ].join(', ');

  // Only an exact "ad" label counts for the generic text badge; numeric stats
  // (play count, danmaku count...) also use `__stats--text`, so never use
  // substring matching here.
  const AD_TEXT_RE = /^(广告|赞助|推广)$/;

  // Card-shaped containers whose links may carry ad-delivery signals.
  const CARD_ROOT_SELECTOR = [
    '.bili-video-card',
    '.video-page-card-small',
    '.video-page-special-card-small',
    '.video-page-game-card-small',
    '.video-card-ad-small',
    '.bili-dyn-card-video',
    '.bili-dyn-card-ogv',
    '.video-card'
  ].join(', ');

  // v1.0.4: a live recommendation mixed into the homepage recommendation
  // grid. Bilibili renders it as a direct child `.bili-live-card.is-rcmd` of a
  // `.bili-feed-card` grid item inside `.container.is-version8` (no
  // `.bili-video-card` wrapper at all). Only this exact scoped structure is
  // treated as a promotional card -- never a generic `.bili-live-card`, the
  // "直播中" text, or a live.bilibili.com link alone.
  const FEED_LIVE_SELECTOR = '.container.is-version8 .bili-feed-card > .bili-live-card.is-rcmd';

  // Homepage-only context for the banner rules. `.vui_carousel` and friends
  // are generic VUI components used across Bilibili, so they must only count
  // when they sit inside the homepage header / recommendation carousel.
  const HOME_MARKER_SELECTOR = '.recommended-swipe, .recommended-container_floor-aside, .feed2, .bili-feed4-layout, .bili-header--large .bili-header__channel';
  const BANNER_CONTEXT_SELECTOR = '.bili-header, .bili-header__banner, .recommended-swipe, .feed2, .bili-feed4, .bili-feed4-layout, .container.is-version8, .recommended-container_floor-aside';

  /* ------------------------------------------------------------------ */
  /* Small DOM helpers                                                    */
  /* ------------------------------------------------------------------ */

  function classText(el) {
    if (!el || el.nodeType !== 1) return '';
    const value = typeof el.className === 'string' ? el.className : el.getAttribute('class');
    return value || '';
  }

  function hasClass(el, name) {
    return !!(el && el.nodeType === 1 && (' ' + classText(el) + ' ').indexOf(' ' + name + ' ') !== -1);
  }

  function safeQueryAll(root, selector) {
    try {
      if (!root || typeof root.querySelectorAll !== 'function') return [];
      return Array.prototype.slice.call(root.querySelectorAll(selector));
    } catch (_) {
      // A malformed selector or an unusual DOM implementation must never break
      // the other rules. Fail-open.
      return [];
    }
  }

  function safeClosest(el, selector) {
    try {
      return el && typeof el.closest === 'function' ? el.closest(selector) : null;
    } catch (_) {
      return null;
    }
  }

  function parseUrl(href, baseHref) {
    if (typeof href !== 'string' || href === '') return null;
    try {
      return new URL(href, baseHref || 'https://www.bilibili.com/');
    } catch (_) {
      return null;
    }
  }

  function isBilibiliHost(hostname) {
    const host = String(hostname || '').toLowerCase();
    return host === 'bilibili.com' || host.endsWith('.bilibili.com');
  }

  /**
   * True only for the Bilibili homepage (or a home-shaped fixture served on
   * another path). Search / video / dynamic / other sub-sites return false,
   * so generic carousel classes are never hidden there.
   */
  function isHomeContext(doc, loc) {
    const host = String((loc && loc.hostname) || '').toLowerCase();
    const pathname = String((loc && loc.pathname) || '/');
    if ((host === 'www.bilibili.com' || host === 'bilibili.com') &&
        (pathname === '/' || pathname === '/index.html' || pathname === '/index.shtml')) {
      return true;
    }
    return safeQueryAll(doc, HOME_MARKER_SELECTOR).length > 0;
  }

  function isSearchContext(doc, loc) {
    const host = String((loc && loc.hostname) || '').toLowerCase();
    const pathname = String((loc && loc.pathname) || '');
    if (host === 'search.bilibili.com') return true;
    if (host === 'www.bilibili.com' || host === 'bilibili.com') {
      if (/^\/search(\/|$)/.test(pathname)) return true;
      // Local fixtures often live on another path while keeping real markup.
      if (safeQueryAll(doc, '.search-page, .search-all-list, .search-page-wrapper, .search-content').length > 0) return true;
    }
    return false;
  }

  /* ------------------------------------------------------------------ */
  /* Link based advertising signals                                       */
  /* ------------------------------------------------------------------ */

  /**
   * A card-level link is treated as an advertising delivery link when it
   * points at Bilibili's ad click domain or carries the ad-only `creative_id`
   * parameter. We intentionally ignore `trackid`, `spmid`, `data-loc-id`,
   * `caid` etc. because ordinary recommendation links use them too.
   */
  function isAdHref(href, baseHref) {
    const url = parseUrl(href, baseHref);
    if (!url) return false;
    if (url.hostname.toLowerCase() === 'cm.bilibili.com') return true;
    try {
      if (url.searchParams.has('creative_id')) return true;
    } catch (_) {
      return false;
    }
    return false;
  }

  function cardHasAdLink(card, baseHref) {
    const anchors = safeQueryAll(card, 'a[href]');
    for (const anchor of anchors) {
      if (isAdHref(anchor.getAttribute('href'), baseHref)) return true;
    }
    return false;
  }

  function isCheeseHref(href, baseHref) {
    const url = parseUrl(href, baseHref);
    if (!url) return false;
    if (!isBilibiliHost(url.hostname)) return false;
    return /^\/cheese\/play(?:\/|$)/.test(url.pathname);
  }

  function cardHasCheeseLink(card, baseHref) {
    const anchors = safeQueryAll(card, 'a[href]');
    for (const anchor of anchors) {
      if (isCheeseHref(anchor.getAttribute('href'), baseHref)) return true;
    }
    return false;
  }

  /* ------------------------------------------------------------------ */
  /* Card -> hide target                                                  */
  /* ------------------------------------------------------------------ */

  /**
   * Return the element that should actually receive `display:none`.
   * Search results: the grid column (`.video-list.row > *` or a `col_*` cell).
   * Home feed: `.feed-card` (or lazily wrapped `.bili-feed-card`).
   * Otherwise: the card itself.
   */
  function findHideTarget(card, context) {
    if (!card || card.nodeType !== 1) return null;

    // Current search page: .video-list.row > div.col_3... > .bili-video-card
    const grid = safeClosest(card, '.video-list.row, .video-list');
    if (grid) {
      let item = card;
      let guard = 0;
      while (item && item.parentElement && item.parentElement !== grid && guard < 8) {
        item = item.parentElement;
        guard += 1;
      }
      if (item && item !== grid && item.parentElement === grid) return item;
    }

    // Search contexts with a slightly different grid wrapper: climb to the
    // direct grid cell as long as it contains exactly this one video card.
    if (context && context.isSearch) {
      let el = card;
      for (let depth = 0; el && el.parentElement && depth < 5; depth += 1) {
        const parent = el.parentElement;
        const parentClass = classText(parent);
        if (/(^|\s)(row|grid|video-list|search-result-list)(\s|$)/.test(parentClass)) {
          const cardCount = safeQueryAll(el, '.bili-video-card').length;
          if (cardCount === 1) {
            const ownClass = classText(el);
            if (/(^|\s)col(_|\b)/.test(ownClass) || /(^|\s)(row|video-list|search-result-list)(\s|$)/.test(parentClass)) {
              return el;
            }
          }
        }
        el = parent;
      }
    }

    // Home recommendation feed cells.
    const feedCard = safeClosest(card, '.feed-card');
    if (feedCard) return feedCard;
    const biliFeedCard = safeClosest(card, '.bili-feed-card');
    if (biliFeedCard) return biliFeedCard;
    const dynItem = safeClosest(card, '.bili-dyn-list__item');
    if (dynItem) return dynItem;

    return card;
  }

  function owningCard(badge) {
    return (
      safeClosest(badge, CARD_ROOT_SELECTOR) ||
      safeClosest(badge, '.bili-video-card__wrap, .bili-video-card__info') ||
      badge
    );
  }

  /* ------------------------------------------------------------------ */
  /* Candidate collection                                                 */
  /* ------------------------------------------------------------------ */

  function addCandidate(map, el, category, reason) {
    if (!el || el.nodeType !== 1) return;
    const previous = map.get(el);
    if (!previous) {
      map.set(el, {
        el,
        category,
        priority: CATEGORY_PRIORITY[category],
        reasons: [reason]
      });
      return;
    }
    if (previous.reasons.indexOf(reason) === -1) previous.reasons.push(reason);
    if (CATEGORY_PRIORITY[category] < previous.priority) {
      previous.category = category;
      previous.priority = CATEGORY_PRIORITY[category];
    }
  }

  function collectCandidates(doc, settings, loc) {
    const map = new Map();
    if (!settings || !settings.enabled || !doc) return [];

    const locationLike = loc || (doc.defaultView && doc.defaultView.location) || { href: 'https://www.bilibili.com/', hostname: 'www.bilibili.com', pathname: '/' };
    const baseHref = String(locationLike.href || 'https://www.bilibili.com/');
    const host = String(locationLike.hostname || '').toLowerCase();
    const context = { isSearch: isSearchContext(doc, locationLike), host, baseHref };

    /* ---- banners (homepage only) ---- */
    if (settings.banners && isHomeContext(doc, locationLike)) {
      for (const selector of BANNER_SELECTORS) {
        for (const el of safeQueryAll(doc, selector)) {
          // `.vui_carousel` / `.carousel-area` are generic VUI components.
          // Even on the homepage only treat them as banners inside the header
          // or the recommendation carousel containers -- never page-wide.
          if (selector === '.vui_carousel' || selector === '.carousel-area') {
            if (!safeClosest(el, BANNER_CONTEXT_SELECTOR)) continue;
          }
          addCandidate(map, el, 'banners', selector);
        }
      }
    }

    /* ---- page ads ---- */
    if (settings.pageAds) {
      for (const selector of PAGE_AD_SELECTORS) {
        for (const el of safeQueryAll(doc, selector)) addCandidate(map, el, 'pageAds', selector);
      }
    }

    /* ---- promotional video cards ---- */
    if (settings.promoVideos) {
      // 1) Explicit badge / exact "广告" "赞助" "推广" label.
      for (const badge of safeQueryAll(doc, AD_BADGE_SELECTOR)) {
        const isTextBadge = hasClass(badge, 'bili-video-card__stats--text');
        if (isTextBadge) {
          const text = String(badge.textContent || '').replace(/\s+/g, ' ').trim();
          if (!AD_TEXT_RE.test(text)) continue;
        }
        const card = owningCard(badge);
        const target = findHideTarget(card, context);
        if (target) addCandidate(map, target, 'promoVideos', isTextBadge ? 'ad-label-text' : 'ad-badge');
      }

      // 2) Card-level ad delivery links. Never rely on these parameters alone
      // outside a card-shaped container.
      for (const card of safeQueryAll(doc, CARD_ROOT_SELECTOR)) {
        if (!cardHasAdLink(card, baseHref)) continue;
        const target = findHideTarget(card, context);
        if (target) addCandidate(map, target, 'promoVideos', 'ad-link');
      }

      // 3) Recommendation live card mixed into the main homepage grid.
      // Hide the whole .bili-feed-card / .feed-card grid wrapper (via the
      // shared findHideTarget), not just the inner live card, so the grid
      // reflows and the v1.0.2 first-screen auto-fill stays in sync. This
      // rule is structural only (class + ancestry + is-rcmd); ordinary live
      // cards in independent sections are not matched by the scoped selector.
      for (const liveCard of safeQueryAll(doc, FEED_LIVE_SELECTOR)) {
        const target = findHideTarget(liveCard, context);
        if (target) addCandidate(map, target, 'promoVideos', 'feed-live-card');
      }
    }

    /* ---- paid course product cards on search pages ---- */
    if (settings.courseCards && context.isSearch) {
      for (const card of safeQueryAll(doc, '.bili-video-card')) {
        if (!cardHasCheeseLink(card, baseHref)) continue;
        const target = findHideTarget(card, context);
        if (target) addCandidate(map, target, 'courseCards', 'cheese-link');
      }
    }

    return Array.from(map.values());
  }

  /* ------------------------------------------------------------------ */
  /* Nesting resolution                                                   */
  /* ------------------------------------------------------------------ */

  function elementDepth(el) {
    let depth = 0;
    let node = el;
    while (node && node.parentElement) {
      depth += 1;
      node = node.parentElement;
    }
    return depth;
  }

  function compareDocumentOrder(a, b) {
    if (a === b) return 0;
    try {
      const position = a.compareDocumentPosition(b);
      if (position & 4) return -1; // b follows a
      if (position & 2) return 1; // b precedes a
    } catch (_) {
      /* ignore */
    }
    return 0;
  }

  /**
   * Keep only outermost candidates. If an enabled category hides a container,
   * any enabled ad target nested inside it is already covered and must not be
   * counted a second time. The category of the outermost target wins.
   */
  function resolveCandidates(candidates) {
    if (!Array.isArray(candidates) || candidates.length === 0) return [];
    const ordered = candidates.slice().sort((a, b) => {
      const depthDiff = elementDepth(a.el) - elementDepth(b.el);
      if (depthDiff !== 0) return depthDiff;
      const priorityDiff = (a.priority || 99) - (b.priority || 99);
      if (priorityDiff !== 0) return priorityDiff;
      return compareDocumentOrder(a.el, b.el);
    });

    const selected = [];
    const selectedSet = new Set();
    for (const candidate of ordered) {
      let covered = false;
      let parent = candidate.el.parentElement;
      while (parent) {
        if (selectedSet.has(parent)) {
          covered = true;
          break;
        }
        parent = parent.parentElement;
      }
      if (covered) continue;
      selected.push(candidate);
      selectedSet.add(candidate.el);
    }
    return selected;
  }

  function scan(doc, settings, loc) {
    const candidates = collectCandidates(doc, settings, loc);
    const selected = resolveCandidates(candidates);
    return { selected, counts: countSelection(selected) };
  }

  global.BiliCleanRules = Object.freeze({
    VERSION,
    STORAGE_KEY,
    CATEGORIES,
    CATEGORY_PRIORITY,
    DEFAULT_SETTINGS,
    PAGE_AD_SELECTORS,
    BANNER_SELECTORS,
    CARD_ROOT_SELECTOR,
    FEED_LIVE_SELECTOR,
    normalizeSettings,
    createCounts,
    countSelection,
    isSearchContext,
    isHomeContext,
    isBilibiliHost,
    isAdHref,
    isCheeseHref,
    collectCandidates,
    resolveCandidates,
    scan
  });
})(typeof globalThis !== 'undefined' ? globalThis : self);
