// Manual probe #3: read the real action popup target (not a tab) over browser-level CDP.
import { chromium } from 'playwright-core';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ext = path.join(here, 'synthetic-extension');
const userDataDir = mkdtempSync(path.join(tmpdir(), 'biliclean-probe3-'));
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

  const bs = await context.browser().newBrowserCDPSession();
  const pending = new Map();
  bs.on('Target.receivedMessageFromTarget', (ev) => {
    try {
      const msg = JSON.parse(ev.message);
      if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    } catch {}
  });
  const send = (sessionId, method, params) => new Promise((resolve) => {
    const id = Math.floor(Math.random() * 1e9);
    pending.set(id, resolve);
    bs.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id, method, params }) }).catch((e) => { console.log('send fail', e.message); resolve({ error: e.message }); });
  });

  console.log('openPopup ->', await sw.evaluate(async () => { try { await chrome.action.openPopup(); return 'ok'; } catch (e) { return e.message; } }));
  await page.waitForTimeout(700);
  const { targetInfos } = await bs.send('Target.getTargets');
  console.log('targets:', targetInfos.map((t) => `${t.type} ${t.url} attached=${t.attached}`));
  const info = targetInfos.find((t) => t.url === `chrome-extension://${id}/popup.html`);
  if (info) {
    try {
      const { sessionId } = await bs.send('Target.attachToTarget', { targetId: info.targetId, flatten: false });
      console.log('attached session', sessionId);
      let r = await send(sessionId, 'Runtime.evaluate', { expression: 'document.body.innerText', returnByValue: true });
      console.log('real popup text:', JSON.stringify(r.result?.result?.value ?? r));
      r = await send(sessionId, 'Runtime.evaluate', { expression: 'JSON.stringify({checked: document.querySelector("[data-testid=master-switch]").checked, width: document.documentElement.scrollWidth, bg: getComputedStyle(document.body).backgroundColor})', returnByValue: true });
      console.log('real popup state:', r.result?.result?.value ?? JSON.stringify(r));
    } catch (e) { console.log('legacy attach failed:', e.message); }
  }
} finally {
  await context.close();
  try { rmSync(userDataDir, { recursive: true, force: true }); } catch {}
}
console.log('probe3 done');
