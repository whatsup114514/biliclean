import assert from 'node:assert/strict';
import { pollUntil } from './visible.mjs';
import { CATEGORIES } from './extension-files.mjs';

export const GET_STATUS = Object.freeze({ type: 'BILICLEAN_GET_STATUS' });

export function flattenCounts(counts) {
  return {
    total: counts?.total,
    promoVideos: counts?.byCategory?.promoVideos,
    banners: counts?.byCategory?.banners,
    pageAds: counts?.byCategory?.pageAds,
    courseCards: counts?.byCategory?.courseCards,
  };
}

export function assertStatusShape(res, label = 'status') {
  assert.ok(res && typeof res === 'object', `${label}: no response object (got ${JSON.stringify(res)})`);
  assert.equal(res.ok, true, `${label}: response.ok must be true`);
  const st = res.status;
  assert.ok(st && typeof st === 'object', `${label}: response.status missing`);
  assert.equal(st.supported, true, `${label}: status.supported must be true on a bilibili page`);
  assert.equal(typeof st.enabled, 'boolean', `${label}: status.enabled must be boolean`);
  const c = st.counts;
  assert.ok(c && typeof c === 'object', `${label}: status.counts missing`);
  for (const key of ['total', ...CATEGORIES]) {
    assert.equal(Number.isInteger(c[key] ?? c.byCategory?.[key]), true, `${label}: ${key} count must be an integer`);
    assert.ok((c[key] ?? c.byCategory?.[key]) >= 0, `${label}: ${key} count must be non-negative`);
  }
  for (const key of CATEGORIES) {
    assert.equal(typeof c.byCategory?.[key], 'number', `${label}: counts.byCategory.${key} missing/non-number`);
  }
  const sum = CATEGORIES.reduce((n, k) => n + c.byCategory[k], 0);
  assert.equal(c.total, sum, `${label}: counts.total (${c.total}) must equal the sum of byCategory (${sum})`);
  return st;
}

export function assertEnabledCounts(res, expected, label = 'status') {
  const st = assertStatusShape(res, label);
  assert.equal(st.enabled, true, `${label}: enabled must be true`);
  const flat = flattenCounts(st.counts);
  for (const [key, value] of Object.entries(expected)) {
    if (value === undefined) continue;
    assert.equal(flat[key], value, `${label}: expected ${key}=${value}, got ${flat[key]} (byCategory=${JSON.stringify(st.counts.byCategory)})`);
  }
  return st;
}

export function assertDisabledCounts(res, label = 'status') {
  const st = assertStatusShape(res, label);
  assert.equal(st.enabled, false, `${label}: enabled must be false`);
  assert.equal(st.counts.total, 0, `${label}: total must be zero when master switch is off`);
  for (const key of CATEGORIES) assert.equal(st.counts.byCategory[key], 0, `${label}: ${key} must be zero when master switch is off`);
  return st;
}

export async function waitForEnabledCounts(browser, tabId, expected, { timeout = 3000, label = 'counts' } = {}) {
  const response = await pollUntil(
    async () => {
      let res;
      try {
        res = await browser.status(tabId);
      } catch {
        return false;
      }
      try {
        assertEnabledCounts(res, expected, label);
        return res;
      } catch {
        return false;
      }
    },
    { timeout, label: `${label} ${JSON.stringify(expected)}` }
  );
  return response;
}

export async function waitForDisabledCounts(browser, tabId, { timeout = 3000, label = 'disabled counts' } = {}) {
  return pollUntil(
    async () => {
      try {
        const res = await browser.status(tabId);
        assertDisabledCounts(res, label);
        return res;
      } catch {
        return false;
      }
    },
    { timeout, label }
  );
}

export async function waitForEnabled(browser, tabId, { timeout = 3000 } = {}) {
  return pollUntil(
    async () => {
      try {
        const res = await browser.status(tabId);
        return res?.status?.enabled === true ? res : false;
      } catch {
        return false;
      }
    },
    { timeout, label: 'enabled=true' }
  );
}

export function assertPageClean(page, label = 'page') {
  assert.deepEqual(page.errors.map((e) => String(e?.stack ?? e)), [], `${label}: uncaught jsdom errors`);
  assert.deepEqual(page.consoleErrors, [], `${label}: console.error output`);
}
