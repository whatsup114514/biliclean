// Test-only synthetic content script: hides .probe-ad, responds to status, counts once.
(async function () {
  let settings = { enabled: true };
  try {
    const stored = await chrome.storage.sync.get('settings');
    settings = Object.assign(settings, stored.settings || {});
  } catch (e) {}

  let seen = new WeakSet();
  function scan() {
    document.querySelectorAll('.probe-ad').forEach((el) => {
      if (!seen.has(el)) {
        seen.add(el);
        el.setAttribute('data-probe-seen', '1');
      }
      el.style.display = settings.enabled ? 'none' : '';
    });
  }
  scan();
  document.addEventListener('DOMContentLoaded', scan);
  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.settings) {
      settings = Object.assign({ enabled: true }, changes.settings.newValue || {});
      scan();
    }
  });
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message && message.type === 'BILICLEAN_GET_STATUS') {
      sendResponse({
        ok: true,
        status: {
          supported: true,
          enabled: settings.enabled,
          counts: { total: settings.enabled ? document.querySelectorAll('.probe-ad').length : 0, byCategory: {} }
        }
      });
      return true;
    }
  });
})();
