import fs from 'node:fs';
let p='selftest/probe-autofill.mjs'; let t=fs.readFileSync(p,'utf8');
t=t.replace("  await page.waitForTimeout(waitMs);", "  if (args.includes('--manual')) {\n    await page.evaluate(() => { const a=document.querySelector('#layout-grid > .load-more-anchor'); a.style.position='relative'; a.style.transform='translateY(-600px)'; window.dispatchEvent(new Event('scroll')); });\n    await page.waitForTimeout(400);\n    console.log('after manual anchor-into-view+scroll:', JSON.stringify(await page.evaluate(() => ({visible: window.__qaFeed.visibleCardCount(), batches: window.__qaFeed.batches, anchor: window.__qaFeed.anchorInfo(), scrollY: window.scrollY}))));\n  }\n  await page.waitForTimeout(waitMs);");
fs.writeFileSync(p,t);
