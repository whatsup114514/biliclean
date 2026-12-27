// Real-browser (Microsoft Edge, Chromium) harness: unpacked extension + local
// fixture responses routed under real https://*.bilibili.com URLs.
//
// Validated against a synthetic MV3 extension and Edge 159 (see selftest/).
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { EXTENSION_DIR, readExtension } from './extension-files.mjs';
import { FIXTURE_CSS, fixtureHtml } from './fixtures.mjs';
import { pollUntil } from './visible.mjs';
import { CATEGORIES } from './extension-files.mjs';

export const EDGE_PATH = process.env.BILICLEAN_EDGE || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
export const ARTIFACT_DIR = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', 'artifacts', 'e2e');

export function ensureArtifactDir() {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
  return ARTIFACT_DIR;
}

export async function launchBiliClean({
  extensionDir = EXTENSION_DIR,
  userDataDir,
  headless = true,
  viewport = { width: 1280, height: 900 },
} = {}) {
  const owned = !userDataDir;
  const dir = userDataDir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'biliclean-e2e-'));
  fs.mkdirSync(dir, { recursive: true });
  const context = await chromium.launchPersistentContext(dir, {
    executablePath: EDGE_PATH,
    headless,
    viewport,
    locale: 'zh-CN',
    args: [
      `--disable-extensions-except=${extensionDir}`,
      `--load-extension=${extensionDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--window-size=1280,1000',
      '--disable-background-networking',
      '--disable-component-update',
      '--disable-sync',
      '--disable-features=msEdgeSidebarV2,msEdgeFirstRunExperience,Translate',
    ],
  });
  return {
    context,
    userDataDir: dir,
    owned,
    async close({ keepProfile = false } = {}) {
      try {
        await context.close();
      } catch {}
      if (owned && !keepProfile) await removeDirWithRetry(dir);
    },
  };
}

export async function removeDirWithRetry(dir, attempts = 10) {
  for (let i = 0; i < attempts; i++) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 150));
    }
  }
}

export async function installFixtureRoutes(context) {
  const log = { requests: [], external: [], notFound: [] };
  const css = fs.readFileSync(FIXTURE_CSS, 'utf8');
  const layoutCss = fs.readFileSync(path.join(path.dirname(FIXTURE_CSS), 'layout-bilibili.css'), 'utf8');
  const autofillCss = fs.readFileSync(path.join(path.dirname(FIXTURE_CSS), 'autofill.css'), 'utf8');
  const autofillJs = fs.readFileSync(path.join(path.dirname(FIXTURE_CSS), 'autofill.js'), 'utf8');
  const fixedAdCss = fs.readFileSync(path.join(path.dirname(FIXTURE_CSS), 'fixed-ad.css'), 'utf8');
  const fixedAdJs = fs.readFileSync(path.join(path.dirname(FIXTURE_CSS), 'fixed-ad.js'), 'utf8');
  const inlineLiveCss = fs.readFileSync(path.join(path.dirname(FIXTURE_CSS), 'inline-live.css'), 'utf8');
  const rollHeadCss = fs.readFileSync(path.join(path.dirname(FIXTURE_CSS), 'roll-head.css'), 'utf8');
  const rollHeadJs = fs.readFileSync(path.join(path.dirname(FIXTURE_CSS), 'roll-head.js'), 'utf8');
  const html = {
    home: fixtureHtml('home'),
    search: fixtureHtml('search'),
    video: fixtureHtml('video'),
    dynamic: fixtureHtml('dynamic'),
    unknown: fixtureHtml('unknown'),
    safe: fixtureHtml('safe'),
    layout4: fixtureHtml('layout-4col'),
    layout5: fixtureHtml('layout-5col'),
    layoutHydrate: fixtureHtml('layout-hydrate'),
    autofill4: fixtureHtml('autofill-4col'),
    autofill5: fixtureHtml('autofill-5col'),
    autofill4NoAnchor: fixtureHtml('autofill-4col-noanchor'),
    autofillShort4: fixtureHtml('autofill-short-4col'),
    fixedAd: fixtureHtml('fixed-ad'),
    inlineLive: fixtureHtml('inline-live'),
    autofillInlineLive: fixtureHtml('autofill-inline-live'),
    rollHead: fixtureHtml('roll-head'),
    rollHead5: fixtureHtml('roll-head-5col'),
    rollHeadAutofill: fixtureHtml('roll-head-autofill'),
  };
  const handler = async (route) => {
    const req = route.request();
    let url;
    try {
      url = new URL(req.url());
    } catch {
      return route.abort();
    }
    log.requests.push(req.url());
    if (url.protocol !== 'https:') {
      if (url.protocol === 'http:' || url.protocol === 'wss:') log.external.push(req.url());
      return route.continue();
    }
    const host = url.hostname;
    const p = url.pathname;
    let body = null;
    let contentType = 'text/html; charset=utf-8';
    let status = 200;
    if (p === '/qa-fixture.css') {
      body = css;
      contentType = 'text/css; charset=utf-8';
    } else if (p === '/qa-layout.css') {
      body = layoutCss;
      contentType = 'text/css; charset=utf-8';
    } else if (p === '/qa-layout-4col.html' && (host === 'www.bilibili.com' || host === 'example.com')) {
      body = html.layout4;
    } else if (p === '/qa-layout-5col.html' && (host === 'www.bilibili.com' || host === 'example.com')) {
      body = html.layout5;
    } else if (p === '/qa-layout-hydrate.html' && (host === 'www.bilibili.com' || host === 'example.com')) {
      body = html.layoutHydrate;
    } else if (p === '/qa-autofill.css') {
      body = autofillCss;
      contentType = 'text/css; charset=utf-8';
    } else if (p === '/qa-autofill.js') {
      body = autofillJs;
      contentType = 'application/javascript; charset=utf-8';
    } else if (host === 'www.bilibili.com' && p === '/' && url.searchParams.has('qa-autofill')) {
      const variant = url.searchParams.get('qa-autofill');
      if (variant === '4col') {
        body = url.searchParams.get('qa-mode') === 'noanchor' ? html.autofill4NoAnchor : html.autofill4;
      } else if (variant === '5col') {
        body = html.autofill5;
      } else if (variant === 'short4col') {
        body = html.autofillShort4;
      } else if (variant === 'inline-live') {
        body = html.autofillInlineLive;
      }
    } else if (host === 'www.bilibili.com' && p === '/qa-autofill-not-home.html') {
      body = html.autofill4;
    } else if (p === '/qa-fixed-ad.css') {
      body = fixedAdCss;
      contentType = 'text/css; charset=utf-8';
    } else if (p === '/qa-fixed-ad.js') {
      body = fixedAdJs;
      contentType = 'application/javascript; charset=utf-8';
    } else if (host === 'www.bilibili.com' && p === '/' && url.searchParams.has('qa-fixed-ad')) {
      body = html.fixedAd;
    } else if (p === '/qa-inline-live.css') {
      body = inlineLiveCss;
      contentType = 'text/css; charset=utf-8';
    } else if (host === 'www.bilibili.com' && p === '/' && url.searchParams.has('qa-inline-live')) {
      body = html.inlineLive;
    } else if (p === '/qa-roll.css') {
      body = rollHeadCss;
      contentType = 'text/css; charset=utf-8';
    } else if (p === '/qa-roll.js') {
      body = rollHeadJs;
      contentType = 'application/javascript; charset=utf-8';
    } else if (host === 'www.bilibili.com' && p === '/' && url.searchParams.has('qa-roll')) {
      const variant = url.searchParams.get('qa-roll');
      if (variant === '4col') body = html.rollHead;
      else if (variant === '5col') body = html.rollHead5;
      else if (variant === 'autofill') body = html.rollHeadAutofill;
    } else if (p === '/favicon.ico') {
      status = 204;
      body = '';
    } else if (host === 'www.bilibili.com' && p === '/') body = html.home;
    else if (host === 'www.bilibili.com' && p.startsWith('/video/')) body = html.video;
    else if (host === 'www.bilibili.com' && p === '/unknown-layout') body = html.unknown;
    else if (host === 'search.bilibili.com' && (p === '/all' || p === '/')) body = html.search;
    else if (host === 't.bilibili.com' && p === '/') body = html.dynamic;
    else if (host === 'example.com' && p === '/') body = html.safe;
    if (body === null) {
      log.notFound.push(req.url());
      return route.fulfill({ status: 404, contentType: 'text/plain; charset=utf-8', body: 'QA fixture route not found' });
    }
    return route.fulfill({ status, contentType, body });
  };
  await context.route('**/*', handler);
  return log;
}

export async function getServiceWorker(context, timeout = 12000) {
  const start = Date.now();
  for (;;) {
    const workers = context.serviceWorkers();
    if (workers.length) return workers[0];
    const remaining = timeout - (Date.now() - start);
    if (remaining <= 0) throw new Error('extension service worker did not appear within ' + timeout + 'ms');
    await Promise.race([context.waitForEvent('serviceworker', { timeout: remaining }).catch(() => null), new Promise((r) => setTimeout(r, 150))]);
  }
}

export function extensionPopupUrl(sw, manifest) {
  const id = new URL(sw.url()).host;
  const rel = manifest.action?.default_popup;
  if (!rel) throw new Error('manifest.action.default_popup is missing');
  return `chrome-extension://${id}/${rel.replace(/^\/+/, '')}`;
}

export function trackPage(page) {
  const state = { errors: [], consoleErrors: [], consoleAll: [] };
  page.on('pageerror', (err) => state.errors.push(String(err?.stack ?? err)));
  page.on('console', (msg) => {
    state.consoleAll.push({ type: msg.type(), text: msg.text() });
    if (msg.type() === 'error') state.consoleErrors.push(msg.text());
  });
  return state;
}

export async function getPageTabId(sw, page) {
  try {
    await page.bringToFront();
  } catch {}
  return await sw.evaluate(async () => {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    return tabs && tabs[0] ? tabs[0].id : null;
  });
}

export async function getStatus(sw, tabId) {
  return await sw.evaluate(async (id) => {
    try {
      const r = await chrome.tabs.sendMessage(id, { type: 'BILICLEAN_GET_STATUS' });
      return r ?? { __noResponse: true };
    } catch (e) {
      return { __error: String((e && e.message) || e) };
    }
  }, tabId);
}

export function statusToFlat(res) {
  if (!res || res.ok !== true || !res.status?.counts) return null;
  const c = res.status.counts;
  return {
    total: c.total,
    enabled: res.status.enabled,
    promoVideos: c.byCategory?.promoVideos,
    banners: c.byCategory?.banners,
    pageAds: c.byCategory?.pageAds,
    courseCards: c.byCategory?.courseCards,
  };
}

export async function waitForPageStatus(sw, page, predicate, { timeout = 5000, label = 'page status' } = {}) {
  let tabId = null;
  return await pollUntil(
    async () => {
      if (tabId === null) tabId = await getPageTabId(sw, page);
      if (tabId === null) return false;
      const res = await getStatus(sw, tabId);
      const flat = statusToFlat(res);
      if (!flat) return false;
      return predicate(flat, res) ? { tabId, res, flat } : false;
    },
    { timeout, label }
  );
}

export async function waitForCounts(sw, page, expected, opts = {}) {
  return await waitForPageStatus(
    sw,
    page,
    (flat) => Object.entries(expected).every(([k, v]) => v === undefined || flat[k] === v),
    { label: `counts ${JSON.stringify(expected)}`, ...opts }
  );
}

// User-perspective visibility in the real browser: no display/visibility/opacity
// suppression by an ancestor, a non-empty layout box, and not `[hidden]`.
export async function visibility(page, selector) {
  return await page.evaluate((sel) => {
    const els = [...document.querySelectorAll(sel)];
    const box = (el) => {
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) };
    };
    const visible = (el) => {
      if (!el.isConnected) return false;
      for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
        const cs = getComputedStyle(n);
        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return false;
        if (cs.contentVisibility === 'hidden') return false;
        if (Number(cs.opacity) === 0) return false;
      }
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    return {
      total: els.length,
      visible: els.filter(visible).length,
      items: els.slice(0, 30).map((el) => ({ id: el.id || null, visible: visible(el), box: box(el) })),
    };
  }, selector);
}

export async function isShown(page, selector) {
  const v = await visibility(page, selector);
  return v.visible > 0;
}

export async function isHidden(page, selector) {
  const v = await visibility(page, selector);
  return v.total > 0 && v.visible === 0;
}

export async function visibleCount(page, selector) {
  return (await visibility(page, selector)).visible;
}

export async function rectOf(page, selector) {
  return await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height, bottom: r.bottom, right: r.right };
  }, selector);
}

export async function boxesOf(page, selector) {
  return await page.evaluate((sel) => {
    return [...document.querySelectorAll(sel)].map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height, bottom: r.bottom, right: r.right, id: el.id || null };
    });
  }, selector);
}

export async function storageSettings(sw) {
  return await sw.evaluate(async () => {
    const result = await chrome.storage.sync.get('settings');
    return result ? result.settings ?? null : null;
  });
}

export async function setStorageSettings(sw, settings) {
  return await sw.evaluate(async (value) => {
    await chrome.storage.sync.set({ settings: value });
    return true;
  }, settings);
}

export async function getBadge(sw, tabId) {
  return await sw.evaluate(async (id) => {
    try {
      return await chrome.action.getBadgeText({ tabId: id });
    } catch (e) {
      return null;
    }
  }, tabId);
}

export const EXPECTED_FLAT = (expected) => expected;

// Convenience: poll the real browser until `fn` returns truthy.
export async function waitFor(fn, opts = {}) {
  return pollUntil(fn, opts);
}

export { CATEGORIES, readExtension };
