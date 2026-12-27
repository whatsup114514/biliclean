chrome.runtime.onMessage.addListener((message, sender) => {
  if (message && message.type === 'BILICLEAN_COUNT' && sender.tab) {
    chrome.action.setBadgeText({ tabId: sender.tab.id, text: message.count ? String(message.count) : '' });
  }
});
