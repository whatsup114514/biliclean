// Self-test of the QA harness against a TEST-ONLY synthetic extension.
// This proves the jsdom harness mechanics work; it says nothing about BiliClean.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createJsdomBrowser } from '../helpers/jsdom-browser.mjs';
import { isVisible, pollUntil, settle } from '../helpers/visible.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SYNTH = path.join(HERE, 'synthetic-extension');
const HTML = '<!doctype html><html><head><title>probe</title></head><body><div class="probe-ad">AD</div><div id="normal">normal</div></body></html>';

test('harness self-test: synthetic content script hides at document_start and status responds', async () => {
  const browser = await createJsdomBrowser({ extensionDir: SYNTH });
  const page = await browser.openContentPage({ html: HTML, url: 'https://www.bilibili.com/' });
  try {
    assert.equal(isVisible(page.document.querySelector('.probe-ad')), false);
    assert.equal(isVisible(page.document.getElementById('normal')), true);
    const res = await browser.status(page.id);
    assert.equal(res.ok, true);
    assert.equal(res.status.counts.total, 1);
    assert.deepEqual(page.errors.map((e) => String(e)), []);
    assert.deepEqual(browser.rec.errors.map((e) => String(e)), []);
  } finally {
    page.close();
    browser.close();
  }
});

test('harness self-test: popup reads active tab status and toggle persists through chrome.storage', async () => {
  const browser = await createJsdomBrowser({ extensionDir: SYNTH });
  const page = await browser.openContentPage({ html: HTML, url: 'https://www.bilibili.com/' });
  const popup = await browser.openPopup();
  try {
    await pollUntil(() => popup.document.querySelector('[data-testid="status-text"]').textContent.includes('已清理 1 处推广'), { label: 'popup status' });
    const master = popup.document.querySelector('[data-testid="master-switch"]');
    assert.equal(master.checked, true);
    master.click();
    await browser.flush(60);
    assert.equal(browser.getSettings().enabled, false);
    await pollUntil(() => isVisible(page.document.querySelector('.probe-ad')), { label: 'ad restored after disabling' });
    const res = await browser.status(page.id);
    assert.equal(res.status.enabled, false);
    assert.equal(res.status.counts.total, 0);
  } finally {
    popup.close();
    page.close();
    browser.close();
  }
});

test('harness self-test: popup on non-bilibili tab shows the non-bilibili hint', async () => {
  const browser = await createJsdomBrowser({ extensionDir: SYNTH });
  await browser.openContentPage({ html: HTML, url: 'https://example.com/' });
  const popup = await browser.openPopup();
  try {
    await pollUntil(() => popup.document.querySelector('[data-testid="status-text"]').textContent.includes('打开哔哩哔哩网页后生效'), { label: 'non-bilibili hint' });
  } finally {
    popup.close();
    browser.close();
  }
});
