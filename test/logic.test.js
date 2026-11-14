// Everything in SPEC.md section 6 that the acceptance checks do not cover.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { program, L, START, at, fresh, planNext, ex, doSession, doRound, toRound } from './helpers.js';

test('time helpers', () => {
  assert.equal(L.weekday('2026-11-16'), 0); // Monday
  assert.equal(L.weekday('2026-11-22'), 6);
  assert.equal(L.mondayOf('2026-11-22'), '2026-11-16');
  assert.equal(L.addDays('2026-11-30', 1), '2026-12-01');
  assert.equal(L.dayDiff('2026-11-16', '2026-11-23'), 7);
  assert.equal(L.timeFromMinutes(1470), '00:30');
  assert.equal(L.elapsedSeconds('2026-11-16T21:02:00', '2026-11-16T21:47:30'), 45 * 60 + 30);
  assert.equal(L.roundToStep(49.5, 2.5), 50);
  assert.equal(L.roundToStep(6.6, 1), 7);
  assert.equal(L.fmtKg(67.5), '67.5');
  assert.equal(L.fmtKg(70), '70');
  assert.equal(L.fmtDone([{ kg: 67.5, reps: 5 }, { kg: 67.5, reps: 4 }], 'load'), '67.5 × 5, 4');
  assert.equal(L.fmtDone([{ kg: 0, reps: 7 }, { kg: 0, reps: 6 }], 'bodyweight'), 'BW × 7, 6');
  assert.equal(L.fmtDone([{ kg: 2.5, reps: 6 }], 'bodyweight'), 'BW+2.5 × 6');
  assert.equal(L.fmtDone([{ kg: 60, reps: 8 }, { kg: 65, reps: 6 }], 'load'), '60 × 8, 65 × 6');
});

test('paired blocks alternate a, b, a, b; next slot and prefill follow what I just did', () => {
  const d = doRound(fresh(), START);
  const p = planNext(d, L.addDays(START, 7));
  const first = p.order.slice(0, 8).map((o) => `${o.ex}${o.n}`);
  assert.deepEqual(first, ['bench1', 'pullup1', 'bench2', 'pullup2', 'bench3', 'pullup3', 'bench4', 'pullup4']);
  assert.deepEqual(p.order.slice(8, 10).map((o) => `${o.ex}${o.n}`), ['oh_tri_ext1', 'incline_curl1']);
  assert.equal(p.order.length, 4 + 4 + 3 + 3 + 3);
  let a = L.startSession(d, { sessionId: 'A', round: 2, now: at(L.addDays(START, 7)) });
  assert.deepEqual(L.nextSlot(p, a.active.sets), { ex: 'bench', n: 1 });
  a = L.confirmSet(a, { ex: 'bench', n: 1, kg: 62.5, reps: 4 }, 1000, 90);
  assert.deepEqual(L.nextSlot(p, a.active.sets), { ex: 'pullup', n: 1 });
  assert.deepEqual(L.prefillFor(p, a.active.sets, { ex: 'bench', n: 2 }), { kg: 62.5, reps: 4 });
  assert.deepEqual(L.prefillFor(p, a.active.sets, { ex: 'pullup', n: 1 }), { kg: 0, reps: 5 });
  assert.equal(a.active.restEndsAt, 1000);
  // uneven pairs: 4 lateral raises with 3 face pulls
  const c = L.buildSessionPlan(d, { sessionId: 'C', round: 2, now: at(START) });
  const tail = c.order.filter((o) => o.ex === 'lateral_raise' || o.ex === 'face_pull').map((o) => `${o.ex}${o.n}`);
  assert.deepEqual(tail, ['lateral_raise1', 'face_pull1', 'lateral_raise2', 'face_pull2', 'lateral_raise3', 'face_pull3', 'lateral_raise4']);
});

test('double progression: all sets at the top add a step, otherwise same weight and beat last time', () => {
  let d = doRound(fresh(), START);
  const d2 = L.addDays(START, 7);
  // round 2 A: oh_tri_ext target 11 x 10-12; do 12, 12, 12 -> round 3 target 12
  d = doSession(d, { date: d2, reps: { oh_tri_ext: [12, 12, 12], incline_curl: [12, 11, 10] } });
  d = doSession(d, { date: L.addDays(d2, 2) });
  d = doSession(d, { date: L.addDays(d2, 4) });
  const p = planNext(d, L.addDays(d2, 7));
  assert.equal(ex(p, 'oh_tri_ext').target, '3 × 10–12 @ 12');
  assert.deepEqual(ex(p, 'oh_tri_ext').sets, [{ kg: 12, reps: 10 }, { kg: 12, reps: 10 }, { kg: 12, reps: 10 }]);
  assert.equal(ex(p, 'incline_curl').target, '3 × 10–12 @ 11 · beat last time');
  assert.deepEqual(ex(p, 'incline_curl').sets.map((s) => s.reps), [12, 11, 10]);
  assert.equal(ex(p, 'incline_curl').last, '11 × 12, 11, 10');
});

test('bodyweight: top of range adds step kg and restarts at the bottom; practice never progresses', () => {
  let d = doRound(fresh(), START);
  const d2 = L.addDays(START, 7);
  d = doSession(d, { date: d2, reps: { pullup: [8, 8, 8, 8] } });
  d = doSession(d, { date: L.addDays(d2, 2), reps: { pullup_practice: [5, 5, 5] } });
  d = doSession(d, { date: L.addDays(d2, 4) });
  const p = planNext(d, L.addDays(d2, 7));
  assert.equal(ex(p, 'pullup').target, '4 × 5–8 @ BW+2.5');
  assert.deepEqual(ex(p, 'pullup').sets[0], { kg: 2.5, reps: 5 });
  const b = L.buildSessionPlan(d, { sessionId: 'B', round: 3, now: at(d2) });
  assert.equal(ex(b, 'pullup_practice').target, '3 × 3–5');
  assert.deepEqual(ex(b, 'pullup_practice').sets[0], { kg: null, reps: 3 });
});

test('derived weight follows this round\'s bench, rounded to step; bench offset shifts everything', () => {
  const { d, date } = toRound(fresh(), 3);
  const b = L.buildSessionPlan(d, { sessionId: 'B', round: 3, now: at(date) });
  assert.equal(ex(b, 'paused_bench').sets[0].kg, 57.5); // 0.85 * 67.5 = 57.375
  const off = L.setBenchOffset(fresh(), 2.5);
  const a = L.buildSessionPlan(off, { sessionId: 'A', round: 1, now: at(START) });
  assert.equal(ex(a, 'bench').sets[0].kg, 62.5);
  const bb = L.buildSessionPlan(off, { sessionId: 'B', round: 1, now: at(START) });
  assert.equal(ex(bb, 'paused_bench').sets[0].kg, 52.5); // 0.85 * 62.5 = 53.125
  const cc = L.buildSessionPlan(off, { sessionId: 'C', round: 1, now: at(START) });
  assert.equal(ex(cc, 'cg_bench').sets[0].kg, 47.5);
});

test('bench path past the end of the list: +2.5 after all fives, otherwise repeat', () => {
  let { d, date } = toRound(fresh(), 3, [5, 5, 5, 5]);
  // all fives every round: 67.5 -> 70 -> 72.5 -> 75 -> 77.5 -> 80 -> 82.5 -> 85 (past end) -> 87.5
  const seen = [];
  for (let i = 0; i < 9; i++) {
    const n = L.nextSession(d);
    if (n.round === 8) { d = doRound(d, date); date = L.addDays(date, 7); continue; }
    seen.push(ex(planNext(d, date), 'bench').sets[0].kg);
    d = doRound(d, date, { A: { reps: { bench: [5, 5, 5, 5] } } });
    date = L.addDays(date, 7);
  }
  assert.deepEqual(seen, [67.5, 70, 72.5, 75, 77.5, 80, 82.5, 85]);
  assert.equal(L.benchReplay(d).pastEnd, true);
  assert.equal(ex(planNext(d, date), 'bench').sets[0].kg, 87.5);
  d = doRound(d, date, { A: { reps: { bench: [5, 5, 4, 4] } } });
  date = L.addDays(date, 7);
  assert.equal(ex(planNext(d, date), 'bench').sets[0].kg, 87.5);
  d = doRound(d, date, { A: { reps: { bench: [5, 5, 5, 5] } } });
  date = L.addDays(date, 7);
  assert.equal(L.nextSession(d).round, 14); // the test round is next: check the replayed weight directly
  assert.equal(L.benchReplay(d).kg, 90);
  assert.equal(ex(L.buildSessionPlan(d, { sessionId: 'A', round: 15, now: at(date) }), 'bench').sets[0].kg, 90);
});

test('test round: Session A is singles plus one max pull-up set, B and C get two sets', () => {
  const { d, date } = toRound(fresh(), 5); // builds at 67.5 (round 3) and 70 (round 4)
  const t = L.startTestRound(d);
  assert.equal(L.nextSession(t).round, 14);
  const a = planNext(t, date);
  assert.ok(a.lines.includes('Test round.'));
  assert.equal(a.exercises.length, 2);
  const bench = ex(a, 'bench');
  assert.deepEqual(bench.sets.map((s) => s.kg), [67.5, 72.5, 77.5, 80, 82.5]);
  assert.deepEqual(bench.sets.map((s) => !!s.optional), [false, false, false, true, true]);
  assert.equal(bench.line, 'Only if the last single moved fast. No grinding without a spotter.');
  assert.equal(ex(a, 'pullup').sets.length, 1);
  assert.equal(ex(a, 'pullup').line, 'Film it from the side.');
  assert.deepEqual(a.order.map((o) => `${o.ex}${o.n}`), ['bench1', 'bench2', 'bench3', 'bench4', 'bench5', 'pullup1']);
  for (const id of ['B', 'C']) {
    const p = L.buildSessionPlan(t, { sessionId: id, round: 14, now: at(date) });
    for (const e of p.exercises) assert.equal(e.sets.length, 2, `${id}/${e.id}`);
  }
  // finishing the test round: block finished once, then the queue continues with normal rules
  const done = doRound(t, date, { A: { reps: { bench: [1, 1, 1, 1, 1] } } });
  assert.equal(L.blockFinished(done), true);
  assert.equal(L.nextSession(done).round, 15);
  assert.equal(L.nextSession(done).kind, 'build');
  const dismissed = L.dismissBlockFinished(done);
  assert.equal(L.blockFinished(dismissed), false);
  // test singles never move the pointer
  assert.equal(ex(planNext(dismissed, date), 'bench').sets[0].kg, 72.5);
});

test('deload skip offer appears once when the deload is next after a gap of five days or more', () => {
  const { d, date } = toRound(fresh(), 6);
  // round 6: A, B, then C six days later; round 7 normal
  let g = doSession(d, { date, reps: { bench: [5, 5, 5, 4] } });
  g = doSession(g, { date: L.addDays(date, 2) });
  g = doSession(g, { date: L.addDays(date, 8) });
  g = doRound(g, L.addDays(date, 10), { A: { reps: { bench: [5, 5, 5, 4] } } });
  assert.equal(L.nextSession(g).round, 8);
  assert.equal(L.deloadSkipOffer(g), true);
  assert.equal(L.bannerFor(g, L.addDays(date, 17)), 'deloadSkip');
  const skipped = L.acceptDeloadSkip(g);
  assert.equal(L.nextSession(skipped).round, 9);
  assert.equal(L.deloadSkipOffer(skipped), false);
  const declined = L.declineDeloadSkip(g);
  assert.equal(L.nextSession(declined).round, 8);
  assert.equal(L.deloadSkipOffer(declined), false);
  // no gap: no offer
  const tight = doRound(d, date, { A: { reps: { bench: [5, 5, 5, 4] } } });
  const tight7 = doRound(tight, L.addDays(date, 7), { A: { reps: { bench: [5, 5, 5, 4] } } });
  assert.equal(L.nextSession(tight7).round, 8);
  assert.equal(L.deloadSkipOffer(tight7), false);
  assert.equal(L.nextSession(L.skipDeload(tight7)).round, 9);
});

test('floor line and minimal mode offer', () => {
  const d = fresh();
  assert.equal(L.floorStatus(d, L.addDays(START, 3)).amber, false);
  assert.equal(L.floorStatus(d, L.addDays(START, 7)).amber, true);
  assert.equal(L.floorStatus(d, L.addDays(START, 7)).text, 'Last 7 days: 0 sessions');
  const two = doSession(doSession(d, { date: L.addDays(START, 5) }), { date: L.addDays(START, 7) });
  const f = L.floorStatus(two, L.addDays(START, 7));
  assert.equal(f.count, 2);
  assert.equal(f.amber, false);
  assert.equal(L.floorStatus(two, L.addDays(START, 12)).count, 1);
  assert.equal(L.floorStatus(two, L.addDays(START, 12)).amber, true);
  assert.equal(L.minimalModeOffer(two, L.addDays(START, 13)), false); // block too young
  assert.equal(L.minimalModeOffer(two, L.addDays(START, 14)), false); // the window 7..13 days ago has 2
  assert.equal(L.minimalModeOffer(two, L.addDays(START, 21)), true);
  assert.equal(L.bannerFor(two, L.addDays(START, 21)), 'backup'); // backup due comes first
  assert.equal(L.bannerFor(L.markBackedUp(two, at(L.addDays(START, 20))), L.addDays(START, 21)), 'minimal');
  assert.equal(L.minimalModeOffer(L.dismissMinimalOffer(two), L.addDays(START, 21)), false);
  const mm = L.setMinimalMode(two, true);
  assert.deepEqual(L.queueFor(mm.program, mm.state), ['A', 'B']);
  const b = L.buildSessionPlan(mm, { sessionId: 'B', round: 1, now: at(START) });
  const added = b.exercises.slice(-2);
  assert.deepEqual(added.map((e) => [e.id, e.block, e.sets.length]), [['incline_curl', '5a', 2], ['pushdown', '5b', 2]]);
  assert.equal(L.minimalModeOffer(mm, L.addDays(START, 21)), false);
  // the queue advances through two sessions per round in minimal mode
  let m = doSession(mm, { date: L.addDays(START, 21) });
  m = doSession(m, { date: L.addDays(START, 23) });
  assert.equal(L.nextSession(m).round, 2);
  assert.equal(L.nextSession(m).sessionId, 'A');
});

test('bodyweight weekly averages and advice', () => {
  let d = fresh();
  const w1 = '2026-11-16';
  for (const [i, kg] of [[0, 70.0], [1, 70.2], [2, 70.1]]) d = L.addBodyweight(d, L.addDays(w1, i), kg);
  let s = L.bodyweightSummary(d, L.addDays(w1, 2));
  assert.equal(s.thisWeek.valid, true);
  assert.equal(s.thisWeek.avg, 70.1);
  assert.equal(s.lastWeek.valid, false);
  assert.equal(s.gain, null);
  assert.equal(s.advice, null);
  assert.equal(s.today, 70.1);
  d = L.addBodyweight(d, L.addDays(w1, 2), 70.3); // same day replaces
  assert.equal(d.bodyweight.length, 3);
  for (const [i, kg] of [[7, 70.1], [8, 70.2], [9, 70.2]]) d = L.addBodyweight(d, L.addDays(w1, i), kg);
  s = L.bodyweightSummary(d, L.addDays(w1, 9));
  assert.equal(s.lastWeek.avg, 70.17);
  assert.equal(s.gain, 0); // 70.17 -> 70.17
  assert.equal(s.advice, 'Add about 150 kcal a day.');
  for (const [i, kg] of [[14, 70.7], [15, 70.8], [16, 70.6]]) d = L.addBodyweight(d, L.addDays(w1, i), kg);
  s = L.bodyweightSummary(d, L.addDays(w1, 16));
  assert.equal(s.gain, 0.53);
  assert.equal(s.advice, 'Take about 150 kcal off.');
  for (const [i, kg] of [[21, 70.9], [22, 70.9], [23, 71.0]]) d = L.addBodyweight(d, L.addDays(w1, i), kg);
  s = L.bodyweightSummary(d, L.addDays(w1, 23));
  assert.equal(s.gain, 0.23);
  assert.equal(s.advice, null);
  // this week not yet valid: compare the two previous weeks
  d = L.addBodyweight(d, L.addDays(w1, 28), 71.5);
  s = L.bodyweightSummary(d, L.addDays(w1, 28));
  assert.equal(s.thisWeek.valid, false);
  assert.equal(s.gain, 0.23);
});

test('sleep check: only in sleepCheck rounds, gym nights compared with other nights', () => {
  let d = fresh();
  assert.equal(L.sleepActive(d), true);
  d = doSession(d, { date: '2026-11-16' });
  d = doSession(d, { date: '2026-11-18' });
  d = doSession(d, { date: '2026-11-20' });
  // mornings after gym nights: 17, 19, 21; other mornings: 18, 20, 22
  d = L.addSleep(d, '2026-11-17', '00:40');
  d = L.addSleep(d, '2026-11-19', '00:50');
  d = L.addSleep(d, '2026-11-21', '01:00');
  d = L.addSleep(d, '2026-11-18', '23:30');
  d = L.addSleep(d, '2026-11-20', '23:45');
  d = L.addSleep(d, '2026-11-22', '00:00');
  const s = L.sleepSummary(d);
  assert.equal(s.gym.n, 3);
  assert.equal(s.other.n, 3);
  assert.equal(s.gym.avg, '00:50');
  assert.equal(s.other.avg, '23:45');
  assert.ok(s.warning.startsWith('Gym nights are costing sleep.'));
  // early gym nights: no warning
  let e = d;
  for (const day of ['2026-11-17', '2026-11-19', '2026-11-21']) e = L.addSleep(e, day, '23:50');
  assert.equal(L.sleepSummary(e).warning, null);
  // fewer than three entries each: no warning
  assert.equal(L.sleepSummary(L.addSleep(d, '2026-11-22', '')).warning, null);
  // question disappears after round 2
  const r3 = L.setRound(d, 3);
  assert.equal(L.sleepActive(r3), false);
  assert.equal(L.homeInfo(d, at('2026-11-23', '08:00')).sleepQuestion, true);
  assert.equal(L.homeInfo(d, at('2026-11-22', '08:00')).sleepQuestion, false);
});

test('check-ins in rounds 3, 6, 9, 12, 14', () => {
  assert.deepEqual(L.checkIns(fresh(), 3), { film: true, measure: true });
  assert.deepEqual(L.checkIns(fresh(), 4), { film: false, measure: false });
  const { d, date } = toRound(fresh(), 3);
  assert.ok(planNext(d, date).lines.includes('Film one pull-up set from the side today.'));
  assert.equal(L.buildSessionPlan(d, { sessionId: 'B', round: 3, now: at(date) }).lines.includes('Film one pull-up set from the side today.'), false);
  const withArm = doSession(d, { date, sessionId: 'C', round: 3, armCm: 34.5 });
  assert.equal(withArm.sessions[withArm.sessions.length - 1].armCm, 34.5);
});

test('session lifecycle: resume state, finish records times, discard, edit and delete last session', () => {
  let d = fresh();
  d = L.startSession(d, { sessionId: 'A', round: 1, now: at(START, '21:02') });
  d = L.confirmSet(d, { ex: 'bench', n: 1, kg: 60, reps: 5 }, 123, 90);
  d = L.confirmSet(d, { ex: 'bench', n: 1, kg: 60, reps: 4 }); // re-confirm replaces
  assert.equal(d.active.sets.length, 1);
  assert.equal(d.active.sets[0].reps, 4);
  assert.equal(d.active.targets.bench, '2 × 5 @ 60');
  const discarded = L.discardSession(d);
  assert.equal(discarded.active, null);
  assert.equal(discarded.sessions.length, 0);
  d = L.confirmSet(d, { ex: 'pullup', n: 1, kg: 0, reps: 6 });
  d = L.finishSession(d, { now: at(START, '21:47'), note: 'bench felt easy', elbow: false });
  assert.equal(d.active, null);
  assert.equal(d.sessions.length, 1);
  assert.equal(d.sessions[0].start, at(START, '21:02'));
  assert.equal(d.sessions[0].end, at(START, '21:47'));
  assert.equal(d.sessions[0].note, 'bench felt easy');
  assert.equal(d.sessions[0].kind, 'reentry');
  assert.deepEqual(L.nextSession(d), { sessionId: 'B', round: 1, kind: 'reentry' });
  // edit: reopen with original times, change a set, finish does not advance the queue
  let e = L.editLastSession(d);
  assert.equal(e.active.editing, 0);
  e = L.confirmSet(e, { ex: 'bench', n: 1, kg: 60, reps: 5 });
  e = L.finishSession(e, { now: at(START, '23:00'), note: 'fixed', elbow: true });
  assert.equal(e.sessions.length, 1);
  assert.equal(e.sessions[0].end, at(START, '21:47'));
  assert.equal(e.sessions[0].sets.find((s) => s.ex === 'bench').reps, 5);
  assert.equal(e.sessions[0].elbow, true);
  assert.deepEqual(L.nextSession(e), { sessionId: 'B', round: 1, kind: 'reentry' });
  // delete: the session becomes next again
  const r1 = doRound(fresh(), START);
  assert.equal(L.nextSession(r1).round, 2);
  const del = L.deleteLastSession(r1);
  assert.equal(del.sessions.length, 2);
  assert.deepEqual(L.nextSession(del), { sessionId: 'C', round: 1, kind: 'reentry' });
  assert.equal(L.deleteLastSession(fresh()).sessions.length, 0);
});

test('manual overrides: round, next session, start test round', () => {
  const d = fresh();
  assert.equal(L.nextSession(L.setRound(d, 5)).round, 5);
  assert.equal(L.nextSession(L.setRound(d, 0)).round, 1);
  assert.equal(L.nextSession(L.setNextSession(d, 'C')).sessionId, 'C');
  assert.equal(L.nextSession(L.setNextSession(d, 'Z')).sessionId, 'A');
  assert.deepEqual(L.nextSession(L.startTestRound(L.setNextSession(d, 'C'))), { sessionId: 'A', round: 14, kind: 'test' });
  assert.equal(L.nextSession(L.skipDeload(d)).round, 1); // not a deload: nothing happens
  assert.equal(L.nextSession(L.skipDeload(L.setRound(d, 8))).round, 9);
});

test('backup banner after 14 days; home summary fields', () => {
  const d = doSession(fresh(), { date: START });
  assert.equal(L.backupDue(d, L.addDays(START, 14)), false);
  assert.equal(L.backupDue(d, L.addDays(START, 15)), true);
  assert.equal(L.backupDue(fresh(), L.addDays(START, 40)), false); // nothing to lose yet
  const backed = L.markBackedUp(d, at(L.addDays(START, 10)));
  assert.equal(L.backupDue(backed, L.addDays(START, 24)), false);
  assert.equal(L.backupDue(backed, L.addDays(START, 25)), true);
  assert.equal(L.bannerFor(d, L.addDays(START, 15)), 'backup');
  const h = L.homeInfo(d, at(L.addDays(START, 1), '20:30'));
  assert.equal(h.next.sessionId, 'B');
  assert.equal(h.next.name, 'Paused bench, back, legs');
  assert.equal(h.next.phaseCue, program.phaseCues['1']);
  assert.equal(h.lastSession.daysAgo, 1);
  assert.equal(h.easyDefault, true);
  assert.equal(h.floor.count, 1);
  assert.equal(h.banner, null);
  assert.equal(h.sleepQuestion, true);
});

test('history across sessions: lateral raise in C uses the A result as last time', () => {
  let d = doRound(fresh(), START);
  const d2 = L.addDays(START, 7);
  d = doSession(d, { date: d2, reps: { lateral_raise: [15, 15, 15] } }); // A round 2 at 7 kg
  const c = L.buildSessionPlan(d, { sessionId: 'C', round: 2, now: at(d2) });
  assert.equal(ex(c, 'lateral_raise').last, '7 × 15, 15, 15');
  assert.equal(ex(c, 'lateral_raise').sets[0].kg, 7); // round 2 rule: round 1 weight (6) x 1.1
  d = doSession(d, { date: L.addDays(d2, 2) });
  d = doSession(d, { date: L.addDays(d2, 4), reps: { lateral_raise: [15, 15, 15, 15] } });
  const a3 = planNext(d, L.addDays(d2, 7));
  assert.equal(ex(a3, 'lateral_raise').sets[0].kg, 8); // all top in C -> +1
});

test('starting a session stores its lines and marks the set-change notice as shown', () => {
  const { d, date } = toRound(fresh(), 6);
  const flagged = doRound(d, date, { A: { elbow: true } });
  const later = at(L.addDays(date, 20));
  const started = L.startSession(flagged, { sessionId: 'C', round: 7, now: later });
  assert.ok(started.active.lines.includes('Arm sets stay as they are: elbow flag.'));
  assert.equal(started.state.asked.setChangeNoticeRound, 7);
  assert.equal(L.buildSessionPlan(started, { sessionId: 'C', round: 7, now: later }).lines.includes('Arm sets stay as they are: elbow flag.'), false);
  assert.equal(L.fmtDay('2026-12-01'), 'Tue 1 Dec');
  assert.equal(L.fmtClock(2730), '45:30');
  assert.equal(L.fmtSet(2.5, 6, 'bodyweight'), 'BW+2.5 × 6');
  assert.equal(L.fmtSet(null, 4, 'practice'), '4 reps');
});
