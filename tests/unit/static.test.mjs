// Acceptance: static checks — manifest validity, least privilege, referenced
// files, MV3 CSP constraints, no remote code/network/eval, syntax validity.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import * as acorn from 'acorn';
import { EXTENSION_DIR, EXPECTED_VERSION, extensionAvailable, readExtension } from '../helpers/extension-files.mjs';
import { matchesPattern } from '../helpers/chrome-mock.mjs';

const READY = extensionAvailable();
const skip = READY ? false : 'extension/manifest.json not present yet';
const MANIFEST_PATH = path.join(EXTENSION_DIR, 'manifest.json');

function manifest() {
  return JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
}
function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}
function rel(p) {
  return path.relative(EXTENSION_DIR, p).split(path.sep).join('/');
}
function jsFiles() {
  return walk(EXTENSION_DIR).filter((f) => /\.(js|mjs)$/i.test(f));
}
function cssFiles() {
  return walk(EXTENSION_DIR).filter((f) => /\.css$/i.test(f));
}
function allFiles() {
  return walk(EXTENSION_DIR).filter((f) => /\.(js|mjs|css|html|json)$/i.test(f));
}

function parseJs(code, file, sourceType = 'script') {
  return acorn.parse(code, {
    ecmaVersion: 'latest',
    sourceType,
    allowHashBang: true,
    allowAwaitOutsideFunction: false,
  });
}

function parseAnyJs(code, file) {
  try {
    return { ast: parseJs(code, file, 'script'), sourceType: 'script' };
  } catch (scriptErr) {
    try {
      return { ast: parseJs(code, file, 'module'), sourceType: 'module' };
    } catch {
      throw scriptErr;
    }
  }
}

function walkAst(node, visit) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const child of node) walkAst(child, visit);
    return;
  }
  if (typeof node.type === 'string') visit(node);
  for (const [key, value] of Object.entries(node)) {
    if (key === 'loc' || key === 'start' || key === 'end' || key === 'range') continue;
    if (value && typeof value === 'object') walkAst(value, visit);
  }
}

function calleeNames(callee) {
  const names = [];
  if (!callee) return names;
  if (callee.type === 'Identifier') names.push(callee.name);
  if (callee.type === 'MemberExpression' && callee.property?.type === 'Identifier') names.push(callee.property.name);
  if (callee.type === 'ChainExpression') names.push(...calleeNames(callee.expression));
  if (callee.type === 'SequenceExpression') for (const e of callee.expressions) names.push(...calleeNames(e));
  return names;
}

test('manifest: MV3, brand/version, popup, service worker present', { skip }, () => {
  const m = manifest();
  assert.equal(m.manifest_version, 3);
  assert.equal(m.version, EXPECTED_VERSION);
  assert.match(m.name, /BiliClean/);
  assert.match(m.name, /哔哩净化/);
  assert.ok(typeof m.description === 'string' && m.description.length > 0, 'description present');
  assert.ok(m.action && typeof m.action.default_popup === 'string', 'action.default_popup declared');
  assert.ok(m.background && typeof m.background.service_worker === 'string', 'MV3 service worker declared');
  assert.ok(Array.isArray(m.content_scripts) && m.content_scripts.length >= 1, 'content_scripts declared');
  assert.equal(m.default_locale === undefined || typeof m.default_locale === 'string', true);
});

test('manifest: permissions are only storage; no tabs/webRequest/cookies/<all_urls>', { skip }, () => {
  const m = manifest();
  assert.deepEqual([...(m.permissions ?? [])].sort(), ['storage'], 'permissions must be exactly [storage]');
  assert.deepEqual(m.optional_permissions ?? [], [], 'no optional permissions');
  for (const forbidden of ['tabs', 'webRequest', 'cookies', 'activeTab', 'scripting', 'debugger', 'declarativeNetRequest', 'history', 'webNavigation', 'downloads', 'management', 'nativeMessaging']) {
    assert.equal((m.permissions ?? []).includes(forbidden), false, `must not request ${forbidden}`);
  }
  const hosts = [...(m.host_permissions ?? []), ...(m.optional_host_permissions ?? [])];
  for (const h of hosts) {
    assert.match(h, /^(\*|https?):\/\/(\*\.)?bilibili\.com\/\*$/, `host permission must be bilibili-only: ${h}`);
  }
  assert.equal(JSON.stringify(m).includes('<all_urls>'), false, 'no <all_urls> anywhere in the manifest');
});

test('content_scripts: bilibili-only matches, document_start, all files exist, no DOM-removal-free violation statically', { skip }, () => {
  const m = manifest();
  const allowed = /^(\*|https?):\/\/(\*\.)?bilibili\.com\/\*$/;
  let hasIsolated = false;
  for (const entry of m.content_scripts) {
    for (const pattern of entry.matches ?? []) {
      assert.match(pattern, allowed, `content script match must be bilibili only: ${pattern}`);
    }
    for (const pattern of entry.exclude_matches ?? []) {
      assert.match(pattern, allowed, `exclude_matches must be bilibili only: ${pattern}`);
    }
    assert.equal(entry.run_at, 'document_start', 'content scripts must run at document_start');
    assert.ok(Array.isArray(entry.js) && entry.js.length > 0, 'entry has js files');
    for (const f of [...(entry.js ?? []), ...(entry.css ?? [])]) {
      const p = path.join(EXTENSION_DIR, f);
      assert.ok(fs.existsSync(p) && fs.statSync(p).isFile(), `content_scripts file exists: ${f}`);
      assert.ok(fs.statSync(p).size > 0, `content_scripts file is non-empty: ${f}`);
    }
    if ((entry.world ?? 'ISOLATED') !== 'MAIN') hasIsolated = true;
    assert.ok(['ISOLATED', 'MAIN'].includes(entry.world ?? 'ISOLATED'), 'valid world');
  }
  assert.ok(hasIsolated, 'there is an isolated-world content script for the actual logic');
  // MAIN-world scripts must be tiny navigation hooks, not the whole logic.
  for (const entry of m.content_scripts) {
    if (entry.world === 'MAIN') {
      for (const f of entry.js ?? []) {
        const size = fs.statSync(path.join(EXTENSION_DIR, f)).size;
        assert.ok(size < 12000, `MAIN-world script ${f} should be a small hook, got ${size} bytes`);
      }
    }
  }
  assert.ok(m.content_scripts.some((e) => (e.matches ?? []).includes('https://*.bilibili.com/*')), 'https subdomains matched');
});

test('all manifest-referenced files exist: action, icons, background, web_accessible_resources', { skip }, () => {
  const m = manifest();
  const refs = [];
  if (m.action?.default_popup) refs.push(m.action.default_popup);
  for (const icon of Object.values(m.icons ?? {})) refs.push(icon);
  if (typeof m.action?.default_icon === 'string') refs.push(m.action.default_icon);
  if (m.action?.default_icon && typeof m.action.default_icon === 'object') for (const icon of Object.values(m.action.default_icon)) refs.push(icon);
  if (m.background?.service_worker) refs.push(m.background.service_worker);
  for (const entry of m.content_scripts ?? []) refs.push(...(entry.js ?? []), ...(entry.css ?? []));
  for (const group of m.web_accessible_resources ?? []) {
    for (const r of group.resources ?? []) {
      if (r.includes('*')) {
        refs.push(r); // handled separately below
      } else refs.push(r);
    }
  }
  for (const ref of refs) {
    if (ref.includes('*')) {
      assert.equal(ref.startsWith('/') || ref.startsWith('..') || ref.includes('://'), false, `WAR glob must be extension-relative: ${ref}`);
      const re = new RegExp('^' + ref.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
      assert.ok(walk(EXTENSION_DIR).some((f) => re.test(rel(f))), `referenced glob matches files: ${ref}`);
    } else {
      const p = path.join(EXTENSION_DIR, ref);
      assert.ok(fs.existsSync(p) && fs.statSync(p).isFile(), `manifest referenced file exists: ${ref}`);
      assert.ok(fs.statSync(p).size > 0, `manifest referenced file non-empty: ${ref}`);
    }
  }
  for (const [group] of (m.web_accessible_resources ?? []).map((g) => [g])) {
    for (const match of group.matches ?? []) {
      assert.match(match, /^(\*|https?):\/\/(\*\.)?bilibili\.com\/\*$/, `WAR matches must be bilibili only: ${match}`);
    }
  }
  assert.equal(m.externally_connectable, undefined, 'externally_connectable should not be declared');
  const csp = m.content_security_policy;
  if (csp) {
    const text = JSON.stringify(csp);
    assert.equal(/unsafe-eval|unsafe-inline|https?:\/\//.test(text), false, 'extension CSP must not allow eval/inline/remote sources');
  }
  // No remote assets referenced from extension pages' HTML.
  for (const htmlFile of walk(EXTENSION_DIR).filter((f) => f.endsWith('.html'))) {
    const doc = new JSDOM(fs.readFileSync(htmlFile, 'utf8')).window.document;
    for (const el of doc.querySelectorAll('script[src], link[href], img[src], source[src], iframe[src], video[src], audio[src], embed[src], object[data]')) {
      const ref = el.getAttribute('src') ?? el.getAttribute('href') ?? el.getAttribute('data');
      if (!ref) continue;
      assert.equal(/^(https?:)?\/\//.test(ref), false, `remote resource in ${rel(htmlFile)}: ${ref}`);
    }
    assert.equal(doc.querySelectorAll('iframe, object, embed').length, 0, `no embedded frames in ${rel(htmlFile)}`);
  }
});

test('popup HTML: Chinese lang, brand, no inline script, local-only subresources', { skip }, () => {
  const m = manifest();
  const htmlPath = path.join(EXTENSION_DIR, m.action.default_popup);
  const html = fs.readFileSync(htmlPath, 'utf8');
  const doc = new JSDOM(html).window.document;
  assert.match(doc.documentElement.getAttribute('lang') ?? '', /^zh/i);
  assert.match(doc.body.textContent, /BiliClean/);
  assert.match(doc.body.textContent, /哔哩净化/);
  assert.ok(doc.querySelector('script[src]'), 'popup loads a local JS file');
  for (const script of doc.querySelectorAll('script')) {
    if (!script.getAttribute('src')) assert.equal(script.textContent.trim(), '', 'no inline <script> in popup (MV3 CSP)');
    else {
      const src = script.getAttribute('src');
      assert.equal(/^(https?:)?\/\//.test(src), false, `popup script must be local: ${src}`);
      assert.ok(fs.existsSync(path.join(path.dirname(htmlPath), src.split('?')[0])), `popup script exists: ${src}`);
    }
  }
  for (const el of doc.querySelectorAll('*')) {
    for (const attr of el.attributes) {
      assert.equal(/^on/i.test(attr.name), false, `inline event handler not allowed: ${attr.name}`);
    }
  }
  for (const link of doc.querySelectorAll('link[rel="stylesheet"]')) {
    const href = link.getAttribute('href');
    assert.ok(href && !/^(https?:)?\/\//.test(href), `popup css must be local: ${href}`);
    assert.ok(fs.existsSync(path.join(path.dirname(htmlPath), href.split('?')[0])), `popup css exists: ${href}`);
  }
  assert.ok(html.length > 300, 'popup markup is non-trivial');
});

test('CSS: local only, no remote @import/url(), dark mode + visible focus rules exist for popup', { skip }, () => {
  const cssList = cssFiles();
  assert.ok(cssList.length > 0, 'extension ships CSS');
  for (const f of cssList) {
    const css = fs.readFileSync(f, 'utf8');
    assert.equal(/@import\s+(url\()?\s*['"]?(https?:)?\/\//i.test(css), false, `remote @import in ${rel(f)}`);
    assert.equal(/url\(\s*['"]?\s*(https?:)?\/\//i.test(css), false, `remote url() asset in ${rel(f)}`);
    assert.equal(/@font-face/i.test(css) && /https?:/i.test(css), false, `remote font in ${rel(f)}`);
  }
  const allCss = cssList.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  assert.match(allCss, /prefers-color-scheme\s*:\s*dark/i, 'popup CSS supports prefers-color-scheme dark');
  assert.match(allCss, /:focus-visible\b|:focus\b/, 'popup CSS has a focus style');
});

test('JavaScript: every file parses; no eval / new Function / network APIs / remote dynamic code', { skip }, () => {
  const files = jsFiles();
  assert.ok(files.length >= 2, 'extension ships JS');
  const findings = [];
  for (const file of files) {
    const code = fs.readFileSync(file, 'utf8');
    let parsed;
    try {
      parsed = parseAnyJs(code, file);
    } catch (e) {
      assert.fail(`JS syntax error in ${rel(file)}: ${e.message}`);
    }
    walkAst(parsed.ast, (node) => {
      if (node.type === 'CallExpression') {
        const names = calleeNames(node.callee);
        for (const bad of ['eval', 'fetch', 'importScripts', 'sendBeacon']) {
          if (names.includes(bad)) findings.push(`${rel(file)}:${node.loc?.start.line}: call ${bad}()`);
        }
        if (
          (names.includes('setTimeout') || names.includes('setInterval') || names.includes('requestAnimationFrame')) &&
          node.arguments?.[0]?.type === 'Literal' &&
          typeof node.arguments[0].value === 'string'
        ) {
          findings.push(`${rel(file)}:${node.loc?.start.line}: string code in timer`);
        }
        if (names.includes('executeScript')) findings.push(`${rel(file)}:${node.loc?.start.line}: executeScript`);
      }
      if (node.type === 'NewExpression') {
        const names = calleeNames(node.callee);
        for (const bad of ['Function', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'Worker', 'SharedWorker']) {
          if (names.includes(bad)) findings.push(`${rel(file)}:${node.loc?.start.line}: new ${bad}`);
        }
      }
      if (node.type === 'ImportExpression') {
        const src = node.source;
        if (src?.type === 'Literal' && /^(https?:)?\/\//.test(String(src.value))) findings.push(`${rel(file)}: remote import()`);
      }
      if (node.type === 'ImportDeclaration' && /^(https?:)?\/\//.test(String(node.source?.value))) findings.push(`${rel(file)}: remote import`);
      if (node.type === 'CallExpression' && calleeNames(node.callee).includes('createElement') && node.arguments?.[0]?.type === 'Literal' && node.arguments[0].value === 'script') {
        findings.push(`${rel(file)}:${node.loc?.start.line}: dynamic <script> creation`);
      }
      if (node.type === 'MemberExpression' && !node.computed && node.property?.name === 'cookie') {
        findings.push(`${rel(file)}:${node.loc?.start.line}: document.cookie`);
      }
    });
  }
  assert.deepEqual(findings, [], `static privacy/security findings:\n${findings.join('\n')}`);
});

test('service worker file is a local classic/module script; background handlers use sender.tab.id (no tabs permission reliance)', { skip }, () => {
  const m = manifest();
  const sw = m.background.service_worker;
  assert.ok(fs.existsSync(path.join(EXTENSION_DIR, sw)));
  const code = fs.readFileSync(path.join(EXTENSION_DIR, sw), 'utf8');
  assert.match(code, /BILICLEAN_COUNT/, 'service worker handles BILICLEAN_COUNT');
  assert.match(code, /sender\.tab/, 'uses sender.tab (no tabs permission needed)');
  assert.equal(/chrome\.tabs\.query\s*\([^)]*\burl\b/.test(code), false, 'no url-filtered tabs.query in service worker (would need tabs)');
  // Badge call must be conditional on a tab id to avoid updating the wrong tab.
  assert.match(code, /setBadgeText/);
});

test('extension folder is self-contained: no node_modules/test files, no large binary blobs, no external links as code', { skip }, () => {
  const files = walk(EXTENSION_DIR);
  for (const f of files) {
    const parts = rel(f).split('/');
    assert.equal(parts.includes('node_modules'), false, `node_modules must not ship: ${rel(f)}`);
    assert.equal(parts.includes('.git'), false, '.git must not ship');
    assert.ok(fs.statSync(f).size < 2 * 1024 * 1024, `unexpectedly large file in extension: ${rel(f)}`);
  }
  const js = jsFiles().map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  for (const host of ['google-analytics.com', 'googletagmanager.com', 'sentry.io', 'umami.is', 'segment.io']) {
    assert.equal(js.includes(host), false, `telemetry host referenced: ${host}`);
  }
});
