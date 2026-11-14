// Weekly report: Markdown that carries its own context and the full program. Pure functions.
import * as L from './logic.js';

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six'];
const word = (n) => NUMBER_WORDS[n] || String(n);
const cell = (s) => String(s ?? '').replace(/\|/g, '/').replace(/\n/g, ' ');

// range: 'sinceLast' | 'week' | 'block'
export function reportWindow(data, range, now) {
  const nowDate = L.dateOf(now);
  const firstDate = data.sessions.length ? L.dateOf(data.sessions[0].start) : null;
  let blockStart = data.program.start || firstDate || nowDate;
  if (firstDate && firstDate < blockStart) blockStart = firstDate;
  if (blockStart > nowDate) blockStart = nowDate;
  if (range === 'week') return { range, from: L.addDays(nowDate, -6), to: nowDate, since: null };
  if (range === 'block') return { range, from: blockStart, to: nowDate, since: null };
  const since = data.state.lastReportAt || null;
  const from = since ? L.dateOf(since) : blockStart;
  return { range: 'sinceLast', from: from > nowDate ? nowDate : from, to: nowDate, since };
}

export function sessionsInWindow(data, w) {
  if (w.since) return data.sessions.filter((s) => s.start > w.since);
  return data.sessions.filter((s) => L.dateOf(s.start) >= w.from && L.dateOf(s.start) <= w.to);
}

function rangeTitle(from, to) {
  const [fy] = from.split('-');
  const [ty] = to.split('-');
  if (from === to) return `${L.fmtDayMonth(to)} ${ty}`;
  return fy === ty ? `${L.fmtDayMonth(from)} – ${L.fmtDayMonth(to)} ${ty}` : `${L.fmtDayMonth(from)} ${fy} – ${L.fmtDayMonth(to)} ${ty}`;
}

function underRange(data, sessions) {
  const out = [];
  for (const s of sessions) {
    if (s.kind === 'test') continue;
    for (const set of s.sets) {
      const def = L.exerciseDef(data.program, set.ex);
      if (!def || !def.reps || def.type === 'practice') continue;
      if (set.reps < def.reps[0]) out.push(`${def.name}, set ${set.n} (${set.reps} rep${set.reps === 1 ? '' : 's'})`);
    }
  }
  return out;
}

export function summaryLines(data, sessions, now) {
  const { program } = data;
  const nowDate = L.dateOf(now);
  const out = [];
  if (sessions.length) {
    out.push('Sessions: ' + sessions.map((s) => `${s.sessionId} ${L.fmtDay(L.dateOf(s.start))} ${L.timeOf(s.start)}–${s.end ? L.timeOf(s.end) : '?'}`).join(' · '));
  }
  const week = L.sessionsBetween(data, L.addDays(nowDate, -6), nowDate);
  const dates = [...new Set(week.map((s) => L.dateOf(s.start)))].sort();
  let backToBack = 0;
  for (let i = 1; i < dates.length; i++) if (L.dayDiff(dates[i - 1], dates[i]) === 1) backToBack++;
  const late = week.filter((s) => L.minutesOf(L.timeOf(s.start)) > L.minutesOf(program.time.latestStart)).length;
  out.push(`Last 7 days: ${week.length} session${week.length === 1 ? '' : 's'} · back-to-back days: ${backToBack} · easy days: ${week.filter((s) => s.easy).length} · started after ${program.time.latestStart}: ${late} · short versions: ${week.filter((s) => s.short).length}`);
  if (program.bench) {
    const replay = L.benchReplay(data);
    out.push(`Bench pointer: ${L.fmtKg(replay.kg)} kg next${replay.pastEnd ? ' (past the end of the list)' : ''} · offset ${L.fmtKg(program.bench.offsetKg || 0)} kg`);
  }
  const bw = L.bodyweightSummary(data, nowDate);
  if (bw.thisWeek.n || bw.lastWeek.n) {
    const parts = [];
    if (bw.thisWeek.n) parts.push(`${L.fmtKg(bw.thisWeek.avg)} kg average (${bw.thisWeek.n} entr${bw.thisWeek.n === 1 ? 'y' : 'ies'})`);
    if (bw.lastWeek.n) parts.push(`last week ${L.fmtKg(bw.lastWeek.avg)}${bw.thisWeek.n ? '' : ` (${bw.lastWeek.n} entr${bw.lastWeek.n === 1 ? 'y' : 'ies'})`}`);
    if (bw.advice) parts.push(bw.advice);
    out.push('Bodyweight: ' + parts.join(' · '));
  }
  if (sessions.length) {
    const elbow = sessions.filter((s) => s.elbow).map((s) => L.fmtDay(L.dateOf(s.start)));
    const under = underRange(data, sessions);
    out.push(`Flags: elbow ache ${elbow.length ? elbow.join(', ') : 'none'} · sets under range: ${under.length ? under.join('; ') : 'none'}`);
  }
  const sl = L.sleepSummary(data);
  if (sl.gym.n || sl.other.n) {
    const parts = [];
    if (sl.gym.n) parts.push(`gym nights ${sl.gym.avg} (${sl.gym.n})`);
    if (sl.other.n) parts.push(`other nights ${sl.other.avg} (${sl.other.n})`);
    if (sl.warning) parts.push(sl.warning);
    out.push('Sleep check: ' + parts.join(' · '));
  }
  const arms = sessions.filter((s) => s.armCm != null).map((s) => `${L.fmtKg(s.armCm)} cm (${L.fmtDay(L.dateOf(s.start))})`);
  if (arms.length) out.push('Check-in: flexed arm ' + arms.join(', '));
  return out;
}

export function sessionSection(data, s) {
  const { program, state } = data;
  const tags = [s.kind === 'deload' ? 'deload' : '', s.kind === 'test' ? 'test round' : '', s.easy ? 'easy day' : '', s.short ? 'short version' : ''].filter(Boolean);
  const head = `### ${s.sessionId} · ${L.fmtDay(L.dateOf(s.start))} · ${L.timeOf(s.start)}–${s.end ? L.timeOf(s.end) : '?'} · round ${s.round}${tags.length ? ' · ' + tags.join(' · ') : ''}`;
  const order = L.exercisesFor(program, state, s.sessionId).map((e) => e.id);
  const ids = [...new Set([...order.filter((id) => s.sets.some((x) => x.ex === id)), ...s.sets.map((x) => x.ex)])];
  const lines = [head, ''];
  if (!ids.length) lines.push('No sets logged.', '');
  else {
    lines.push('| Exercise | Target | Done |', '|---|---|---|');
    for (const id of ids) {
      const def = L.exerciseDef(program, id);
      const sets = s.sets.filter((x) => x.ex === id).sort((x, y) => x.n - y.n);
      lines.push(`| ${cell(def ? def.name : id)} | ${cell((s.targets || {})[id] || '—')} | ${cell(L.fmtDone(sets, def ? def.type : 'load'))} |`);
    }
    lines.push('');
  }
  const notes = [];
  if (s.note) notes.push(`Note: ${s.note}`);
  if (s.elbow) notes.push('Elbow ache: yes.');
  if (s.armCm != null) notes.push(`Flexed arm: ${L.fmtKg(s.armCm)} cm.`);
  if (notes.length) lines.push(...notes, '');
  return lines;
}

export function buildReport(data, { range = 'sinceLast', now }) {
  const { program, state } = data;
  const nowDate = L.dateOf(now);
  const w = reportWindow(data, range, now);
  const sessions = sessionsInWindow(data, w);
  const q = L.queueFor(program, state);
  const lines = [];
  lines.push(`# Training report · ${rangeTitle(w.from, w.to)}`, '');
  lines.push(`Program: ${program.name} v${program.version} · round ${state.round} · exported ${nowDate}`, '');
  lines.push('## For the assistant reading this', '');
  if (program.brief) lines.push(program.brief, '');
  lines.push(`Please review this report and adapt my program. Keep ${word(q.length)} sessions per round${state.minimalMode ? ' (minimal mode is on)' : ''} and the time budget. Change weights, sets, reps or exercises only where the log justifies it, and give the reason in two or three lines. Reply with (1) a short verdict and (2) the full updated program as JSON in exactly the schema at the end of this report, with "version" increased by one, so I can paste it into my tracker.`, '');
  lines.push('## Summary', '');
  for (const s of summaryLines(data, sessions, now)) lines.push(`- ${s}`);
  lines.push('');
  lines.push('## Sessions', '');
  if (!sessions.length) lines.push('No sessions in this period.', '');
  for (const s of sessions) lines.push(...sessionSection(data, s));
  lines.push('## Program', '', '```json', JSON.stringify(program, null, 2), '```');
  return lines.join('\n') + '\n';
}
