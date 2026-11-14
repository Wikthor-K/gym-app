// Rendering smoke tests: the HTML builders run in Node and must never leak undefined/NaN.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderHome, renderSession, renderFinish, renderMore, restText } from '../src/ui.js';
import { L, START, at, fresh, doRound, toRound } from './helpers.js';

const ui = (over = {}) => ({
  view: 'home', easy: null, short: null, confirmLate: false, editSlot: null, draft: null, draftKey: null,
  sleepOther: false, message: '', persist: null, updateReady: false, loadError: '', lastActiveKey: null, ...over,
});
function clean(html) {
  const m = html.match(/.{0,60}(undefined|NaN|\[object ).{0,60}/);
  assert.equal(m, null, m && m[0]);
  return html;
}

test('home renders for a fresh install, after a round, and with the late warning', () => {
  const d = fresh();
  const h = clean(renderHome(d, ui(), at(START, '20:30')));
  assert.ok(h.includes('Session A'));
  assert.ok(h.includes('data-action="start"'));
  assert.ok(h.includes('Fell asleep last night'));
  assert.ok(h.includes('No sessions yet'));
  const r = doRound(d, START);
  const h2 = clean(renderHome(r, ui(), at(L.addDays(START, 5), '20:30')));
  assert.ok(h2.includes('Round 2'));
  assert.ok(h2.includes('id="easy" checked'));
  assert.ok(h2.includes('Last session: C, yesterday'));
  const late = clean(renderHome(r, ui({ confirmLate: true }), at(L.addDays(START, 5), '21:20')));
  assert.ok(late.includes('Train anyway'));
  assert.ok(late.includes('Not today'));
  const c = L.setNextSession(r, 'C');
  const hc = clean(renderHome(c, ui(), at(L.addDays(START, 6), '20:30')));
  assert.ok(hc.includes('id="short" checked'));
  const old = clean(renderHome(r, ui(), at(L.addDays(START, 30), '20:30')));
  assert.ok(old.includes('Backup due'));
  assert.ok(old.includes('Floor is two in seven days'));
});

test('session renders the editor for the next set, confirmed rows, the rest bar; finish and edit mode', () => {
  let d = L.startSession(doRound(fresh(), START), { sessionId: 'A', round: 2, now: at('2026-11-23', '21:02') });
  let s = clean(renderSession(d, ui(), at('2026-11-23', '21:10'), 0));
  assert.ok(s.includes('id="active-set"'));
  assert.ok(s.includes('id="kg-input"'));
  assert.ok(s.includes('>Confirm<'));
  assert.ok(s.includes('Bench press'));
  assert.ok(s.includes('Today: 4 × 5 @ 65'));
  assert.ok(s.includes('Last: 60 × 5, 5'));
  assert.ok(s.includes(L.fmtClock(8 * 60)));
  d = L.confirmSet(d, { ex: 'bench', n: 1, kg: 65, reps: 5 }, 90000, 90);
  s = clean(renderSession(d, ui(), at('2026-11-23', '21:12'), 1000));
  assert.ok(s.includes('Set 1 · 65 × 5'));
  assert.ok(s.includes('Rest 1:29'));
  assert.ok(s.includes('Pull-up, strict 1'));
  assert.ok(s.includes('Out by 22:00') === false);
  s = clean(renderSession(d, ui(), at('2026-11-23', '21:46'), 1000));
  assert.ok(s.includes('Out by 22:00'));
  const f = clean(renderFinish(d, ui(), at('2026-11-23', '21:40')));
  assert.ok(f.includes('Elbow ache today'));
  assert.equal(f.includes('Flexed arm'), false);
  // edit mode
  const done = L.finishSession(d, { now: at('2026-11-23', '21:45'), note: 'went ok' });
  const e = L.editLastSession(done);
  const eh = clean(renderSession(e, ui(), at('2026-11-24', '10:00'), 0));
  assert.ok(eh.includes('Editing'));
  assert.ok(eh.includes('Save changes'));
  assert.ok(eh.includes('Set 1 · 65 × 5'));
  const ef = clean(renderFinish(e, ui(), at('2026-11-24', '10:00')));
  assert.ok(ef.includes('>went ok<'));
  // draft values survive a re-render
  const drafted = clean(renderSession(d, ui({ draftKey: 'pullup#1', draft: { kg: '2,5', reps: '7' } }), at('2026-11-23', '21:12'), 1000));
  assert.ok(drafted.includes('value="2,5"'));
});

test('check-in measurement, test round and practice rows render', () => {
  const { d, date } = toRound(fresh(), 3);
  const c = L.startSession(d, { sessionId: 'C', round: 3, now: at(date, '11:00') });
  assert.ok(clean(renderFinish(c, ui(), at(date, '12:00'))).includes('Flexed arm, cold, same spot (cm)'));
  const a = L.startSession(d, { sessionId: 'A', round: 3, now: at(date, '21:00') });
  assert.ok(clean(renderSession(a, ui(), at(date, '21:01'), 0)).includes('Film one pull-up set from the side today.'));
  const t = L.startSession(L.startTestRound(d), { sessionId: 'A', round: 14, now: at(date, '21:00') });
  const th = clean(renderSession(t, ui(), at(date, '21:01'), 0));
  assert.ok(th.includes('Set 4 · optional'));
  assert.ok(th.includes('No grinding without a spotter'));
  assert.ok(th.includes('Film it from the side.'));
  const b = L.startSession(d, { sessionId: 'B', round: 3, now: at(date, '21:00') });
  const bh = clean(renderSession(b, ui({ editSlot: 'pullup_practice#1' }), at(date, '21:01'), 0));
  assert.ok(bh.includes('3 reps'));
  assert.equal(bh.includes('id="kg-input"'), false); // practice has no weight field
});

test('more renders with program, settings, overrides and app sections', () => {
  const m = clean(renderMore(fresh(), ui(), at(START, '20:00')));
  for (const s of ['Bench offset', 'Minimal mode', 'Start test round now', 'Version', 'Persistent storage: checking', 'Report', 'Update program', 'Back up', 'Restore', 'Everything so far', 'Covers 0 sessions']) assert.ok(m.includes(s), s);
  const m3 = clean(renderMore(L.markReported(fresh(), at(START, '10:00')), ui({ importResult: { ok: true, program: { version: 2 }, changes: ['Version 1 → 2'] }, fallback: { at: 'backup', text: '{}' }, message: 'x', messageAt: 'report' }), at(START, '20:00')));
  assert.ok(m3.includes('Since last report (Mon 16 Nov)'));
  assert.ok(m3.includes('<li>Version 1 → 2</li>'));
  assert.ok(m3.includes('id="fallback-text"'));
  const m2 = clean(renderMore(L.setRound(fresh(), 8), ui({ persist: { supported: true, granted: false }, updateReady: true }), at(START, '20:00')));
  assert.ok(m2.includes('Skip the deload'));
  assert.ok(m2.includes('not granted'));
  assert.ok(m2.includes('Update ready'));
});

test('rest text', () => {
  assert.deepEqual(restText({ restEndsAt: 10000 }, 5000), { text: 'Rest 0:05', done: false });
  assert.deepEqual(restText({ restEndsAt: 10000 }, 10000), { text: 'Rest done', done: true });
  assert.deepEqual(restText({ restEndsAt: null }, 1), { text: '', done: false });
});
