// Rendering: pure functions from (data, ui state, now) to HTML strings. No logic lives here.
import * as L from './logic.js';
import { APP_VERSION } from './version.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const kgStr = (kg) => (kg == null ? '' : L.fmtKg(kg));

function tabs(view) {
  return `<nav class="tabs">${[['home', 'Home'], ['more', 'More']].map(([v, l]) => `<button class="tab ${view === v ? 'on' : ''}" data-action="nav" data-view="${v}">${l}</button>`).join('')}</nav>`;
}
function kindLabel(kind) { return kind === 'deload' ? 'Deload' : kind === 'test' ? 'Test round' : ''; }

// ---------------------------------------------------------------- Home

function banner(data, info) {
  const dl = data.program.rounds.deload;
  switch (info.banner) {
    case 'deloadSkip':
      return `<div class="banner"><p>Count that break as your deload and skip to round ${dl + 1}?</p><div class="row"><button class="btn" data-action="deload-skip-yes">Yes, skip</button><button class="btn" data-action="deload-skip-no">No</button></div></div>`;
    case 'blockFinished':
      return `<div class="banner"><p>Block finished. Export your report.</p><div class="row"><button class="btn" data-action="nav" data-view="more">Report</button><button class="btn" data-action="block-dismiss">Dismiss</button></div></div>`;
    case 'backup':
      return `<div class="banner"><p>Backup due: the last one is more than 14 days old.</p><div class="row"><button class="btn" data-action="nav" data-view="more">Back up</button></div></div>`;
    case 'minimal':
      return `<div class="banner"><p>Fewer than two sessions in each of the last two weeks. Switch to minimal mode? Sessions A and B only, with curls and pushdowns added to B.</p><div class="row"><button class="btn" data-action="minimal-yes">Switch</button><button class="btn" data-action="minimal-no">Not now</button></div></div>`;
    default:
      return '';
  }
}

export function renderHome(data, ui, now) {
  const info = L.homeInfo(data, now);
  const { program } = data;
  const def = L.sessionDef(program, info.next.sessionId);
  const clock = L.clockRules(program, info.next.sessionId, now);
  const easy = ui.easy == null ? info.easyDefault : ui.easy;
  const short = ui.short == null ? clock.shortPreselected : ui.short;
  const kl = kindLabel(info.next.kind);
  const bw = info.bodyweight;
  const bwParts = [];
  if (bw.thisWeek.valid) bwParts.push(`This week ${L.fmtKg(bw.thisWeek.avg)} kg (${bw.thisWeek.n})`);
  else if (bw.thisWeek.n) bwParts.push(`This week: ${bw.thisWeek.n} of 3 entries`);
  if (bw.lastWeek.valid) bwParts.push(`last week ${L.fmtKg(bw.lastWeek.avg)} kg`);
  if (bwParts.length) bwParts.push(`target ${bw.target}`);
  const presets = ['23:30', '00:00', '00:30', '01:00'];
  const sleep = info.sleepQuestion ? `
    <div class="sleep"><p>Fell asleep last night around?</p>
      <div class="row wrap">${presets.map((t) => `<button class="btn" data-action="sleep" data-time="${t}">${t}</button>`).join('')}<button class="btn" data-action="sleep-other">Other</button></div>
      ${ui.sleepOther ? `<div class="row"><input type="time" id="sleep-time" value="00:00" class="grow"><button class="btn" data-action="sleep-save">Save</button></div>` : ''}
    </div>` : '';
  const startBlock = ui.confirmLate
    ? `<div class="warn"><p>${esc(clock.lateText)}</p><div class="row"><button class="btn primary" data-action="start-anyway">Train anyway</button><button class="btn" data-action="not-today">Not today</button></div></div>`
    : `<button class="btn primary big" data-action="start">Start</button>`;
  const shortToggle = def && def.shortVersionDropsBlocks
    ? `<label class="toggle"><span>Short version (without block ${esc(def.shortVersionDropsBlocks.join(', '))})</span><input type="checkbox" switch id="short" ${short ? 'checked' : ''}></label>` : '';
  return `
  <header class="top"><h1>Gym</h1></header>
  ${ui.loadError ? `<div class="banner danger"><p>Stored data could not be read: ${esc(ui.loadError)}</p><p>Nothing is saved until you restore a backup in More.</p></div>` : ''}
  <section class="card">
    <div class="eyebrow">Next · Round ${info.next.round}${kl ? ` · ${kl}` : ''}</div>
    <h2>Session ${esc(info.next.sessionId)} · ${esc(info.next.name)}</h2>
    ${info.next.phaseCue ? `<p class="cue">${esc(info.next.phaseCue)}</p>` : ''}
    ${info.next.minutes ? `<p class="muted">About ${info.next.minutes} min</p>` : ''}
    <label class="toggle"><span>Easy day${info.easyDefault ? ' (trained yesterday)' : ''}</span><input type="checkbox" switch id="easy" ${easy ? 'checked' : ''}></label>
    ${shortToggle}
    ${startBlock}
  </section>
  <section class="lines">
    <p>${info.lastSession ? `Last session: ${esc(info.lastSession.sessionId)}, ${L.fmtAgo(info.lastSession.daysAgo)}` : 'No sessions yet'}</p>
    <p class="${info.floor.amber ? 'amber' : ''}">${esc(info.floor.text)}${info.floor.amber ? ` · ${esc(info.floor.floorText)}` : ''}</p>
    <div class="bw">
      <label class="field" for="bw">Weight this morning</label>
      <div class="row"><input id="bw" inputmode="decimal" autocomplete="off" placeholder="kg" value="${bw.today == null ? '' : L.fmtKg(bw.today)}"><button class="btn" data-action="save-bw">Save</button></div>
      ${bwParts.length ? `<p class="muted">${esc(bwParts.join(' · '))}</p>` : ''}
      ${bw.advice ? `<p class="amber">${esc(bw.advice)}</p>` : ''}
    </div>
    ${sleep}
    ${info.sleep.warning ? `<p class="amber">${esc(info.sleep.warning)}</p>` : ''}
    ${banner(data, info)}
    ${ui.message ? `<p class="msg">${esc(ui.message)}</p>` : ''}
  </section>
  ${tabs('home')}`;
}

// ---------------------------------------------------------------- Session

export function restText(active, nowMs) {
  if (!active.restEndsAt) return { text: '', done: false };
  const left = Math.ceil((active.restEndsAt - nowMs) / 1000);
  return left > 0 ? { text: `Rest ${L.fmtClock(left)}`, done: false } : { text: 'Rest done', done: true };
}

// e: { id, name, type, step }, t: planned {kg, reps, optional?}, done: confirmed set or undefined
function setRow(e, n, t, done, active, vals) {
  const label = `Set ${n}${t.optional ? ' · optional' : ''}`;
  const ds = `data-ex="${esc(e.id)}" data-n="${n}"`;
  if (active) {
    const bw = L.isBodyweightType(e.type);
    const step = e.step || 1;
    const kgField = e.type === 'practice' ? '' : `
      <div class="stepper">
        <button class="step" data-action="step" data-field="kg" data-delta="-${step}" aria-label="Less weight">−</button>
        <input id="kg-input" inputmode="decimal" autocomplete="off" aria-label="Weight in kg" value="${esc(typeof vals.kg === 'string' ? vals.kg : kgStr(vals.kg))}" placeholder="${bw ? '0' : 'kg'}">
        <button class="step" data-action="step" data-field="kg" data-delta="${step}" aria-label="More weight">+</button>
        <span class="unit">${bw ? 'added kg' : 'kg'}</span>
      </div>`;
    return `<div class="setrow editor" id="active-set"><div class="setlabel">${label}</div>${kgField}
      <div class="stepper">
        <button class="step" data-action="step" data-field="reps" data-delta="-1" aria-label="One rep less">−</button>
        <input id="reps-input" inputmode="numeric" autocomplete="off" aria-label="Reps" value="${vals.reps == null ? '' : esc(vals.reps)}">
        <button class="step" data-action="step" data-field="reps" data-delta="1" aria-label="One rep more">+</button>
        <span class="unit">reps</span>
      </div>
      <button class="btn primary big" data-action="confirm-set" ${ds}>${done ? 'Save set' : 'Confirm'}</button>
    </div>`;
  }
  if (done) return `<button class="setrow done" data-action="pick-set" ${ds}><span>${label} · ${esc(L.fmtSet(done.kg, done.reps, e.type))}</span><span class="check">✓</span></button>`;
  return `<button class="setrow planned" data-action="pick-set" ${ds}><span>${label} · ${esc(L.fmtSet(t.kg, t.reps, e.type))}</span></button>`;
}

function exerciseCard(plan, e, a, activeKey, ui) {
  const next = L.nextSlot(plan, a.sets);
  const isNext = !!next && next.ex === e.id;
  let rows = '';
  let optionalLineShown = false;
  e.sets.forEach((t, i) => {
    const n = i + 1;
    const key = `${e.id}#${n}`;
    const done = a.sets.find((s) => s.ex === e.id && s.n === n);
    if (t.optional && !optionalLineShown && e.line) { rows += `<p class="line">${esc(e.line)}</p>`; optionalLineShown = true; }
    const prefill = done ? { kg: done.kg, reps: done.reps } : L.prefillFor(plan, a.sets, { ex: e.id, n });
    const vals = ui.draftKey === key && ui.draft ? ui.draft : prefill;
    rows += setRow(e, n, t, done, activeKey === key, vals);
  });
  return `<article class="ex ${isNext ? 'next' : ''}" id="ex-${esc(e.id)}">
    <div class="exhead"><span class="blk">${esc(e.block)}</span><h3>${esc(e.name)}</h3></div>
    ${e.cue ? `<p class="cue">${esc(e.cue)}</p>` : ''}
    <p class="muted">Last: ${e.last ? esc(e.last) : '—'}</p>
    <p class="target">Today: ${esc(e.target)}</p>
    ${e.line && !e.sets.some((s) => s.optional) ? `<p class="line">${esc(e.line)}</p>` : ''}
    <div class="sets">${rows}</div>
  </article>`;
}

export function renderSession(data, ui, now, nowMs) {
  const a = data.active;
  if (a.editing != null) return renderEdit(data, ui);
  const plan = L.buildSessionPlan(data, { sessionId: a.sessionId, round: a.round, easy: a.easy, short: a.short, now: a.start });
  const next = L.nextSlot(plan, a.sets);
  const activeKey = ui.editSlot || (next ? `${next.ex}#${next.n}` : null);
  const tags = [kindLabel(plan.kind), a.easy ? 'Easy day' : '', a.short ? 'Short version' : ''].filter(Boolean);
  const startDate = L.dateOf(a.start);
  const lines = (a.lines || plan.lines).map((l) => `<p class="line">${esc(l)}</p>`).join('');
  const cards = plan.exercises.map((e) => exerciseCard(plan, e, a, activeKey, ui)).join('');
  const outBy = L.outByLine(data.program, now);
  const rest = restText(a, nowMs);
  const nextName = next ? plan.exercises.find((e) => e.id === next.ex).name : '';
  return `
  <header class="top">
    <div class="eyebrow">Round ${a.round}${tags.length ? ` · ${esc(tags.join(' · '))}` : ''}</div>
    <h2>Session ${esc(a.sessionId)} · ${esc(plan.name)}</h2>
    ${startDate !== L.dateOf(now) ? `<p class="muted">Started ${L.fmtDay(startDate)} ${L.timeOf(a.start)}</p>` : ''}
  </header>
  ${lines}
  ${cards}
  <button class="btn primary big" data-action="finish">Finish</button>
  <button class="link" data-action="discard">Discard session</button>
  <footer class="bar">
    <div class="barcol"><span id="elapsed" class="elapsed">${L.fmtClock(L.elapsedSeconds(a.start, now))}</span><span id="outby" class="amber">${outBy ? esc(outBy) : ''}</span></div>
    <div id="rest" class="rest ${rest.done ? 'done' : ''}">${rest.text}</div>
    <div class="barcol right"><span class="muted">Next</span><span>${next ? `${esc(nextName)} ${next.n}` : 'All sets done'}</span></div>
  </footer>`;
}

function renderEdit(data, ui) {
  const a = data.active;
  const { program, state } = data;
  const order = L.exercisesFor(program, state, a.sessionId).map((e) => e.id);
  const ids = [...new Set([...order.filter((id) => a.sets.some((s) => s.ex === id)), ...a.sets.map((s) => s.ex)])];
  const cards = ids.map((id) => {
    const def = L.exerciseDef(program, id) || { id, name: id, type: 'load', step: 1, block: '' };
    const e = { id, name: def.name, type: def.type, step: def.step || 1 };
    const sets = a.sets.filter((s) => s.ex === id).sort((x, y) => x.n - y.n);
    const rows = sets.map((s) => {
      const key = `${id}#${s.n}`;
      const vals = ui.draftKey === key && ui.draft ? ui.draft : { kg: s.kg, reps: s.reps };
      return setRow(e, s.n, { kg: s.kg, reps: s.reps }, s, ui.editSlot === key, vals);
    }).join('');
    return `<article class="ex"><div class="exhead"><span class="blk">${esc(def.block || '')}</span><h3>${esc(def.name)}</h3></div>
      <p class="muted">Target was: ${esc((a.targets || {})[id] || '—')}</p><div class="sets">${rows}</div></article>`;
  }).join('');
  return `
  <header class="top">
    <div class="eyebrow">Editing · Round ${a.round} · ${L.fmtDay(L.dateOf(a.start))} ${L.timeOf(a.start)}–${L.timeOf(a.end || a.start)}</div>
    <h2>Session ${esc(a.sessionId)}</h2>
    <p class="muted">Tap a set to change it.</p>
  </header>
  ${cards}
  <button class="btn primary big" data-action="finish">Save changes</button>
  <button class="link" data-action="cancel-edit">Cancel editing</button>`;
}

export function renderFinish(data, ui, now) {
  const a = data.active;
  const editing = a.editing != null;
  const measure = L.checkIns(data, a.round).measure && a.sessionId === L.MEASURE_SESSION;
  const mins = Math.round(L.elapsedSeconds(a.start, editing ? (a.end || a.start) : now) / 60);
  return `
  <header class="top"><h2>${editing ? 'Save changes' : `Finish Session ${esc(a.sessionId)}`}</h2></header>
  <section class="card">
    <p class="muted">${a.sets.length} set${a.sets.length === 1 ? '' : 's'} logged · ${mins} min</p>
    <label class="field">Note (optional)<textarea id="note" rows="2" autocomplete="off">${esc(a.note || '')}</textarea></label>
    <label class="toggle"><span>Elbow ache today</span><input type="checkbox" switch id="elbow" ${a.elbow ? 'checked' : ''}></label>
    ${measure ? `<label class="field">Flexed arm, cold, same spot (cm)<input id="armcm" inputmode="decimal" autocomplete="off" value="${a.armCm == null ? '' : esc(a.armCm)}"></label>` : ''}
    <button class="btn primary big" data-action="finish-save">${editing ? 'Save changes' : 'Save session'}</button>
    <button class="btn big" data-action="finish-back">Back</button>
  </section>`;
}

// ---------------------------------------------------------------- More

export function renderMore(data, ui, extra = '') {
  const { program, state } = data;
  const next = L.nextSession(data);
  const q = L.queueFor(program, state);
  const p = ui.persist;
  const persistText = p == null ? 'checking…' : !p.supported ? 'not supported by this browser' : p.granted ? 'granted' : 'not granted (Safari decides; keep backing up)';
  return `
  <header class="top"><h1>More</h1></header>
  <section class="card"><h3>Program</h3>
    <p>${esc(program.name)} · v${esc(program.version)}</p>
    <p class="muted">Round ${state.round} · next: Session ${esc(next.sessionId)}${state.minimalMode ? ' · minimal mode' : ''}</p>
  </section>
  ${extra}
  <section class="card"><h3>Settings</h3>
    <label class="field">Bench offset (kg)
      <div class="stepper">
        <button class="step" data-action="step" data-field="offset" data-delta="-2.5" aria-label="Lower offset">−</button>
        <input id="offset-input" inputmode="decimal" autocomplete="off" value="${esc(L.fmtKg(program.bench.offsetKg || 0))}">
        <button class="step" data-action="step" data-field="offset" data-delta="2.5" aria-label="Higher offset">+</button>
        <button class="btn" data-action="offset-save">Save</button>
      </div>
    </label>
    <label class="toggle"><span>Minimal mode (sessions A and B only)</span><input type="checkbox" switch id="minimal" ${state.minimalMode ? 'checked' : ''}></label>
  </section>
  <section class="card"><h3>Overrides</h3>
    <div class="row end"><label class="field grow">Round<input id="round-input" inputmode="numeric" autocomplete="off" value="${state.round}"></label><button class="btn" data-action="set-round">Set</button></div>
    <div class="row end"><label class="field grow">Next session<select id="next-select">${q.map((id) => `<option value="${esc(id)}" ${id === next.sessionId ? 'selected' : ''}>Session ${esc(id)}</option>`).join('')}</select></label><button class="btn" data-action="set-next">Set</button></div>
    ${next.kind === 'deload' ? '<button class="btn wide" data-action="skip-deload">Skip the deload</button>' : ''}
    <button class="btn wide" data-action="start-test">Start test round now</button>
    <button class="btn wide" data-action="edit-last" ${data.sessions.length ? '' : 'disabled'}>Edit last logged session</button>
    <button class="btn wide" data-action="delete-last" ${data.sessions.length ? '' : 'disabled'}>Delete last logged session</button>
    ${ui.message ? `<p class="msg">${esc(ui.message)}</p>` : ''}
  </section>
  <section class="card"><h3>App</h3>
    <p>Version ${esc(APP_VERSION)}</p>
    <p>Persistent storage: ${persistText}</p>
    ${ui.updateReady ? '<p class="amber">Update ready: close and reopen the app.</p>' : ''}
  </section>
  ${tabs('more')}`;
}
