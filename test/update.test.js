import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as U from '../src/update.js';
import { program, L, START, at, fresh, doRound, planNext, ex } from './helpers.js';

const v2 = (mutate) => { const p = structuredClone(program); p.version = 2; if (mutate) mutate(p); return p; };

test('11. a version-2 program shows its changes, applies and leaves the log untouched; broken JSON changes nothing', () => {
  const d = doRound(fresh(), START);
  const cand = v2((p) => { p.sessions[0].exercises[4].sets = 4; });
  const r = U.checkImport(JSON.stringify(cand), d.program);
  assert.equal(r.ok, true);
  assert.deepEqual(r.changes, ['Version 1 → 2', 'Session A: Lateral raise 3 → 4 sets']);
  const applied = U.applyProgram(d, r.program);
  assert.deepEqual(applied.sessions, d.sessions);
  assert.equal(applied.program.version, 2);
  assert.equal(applied.previousProgram.version, 1);
  assert.equal(applied.state.round, d.state.round);
  assert.equal(applied.state.queuePos, d.state.queuePos);
  assert.equal(ex(planNext(applied, L.addDays(START, 7)), 'lateral_raise').sets.length, 4);
  const broken = U.checkImport('{"schema": 1, "version": 2,', d.program);
  assert.equal(broken.ok, false);
  assert.equal(broken.error, 'That is not valid JSON.');
  const undone = U.undoUpdate(applied);
  assert.equal(undone.program.version, 1);
  assert.equal(undone.previousProgram, null);
  assert.deepEqual(undone.sessions, d.sessions);
  assert.equal(U.undoUpdate(d), d);
});

test('validation refuses wrong schema, same version, unknown ids and insane numbers, in one sentence', () => {
  const cur = program;
  const err = (mutate) => {
    const r = U.checkImport(JSON.stringify(v2(mutate)), cur);
    assert.equal(r.ok, false);
    assert.ok(r.error.endsWith('.') && !r.error.includes('\n'), r.error);
    return r.error;
  };
  assert.match(err((p) => { p.schema = 2; }), /schema is 2/);
  assert.match(err((p) => { p.version = 1; }), /higher than the current 1/);
  assert.match(err((p) => { p.setChanges[0].exercise = 'nope'; }), /unknown exercise nope/);
  assert.match(err((p) => { p.armExercises.push('ghost'); }), /unknown exercise ghost/);
  assert.match(err((p) => { p.sessions[0].exercises[0].sets = 7; }), /sets must be 1 to 6/);
  assert.match(err((p) => { p.sessions[0].exercises[2].reps = [1, 31]; }), /reps must be/);
  assert.match(err((p) => { p.sessions[1].exercises[2].rest = 301; }), /rest must be 0 to 300/);
  assert.match(err((p) => { p.queue = ['A', 'Z']; }), /queue must list existing/);
  assert.match(err((p) => { p.resetTo = { round: 5, next: 'Q' }; }), /resetTo\.next/);
  assert.match(err((p) => { p.sessions[2].exercises[0].type = 'cardio'; }), /unknown type/);
  assert.match(err((p) => { p.time.outBy = '22h'; }), /clock times/);
  assert.match(err((p) => { delete p.bench; }), /bench section is missing/);
  assert.match(err((p) => { p.minimalMode.addToB[0].exercise = 'nope'; }), /minimalMode refers to unknown exercise nope/);
  assert.match(err((p) => { p.sessions[0].exercises.push({ ...p.sessions[0].exercises[0] }); }), /appears twice/);
  assert.equal(U.checkImport('[1,2]', cur).error, 'The pasted text is not a program object.');
  assert.equal(U.validateProgram(v2(), cur).ok, true);
});

test('diff describes additions, removals and field changes in plain words; resetTo moves round and next', () => {
  const d = L.setRound(doRound(fresh(), START), 4);
  const cand = v2((p) => {
    p.name = 'Spring Block';
    p.bench.offsetKg = 2.5;
    p.time.latestStart = '21:00';
    p.sessions[0].exercises.push({ id: 'shrug', name: 'Dumbbell shrug', block: '4', type: 'load', sets: 2, reps: [12, 15], step: 2, rest: 60, cue: '' });
    p.sessions[2].exercises = p.sessions[2].exercises.filter((e) => e.id !== 'face_pull');
    p.sessions[1].exercises[0].factor = 0.8;
    p.sessions[0].exercises[1].reps = [6, 10];
    p.resetTo = { round: 5, next: 'B' };
  });
  const r = U.checkImport(JSON.stringify(cand), d.program);
  assert.equal(r.ok, true, r.error);
  const expected = [
    'Version 1 → 2',
    'Name: "Winter Block: Bench 100, Arms, Pull-ups" → "Spring Block"',
    'Latest start 21:10 → 21:00',
    'Bench offset 0 → 2.5 kg',
    'Session A: Dumbbell shrug added (2 × 12–15, load)',
    'Session C: Face pull (or rear-delt fly) removed',
    'Session B: Paused bench press factor 0.85 → 0.8',
    'Session A: Pull-up, strict reps 5–8 → 6–10',
    'Round and next session reset to round 5, Session B',
  ];
  for (const line of expected) assert.ok(r.changes.includes(line), `${line}\n---\n${r.changes.join('\n')}`);
  assert.equal(r.changes.length, expected.length);
  const applied = U.applyProgram(d, r.program);
  assert.equal(applied.state.round, 5);
  assert.equal(L.nextSession(applied).sessionId, 'B');
  assert.equal('resetTo' in applied.program, false);
  const p = L.buildSessionPlan(applied, { sessionId: 'A', round: 5, now: at(START) });
  assert.equal(ex(p, 'shrug').enter, true);
  assert.equal(ex(p, 'shrug').last, '');
  assert.deepEqual(U.diffProgram(program, v2()), ['Version 1 → 2', 'No other changes']);
});

test('apply keeps the same next session when the queue changes; minimal mode turns off if the program drops it', () => {
  let d = doRound(fresh(), START);
  d = L.setNextSession(d, 'C');
  const applied = U.applyProgram(d, v2((p) => { p.queue = ['B', 'C', 'A']; }));
  assert.equal(L.nextSession(applied).sessionId, 'C');
  const mm = L.setMinimalMode(d, true);
  const noMin = U.applyProgram(mm, v2((p) => { delete p.minimalMode; }));
  assert.equal(noMin.state.minimalMode, false);
  assert.deepEqual(L.queueFor(noMin.program, noMin.state), ['A', 'B', 'C']);
});
