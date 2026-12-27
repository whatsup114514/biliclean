#!/usr/bin/env node
// Runs the complete black-box acceptance suite (unit/jsdom + real Edge E2E)
// and writes TAP logs under tests/artifacts/.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extensionAvailable, EXTENSION_DIR } from './helpers/extension-files.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const artifacts = path.join(here, 'artifacts');
fs.mkdirSync(artifacts, { recursive: true });

if (!extensionAvailable()) {
  console.error(`BiliClean extension is not present at ${EXTENSION_DIR}; cannot run acceptance tests.`);
  console.error('Run the harness self-test instead: npm run test:selftest');
  process.exit(2);
}

const suites = [
  { id: 'unit', label: 'unit — static + fixture sanity + jsdom (content/popup/SW) ', pattern: 'unit/*.test.mjs' },
  { id: 'e2e', label: 'e2e — Microsoft Edge headless, unpacked extension, real popup', pattern: 'e2e/*.test.mjs' },
];

const totals = { tests: 0, pass: 0, fail: 0, skipped: 0, cancelled: 0, todo: 0 };
let exitCode = 0;

for (const suite of suites) {
  process.stdout.write(`\n===== ${suite.label} =====\n`);
  const res = spawnSync(
    process.execPath,
    ['--test', '--test-concurrency=1', '--test-reporter=tap', suite.pattern],
    { cwd: here, encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 }
  );
  const out = res.stdout ?? '';
  const err = res.stderr ?? '';
  process.stdout.write(out);
  if (err) process.stderr.write(err);
  fs.writeFileSync(path.join(artifacts, `last-run-${suite.id}.tap`), out + (err ? '\n--- stderr ---\n' + err : ''));
  for (const key of ['tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo']) {
    const m = new RegExp(`^# ${key} (\\d+)\\s*$`, 'm').exec(out);
    if (m) totals[key] += Number(m[1]);
  }
  if (res.status !== 0) {
    exitCode = res.status ?? 1;
    process.stderr.write(`\n[FAIL] ${suite.id} suite exited with ${res.status}\n`);
  }
  if (res.error) process.stderr.write(String(res.error) + '\n');
}

process.stdout.write(
  `\n===== QA acceptance summary =====\n` +
    `tests=${totals.tests} pass=${totals.pass} fail=${totals.fail} skipped=${totals.skipped} cancelled=${totals.cancelled} todo=${totals.todo}\n` +
    `TAP logs: tests/artifacts/last-run-unit.tap, tests/artifacts/last-run-e2e.tap\n`
);
if (exitCode !== 0 || totals.fail > 0) {
  process.stderr.write('\nQA acceptance: FAILURES PRESENT (see TAP logs above)\n');
  process.exit(exitCode || 1);
}
process.stdout.write('\nQA acceptance: all executed tests passed' + (totals.skipped ? ` (${totals.skipped} skipped — see reasons in TAP output)` : '') + '.\n');
