// Manual probe: real extension in Edge, routed fixtures, real action popup via CDP.
import path from 'node:path';
import fs from 'node:fs';
import { launchBiliClean, installFixtureRoutes, getServiceWorker, extensionPopupUrl, trackPage, getPageTabId, getStatus, waitForCounts, visibility, rectOf, ensureArtifactDir } from '../helpers/e2e-harness.mjs';
import { readExtension, EXTENSION_DIR } from '../helpers/extension-files.mjs';
import { openRealPopup, normalizeText } from '../helpers/cdp-popup.mjs';

const launch = await launchBiliClean();
const { context } = launch;
try {
  const log = await installFixtureRoutes(context);
  const sw = await getServiceWorker(context);
  const ext = readExtension(EXTENSION_DIR);
  const popupUrl = extensionPopupUrl(sw, ext.manifest);
  console.log('SW', sw.url(), 'popup', popupUrl);
  const page = context.pages()[0] ?? (await context.newPage());
  const tracked = trackPage(page);
  await page.goto('https://www.bilibili.com/', { waitUntil: 'load' });
  const tabId = await getPageTabId(sw, page);
  console.log('tabId', tabId, 'status0', JSON.stringify(await getStatus(sw, tabId)).slice(0, 400));
  const counts = await waitForCounts(sw, page, { total: 5, promoVideos: 2, banners: 3 }, { timeout: 8000 });
  console.log('home counts', counts.flat);
  console.log('banner visibility', JSON.stringify(await visibility(page, '.bili-header__banner')));
  console.log('nav box', JSON.stringify(await rectOf(page, '.bili-header__bar')));
  console.log('main box', JSON.stringify(await rectOf(page, '#main-content')));
  console.log('header box', JSON.stringify(await rectOf(page, '.bili-header')));
  console.log('feed card 01 box', JSON.stringify(await rectOf(page, '#home-feed-01')));
  console.log('feed card 02 box', JSON.stringify(await rectOf(page, '#home-feed-02')));
  console.log('page errors', tracked.errors, tracked.consoleErrors);
  ensureArtifactDir();
  await page.screenshot({ path: path.join('artifacts', 'e2e', 'probe-home-after.png'), fullPage: true });

  const popup = await openRealPopup(context, sw, popupUrl);
  console.log('real popup text:', normalizeText(await popup.text()).slice(0, 400));
  console.log('real popup metrics:', JSON.stringify(await popup.metrics()));
  console.log('popup sw visible:', await popup.isVisible('#switch-banners'), 'master checked:', await popup.evaluate('document.querySelector("[data-testid=master-switch]").checked'));
  await popup.setColorScheme('dark');
  console.log('dark metrics:', JSON.stringify(await popup.metrics()));
  await popup.screenshot(path.join('artifacts', 'e2e', 'probe-popup-dark.png'));
  await popup.setColorScheme('light');
  await popup.screenshot(path.join('artifacts', 'e2e', 'probe-popup-light.png'));
  console.log('press Tab ->', JSON.stringify(await popup.activeElement()));
  await popup.pressKey('Tab');
  console.log('after Tab 1 ->', JSON.stringify(await popup.activeElement()));
  await popup.pressKey('Tab');
  console.log('after Tab 2 ->', JSON.stringify(await popup.activeElement()));
  // toggle promoVideos via mouse click
  await popup.click('[data-testid="switch-promoVideos"]');
  await new Promise((r) => setTimeout(r, 400));
  console.log('after click settings:', JSON.stringify(await sw.evaluate(async () => (await chrome.storage.sync.get('settings')).settings)));
  console.log('popup text after click:', normalizeText(await popup.text()).slice(0, 300));
  console.log('content status after click:', JSON.stringify((await getStatus(sw, tabId)).status?.counts));
  await popup.close();
  console.log('requests', log.requests.length, 'external', log.external, 'notFound', log.notFound);
  console.log('final page errors', tracked.errors, tracked.consoleErrors);
} finally {
  await launch.close();
}
console.log('probe-real done');
