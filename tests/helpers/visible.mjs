// User-perspective visibility helpers for the jsdom harness.
//
// jsdom has no layout engine, so "is it visible" here means: the element is in
// the document and neither it nor an ancestor is computed display:none,
// visibility:hidden/collapse, content-visibility:hidden or opacity 0.
// (OPACITY 0 counts as not visible to a sighted user.)  Real geometry / hit
// testing is covered by the Edge E2E suite, not by these helpers.

const INVISIBLE_DISPLAY = new Set(['none']);
const INVISIBLE_VISIBILITY = new Set(['hidden', 'collapse']);

export function isVisible(el) {
  if (!el || !el.isConnected) return false;
  const doc = el.ownerDocument;
  const win = doc.defaultView;
  if (!win) return false;
  if (el.hidden) return false;
  for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
    const cs = win.getComputedStyle(node);
    if (INVISIBLE_DISPLAY.has(cs.display)) return false;
    if (INVISIBLE_VISIBILITY.has(cs.visibility)) return false;
    if (cs.contentVisibility === 'hidden') return false;
    const op = cs.opacity;
    if (op !== '' && op !== undefined && Number(op) === 0) return false;
  }
  return true;
}

export function isHidden(el) {
  return !isVisible(el);
}

export function allVisible(root, selector) {
  return [...root.querySelectorAll(selector)].filter((el) => isVisible(el));
}

export function allHidden(root, selector) {
  return [...root.querySelectorAll(selector)].filter((el) => isHidden(el));
}

// Nearest ancestor (inclusive) that is a direct child of `root`.
export function gridCellOf(el, root) {
  let node = el;
  while (node && node.parentElement && node.parentElement !== root) node = node.parentElement;
  return node && node.parentElement === root ? node : null;
}

export function describeElement(el) {
  if (!el) return '<null>';
  const parts = [];
  if (el.id) parts.push(`#${el.id}`);
  if (el.classList?.length) parts.push('.' + [...el.classList].join('.'));
  const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
  return `<${el.tagName.toLowerCase()}${parts.join('')}${text ? ` "${text}"` : ''}>`;
}

export function countStatusesByStyle(root) {
  const out = [];
  for (const el of root.querySelectorAll('*')) {
    const style = el.getAttribute?.('style') ?? '';
    if (/display\s*:\s*none/i.test(style)) out.push(describeElement(el));
  }
  return out;
}

// Poll a synchronous predicate until truthy (jsdom has no waitFor utilities).
export async function pollUntil(fn, { timeout = 2000, interval = 15, label = 'condition' } = {}) {
  const start = Date.now();
  let last;
  for (;;) {
    try {
      last = await fn();
      if (last) return last;
    } catch (e) {
      last = e;
    }
    if (Date.now() - start > timeout) {
      const err = new Error(`pollUntil timed out after ${timeout}ms waiting for ${label}; last=${String(last)}`);
      err.last = last;
      throw err;
    }
    await new Promise((r) => setTimeout(r, interval));
  }
}

export function settle(window, ms = 30) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function waitForLoad(dom, timeout = 4000) {
  const win = dom.window;
  return new Promise((resolve) => {
    if (win.document.readyState === 'complete') {
      resolve();
      return;
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    win.addEventListener('load', finish, { once: true });
    setTimeout(finish, timeout);
  });
}
