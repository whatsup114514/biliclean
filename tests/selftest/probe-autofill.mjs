// Manual probe for the v1.0.2 autofill fixture. Not part of npm test.
// Usage: node selftest/probe-autofill.mjs [--baseline] [--width 1280] [--mode stall] [--wait 3000]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import AdmZip from 'adm-zip';
import { launchBiliClean, installFixtureRoutes, getServiceWorker, trackPage, waitForPageStatus } from '../helpers/e2e-harness.mjs';

const args = process.argv.slice(2);
const baseline = args.includes('--baseline');
const wi = args.indexOf('--width');
const width = wi >= 0 ? Number(args[wi + 1]) : 1280;
const mi = args.indexOf('--mode');
const mode = mi >= 0 ? args[mi + 1] : 'normal';
const wti = args.indexOf('--wait');
const waitMs = wti >= 0 ? Number(args[wti + 1]) : 3000;

let temp = null;
let launch = null;
try {
  let extensionDir;
  if (baseline) {
    temp = fs.mkdtempSync(path.join(os.tmpdir(), 'biliclean-baseline-'));
    new AdmZip(path.resolve('fixtures/baselines/BiliClean-v1.0.1.zip')).extractAllTo(temp, true);
    extensionDir = temp;
  }
  launch = await launchBiliClean({ extensionDir });
  await installFixtureRoutes(launch.context);
  const sw = await getServiceWorker(launch.context);
  const page = launch.context.pages()[0] ?? (await launch.context.newPage());
  const tracked = trackPage(page);
  await page.setViewportSize({ width, height: 800 });
  const url = `https://www.bilibili.com/?qa-autofill=${width >= 1400 ? '5col' : '4col'}${mode !== 'normal' ? '&qa-mode=' + mode : ''}`;
  await page.goto(url, { waitUntil: 'load' });
  console.log('goto', url, 'title', await page.title());
  console.log('after load:', JSON.stringify(await page.evaluate(() => ({
    visible: window.__qaFeed?.visibleCardCount?.(),
    ids: window.__qaFeed?.visibleCardIds?.(),
    anchor: window.__qaFeed?.anchorInfo?.(),
    grid: window.__qaFeed?.gridInfo?.(),
    scrollEvents: window.__qaFeed?.scrollEvents,
    batches: window.__qaFeed?.batches,
    scrollY: window.scrollY,
    innerHeight: window.innerHeight,
  }))));
  if (args.includes('--manual')) {
    await page.evaluate(() => { const a=document.querySelector('#layout-grid > .load-more-anchor'); a.style.position='relative'; a.style.transform='translateY(-600px)'; window.dispatchEvent(new Event('scroll')); });
    await page.waitForTimeout(400);
    console.log('after manual anchor-into-view+scroll:', JSON.stringify(await page.evaluate(() => ({visible: window.__qaFeed.visibleCardCount(), batches: window.__qaFeed.batches, anchor: window.__qaFeed.anchorInfo(), scrollY: window.scrollY}))));
  }
  await page.waitForTimeout(waitMs);
  console.log(`after ${waitMs}ms:`, JSON.stringify(await page.evaluate(() => ({
    visible: window.__qaFeed?.visibleCardCount?.(),
    ids: window.__qaFeed?.visibleCardIds?.(),
    anchor: window.__qaFeed?.anchorInfo?.(),
    scrollEvents: window.__qaFeed?.scrollEvents,
    loadRequests: window.__qaFeed?.loadRequests,
    batches: window.__qaFeed?.batches,
    scrollY: window.scrollY,
    maxScrollY: window.__qaFeed?.maxScrollY,
    generation: window.__qaFeed?.generation,
  }))));
  const st = await (async () => { try { return await sw.evaluate(async () => { const tabs = await chrome.tabs.query({ active: true, currentWindow: true }); return chrome.tabs.sendMessage(tabs[0].id, { type: 'BILICLEAN_GET_STATUS' }); }); } catch (e) { return String(e); } })();
  console.log('status', JSON.stringify(st));
  console.log('page errors', tracked.errors, tracked.consoleErrors);
  await page.screenshot({ path: path.join('artifacts', 'e2e', `autofill-probe-${baseline ? 'baseline' : 'current'}-${width}-${mode}.png`), fullPage: false });
} catch (e) {
  console.error('probe failed', e.stack ?? e.message);
} finally {
  if (launch) await launch.close();
  if (temp) try { fs.rmSync(temp, { recursive: true, force: true }); } catch {}
}
