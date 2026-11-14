// All program logic as pure functions. No DOM, no clock, no storage.
//
// Conventions
//   stamp  "YYYY-MM-DDTHH:MM:SS"  local wall-clock time, as the user experiences it
//   date   "YYYY-MM-DD"           local calendar day
//   time   "HH:MM"                local clock time
// Functions that change data return a new data object and never mutate the input.

export const FORMAT = 1;
export const CHECKIN_SESSION = 'A';      // "Session A shows: Film one pull-up set..."
export const MEASURE_SESSION = 'C';      // "After Session C, ask for flexed arm (cm)"
export const MINIMAL_ADD_SESSION = 'B';  // minimalMode.addToB
export const BEYOND_LIST_STEP_KG = 2.5;  // bench path past the end of bench.build
export const OUT_BY_WARNING_MINUTES = 15;
export const BACKUP_DUE_DAYS = 14;
export const ELBOW_RULE_DAYS = 14;

const clone = (x) => (typeof structuredClone === 'function' ? structuredClone(x) : JSON.parse(JSON.stringify(x)));
const pad = (n) => String(n).padStart(2, '0');
const plus = (a, b) => Number((a + b).toFixed(3));

// ---------------------------------------------------------------- time helpers

export function dateOf(stamp) { return stamp.slice(0, 10); }
export function timeOf(stamp) { return stamp.slice(11, 16); }
export function minutesOf(time) { const [h, m] = time.split(':').map(Number); return h * 60 + m; }
export function timeFromMinutes(mins) { const m = ((mins % 1440) + 1440) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; }
export function dayNumber(date) { const [y, m, d] = date.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 86400000); }
export function dayDiff(from, to) { return dayNumber(to) - dayNumber(from); }
export function addDays(date, n) { return new Date((dayNumber(date) + n) * 86400000).toISOString().slice(0, 10); }
export function weekday(date) { return (dayNumber(date) + 3) % 7; } // Monday = 0
export function mondayOf(date) { return addDays(date, -weekday(date)); }
export function stampSeconds(stamp) {
  const [h, m, s] = stamp.slice(11, 19).split(':').map(Number);
  return dayNumber(dateOf(stamp)) * 86400 + h * 3600 + m * 60 + (s || 0);
}
export function elapsedSeconds(startStamp, nowStamp) { return Math.max(0, stampSeconds(nowStamp) - stampSeconds(startStamp)); }
// The only place local Date getters are used; the UI calls it with `new Date()`.
export function stampOf(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

// ---------------------------------------------------------------- formatting

export function fmtKg(kg) { return Number.isInteger(kg) ? String(kg) : String(Number(kg.toFixed(2))); }
export function roundToStep(x, step) { return step ? Number((Math.round(x / step) * step).toFixed(3)) : Number(x.toFixed(2)); }
export function fmtRange([lo, hi]) { return lo === hi ? String(lo) : `${lo}–${hi}`; }
export function isBodyweightType(type) { return type === 'bodyweight' || type === 'practice'; }
export function fmtDone(sets, type) {
  if (!sets.length) return '';
  const bw = isBodyweightType(type);
  const label = (kg) => (bw ? (kg ? `BW+${fmtKg(kg)}` : 'BW') : fmtKg(kg || 0));
  const kgs = sets.map((s) => s.kg || 0);
  if (kgs.every((k) => k === kgs[0])) return `${label(kgs[0])} × ${sets.map((s) => s.reps).join(', ')}`;
  return sets.map((s) => `${label(s.kg || 0)} × ${s.reps}`).join(', ');
}

// ---------------------------------------------------------------- program accessors

export function roundKind(program, round) {
  const r = program.rounds;
  if ((r.reentry || []).includes(round)) return 'reentry';
  if (round === r.deload) return 'deload';
  if (round === r.test) return 'test';
  return 'build';
}
export function firstReentryRound(program) { return (program.rounds.reentry || [])[0]; }
export function secondReentryRound(program) { return (program.rounds.reentry || [])[1]; }
export function sessionDef(program, id) { return program.sessions.find((s) => s.id === id) || null; }
export function exerciseDef(program, exId) {
  for (const s of program.sessions) { const e = s.exercises.find((x) => x.id === exId); if (e) return e; }
  return null;
}
export function exerciseName(program, exId) { const e = exerciseDef(program, exId); return e ? e.name : exId; }
export function blockNumber(block) { const m = String(block).match(/^\d+/); return m ? m[0] : String(block); }
export function queueFor(program, state) {
  return state.minimalMode && program.minimalMode && program.minimalMode.queue ? program.minimalMode.queue : program.queue;
}
export function exercisesFor(program, state, sessionId) {
  const def = sessionDef(program, sessionId);
  if (!def) return [];
  const list = def.exercises.map((e) => ({ ...e }));
  if (state.minimalMode && program.minimalMode && sessionId === MINIMAL_ADD_SESSION) {
    for (const add of program.minimalMode.addToB || []) {
      const base = exerciseDef(program, add.exercise);
      if (base) list.push({ ...base, block: add.block, sets: add.sets });
    }
  }
  return list;
}
export function benchExerciseId(program, sessionId) {
  const def = sessionDef(program, sessionId);
  const e = def && def.exercises.find((x) => x.type === 'bench_path');
  return e ? e.id : null;
}

// ---------------------------------------------------------------- data

export function createData(program, now) {
  const p = clone(program);
  if (p.bench && p.bench.offsetKg == null) p.bench.offsetKg = 0;
  return {
    format: FORMAT,
    installedAt: now,
    program: p,
    previousProgram: null,
    state: {
      round: 1, queuePos: 0, minimalMode: false, lastReportAt: null, lastBackupAt: null,
      asked: { deloadSkipRound: null, minimalOffered: false, blockFinishedRound: null, setChangeNoticeRound: null },
    },
    active: null,
    sessions: [],
    bodyweight: [],
    sleep: [],
  };
}

export function nextSession(data) {
  const q = queueFor(data.program, data.state);
  const pos = Math.min(data.state.queuePos, q.length - 1);
  return { sessionId: q[pos], round: data.state.round, kind: roundKind(data.program, data.state.round) };
}

// ---------------------------------------------------------------- history

function sortedSets(session, exId) { return session.sets.filter((s) => s.ex === exId).sort((a, b) => a.n - b.n); }
export function occurrences(data, exId) {
  const out = [];
  for (let i = data.sessions.length - 1; i >= 0; i--) {
    const sets = sortedSets(data.sessions[i], exId);
    if (sets.length) out.push({ session: data.sessions[i], sets });
  }
  return out;
}
export function countsForProgression(session) { return !session.easy && session.kind !== 'deload' && session.kind !== 'test'; }
export function lastTime(data, exId) { return occurrences(data, exId)[0] || null; }
export function progressionRef(data, exId) { return occurrences(data, exId).find((o) => countsForProgression(o.session)) || null; }
function occurrenceInRound(data, exId, round) { return occurrences(data, exId).find((o) => o.session.round === round && countsForProgression(o.session)) || null; }
const workingKg = (sets) => Math.max(...sets.map((s) => s.kg || 0));
const maxReps = (sets) => Math.max(...sets.map((s) => s.reps));

// ---------------------------------------------------------------- elbow and set counts

export function elbowActive(data, nowDate) {
  return data.sessions.some((s) => { const d = dayDiff(dateOf(s.start), nowDate); return s.elbow && d >= 0 && d <= ELBOW_RULE_DAYS; });
}
export function setChangesBlocked(data, round) {
  return data.sessions.some((s) => s.elbow && (s.round === round - 1 || s.round === round - 2));
}
function applicableSetChanges(program, sessionId, exId, round) {
  return (program.setChanges || [])
    .filter((c) => c.session === sessionId && c.exercise === exId && round >= c.fromRound)
    .sort((a, b) => a.fromRound - b.fromRound);
}
export function setCountFor(data, sessionId, ex, ctx) {
  const { program } = data;
  let n = ex.sets;
  const changes = applicableSetChanges(program, sessionId, ex.id, ctx.round);
  if (changes.length && !ctx.blocked) n = changes[changes.length - 1].sets;
  if (ctx.elbowActive && (program.armExercises || []).includes(ex.id)) n = Math.max(1, n - 1);
  if (ctx.kind === 'reentry' && ctx.round === firstReentryRound(program)) n = Math.min(n, 2);
  if (ctx.kind === 'deload' || ctx.kind === 'test') n = Math.min(n, 2);
  return n;
}

// ---------------------------------------------------------------- bench path

// Replays the log: only build-round, non-easy sessions move the pointer.
export function benchReplay(data) {
  const { program } = data;
  const b = program.bench || {};
  const build = b.build || [];
  const offset = b.offsetKg || 0;
  const table = (i) => plus(build[i], offset);
  let pointer = 0;
  let kg = build.length ? table(0) : offset;
  let lastBuildKg = null;
  for (const s of data.sessions) {
    if (s.kind !== 'build' || s.easy) continue;
    const exId = benchExerciseId(program, s.sessionId);
    if (!exId) continue;
    const sets = sortedSets(s, exId);
    if (!sets.length) continue;
    const ex = exerciseDef(program, exId);
    const [lo, hi] = ex && ex.reps ? ex.reps : [3, 5];
    const lifted = workingKg(sets);
    lastBuildKg = lifted;
    const under = sets.some((x) => x.reps < lo);
    const allTop = sets.every((x) => x.reps >= hi);
    if (under) { if (pointer >= build.length) kg = lifted; continue; }
    if (allTop) {
      if (pointer < build.length) {
        let j = pointer + 1;
        while (j < build.length && table(j) <= lifted) j++;
        if (j < build.length) { pointer = j; kg = table(j); } else { pointer = build.length; kg = plus(lifted, BEYOND_LIST_STEP_KG); }
      } else kg = plus(lifted, BEYOND_LIST_STEP_KG);
    } else if (pointer + 1 < build.length) { pointer += 1; kg = table(pointer); } else { pointer = build.length; kg = lifted; }
  }
  return { pointer, kg, lastBuildKg, pastEnd: pointer >= build.length };
}

export function benchPlan(data, round) {
  const { program } = data;
  const b = program.bench || {};
  const offset = b.offsetKg || 0;
  const kind = roundKind(program, round);
  const replay = benchReplay(data);
  if (kind === 'reentry') {
    const e = (b.reentry || []).find((r) => r.round === round);
    if (e) return { kind, kg: plus(e.kg, offset), sets: e.sets, reps: e.reps };
  }
  if (kind === 'deload' && b.deload) return { kind, kg: plus(b.deload.kg, offset), sets: b.deload.sets, reps: b.deload.reps };
  if (kind === 'test' && b.test) {
    const base = replay.lastBuildKg != null ? replay.lastBuildKg : replay.kg;
    return {
      kind, kg: base, base,
      singles: (b.test.singlesOffsetKg || []).map((o) => plus(base, o)),
      optional: (b.test.optionalOffsetKg || []).map((o) => plus(base, o)),
    };
  }
  return { kind: 'build', kg: replay.kg, sets: null, reps: null, pointer: replay.pointer, pastEnd: replay.pastEnd };
}

// ---------------------------------------------------------------- targets

const fixedSets = (n, kg, reps) => Array.from({ length: n }, () => ({ kg, reps }));
const repeatLast = (last, n) => Array.from({ length: n }, (_, i) => { const s = last.sets[Math.min(i, last.sets.length - 1)]; return { kg: s.kg, reps: s.reps }; });
const beatSets = (ref, n, kg) => Array.from({ length: n }, (_, i) => ({ kg, reps: ref.sets[Math.min(i, ref.sets.length - 1)].reps }));

// ctx: { round, kind, easy, n, bench, first, second }
export function targetFor(data, ex, ctx) {
  const [lo, hi] = ex.reps;
  const n = ctx.n;
  const bw = isBodyweightType(ex.type);
  const last = lastTime(data, ex.id);
  const at = (kg) => (kg == null ? '' : bw ? (kg ? ` @ BW+${fmtKg(kg)}` : '') : ` @ ${fmtKg(kg)}`);
  const head = `${n} × ${fmtRange(ex.reps)}`;
  const isFirst = ctx.kind === 'reentry' && ctx.round === ctx.first;
  const isSecond = ctx.kind === 'reentry' && ctx.round === ctx.second;

  if (ctx.easy && last) return { sets: repeatLast(last, n), text: `Repeat: ${fmtDone(last.sets, ex.type)}` };

  if (ex.type === 'practice') return { sets: fixedSets(n, null, lo), text: head };

  if (ex.type === 'bench_path') {
    const b = ctx.bench;
    if (b.kind === 'reentry' || b.kind === 'deload') {
      const count = b.sets || n;
      return { sets: fixedSets(count, b.kg, b.reps[1]), text: `${count} × ${fmtRange(b.reps)} @ ${fmtKg(b.kg)}` };
    }
    return { sets: fixedSets(n, b.kg, hi), text: `${head} @ ${fmtKg(b.kg)}` };
  }

  if (ex.type === 'derived') {
    if (ctx.kind === 'deload' && last) { const w = workingKg(last.sets); return { sets: fixedSets(n, w, lo), text: `${n} × ${lo}${at(w)}` }; }
    const w = roundToStep((ex.factor || 1) * ctx.bench.kg, ex.step);
    return { sets: fixedSets(n, w, lo), text: `${head}${at(w)}` };
  }

  if (ex.type === 'bodyweight') {
    if (ctx.kind === 'deload') { const a = last ? workingKg(last.sets) : 0; return { sets: fixedSets(n, a, lo), text: `${n} × ${lo}${at(a)}` }; }
    if (isFirst) return { sets: fixedSets(n, 0, lo), text: head };
    if (isSecond) {
      const r1 = occurrenceInRound(data, ex.id, ctx.first);
      if (r1) { const a = workingKg(r1.sets); const reps = maxReps(r1.sets); return { sets: fixedSets(n, a, reps), text: `${n} × ${reps}${at(a)}` }; }
    }
    const ref = progressionRef(data, ex.id);
    if (!ref) return { sets: fixedSets(n, 0, lo), text: head };
    const a = workingKg(ref.sets);
    if (ref.sets.every((s) => s.reps >= hi)) { const t = roundToStep(a + ex.step, ex.step); return { sets: fixedSets(n, t, lo), text: `${head}${at(t)}` }; }
    return { sets: beatSets(ref, n, a), text: `${head}${at(a)} · beat last time` };
  }

  // type 'load'
  const fromBench = () => {
    const w = roundToStep(ctx.bench.kg + ex.firstOffsetKg, ex.step);
    return { sets: fixedSets(n, w, lo), text: `${head}${at(w)}` };
  };
  if (ctx.kind === 'deload') {
    const w = last ? workingKg(last.sets) : null;
    return { sets: fixedSets(n, w, lo), text: w == null ? `${n} × ${lo}` : `${n} × ${lo}${at(w)}`, enter: w == null };
  }
  if (isFirst) {
    if (ex.firstOffsetKg != null) return fromBench();
    return { sets: fixedSets(n, null, lo), text: head, enter: true };
  }
  if (isSecond) {
    const r1 = occurrenceInRound(data, ex.id, ctx.first);
    if (r1) { const w = roundToStep(workingKg(r1.sets) * 1.1, ex.step); return { sets: fixedSets(n, w, lo), text: `${head}${at(w)}` }; }
  }
  const ref = progressionRef(data, ex.id);
  if (!ref) {
    if (ex.firstOffsetKg != null) return fromBench();
    return { sets: fixedSets(n, null, lo), text: head, enter: true };
  }
  const w = workingKg(ref.sets);
  if (ref.sets.every((s) => s.reps >= hi)) { const t = roundToStep(w + ex.step, ex.step); return { sets: fixedSets(n, t, lo), text: `${head}${at(t)}` }; }
  return { sets: beatSets(ref, n, w), text: `${head}${at(w)} · beat last time` };
}

// ---------------------------------------------------------------- session plan

function sessionTag(session) {
  if (session.easy) return ' (easy)';
  if (session.kind === 'deload') return ' (deload)';
  if (session.kind === 'test') return ' (test)';
  return '';
}
function lastText(data, exId, type) { const l = lastTime(data, exId); return l ? fmtDone(l.sets, type) + sessionTag(l.session) : ''; }

export function executionOrder(exercises) {
  const groups = [];
  const byKey = new Map();
  for (const ex of exercises) {
    const key = blockNumber(ex.block);
    if (!byKey.has(key)) { byKey.set(key, []); groups.push(byKey.get(key)); }
    byKey.get(key).push(ex);
  }
  const order = [];
  for (const g of groups) {
    const max = Math.max(...g.map((e) => e.sets.length));
    for (let i = 0; i < max; i++) for (const e of g) if (i < e.sets.length) order.push({ ex: e.id, n: i + 1 });
  }
  return order;
}

function testSessionA(data, defs, bench) {
  const benchEx = defs.find((e) => e.type === 'bench_path');
  const pull = defs.find((e) => e.type === 'bodyweight');
  const out = [];
  const singles = bench.singles.map((kg) => ({ kg, reps: 1 }));
  const optional = bench.optional.map((kg) => ({ kg, reps: 1, optional: true }));
  out.push({
    id: benchEx.id, name: benchEx.name, cue: benchEx.cue || '', block: '1', type: benchEx.type, range: [1, 1],
    step: benchEx.step || 0, rest: benchEx.rest || 0, sets: singles.concat(optional),
    target: `Singles @ ${bench.singles.map(fmtKg).join(', ')}` + (optional.length ? ` · optional ${bench.optional.map(fmtKg).join(', ')}` : ''),
    enter: false, last: lastText(data, benchEx.id, benchEx.type),
    line: optional.length ? 'Only if the last single moved fast. No grinding without a spotter.' : '',
  });
  if (pull) {
    const last = lastTime(data, pull.id);
    out.push({
      id: pull.id, name: pull.name, cue: pull.cue || '', block: '2', type: pull.type, range: pull.reps,
      step: pull.step || 0, rest: pull.rest || 0, sets: [{ kg: 0, reps: last ? maxReps(last.sets) : pull.reps[0] }],
      target: 'One maximum set', enter: false, last: lastText(data, pull.id, pull.type), line: 'Film it from the side.',
    });
  }
  return out;
}

// opts: { sessionId, round, easy, short, now }
export function buildSessionPlan(data, opts) {
  const { sessionId, round, now } = opts;
  const easy = !!opts.easy;
  const short = !!opts.short;
  const { program, state } = data;
  const def = sessionDef(program, sessionId);
  if (!def) throw new Error(`Unknown session ${sessionId}`);
  const kind = roundKind(program, round);
  const nowDate = dateOf(now);
  const first = firstReentryRound(program);
  const second = secondReentryRound(program);
  const bench = benchPlan(data, round);
  const elbow = elbowActive(data, nowDate);
  const blocked = setChangesBlocked(data, round);
  let defs = exercisesFor(program, state, sessionId);
  if (short && def.shortVersionDropsBlocks) defs = defs.filter((e) => !def.shortVersionDropsBlocks.includes(blockNumber(e.block)));

  const lines = [];
  const cue = program.phaseCues && program.phaseCues[String(round)];
  if (cue) lines.push(cue);
  if (easy) lines.push("Easy day: repeat last time's numbers.");
  const arm = new Set(program.armExercises || []);
  if (elbow && defs.some((e) => arm.has(e.id))) lines.push('Elbow rule: cable curl instead of the EZ-bar, one set fewer on arm work.');
  let setChangeNotice = false;
  if (blocked && defs.some((e) => applicableSetChanges(program, sessionId, e.id, round).length)) {
    setChangeNotice = true;
    if (state.asked.setChangeNoticeRound !== round) lines.push('Arm sets stay as they are: elbow flag.');
  }
  if ((program.rounds.checkIn || []).includes(round) && sessionId === CHECKIN_SESSION) lines.push('Film one pull-up set from the side today.');

  let exercises;
  if (kind === 'test' && defs.some((e) => e.type === 'bench_path')) {
    exercises = testSessionA(data, defs, bench);
  } else {
    exercises = defs.map((ex) => {
      const n = setCountFor(data, sessionId, ex, { round, kind, blocked, elbowActive: elbow });
      const t = targetFor(data, ex, { round, kind, easy, n, bench, first, second });
      return {
        id: ex.id, name: ex.name, cue: ex.cue || '', block: ex.block, type: ex.type, range: ex.reps,
        step: ex.step || 0, rest: ex.rest || 0, sets: t.sets, target: t.text, enter: !!t.enter,
        last: lastText(data, ex.id, ex.type), line: '',
      };
    });
  }
  return { sessionId, name: def.name, round, kind, easy, short, lines, exercises, order: executionOrder(exercises), setChangeNotice, minutes: def.minutes || null };
}

export function nextSlot(plan, sets) {
  const done = new Set(sets.map((s) => `${s.ex}#${s.n}`));
  return plan.order.find((o) => !done.has(`${o.ex}#${o.n}`)) || null;
}
// Prefill: what I just did on the previous set of the same exercise, else the plan's target.
export function prefillFor(plan, sets, slot) {
  const ex = plan.exercises.find((e) => e.id === slot.ex);
  const t = ex.sets[slot.n - 1];
  const prev = sets.find((s) => s.ex === slot.ex && s.n === slot.n - 1);
  if (prev && plan.kind !== 'test') return { kg: prev.kg, reps: prev.reps };
  return { kg: t.kg, reps: t.reps };
}

// ---------------------------------------------------------------- session lifecycle

export function startSession(data, { sessionId, round, easy = false, short = false, now }) {
  const d = clone(data);
  const plan = buildSessionPlan(d, { sessionId, round, easy, short, now });
  d.active = {
    sessionId, round, kind: plan.kind, start: now, easy: !!easy, short: !!short, sets: [],
    targets: Object.fromEntries(plan.exercises.map((e) => [e.id, e.target])),
    lines: plan.lines, restEndsAt: null, restSeconds: null, editing: null,
  };
  // "say so once": starting a session that carries the set-change notice marks it as shown
  if (plan.setChangeNotice) d.state.asked.setChangeNoticeRound = round;
  return d;
}
export function confirmSet(data, { ex, n, kg, reps }, restEndsAt = null, restSeconds = null) {
  const d = clone(data);
  const a = d.active;
  if (!a) throw new Error('No active session');
  const set = { ex, n, kg: kg == null ? null : Number(kg), reps: Number(reps) };
  const i = a.sets.findIndex((s) => s.ex === ex && s.n === n);
  if (i >= 0) a.sets[i] = set; else a.sets.push(set);
  a.restEndsAt = restEndsAt;
  a.restSeconds = restSeconds;
  return d;
}
export function removeSet(data, ex, n) {
  const d = clone(data);
  d.active.sets = d.active.sets.filter((s) => !(s.ex === ex && s.n === n));
  return d;
}
export function clearRest(data) { const d = clone(data); if (d.active) { d.active.restEndsAt = null; d.active.restSeconds = null; } return d; }

function advanceQueue(d) {
  const q = queueFor(d.program, d.state);
  d.state.queuePos += 1;
  if (d.state.queuePos >= q.length) { d.state.queuePos = 0; d.state.round += 1; }
}
export function finishSession(data, { now, note = '', elbow = false, armCm = null }) {
  const d = clone(data);
  const a = d.active;
  if (!a) throw new Error('No active session');
  const entry = {
    sessionId: a.sessionId, round: a.round, kind: a.kind, start: a.start, end: a.editing != null ? a.end : now,
    easy: !!a.easy, short: !!a.short, sets: a.sets.slice().sort((x, y) => (x.ex === y.ex ? x.n - y.n : 0)),
    targets: a.targets || {}, note: note || '', elbow: !!elbow, armCm: armCm == null || armCm === '' ? null : Number(armCm),
  };
  if (a.editing != null && d.sessions[a.editing]) d.sessions[a.editing] = entry;
  else { d.sessions.push(entry); advanceQueue(d); }
  d.active = null;
  return d;
}
export function discardSession(data) { const d = clone(data); d.active = null; return d; }
export function editLastSession(data) {
  const d = clone(data);
  const i = d.sessions.length - 1;
  if (i < 0) return d;
  d.active = { ...clone(d.sessions[i]), editing: i, restEndsAt: null, restSeconds: null };
  return d;
}
export function deleteLastSession(data) {
  const d = clone(data);
  const last = d.sessions.pop();
  if (!last) return d;
  d.state.round = last.round;
  const idx = queueFor(d.program, d.state).indexOf(last.sessionId);
  d.state.queuePos = idx >= 0 ? idx : 0;
  return d;
}

// ---------------------------------------------------------------- manual overrides

export function setRound(data, round) { const d = clone(data); d.state.round = Math.max(1, Math.floor(Number(round) || 1)); return d; }
export function setNextSession(data, sessionId) {
  const d = clone(data);
  const idx = queueFor(d.program, d.state).indexOf(sessionId);
  if (idx >= 0) d.state.queuePos = idx;
  return d;
}
export function skipDeload(data) {
  const d = clone(data);
  if (roundKind(d.program, d.state.round) === 'deload') { d.state.round += 1; d.state.queuePos = 0; }
  return d;
}
export function startTestRound(data) { const d = clone(data); d.state.round = d.program.rounds.test; d.state.queuePos = 0; return d; }
export function setBenchOffset(data, kg) { const d = clone(data); d.program.bench.offsetKg = Number(kg) || 0; return d; }
export function setMinimalMode(data, on) {
  const d = clone(data);
  d.state.minimalMode = !!on;
  d.state.asked.minimalOffered = true;
  if (d.state.queuePos >= queueFor(d.program, d.state).length) d.state.queuePos = 0;
  return d;
}
export function markSetChangeNoticeShown(data, round) { const d = clone(data); d.state.asked.setChangeNoticeRound = round; return d; }
export function dismissMinimalOffer(data) { const d = clone(data); d.state.asked.minimalOffered = true; return d; }
export function dismissBlockFinished(data) { const d = clone(data); d.state.asked.blockFinishedRound = d.program.rounds.test; return d; }
export function markReported(data, now) { const d = clone(data); d.state.lastReportAt = now; return d; }
export function markBackedUp(data, now) { const d = clone(data); d.state.lastBackupAt = now; return d; }

// ---------------------------------------------------------------- deload skip

export function deloadSkipOffer(data) {
  const { program, state } = data;
  const dl = program.rounds.deload;
  if (dl == null || state.round !== dl || state.queuePos !== 0) return false;
  if (state.asked.deloadSkipRound === dl) return false;
  const since = data.sessions.filter((s) => s.round >= dl - 2).map((s) => dateOf(s.start)).sort();
  for (let i = 1; i < since.length; i++) if (dayDiff(since[i - 1], since[i]) >= 5) return true;
  return false;
}
export function acceptDeloadSkip(data) {
  const d = clone(data);
  const dl = d.program.rounds.deload;
  d.state.round = dl + 1; d.state.queuePos = 0; d.state.asked.deloadSkipRound = dl;
  return d;
}
export function declineDeloadSkip(data) { const d = clone(data); d.state.asked.deloadSkipRound = d.program.rounds.deload; return d; }

// ---------------------------------------------------------------- home: clock, easy day, floor, minimal, backup, block

export function clockRules(program, sessionId, now) {
  const t = minutesOf(timeOf(now));
  const def = sessionDef(program, sessionId);
  const late = t > minutesOf(program.time.latestStart);
  const shortPreselected = !!(def && def.shortVersionDropsBlocks) && t >= minutesOf(program.time.shortVersionFrom);
  return { late, lateText: `You won't be out by ${program.time.outBy}. Take tomorrow?`, shortPreselected };
}
export function outByLine(program, now) {
  const t = minutesOf(timeOf(now));
  return t >= minutesOf(program.time.outBy) - OUT_BY_WARNING_MINUTES ? `Out by ${program.time.outBy}` : null;
}
export function lastSessionInfo(data, nowDate) {
  const s = data.sessions[data.sessions.length - 1];
  if (!s) return null;
  return { sessionId: s.sessionId, round: s.round, date: dateOf(s.start), daysAgo: dayDiff(dateOf(s.start), nowDate) };
}
export function easyDayDefault(data, nowDate) {
  const info = lastSessionInfo(data, nowDate);
  return !!info && info.daysAgo === 1;
}
export function sessionsBetween(data, fromDate, toDate) {
  return data.sessions.filter((s) => { const d = dateOf(s.start); return d >= fromDate && d <= toDate; });
}
export function blockAgeDays(data, nowDate) { return dayDiff(data.program.start || dateOf(data.installedAt), nowDate); }
export function floorStatus(data, nowDate) {
  const count = sessionsBetween(data, addDays(nowDate, -6), nowDate).length;
  const amber = count < 2 && blockAgeDays(data, nowDate) >= 7;
  return { count, amber, text: `Last 7 days: ${count} session${count === 1 ? '' : 's'}`, floorText: amber ? 'Floor is two in seven days.' : '' };
}
export function minimalModeOffer(data, nowDate) {
  const { program, state } = data;
  if (state.minimalMode || state.asked.minimalOffered || !program.minimalMode) return false;
  if (blockAgeDays(data, nowDate) < 14) return false;
  const recent = sessionsBetween(data, addDays(nowDate, -6), nowDate).length;
  const before = sessionsBetween(data, addDays(nowDate, -13), addDays(nowDate, -7)).length;
  return recent < 2 && before < 2;
}
export function backupDue(data, nowDate) {
  if (!data.sessions.length && !data.bodyweight.length) return false;
  const ref = data.state.lastBackupAt ? dateOf(data.state.lastBackupAt) : dateOf(data.installedAt);
  return dayDiff(ref, nowDate) > BACKUP_DUE_DAYS;
}
export function blockFinished(data) {
  const t = data.program.rounds.test;
  return t != null && data.state.round > t && data.state.asked.blockFinishedRound !== t;
}
export function bannerFor(data, nowDate) {
  if (deloadSkipOffer(data)) return 'deloadSkip';
  if (blockFinished(data)) return 'blockFinished';
  if (backupDue(data, nowDate)) return 'backup';
  if (minimalModeOffer(data, nowDate)) return 'minimal';
  return null;
}
export function checkIns(data, round) {
  const on = (data.program.rounds.checkIn || []).includes(round);
  return { film: on, measure: on };
}

// ---------------------------------------------------------------- bodyweight

export function addBodyweight(data, date, kg) {
  const d = clone(data);
  const v = Number(kg);
  d.bodyweight = d.bodyweight.filter((e) => e.date !== date);
  if (Number.isFinite(v) && v > 0) d.bodyweight.push({ date, kg: v });
  d.bodyweight.sort((a, b) => (a.date < b.date ? -1 : 1));
  return d;
}
function weekStats(entries, monday) {
  const arr = entries.filter((e) => mondayOf(e.date) === monday);
  const avg = arr.length ? Number((arr.reduce((s, e) => s + e.kg, 0) / arr.length).toFixed(2)) : null;
  return { monday, avg, n: arr.length, valid: arr.length >= 3 };
}
export function bodyweightSummary(data, nowDate) {
  const thisMon = mondayOf(nowDate);
  const thisWeek = weekStats(data.bodyweight, thisMon);
  const lastWeek = weekStats(data.bodyweight, addDays(thisMon, -7));
  const prevWeek = weekStats(data.bodyweight, addDays(thisMon, -14));
  let gain = null;
  if (thisWeek.valid && lastWeek.valid) gain = Number((thisWeek.avg - lastWeek.avg).toFixed(2));
  else if (lastWeek.valid && prevWeek.valid) gain = Number((lastWeek.avg - prevWeek.avg).toFixed(2));
  let advice = null;
  if (gain != null && gain > 0.4) advice = 'Take about 150 kcal off.';
  else if (gain != null && gain < 0.1) advice = 'Add about 150 kcal a day.';
  const today = data.bodyweight.find((e) => e.date === nowDate) || null;
  return { thisWeek, lastWeek, gain, advice, target: '+0.25 kg a week', today: today ? today.kg : null };
}

// ---------------------------------------------------------------- sleep check

export function sleepActive(data) { return (data.program.rounds.sleepCheck || []).includes(data.state.round); }
export function addSleep(data, date, time) {
  const d = clone(data);
  d.sleep = d.sleep.filter((e) => e.date !== date);
  if (time) d.sleep.push({ date, time });
  d.sleep.sort((a, b) => (a.date < b.date ? -1 : 1));
  return d;
}
// Times after midnight count as the same night: "00:30" -> 24:30.
function nightMinutes(time) { const m = minutesOf(time); return m < 12 * 60 ? m + 1440 : m; }
export function sleepSummary(data) {
  const sessionDates = new Set(data.sessions.map((s) => dateOf(s.start)));
  const gym = [];
  const other = [];
  for (const e of data.sleep) (sessionDates.has(addDays(e.date, -1)) ? gym : other).push(nightMinutes(e.time));
  const avg = (arr) => (arr.length ? Math.round(arr.reduce((s, x) => s + x, 0) / arr.length) : null);
  const g = avg(gym);
  const o = avg(other);
  const warning = gym.length >= 3 && other.length >= 3 && (g > nightMinutes('00:30') || g >= o + 30)
    ? 'Gym nights are costing sleep. Start at 20:00–20:30 or move one weeknight session to the daytime.' : null;
  return {
    gym: { n: gym.length, avg: g == null ? null : timeFromMinutes(g) },
    other: { n: other.length, avg: o == null ? null : timeFromMinutes(o) },
    warning,
  };
}

// ---------------------------------------------------------------- home summary

export function homeInfo(data, now) {
  const nowDate = dateOf(now);
  const next = nextSession(data);
  const def = sessionDef(data.program, next.sessionId);
  return {
    next: { ...next, name: def ? def.name : next.sessionId, minutes: def ? def.minutes : null, phaseCue: (data.program.phaseCues || {})[String(next.round)] || '' },
    lastSession: lastSessionInfo(data, nowDate),
    floor: floorStatus(data, nowDate),
    easyDefault: easyDayDefault(data, nowDate),
    sleepQuestion: sleepActive(data) && !data.sleep.some((e) => e.date === nowDate),
    sleep: sleepSummary(data),
    bodyweight: bodyweightSummary(data, nowDate),
    banner: bannerFor(data, nowDate),
    checkIns: checkIns(data, next.round),
  };
}

// ---------------------------------------------------------------- display formatting shared by UI and report

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function fmtDay(date) { const [, m, d] = date.split('-').map(Number); return `${WEEKDAYS[weekday(date)]} ${d} ${MONTHS[m - 1]}`; }
export function fmtDayMonth(date) { const [, m, d] = date.split('-').map(Number); return `${d} ${MONTHS[m - 1]}`; }
export function fmtClock(seconds) { const s = Math.max(0, Math.round(seconds)); return `${Math.floor(s / 60)}:${pad(s % 60)}`; }
export function fmtAgo(days) { return days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`; }
export function fmtSet(kg, reps, type) {
  if (type === 'practice') return `${reps} reps`;
  if (isBodyweightType(type)) return `${kg ? `BW+${fmtKg(kg)}` : 'BW'} × ${reps}`;
  return `${kg == null ? '—' : fmtKg(kg)} × ${reps}`;
}
