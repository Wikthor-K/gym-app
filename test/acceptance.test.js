// SPEC.md section 11, checks 1 to 9 (and 14 by existing).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { program, L, START, at, fresh, planNext, ex, doSession, doRound, toRound } from './helpers.js';

test('1. fresh install: Session A, round 1, bench 2 x 5 @ 60, two sets for every exercise', () => {
  const d = fresh();
  const n = L.nextSession(d);
  assert.equal(n.sessionId, 'A');
  assert.equal(n.round, 1);
  const p = planNext(d);
  const b = ex(p, 'bench');
  assert.equal(b.sets.length, 2);
  assert.deepEqual(b.sets[0], { kg: 60, reps: 5 });
  assert.equal(b.target, '2 × 5 @ 60');
  assert.ok(p.lines.includes(program.phaseCues['1']));
  for (const id of ['A', 'B', 'C']) {
    const q = L.buildSessionPlan(d, { sessionId: id, round: 1, now: at(START) });
    for (const e of q.exercises) assert.equal(e.sets.length, 2, `${id}/${e.id}`);
  }
  // no targets except bench-based ones
  assert.equal(ex(p, 'oh_tri_ext').sets[0].kg, null);
  assert.equal(ex(p, 'oh_tri_ext').enter, true);
  const c = L.buildSessionPlan(d, { sessionId: 'C', round: 1, now: at(START) });
  assert.equal(ex(c, 'cg_bench').sets[0].kg, 45); // 60 - 15
  const bb = L.buildSessionPlan(d, { sessionId: 'B', round: 1, now: at(START) });
  assert.equal(ex(bb, 'paused_bench').sets[0].kg, 50); // 0.85 * 60 = 51 -> 50
});

test('2. after A, B, C in round 1: Session A, round 2, bench 4 x 5 @ 65, other targets about 110%', () => {
  const d = doRound(fresh(), START);
  const n = L.nextSession(d);
  assert.equal(n.sessionId, 'A');
  assert.equal(n.round, 2);
  const date = L.addDays(START, 7);
  const p = planNext(d, date);
  const b = ex(p, 'bench');
  assert.equal(b.sets.length, 4);
  assert.deepEqual(b.sets[0], { kg: 65, reps: 5 });
  assert.equal(b.target, '4 × 5 @ 65');
  assert.equal(ex(p, 'oh_tri_ext').sets.length, 3);
  assert.equal(ex(p, 'oh_tri_ext').sets[0].kg, 11); // 10 * 1.1
  assert.equal(ex(p, 'lateral_raise').sets[0].kg, 7); // 6 * 1.1 = 6.6 -> 7
  assert.equal(ex(p, 'pullup').sets.length, 4);
  assert.equal(ex(p, 'pullup').sets[0].reps, 5); // round 1 reps kept
  const bp = L.buildSessionPlan(d, { sessionId: 'B', round: 2, now: at(date) });
  assert.equal(ex(bp, 'chest_row').sets[0].kg, 45); // 44 -> step 2.5 -> 45
  assert.equal(ex(bp, 'leg_press').sets[0].kg, 110);
  assert.equal(ex(bp, 'paused_bench').sets[0].kg, 55); // 0.85 * 65 = 55.25 -> 55
  const cp = L.buildSessionPlan(d, { sessionId: 'C', round: 2, now: at(date) });
  assert.equal(ex(cp, 'cg_bench').sets[0].kg, 50); // 45 * 1.1 = 49.5 -> 50
  assert.ok(p.lines.includes(program.phaseCues['2']));
});

test('3. round 7 bench at 77.5: sets 5,4,4,3 give 77.5 in round 9; 5,5,5,5 give 80', () => {
  const { d, date } = toRound(fresh(), 7);
  assert.equal(L.nextSession(d).round, 7);
  assert.equal(ex(planNext(d, date), 'bench').sets[0].kg, 77.5);

  const a8 = doRound(d, date, { A: { reps: { bench: [5, 4, 4, 3] } } });
  assert.equal(L.nextSession(a8).round, 8);
  const a9 = doRound(a8, L.addDays(date, 7));
  assert.equal(L.nextSession(a9).round, 9);
  assert.equal(ex(planNext(a9, L.addDays(date, 14)), 'bench').sets[0].kg, 77.5);

  const b8 = doRound(d, date, { A: { reps: { bench: [5, 5, 5, 5] } } });
  const b9 = doRound(b8, L.addDays(date, 7));
  assert.equal(ex(planNext(b9, L.addDays(date, 14)), 'bench').sets[0].kg, 80);
});

test('4. any bench set of 2 reps makes the next build round repeat the weight', () => {
  const { d, date } = toRound(fresh(), 3);
  assert.equal(ex(planNext(d, date), 'bench').sets[0].kg, 67.5);
  const r4 = doRound(d, date, { A: { reps: { bench: [5, 5, 2, 5] } } });
  assert.equal(L.nextSession(r4).round, 4);
  assert.equal(ex(planNext(r4, L.addDays(date, 7)), 'bench').sets[0].kg, 67.5);
  const r5 = doRound(r4, L.addDays(date, 7), { A: { reps: { bench: [5, 5, 5, 4] } } });
  assert.equal(ex(planNext(r5, L.addDays(date, 14)), 'bench').sets[0].kg, 70);
});

test('5. round 8: two sets per exercise, bench 2 x 3 @ 70, and round 9 targets unchanged by the deload', () => {
  const { d, date } = toRound(fresh(), 8);
  assert.equal(L.nextSession(d).round, 8);
  for (const id of ['A', 'B', 'C']) {
    const p = L.buildSessionPlan(d, { sessionId: id, round: 8, now: at(date) });
    for (const e of p.exercises) assert.equal(e.sets.length, 2, `${id}/${e.id}`);
    assert.ok(p.lines.includes(program.phaseCues['8']));
  }
  const a = L.buildSessionPlan(d, { sessionId: 'A', round: 8, now: at(date) });
  assert.equal(ex(a, 'bench').target, '2 × 3 @ 70');
  const targetsBefore = {};
  for (const id of ['A', 'B', 'C']) targetsBefore[id] = L.buildSessionPlan(d, { sessionId: id, round: 9, now: at(date) }).exercises.map((e) => [e.id, e.target, e.sets]);
  // deload done with absurdly good numbers: nothing may move
  const big = {};
  for (const s of program.sessions) for (const e of s.exercises) big[e.id] = [30, 30];
  const after = doRound(d, date, { A: { reps: big }, B: { reps: big }, C: { reps: big } });
  assert.equal(L.nextSession(after).round, 9);
  const d2 = L.addDays(date, 7);
  for (const id of ['A', 'B', 'C']) {
    const now = L.buildSessionPlan(after, { sessionId: id, round: 9, now: at(d2) }).exercises.map((e) => [e.id, e.target, e.sets]);
    assert.deepEqual(now, targetsBefore[id], id);
  }
});

test('6. a session yesterday makes today an easy day: last numbers, no increases, no progression change', () => {
  const r1 = doRound(fresh(), START); // last session (C) on START + 4
  const today = L.addDays(START, 5);
  assert.equal(L.easyDayDefault(r1, today), true);
  assert.equal(L.easyDayDefault(r1, L.addDays(START, 6)), false);
  const normal = planNext(r1, today);
  const easy = planNext(r1, today, '21:00', { easy: true });
  assert.ok(easy.lines.includes("Easy day: repeat last time's numbers."));
  assert.equal(ex(easy, 'bench').sets[0].kg, 60); // last time, not 65
  assert.equal(ex(easy, 'oh_tri_ext').sets[0].kg, 10); // not 11
  assert.deepEqual(ex(easy, 'oh_tri_ext').sets[0], { kg: 10, reps: 10 });
  assert.equal(ex(normal, 'oh_tri_ext').sets[0].kg, 11);
  // beating everything on the easy day changes no target
  const big = {};
  for (const e of normal.exercises) big[e.id] = [30, 30, 30, 30];
  const afterEasy = doSession(r1, { date: today, easy: true, reps: big });
  const again = L.buildSessionPlan(afterEasy, { sessionId: 'A', round: 2, now: at(L.addDays(today, 3)) });
  assert.deepEqual(again.exercises.map((e) => [e.id, e.target]), normal.exercises.map((e) => [e.id, e.target]));
  assert.equal(afterEasy.sessions[afterEasy.sessions.length - 1].easy, true);
  // the bench pointer never moves on an easy day
  const { d, date } = toRound(fresh(), 4);
  const before = ex(planNext(d, date), 'bench').sets[0].kg;
  const e4 = doSession(d, { date, easy: true, reps: { bench: [5, 5, 5, 5] } });
  assert.equal(ex(L.buildSessionPlan(e4, { sessionId: 'A', round: 4, now: at(date) }), 'bench').sets[0].kg, before);
});

test('7. starting Session B at 21:20 shows the "Take tomorrow?" line', () => {
  const c = L.clockRules(program, 'B', at('2026-11-19', '21:20'));
  assert.equal(c.late, true);
  assert.equal(c.lateText, "You won't be out by 22:00. Take tomorrow?");
  assert.equal(L.clockRules(program, 'B', at('2026-11-19', '21:10')).late, false);
  assert.equal(L.clockRules(program, 'A', at('2026-11-19', '21:11')).late, true);
  assert.equal(L.clockRules(program, 'C', at('2026-11-19', '21:11')).late, true);
  assert.equal(L.outByLine(program, at('2026-11-19', '21:44')), null);
  assert.equal(L.outByLine(program, at('2026-11-19', '21:45')), 'Out by 22:00');
});

test('8. starting Session C at 20:30 preselects the short version without block 4', () => {
  const c = L.clockRules(program, 'C', at('2026-11-21', '20:30'));
  assert.equal(c.shortPreselected, true);
  assert.equal(c.late, false);
  assert.equal(L.clockRules(program, 'C', at('2026-11-21', '19:59')).shortPreselected, false);
  assert.equal(L.clockRules(program, 'A', at('2026-11-21', '20:30')).shortPreselected, false);
  const d = fresh();
  const short = L.buildSessionPlan(d, { sessionId: 'C', round: 1, short: true, now: at('2026-11-21', '20:30') });
  assert.equal(short.exercises.some((e) => L.blockNumber(e.block) === '4'), false);
  assert.equal(ex(short, 'hammer_curl'), undefined);
  assert.equal(ex(short, 'pushdown'), undefined);
  assert.equal(ex(short, 'ez_curl').id, 'ez_curl');
  const full = L.buildSessionPlan(d, { sessionId: 'C', round: 1, short: false, now: at('2026-11-21', '20:30') });
  assert.equal(full.exercises.length, 8);
});

test('9. an elbow flag in round 6 keeps the EZ-bar curl at three sets in round 7', () => {
  const { d, date } = toRound(fresh(), 6);
  const flagged = doRound(d, date, { A: { elbow: true } });
  const clean = doRound(d, date);
  assert.equal(L.nextSession(flagged).round, 7);
  const later = L.addDays(date, 20); // past the 14-day arm rule, so only the setChanges rule is visible
  const pf = L.buildSessionPlan(flagged, { sessionId: 'C', round: 7, now: at(later) });
  const pc = L.buildSessionPlan(clean, { sessionId: 'C', round: 7, now: at(later) });
  assert.equal(ex(pf, 'ez_curl').sets.length, 3);
  assert.equal(ex(pf, 'oh_cable_ext').sets.length, 3);
  assert.equal(ex(pc, 'ez_curl').sets.length, 4);
  assert.equal(ex(pc, 'oh_cable_ext').sets.length, 4);
  assert.ok(pf.lines.includes('Arm sets stay as they are: elbow flag.'));
  assert.equal(pc.lines.includes('Arm sets stay as they are: elbow flag.'), false);
  // said once
  const shown = L.markSetChangeNoticeShown(flagged, 7);
  assert.equal(L.buildSessionPlan(shown, { sessionId: 'C', round: 7, now: at(later) }).lines.includes('Arm sets stay as they are: elbow flag.'), false);
  // a flag two rounds back blocks too, three rounds back does not
  assert.equal(L.setChangesBlocked(flagged, 8), true);
  assert.equal(L.setChangesBlocked(flagged, 9), false);
  // within 14 days: one set fewer on arm work plus the elbow line
  const soon = L.addDays(date, 11);
  const ps = L.buildSessionPlan(flagged, { sessionId: 'C', round: 7, now: at(soon) });
  assert.equal(ex(ps, 'ez_curl').sets.length, 2);
  assert.equal(ex(ps, 'face_pull').sets.length, 3);
  assert.ok(ps.lines.includes('Elbow rule: cable curl instead of the EZ-bar, one set fewer on arm work.'));
  const pa = L.buildSessionPlan(flagged, { sessionId: 'A', round: 7, now: at(soon) });
  assert.equal(ex(pa, 'oh_tri_ext').sets.length, 2);
  assert.equal(ex(pa, 'bench').sets.length, 4);
  assert.ok(pa.lines.includes('Elbow rule: cable curl instead of the EZ-bar, one set fewer on arm work.'));
  const pb = L.buildSessionPlan(flagged, { sessionId: 'B', round: 7, now: at(soon) });
  assert.equal(pb.lines.includes('Elbow rule: cable curl instead of the EZ-bar, one set fewer on arm work.'), false);
});
