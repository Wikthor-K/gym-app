import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../src/store.js';
import { fresh, doSession, START } from './helpers.js';

function fakeStorage() { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m }; }

test('save, load and backup round-trip without loss', () => {
  const d = doSession(fresh(), { date: START });
  const st = fakeStorage();
  assert.equal(S.load(st), null);
  S.save(st, d);
  assert.deepEqual(S.load(st), d);
  assert.deepEqual(S.parse(S.backupText(d)), d);
});

test('parse rejects broken, foreign and newer data with one sentence', () => {
  assert.throws(() => S.parse('{not json'), /Not valid JSON\./);
  assert.throws(() => S.parse('[1,2]'), /not tracker data/);
  assert.throws(() => S.parse('{"hello":1}'), /no format number/);
  assert.throws(() => S.parse('{"format":99,"program":{"sessions":[]},"sessions":[],"state":{"round":1}}'), /newer app/);
  assert.throws(() => S.parse('{"format":1,"sessions":[],"state":{"round":1}}'), /program is missing/);
});

test('migrate fills optional fields that older data may lack', () => {
  const d = fresh();
  const raw = JSON.parse(S.serialize(d));
  delete raw.bodyweight; delete raw.sleep; delete raw.active; delete raw.state.asked;
  const m = S.migrate(raw);
  assert.deepEqual(m.bodyweight, []);
  assert.deepEqual(m.sleep, []);
  assert.equal(m.active, null);
  assert.deepEqual(m.state.asked, {});
});
