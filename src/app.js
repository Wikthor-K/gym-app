// Boot, state, events. Logic lives in logic.js, rendering in ui.js, browser specifics in platform.js.
import program from './program.js';
import * as L from './logic.js';
import * as S from './store.js';
import * as P from './platform.js';
import * as R from './report.js';
import * as U from './update.js';
import { renderHome, renderSession, renderFinish, renderMore, restText } from './ui.js';

const root = document.getElementById('app');
const installPage = document.getElementById('install');
const DEV = ['localhost', '127.0.0.1'].includes(location.hostname);

let data = null;
let readOnly = false;
const ui = {
  view: 'home', easy: null, short: null, confirmLate: false, editSlot: null, draft: null, draftKey: null,
  sleepOther: false, message: '', messageAt: '', messageKind: '', persist: null, updateReady: false, loadError: '', lastActiveKey: null,
  reportRange: 'sinceLast', importText: '', importResult: null, restoreText: '', fallback: null,
};
function setMsg(at, text, kind = 'ok') { ui.message = text; ui.messageAt = at; ui.messageKind = kind; }

const byId = (id) => document.getElementById(id);
const nowStamp = () => L.stampOf(new Date());
const parseNum = (s) => { const v = Number(String(s ?? '').trim().replace(',', '.')); return Number.isFinite(v) ? v : NaN; };

function save() {
  if (readOnly) return;
  try { S.save(localStorage, data); } catch (e) { setMsg('overrides', `Could not save: ${e.message}`, 'error'); }
}
function commit(next) { data = next; save(); render(); }

export function render() {
  const now = nowStamp();
  let html;
  if (data.active) html = ui.view === 'finish' ? renderFinish(data, ui, now) : renderSession(data, ui, now, Date.now());
  else if (ui.view === 'more') html = renderMore(data, ui, now);
  else html = renderHome(data, ui, now);
  root.innerHTML = html;
  const active = byId('active-set');
  if (active) {
    const btn = active.querySelector('[data-action="confirm-set"]');
    const key = btn ? `${btn.dataset.ex}#${btn.dataset.n}` : null;
    if (key !== ui.lastActiveKey) { ui.lastActiveKey = key; active.scrollIntoView({ block: 'center' }); }
  }
}

// ---------------------------------------------------------------- actions

function startFlow(force) {
  const now = nowStamp();
  const next = L.nextSession(data);
  const clock = L.clockRules(data.program, next.sessionId, now);
  const easyEl = byId('easy');
  const shortEl = byId('short');
  const easy = easyEl ? easyEl.checked : false;
  const short = shortEl ? shortEl.checked : false;
  if (clock.late && !force) { ui.confirmLate = true; ui.easy = easy; ui.short = short; render(); return; }
  Object.assign(ui, { confirmLate: false, easy: null, short: null, editSlot: null, draft: null, draftKey: null, lastActiveKey: null, message: '', view: 'session' });
  commit(L.startSession(data, { sessionId: next.sessionId, round: next.round, easy, short, now }));
  P.wakeLock.request();
}

const INPUT_IDS = { kg: 'kg-input', reps: 'reps-input', offset: 'offset-input' };
function stepInput(field, delta) {
  const input = byId(INPUT_IDS[field]);
  if (!input) return;
  const cur = parseNum(input.value);
  let v = (Number.isNaN(cur) ? 0 : cur) + delta;
  if (field === 'reps') v = Math.max(0, Math.round(v));
  else v = Number(Math.max(field === 'offset' ? -500 : 0, v).toFixed(2));
  input.value = field === 'reps' ? String(v) : L.fmtKg(v);
  input.classList.remove('bad');
  rememberDraft();
}
function rememberDraft() {
  const active = byId('active-set');
  if (!active) return;
  const btn = active.querySelector('[data-action="confirm-set"]');
  const kg = byId('kg-input');
  const reps = byId('reps-input');
  ui.draftKey = btn ? `${btn.dataset.ex}#${btn.dataset.n}` : null;
  ui.draft = { kg: kg ? kg.value : null, reps: reps ? reps.value : null };
}

function confirmSet(ex, n) {
  const a = data.active;
  const def = L.exerciseDef(data.program, ex) || {};
  const kgEl = byId('kg-input');
  const repsEl = byId('reps-input');
  let kg = null;
  if (kgEl) {
    const raw = kgEl.value.trim();
    if (raw === '') {
      if (L.isBodyweightType(def.type)) kg = 0;
      else { kgEl.classList.add('bad'); kgEl.focus(); return; }
    } else {
      kg = parseNum(raw);
      if (Number.isNaN(kg) || kg < 0) { kgEl.classList.add('bad'); kgEl.focus(); return; }
    }
  }
  const reps = parseInt(String(repsEl.value).trim(), 10);
  if (!(reps >= 0)) { repsEl.classList.add('bad'); repsEl.focus(); return; }
  const rest = a.editing != null ? 0 : def.rest || 0;
  Object.assign(ui, { editSlot: null, draft: null, draftKey: null });
  commit(L.confirmSet(data, { ex, n, kg, reps }, rest ? Date.now() + rest * 1000 : null, rest || null));
}

function leaveSession(next) {
  Object.assign(ui, { view: 'home', editSlot: null, draft: null, draftKey: null, lastActiveKey: null });
  P.wakeLock.release();
  commit(next);
}
function finishSave() {
  const note = byId('note').value.trim();
  const elbow = byId('elbow').checked;
  const armEl = byId('armcm');
  let armCm = null;
  if (armEl && armEl.value.trim() !== '') { armCm = parseNum(armEl.value); if (Number.isNaN(armCm)) { armEl.classList.add('bad'); armEl.focus(); return; } }
  leaveSession(L.finishSession(data, { now: nowStamp(), note, elbow, armCm }));
}

const actions = {
  nav(d) { ui.view = d.view; ui.message = ''; render(); },
  start() { startFlow(false); },
  'start-anyway'() { startFlow(true); },
  'not-today'() { ui.confirmLate = false; render(); },
  'save-bw'() {
    const v = parseNum(byId('bw').value);
    if (!(v > 0)) { byId('bw').classList.add('bad'); return; }
    setMsg('home', `Saved ${L.fmtKg(v)} kg for today.`);
    commit(L.addBodyweight(data, L.dateOf(nowStamp()), v));
  },
  sleep(d) { commit(L.addSleep(data, L.dateOf(nowStamp()), d.time)); },
  'sleep-other'() { ui.sleepOther = true; render(); },
  'sleep-save'() { const t = byId('sleep-time').value; if (!t) return; ui.sleepOther = false; commit(L.addSleep(data, L.dateOf(nowStamp()), t)); },
  'deload-skip-yes'() { commit(L.acceptDeloadSkip(data)); },
  'deload-skip-no'() { commit(L.declineDeloadSkip(data)); },
  'block-dismiss'() { commit(L.dismissBlockFinished(data)); },
  'minimal-yes'() { commit(L.setMinimalMode(data, true)); },
  'minimal-no'() { commit(L.dismissMinimalOffer(data)); },
  // session
  'pick-set'(d) { Object.assign(ui, { editSlot: `${d.ex}#${d.n}`, draft: null, draftKey: null }); render(); },
  step(d) { stepInput(d.field, Number(d.delta)); },
  'confirm-set'(d) { confirmSet(d.ex, Number(d.n)); },
  finish() { ui.view = 'finish'; render(); },
  'finish-back'() { ui.view = 'session'; render(); },
  'finish-save'() { finishSave(); },
  discard() { if (confirm('Discard this session? Its confirmed sets will be lost.')) leaveSession(L.discardSession(data)); },
  'cancel-edit'() { leaveSession(L.discardSession(data)); },
  // more
  'offset-save'() {
    const v = parseNum(byId('offset-input').value);
    if (Number.isNaN(v)) { byId('offset-input').classList.add('bad'); return; }
    setMsg('overrides', `Bench offset set to ${L.fmtKg(v)} kg.`);
    commit(L.setBenchOffset(data, v));
  },
  'set-round'() {
    const r = parseInt(byId('round-input').value, 10);
    if (!(r >= 1)) { byId('round-input').classList.add('bad'); return; }
    setMsg('overrides', `Round set to ${r}.`);
    commit(L.setRound(data, r));
  },
  'set-next'() { const id = byId('next-select').value; setMsg('overrides', `Next session: ${id}.`); commit(L.setNextSession(data, id)); },
  'skip-deload'() { setMsg('overrides', 'Deload skipped.'); commit(L.skipDeload(data)); },
  'start-test'() { if (confirm('Jump to the test round now?')) { setMsg('overrides', 'The test round is next.'); commit(L.startTestRound(data)); } },
  'edit-last'() { Object.assign(ui, { view: 'session', editSlot: null, draft: null, draftKey: null, message: '' }); commit(L.editLastSession(data)); },
  'delete-last'() {
    const last = data.sessions[data.sessions.length - 1];
    if (!last) return;
    if (confirm(`Delete Session ${last.sessionId} from ${L.fmtDay(L.dateOf(last.start))}? It becomes the next session again.`)) {
      setMsg('overrides', 'Last session deleted.');
      commit(L.deleteLastSession(data));
    }
  },
  // more: report, backup, update, restore
  'report-copy'() {
    const now = nowStamp();
    const text = R.buildReport(data, { range: ui.reportRange, now });
    P.copyText(text).then(
      () => { setMsg('report', 'Report copied. Paste it into your chat with the coach.'); ui.fallback = null; commit(L.markReported(data, now)); },
      () => { ui.fallback = { at: 'report', text }; setMsg('report', 'Copy did not work.', 'error'); render(); },
    );
  },
  'report-share'() {
    const now = nowStamp();
    const text = R.buildReport(data, { range: ui.reportRange, now });
    if (!navigator.share) { setMsg('report', 'Sharing is not available in this browser.', 'error'); render(); return; }
    P.shareFile(`training-report-${L.dateOf(now)}.md`, text, 'text/markdown').then(
      () => { setMsg('report', 'Report shared.'); commit(L.markReported(data, now)); },
      (e) => { if (e && e.name === 'AbortError') return; ui.fallback = { at: 'report', text }; setMsg('report', `Share did not work: ${e.message}`, 'error'); render(); },
    );
  },
  'backup-copy'() {
    const now = nowStamp();
    const text = S.backupText(data);
    P.copyText(text).then(
      () => { setMsg('backup', 'Backup copied. Paste it somewhere safe, for example a note.'); ui.fallback = null; commit(L.markBackedUp(data, now)); },
      () => { ui.fallback = { at: 'backup', text }; setMsg('backup', 'Copy did not work.', 'error'); render(); },
    );
  },
  'backup-share'() {
    const now = nowStamp();
    const text = S.backupText(data);
    if (!navigator.share) { setMsg('backup', 'Sharing is not available in this browser.', 'error'); render(); return; }
    P.shareFile(`training-backup-${L.dateOf(now)}.json`, text, 'application/json').then(
      () => { setMsg('backup', 'Backup shared.'); commit(L.markBackedUp(data, now)); },
      (e) => { if (e && e.name === 'AbortError') return; ui.fallback = { at: 'backup', text }; setMsg('backup', `Share did not work: ${e.message}`, 'error'); render(); },
    );
  },
  'fallback-select'() { const ta = byId('fallback-text'); if (ta) { ta.focus(); ta.setSelectionRange(0, ta.value.length); } },
  'fallback-hide'() { ui.fallback = null; render(); },
  'import-check'() {
    const text = (byId('import-text').value || '').trim();
    ui.importText = text;
    ui.importResult = text ? U.checkImport(text, data.program) : { ok: false, error: 'Paste the program JSON first.' };
    ui.message = '';
    render();
  },
  'import-apply'() {
    const r = ui.importResult;
    if (!r || !r.ok) return;
    ui.importResult = null;
    ui.importText = '';
    setMsg('update', `Program updated to v${r.program.version}. The log is untouched.`);
    commit(U.applyProgram(data, r.program));
  },
  'import-cancel'() { ui.importResult = null; render(); },
  'undo-update'() {
    const prev = data.previousProgram;
    if (!prev) return;
    if (confirm(`Go back to program v${prev.version}? The log stays as it is.`)) { setMsg('update', `Back to v${prev.version}.`); commit(U.undoUpdate(data)); }
  },
  restore() {
    const text = ((byId('restore-text') || {}).value || ui.restoreText || '').trim();
    if (!text) { setMsg('restore', 'Paste a backup or pick a file first.', 'error'); render(); return; }
    let parsed;
    try { parsed = S.parse(text); } catch (e) { setMsg('restore', e.message, 'error'); render(); return; }
    const n = parsed.sessions.length;
    if (!confirm(`Replace everything in the app with this backup? It holds ${n} session${n === 1 ? '' : 's'}. This cannot be undone.`)) return;
    data = parsed;
    readOnly = false;
    ui.loadError = '';
    ui.restoreText = '';
    ui.view = parsed.active ? 'session' : 'more';
    setMsg('restore', 'Backup restored.');
    save();
    render();
  },
};

function onClick(ev) {
  const el = ev.target.closest('[data-action]');
  if (!el || !root.contains(el)) return;
  const fn = actions[el.dataset.action];
  if (!fn) return;
  try { fn(el.dataset, el); } catch (e) { console.error(e); setMsg('overrides', `Something went wrong: ${e.message}`, 'error'); render(); }
}
function onChange(ev) {
  const t = ev.target;
  if (t.id === 'easy') ui.easy = t.checked;
  else if (t.id === 'short') ui.short = t.checked;
  else if (t.id === 'minimal') { setMsg('overrides', t.checked ? 'Minimal mode on.' : 'Minimal mode off.'); commit(L.setMinimalMode(data, t.checked)); }
  else if (t.name === 'range') { ui.reportRange = t.value; ui.fallback = null; render(); }
  else if (t.id === 'import-file' && t.files && t.files[0]) P.readFileText(t.files[0]).then((text) => { ui.importText = text; ui.importResult = null; render(); }, (e) => { setMsg('update', e.message, 'error'); render(); });
  else if (t.id === 'restore-file' && t.files && t.files[0]) P.readFileText(t.files[0]).then((text) => { ui.restoreText = text; render(); }, (e) => { setMsg('restore', e.message, 'error'); render(); });
}
function onInput(ev) {
  const t = ev.target;
  t.classList.remove('bad');
  if (t.id === 'kg-input' || t.id === 'reps-input') rememberDraft();
  else if (t.id === 'import-text') ui.importText = t.value;
  else if (t.id === 'restore-text') ui.restoreText = t.value;
}

function tick() {
  if (!data || !data.active || data.active.editing != null || ui.view === 'finish') return;
  const now = nowStamp();
  const a = data.active;
  const el = byId('elapsed');
  if (el) el.textContent = L.fmtClock(L.elapsedSeconds(a.start, now));
  const ob = byId('outby');
  if (ob) ob.textContent = L.outByLine(data.program, now) || '';
  const r = byId('rest');
  if (r) { const t = restText(a, Date.now()); r.textContent = t.text; r.classList.toggle('done', t.done); }
}

// ---------------------------------------------------------------- boot

function boot() {
  let stored = null;
  try { stored = S.load(localStorage); } catch (e) { readOnly = true; ui.loadError = e.message; }
  data = stored || L.createData(program, nowStamp());
  if (!stored) save();
  root.addEventListener('click', onClick);
  root.addEventListener('change', onChange);
  root.addEventListener('input', onInput);
  installPage.hidden = true;
  root.hidden = false;
  render();
  setInterval(tick, 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (data.active && data.active.editing == null) P.wakeLock.request();
    else render();
  });
  if (data.active && data.active.editing == null) P.wakeLock.request();
  P.requestPersist().then((r) => { ui.persist = r; if (!data.active && ui.view === 'more') render(); });
  P.registerServiceWorker(() => { ui.updateReady = true; if (!data.active && ui.view === 'more') render(); });
}

if (P.isStandalone() || DEV) boot();
