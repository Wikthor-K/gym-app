// Test helpers: drive the real API to simulate sessions and rounds.
import program from '../src/program.js';
import * as L from '../src/logic.js';

export { program, L };
export const START = '2026-11-16'; // Monday, program start
export const at = (date, time = '21:00') => `${date}T${time}:00`;

// Weights typed by hand in round 1 (no targets there).
export const DEFAULT_KG = {
  oh_tri_ext: 10, incline_curl: 10, lateral_raise: 6, chest_row: 40, leg_press: 100, rdl: 60, calf_raise: 40,
  ez_curl: 20, oh_cable_ext: 15, face_pull: 15, hammer_curl: 10, pushdown: 15,
};

export function fresh(now = at(START, '20:00')) { return L.createData(program, now); }

export function planNext(d, date = START, time = '21:00', extra = {}) {
  const n = L.nextSession(d);
  return L.buildSessionPlan(d, { sessionId: n.sessionId, round: n.round, now: at(date, time), ...extra });
}
export const ex = (plan, id) => plan.exercises.find((e) => e.id === id);

// Performs the next (or given) session: every planned set is confirmed with the prefilled target,
// unless `reps[exId][i]` or `kg[exId]` override it. Optional sets are skipped unless reps are given.
export function doSession(data, opts = {}) {
  const { date, start = '21:00', end = '21:50', easy = false, short = false, reps = {}, kg = {}, note = '', elbow = false, armCm = null } = opts;
  const next = L.nextSession(data);
  const sessionId = opts.sessionId ?? next.sessionId;
  const round = opts.round ?? next.round;
  const now = at(date, start);
  let d = L.startSession(data, { sessionId, round, easy, short, now });
  const plan = L.buildSessionPlan(d, { sessionId, round, easy, short, now });
  for (const slot of plan.order) {
    const e = plan.exercises.find((x) => x.id === slot.ex);
    const t = e.sets[slot.n - 1];
    const over = reps[slot.ex] && reps[slot.ex][slot.n - 1] != null ? reps[slot.ex][slot.n - 1] : null;
    if (t.optional && over == null) continue;
    const r = over != null ? over : t.reps;
    let w = kg[slot.ex] != null ? kg[slot.ex] : t.kg;
    if (w == null) w = e.type === 'load' || e.type === 'derived' ? (DEFAULT_KG[slot.ex] ?? 20) : 0;
    d = L.confirmSet(d, { ex: slot.ex, n: slot.n, kg: w, reps: r });
  }
  return L.finishSession(d, { now: at(date, end), note, elbow, armCm });
}

// One full pass through the queue, sessions two days apart starting at `date`. perSession = { A: {...opts} }.
export function doRound(data, date, perSession = {}) {
  let d = data;
  let day = date;
  const q = L.queueFor(d.program, d.state);
  for (let i = 0; i < q.length; i++) {
    const id = L.nextSession(d).sessionId;
    d = doSession(d, { date: day, ...(perSession[id] || {}) });
    day = L.addDays(day, 2);
  }
  return d;
}

// Rounds one week apart until `round` is next. Bench in A gets `benchReps` (5,5,5,4 = pointer +1 per build round).
export function toRound(data, round, benchReps = [5, 5, 5, 4]) {
  let d = data;
  let date = START;
  while (L.nextSession(d).round < round) {
    d = doRound(d, date, { A: { reps: { bench: benchReps } } });
    date = L.addDays(date, 7);
  }
  return { d, date };
}
