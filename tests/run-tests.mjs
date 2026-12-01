// RIGA 2.0 — tests/run-tests.mjs
// Node test runner (nhom E). Khong can trinh duyet, khong can three that.
//   node tests/run-tests.mjs
// In tung test PASS/FAIL/SKIP + tong "N passed, M failed, K skipped".
// Exit code 1 khi co bat ky FAIL nao; 0 khi chi co PASS/SKIP.
// Module nao chua co file js/riga2/NN-*.js thi SKIP (khong crash).
// Xem tests/26-tests.js de biet danh sach test case day du.

import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { HARNESS_VERSION, MODULE_SPECS, runAllTests } from './26-tests.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RIGA2_DIR = path.resolve(HERE, '..', 'js', 'riga2');

async function findModuleFile(num) {
  let entries;
  try {
    entries = await readdir(RIGA2_DIR);
  } catch {
    return null; // thu muc js/riga2 chua co / khong doc duoc -> SKIP het
  }
  const prefix = `${String(num).padStart(2, '0')}-`;
  const match = entries
    .filter((f) => f.startsWith(prefix) && (f.endsWith('.js') || f.endsWith('.mjs')))
    .sort()[0];
  return match ? path.join(RIGA2_DIR, match) : null;
}

async function resolve(num) {
  const file = await findModuleFile(num);
  if (!file) return null;
  // Dynamic import: neu module import 'three' (21, 24) ma Node khong co
  // three thi import() throw -> runAllTests ghi SKIP, khong crash.
  return import(pathToFileURL(file).href);
}

function printResult(r) {
  const tag = r.status === 'pass' ? 'PASS' : r.status === 'fail' ? 'FAIL' : 'SKIP';
  const detail = r.detail ? ` — ${r.detail}` : '';
  console.log(`${tag} ${r.spec}: ${r.name}${detail}`);
}

const { results, summary } = await runAllTests({
  resolve,
  onResult: printResult,
});

// Self-check cua runner bang node:assert/strict: tong phai khop so test da chay.
assert.equal(
  summary.total,
  summary.passed + summary.failed + summary.skipped,
  'tong so test khong khop passed+failed+skipped',
);
assert.equal(results.length, summary.total, 'so ket qua khong khop total');

console.log('');
console.log(`Harness 26 v${HARNESS_VERSION} — specs: ${MODULE_SPECS.length} module`);
console.log(`${summary.passed} passed, ${summary.failed} failed, ${summary.skipped} skipped (total ${summary.total})`);
if (summary.failed > 0) {
  console.log('FAILURES:');
  for (const r of results.filter((x) => x.status === 'fail')) {
    console.log(`  - ${r.spec}: ${r.name} — ${r.detail}`);
  }
  process.exit(1);
}
