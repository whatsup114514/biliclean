/*
 * v1.0.5 page controller for the "换一换 replaced only .feed-card head group"
 * fixture. Clicking the real `.feed-roll-btn .roll-btn` (or calling
 * window.__qaRoll.swap / rerender) replaces ONLY the direct `.feed-card`
 * children of #layout-grid with fresh nodes for the next group.  Old P
 * `.bili-feed-card` nodes, the swipe and the load-more anchor are never touched.
 * Everything is local/synthetic; no network requests.
 */
(function () {
  'use strict';
  var cfg = window.__QA_ROLL_CONFIG || { groups: [] };
  var grid = document.getElementById('layout-grid');
  if (!grid) return;
  var state = window.__qaRoll = {
    groupIndex: 0,
    generation: 0,
    swaps: 0,
    rerenders: 0,
    groups: (cfg.groups || []).map(function (g) { return g.label; }),
    errors: []
  };
  window.addEventListener('error', function (ev) {
    state.errors.push(String((ev && ev.message) || ev));
  });

  function el(tag, className, text) {
    var e = document.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }

  function makeFeedCard(slot, groupIndex, slotIndex) {
    var card = el('div', 'feed-card');
    card.id = slot.id;
    card.setAttribute('data-qa-card', slot.id);
    card.setAttribute('data-qa-kind', slot.kind);
    card.setAttribute('data-qa-slot', String(slotIndex + 1));
    card.setAttribute('data-qa-group', String(groupIndex));
    if (slot.kind === 'login') {
      var guide = el('div', 'qa-login-guide');
      guide.appendChild(el('div', 'qa-login-title', '登录后收获更多精彩（脱敏）'));
      guide.appendChild(el('div', 'qa-login-desc', '解锁更多感兴趣的内容'));
      guide.appendChild(el('span', 'qa-login-btn', '立即登录'));
      card.appendChild(guide);
      return card;
    }
    if (slot.kind === 'skeleton') {
      var sk = el('div', 'bili-video-card is-rcmd qa-skeleton-card');
      sk.setAttribute('data-qa-card', slot.id);
      sk.setAttribute('data-qa-kind', 'skeleton');
      sk.appendChild(el('div', 'bili-video-card__skeleton'));
      card.appendChild(sk);
      return card;
    }
    var v = el('div', 'bili-video-card is-rcmd');
    v.setAttribute('data-qa-card', slot.id);
    v.setAttribute('data-qa-kind', slot.kind);
    v.appendChild(el('div', 'qa-thumb', slot.id));
    var title = el('h3', 'bili-video-card__info--tit', slot.kind === 'ad' ? ('推广卡片 ' + slot.id + '（脱敏）') : ('普通视频 ' + slot.id + '（脱敏）'));
    v.appendChild(title);
    if (slot.kind === 'ad') {
      v.appendChild(el('div', 'bili-video-card__info--ad', '广告'));
    }
    card.appendChild(v);
    return card;
  }

  function makeGroup(groupIndex) {
    var group = cfg.groups[groupIndex];
    return group.slots.map(function (slot, i) { return makeFeedCard(slot, groupIndex, i); });
  }

  function replaceGroup(groupIndex) {
    var old = Array.prototype.slice.call(grid.children).filter(function (c) {
      return c.classList && c.classList.contains('feed-card');
    });
    if (!old.length) {
      state.errors.push('no existing .feed-card children to replace');
      return false;
    }
    var nodes = makeGroup(groupIndex);
    var firstOld = old[0];
    for (var i = 0; i < nodes.length; i += 1) firstOld.parentNode.insertBefore(nodes[i], firstOld);
    for (var j = 0; j < old.length; j += 1) old[j].parentNode.removeChild(old[j]);
    state.groupIndex = groupIndex;
    state.generation += 1;
    var readout = document.getElementById('qa-roll-generation');
    if (readout) readout.textContent = 'group ' + groupIndex + ' · generation ' + state.generation;
    return true;
  }

  state.swap = function (index) {
    var total = (cfg.groups || []).length;
    if (!total) return false;
    var next = typeof index === 'number' ? ((index % total) + total) % total : (state.groupIndex + 1) % total;
    var ok = replaceGroup(next);
    if (ok) state.swaps += 1;
    return ok;
  };
  state.rerender = function () {
    var ok = replaceGroup(state.groupIndex);
    if (ok) state.rerenders += 1;
    return ok;
  };

  var btn = document.getElementById('qa-roll-btn');
  if (btn) btn.addEventListener('click', function () { state.swap(); });
})();
