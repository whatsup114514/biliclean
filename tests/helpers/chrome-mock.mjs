// Chrome extension API mock for the jsdom acceptance harness.
//
// The goal is to model the OBSERVABLE chrome.* contract that BiliClean relies on
// (storage.sync + onChanged, runtime messaging, tabs.sendMessage, action badge),
// while faithfully hiding fields (e.g. tab.url) that are NOT available without
// the "tabs" permission.  It is intentionally not a general-purpose Chrome mock.

const clone = (value) => {
  if (value === undefined) return undefined;
  try {
    return structuredClone(value);
  } catch {
    return value;
  }
};

const DELIVERY_TIMEOUT_MS = 800;

function makeEvent() {
  const listeners = [];
  return {
    addListener(fn) {
      if (typeof fn === 'function' && !listeners.includes(fn)) listeners.push(fn);
    },
    removeListener(fn) {
      const i = listeners.indexOf(fn);
      if (i >= 0) listeners.splice(i, 1);
    },
    hasListener(fn) {
      return listeners.includes(fn);
    },
    hasListeners() {
      return listeners.length > 0;
    },
    _listeners: listeners,
  };
}

function deepEqual(a, b) {
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return a === b;
  }
}

export class FakeExtensionBrowser {
  constructor({ manifest, extensionId = 'abcdefghijklmnopabcdefghijklmnop', storage = {}, commands = [] }) {
    this.manifest = manifest;
    this.extensionId = extensionId;
    this.contexts = new Set();
    this.nextTabId = 1;
    this.windows = [{ id: 1, focused: true, incognito: false, type: 'normal', state: 'normal' }];
    this.lastFocusedWindowId = 1;
    this.badge = { global: '', tabs: {} };
    this.badgeCalls = [];
    this.messages = []; // every runtime/tab message seen, for assertions/debugging
    this.errors = []; // errors thrown by extension callbacks/listeners (not jsdom script errors)
    this.commands = commands;
    this.storageData = {
      sync: structuredClone(storage.sync ?? storage),
      local: structuredClone(storage.local ?? {}),
      session: structuredClone(storage.session ?? {}),
    };
    // If the caller passed a flat object, treat it as sync data.
    if (storage && (storage.sync || storage.local || storage.session)) {
      this.storageData.sync = structuredClone(storage.sync ?? {});
      this.storageData.local = structuredClone(storage.local ?? {});
      this.storageData.session = structuredClone(storage.session ?? {});
    }
    this.permissions = [...(manifest.permissions ?? [])];
    this.hostPermissions = [...(manifest.host_permissions ?? [])];
    this.tabs = [];
  }

  // ------------------------------------------------------------------ tabs
  addTab({ id, url, title = 'QA fixture', active = false, windowId = 1, status = 'complete' }) {
    const tabId = id ?? this.nextTabId++;
    if (tabId >= this.nextTabId) this.nextTabId = tabId + 1;
    if (active) for (const t of this.tabs) if (t.windowId === windowId) t.active = false;
    const tab = {
      id: tabId,
      windowId,
      index: this.tabs.filter((t) => t.windowId === windowId).length,
      url,
      title,
      active,
      status,
      pinned: false,
      highlighted: active,
      selected: active,
      discarded: false,
      autoDiscardable: true,
      incognito: false,
      groupId: -1,
    };
    this.tabs.push(tab);
    return tab;
  }

  removeTab(tabId) {
    this.tabs = this.tabs.filter((t) => t.id !== tabId);
    for (const ctx of [...this.contexts]) if (ctx.tabId === tabId) this.destroyContext(ctx);
  }

  activateTab(tabId) {
    const target = this.tabs.find((t) => t.id === tabId);
    if (!target) throw new Error(`No tab with id: ${tabId}`);
    for (const t of this.tabs) if (t.windowId === target.windowId) t.active = t.id === tabId;
    for (const ctx of this.contexts) {
      if (ctx.kind === 'content') continue;
      for (const fn of [...(ctx.events.tabsActivated?._listeners ?? [])]) {
        try {
          fn({ tabId, windowId: target.windowId });
        } catch (e) {
          this.errors.push(e);
        }
      }
    }
  }

  _canSeeUrl(ctx, tab) {
    if (this.permissions.includes('tabs')) return true;
    if (ctx.kind === 'content' && ctx.tabId === tab.id) return true;
    if (this.hostPermissions.length) {
      return this.hostPermissions.some((p) => matchesPattern(p, tab.url));
    }
    return false;
  }

  _publicTab(ctx, tab) {
    const out = {
      id: tab.id,
      windowId: tab.windowId,
      index: tab.index,
      active: tab.active,
      pinned: tab.pinned,
      highlighted: tab.highlighted,
      selected: tab.selected,
      discarded: tab.discarded,
      autoDiscardable: tab.autoDiscardable,
      incognito: tab.incognito,
      groupId: tab.groupId,
      status: tab.status,
    };
    if (this._canSeeUrl(ctx, tab)) {
      out.url = tab.url;
      out.title = tab.title;
    }
    return out;
  }

  _tabsQuery(ctx, queryInfo = {}) {
    let tabs = [...this.tabs];
    if (queryInfo.active !== undefined) tabs = tabs.filter((t) => t.active === queryInfo.active);
    if (queryInfo.windowId !== undefined) tabs = tabs.filter((t) => t.windowId === queryInfo.windowId);
    if (queryInfo.currentWindow || queryInfo.lastFocusedWindow) {
      tabs = tabs.filter((t) => t.windowId === (queryInfo.currentWindow ? ctx.windowId : this.lastFocusedWindowId));
    }
    if (queryInfo.index !== undefined) tabs = tabs.filter((t) => t.index === queryInfo.index);
    if (queryInfo.status !== undefined) tabs = tabs.filter((t) => t.status === queryInfo.status);
    if (queryInfo.discarded !== undefined) tabs = tabs.filter((t) => t.discarded === queryInfo.discarded);
    if (queryInfo.url !== undefined) {
      const patterns = Array.isArray(queryInfo.url) ? queryInfo.url : [queryInfo.url];
      tabs = tabs.filter((t) => this._canSeeUrl(ctx, t) && patterns.some((p) => (p.includes('/') || p.includes('*') ? matchesPattern(p, t.url) : t.url === p)));
    }
    if (queryInfo.title !== undefined) {
      const patterns = Array.isArray(queryInfo.title) ? queryInfo.title : [queryInfo.title];
      tabs = tabs.filter((t) => t.title !== undefined && patterns.some((p) => globToRegExp(p).test(t.title)));
    }
    tabs.sort((a, b) => a.index - b.index);
    return tabs.map((t) => this._publicTab(ctx, t));
  }

  // -------------------------------------------------------------- contexts
  createContext({ kind, tabId = null, url = '', windowId = 1, title = '' }) {
    const ctx = {
      kind,
      tabId,
      url,
      title,
      windowId,
      alive: true,
      errors: [],
      events: {
        message: makeEvent(),
        storageChanged: makeEvent(),
        installed: makeEvent(),
        startup: makeEvent(),
        connect: makeEvent(),
        tabsActivated: makeEvent(),
        tabsUpdated: makeEvent(),
        tabsRemoved: makeEvent(),
        tabsCreated: makeEvent(),
        windowFocusChanged: makeEvent(),
        actionClicked: makeEvent(),
      },
    };
    ctx.chrome = this._makeChrome(ctx);
    this.contexts.add(ctx);
    return ctx;
  }

  destroyContext(ctx) {
    ctx.alive = false;
    this.contexts.delete(ctx);
  }

  _makeChrome(ctx) {
    const self = this;
    const runtime = {
      id: this.extensionId,
      getManifest: () => clone(this.manifest),
      getURL: (p = '') => `chrome-extension://${this.extensionId}/${String(p).replace(/^\/+/, '')}`,
      lastError: undefined,
      onMessage: ctx.events.message,
      onConnect: ctx.events.connect,
    };
    if (ctx.kind !== 'content') {
      runtime.onInstalled = ctx.events.installed;
      runtime.onStartup = ctx.events.startup;
      runtime.onSuspend = makeEvent();
      runtime.onUpdateAvailable = makeEvent();
      runtime.getPlatformInfo = (cb) => apiCall(runtime, () => ({ os: 'win', arch: 'arm64', nacl_arch: 'arm64' }), cb);
      runtime.setUninstallURL = (url, cb) => apiCall(runtime, () => undefined, cb);
      runtime.openOptionsPage = (cb) => apiCall(runtime, () => undefined, cb);
      runtime.reload = () => undefined;
    }
    runtime.sendMessage = (...args) => this._runtimeSendMessage(ctx, ...args);
    runtime.connect = () => {
      throw new Error('chrome.runtime.connect is not implemented in the QA jsdom mock');
    };

    const makeArea = (area) => {
      const data = () => this.storageData[area];
      return {
        get(keys, cb) {
          if (typeof keys === 'function') {
            cb = keys;
            keys = null;
          }
          return apiCall(runtime, () => pickKeys(data(), keys), cb);
        },
        set(items, cb) {
          return apiCall(runtime, () => self._storageSet(area, items), cb);
        },
        remove(keys, cb) {
          return apiCall(runtime, () => self._storageRemove(area, keys), cb);
        },
        clear(cb) {
          return apiCall(runtime, () => self._storageClear(area), cb);
        },
        getBytesInUse(keys, cb) {
          if (typeof keys === 'function') {
            cb = keys;
            keys = null;
          }
          return apiCall(runtime, () => JSON.stringify(pickKeys(data(), keys)).length, cb);
        },
      };
    };

    const storage = {
      onChanged: ctx.events.storageChanged,
      sync: makeArea('sync'),
      local: makeArea('local'),
      session: makeArea('session'),
    };

    const chrome = { runtime, storage, i18n: this._makeI18n() };

    if (ctx.kind === 'content') {
      // Chrome exposes a reduced API surface to content scripts.  No chrome.tabs,
      // no chrome.action, no chrome.windows.
      return chrome;
    }

    const tabs = {
      query: (queryInfo, cb) => apiCall(runtime, () => this._tabsQuery(ctx, queryInfo ?? {}), cb),
      get: (tabId, cb) =>
        apiCall(
          runtime,
          () => {
            const tab = this.tabs.find((t) => t.id === tabId);
            if (!tab) throw new Error(`No tab with id: ${tabId}`);
            return this._publicTab(ctx, tab);
          },
          cb
        ),
      sendMessage: (...args) => this._tabsSendMessage(ctx, ...args),
      update: (tabId, props, cb) =>
        apiCall(
          runtime,
          () => {
            const tab = this.tabs.find((t) => t.id === tabId);
            if (!tab) throw new Error(`No tab with id: ${tabId}`);
            return this._publicTab(ctx, tab);
          },
          cb
        ),
      onUpdated: ctx.events.tabsUpdated,
      onActivated: ctx.events.tabsActivated,
      onRemoved: ctx.events.tabsRemoved,
      onCreated: ctx.events.tabsCreated,
    };

    const action = {
      setBadgeText: (details, cb) =>
        apiCall(
          runtime,
          () => {
            this.badgeCalls.push({ method: 'setBadgeText', details: clone(details) });
            if (details.tabId === undefined) this.badge.global = details.text ?? '';
            else this.badge.tabs[details.tabId] = details.text ?? '';
            return undefined;
          },
          cb
        ),
      getBadgeText: (details, cb) =>
        apiCall(
          runtime,
          () => {
            if (details && details.tabId !== undefined) {
              return Object.prototype.hasOwnProperty.call(this.badge.tabs, details.tabId)
                ? this.badge.tabs[details.tabId]
                : this.badge.global;
            }
            return this.badge.global;
          },
          cb
        ),
      setBadgeBackgroundColor: (details, cb) =>
        apiCall(runtime, () => { this.badgeCalls.push({ method: 'setBadgeBackgroundColor', details: clone(details) }); return undefined; }, cb),
      setBadgeTextColor: (details, cb) => apiCall(runtime, () => undefined, cb),
      setTitle: (details, cb) => apiCall(runtime, () => undefined, cb),
      setIcon: (details, cb) => apiCall(runtime, () => undefined, cb),
      openPopup: (cb) => apiCall(runtime, () => undefined, cb),
      onClicked: ctx.events.actionClicked,
    };

    const windows = {
      getCurrent: (filterOrCb, maybeCb) => {
        const cb = typeof filterOrCb === 'function' ? filterOrCb : maybeCb;
        return apiCall(runtime, () => this._publicWindow(1), cb);
      },
      getLastFocused: (filterOrCb, maybeCb) => {
        const cb = typeof filterOrCb === 'function' ? filterOrCb : maybeCb;
        return apiCall(runtime, () => this._publicWindow(this.lastFocusedWindowId), cb);
      },
      getAll: (filterOrCb, maybeCb) => {
        const cb = typeof filterOrCb === 'function' ? filterOrCb : maybeCb;
        return apiCall(runtime, () => this.windows.map((w) => this._publicWindow(w.id)), cb);
      },
      create: (data, cb) => apiCall(runtime, () => this._publicWindow(1), cb),
      update: (id, data, cb) => apiCall(runtime, () => this._publicWindow(id), cb),
      onFocusChanged: ctx.events.windowFocusChanged,
      WINDOW_ID_CURRENT: -2,
      WINDOW_ID_NONE: -1,
    };

    chrome.tabs = tabs;
    chrome.action = action;
    chrome.windows = windows;
    return chrome;
  }

  _publicWindow(id) {
    const w = this.windows.find((x) => x.id === id) ?? this.windows[0];
    return { ...w, focused: id === this.lastFocusedWindowId };
  }

  _makeI18n() {
    const messages = this.manifest.__messages ?? {};
    return {
      getMessage: (key) => messages[key]?.message ?? '',
      getUILanguage: () => 'zh-CN',
      getAcceptLanguages: (cb) => (cb ? cb(['zh-CN', 'zh']) : Promise.resolve(['zh-CN', 'zh'])),
    };
  }

  // --------------------------------------------------------------- storage
  _storageSet(area, items) {
    const data = this.storageData[area];
    const changes = {};
    for (const [key, value] of Object.entries(items ?? {})) {
      const oldValue = Object.prototype.hasOwnProperty.call(data, key) ? clone(data[key]) : undefined;
      data[key] = clone(value);
      if (!deepEqual(oldValue, value)) changes[key] = { oldValue, newValue: clone(value) };
    }
    if (Object.keys(changes).length) this._scheduleStorageChanged(changes, area);
    return undefined;
  }

  _storageRemove(area, keys) {
    const data = this.storageData[area];
    const list = Array.isArray(keys) ? keys : [keys];
    const changes = {};
    for (const key of list) {
      if (Object.prototype.hasOwnProperty.call(data, key)) {
        changes[key] = { oldValue: clone(data[key]) };
        delete data[key];
      }
    }
    if (Object.keys(changes).length) this._scheduleStorageChanged(changes, area);
    return undefined;
  }

  _storageClear(area) {
    const data = this.storageData[area];
    const changes = {};
    for (const key of Object.keys(data)) changes[key] = { oldValue: clone(data[key]) };
    this.storageData[area] = {};
    if (Object.keys(changes).length) this._scheduleStorageChanged(changes, area);
    return undefined;
  }

  _scheduleStorageChanged(changes, area) {
    setTimeout(() => {
      for (const ctx of [...this.contexts]) {
        if (!ctx.alive) continue;
        for (const fn of [...ctx.events.storageChanged._listeners]) {
          try {
            fn(clone(changes), area);
          } catch (e) {
            ctx.errors.push(e);
            this.errors.push(e);
          }
        }
      }
    }, 0);
  }

  // -------------------------------------------------------------- messaging
  _senderFor(ctx, tab) {
    const sender = { id: this.extensionId, url: ctx.url };
    if (tab) sender.tab = this._publicTab(ctx, tab);
    if (ctx.kind === 'content') {
      sender.frameId = 0;
      sender.origin = safeOrigin(ctx.url);
    }
    return sender;
  }

  _runtimeSendMessage(ctx, message, optionsOrCb, maybeCb) {
    let options = {};
    let cb;
    if (typeof optionsOrCb === 'function') cb = optionsOrCb;
    else {
      options = optionsOrCb ?? {};
      cb = maybeCb;
    }
    const runtime = ctx.chrome.runtime;
    this.messages.push({ channel: 'runtime', from: ctx.kind, tabId: ctx.tabId, message: clone(message) });
    const targets = [...this.contexts].filter((c) => c.alive && c !== ctx && c.kind !== 'content');
    const listeners = targets.flatMap((c) => c.events.message._listeners.map((fn) => ({ fn, ctx: c })));
    const sender = this._senderFor(ctx, this.tabs.find((t) => t.id === ctx.tabId));
    const run = () =>
      new Promise((resolve, reject) => {
        if (!listeners.length) {
          reject(new Error('Could not establish connection. Receiving end does not exist.'));
          return;
        }
        deliver(listeners, clone(message), sender, this.errors).then((result) => {
          if (result.error) reject(result.error);
          else resolve(result.response);
        });
      });
    // BILICLEAN_COUNT is fire-and-forget.  If the harness did not execute a
    // service worker (e.g. a module SW), do not manufacture a rejection noise.
    const wrapped = () => run().catch((err) => {
      if (message && message.type === 'BILICLEAN_COUNT') return undefined;
      throw err;
    });
    return apiCall(runtime, wrapped, cb);
  }

  _tabsSendMessage(ctx, tabId, message, optionsOrCb, maybeCb) {
    let options = {};
    let cb;
    if (typeof optionsOrCb === 'function') cb = optionsOrCb;
    else {
      options = optionsOrCb ?? {};
      cb = maybeCb;
    }
    const runtime = ctx.chrome.runtime;
    this.messages.push({ channel: 'tab', from: ctx.kind, toTab: tabId, message: clone(message) });
    const targets = [...this.contexts].filter((c) => c.alive && c.kind === 'content' && c.tabId === tabId);
    const listeners = targets.flatMap((c) => c.events.message._listeners.map((fn) => ({ fn, ctx: c })));
    const sender = this._senderFor(ctx, null);
    const tab = this.tabs.find((t) => t.id === tabId);
    const run = () =>
      new Promise((resolve, reject) => {
        if (!listeners.length) {
          reject(new Error('Could not establish connection. Receiving end does not exist.'));
          return;
        }
        deliver(listeners, clone(message), sender, this.errors).then((result) => {
          if (result.error) reject(result.error);
          else resolve(result.response);
        });
      });
    return apiCall(runtime, run, cb);
  }

  // Direct (test harness) helpers -------------------------------------------------
  async sendTabMessage(tabId, message) {
    const fakeCtx = { kind: 'qa', tabs: null };
    // Use a dedicated non-content context to get realistic sender semantics.
    const targets = [...this.contexts].filter((c) => c.alive && c.kind === 'content' && c.tabId === tabId);
    const listeners = targets.flatMap((c) => c.events.message._listeners.map((fn) => ({ fn, ctx: c })));
    if (!listeners.length) throw new Error('Could not establish connection. Receiving end does not exist.');
    const sender = { id: this.extensionId, url: `chrome-extension://${this.extensionId}/qa-harness` };
    const result = await deliver(listeners, clone(message), sender, this.errors);
    if (result.error) throw result.error;
    return result.response;
  }

  async setSettings(settings) {
    const old = this.storageData.sync.settings;
    const change = {};
    if (old !== undefined) change.oldValue = clone(old);
    this.storageData.sync.settings = clone(settings);
    change.newValue = clone(settings);
    this._scheduleStorageChanged({ settings: change }, 'sync');
    await new Promise((r) => setTimeout(r, 5));
  }
}

// ------------------------------------------------------------------ helpers
function safeOrigin(url) {
  try {
    return new URL(url).origin;
  } catch {
    return undefined;
  }
}

function pickKeys(data, keys) {
  if (keys === null || keys === undefined) return clone(data);
  if (typeof keys === 'string') return Object.prototype.hasOwnProperty.call(data, keys) ? { [keys]: clone(data[keys]) } : {};
  if (Array.isArray(keys)) {
    const out = {};
    for (const k of keys) if (Object.prototype.hasOwnProperty.call(data, k)) out[k] = clone(data[k]);
    return out;
  }
  if (typeof keys === 'object') {
    const out = {};
    for (const [k, def] of Object.entries(keys)) {
      out[k] = Object.prototype.hasOwnProperty.call(data, k) ? clone(data[k]) : clone(def);
    }
    return out;
  }
  return {};
}

function deliver(listenerEntries, message, sender, errorSink) {
  return new Promise((resolve) => {
    let done = false;
    let pending = false;
    let timer = null;
    const finish = (response) => {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      resolve({ response });
    };
    for (const { fn } of listenerEntries) {
      // Chrome delivers runtime messages to EVERY listener (including every
      // open extension page).  The first sendResponse wins, but later listeners
      // must still run for their side effects (e.g. the popup refreshing its
      // counts after the service worker has answered BILICLEAN_COUNT).
      let result;
      try {
        result = fn(message, sender, (response) => finish(response));
      } catch (e) {
        errorSink.push(e);
        continue;
      }
      if (result && typeof result.then === 'function') {
        pending = true;
        result.then(
          (value) => {
            if (value !== undefined) finish(value);
          },
          (e) => {
            errorSink.push(e);
          }
        );
      } else if (result === true) {
        pending = true;
      }
    }
    if (!done) {
      if (pending) timer = setTimeout(() => finish(undefined), DELIVERY_TIMEOUT_MS);
      else finish(undefined);
    }
  });
}

// Invoke a chrome API function in callback or promise style, exposing
// chrome.runtime.lastError while a callback runs (as Chrome does).
function apiCall(runtime, run, cb) {
  if (typeof cb === 'function') {
    Promise.resolve()
      .then(run)
      .then(
        (result) => {
          try {
            runtime.lastError = undefined;
            cb(result);
          } catch (e) {
            errorsFromCallbacks.push(e);
          } finally {
            runtime.lastError = undefined;
          }
        },
        (err) => {
          try {
            runtime.lastError = { message: err && err.message ? err.message : String(err) };
            cb(undefined);
          } catch (e) {
            errorsFromCallbacks.push(e);
          } finally {
            runtime.lastError = undefined;
          }
        }
      );
    return undefined;
  }
  return Promise.resolve().then(run);
}

// Filled by apiCall for callbacks that throw; browser instances drain this in
// createJsdomBrowser via `drainCallbackErrors()`.
export const errorsFromCallbacks = [];
export function drainCallbackErrors() {
  return errorsFromCallbacks.splice(0);
}

// -------------------------------------------------------------- match patterns
export function globToRegExp(glob) {
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
  return new RegExp(`^${escaped}$`);
}

// Chrome match patterns: <scheme>://<host><path>, scheme may be "*".
export function matchesPattern(pattern, url) {
  if (typeof pattern !== 'string' || !pattern.includes('://')) return false;
  const m = /^(\*|https?|file|ftp):\/\/([^/]*)(\/.*)$/.exec(pattern);
  if (!m) return false;
  let [, scheme, host, path] = m;
  let u;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (scheme === '*') {
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
  } else if (u.protocol !== `${scheme}:`) {
    return false;
  }
  if (host === '*') {
    // any host
  } else if (host.startsWith('*.')) {
    const base = host.slice(2).toLowerCase();
    const h = u.hostname.toLowerCase();
    if (!(h === base || h.endsWith(`.${base}`))) return false;
  } else if (u.hostname.toLowerCase() !== host.toLowerCase()) {
    return false;
  }
  return globToRegExp(path).test(u.pathname + u.search);
}
