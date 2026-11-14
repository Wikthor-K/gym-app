// Program update: parse, validate, describe the changes in plain words, apply, undo. Pure functions.
import * as L from './logic.js';

const TYPES = new Set(['load', 'bench_path', 'derived', 'bodyweight', 'practice']);
const isInt = (v) => Number.isInteger(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isTime = (v) => typeof v === 'string' && /^\d{2}:\d{2}$/.test(v);
const fail = (error) => ({ ok: false, error });
const clone = (x) => (typeof structuredClone === 'function' ? structuredClone(x) : JSON.parse(JSON.stringify(x)));
const same = (x, y) => JSON.stringify(x ?? null) === JSON.stringify(y ?? null);
const list = (arr) => (Array.isArray(arr) && arr.length ? arr.join(', ') : 'none');

export function parseJson(text) {
  try { return { ok: true, value: JSON.parse(text) }; } catch { return fail('That is not valid JSON.'); }
}

export function validateProgram(p, current) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return fail('The pasted text is not a program object.');
  if (p.schema !== current.schema) return fail(`The schema is ${p.schema}, but this app needs schema ${current.schema}.`);
  if (!isInt(p.version) || p.version <= current.version) return fail(`The version must be a whole number higher than the current ${current.version}.`);
  if (typeof p.name !== 'string' || !p.name) return fail('The program needs a name.');
  if (!Array.isArray(p.sessions) || !p.sessions.length) return fail('The program needs at least one session.');
  const sessionIds = new Set();
  const exIds = new Set();
  const exBySession = new Map();
  for (const s of p.sessions) {
    if (!s || typeof s.id !== 'string' || !s.id) return fail('Every session needs an id.');
    if (sessionIds.has(s.id)) return fail(`Session ${s.id} appears twice.`);
    sessionIds.add(s.id);
    if (typeof s.name !== 'string') return fail(`Session ${s.id} needs a name.`);
    if (!Array.isArray(s.exercises) || !s.exercises.length) return fail(`Session ${s.id} has no exercises.`);
    if (s.shortVersionDropsBlocks != null && !Array.isArray(s.shortVersionDropsBlocks)) return fail(`Session ${s.id}: shortVersionDropsBlocks must be a list.`);
    const local = new Set();
    for (const e of s.exercises) {
      if (!e || typeof e.id !== 'string' || !e.id) return fail(`Session ${s.id}: every exercise needs an id.`);
      const where = `Session ${s.id}, ${e.name || e.id}`;
      if (local.has(e.id)) return fail(`Session ${s.id}: exercise ${e.id} appears twice.`);
      local.add(e.id);
      if (typeof e.name !== 'string' || !e.name) return fail(`${where}: name is missing.`);
      if (e.block == null || !/^\d+[a-z]?$/.test(String(e.block))) return fail(`${where}: block must look like 1, 1a or 2b.`);
      if (!TYPES.has(e.type)) return fail(`${where}: unknown type "${e.type}".`);
      if (!isInt(e.sets) || e.sets < 1 || e.sets > 6) return fail(`${where}: sets must be 1 to 6.`);
      if (!Array.isArray(e.reps) || e.reps.length !== 2 || !e.reps.every(isInt) || e.reps[0] < 1 || e.reps[1] > 30 || e.reps[0] > e.reps[1]) return fail(`${where}: reps must be [min, max] within 1 to 30.`);
      const rest = e.rest == null ? 0 : e.rest;
      if (!isInt(rest) || rest < 0 || rest > 300) return fail(`${where}: rest must be 0 to 300 seconds.`);
      if (e.type !== 'practice' && (!isNum(e.step) || e.step <= 0)) return fail(`${where}: step must be a positive number of kg.`);
      if (e.type === 'derived' && (!isNum(e.factor) || e.factor <= 0)) return fail(`${where}: a derived exercise needs a positive factor.`);
      if (e.firstOffsetKg != null && !isNum(e.firstOffsetKg)) return fail(`${where}: firstOffsetKg must be a number.`);
      exIds.add(e.id);
    }
    exBySession.set(s.id, local);
  }
  if (!Array.isArray(p.queue) || !p.queue.length || !p.queue.every((id) => sessionIds.has(id))) return fail('The queue must list existing session ids.');
  const needsBench = p.sessions.some((s) => s.exercises.some((e) => e.type === 'bench_path' || e.type === 'derived'));
  if (needsBench) {
    const b = p.bench;
    if (!b || typeof b !== 'object') return fail('The bench section is missing.');
    if (!Array.isArray(b.build) || !b.build.length || !b.build.every(isNum)) return fail('bench.build must be a list of weights.');
    if (b.offsetKg != null && !isNum(b.offsetKg)) return fail('bench.offsetKg must be a number.');
    for (const r of b.reentry || []) {
      if (!isInt(r.round) || !isInt(r.sets) || r.sets < 1 || r.sets > 6 || !Array.isArray(r.reps) || r.reps.length !== 2 || !isNum(r.kg)) return fail('bench.reentry entries need round, sets, reps [min, max] and kg.');
    }
    if (b.deload && (!isInt(b.deload.sets) || !Array.isArray(b.deload.reps) || b.deload.reps.length !== 2 || !isNum(b.deload.kg))) return fail('bench.deload needs sets, reps and kg.');
    if (b.test && (!Array.isArray(b.test.singlesOffsetKg) || !b.test.singlesOffsetKg.every(isNum) || (b.test.optionalOffsetKg != null && !(Array.isArray(b.test.optionalOffsetKg) && b.test.optionalOffsetKg.every(isNum))))) return fail('bench.test offsets must be lists of numbers.');
  }
  const r = p.rounds;
  if (!r || typeof r !== 'object') return fail('The rounds section is missing.');
  for (const k of ['total', 'deload', 'test']) if (r[k] != null && !isInt(r[k])) return fail(`rounds.${k} must be a round number.`);
  for (const k of ['reentry', 'checkIn', 'sleepCheck']) if (r[k] != null && !(Array.isArray(r[k]) && r[k].every(isInt))) return fail(`rounds.${k} must be a list of round numbers.`);
  const t = p.time;
  if (!t || !isTime(t.latestStart) || !isTime(t.outBy) || !isTime(t.shortVersionFrom)) return fail('time.latestStart, time.outBy and time.shortVersionFrom must be clock times like 21:10.');
  if (p.phaseCues != null && (typeof p.phaseCues !== 'object' || Array.isArray(p.phaseCues))) return fail('phaseCues must be an object keyed by round.');
  for (const c of p.setChanges || []) {
    if (!sessionIds.has(c.session)) return fail(`A set change refers to unknown session ${c.session}.`);
    if (!exBySession.get(c.session).has(c.exercise)) return fail(`A set change refers to unknown exercise ${c.exercise} in Session ${c.session}.`);
    if (!isInt(c.fromRound) || !isInt(c.sets) || c.sets < 1 || c.sets > 6) return fail(`The set change for ${c.exercise} needs fromRound and sets 1 to 6.`);
  }
  for (const id of p.armExercises || []) if (!exIds.has(id)) return fail(`armExercises refers to unknown exercise ${id}.`);
  if (p.minimalMode != null) {
    if (!Array.isArray(p.minimalMode.queue) || !p.minimalMode.queue.length || !p.minimalMode.queue.every((id) => sessionIds.has(id))) return fail('minimalMode.queue must list existing session ids.');
    for (const a of p.minimalMode.addToB || []) {
      if (!exIds.has(a.exercise)) return fail(`minimalMode refers to unknown exercise ${a.exercise}.`);
      if (!isInt(a.sets) || a.sets < 1 || a.sets > 6) return fail(`minimalMode: sets for ${a.exercise} must be 1 to 6.`);
    }
  }
  if (p.resetTo != null) {
    if (!isInt(p.resetTo.round) || p.resetTo.round < 1) return fail('resetTo.round must be a round number.');
    if (!p.queue.includes(p.resetTo.next)) return fail(`resetTo.next must be a session in the queue, not ${p.resetTo.next}.`);
  }
  return { ok: true };
}

const benchStr = (d) => (d ? `${d.sets} × ${L.fmtRange(d.reps)} @ ${d.kg}` : 'none');

export function diffProgram(a, b) {
  const out = [`Version ${a.version} → ${b.version}`];
  if (a.name !== b.name) out.push(`Name: "${a.name}" → "${b.name}"`);
  if (a.start !== b.start) out.push(`Start date ${a.start} → ${b.start}`);
  if ((a.brief || '') !== (b.brief || '')) out.push('Brief text changed');
  if ((a.schemaNotes || '') !== (b.schemaNotes || '')) out.push('Schema notes changed');
  const ta = a.time || {};
  const tb = b.time || {};
  for (const [k, label] of [['latestStart', 'Latest start'], ['outBy', 'Out by'], ['shortVersionFrom', 'Short version from']]) if (ta[k] !== tb[k]) out.push(`${label} ${ta[k]} → ${tb[k]}`);
  const ra = a.rounds || {};
  const rb = b.rounds || {};
  for (const [k, label] of [['total', 'Total rounds'], ['deload', 'Deload round'], ['test', 'Test round']]) if (ra[k] !== rb[k]) out.push(`${label} ${ra[k]} → ${rb[k]}`);
  for (const [k, label] of [['reentry', 'Re-entry rounds'], ['checkIn', 'Check-in rounds'], ['sleepCheck', 'Sleep check rounds']]) if (!same(ra[k], rb[k])) out.push(`${label} ${list(ra[k])} → ${list(rb[k])}`);
  const pa = a.phaseCues || {};
  const pb = b.phaseCues || {};
  for (const k of new Set([...Object.keys(pa), ...Object.keys(pb)])) {
    if (pa[k] === pb[k]) continue;
    out.push(pa[k] == null ? `Phase cue for round ${k} added` : pb[k] == null ? `Phase cue for round ${k} removed` : `Phase cue for round ${k} changed`);
  }
  const ba = a.bench || {};
  const bb = b.bench || {};
  if ((ba.offsetKg || 0) !== (bb.offsetKg || 0)) out.push(`Bench offset ${ba.offsetKg || 0} → ${bb.offsetKg || 0} kg`);
  if (!same(ba.build, bb.build)) out.push(`Bench build list ${list(ba.build)} → ${list(bb.build)}`);
  if (!same(ba.reentry, bb.reentry)) out.push('Bench re-entry sessions changed');
  if (!same(ba.deload, bb.deload)) out.push(`Bench deload ${benchStr(ba.deload)} → ${benchStr(bb.deload)}`);
  if (!same(ba.test, bb.test)) out.push('Bench test singles changed');
  if (!same(a.queue, b.queue)) out.push(`Queue ${list(a.queue)} → ${list(b.queue)}`);
  const sa = new Map((a.sessions || []).map((s) => [s.id, s]));
  const sb = new Map((b.sessions || []).map((s) => [s.id, s]));
  for (const [id, s] of sb) if (!sa.has(id)) out.push(`Session ${id} added: ${s.name} (${s.exercises.length} exercises)`);
  for (const [id, s] of sa) if (!sb.has(id)) out.push(`Session ${id} removed (${s.name})`);
  for (const [id, x] of sa) {
    const y = sb.get(id);
    if (!y) continue;
    if (x.name !== y.name) out.push(`Session ${id}: name "${x.name}" → "${y.name}"`);
    if (x.minutes !== y.minutes) out.push(`Session ${id}: about ${x.minutes} → ${y.minutes} min`);
    if (!same(x.shortVersionDropsBlocks, y.shortVersionDropsBlocks)) out.push(`Session ${id}: short version drops blocks ${list(x.shortVersionDropsBlocks)} → ${list(y.shortVersionDropsBlocks)}`);
    const ea = new Map(x.exercises.map((e) => [e.id, e]));
    const eb = new Map(y.exercises.map((e) => [e.id, e]));
    for (const [eid, e] of eb) if (!ea.has(eid)) out.push(`Session ${id}: ${e.name} added (${e.sets} × ${L.fmtRange(e.reps)}, ${e.type})`);
    for (const [eid, e] of ea) if (!eb.has(eid)) out.push(`Session ${id}: ${e.name} removed`);
    for (const [eid, e] of ea) {
      const f = eb.get(eid);
      if (!f) continue;
      const n = f.name;
      if (e.name !== f.name) out.push(`Session ${id}: ${e.name} renamed to ${f.name}`);
      if (e.sets !== f.sets) out.push(`Session ${id}: ${n} ${e.sets} → ${f.sets} sets`);
      if (!same(e.reps, f.reps)) out.push(`Session ${id}: ${n} reps ${L.fmtRange(e.reps)} → ${L.fmtRange(f.reps)}`);
      if ((e.rest || 0) !== (f.rest || 0)) out.push(`Session ${id}: ${n} rest ${e.rest || 0} → ${f.rest || 0} s`);
      if (e.step !== f.step) out.push(`Session ${id}: ${n} step ${e.step ?? 'none'} → ${f.step ?? 'none'} kg`);
      if (e.type !== f.type) out.push(`Session ${id}: ${n} type ${e.type} → ${f.type}`);
      if (String(e.block) !== String(f.block)) out.push(`Session ${id}: ${n} block ${e.block} → ${f.block}`);
      if (e.factor !== f.factor) out.push(`Session ${id}: ${n} factor ${e.factor ?? 'none'} → ${f.factor ?? 'none'}`);
      if (e.firstOffsetKg !== f.firstOffsetKg) out.push(`Session ${id}: ${n} first offset ${e.firstOffsetKg ?? 'none'} → ${f.firstOffsetKg ?? 'none'} kg`);
      if ((e.cue || '') !== (f.cue || '')) out.push(`Session ${id}: ${n} cue changed`);
    }
    const oa = x.exercises.map((e) => e.id).filter((i) => eb.has(i));
    const ob = y.exercises.map((e) => e.id).filter((i) => ea.has(i));
    if (!same(oa, ob)) out.push(`Session ${id}: exercise order changed`);
  }
  if (!same(a.setChanges || [], b.setChanges || [])) {
    const fmt = (c) => `${c.session}/${c.exercise} from round ${c.fromRound}: ${c.sets} sets`;
    const A = new Set((a.setChanges || []).map(fmt));
    const B = new Set((b.setChanges || []).map(fmt));
    for (const s of B) if (!A.has(s)) out.push(`Set change added: ${s}`);
    for (const s of A) if (!B.has(s)) out.push(`Set change removed: ${s}`);
  }
  if (!same(a.armExercises || [], b.armExercises || [])) out.push(`Arm exercises ${list(a.armExercises)} → ${list(b.armExercises)}`);
  if (!same(a.minimalMode, b.minimalMode)) out.push('Minimal mode settings changed');
  if (b.resetTo) out.push(`Round and next session reset to round ${b.resetTo.round}, Session ${b.resetTo.next}`);
  if (out.length === 1) out.push('No other changes');
  return out;
}

// One call for the UI: text in, either an error sentence or the validated program with its change list.
export function checkImport(text, current) {
  const parsed = parseJson(text);
  if (!parsed.ok) return parsed;
  const v = validateProgram(parsed.value, current);
  if (!v.ok) return v;
  return { ok: true, program: parsed.value, changes: diffProgram(current, parsed.value) };
}

export function applyProgram(data, candidate) {
  const d = clone(data);
  const incoming = clone(candidate);
  const reset = incoming.resetTo;
  delete incoming.resetTo;
  if (incoming.bench && incoming.bench.offsetKg == null) incoming.bench.offsetKg = 0;
  const oldQueue = L.queueFor(d.program, d.state);
  const currentId = oldQueue[Math.min(d.state.queuePos, oldQueue.length - 1)];
  d.previousProgram = d.program;
  d.program = incoming;
  if (d.state.minimalMode && !d.program.minimalMode) d.state.minimalMode = false;
  const q = L.queueFor(d.program, d.state);
  if (reset) {
    d.state.round = reset.round;
    const i = q.indexOf(reset.next);
    d.state.queuePos = i >= 0 ? i : 0;
  } else {
    const i = q.indexOf(currentId);
    d.state.queuePos = i >= 0 ? i : Math.min(d.state.queuePos, q.length - 1);
  }
  return d;
}

export function undoUpdate(data) {
  if (!data.previousProgram) return data;
  const d = clone(data);
  d.program = d.previousProgram;
  d.previousProgram = null;
  if (d.state.minimalMode && !d.program.minimalMode) d.state.minimalMode = false;
  const q = L.queueFor(d.program, d.state);
  if (d.state.queuePos >= q.length) d.state.queuePos = 0;
  return d;
}
