// Drives the REAL chrome.action popup in Edge (headless) over the browser-level
// CDP session.  Playwright does not expose action-popup targets as Page objects,
// but they are real targets: open via chrome.action.openPopup() in the service
// worker, then attach with the legacy Target.attachToTarget (non-flattened) /
// Target.sendMessageToTarget protocol and use Runtime.evaluate + real Input.
import fs from 'node:fs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function samePopupUrl(a, b) {
  if (!a || !b) return false;
  return a.split(/[?#]/)[0] === b.split(/[?#]/)[0];
}

export const POPUP_KEY_MAP = {
  Tab: { code: 'Tab', vk: 9 },
  ' ': { code: 'Space', vk: 32, text: ' ' },
  Enter: { code: 'Enter', vk: 13, text: '\r' },
  Escape: { code: 'Escape', vk: 27 },
  ArrowUp: { code: 'ArrowUp', vk: 38 },
  ArrowDown: { code: 'ArrowDown', vk: 40 },
};

/**
 * Open the action popup while the service worker is alive and return a handle.
 * @param {import('playwright-core').BrowserContext} context
 * @param {import('playwright-core').Worker} sw
 * @param {string} popupUrl  chrome-extension://<id>/<action.default_popup>
 */
export async function openRealPopup(context, sw, popupUrl) {
  const browser = context.browser();
  if (!browser) throw new Error('persistent context has no browser object');
  const bs = await browser.newBrowserCDPSession();
  let sessionId = null;
  let target = null;
  let closed = false;
  let nextId = 1;
  const pending = new Map();
  let attached = false;

  const onMessage = (ev) => {
    if (!attached || ev.sessionId !== sessionId) return;
    let msg;
    try {
      msg = JSON.parse(ev.message);
    } catch {
      return;
    }
    if (msg.id && pending.has(msg.id)) {
      const { resolve } = pending.get(msg.id);
      pending.delete(msg.id);
      resolve(msg);
    }
  };
  bs.on('Target.receivedMessageFromTarget', onMessage);

  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = nextId++;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`CDP popup call timed out: ${method}`));
      }, 8000);
      pending.set(id, {
        resolve: (msg) => {
          clearTimeout(timer);
          if (msg.error) reject(new Error(`CDP ${method} error: ${msg.error.message} (${msg.error.code || ''})`));
          else resolve(msg.result);
        },
      });
      bs.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id, method, params }) }).catch((e) => {
        clearTimeout(timer);
        pending.delete(id);
        reject(e);
      });
    });
  }

  async function evaluate(expression) {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
    if (r.exceptionDetails) {
      throw new Error(`popup evaluate failed: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
    }
    return r.result?.value;
  }

  async function closeHandler() {
    if (closed) return;
    closed = true;
    try {
      if (target) await bs.send('Target.closeTarget', { targetId: target.targetId });
    } catch {}
    try {
      bs.off('Target.receivedMessageFromTarget', onMessage);
      await bs.detach();
    } catch {}
  }

  try {
    const before = await bs.send('Target.getTargets');
    for (const t of before.targetInfos) {
      if (t.type === 'page' && samePopupUrl(t.url, popupUrl)) {
        try {
          await bs.send('Target.closeTarget', { targetId: t.targetId });
        } catch {}
      }
    }
    // Wait for any previous popup target to disappear before opening a new one.
    for (let i = 0; i < 20; i++) {
      const list = (await bs.send('Target.getTargets')).targetInfos;
      if (!list.some((t) => t.type === 'page' && samePopupUrl(t.url, popupUrl))) break;
      await sleep(50);
    }
    await sleep(60);

    let opened = null;
    for (let attempt = 0; attempt < 6; attempt++) {
      opened = await sw.evaluate(async () => {
        try {
          await chrome.action.openPopup();
          return { ok: true };
        } catch (e) {
          return { ok: false, error: String((e && e.message) || e) };
        }
      });
      if (opened.ok) break;
      // A just-closed popup can briefly make openPopup fail; retry with backoff.
      const stale = (await bs.send('Target.getTargets')).targetInfos.filter((t) => t.type === 'page' && samePopupUrl(t.url, popupUrl));
      for (const t of stale) {
        try {
          await bs.send('Target.closeTarget', { targetId: t.targetId });
        } catch {}
      }
      await sleep(150 + attempt * 150);
    }
    if (!opened?.ok) throw new Error(`chrome.action.openPopup failed: ${opened?.error}`);

    const start = Date.now();
    while (Date.now() - start < 5000) {
      const list = (await bs.send('Target.getTargets')).targetInfos;
      target = list.find((t) => t.type === 'page' && samePopupUrl(t.url, popupUrl));
      if (target) break;
      await sleep(50);
    }
    if (!target) throw new Error(`action popup target (${popupUrl}) did not appear within 5s`);
    const att = await bs.send('Target.attachToTarget', { targetId: target.targetId, flatten: false });
    sessionId = att.sessionId;
    attached = true;
    await sleep(80);

    const popup = {
      targetId: target.targetId,
      popupUrl,
      get closed() {
        return closed;
      },
      evaluate,
      async text() {
        return await evaluate('document.body.innerText');
      },
      async textOf(selector) {
        return await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); return el ? el.textContent : null; })()`);
      },
      async exists(selector) {
        return await evaluate(`!!document.querySelector(${JSON.stringify(selector)})`);
      },
      async isVisible(selector) {
        return await evaluate(`(() => {
          const el = document.querySelector(${JSON.stringify(selector)});
          if (!el) return false;
          for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
            const cs = getComputedStyle(n);
            if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse' || Number(cs.opacity) === 0) return false;
          }
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        })()`);
      },
      async click(selector) {
        const pos = await evaluate(`(() => {
          const el = document.querySelector(${JSON.stringify(selector)});
          if (!el) return null;
          el.scrollIntoView({ block: 'center', inline: 'center' });
          const r = el.getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
        })()`);
        if (!pos) throw new Error(`popup click: selector not found: ${selector}`);
        if (!(pos.w > 0 && pos.h > 0)) throw new Error(`popup click: zero-size target: ${selector}`);
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pos.x, y: pos.y });
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pos.x, y: pos.y, button: 'left', buttons: 1, clickCount: 1 });
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pos.x, y: pos.y, button: 'left', buttons: 0, clickCount: 1 });
      },
      async pressKey(key) {
        const info = POPUP_KEY_MAP[key];
        if (!info) throw new Error(`unsupported key: ${key}`);
        const down = { type: 'rawKeyDown', key, code: info.code, windowsVirtualKeyCode: info.vk, nativeVirtualKeyCode: info.vk };
        if (info.text) down.text = info.text;
        await send('Input.dispatchKeyEvent', down);
        await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: info.code, windowsVirtualKeyCode: info.vk, nativeVirtualKeyCode: info.vk });
      },
      async activeElement() {
        return await evaluate(`(() => {
          const el = document.activeElement;
          if (!el) return null;
          const cs = getComputedStyle(el);
          return {
            tag: el.tagName, id: el.id, testid: el.getAttribute('data-testid'),
            outlineStyle: cs.outlineStyle, outlineWidth: cs.outlineWidth, outlineColor: cs.outlineColor,
            boxShadow: cs.boxShadow, focusVisible: el.matches(':focus-visible'),
            checked: typeof el.checked === 'boolean' ? el.checked : null
          };
        })()`);
      },
      async screenshot(file) {
        let r;
        try {
          await send('Page.enable');
          r = await send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false });
        } catch (e) {
          r = await send('Page.captureScreenshot', { format: 'png' });
        }
        fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
        return file;
      },
      async setColorScheme(scheme) {
        await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
      },
      async metrics() {
        return await evaluate(`({
          innerWidth: window.innerWidth, innerHeight: window.innerHeight,
          scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight,
          bodyWidth: document.body.getBoundingClientRect().width,
          bg: getComputedStyle(document.body).backgroundColor,
          color: getComputedStyle(document.body).color
        })`);
      },
      async isOpen() {
        if (closed) return false;
        try {
          const list = (await bs.send('Target.getTargets')).targetInfos;
          return list.some((t) => t.targetId === target.targetId);
        } catch {
          return false;
        }
      },
      close: closeHandler,
    };
    return popup;
  } catch (e) {
    await closeHandler();
    try {
      await bs.detach();
    } catch {}
    throw e;
  }
}

export function normalizeText(text) {
  return String(text ?? '').replace(/\s+/g, ' ').trim();
}
