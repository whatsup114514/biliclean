/*
 * BiliClean · 哔哩净化 — MV3 service worker.
 *
 * Only two tiny jobs:
 *  - initialise `settings` on install (chrome.storage.sync)
 *  - mirror the per-tab cleaned count on the toolbar badge via sender.tab.id
 *    (no `tabs` permission needed, no URLs are read)
 */
'use strict';

const STORAGE_KEY = 'settings';
const DEFAULT_SETTINGS = Object.freeze({
  enabled: true,
  promoVideos: true,
  banners: true,
  pageAds: true,
  courseCards: true
});
const BADGE_COLOR = '#2f7cf6';

function normalizeSettings(raw) {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const out = {};
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    out[key] = typeof source[key] === 'boolean' ? source[key] : DEFAULT_SETTINGS[key];
  }
  return out;
}

function consumeLastError() {
  try {
    if (chrome.runtime && chrome.runtime.lastError) return chrome.runtime.lastError;
  } catch (_) {
    /* extension context is going away */
  }
  return null;
}

function ensureDefaultSettings() {
  try {
    chrome.storage.sync.get(STORAGE_KEY, (result) => {
      if (consumeLastError()) return;
      const existing = result ? result[STORAGE_KEY] : undefined;
      if (existing === undefined || existing === null) {
        chrome.storage.sync.set({ [STORAGE_KEY]: Object.assign({}, DEFAULT_SETTINGS) }, () => {
          consumeLastError();
        });
        return;
      }
      if (typeof existing === 'object') {
        const normalized = normalizeSettings(existing);
        let dirty = false;
        for (const key of Object.keys(DEFAULT_SETTINGS)) {
          if (existing[key] !== normalized[key]) { dirty = true; break; }
        }
        if (dirty) {
          chrome.storage.sync.set({ [STORAGE_KEY]: normalized }, () => {
            consumeLastError();
          });
        }
      }
    });
  } catch (_) {
    /* storage may be unavailable in odd environments; never crash the worker */
  }
}

function setBadge(tabId, count) {
  if (typeof tabId !== 'number' || tabId < 0) return;
  const safeCount = Number.isFinite(Number(count)) ? Math.max(0, Math.floor(Number(count))) : 0;
  const text = safeCount > 0 ? (safeCount > 999 ? '999+' : String(safeCount)) : '';
  try {
    chrome.action.setBadgeText({ tabId, text }, () => { consumeLastError(); });
    if (safeCount > 0) {
      chrome.action.setBadgeBackgroundColor({ tabId, color: BADGE_COLOR }, () => { consumeLastError(); });
    }
  } catch (_) {
    /* the tab may have been closed between message and badge update */
  }
}

chrome.runtime.onInstalled.addListener(() => {
  ensureDefaultSettings();
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.type !== 'BILICLEAN_COUNT') return;
  const tabId = sender && sender.tab && typeof sender.tab.id === 'number' ? sender.tab.id : null;
  if (tabId !== null) setBadge(tabId, message.count);
  try { sendResponse({ ok: true }); } catch (_) { /* sender closed */ }
});

// Refresh the badge from the live content script once a page has finished
// loading. Some Bilibili pages commit more than one top-level load; their
// later `loading` event clears the badge after the content script has already
// reported its count. Asking the tab again on `complete` keeps the badge in
// sync without needing any extra permission.
function refreshBadgeFromTab(tabId) {
  if (typeof tabId !== 'number') return;
  try {
    chrome.tabs.sendMessage(tabId, { type: 'BILICLEAN_GET_STATUS' }, (response) => {
      if (consumeLastError()) return;
      if (response && response.ok && response.status && response.status.counts) {
        setBadge(tabId, response.status.counts.total);
      }
    });
  } catch (_) {
    /* no content script (non-Bilibili or restricted page) */
  }
}

// Clear a tab's old badge as soon as it starts navigating away. `tabs.onUpdated`
// itself needs no "tabs" permission; we only read the non-sensitive status.
try {
  chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (!changeInfo) return;
    if (changeInfo.status === 'loading') setBadge(tabId, 0);
    else if (changeInfo.status === 'complete') refreshBadgeFromTab(tabId);
  });
} catch (_) {
  /* ignore */
}
