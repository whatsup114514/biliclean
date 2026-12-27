// jsdom-backed execution of the REAL extension content scripts / popup.
//
// - content scripts are injected at "document_start"-ish time (as inline <script>
//   blocks at the top of <head>) so they see a loading document with
//   documentElement but no body, exactly like Chrome's document_start timing.
// - popup HTML is loaded from the extension with a chrome-extension:// URL and
//   a local-only resource loader (external requests are blocked and recorded).
// - the real service worker (classic scripts) is executed in a Node vm context.
//
// Limitations (documented in tests/README.md): jsdom has no layout engine and
// no real isolated world; geometry / true rendering / chrome.action popup are
// covered by the Edge E2E suite.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { JSDOM, ResourceLoader, VirtualConsole } from 'jsdom';
import { FakeExtensionBrowser, errorsFromCallbacks } from './chrome-mock.mjs';
import {
  EXTENSION_DIR,
  EXTENSION_ID,
  contentEntriesForUrl,
  readExtension,
} from './extension-files.mjs';
import { pollUntil, settle, waitForLoad } from './visible.mjs';

function escapeScript(code) {
  return code.replace(/<\/script/gi, '<\\/script');
}

function headInjection(html, cssBlocks, scriptBlocks) {
  if (!cssBlocks.length && !scriptBlocks.length) return html;
  const block =
    cssBlocks.map((b) => `<style data-qa-content-style="${b.file}">\n${b.code}\n</style>`).join('\n') +
    '\n' +
    scriptBlocks.map((b) => `<script data-qa-content-files="${b.files}">\n${escapeScript(b.code)}\n</script>`).join('\n');
  const headOpen = /<head\b[^>]*>/i.exec(html);
  if (headOpen) return html.slice(0, headOpen.index + headOpen[0].length) + '\n' + block + html.slice(headOpen.index + headOpen[0].length);
  const htmlOpen = /<html\b[^>]*>/i.exec(html);
  if (htmlOpen) return html.slice(0, htmlOpen.index + htmlOpen[0].length) + '\n<head>' + block + '</head>' + html.slice(htmlOpen.index + htmlOpen[0].length);
  const doctype = /^<!doctype[^>]*>/i.exec(html);
  if (doctype) return doctype[0] + '\n<head>' + block + '</head>' + html.slice(doctype[0].length);
  return '<head>' + block + '</head>' + html;
}

// Chrome runs manifest `world:"MAIN"` scripts in the page world and the rest in
// the extension's isolated world.  jsdom has only one world, so we approximate
// the separation with one IIFE per world (files in the same world still share
// their function scope, as content scripts do in Chrome).
function groupScripts(files) {
  const groups = new Map();
  for (const { file, code, world } of files) {
    const key = world === 'MAIN' ? 'MAIN' : 'ISOLATED';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ file, code });
  }
  return [...groups.entries()].map(([world, list]) => ({
    world,
    files: list.map((f) => f.file).join(','),
    code: `(function () {\n${list.map((f) => f.code).join('\n;\n')}\n}).call(window);`,
  }));
}

class ExtensionResourceLoader extends ResourceLoader {
  constructor(extensionDir, extensionId, attempted) {
    super();
    this.extensionDir = extensionDir;
    this.extensionId = extensionId;
    this.attempted = attempted;
  }
  fetch(url, options) {
    this.attempted.push(url);
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      return Promise.reject(new Error(`Invalid resource URL: ${url}`));
    }
    if (parsed.protocol === 'data:') return super.fetch(url, options);
    if (parsed.protocol === 'chrome-extension:' && parsed.hostname === this.extensionId) {
      const file = path.resolve(this.extensionDir, decodeURIComponent(parsed.pathname).replace(/^\/+/, ''));
      if (!file.startsWith(path.resolve(this.extensionDir) + path.sep)) {
        return Promise.reject(new Error(`Resource escapes extension directory: ${url}`));
      }
      return fs.promises.readFile(file);
    }
    return Promise.reject(new Error(`QA harness blocked external resource request: ${url}`));
  }
}

function makeRecorder() {
  return { errors: [], consoleErrors: [], cssWarnings: [], logs: [], warnings: [], externalAttempts: [] };
}

function makeVirtualConsole(rec) {
  const vc = new VirtualConsole();
  vc.on('jsdomError', (err) => {
    const message = String(err?.message ?? err);
    rec.logs.push({ type: 'jsdomError', message });
    if (/Could not parse CSS stylesheet/i.test(message)) {
      rec.cssWarnings.push(err);
    } else if (/Not implemented/i.test(message)) {
      rec.warnings.push(err);
    } else {
      rec.errors.push(err);
    }
  });
  vc.on('error', (...args) => {
    const message = args.map(String).join(' ');
    rec.consoleErrors.push(message);
    rec.logs.push({ type: 'console.error', message });
  });
  vc.on('warn', (...args) => {
    rec.warnings.push(args.map(String).join(' '));
  });
  return vc;
}

function attachWindowErrorRecorders(window, rec) {
  window.addEventListener('error', (ev) => {
    rec.errors.push(new Error(`window error: ${ev.message} @ ${ev.filename}:${ev.lineno}`));
  });
  window.addEventListener('unhandledrejection', (ev) => {
    rec.errors.push(new Error(`unhandled rejection: ${ev.reason?.stack ?? ev.reason}`));
  });
}

function loadServiceWorkerInVm(fakeBrowser, ext, rec) {
  const swPath = ext.manifest.background?.service_worker;
  if (!swPath) return null;
  if (ext.manifest.background?.type === 'module') {
    rec.warnings.push('service worker is an ES module; jsdom harness does not execute it (E2E does)');
    return null;
  }
  const code = fs.readFileSync(path.join(ext.dir, swPath), 'utf8');
  const ctx = fakeBrowser.createContext({
    kind: 'service_worker',
    url: `chrome-extension://${EXTENSION_ID}/${swPath}`,
    windowId: 1,
  });
  const selfHandlers = new Map();
  const sandbox = {
    chrome: ctx.chrome,
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    queueMicrotask,
    URL,
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    atob,
    btoa,
    crypto: globalThis.crypto,
    structuredClone,
    performance: globalThis.performance,
    fetch: () => {
      throw new Error('QA harness blocked network access from the service worker');
    },
    addEventListener: (type, fn) => {
      if (!selfHandlers.has(type)) selfHandlers.set(type, []);
      selfHandlers.get(type).push(fn);
    },
    removeEventListener: (type, fn) => {
      const list = selfHandlers.get(type) ?? [];
      const i = list.indexOf(fn);
      if (i >= 0) list.splice(i, 1);
    },
    skipWaiting: () => Promise.resolve(),
    clients: { claim: () => Promise.resolve() },
  };
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.importScripts = (...files) => {
    for (const f of files) {
      const p = path.resolve(ext.dir, f);
      const imported = fs.readFileSync(p, 'utf8');
      vm.runInContext(imported, vmContext, { filename: p });
    }
  };
  const vmContext = vm.createContext(sandbox);
  ctx.sandbox = sandbox;
  ctx.selfHandlers = selfHandlers;
  try {
    new vm.Script(code, { filename: path.join(ext.dir, swPath) }).runInContext(vmContext);
  } catch (e) {
    rec.errors.push(new Error(`service worker threw while evaluating: ${e.stack ?? e.message}`));
  }
  ctx.dispatchLifecycle = async () => {
    const waiters = [];
    for (const type of ['install', 'activate']) {
      for (const fn of selfHandlers.get(type) ?? []) {
        try {
          const result = fn({ waitUntil: (p) => waiters.push(Promise.resolve(p)) });
          if (result && typeof result.then === 'function') waiters.push(result);
        } catch (e) {
          rec.errors.push(new Error(`service worker ${type} handler threw: ${e.stack ?? e.message}`));
        }
      }
    }
    for (const fn of [...ctx.events.installed._listeners]) {
      try {
        const result = fn({ reason: 'install' });
        if (result && typeof result.then === 'function') waiters.push(result);
      } catch (e) {
        rec.errors.push(new Error(`runtime.onInstalled listener threw: ${e.stack ?? e.message}`));
      }
    }
    try {
      await Promise.allSettled(waiters);
    } catch {}
  };
  return ctx;
}

export async function createJsdomBrowser({
  extensionDir = EXTENSION_DIR,
  storage = {},
  loadServiceWorker = true,
  extension,
} = {}) {
  const ext = extension ?? readExtension(extensionDir);
  const fake = new FakeExtensionBrowser({ manifest: ext.manifest, extensionId: EXTENSION_ID, storage });
  const rec = makeRecorder();
  let swContext = null;
  if (loadServiceWorker) {
    swContext = loadServiceWorkerInVm(fake, ext, rec);
    if (swContext?.dispatchLifecycle) await swContext.dispatchLifecycle();
    await new Promise((r) => setTimeout(r, 10));
  }

  const browser = {
    ext,
    fake,
    rec,
    swContext,
    storageData: fake.storageData,
    get errors() {
      return [...rec.errors, ...fake.errors];
    },
    async openContentPage({
      html,
      url,
      active = true,
      inject = true,
      tabId,
      title = 'QA fixture',
      evaluateAfterLoad = null,
    }) {
      let tab = tabId !== undefined ? fake.tabs.find((t) => t.id === tabId) : null;
      if (tab) {
        // Re-use the tab (reload): tear down any previous content world.
        for (const c of [...fake.contexts]) {
          if (c.kind === 'content' && c.tabId === tab.id) {
            try {
              c.window?.close();
            } catch {}
            fake.destroyContext(c);
          }
        }
        tab.url = url;
        tab.title = title;
      } else {
        tab = fake.addTab({ id: tabId, url, title, active });
      }
      const entries = inject ? contentEntriesForUrl(ext, url) : [];
      const startCss = [];
      const startFiles = [];
      const lateEntries = [];
      for (const entry of entries) {
        const world = entry.world ?? 'ISOLATED';
        if (entry.runAt === 'document_start') {
          startCss.push(...entry.cssFiles.filter((f) => f.code !== null));
          for (const f of entry.jsFiles) if (f.code !== null) startFiles.push({ ...f, world });
        } else {
          lateEntries.push({ ...entry, world });
        }
      }
      const pageRec = makeRecorder();
      const ctx = fake.createContext({ kind: 'content', tabId: tab.id, url, windowId: tab.windowId, title });
      const htmlToLoad = headInjection(html, startCss, groupScripts(startFiles));
      const vc = makeVirtualConsole(pageRec);
      let dom;
      try {
        dom = new JSDOM(htmlToLoad, {
          url,
          runScripts: 'dangerously',
          pretendToBeVisual: true,
          virtualConsole: vc,
          beforeParse(window) {
            window.chrome = ctx.chrome;
            attachWindowErrorRecorders(window, pageRec);
          },
        });
      } catch (e) {
        pageRec.errors.push(e);
        fake.destroyContext(ctx);
        throw e;
      }
      ctx.dom = dom;
      ctx.window = dom.window;
      ctx.document = dom.window.document;
      await waitForLoad(dom);
      if (evaluateAfterLoad) await evaluateAfterLoad(dom.window);
      for (const entry of lateEntries) {
        if (entry.cssFiles.length) {
          const style = dom.window.document.createElement('style');
          style.setAttribute('data-qa-content-style', entry.cssFiles.map((f) => f.file).join(','));
          style.textContent = entry.cssFiles.map((f) => f.code ?? '').join('\n');
          (dom.window.document.head ?? dom.window.document.documentElement).appendChild(style);
        }
        for (const file of entry.jsFiles) {
          if (file.code === null) continue;
          try {
            dom.window.eval(file.code);
          } catch (e) {
            pageRec.errors.push(e);
          }
        }
      }
      await settle(dom.window, 25);
      fake.errors.push(...errorsFromCallbacks.splice(0));
      const page = {
        id: tab.id,
        tab,
        url,
        ctx,
        dom,
        window: dom.window,
        document: dom.window.document,
        logs: pageRec.logs,
        errors: pageRec.errors,
        consoleErrors: pageRec.consoleErrors,
        cssWarnings: pageRec.cssWarnings,
        warnings: pageRec.warnings,
        externalAttempts: pageRec.externalAttempts,
        closed: false,
        async flush(ms = 30) {
          await settle(dom.window, ms);
          fake.errors.push(...errorsFromCallbacks.splice(0));
        },
        close() {
          if (page.closed) return;
          page.closed = true;
          try {
            dom.window.close();
          } catch {}
          if (ctx.alive) fake.destroyContext(ctx);
          if (![...fake.contexts].some((c) => c.kind === 'content' && c.tabId === tab.id)) fake.removeTab(tab.id);
        },
        async reload() {
          // Re-open a fresh JSDOM with the same html/url in the same tab.
          return browser.openContentPage({ html, url, active: false, inject, tabId: tab.id, title });
        },
      };
      return page;
    },

    async openPopup() {
      const rel = ext.manifest.action?.default_popup;
      if (!rel) throw new Error('manifest.action.default_popup is not declared');
      const url = `chrome-extension://${EXTENSION_ID}/${rel.replace(/^\/+/, '')}`;
      const popupRec = makeRecorder();
      const ctx = fake.createContext({ kind: 'popup', url, windowId: 1 });
      const loader = new ExtensionResourceLoader(ext.dir, EXTENSION_ID, popupRec.externalAttempts);
      const vc = makeVirtualConsole(popupRec);
      const htmlPath = path.join(ext.dir, rel);
      const html = fs.readFileSync(htmlPath, 'utf8');
      let dom;
      try {
        dom = new JSDOM(html, {
          url,
          runScripts: 'dangerously',
          pretendToBeVisual: true,
          resources: loader,
          virtualConsole: vc,
          beforeParse(window) {
            window.chrome = ctx.chrome;
            attachWindowErrorRecorders(window, popupRec);
          },
        });
      } catch (e) {
        popupRec.errors.push(e);
        fake.destroyContext(ctx);
        throw e;
      }
      ctx.dom = dom;
      ctx.window = dom.window;
      ctx.document = dom.window.document;
      await waitForLoad(dom);
      await settle(dom.window, 40);
      fake.errors.push(...errorsFromCallbacks.splice(0));
      const page = {
        kind: 'popup',
        ctx,
        dom,
        window: dom.window,
        document: dom.window.document,
        logs: popupRec.logs,
        errors: popupRec.errors,
        consoleErrors: popupRec.consoleErrors,
        cssWarnings: popupRec.cssWarnings,
        warnings: popupRec.warnings,
        attemptedResources: loader.attempted,
        closed: false,
        async flush(ms = 30) {
          await settle(dom.window, ms);
          fake.errors.push(...errorsFromCallbacks.splice(0));
        },
        close() {
          if (page.closed) return;
          page.closed = true;
          try {
            dom.window.close();
          } catch {}
          fake.destroyContext(ctx);
        },
      };
      return page;
    },

    // A tab that exists at a bilibili URL but has NO injected content script
    // (models a just-installed extension / page not refreshed / restricted page).
    addUnreachableTab({ url = 'https://www.bilibili.com/', active = true, title = 'Unreachable fixture' } = {}) {
      return fake.addTab({ url, active, title });
    },

    addTab(options) {
      return fake.addTab(options);
    },

    async status(tabId) {
      const response = await fake.sendTabMessage(tabId, { type: 'BILICLEAN_GET_STATUS' });
      fake.errors.push(...errorsFromCallbacks.splice(0));
      return response;
    },

    async waitForStatus(tabId, predicate = () => true, { timeout = 2500, label = 'status predicate' } = {}) {
      const response = await pollUntil(
        async () => {
          let res;
          try {
            res = await browser.status(tabId);
          } catch {
            return false;
          }
          return res && res.ok && res.status && predicate(res.status) ? res : false;
        },
        { timeout, label }
      );
      return response;
    },

    getSettings() {
      return fake.storageData.sync.settings;
    },

    async setSettings(settings) {
      await fake.setSettings(settings);
      await new Promise((r) => setTimeout(r, 15));
      fake.errors.push(...errorsFromCallbacks.splice(0));
    },

    async patchSettings(patch) {
      const current = browser.getSettings() ?? {
        enabled: true,
        promoVideos: true,
        banners: true,
        pageAds: true,
        courseCards: true,
      };
      const next = { ...current, ...patch };
      await browser.setSettings(next);
      return next;
    },

    async flush(ms = 30) {
      await new Promise((r) => setTimeout(r, ms));
      fake.errors.push(...errorsFromCallbacks.splice(0));
    },

    // Simulate the browser injecting the same content scripts a second time
    // into an existing tab (duplicate injection / orphaned old script world).
    async reinjectContentScripts(page, { url = page.url, onlyMainWorld = false } = {}) {
      const files = [];
      for (const entry of contentEntriesForUrl(ext, url)) {
        if (onlyMainWorld && entry.world !== 'MAIN') continue;
        for (const f of entry.jsFiles) if (f.code !== null) files.push({ ...f, world: entry.world });
      }
      for (const block of groupScripts(files)) {
        try {
          page.window.eval(block.code);
        } catch (e) {
          page.errors.push(e);
        }
      }
      await new Promise((r) => setTimeout(r, 40));
      fake.errors.push(...errorsFromCallbacks.splice(0));
    },

    close() {
      for (const ctx of [...fake.contexts]) {
        if (ctx.kind === 'content' || ctx.kind === 'popup') {
          try {
            ctx.window?.close();
          } catch {}
        }
      }
    },
  };
  return browser;
}
