#!/usr/bin/env node
// Prints the acceptance test inventory (file + test name) without running them.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dirs = ['unit', 'e2e', 'selftest'];
let total = 0;
for (const dir of dirs) {
  const d = path.join(here, dir);
  if (!fs.existsSync(d)) continue;
  const files = fs.readdirSync(d).filter((f) => f.endsWith('.test.mjs')).sort();
  for (const file of files) {
    const text = fs.readFileSync(path.join(d, file), 'utf8');
    const names = [...text.matchAll(/^\s*test\(\s*(['"`])(.+?)\1/gm)].map((m) => m[2]);
    console.log(`\n${dir}/${file}  (${names.length} tests)`);
    for (const n of names) console.log(`  - ${n}`);
    total += names.length;
    if (dir === 'unit' && file === 'deliverables.test.mjs') {
      console.log('  NOTE: README / QA report / dist zip checks are skipped until those lead-owned files exist.');
    }
  }
}
console.log(`\nTotal listed declarations: ${total} (parameterized test declarations inside loops expand at runtime; use npm test for the actual executed count).`);
