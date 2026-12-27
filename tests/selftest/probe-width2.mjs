import path from 'node:path';
import { launchBiliClean, installFixtureRoutes, getServiceWorker, extensionPopupUrl, waitForCounts } from '../helpers/e2e-harness.mjs';
import { readExtension, EXTENSION_DIR } from '../helpers/extension-files.mjs';
import { openRealPopup, normalizeText } from '../helpers/cdp-popup.mjs';
const launch = await launchBiliClean();
try {
  const { context } = launch; await installFixtureRoutes(context); const sw = await getServiceWorker(context);
  const popupUrl = extensionPopupUrl(sw, readExtension(EXTENSION_DIR).manifest);
  const page = context.pages()[0]; await page.goto('https://www.bilibili.com/', {waitUntil:'load'}); await waitForCounts(sw, page, {total:5}, {timeout:7000});
  const popup = await openRealPopup(context, sw, popupUrl);
  await new Promise(r=>setTimeout(r,500));
  console.log('metrics', JSON.stringify(await popup.metrics()));
  console.log('overflowInfo', JSON.stringify(await popup.evaluate(`({html:document.documentElement.getBoundingClientRect().width, body:document.body.getBoundingClientRect().width, app:document.getElementById('app').getBoundingClientRect().width, stats:document.getElementById('stats-list').getBoundingClientRect().width, statsHidden:document.getElementById('stats-list').hidden, statsDisplay:getComputedStyle(document.getElementById('stats-list')).display, scrollW:document.documentElement.scrollWidth, clientW:document.documentElement.clientWidth, scrollH:document.documentElement.scrollHeight, clientH:document.documentElement.clientHeight})`)));
  await popup.screenshot(path.join('artifacts','e2e','probe-popup-current.png'));
  console.log('text head', normalizeText(await popup.text()).slice(0,200));
  await popup.close();
} finally { await launch.close(); }
