// The service worker's VERSION must match APP_VERSION, and every precached asset must exist.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_VERSION } from '../src/version.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const sw = readFileSync(join(root, 'sw.js'), 'utf8');

test('sw.js carries the same version as src/version.js', () => {
  const m = sw.match(/const VERSION = '([^']+)'/);
  assert.ok(m, 'VERSION constant missing in sw.js');
  assert.equal(m[1], APP_VERSION);
});

test('every precached asset exists', () => {
  const list = sw.match(/const ASSETS = \[([\s\S]*?)\];/)[1];
  const files = [...list.matchAll(/'([^']+)'/g)].map((x) => x[1]).filter((f) => f !== './');
  assert.ok(files.length > 5);
  for (const f of files) assert.ok(existsSync(join(root, f)), `${f} is missing`);
  for (const must of ['./index.html', './styles.css', './manifest.webmanifest', './src/app.js', './src/logic.js', './src/program.js', './icons/icon-180.png']) assert.ok(files.includes(must), must);
});
