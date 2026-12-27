// Test-only synthetic popup.
(async function () {
  const statusEl = document.querySelector('[data-testid="status-text"]');
  const master = document.querySelector('[data-testid="master-switch"]');
  const stored = await chrome.storage.sync.get('settings');
  const settings = Object.assign({ enabled: true }, stored.settings || {});
  master.checked = settings.enabled;
  master.addEventListener('change', async () => {
    settings.enabled = master.checked;
    await chrome.storage.sync.set({ settings });
  });
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const response = await chrome.tabs.sendMessage(tabs[0].id, { type: 'BILICLEAN_GET_STATUS' });
    statusEl.textContent = response && response.status && response.status.counts.total
      ? '已清理 ' + response.status.counts.total + ' 处推广'
      : '当前页面很干净';
  } catch (e) {
    statusEl.textContent = '打开哔哩哔哩网页后生效';
  }
})();
