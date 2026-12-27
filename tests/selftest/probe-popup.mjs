// Manual harness probe #2: can a popup be observed via CDP targets, and does the
// background-tab reload technique make popup.html see the active Bilibili tab?
import { chromium } from 'playwright-core';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ext = path.join(here, 'synthetic-extension');
const userDataDir = mkdtempSync(path.join(tmpdir(), 'biliclean-probe2-'));
const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const context = await chromium.launchPersistentContext(userDataDir, {
  executablePath: edge,
  headless: true,
  args: ['--disable-extensions-except=' + ext, '--load-extension=' + ext, '--no-first-run', '--no-default-browser-check'],
});
try {
  await context.route('https://www.bilibili.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><html><body><div class="probe-ad">AD</div><div id="normal">normal</div></body></html>' })
  );
  const page = context.pages()[0] || (await context.newPage());
  await page.goto('https://www.bilibili.com/probe', { waitUntil: 'load' });
  await page.waitForFunction(() => document.querySelector('.probe-ad')?.getAttribute('data-probe-seen') === '1');
  let workers = context.serviceWorkers();
  if (!workers.length) workers = [await context.waitForEvent('serviceworker', { timeout: 5000 })];
  const sw = workers[0];
  const id = new URL(sw.url()).host;
  console.log('id', id, 'browser?', !!context.browser());

  const pagePromise = context.waitForEvent('page', { timeout: 3000 }).catch(() => null);
  console.log('openPopup ->', await sw.evaluate(async () => { try { await chrome.action.openPopup(); return 'ok'; } catch (e) { return e.message; } }));
  const evt = await pagePromise;
  console.log('page event:', evt ? evt.url() : null, 'pages:', context.pages().map((p) => p.url()));

  try {
    const browser = context.browser();
    if (browser) {
      const bs = await browser.newBrowserCDPSession();
      const { targetInfos } = await bs.send('Target.getTargets');
      console.log('targets:', targetInfos.map((t) => `${t.type} ${t.url} attached=${t.attached}`));
      await bs.detach();
    }
  } catch (e) { console.log('CDP target probe error:', e.message); }

  // Technique: popup.html in a background tab of the same window while Bilibili is active.
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${id}/popup.html`, { waitUntil: 'load' });
  console.log('popup foreground text:', (await popup.locator('body').innerText()).replace(/\n+/g, ' | '));
  await page.bringToFront();
  console.log('active page after bringToFront:', await page.evaluate(() => location.href));
  await popup.evaluate(() => location.reload());
  await popup.waitForLoadState('load');
  await popup.waitForTimeout(500);
  console.log('popup after background reload:', (await popup.locator('body').innerText()).replace(/\n+/g, ' | '));
  console.log('popup checkbox checked:', await popup.locator('[data-testid="master-switch"]').isChecked());
  await popup.locator('[data-testid="master-switch"]').click();
  await popup.waitForTimeout(300);
  console.log('after click, still visible?', await page.locator('.probe-ad').isVisible(), '(expected true after disabling)');
  const stored = await sw.evaluate(async () => await chrome.storage.sync.get('settings'));
  console.log('stored:', JSON.stringify(stored));
} finally {
  await context.close();
  try { rmSync(userDataDir, { recursive: true, force: true }); } catch {}
}
console.log('probe2 done');
