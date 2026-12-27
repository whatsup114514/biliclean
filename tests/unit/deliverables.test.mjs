// Final-delivery checks (README requirements, QA report, distributable zip).
// These are skipped with a clear reason while the lead-owned deliverables
// (README.md, dist/*.zip) are not produced yet.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import AdmZip from 'adm-zip';
import { WORKSPACE, EXPECTED_VERSION, EXPECTED_ZIP_NAME } from '../helpers/extension-files.mjs';
import {
  launchBiliClean,
  installFixtureRoutes,
  getServiceWorker,
  waitForCounts,
} from '../helpers/e2e-harness.mjs';

const README = path.join(WORKSPACE, 'README.md');
const QA_REPORT = path.join(WORKSPACE, 'docs', 'QA-REPORT.md');
const DIST_DIR = path.join(WORKSPACE, 'dist');

function zipFiles() {
  if (!fs.existsSync(DIST_DIR)) return [];
  return fs
    .readdirSync(DIST_DIR)
    .filter((f) => f.toLowerCase().endsWith('.zip'))
    .map((f) => path.join(DIST_DIR, f));
}

test('README covers installation, usage, scope/limitations, privacy and test instructions', { skip: fs.existsSync(README) ? false : 'README.md not delivered yet' }, () => {
  const text = fs.readFileSync(README, 'utf8');
  assert.ok(text.length > 400, 'README is substantial');
  assert.match(text, /chrome:\/\/extensions/i, 'install: chrome://extensions');
  assert.match(text, /开发者模式/, 'install: developer mode');
  assert.match(text, /加载已解压的扩展程序/, 'install: load unpacked');
  assert.match(text, /BiliClean/, 'brand');
  assert.match(text, /哔哩净化/, 'Chinese brand');
  assert.match(text, /使用|功能/, 'usage section');
  assert.match(text, /隐私|权限|不上传|不收集/i, 'privacy section');
  assert.match(text, /限制|范围|已知|不支持|不会/, 'scope / known limitations section');
  assert.match(text, /测试|test/i, 'development/testing instructions');
  assert.ok(/(npm\s+(run\s+)?test|node\s+--test|tests\/)/i.test(text), 'README says how to run the tests');
  assert.match(text, /zip|解压|dist/i, 'mentions the packaged zip');
  assert.match(text, /Manifest V3|MV3/i, 'mentions MV3');
});

test('QA report and implementation notes exist with the required sections', { skip: fs.existsSync(QA_REPORT) ? false : 'docs/QA-REPORT.md not written yet' }, () => {
  const report = fs.readFileSync(QA_REPORT, 'utf8');
  for (const word of [/环境/, /命令/, /通过/, /失败|缺陷/, /残余风险|风险/]) assert.match(report, word, `QA report contains ${word}`);
  assert.match(report, /2026/, 'QA report is dated');
  const impl = path.join(WORKSPACE, 'docs', 'IMPLEMENTATION.md');
  if (fs.existsSync(impl)) assert.ok(fs.statSync(impl).size > 200, 'IMPLEMENTATION.md non-trivial');
});

const expectedZip = path.join(DIST_DIR, EXPECTED_ZIP_NAME);

test('delivery zip exists and contains a complete MV3 extension', { skip: fs.existsSync(expectedZip) ? false : `dist/${EXPECTED_ZIP_NAME} not delivered yet` }, () => {
  const zip = new AdmZip(expectedZip);
  const entries = zip.getEntries();
  const names = new Set(entries.map((e) => e.entryName.replace(/\\/g, '/')));
  const manifestEntry = entries
    .map((e) => ({ e, name: e.entryName.replace(/\\/g, '/') }))
    .filter(({ e, name }) => !e.isDirectory && /(^|\/)manifest\.json$/.test(name) && name.split('/').length <= 2)
    .sort((a, b) => a.name.length - b.name.length)[0];
  assert.ok(manifestEntry, 'zip contains manifest.json at root or one top-level folder');
  const prefix = manifestEntry.name.slice(0, -'manifest.json'.length);
  const manifest = JSON.parse(manifestEntry.e.getData().toString('utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.version, EXPECTED_VERSION);
  assert.match(manifest.name, /BiliClean/);

  const referenced = [manifest.action.default_popup, manifest.background.service_worker];
  for (const icon of Object.values(manifest.icons ?? {})) referenced.push(icon);
  for (const icon of Object.values(manifest.action.default_icon ?? {})) referenced.push(icon);
  for (const entry of manifest.content_scripts ?? []) referenced.push(...(entry.js ?? []), ...(entry.css ?? []));
  for (const ref of referenced) {
    const zipPath = prefix + ref.split('/').map(encodeURIComponent).join('/');
    if (names.has(prefix + ref)) continue;
    // Try exact raw path if percent-encoding changed the name.
    assert.ok(names.has(prefix + ref), `zip is missing manifest-referenced file: ${prefix + ref}`);
  }
  for (const required of ['popup/popup.html', 'popup/popup.js', 'popup/popup.css', 'icons/icon128.png']) {
    assert.ok(names.has(prefix + required), `zip contains ${required}`);
  }
  assert.equal(names.has(prefix + 'manifest.json'), true);
  assert.ok(entries.every((e) => e.header.size < 4 * 1024 * 1024), 'no unexpectedly huge blob in zip');
});

test('extracted zip is directly loadable in Edge and filters the home fixture', { skip: fs.existsSync(expectedZip) ? false : `dist/${EXPECTED_ZIP_NAME} not delivered yet`, timeout: 60000 }, async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'biliclean-zip-'));
  const zip = new AdmZip(expectedZip);
  let launch = null;
  try {
    zip.extractAllTo(temp, true);
    // find extracted manifest (root or one top-level dir)
    let root = temp;
    if (!fs.existsSync(path.join(root, 'manifest.json'))) {
      const candidates = fs
        .readdirSync(temp, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => path.join(temp, d.name))
        .filter((d) => fs.existsSync(path.join(d, 'manifest.json')));
      assert.equal(candidates.length, 1, 'zip extracts to a single loadable extension folder');
      root = candidates[0];
    }
    launch = await launchBiliClean({ extensionDir: root });
    await installFixtureRoutes(launch.context);
    const sw = await getServiceWorker(launch.context);
    const page = launch.context.pages()[0] ?? (await launch.context.newPage());
    await page.goto('https://www.bilibili.com/', { waitUntil: 'load' });
    await waitForCounts(sw, page, { total: 5, promoVideos: 2, banners: 3 }, { timeout: 8000 });
    const bannerDisplay = await page.evaluate(() => getComputedStyle(document.querySelector('.bili-header__banner')).display);
    assert.equal(bannerDisplay, 'none');
  } finally {
    try {
      if (launch) await launch.close();
    } catch {}
    try {
      fs.rmSync(temp, { recursive: true, force: true });
    } catch {}
  }
});
