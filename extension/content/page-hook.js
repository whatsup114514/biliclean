/*
 * BiliClean — SPA navigation hook (MAIN world, document_start).
 *
 * Content scripts live in an isolated world, so patching History from there
 * does not observe the page's own pushState/replaceState calls. This tiny
 * hook only announces history changes through a DOM event; it does not read
 * or change page data and has no chrome.* access.
 */
(function biliCleanPageHook() {
  'use strict';
  if (window.__biliCleanPageHookInstalled) return;
  window.__biliCleanPageHookInstalled = true;

  function announce() {
    try {
      window.dispatchEvent(new Event('biliclean:locationchange'));
    } catch (_) {
      /* ignore */
    }
  }

  for (const method of ['pushState', 'replaceState']) {
    try {
      const original = history[method];
      if (typeof original !== 'function') continue;
      history[method] = function biliCleanHistoryHook() {
        const result = original.apply(this, arguments);
        announce();
        return result;
      };
    } catch (_) {
      /* ignore */
    }
  }

  window.addEventListener('popstate', announce, true);
  window.addEventListener('hashchange', announce, true);
})();
