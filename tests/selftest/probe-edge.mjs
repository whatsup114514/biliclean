// Manual harness probe: launches Edge headless with the synthetic extension,
// loads a routed bilibili.com page, inspects the SW and tries chrome.action.openPopup().
import { chromium } from 'playwright-core';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ext = path.join(here, 'synthetic-extension');
const userDataDir = mkdtempSync(path.join(tmpdir(), 'biliclean-probe-'));
const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const context = await chromium.launchPersistentContext(userDataDir, {
  executablePath: edge,
  headless: true,
  args: [
    '--disable-extensions-except=' + ext,
    '--load-extension=' + ext,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-features=msEdgeSidebarV2',
  ],
});
console.log('launched; pages:', context.pages().map((p) => p.url()));
try {
  await context.route('https://www.bilibili.com/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/html; charset=utf-8',
      body: '<!doctype html><html><body><div class="probe-ad">AD</div><div id="normal">normal</div><h1>probe</h1></body></html>',
    })
  );
  const page = context.pages()[0] || (await context.newPage());
  await page.goto('https://www.bilibili.com/probe', { waitUntil: 'load' });
  await page.waitForFunction(() => document.querySelector('.probe-ad')?.getAttribute('data-probe-seen') === '1', null, { timeout: 8000 });
  console.log('content script loaded; probe-ad visible =', await page.locator('.probe-ad').isVisible());
  console.log('normal visible =', await page.locator('#normal').isVisible());

  let workers = context.serviceWorkers();
  if (!workers.length) {
    try { workers = [await context.waitForEvent('serviceworker', { timeout: 5000 })]; } catch {}
  }
  console.log('workers:', workers.map((w) => w.url()));
  const sw = workers[0];
  if (sw) {
    const id = new URL(sw.url()).host;
    console.log('extension id:', id);
    try {
      const opened = await sw.evaluate(async () => {
        try { await chrome.action.openPopup(); return 'openPopup called'; } catch (e) { return 'openPopup error: ' + e.message; }
      });
      console.log(opened);
      await page.waitForTimeout(1000);
      console.log('pages after openPopup:', context.pages().map((p) => p.url()));
      const popup = context.pages().find((p) => p.url().startsWith('chrome-extension://'));
      if (popup) {
        console.log('popup text:', (await popup.locator('body').innerText()).replace(/\n/g, ' | '));
        console.log('popup checkbox:', await popup.locator('[data-testid="master-switch"]').isChecked());
      }
    } catch (e) {
      console.log('openPopup stage failed', e.message);
    }
    const popup2 = await context.newPage();
    await popup2.goto(`chrome-extension://${id}/popup.html`);
    await popup2.waitForTimeout(800);
    console.log('direct-tab popup text:', (await popup2.locator('body').innerText()).replace(/\n/g, ' | '));
    console.log('direct-tab popup url check:', popup2.url());
  }
} finally {
  await context.close();
  try { rmSync(userDataDir, { recursive: true, force: true }); } catch {}
}
console.log('probe done');
