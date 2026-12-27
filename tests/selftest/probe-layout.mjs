// Manual probe: run a layout fixture against the known-bad v1.0.0 baseline and
// against the current extension, at requested widths. Not part of npm test.
// Usage: node selftest/probe-layout.mjs [--old] [--new] [--width 1280] [--fixture layout-4col]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import AdmZip from 'adm-zip';
import { launchBiliClean, installFixtureRoutes, getServiceWorker, waitForPageStatus } from '../helpers/e2e-harness.mjs';
import { measureLayout, analyzeAlignedLayout, describeLayoutAnalysis } from '../helpers/layout.mjs';

const args = process.argv.slice(2);
const which = args.includes('--old') && args.includes('--new') ? ['old', 'new'] : args.includes('--old') ? ['old'] : ['new'];
const wi = args.indexOf('--width');
const width = wi >= 0 ? Number(args[wi + 1]) : 1280;
const fi = args.indexOf('--fixture');
const fixture = fi >= 0 ? args[fi + 1] : width >= 1400 ? 'layout-5col' : 'layout-4col';
const columns = width >= 1400 ? 5 : 4;

for (const kind of which) {
  let temp = null;
  let launch = null;
  try {
    let extensionDir;
    if (kind === 'old') {
      temp = fs.mkdtempSync(path.join(os.tmpdir(), 'biliclean-old-'));
      new AdmZip(path.resolve('fixtures/baselines/BiliClean-v1.0.0.zip')).extractAllTo(temp, true);
      extensionDir = temp;
    }
    launch = await launchBiliClean({ extensionDir });
    await installFixtureRoutes(launch.context);
    const sw = await getServiceWorker(launch.context);
    const page = launch.context.pages()[0] ?? (await launch.context.newPage());
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`https://www.bilibili.com/qa-${fixture}.html`, { waitUntil: 'load' });
    const st = await waitForPageStatus(sw, page, (f) => f.total >= 0, { timeout: 8000 });
    await page.waitForTimeout(400);
    const m = await measureLayout(page);
    const a = analyzeAlignedLayout(m, columns);
    console.log(`\n[${kind}] ${fixture} @${width}: counts=${JSON.stringify(st.flat)} feedFixed=${m.grid.feedFixedAttr} attrsHidden=${m.children.filter((c) => c.display === 'none').map((c) => c.qaCard).join(',')}`);
    console.log(a.issues.length ? 'ISSUES:\n  ' + a.issues.join('\n  ') : 'ALIGNED OK');
    console.log(describeLayoutAnalysis(a));
    for (const c of m.children) console.log(' ', (c.qaCard || '').padEnd(16), c.cls.split(' ')[0].padEnd(20), 'vis=' + (c.visible ? '1' : '0'), 'top=' + String(c.top).padStart(7), 'left=' + String(c.left).padStart(6), 'w=' + c.width, 'h=' + c.height, 'mt=' + c.marginTop, 'disp=' + c.display);
  } catch (e) {
    console.error(`[${kind}] probe failed:`, e.stack ?? e.message);
  } finally {
    if (launch) await launch.close();
    if (temp) try { fs.rmSync(temp, { recursive: true, force: true }); } catch {}
  }
}
