/*
 * QA v1.0.3 fixed-ad fixture controller.  It only records clicks / window.open
 * calls; it never navigates or loads anything.  `window.open` is replaced by a
 * recording stub so the real click handler behaves like the Bilibili ad card
 * (opening a jump_url) without touching the network.
 */
(function () {
  'use strict';
  var state = window.__qaFixedAd = {
    opens: [],
    adClicks: [],
    normalClicks: []
  };
  window.open = function (url) {
    state.opens.push(String(url));
    return null;
  };
  document.addEventListener('click', function (ev) {
    var target = ev.target;
    if (!target || typeof target.closest !== 'function') return;
    var ad = target.closest('[data-qa-ad-click]');
    if (ad) {
      var adId = ad.getAttribute('data-qa-ad-click');
      state.adClicks.push(adId);
      window.open('https://game-ad.example.invalid/' + adId);
    }
    var normal = target.closest('[data-qa-normal-click]');
    if (normal) state.normalClicks.push(normal.getAttribute('data-qa-normal-click'));
  });
})();
