import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../src/report.js';
import { L, START, at, fresh, doSession, doRound, toRound } from './helpers.js';

test('report shape: title, context, summary, session tables, program JSON at the end', () => {
  let d = doRound(fresh(), START); // A 16 Nov, B 18 Nov, C 20 Nov
  d = doSession(d, { date: '2026-11-23', start: '21:02', end: '21:47', note: 'bench felt easy', reps: { pullup: [7, 6, 6, 5] } });
  const now = at('2026-11-24', '09:00');
  const md = R.buildReport(d, { range: 'block', now });
  const head = '# Training report · 16 Nov – 24 Nov 2026\n\nProgram: Winter Block: Bench 100, Arms, Pull-ups v1 · round 2 · exported 2026-11-24\n\n## For the assistant reading this\n\nLifter: 20 y';
  assert.ok(md.startsWith(head), md.slice(0, 300));
  assert.ok(md.includes('Keep three sessions per round and the time budget.'));
  assert.ok(md.includes('with "version" increased by one'));
  assert.ok(md.includes('\n## Summary\n\n- Sessions: A Mon 16 Nov 21:00–21:50 · B Wed 18 Nov 21:00–21:50 · C Fri 20 Nov 21:00–21:50 · A Mon 23 Nov 21:02–21:47\n'));
  assert.ok(md.includes('- Last 7 days: 3 sessions · back-to-back days: 0 · easy days: 0 · started after 21:10: 0 · short versions: 0\n'));
  assert.ok(md.includes('- Bench pointer: 67.5 kg next · offset 0 kg\n'));
  assert.ok(md.includes('- Flags: elbow ache none · sets under range: none\n'));
  assert.equal(md.includes('Bodyweight:'), false);
  assert.equal(md.includes('Sleep check:'), false);
  assert.equal(md.includes('Check-in:'), false);
  assert.ok(md.includes('\n### A · Mon 23 Nov · 21:02–21:47 · round 2\n\n| Exercise | Target | Done |\n|---|---|---|\n| Bench press | 4 × 5 @ 65 | 65 × 5, 5, 5, 5 |\n| Pull-up, strict | 4 × 5 | BW × 7, 6, 6, 5 |\n'));
  assert.ok(md.includes('\nNote: bench felt easy\n'));
  const i = md.lastIndexOf('```json\n');
  const j = md.lastIndexOf('\n```');
  assert.ok(i > 0 && j > i);
  assert.deepEqual(JSON.parse(md.slice(i + 8, j)), d.program);
  assert.ok(md.endsWith('```\n'));
});

test('summary lines appear only with data: flags, bodyweight, sleep and check-in', () => {
  let { d, date } = toRound(fresh(), 3); // date is a Monday
  d = doSession(d, { date, elbow: true, start: '21:15' });
  d = doSession(d, { date: L.addDays(date, 1), reps: { paused_bench: [8, 8, 5] } });
  d = doSession(d, { date: L.addDays(date, 3), armCm: 34.5, short: true, start: '20:30', end: '21:20' });
  for (const [i, kg] of [[0, 70.2], [1, 70.4], [2, 70.6], [3, 70.4]]) d = L.addBodyweight(d, L.addDays(date, i), kg);
  d = L.addSleep(d, L.addDays(date, 1), '00:10');
  const now = at(L.addDays(date, 3), '13:00');
  const md = R.buildReport(d, { range: 'week', now });
  assert.ok(md.includes('back-to-back days: 1 · easy days: 0 · started after 21:10: 1 · short versions: 1'), md);
  assert.ok(md.includes(`- Flags: elbow ache ${L.fmtDay(date)} · sets under range: Paused bench press, set 3 (5 reps)`));
  assert.ok(md.includes('- Bodyweight: 70.4 kg average (4 entries)'));
  assert.ok(md.includes('- Sleep check: gym nights 00:10 (1)'));
  assert.ok(md.includes(`- Check-in: flexed arm 34.5 cm (${L.fmtDay(L.addDays(date, 3))})`));
  assert.ok(md.includes('· round 3 · short version\n'));
  assert.ok(md.includes('Elbow ache: yes.'));
  assert.ok(md.includes('Flexed arm: 34.5 cm.'));
  assert.ok(md.includes('| Pull-up practice | 3 × 3–5 | BW × 3, 3, 3 |'));
});

test('since last report covers only sessions after the last export; empty reports still end with the program', () => {
  const d = doRound(fresh(), START);
  const marked = L.markReported(d, at('2026-11-21', '10:00'));
  const d2 = doSession(marked, { date: '2026-11-23' });
  const w = R.reportWindow(d2, 'sinceLast', at('2026-11-24', '09:00'));
  assert.equal(w.from, '2026-11-21');
  assert.equal(R.sessionsInWindow(d2, w).length, 1);
  const md = R.buildReport(d2, { range: 'sinceLast', now: at('2026-11-24', '09:00') });
  assert.ok(md.startsWith('# Training report · 21 Nov – 24 Nov 2026'));
  assert.ok(md.includes('- Sessions: A Mon 23 Nov'));
  assert.equal(md.includes('B Wed 18 Nov'), false);
  const empty = R.buildReport(fresh(), { range: 'sinceLast', now: at('2026-11-16', '09:00') });
  assert.ok(empty.startsWith('# Training report · 16 Nov 2026'));
  assert.ok(empty.includes('No sessions in this period.'));
  assert.ok(empty.includes('- Last 7 days: 0 sessions'));
  assert.ok(empty.endsWith('```\n'));
  const easy = doSession(d, { date: '2026-11-21', easy: true });
  assert.ok(R.buildReport(easy, { range: 'week', now: at('2026-11-22', '09:00') }).includes('· round 2 · easy day\n'));
});
