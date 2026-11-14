// Persistence: the whole data object under one localStorage key, with a format number for migrations.
// Pure parts (serialize, parse, migrate, validate) are tested; load/save take the storage object as an argument.
import { FORMAT } from './logic.js';

export const STORAGE_KEY = 'gym-tracker';

export function serialize(data) { return JSON.stringify(data); }
export function backupText(data) { return JSON.stringify(data, null, 2); }

export function validate(d) {
  if (!d.program || !Array.isArray(d.program.sessions)) throw new Error('The program is missing from this data.');
  if (!Array.isArray(d.sessions)) throw new Error('The session log is missing from this data.');
  if (!d.state || typeof d.state.round !== 'number') throw new Error('The state is missing from this data.');
  if (!Array.isArray(d.bodyweight)) d.bodyweight = [];
  if (!Array.isArray(d.sleep)) d.sleep = [];
  if (d.active === undefined) d.active = null;
  if (d.previousProgram === undefined) d.previousProgram = null;
  if (!d.state.asked) d.state.asked = {};
  if (d.state.queuePos == null) d.state.queuePos = 0;
  if (d.state.minimalMode == null) d.state.minimalMode = false;
  if (d.program.bench && d.program.bench.offsetKg == null) d.program.bench.offsetKg = 0;
  return d;
}

// Brings stored or backed-up data up to the current format. Add one block per format bump; never drop fields.
export function migrate(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('This is not tracker data.');
  const d = raw;
  if (typeof d.format !== 'number') throw new Error('This data has no format number.');
  if (d.format > FORMAT) throw new Error(`This data comes from a newer app (format ${d.format}). Update the app first.`);
  // if (d.format === 1) { ...; d.format = 2; }
  return validate(d);
}

export function parse(text) {
  let raw;
  try { raw = JSON.parse(text); } catch { throw new Error('Not valid JSON.'); }
  return migrate(raw);
}

export function load(storage) {
  const text = storage.getItem(STORAGE_KEY);
  return text ? parse(text) : null;
}
export function save(storage, data) { storage.setItem(STORAGE_KEY, serialize(data)); }
