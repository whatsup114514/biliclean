import { launchBiliClean, installFixtureRoutes, getServiceWorker, extensionPopupUrl, waitForCounts, setStorageSettings } from '../helpers/e2e-harness.mjs';
import { readExtension, EXTENSION_DIR, DEFAULT_SETTINGS } from '../helpers/extension-files.mjs';
import { openRealPopup, normalizeText } from '../helpers/cdp-popup.mjs';
const launch = await launchBiliClean();
try {
  const { context } = launch; await installFixtureRoutes(context); const sw = await getServiceWorker(context);
  const popupUrl = extensionPopupUrl(sw, readExtension(EXTENSION_DIR).manifest);
  const page = context.pages()[0]; await page.goto('https://www.bilibili.com/', {waitUntil:'load'}); await waitForCounts(sw, page, {total:5}, {timeout:7000});
  const popup = await openRealPopup(context, sw, popupUrl);
  for (const delay of [0, 100, 500, 1500]) {
    if (delay) await new Promise(r=>setTimeout(r, delay));
    const m = await popup.evaluate(`({iw:innerWidth, ih:innerHeight, ow:outerWidth, oh:outerHeight, sw:document.documentElement.scrollWidth, sh:document.documentElement.scrollHeight, cw:document.documentElement.clientWidth, ch:document.documentElement.clientHeight, bw:document.body.getBoundingClientRect().width, dpr:devicePixelRatio, vv: visualViewport ? {w:visualViewport.width,h:visualViewport.height,scale:visualViewport.scale}:null})`);
    console.log('delay', delay, JSON.stringify(m));
  }
  const wide = await popup.evaluate(`([...document.querySelectorAll('*')].map(el => ({tag:el.tagName, id:el.id, cls:typeof el.className==='string'?el.className.slice(0,50):'', right:Math.round(el.getBoundingClientRect().right), w:Math.round(el.getBoundingClientRect().width)})).filter(x => x.right > 341).slice(0,20))`);
  console.log('wide elems', JSON.stringify(wide, null, 1));
  console.log('text', normalizeText(await popup.text()).slice(0,120));
  await popup.close();
} finally { await launch.close(); }
