// Optional live, read-only diagnostic for the Bilibili homepage layout.
// NOT part of the deterministic acceptance suite. It opens the public homepage
// in Edge headless (no login, no writes) and reports the hydrated container
// structure + computed grid/margin/top values at several viewport widths.
// Usage: node selftest/live-home-probe.mjs [--extension] [--width 1280]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EDGE_PATH, ARTIFACT_DIR } from '../helpers/e2e-harness.mjs';

const args = process.argv.slice(2);
const useExtension = args.includes('--extension');
const widthArg = args.indexOf('--width');
const widths = widthArg >= 0 ? [Number(args[widthArg + 1])] : [1280, 1366, 1440, 1600];

const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'biliclean-live-probe-'));
const launchArgs = ['--no-first-run', '--no-default-browser-check', '--window-size=1500,1000', '--disable-background-networking'];
if (useExtension) {
  const ext = path.resolve(new URL('../../extension/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
  launchArgs.push(`--disable-extensions-except=${ext}`, `--load-extension=${ext}`);
}
const context = await chromium.launchPersistentContext(userDataDir, {
  executablePath: EDGE_PATH,
  headless: true,
  viewport: { width: widths[0], height: 800 },
  locale: 'zh-CN',
  args: launchArgs,
});
try {
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded', timeout: 45000 });
  for (const w of widths) {
    await page.setViewportSize({ width: w, height: 800 });
    await page.waitForTimeout(2600);
    const report = await page.evaluate(() => {
      const c = document.querySelector('.recommended-container_floor-aside .container.is-version8');
      if (!c) return { error: 'container not found', title: document.title, url: location.href };
      const cs = getComputedStyle(c);
      const kids = [...c.children].map((el) => {
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const inner = el.querySelector('.bili-video-card');
        return {
          tag: el.tagName,
          cls: String(el.className).slice(0, 80),
          display: s.display,
          marginTop: s.marginTop,
          top: Math.round(r.top),
          left: Math.round(r.left),
          w: Math.round(r.width),
          h: Math.round(r.height),
          hiddenAttr: el.hasAttribute('data-biliclean-hidden'),
          innerCard: inner ? String(inner.className).slice(0, 40) : null,
        };
      });
      return {
        title: document.title,
        url: location.href,
        viewport: { w: innerWidth, h: innerHeight },
        container: {
          scrollWidth: c.scrollWidth, clientWidth: c.clientWidth,
          cols: cs.gridTemplateColumns, gap: cs.columnGap, rowGap: cs.rowGap, display: cs.display,
          attrs: [...c.attributes].map((a) => a.name).filter((n) => n.includes('biliclean')),
        },
        kids,
        overflowX: document.documentElement.scrollWidth - innerWidth,
      };
    });
    console.log(`\n===== width ${w} =====`);
    console.log(JSON.stringify(report, null, 1));
    await page.screenshot({ path: path.join(ARTIFACT_DIR, `live-${useExtension ? 'ext' : 'plain'}-${w}.png`), fullPage: false });
  }
  fs.writeFileSync(path.join(ARTIFACT_DIR, `live-${useExtension ? 'ext' : 'plain'}-home.html`), await page.content());
} catch (e) {
  console.error('live probe failed:', e.message);
  process.exitCode = 1;
} finally {
  await context.close();
  try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
}
