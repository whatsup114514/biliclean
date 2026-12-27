// Helpers that find popup controls the way a user / accessibility tool would:
// declared data-testid first (builder's stable interface), then fall back to
// native checkbox / role=switch + accessible name.

export const SWITCH_TEST_IDS = Object.freeze({
  master: 'master-switch',
  promoVideos: 'switch-promoVideos',
  banners: 'switch-banners',
  pageAds: 'switch-pageAds',
  courseCards: 'switch-courseCards',
});

export const STAT_TEST_IDS = Object.freeze({
  total: 'stat-total',
  promoVideos: 'stat-promoVideos',
  banners: 'stat-banners',
  pageAds: 'stat-pageAds',
  courseCards: 'stat-courseCards',
});

const NAME_PATTERNS = {
  master: [/总开关/, /总控/, /BiliClean.*(启用|开关)/i, /全部(启用|开启|清理)/],
  promoVideos: [/推广视频/, /广告视频/, /视频广告/, /广告卡片/, /推广卡片/],
  banners: [/横幅/, /轮播/, /首页推广位/, /首页推广/],
  pageAds: [/站内广告/, /播放页广告/, /页面广告/, /站内推广/],
  courseCards: [/课程/, /付费课程/, /课程推广/],
};

export function normalize(text) {
  return String(text ?? '').replace(/\s+/g, ' ').trim();
}

export function accessibleName(el) {
  if (!el) return '';
  const doc = el.ownerDocument;
  const labelledby = el.getAttribute?.('aria-labelledby');
  if (labelledby) {
    const txt = labelledby
      .split(/\s+/)
      .map((id) => doc.getElementById(id)?.textContent ?? '')
      .join(' ');
    if (normalize(txt)) return normalize(txt);
  }
  const ariaLabel = el.getAttribute?.('aria-label');
  if (ariaLabel && normalize(ariaLabel)) return normalize(ariaLabel);
  const labels = [];
  if (el.labels) labels.push(...el.labels);
  if (el.id) labels.push(...doc.querySelectorAll(`label[for="${el.id.replace(/"/g, '\\"')}"]`));
  const wrapping = el.closest?.('label');
  if (wrapping) labels.push(wrapping);
  if (labels.length) {
    const txt = normalize(labels.map((l) => l.textContent).join(' '));
    if (txt) return txt;
  }
  const title = el.getAttribute?.('title');
  if (title && normalize(title)) return normalize(title);
  return normalize(el.textContent);
}

export function findSwitch(root, key) {
  const testId = SWITCH_TEST_IDS[key];
  if (!testId) throw new Error(`Unknown switch key: ${key}`);
  const byId = root.querySelector(`[data-testid="${testId}"]`);
  if (byId) return byId;
  const candidates = [...root.querySelectorAll('input[type="checkbox"], [role="switch"], button[aria-pressed]')];
  const patterns = NAME_PATTERNS[key] ?? [];
  return candidates.find((el) => patterns.some((re) => re.test(accessibleName(el)))) ?? null;
}

export function switchState(el) {
  if (!el) throw new Error('switch element is null');
  if (el.matches('input[type="checkbox"]')) return el.checked;
  const aria = el.getAttribute('aria-checked');
  if (aria === 'true') return true;
  if (aria === 'false') return false;
  const pressed = el.getAttribute('aria-pressed');
  if (pressed === 'true') return true;
  if (pressed === 'false') return false;
  if (el.dataset?.state) return el.dataset.state === 'on' || el.dataset.state === 'true';
  throw new Error(`cannot determine state of switch ${el.outerHTML.slice(0, 120)}`);
}

export function toggleSwitch(el) {
  el.click();
}

export function switchIsKeyboardFocusable(el) {
  if (!el) return false;
  if (el.disabled) return false;
  if (el.matches('input[type="checkbox"], button, [role="switch"]')) return el.tabIndex >= 0;
  return el.tabIndex >= 0;
}

export function readStats(root) {
  const read = (key) => {
    const el = root.querySelector(`[data-testid="${STAT_TEST_IDS[key]}"]`);
    if (!el) return null;
    const m = /-?\d+/.exec(normalize(el.textContent));
    return m ? Number(m[0]) : null;
  };
  return {
    total: read('total'),
    byCategory: {
      promoVideos: read('promoVideos'),
      banners: read('banners'),
      pageAds: read('pageAds'),
      courseCards: read('courseCards'),
    },
  };
}

export function statusText(root) {
  const el = root.querySelector('[data-testid="status-text"]');
  return el ? normalize(el.textContent) : null;
}

export function popupText(root) {
  return normalize(root.body?.textContent ?? root.documentElement?.textContent ?? '');
}

// Snapshot switch availability/states/labels for diagnostics and assertions.
export function snapshotControls(root) {
  const out = {};
  for (const key of Object.keys(SWITCH_TEST_IDS)) {
    const el = findSwitch(root, key);
    out[key] = el
      ? {
          state: switchState(el),
          name: accessibleName(el),
          tag: el.tagName.toLowerCase(),
          type: el.getAttribute('type'),
          role: el.getAttribute('role'),
          testid: el.getAttribute('data-testid'),
          focusable: switchIsKeyboardFocusable(el),
          disabled: el.disabled === true,
        }
      : null;
  }
  return out;
}
