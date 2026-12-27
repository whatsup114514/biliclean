import { launchBiliClean, installFixtureRoutes, getServiceWorker, trackPage, getPageTabId, getStatus, waitForCounts, setStorageSettings, storageSettings, getBadge } from '../helpers/e2e-harness.mjs';
import { settingsWith, DEFAULT_SETTINGS } from '../helpers/extension-files.mjs';
const launch = await launchBiliClean();
try {
  const { context } = launch; await installFixtureRoutes(context); const sw = await getServiceWorker(context);
  const page = context.pages()[0]; await page.goto('https://www.bilibili.com/', {waitUntil:'load'});
  const {tabId} = await waitForCounts(sw, page, {total:5}, {timeout:7000});
  console.log('init badge', JSON.stringify(await getBadge(sw,tabId)), 'settings', JSON.stringify(await storageSettings(sw)));
  await setStorageSettings(sw, settingsWith({enabled:false}));
  await new Promise(r=>setTimeout(r,1000));
  console.log('after disable: settings', JSON.stringify(await storageSettings(sw)));
  console.log('after disable: status', JSON.stringify((await getStatus(sw,tabId)).status));
  console.log('after disable: badge', JSON.stringify(await getBadge(sw,tabId)));
  console.log('banner visible?', await page.evaluate(() => { const e=document.querySelector('.bili-header__banner'); return getComputedStyle(e).display; }));
  console.log('page attr', await page.evaluate(() => document.querySelector('[data-biliclean-hidden]')?.outerHTML?.slice(0,120) ?? null));
  await setStorageSettings(sw, settingsWith());
  await new Promise(r=>setTimeout(r,1000));
  console.log('after enable: status', JSON.stringify((await getStatus(sw,tabId)).status));
  console.log('after enable: badge', JSON.stringify(await getBadge(sw,tabId)));
} finally { await launch.close(); }
