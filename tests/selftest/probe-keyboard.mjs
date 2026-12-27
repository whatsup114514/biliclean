import { launchBiliClean, installFixtureRoutes, getServiceWorker, extensionPopupUrl, trackPage, getPageTabId, waitForCounts } from '../helpers/e2e-harness.mjs';
import { readExtension, EXTENSION_DIR, DEFAULT_SETTINGS } from '../helpers/extension-files.mjs';
import { openRealPopup } from '../helpers/cdp-popup.mjs';
const launch = await launchBiliClean();
try {
  const { context } = launch;
  await installFixtureRoutes(context);
  const sw = await getServiceWorker(context);
  const popupUrl = extensionPopupUrl(sw, readExtension(EXTENSION_DIR).manifest);
  const page = context.pages()[0]; await page.goto('https://www.bilibili.com/', {waitUntil:'load'});
  await waitForCounts(sw, page, {total:5}, {timeout:7000});
  await sw.evaluate(async () => chrome.storage.sync.set({settings: {enabled:true,promoVideos:true,banners:true,pageAds:true,courseCards:true}}));
  const popup = await openRealPopup(context, sw, popupUrl);
  await new Promise(r=>setTimeout(r,200));
  await popup.pressKey('Tab'); await popup.pressKey('Tab');
  console.log('active', JSON.stringify(await popup.activeElement()));
  await popup.pressKey(' ');
  await new Promise(r=>setTimeout(r,500));
  console.log('after space checked', await popup.evaluate('document.querySelector("[data-testid=switch-promoVideos]").checked'));
  console.log('storage', JSON.stringify(await sw.evaluate(async () => (await chrome.storage.sync.get('settings')).settings)));
  console.log('text snippet', (await popup.text()).replace(/\s+/g,' ').slice(70,180));
  await popup.pressKey(' '); await new Promise(r=>setTimeout(r,400));
  console.log('after second space', await popup.evaluate('document.querySelector("[data-testid=switch-promoVideos]").checked'), JSON.stringify(await sw.evaluate(async () => (await chrome.storage.sync.get('settings')).settings)));
  await popup.close();
} finally { await launch.close(); }
