/*
 * QA v1.0.2 fixture page controller.
 *
 * Models the Bilibili homepage's "load-more-anchor" lazy loading in the simplest
 * faithful way: a window 'scroll' listener appends the next batch ONLY when the
 * anchor (`.container.is-version8 > .load-more-anchor`) intersects the viewport
 * at the time of a scroll event.  No IntersectionObserver, no automatic load:
 * with scrollY=0 and the anchor below the fold nothing is appended until the
 * extension moves the anchor into the viewport (e.g. relative+transform) and
 * dispatches a scroll event.
 *
 * QA-only helpers: counters/state, a "换一换" reset, and `qa-mode=stall`
 * (anchor stays but the loader never appends, to test retry cooldown).
 */
(function () {
  'use strict';
  var grid = document.getElementById('layout-grid');
  if (!grid) return;
  var config = window.__QA_AUTOFILL_CONFIG || {};
  var params = new URLSearchParams(location.search);
  var mode = params.get('qa-mode') || 'normal';

  var state = {
    mode: mode,
    generation: 0,
    resets: 0,
    scrollEvents: 0,
    loadRequests: 0,
    batches: [],
    maxScrollY: 0,
    initialVisible: null,
    initialCardCount: null,
    errors: []
  };
  window.__qaFeed = state;
  window.addEventListener('error', function (ev) {
    state.errors.push(String((ev && ev.message) || ev));
  });

  var originalMarkup = grid.innerHTML;
  var batchSpecs = (config.batches || []).map(function (batch) { return batch.slice(); });
  var queue = batchSpecs.map(function (batch) { return batch.slice(); });
  var generation = 0;
  var loading = false;
  var anchor = grid.querySelector(':scope > .load-more-anchor');

  function visible(el) {
    var cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse' || Number(cs.opacity) === 0) return false;
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  // v1.0.4: the autofill target counts visible, loaded `.bili-video-card`s only.
  // A `.bili-feed-card` wrapper is NOT itself a video card: the inline live
  // recommendation has .bili-feed-card > .bili-live-card and no .bili-video-card
  // (and wrapped ordinary videos are counted by the inner .bili-video-card).
  function cardElements() {
    return Array.prototype.slice.call(grid.querySelectorAll('.bili-video-card'));
  }
  function isLoadedVideoCard(el) {
    if (!visible(el)) return false;
    var title = el.querySelector('.bili-video-card__info--tit');
    return !!(title && String(title.textContent || '').trim().length > 0);
  }
  state.visibleCardCount = function () {
    return cardElements().filter(isLoadedVideoCard).length;
  };
  state.visibleCardIds = function () {
    return cardElements().filter(isLoadedVideoCard).map(function (el) { return el.getAttribute('data-qa-card'); });
  };
  state.anchorInfo = function () {
    if (!anchor || !anchor.isConnected) return null;
    var cs = getComputedStyle(anchor);
    var r = anchor.getBoundingClientRect();
    return {
      style: anchor.getAttribute('style'),
      position: cs.position,
      transform: cs.transform,
      top: Math.round(r.top),
      bottom: Math.round(r.bottom),
      width: Math.round(r.width),
      height: Math.round(r.height),
      inViewport: r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight
    };
  };
  state.gridInfo = function () {
    var gs = getComputedStyle(grid);
    return {
      childCount: grid.children.length,
      feedFixed: grid.hasAttribute('data-biliclean-feed-fixed'),
      columns: gs.gridTemplateColumns,
      gap: gs.columnGap,
      scrollY: window.scrollY,
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight
    };
  };

  function makeCard(spec, batchNumber, cardNumber) {
    var kind = spec && spec.kind === 'ad' ? 'ad' : 'normal';
    var label = (spec && spec.label) || ('g' + generation + '-b' + batchNumber + '-c' + cardNumber);
    // Direct .bili-video-card (same shape as the initial slots; exposes the ad
    // badge on the card root the extension detects).
    var wrapper = document.createElement('div');
    wrapper.className = 'bili-video-card is-rcmd';
    wrapper.id = 'qa-auto-' + label;
    wrapper.setAttribute('data-qa-card', label);
    wrapper.setAttribute('data-qa-kind', kind);
    var thumb = document.createElement('div');
    thumb.className = 'qa-thumb';
    thumb.textContent = label;
    var title = document.createElement('h3');
    title.className = 'bili-video-card__info--tit';
    title.textContent = (kind === 'ad' ? '推广卡片 ' : '普通推荐 ') + label + '（脱敏）';
    wrapper.appendChild(thumb);
    wrapper.appendChild(title);
    if (kind === 'ad') {
      var badge = document.createElement('div');
      badge.className = 'bili-video-card__info--ad';
      badge.textContent = '广告';
      wrapper.appendChild(badge);
    }
    return wrapper;
  }

  function appendBatchFromQueue() {
    if (!queue.length || !anchor || !anchor.isConnected) return false;
    var batchNumber = state.batches.length + 1;
    var spec = queue.shift();
    var cards = spec.map(function (item, i) { return makeCard(item, batchNumber, i + 1); });
    anchor.before.apply(anchor, cards);
    state.batches.push({
      generation: generation,
      batch: batchNumber,
      count: cards.length,
      kinds: spec.map(function (item) { return item.kind === 'ad' ? 'ad' : 'normal'; })
    });
    return true;
  }

  function anchorInViewport() {
    if (!anchor || !anchor.isConnected) return false;
    var r = anchor.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight;
  }

  window.addEventListener('scroll', function () {
    state.scrollEvents++;
    if (window.scrollY > state.maxScrollY) state.maxScrollY = window.scrollY;
    if (loading) return;
    if (mode === 'stall') return; // anchor is visible but the "network" never answers
    if (!anchorInViewport()) return;
    if (!queue.length) return;
    var thisGeneration = generation;
    loading = true;
    state.loadRequests++;
    // Bilibili's loader is asynchronous; 30ms is enough to make concurrent scroll
    // events coalesce, as a real in-flight request would.
    setTimeout(function () {
      loading = false;
      if (thisGeneration !== generation) return;
      appendBatchFromQueue();
    }, 30);
  }, { passive: true });

  state.initialVisible = state.visibleCardCount();
  state.initialCardCount = cardElements().length;

  state.reset = function () {
    generation++;
    state.generation = generation;
    state.resets++;
    loading = false;
    queue = batchSpecs.map(function (batch) { return batch.slice(); });
    grid.innerHTML = originalMarkup;
    anchor = grid.querySelector(':scope > .load-more-anchor');
    return true;
  };

  var refreshButton = document.getElementById('qa-refresh-feed');
  if (refreshButton) {
    refreshButton.addEventListener('click', function () {
      // "换一换": Bilibili replaces the feed with a fresh batch of cards. The
      // grid container stays the same; the contents and anchor are new nodes.
      state.reset();
    });
  }
})();
