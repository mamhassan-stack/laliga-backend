// Management hub (Mahmoud's brief, 27 Nov 2026; Karim's changes of 29 Nov): Today, Tasks & decisions,
// Payables, Season planner and Playbook. Loaded after app.js and uses its helpers (api, go, openDrawer, toast,
// money, dt, esc, opt, can, fetchFile). It reads the system and links to the screen that owns each
// figure; nothing here is a second place to set a price, a term, a team or the training hours.
(() => {
'use strict';

// ---------- menu: a Management group beside Overview, People, Operations, Finance ----------
const at = PAGES.findIndex((p) => p.g === 'Engagement');
PAGES.splice(at < 0 ? PAGES.length : at, 0,
  { g: 'Management' },
  { k: 'mgmtToday', t: 'Today', perm: 'management.view', icon: '◉' },
  { k: 'mgmtTasks', t: 'Tasks & decisions', perm: 'management.view', icon: '☑' },
  { k: 'mgmtPayables', t: 'Payables', perm: 'payable.view', icon: '⇄' },
  { k: 'mgmtPlanner', t: 'Season planner', perm: 'planner.view', icon: '▱' },
  { k: 'mgmtPlaybook', t: 'Playbook', perm: 'playbook.view', icon: '☏' },
);
// The Management heading shows only when the user can open at least one of its pages.
new MutationObserver(() => {
  const g = [...$('nav').querySelectorAll('.grp')].find((x) => x.textContent === 'Management'); if (!g) return;
  let n = g.nextElementSibling, any = false;
  while (n && !n.classList.contains('grp')) { if (n.classList.contains('nav')) any = true; n = n.nextElementSibling; }
  g.style.display = any ? '' : 'none';
}).observe($('nav'), { childList: true });

// Phone menu button (the side menu is hidden below 760 px).
const top = document.querySelector('.top .tl');
if (top && !document.getElementById('mg-menubtn')) {
  const b = document.createElement('button'); b.id = 'mg-menubtn'; b.className = 'mg-menubtn'; b.type = 'button'; b.textContent = '☰ Menu'; b.setAttribute('aria-label', 'Open the menu');
  b.addEventListener('click', () => document.body.classList.toggle('mg-menu'));
  top.prepend(b);
  document.addEventListener('click', (e) => { if (document.body.classList.contains('mg-menu') && (e.target.closest('a.nav') || !e.target.closest('aside, #mg-menubtn'))) document.body.classList.remove('mg-menu'); });
}

const M = {};   // actions, merged into ACTIONS at the end
const q = (o) => { const s = new URLSearchParams(Object.entries(o).filter(([, v]) => v !== '' && v != null && v !== false)).toString(); return s ? '?' + s : ''; };
const d1 = (s) => (s ? dt(s) : '—');
const n0 = (n) => Number(n || 0).toLocaleString('en-GB');
const err = (id, e) => { const el = $(id); if (el) el.innerHTML = `<div class="note bad">${esc(e.message || e)}</div>`; };
const val = (id) => ($(id) ? $(id).value.trim() : '');
const pill = (cls, t) => `<span class="pill ${cls}">${esc(t)}</span>`;
const open = (page, label) => `<a class="lnk2 mini" data-act="mgGo" data-a1="${page}">${esc(label || 'Open')} →</a>`;
M.mgGo = (page) => go(page);
const box = (title, body, link) => `<div class="card mg-box"><h3><span>${title}</span>${link || ''}</h3>${body}</div>`;
const lines = (rows, empty) => rows.length ? rows.join('') : `<div class="mg-empty">${esc(empty)}</div>`;
const line = (left, right) => `<div class="mg-line"><span>${left}</span><span class="mini">${right || ''}</span></div>`;
const URG = { NOW: ['p-bad', 'Now'], SOON: ['p-warn', 'Soon'], TERM: ['p-info', 'This term'], RECURRING: ['p-mute', 'Recurring'], LATER: ['p-mute', 'Later'] };
const KIND = { RULING: 'Needs a ruling', CONFLICT: 'Sources disagree', QUESTION: 'Question', GAP: 'Gap' };
const PAY = { QUOTED: ['p-info', 'Quoted'], AWAITING_APPROVAL: ['p-warn', 'Awaiting approval'], APPROVED: ['p-good', 'Approved'], OUTSTANDING: ['p-warn', 'Outstanding'], PAID: ['p-mute', 'Paid'], RECEIVABLE: ['p-info', 'Receivable'] };
const REPEAT = [['', 'Once'], ['WEEKLY', 'Weekly'], ['MONTHLY', 'Monthly'], ['TERMLY', 'Every term'], ['YEARLY', 'Every year']];

/** Client-side sort for the Management tables: click a heading, click again to reverse. */
const SORT = {};
function sorted(key, rows, get) {
  const s = SORT[key]; if (!s) return rows;
  const v = (r) => { const x = get[s.col](r); return x == null || x === '' ? (s.dir === 'asc' ? '￿' : '') : typeof x === 'number' ? x : String(x).toLowerCase(); };
  return rows.slice().sort((a, b) => (v(a) < v(b) ? -1 : v(a) > v(b) ? 1 : 0) * (s.dir === 'asc' ? 1 : -1));
}
const th = (key, col, label, num) => { const s = SORT[key]; const on = s && s.col === col; return `<th class="${num ? 'num' : ''}" aria-sort="${on ? (s.dir === 'asc' ? 'ascending' : 'descending') : 'none'}"><button class="thsort" data-act="mgSort" data-a1="${key}" data-a2="${col}">${esc(label)}<span class="sarr">${on ? (s.dir === 'asc' ? '▲' : '▼') : ''}</span></button></th>`; };
const RERENDER = {};
M.mgSort = (key, col) => { const s = SORT[key]; SORT[key] = s && s.col === col ? { col, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { col, dir: 'asc' }; RERENDER[key]?.(); };

// =====================================================================================
// 1. Today: the season chart first (the hub's strip, in the LALIGA brand), the school calendar and
//    key dates, Coming up (important dates only), then the action list.
// =====================================================================================
const SVGNS = 'http://www.w3.org/2000/svg';
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const iso1 = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const shortDay = (s) => new Date(s + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const range = (a, b) => (!b || a === b ? shortDay(a) : `${shortDay(a)} – ${shortDay(b)}`);

/** Draw the season chart: one SVG, lanes for terms and breaks, pitch, sales windows, Ramadan, school dates and marks. */
function seasonChart(c) {
  if (!c) return '<div class="mg-empty">The season has no term dates yet (Operations → Seasons).</div>';
  const W = 1140, L = 92, R = 10, t0 = Date.parse(c.from), t1 = Date.parse(iso1(c.to, 1));
  const X = (s) => L + ((Date.parse(s) - t0) / (t1 - t0)) * (W - L - R);
  const span = (a, b) => { const x = Math.max(X(a), L); return { x, w: Math.max(Math.min(X(iso1(b, 1)), W - R) - x, 2) }; };
  const out = [];
  const t = (s) => esc(String(s));
  const tip = (s) => `<title>${t(s)}</title>`;
  const fit = (x, w, y, options, cls, per = 6.2) => { for (const o of options) if (o && o.length * per + 10 <= w) { out.push(`<text x="${(x + w / 2).toFixed(1)}" y="${y}" text-anchor="middle" class="${cls}">${t(o)}</text>`); return; } };
  const lanes = [['Terms', 41], ['Pitch', 73], ['Sales', 98], ['Ramadan', 118], ['School', 138], ['Holidays', 158]];
  lanes.forEach(([n, y]) => out.push(`<text x="4" y="${y}" class="ch-lane">${n.toUpperCase()}</text>`));
  // Month grid.
  for (let d = new Date(c.from.slice(0, 7) + '-01T00:00:00Z'); d <= new Date(c.to + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + 1)) {
    const m = d.toISOString().slice(0, 10); if (m < c.from) continue;
    const x = X(m).toFixed(1);
    out.push(`<line x1="${x}" y1="16" x2="${x}" y2="166" class="ch-grid"/><text x="${(+x + 4).toFixed(1)}" y="12" class="ch-mon">${MON[d.getUTCMonth()]}${d.getUTCMonth() === 0 ? ' ' + d.getUTCFullYear() : ''}</text>`);
  }
  // Terms, with the breaks cut in.
  c.terms.forEach((x) => { const s = span(x.from, x.to); out.push(`<rect x="${s.x.toFixed(1)}" y="22" width="${s.w.toFixed(1)}" height="28" class="ch-term">${tip(`${x.label}: ${range(x.from, x.to)}${x.weeks ? `, ${x.weeks} training weeks` : ''}`)}</rect>`); });
  c.breaks.forEach((x) => { const s = span(x.from, x.to); out.push(`<rect x="${s.x.toFixed(1)}" y="22" width="${s.w.toFixed(1)}" height="28" class="ch-break ${x.tone === 'closed' ? 'closed' : ''}">${tip(`${x.label}: ${range(x.from, x.to)}${x.tone === 'closed' ? ', no training' : ''}`)}</rect>`); fit(s.x, s.w, 40, [x.label, 'Break'], 'ch-break-t'); });
  // Each term's label goes in its longest stretch without a break.
  c.terms.forEach((x) => {
    const cuts = c.breaks.filter((b) => b.to >= x.from && b.from <= x.to).sort((a, b) => (a.from < b.from ? -1 : 1));
    let segs = [], from = x.from;
    cuts.forEach((b) => { if (b.from > from) segs.push([from, iso1(b.from, -1)]); from = iso1(b.to, 1) > from ? iso1(b.to, 1) : from; });
    if (from <= x.to) segs.push([from, x.to]);
    const best = segs.map(([a, z]) => span(a, z)).sort((a, b) => b.w - a.w)[0] || span(x.from, x.to);
    fit(best.x, best.w, 41, [`${x.label}${x.weeks ? ' · ' + x.weeks + ' weeks' : ''}`, x.label], 'ch-term-t', 7.4);
  });
  c.pitch.forEach((x) => { const s = span(x.from, x.to); out.push(`<rect x="${s.x.toFixed(1)}" y="58" width="${(s.w - 1).toFixed(1)}" height="22" class="ch-pitch ${x.tone}">${tip(`${x.label}: ${range(x.from, x.to)}`)}</rect>`); fit(s.x, s.w, 73, [x.label, x.label.split(/[,—–(]/)[0].trim(), { grass: 'Grass', astro: 'Astro', dome: 'Dome', pitch: 'Pitch' }[x.tone]], 'ch-pitch-t'); });
  c.sales.forEach((x) => { const s = span(x.from, x.to); out.push(`<rect x="${(s.x + 1).toFixed(1)}" y="86" width="${(s.w - 2).toFixed(1)}" height="17" class="ch-sale">${tip(`${x.label}: ${range(x.from, x.to)}`)}</rect>`); fit(s.x, s.w, 98, [x.label.replace(/ sales window/i, ' drive'), x.label.split(' ')[0]], 'ch-sale-t'); });
  c.ramadan.forEach((x) => { const s = span(x.from, x.to); out.push(`<rect x="${s.x.toFixed(1)}" y="109" width="${s.w.toFixed(1)}" height="13" class="ch-ram">${tip(`${x.label}: ${range(x.from, x.to)}`)}</rect>`); fit(s.x, s.w, 119, ['Ramadan (expected)', 'Ramadan'], 'ch-small'); });
  c.school.forEach((x) => {
    if (x.tone === 'day') { const cx = X(x.from); out.push(`<rect x="${(cx - 1.5).toFixed(1)}" y="128" width="3" height="14" class="ch-school-d">${tip(`School: ${x.label}, ${range(x.from, x.to)}`)}</rect>`); return; }
    const s = span(x.from, x.to); out.push(`<rect x="${s.x.toFixed(1)}" y="129" width="${s.w.toFixed(1)}" height="12" class="ch-school">${tip(`School: ${x.label}, ${range(x.from, x.to)}${x.note ? ' · ' + x.note : ''}`)}</rect>`);
  });
  c.holidays.forEach((x) => { const cx = (X(x.from) + X(iso1(x.to, 1))) / 2; out.push(`<path d="M${cx.toFixed(1)} 147 l6 6 l-6 6 l-6 -6 z" class="ch-hol">${tip(`${x.label}: ${range(x.from, x.to)}`)}</path>`); out.push(`<text x="${(cx + 9).toFixed(1)}" y="157" class="ch-small">${t(x.label.replace(/\s*\(.*\)$/, ''))}</text>`); });
  c.keyDates.forEach((x) => { const cx = X(x.from); out.push(`<path d="M${cx.toFixed(1)} 160 l4 6 h-8 z" class="ch-key">${tip(`Key date: ${x.label}, ${range(x.from, x.to)}`)}</path>`); });
  // Today.
  if (c.today >= c.from && c.today <= c.to) {
    const x = X(c.today), bx = Math.min(Math.max(x - 24, L), W - R - 48);
    out.push(`<line x1="${x.toFixed(1)}" y1="16" x2="${x.toFixed(1)}" y2="168" class="ch-today"/><rect x="${bx.toFixed(1)}" y="0" width="48" height="15" class="ch-today-b"/><text x="${(bx + 24).toFixed(1)}" y="11.5" text-anchor="middle" class="ch-today-t">TODAY</text>`);
  }
  return `<div class="mg-chartwrap"><svg class="mg-chart" viewBox="0 0 ${W} 170" role="img" aria-label="The season drawn to scale: terms and breaks, pitches, sales windows, Ramadan, the school calendar and public holidays, with today marked">${out.join('')}</svg></div>
    <div class="mg-legend"><span><i class="lg-term"></i>Term</span><span><i class="lg-break"></i>Break, no training</span><span><i class="lg-grass"></i>Grass pitch</span><span><i class="lg-astro"></i>Astroturf</span><span><i class="lg-dome"></i>Indoor Dome</span><span><i class="lg-sale"></i>Sales window</span><span><i class="lg-ram"></i>Ramadan</span><span><i class="lg-school"></i>School calendar</span><span><i class="lg-hol"></i>Public holiday</span><span><i class="lg-key"></i>Important key date</span></div>`;
}

/** The Ministry school calendar beside what the academy does: past dates greyed, the next one marked. */
function schoolTable(rows, today) {
  if (!rows.length) return '<div class="mg-empty">No school dates loaded.</div>';
  const next = rows.find((x) => x.endDate >= today);
  return `<div class="tblwrap mg-scroll"><table class="mg-tbl"><thead><tr><th>When</th><th>School calendar</th><th>At the academy</th></tr></thead><tbody>${rows.map((x) => {
    const past = x.endDate < today, on = x.startDate <= today && x.endDate >= today;
    return `<tr class="${past ? 'mg-past' : ''}${x === next ? ' mg-next' : ''}"><td class="mg-nw">${range(x.startDate, x.endDate)} ${x.endDate.slice(0, 4)}</td><td>${esc(x.title)}${on ? ' <span class="pill p-info">now</span>' : ''}${x.concerns ? `<div class="mini">${esc(x.concerns)}</div>` : ''}</td><td class="mini">${esc(x.notes || '')}</td></tr>`;
  }).join('')}</tbody></table></div>`;
}

const COMING_KIND = { term: ['p-good', 'Term'], closure: ['p-bad', 'Closed'], holiday: ['p-warn', 'Holiday'], ramadan: ['p-info', 'Ramadan'], key: ['p-info', 'Key date'], competition: ['p-good', 'Competition'] };
VIEWS.mgmtToday = async () => {
  const r = await api('/management/today');
  $('page-acts').innerHTML = `<span class="mini">${esc(dt(r.today))}</span>`;
  const s = r.season;
  const head = s ? `<div class="mg-facts">
      <div><span class="mg-k">Season</span><b>${esc(s.name)}</b></div>
      <div><span class="mg-k">Now</span><b>${s.term ? `${esc(s.term.name)} · week ${s.term.week} of ${s.term.weeks}` : 'Between terms'}</b>${s.term ? `<span class="mini">${s.term.weeksLeft} week${s.term.weeksLeft === 1 ? '' : 's'} left</span>` : ''}</div>
      ${s.next ? `<div><span class="mg-k">Next term</span><b>${esc(s.next.name)} · ${esc(shortDay(s.next.startDate))}</b><span class="mini">in ${s.next.daysAway} days</span></div>` : ''}
      <div><span class="mg-k">Training</span><b>${s.training.now ? esc(s.training.now) : 'Times not set'}</b>${s.training.next ? `<span class="mini">${esc(s.training.next)}</span>` : ''}</div>
    </div>` : '';
  const chart = `<section class="card mg-hero">${head}${seasonChart(r.chart)}</section>`;
  const comingRows = r.coming.map((c) => `<div class="mg-line"><span>${pill(COMING_KIND[c.kind][0], COMING_KIND[c.kind][1])} ${c.kind === 'competition' ? `<a class="lnk2" data-act="compOpen" data-a1="${c.id}">${esc(c.what)}</a>` : esc(c.what)}${c.note && c.kind === 'key' ? ` <span class="mini">· ${esc(c.note)}</span>` : ''}</span><span class="mini mg-nw">${range(c.date, c.to)}</span></div>`);
  const coming = box('Coming up', lines(comingRows, 'Nothing important in the next six weeks.') + '<div class="mg-foot">Term dates, closures, Ramadan, holidays, competitions and the key dates marked important.</div>', can('management.edit') ? open('mgmtTasks', 'Key dates') : '');
  const school = box('School calendar and key dates', schoolTable(r.schoolDates, r.today) + '<div class="mg-foot">Ministry of Education calendar 2026–27. Ramadan and the Eids depend on the moon sighting.</div>');

  const h = r.happening;
  const today = box('Happening today', [
    h.slots.length ? h.slots.map((sl) => line(`<b>${esc(sl.time)}</b> ${sl.sessions.map((x) => esc(x.team) + (x.coach ? ` <span class="mini">(${esc(x.coach)})</span>` : '')).join(', ')}`, '')).join('') : '<div class="mg-empty">No sessions today.</div>',
    h.registersOpen.length ? line(`<span class="mg-warn">${h.registersOpen.length} register${h.registersOpen.length === 1 ? '' : 's'} not taken</span>: ${h.registersOpen.slice(0, 6).map((x) => esc(x.team)).join(', ')}`, open('attendance')) : '',
    h.trials.length ? line(`${h.trials.length} trial${h.trials.length === 1 ? '' : 's'} booked today: ${h.trials.map((x) => esc(x.child)).join(', ')}`, open('leads')) : '',
    ...h.competitions.map((c) => line(`Competition today: <b>${esc(c.name)}</b>`, `<a class="lnk2 mini" data-act="compOpen" data-a1="${c.id}">Open →</a>`)),
  ].join(''), open('sessions', 'Schedule'));

  const n = r.needs;
  const needs = box('Needs doing', [
    ...n.tasks.slice(0, 8).map((x) => line(`<label class="mg-check"><input type="checkbox" data-mg-done="${x.id}" aria-label="Done"> <span>${esc(x.title)}${x.overdue ? ' <span class="mg-warn">overdue</span>' : ''}</span></label>`, `${esc(x.owner || '')} · ${esc(shortDay(x.dueDate))}`)),
    n.tasks.length > 8 ? `<div class="mg-foot">${n.tasks.length - 8} more due · ${open('mgmtTasks', 'All tasks')}</div>` : '',
    n.tasks.length ? '' : `<div class="mg-empty">No task due today (${n.tasksOpen} open).</div>`,
    n.decisionsWaiting ? line(`${n.decisionsWaiting} decision${n.decisionsWaiting === 1 ? '' : 's'} waiting`, open('mgmtTasks', 'Decisions')) : '',
    n.followUps.length ? line(`<span class="mg-warn">${n.followUps.length} trial follow-up call${n.followUps.length === 1 ? '' : 's'} due</span>: ${n.followUps.slice(0, 5).map((l) => esc(l.child)).join(', ')}`, open('leads')) : '',
    ...n.fullTeams.map((x) => line(`<b>${esc(x.name)}</b> is ${x.count > x.capacity ? 'over' : 'at'} its limit`, `${x.count} / ${x.capacity} · <a class="lnk2" data-act="showRoster" data-a1="${x.id}" data-a2="${esc(x.name)}">Open →</a>`)),
  ].join(''), open('mgmtTasks', 'All tasks'));

  const mo = r.money;
  const money_ = mo ? box('Money', [
    line(`Instalments overdue: <b>${mo.instalmentsOverdue.count}</b>`, `${money(mo.instalmentsOverdue.amount)} · ${open('comms', 'Reminders')}`),
    line(`Invoices unpaid past their date: <b>${mo.invoicesOverdue.count}</b>`, `${money(mo.invoicesOverdue.amount)} · ${open('invoices', 'Invoices')}`),
    ...mo.competitions.map((c) => line(`${esc(c.name)}: ${c.notInvoiced ? `${c.notInvoiced} confirmed not invoiced` : ''}${c.notInvoiced && c.unpaid ? ', ' : ''}${c.unpaid ? `${c.unpaid} not paid` : ''}`, `<a class="lnk2 mini" data-act="compOpen" data-a1="${c.id}">Open →</a>`)),
  ].join('')) : '';
  const pay = r.payables ? box('Payables due', [
    line(`Next 14 days: <b>${r.payables.next14.count}</b>`, money(r.payables.next14.amount)),
    ...r.payables.next14.rows.slice(0, 5).map((p) => line(`${esc(p.supplier)} · <span class="mini">${esc(p.what).slice(0, 60)}</span>`, `${p.amount != null ? money(p.amount) : '—'} · ${esc(shortDay(p.dueDate))}`)),
    r.payables.overdue.count ? line(`<span class="mg-warn">Overdue: ${r.payables.overdue.count}</span>`, money(r.payables.overdue.amount)) : '',
    r.payables.awaitingApproval ? line(`Awaiting approval: ${r.payables.awaitingApproval}`, '') : '',
  ].join(''), open('mgmtPayables')) : '';
  const g = r.gaps;
  const gaps = box('Gaps', [
    g.coaches ? (g.coaches.available ? lines(g.coaches.rows.map((x) => line(`${esc(x.name)} · ${d1(x.date)}`, `${x.sessions} sessions, no mark`)), 'Every part-time coach day is marked.') : `<div class="mg-empty">${esc(g.coaches.reason)}</div>`) : '',
    g.stock.length ? line(`<span class="mg-warn">${g.stock.length} size${g.stock.length === 1 ? '' : 's'} LOW or OUT</span>: ${g.stock.slice(0, 4).map((i) => `${esc(i.name)} ${esc(i.size || '')}`).join(', ')}`, open('inventory')) : '<div class="mg-empty">No stock LOW or OUT.</div>',
  ].join(''));
  const plan = r.planner ? box(`Season planner · ${esc(r.planner.season)}`, r.planner.next
    ? line(`Next: <b>${esc(r.planner.next.label)}</b>`, `${r.planner.next.due ? 'due ' + esc(shortDay(r.planner.next.due)) : ''} · ${r.planner.settled}/${r.planner.of} settled`)
    : '<div class="mg-empty">All seven steps are settled.</div>', open('mgmtPlanner')) : '';

  $('view').innerHTML = `${chart}
    <div class="mg-two">${school}${coming}</div>
    <div class="mg-masonry">${needs}${today}${money_}${pay}${gaps}${plan}</div>`;
  $('view').querySelectorAll('[data-mg-done]').forEach((el) => el.addEventListener('change', async () => {
    try { await api(`/management/tasks/${el.dataset.mgDone}/done`, { method: 'POST', body: JSON.stringify({ done: el.checked }) }); toast(el.checked ? 'Done' : 'Reopened'); } catch (e) { toast(e.message); el.checked = !el.checked; }
  }));
};


// =====================================================================================
// 2. Tasks & decisions (and management reminders)
// =====================================================================================
const MT = { allDates: false, tab: 'tasks', tf: { status: 'OPEN', urgency: '', ownerId: '', search: '' }, df: { status: 'OPEN', kind: '' }, owners: null, tasks: [], decisions: [], reminders: [] };
VIEWS.mgmtTasks = async () => {
  const edit = can('management.edit');
  if (edit && !MT.owners) MT.owners = await api('/management/owners');
  const tabs = [['tasks', 'Tasks'], ['decisions', 'Decisions'], ['reminders', 'Key dates'], ['school', 'School calendar']];
  $('page-acts').innerHTML = MT.tab === 'tasks' ? '<button class="btn sm" data-act="mgTaskNew">+ New task</button>'
    : edit && MT.tab === 'decisions' ? '<button class="btn sm" data-act="mgDecNew">+ New decision</button>'
    : edit && MT.tab === 'reminders' ? '<button class="btn sm" data-act="mgRemNew">+ New key date</button>'
    : edit && MT.tab === 'school' ? '<button class="btn sm" data-act="mgRemNew" data-a1="SCHOOL">+ New school date</button>' : '';
  const head = (extra) => `<div class="mg-bar"><div class="tabs">${tabs.map(([k, t]) => `<button class="tab ${MT.tab === k ? 'on' : ''}" data-act="mgTab" data-a1="${k}">${t}</button>`).join('')}</div>${extra || ''}</div>`;
  if (MT.tab === 'tasks') {
    MT.tasks = await api('/management/tasks' + q(MT.tf));
    const sel = (id, k, opts, label) => `<select class="sel" id="${id}" data-tf="${k}" aria-label="${label}">${opts.map(([v, t]) => opt(v, t, MT.tf[k] === v)).join('')}</select>`;
    $('view').innerHTML = head() + `<div class="mg-filters">
      ${edit ? sel('tf-o', 'ownerId', [['', 'Every owner'], ...MT.owners.map((o) => [o.id, o.name]), ['none', 'Not a staff user']], 'Owner') : '<span class="mini">Your tasks</span>'}
      ${sel('tf-u', 'urgency', [['', 'Any urgency'], ...Object.entries(URG).map(([k, v]) => [k, v[1]])], 'Urgency')}
      ${sel('tf-s', 'status', [['OPEN', 'Open'], ['DONE', 'Done'], ['ALL', 'All']], 'Status')}
      <input class="in" id="tf-q" data-tf="search" value="${esc(MT.tf.search)}" placeholder="Search tasks" aria-label="Search tasks">
      <span class="mini mg-count">${MT.tasks.length} task${MT.tasks.length === 1 ? '' : 's'}</span></div><div id="mg-tasks"></div>`;
    $('view').querySelectorAll('[data-tf]').forEach((el) => el.addEventListener('change', () => { MT.tf[el.dataset.tf] = el.value; VIEWS.mgmtTasks(); }));
    RERENDER.tasks = renderTasks; renderTasks();
  } else if (MT.tab === 'decisions') {
    MT.decisions = await api('/management/decisions' + q(MT.df));
    $('view').innerHTML = head() + `<div class="mg-filters">
      <select class="sel" id="df-s" data-df="status" aria-label="Status">${[['OPEN', 'Waiting'], ['ANSWERED', 'Answered'], ['ALL', 'All']].map(([v, t]) => opt(v, t, MT.df.status === v)).join('')}</select>
      <select class="sel" id="df-k" data-df="kind" aria-label="Kind">${[['', 'Any kind'], ...Object.entries(KIND)].map(([v, t]) => opt(v, t, MT.df.kind === v)).join('')}</select>
      <span class="mini mg-count">${MT.decisions.length} decision${MT.decisions.length === 1 ? '' : 's'} · an answered ruling becomes a Playbook entry</span></div>
      ${MT.decisions.length ? `<div class="card mg-list">${MT.decisions.map((d) => `<details class="mg-item">
        <summary><span class="mg-item-main">${pill(d.kind === 'RULING' ? 'p-warn' : 'p-info', KIND[d.kind])} <b>${esc(d.question)}</b></span><span class="mini mg-nw">${d.withWho ? esc(d.withWho) : ''}${d.status === 'ANSWERED' ? ` · answered ${esc(shortDay(String(d.answeredAt || '').slice(0, 10) || d.updatedAt.slice(0, 10)))}` : ''}</span></summary>
        <div class="mg-item-body">
          ${d.context ? `<div class="mg-know">${esc(d.context)}</div>` : ''}
          ${d.answer ? `<div class="mg-say"><b>Answer:</b> ${esc(d.answer)}</div>` : ''}
          <div class="mini">${d.workstream ? esc(d.workstream) : ''}${d.playbookEntryId ? ' · in the Playbook' : ''}${edit ? `${d.workstream || d.playbookEntryId ? ' · ' : ''}<a class="lnk2" data-act="mgDecAnswer" data-a1="${d.id}">${d.status === 'ANSWERED' ? 'Change the answer' : 'Answer'}</a> · <a class="lnk2" data-act="mgDecEdit" data-a1="${d.id}">Edit</a>${d.status === 'ANSWERED' ? ` · <a class="lnk2" data-act="mgDecReopen" data-a1="${d.id}">Reopen</a>` : ''}` : ''}</div>
        </div></details>`).join('')}</div>` : '<div class="card empty">Nothing here.</div>'}`;
    $('view').querySelectorAll('[data-df]').forEach((el) => el.addEventListener('change', () => { MT.df[el.dataset.df] = el.value; VIEWS.mgmtTasks(); }));
  } else {
    const school = MT.tab === 'school';
    MT.reminders = await api('/management/reminders' + q(school ? { kind: 'SCHOOL' } : { from: MT.allDates ? '' : dubaiToday() }));
    const toggle = school ? '' : `<label class="mini mg-nw"><input type="checkbox" id="mr-all" ${MT.allDates ? 'checked' : ''}> Show past dates</label>`;
    $('view').innerHTML = head(toggle) + `<div class="mini" style="margin:-4px 0 10px">${school
      ? 'The Ministry of Education school calendar, beside what the academy does on each date. It is drawn on the season chart; it never closes training (closures stay with Operations).'
      : 'Key dates sit in the academy calendar as their own kind, so there is one calendar. Tick ★ for the ones that belong under Today → Coming up.'}</div>
      ${MT.reminders.length ? `<div class="card tblwrap"><table class="mg-tbl"><thead><tr>${school ? '' : '<th title="Important: shown under Coming up">★</th>'}<th>When</th><th>${school ? 'School calendar' : 'Key date'}</th><th>${school ? 'Whose date' : 'Concerns'}</th>${school ? '<th>At the academy</th>' : '<th>Repeats</th><th>Notes</th>'}${edit ? '<th></th>' : ''}</tr></thead><tbody>
      ${MT.reminders.map((e) => `<tr class="${e.endDate < dubaiToday() ? 'mg-past' : ''}">${school ? '' : `<td><input type="checkbox" data-mg-imp="${e.id}" ${e.important ? 'checked' : ''} ${edit ? '' : 'disabled'} aria-label="Important"></td>`}
        <td class="mg-nw">${range(e.startDate, e.endDate)} ${e.endDate.slice(0, 4)}</td><td>${esc(e.title)}</td><td class="mini">${esc(e.concerns || '')}</td>
        ${school ? `<td class="mini">${esc(e.notes || '')}</td>` : `<td class="mini">${esc((REPEAT.find((x) => x[0] === (e.repeatRule || '')) || ['', ''])[1])}</td><td class="mini mg-clamp" title="${esc(e.notes || '')}">${esc(e.notes || '')}</td>`}
        ${edit ? `<td><a class="lnk2 mini" data-act="mgRemEdit" data-a1="${e.id}">Edit</a></td>` : ''}</tr>`).join('')}
      </tbody></table></div>` : `<div class="card empty">${school ? 'No school dates loaded.' : 'No key dates from today on.'}</div>`}`;
    $('mr-all')?.addEventListener('change', () => { MT.allDates = $('mr-all').checked; VIEWS.mgmtTasks(); });
    $('view').querySelectorAll('[data-mg-imp]').forEach((el) => el.addEventListener('change', async () => {
      try { await api('/management/reminders/' + el.dataset.mgImp, { method: 'PATCH', body: JSON.stringify({ important: el.checked }) }); toast(el.checked ? 'Shown under Coming up' : 'Taken off Coming up'); } catch (x) { toast(x.message); el.checked = !el.checked; }
    }));
  }
};
M.mgTab = (k) => { MT.tab = k; VIEWS.mgmtTasks(); };
function renderTasks() {
  const get = { title: (t) => t.title, owner: (t) => t.owner, urgency: (t) => Object.keys(URG).indexOf(t.urgency), due: (t) => t.dueDate, ws: (t) => t.workstream };
  const rows = sorted('tasks', MT.tasks, get);
  $('mg-tasks').innerHTML = rows.length ? `<div class="card tblwrap"><table><thead><tr><th></th>${th('tasks', 'title', 'Task')}${th('tasks', 'owner', 'Owner')}${th('tasks', 'urgency', 'Urgency')}${th('tasks', 'due', 'Due')}${th('tasks', 'ws', 'Workstream')}</tr></thead><tbody>
    ${rows.map((t) => `<tr class="${t.status === 'DONE' ? 'mg-done' : ''}"><td><input type="checkbox" data-mg-done="${t.id}" ${t.status === 'DONE' ? 'checked' : ''} aria-label="Done"></td>
      <td><a class="lnk2" data-act="mgTaskEdit" data-a1="${t.id}">${esc(t.title)}</a>${t.party ? `<div class="mini">${esc(t.party)}</div>` : ''}</td>
      <td class="mini">${esc(t.owner || '—')}</td><td>${pill(URG[t.urgency][0], URG[t.urgency][1])}</td>
      <td class="mini" style="white-space:nowrap">${t.overdue ? '<span class="mg-warn">' + d1(t.dueDate) + '</span>' : d1(t.dueDate)}</td><td class="mini">${esc(t.workstream || '')}</td></tr>`).join('')}
    </tbody></table></div>` : '<div class="card empty">No tasks match.</div>';
  $('mg-tasks').querySelectorAll('[data-mg-done]').forEach((el) => el.addEventListener('change', async () => {
    try { await api(`/management/tasks/${el.dataset.mgDone}/done`, { method: 'POST', body: JSON.stringify({ done: el.checked }) }); toast(el.checked ? 'Done' : 'Reopened'); VIEWS.mgmtTasks(); } catch (e) { toast(e.message); }
  }));
}
function taskForm(t) {
  t = t || {};
  const edit = can('management.edit');
  return `<div class="frm">
    <div class="full"><label class="lbl" for="mt-title">Task</label><input class="in" id="mt-title" maxlength="200" value="${esc(t.title || '')}"></div>
    <div class="full"><label class="lbl" for="mt-detail">Detail</label><textarea class="in" id="mt-detail" rows="4" maxlength="4000">${esc(t.detail || '')}</textarea></div>
    ${edit ? `<div><label class="lbl" for="mt-owner">Owner</label><select class="sel" id="mt-owner">${[['', t.ownerId ? 'No staff user' : (t.owner ? t.owner + ' (name only)' : 'Nobody yet')], ...MT.owners.map((o) => [o.id, o.name])].map(([v, n]) => opt(v, n, (t.ownerId || '') === v)).join('')}</select></div>` : ''}
    <div><label class="lbl" for="mt-urg">Urgency</label><select class="sel" id="mt-urg">${Object.entries(URG).map(([k, v]) => opt(k, v[1], (t.urgency || 'SOON') === k)).join('')}</select></div>
    <div><label class="lbl" for="mt-due">Due</label><input class="in" type="date" id="mt-due" value="${esc(t.dueDate || '')}"></div>
    <div><label class="lbl" for="mt-ws">Workstream</label><input class="in" id="mt-ws" maxlength="40" value="${esc(t.workstream || '')}" placeholder="coaches, venue, kit…"></div>
    <div><label class="lbl" for="mt-party">With (outside party)</label><input class="in" id="mt-party" maxlength="160" value="${esc(t.party || '')}"></div>
    <div class="full"><label class="lbl" for="mt-src">Source</label><input class="in" id="mt-src" maxlength="1000" value="${esc(t.source || '')}" placeholder="Email, meeting…"></div>
  </div><div id="mt-err" style="margin-top:10px"></div>`;
}
const taskBody = () => {
  const b = { title: val('mt-title'), detail: val('mt-detail') || null, urgency: val('mt-urg'), dueDate: val('mt-due') || null, workstream: val('mt-ws') || null, party: val('mt-party') || null, source: val('mt-src') || null };
  if ($('mt-owner') && val('mt-owner')) b.ownerId = val('mt-owner');
  return b;
};
M.mgTaskNew = () => openDrawer('New task', taskForm() + '<div class="row-end"><button class="btn ghost" data-act="closeDrawer">Cancel</button><button class="btn" data-act="mgTaskCreate">Add</button></div>');
M.mgTaskCreate = async () => { try { await api('/management/tasks', { method: 'POST', body: JSON.stringify(taskBody()) }); closeDrawer(); toast('Task added'); VIEWS.mgmtTasks(); } catch (e) { err('mt-err', e); } };
M.mgTaskEdit = (id) => {
  const t = MT.tasks.find((x) => x.id === id); if (!t) return;
  openDrawer('Task', taskForm(t) + `<div class="row-end">${can('management.edit') ? `<button class="btn ghost" data-act="mgTaskDelete" data-a1="${id}">Delete</button>` : ''}<button class="btn ghost" data-act="closeDrawer">Cancel</button><button class="btn" data-act="mgTaskSave" data-a1="${id}">Save</button></div>`);
};
M.mgTaskSave = async (id) => {
  const b = taskBody(); if ($('mt-owner') && !val('mt-owner')) delete b.ownerId;
  try { await api('/management/tasks/' + id, { method: 'PATCH', body: JSON.stringify(b) }); closeDrawer(); toast('Saved'); VIEWS.mgmtTasks(); } catch (e) { err('mt-err', e); }
};
M.mgTaskDelete = async (id) => { if (!confirm('Delete this task for good?')) return; try { await api('/management/tasks/' + id, { method: 'DELETE' }); closeDrawer(); toast('Deleted'); VIEWS.mgmtTasks(); } catch (e) { err('mt-err', e); } };

function decForm(d) {
  d = d || {};
  return `<div class="frm">
    <div><label class="lbl" for="md-kind">Kind</label><select class="sel" id="md-kind">${Object.entries(KIND).map(([k, v]) => opt(k, v, (d.kind || 'QUESTION') === k)).join('')}</select></div>
    <div><label class="lbl" for="md-with">With</label><input class="in" id="md-with" maxlength="120" value="${esc(d.withWho || '')}" placeholder="Mahmoud, Karim, the venue…"></div>
    <div class="full"><label class="lbl" for="md-q">Question</label><textarea class="in" id="md-q" rows="3" maxlength="2000">${esc(d.question || '')}</textarea></div>
    <div class="full"><label class="lbl" for="md-ctx">Context</label><textarea class="in" id="md-ctx" rows="4" maxlength="4000">${esc(d.context || '')}</textarea></div>
    <div><label class="lbl" for="md-ws">Workstream</label><input class="in" id="md-ws" maxlength="40" value="${esc(d.workstream || '')}"></div>
  </div><div id="md-err" style="margin-top:10px"></div>`;
}
const decBody = () => ({ kind: val('md-kind'), withWho: val('md-with') || null, question: val('md-q'), context: val('md-ctx') || null, workstream: val('md-ws') || null });
M.mgDecNew = () => openDrawer('New decision', decForm() + '<div class="row-end"><button class="btn ghost" data-act="closeDrawer">Cancel</button><button class="btn" data-act="mgDecCreate">Add</button></div>');
M.mgDecCreate = async () => { try { await api('/management/decisions', { method: 'POST', body: JSON.stringify(decBody()) }); closeDrawer(); toast('Added'); VIEWS.mgmtTasks(); } catch (e) { err('md-err', e); } };
M.mgDecEdit = (id) => { const d = MT.decisions.find((x) => x.id === id); openDrawer('Decision', decForm(d) + `<div class="row-end"><button class="btn ghost" data-act="closeDrawer">Cancel</button><button class="btn" data-act="mgDecSave" data-a1="${id}">Save</button></div>`); };
M.mgDecSave = async (id) => { try { await api('/management/decisions/' + id, { method: 'PATCH', body: JSON.stringify(decBody()) }); closeDrawer(); toast('Saved'); VIEWS.mgmtTasks(); } catch (e) { err('md-err', e); } };
M.mgDecReopen = async (id) => { try { await api(`/management/decisions/${id}/reopen`, { method: 'POST', body: '{}' }); toast('Reopened'); VIEWS.mgmtTasks(); } catch (e) { toast(e.message); } };
M.mgDecAnswer = (id) => {
  const d = MT.decisions.find((x) => x.id === id);
  openDrawer('Answer', `<p style="margin-top:0"><b>${esc(d.question)}</b></p>
    <label class="lbl" for="ma-a">Answer</label><textarea class="in" id="ma-a" rows="5" maxlength="4000">${esc(d.answer || '')}</textarea>
    <label style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" id="ma-pb" ${d.kind === 'RULING' || d.playbookEntryId ? 'checked' : ''}> Put it in the Playbook as a ruling</label>
    <label class="lbl" for="ma-topic" style="margin-top:8px">Playbook topic</label><input class="in" id="ma-topic" maxlength="80" value="Rulings">
    <div id="ma-err" style="margin-top:10px"></div>
    <div class="row-end"><button class="btn ghost" data-act="closeDrawer">Cancel</button><button class="btn" data-act="mgDecAnswerGo" data-a1="${id}">Save the answer</button></div>`);
};
M.mgDecAnswerGo = async (id) => {
  try { await api(`/management/decisions/${id}/answer`, { method: 'POST', body: JSON.stringify({ answer: val('ma-a'), toPlaybook: $('ma-pb').checked, topic: val('ma-topic') || undefined }) }); closeDrawer(); toast('Answered'); VIEWS.mgmtTasks(); }
  catch (e) { err('ma-err', e); }
};

function remForm(e, kind) {
  e = e || {};
  const school = (e.kind || kind) === 'SCHOOL';
  return `<div class="frm">
    <div class="full"><label class="lbl" for="mr-t">${school ? 'School date' : 'Key date'}</label><input class="in" id="mr-t" maxlength="160" value="${esc(e.title || '')}"></div>
    <div><label class="lbl" for="mr-a">From</label><input class="in" type="date" id="mr-a" value="${esc(e.startDate || '')}"></div>
    <div><label class="lbl" for="mr-b">To</label><input class="in" type="date" id="mr-b" value="${esc(e.endDate || '')}"></div>
    <div><label class="lbl" for="mr-c">${school ? 'Whose date' : 'Concerns'}</label><input class="in" id="mr-c" maxlength="120" value="${esc(e.concerns || '')}" placeholder="${school ? 'Ministry calendar' : 'Mahmoud, Accounts, the venue…'}"></div>
    ${school ? '' : `<div><label class="lbl" for="mr-r">Repeats</label><select class="sel" id="mr-r">${REPEAT.map(([k, v]) => opt(k, v, (e.repeatRule || '') === k)).join('')}</select></div>
    <label class="full" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="mr-imp" ${e.important ? 'checked' : ''}> Important: show it under Today → Coming up</label>`}
    <div class="full"><label class="lbl" for="mr-n">${school ? 'At the academy' : 'Notes'}</label><textarea class="in" id="mr-n" rows="3" maxlength="1000">${esc(e.notes || '')}</textarea></div>
  </div><input type="hidden" id="mr-kind" value="${school ? 'SCHOOL' : 'MANAGEMENT'}"><div id="mr-err" style="margin-top:10px"></div>`;
}
const remBody = () => {
  const b = { title: val('mr-t'), startDate: val('mr-a'), endDate: val('mr-b') || undefined, concerns: val('mr-c') || undefined, notes: val('mr-n') || undefined };
  if ($('mr-r')) b.repeatRule = val('mr-r') || undefined;
  if ($('mr-imp')) b.important = $('mr-imp').checked;
  return b;
};
M.mgRemNew = (kind) => openDrawer(kind === 'SCHOOL' ? 'New school date' : 'New key date', remForm(null, kind) + '<div class="row-end"><button class="btn ghost" data-act="closeDrawer">Cancel</button><button class="btn" data-act="mgRemCreate">Add</button></div>');
M.mgRemCreate = async () => { try { await api('/management/reminders', { method: 'POST', body: JSON.stringify({ ...remBody(), kind: val('mr-kind') }) }); closeDrawer(); toast('Added'); VIEWS.mgmtTasks(); } catch (e) { err('mr-err', e); } };
M.mgRemEdit = (id) => { const e = MT.reminders.find((x) => x.id === id); openDrawer(e.kind === 'SCHOOL' ? 'School date' : 'Key date', remForm(e) + `<div class="row-end"><button class="btn ghost" data-act="mgRemDelete" data-a1="${id}">Delete</button><button class="btn ghost" data-act="closeDrawer">Cancel</button><button class="btn" data-act="mgRemSave" data-a1="${id}">Save</button></div>`); };
M.mgRemSave = async (id) => {
  const b = remBody(); const patch = { ...b, concerns: b.concerns ?? null, notes: b.notes ?? null };
  if ('repeatRule' in b) patch.repeatRule = b.repeatRule ?? null;
  try { await api('/management/reminders/' + id, { method: 'PATCH', body: JSON.stringify(patch) }); closeDrawer(); toast('Saved'); VIEWS.mgmtTasks(); } catch (e) { err('mr-err', e); }
};
M.mgRemDelete = async (id) => { if (!confirm('Delete this date?')) return; try { await api('/management/reminders/' + id, { method: 'DELETE' }); closeDrawer(); toast('Deleted'); VIEWS.mgmtTasks(); } catch (e) { err('mr-err', e); } };
// =====================================================================================
// 3. Payables and suppliers
// =====================================================================================
const PY = { tab: 'payables', f: { status: 'OWED', supplierId: '', search: '' }, rows: [], suppliers: [], totals: null };
const SUP_KIND = { VENUE: 'Venue', SUPPLIER: 'Supplier', LEAGUE: 'League or cup', OTHER: 'Other' };
VIEWS.mgmtPayables = async () => {
  const edit = can('payable.edit');
  PY.suppliers = await api('/management/suppliers');
  const tabs = `<div class="tabs"><button class="tab ${PY.tab === 'payables' ? 'on' : ''}" data-act="mgPyTab" data-a1="payables">Payables</button><button class="tab ${PY.tab === 'suppliers' ? 'on' : ''}" data-act="mgPyTab" data-a1="suppliers">Suppliers and contacts</button></div>`;
  $('page-acts').innerHTML = edit ? (PY.tab === 'payables' ? '<button class="btn sm" data-act="mgPayNew">+ New payable</button>' : '<button class="btn sm" data-act="mgSupNew">+ New supplier</button>') : '';
  if (PY.tab === 'suppliers') {
    PY.sf = PY.sf || { group: '', search: '' };
    $('view').innerHTML = `<div class="mg-bar">${tabs}</div><div class="mg-filters">
      <div class="chips">${[['', 'All'], ...Object.entries(SUP_KIND)].map(([k, v]) => `<button class="chipbtn ${PY.sf.group === k ? 'on' : ''}" data-act="mgSupGroup" data-a1="${k}">${v} <span class="mini">${k ? PY.suppliers.filter((s) => s.group === k).length : PY.suppliers.length}</span></button>`).join('')}</div>
      <input class="in" id="sf-q" value="${esc(PY.sf.search)}" placeholder="Search a name, contact or email" aria-label="Search suppliers">
      <span class="mini mg-count">Staff and coaches are users, not suppliers</span></div><div id="mg-sup"></div>`;
    let tm; $('sf-q').addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => { PY.sf.search = $('sf-q').value.trim(); renderSuppliers(); }, 200); });
    renderSuppliers();
    return;
  }
  const r = await api('/management/payables' + q(PY.f));
  PY.rows = r.data; PY.totals = r.totals;
  const o = r.overall;
  const stat = (l, n, cls) => `<div class="mg-stat"><span class="mg-k">${l}</span><b class="${cls || ''}">${n}</b></div>`;
  $('view').innerHTML = `<div class="mg-bar">${tabs}</div>
    <div class="card mg-stats">${stat('Still to pay', money(o.owed))}${stat('Overdue', money(o.overdue), o.overdue ? 'mg-warn' : '')}${stat('Awaiting approval', o.awaitingApproval)}${stat('Receivable', money(o.receivable))}${o.unknownAmounts ? stat('No amount yet', o.unknownAmounts) : ''}</div>
    <div class="mg-filters">
      <select class="sel" id="py-s" data-pf="status" aria-label="Status">${[['OWED', 'Still to pay'], ['', 'All statuses'], ...Object.entries(PAY).map(([k, v]) => [k, v[1]])].map(([k, v]) => opt(k, v, PY.f.status === k)).join('')}</select>
      <select class="sel" id="py-sup" data-pf="supplierId" aria-label="Supplier">${[['', 'All suppliers'], ...PY.suppliers.map((s) => [s.id, s.name])].map(([k, v]) => opt(k, v, PY.f.supplierId === k)).join('')}</select>
      <input class="in" id="py-q" data-pf="search" value="${esc(PY.f.search)}" placeholder="Search what or reference" aria-label="Search payables">
      <span class="mini mg-count">${r.data.length} row${r.data.length === 1 ? '' : 's'} · no effect on invoices or revenue</span></div><div id="mg-pay"></div>`;
  $('view').querySelectorAll('[data-pf]').forEach((el) => el.addEventListener('change', () => { PY.f[el.dataset.pf] = el.value; VIEWS.mgmtPayables(); }));
  RERENDER.pay = renderPay; renderPay();
};
M.mgSupGroup = (k) => { PY.sf.group = k; VIEWS.mgmtPayables(); };
/** One row per supplier; open a row for its contacts (name, role, email, phone, notes) and its open payables. */
function renderSuppliers() {
  const s = PY.sf.search.toLowerCase();
  const rows = PY.suppliers.filter((x) => (!PY.sf.group || x.group === PY.sf.group)
    && (!s || [x.name, x.supplies, x.notes, ...(x.contacts || []).flatMap((c) => [c.name, c.role, c.email, c.phone])].some((v) => String(v || '').toLowerCase().includes(s))));
  const edit = can('payable.edit');
  $('mg-sup').innerHTML = rows.length ? `<div class="card mg-list">${rows.map((x) => {
    const cs = x.contacts || [], first = cs[0];
    return `<details class="mg-item"${s ? ' open' : ''}>
      <summary class="mg-sup-row"><span class="mg-sup-name"><b>${esc(x.name)}</b>${x.supplies ? `<span class="mini">${esc(x.supplies)}</span>` : ''}</span>
        <span class="mini">${SUP_KIND[x.group]}</span>
        <span class="mini mg-clip">${first ? esc(first.name) + (first.email ? ' · ' + esc(first.email) : first.phone ? ' · ' + esc(first.phone) : '') : 'No contact'}${cs.length > 1 ? ` <b>+${cs.length - 1}</b>` : ''}</span>
        <span class="mini mg-r">${x.openPayables ? `<b>${x.openPayables}</b> open · ${money(x.owed)}` : '—'}</span></summary>
      <div class="mg-item-body">
        ${cs.length ? `<div class="mg-contacts">${cs.map((c) => `<div class="mg-contact"><b>${esc(c.name)}</b>${c.role ? `<span class="mini">${esc(c.role)}</span>` : ''}
          ${c.email || c.phone ? `<span class="mini">${c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : ''}${c.email && c.phone ? ' · ' : ''}${c.phone ? esc(c.phone) : ''}</span>` : ''}
          ${c.notes ? `<span class="mini mg-clamp3" title="${esc(c.notes)}">${esc(c.notes)}</span>` : ''}</div>`).join('')}</div>` : '<div class="mg-empty">No contacts yet.</div>'}
        ${x.notes ? `<div class="mg-know">${esc(x.notes)}</div>` : ''}
        <div class="mini" style="margin-top:6px">${x.openPayables ? `<a class="lnk2" data-act="mgSupPayables" data-a1="${x.id}">Its payables →</a>` : ''}${edit ? `${x.openPayables ? ' · ' : ''}<a class="lnk2" data-act="mgSupEdit" data-a1="${x.id}">Edit</a>` : ''}</div>
      </div></details>`;
  }).join('')}</div>` : '<div class="card empty">No supplier matches.</div>';
}
M.mgSupPayables = (id) => { PY.tab = 'payables'; PY.f = { status: '', supplierId: id, search: '' }; VIEWS.mgmtPayables(); };
function renderPay() {
  const get = { supplier: (p) => p.supplier, what: (p) => p.what, amount: (p) => p.amount, due: (p) => p.dueDate, status: (p) => p.status };
  const rows = sorted('pay', PY.rows, get);
  $('mg-pay').innerHTML = rows.length ? `<div class="card tblwrap"><table><thead><tr>${th('pay', 'supplier', 'Supplier')}${th('pay', 'what', 'What for')}${th('pay', 'amount', 'Amount (VAT incl.)', true)}${th('pay', 'due', 'Due')}${th('pay', 'status', 'Status')}<th>Document</th></tr></thead><tbody>
    ${rows.map((p) => `<tr><td>${esc(p.supplier)}</td><td><a class="lnk2" data-act="mgPayOpen" data-a1="${p.id}">${esc(p.what)}</a>${p.reference ? `<div class="mini">${esc(p.reference)}</div>` : ''}</td>
      <td class="num">${p.amount != null ? money(p.amount) : '<span class="mini">not known</span>'}</td><td class="mini" style="white-space:nowrap">${p.overdue ? `<span class="mg-warn">${d1(p.dueDate)}</span>` : d1(p.dueDate)}</td>
      <td>${pill(PAY[p.status][0], PAY[p.status][1])}${p.approvedBy ? `<div class="mini">by ${esc(p.approvedBy)}, ${d1(p.approvedAt)}</div>` : ''}${p.paidOn ? `<div class="mini">paid ${d1(p.paidOn)}</div>` : ''}</td>
      <td>${p.document ? `<a class="lnk2 mini" data-act="mgPayDoc" data-a1="${p.id}" data-a2="${esc(p.document.name)}">PDF</a>` : '<span class="mini">—</span>'}</td></tr>`).join('')}
    </tbody></table></div>` : '<div class="card empty">Nothing here.</div>';
}
M.mgPyTab = (k) => { PY.tab = k; VIEWS.mgmtPayables(); };
M.mgPayDoc = async (id, name) => { try { await fetchFile(`/management/payables/${id}/document`, name, true); } catch (e) { toast(e.message); } };
function payForm(p) {
  p = p || {};
  const status = p.status === 'APPROVED' ? [['APPROVED', 'Approved']] : [];
  return `<div class="frm">
    <div><label class="lbl" for="mp-sup">Supplier</label><select class="sel" id="mp-sup">${PY.suppliers.map((s) => opt(s.id, s.name, p.supplierId === s.id)).join('')}</select></div>
    <div><label class="lbl" for="mp-amt">Amount (AED, VAT incl.)</label><input class="in" type="number" step="0.01" min="0" id="mp-amt" value="${p.amount != null ? p.amount : ''}" placeholder="Not known yet"></div>
    <div class="full"><label class="lbl" for="mp-what">What for</label><textarea class="in" id="mp-what" rows="2" maxlength="2000">${esc(p.what || '')}</textarea></div>
    <div><label class="lbl" for="mp-ref">Their invoice or quotation</label><input class="in" id="mp-ref" maxlength="160" value="${esc(p.reference || '')}"></div>
    <div><label class="lbl" for="mp-due">Due</label><input class="in" type="date" id="mp-due" value="${esc(p.dueDate || '')}"></div>
    <div><label class="lbl" for="mp-st">Status</label><select class="sel" id="mp-st">${[...status, ...Object.entries(PAY).filter(([k]) => k !== 'APPROVED').map(([k, v]) => [k, v[1]])].map(([k, v]) => opt(k, v, (p.status || 'OUTSTANDING') === k)).join('')}</select></div>
    <div><label class="lbl" for="mp-paid">Paid on</label><input class="in" type="date" id="mp-paid" value="${esc(p.paidOn || '')}"></div>
    <div class="full"><label class="lbl" for="mp-notes">Notes</label><textarea class="in" id="mp-notes" rows="3" maxlength="4000">${esc(p.notes || '')}</textarea></div>
  </div><div id="mp-err" style="margin-top:10px"></div>`;
}
const payBody = () => ({ supplierId: val('mp-sup'), amount: val('mp-amt') === '' ? null : Number(val('mp-amt')), what: val('mp-what'), reference: val('mp-ref') || null, dueDate: val('mp-due') || null, status: val('mp-st'), paidOn: val('mp-paid') || null, notes: val('mp-notes') || null });
M.mgPayNew = () => { if (!PY.suppliers.length) { toast('Add the supplier first (Suppliers and contacts).'); return; } openDrawer('New payable', payForm() + '<div class="row-end"><button class="btn ghost" data-act="closeDrawer">Cancel</button><button class="btn" data-act="mgPayCreate">Add</button></div>'); };
M.mgPayCreate = async () => { try { await api('/management/payables', { method: 'POST', body: JSON.stringify(payBody()) }); closeDrawer(); toast('Added'); VIEWS.mgmtPayables(); } catch (e) { err('mp-err', e); } };
M.mgPayOpen = (id) => {
  const p = PY.rows.find((x) => x.id === id); if (!p) return;
  const edit = can('payable.edit');
  const approve = can('payable.approve') && ['QUOTED', 'AWAITING_APPROVAL', 'OUTSTANDING'].includes(p.status);
  openDrawer(p.supplier, (edit ? payForm(p) : `<dl class="mg-kv"><dt>What for</dt><dd>${esc(p.what)}</dd><dt>Amount</dt><dd>${p.amount != null ? money(p.amount) : 'Not known'}</dd><dt>Status</dt><dd>${PAY[p.status][1]}</dd><dt>Due</dt><dd>${d1(p.dueDate)}</dd></dl>`)
    + (p.source ? `<div class="mini" style="margin-top:8px">Source: ${esc(p.source)}</div>` : '')
    + (p.approvedBy ? `<div class="note info" style="margin-top:10px">Approved by ${esc(p.approvedBy)} on ${d1(p.approvedAt)}. Changing the amount sends it back for approval.</div>` : '')
    + (edit ? `<div style="margin-top:12px"><label class="lbl" for="mp-file">Attach the PDF (up to 3 MB)</label><input type="file" id="mp-file" accept="application/pdf">${p.document ? `<div class="mini">Attached: ${esc(p.document.name)}</div>` : ''}</div>` : '')
    + `<div class="row-end">${edit && p.status !== 'PAID' ? `<button class="btn ghost" data-act="mgPayDelete" data-a1="${id}">Delete</button>` : ''}${approve ? `<button class="btn ghost" data-act="mgPayApprove" data-a1="${id}">Approve</button>` : ''}<button class="btn ghost" data-act="closeDrawer">Close</button>${edit ? `<button class="btn" data-act="mgPaySave" data-a1="${id}">Save</button>` : ''}</div>`);
};
M.mgPaySave = async (id) => {
  try {
    await api('/management/payables/' + id, { method: 'PATCH', body: JSON.stringify(payBody()) });
    const f = $('mp-file')?.files?.[0];
    if (f) {
      if (f.size > 3 * 1024 * 1024) throw new Error('The PDF is larger than 3 MB.');
      const base64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(f); });
      await api(`/management/payables/${id}/document`, { method: 'POST', body: JSON.stringify({ name: f.name, base64 }) });
    }
    closeDrawer(); toast('Saved'); VIEWS.mgmtPayables();
  } catch (e) { err('mp-err', e); }
};
M.mgPayApprove = async (id) => { try { await api(`/management/payables/${id}/approve`, { method: 'POST', body: '{}' }); closeDrawer(); toast('Approved'); VIEWS.mgmtPayables(); } catch (e) { err('mp-err', e); } };
M.mgPayDelete = async (id) => { if (!confirm('Delete this payable? Paid ones stay on record and can\'t be deleted.')) return; try { await api('/management/payables/' + id, { method: 'DELETE' }); closeDrawer(); toast('Deleted'); VIEWS.mgmtPayables(); } catch (e) { err('mp-err', e); } };

const contactRow = (x) => `<div class="frm" data-contact style="border-top:1px solid var(--line);padding-top:8px;margin-top:8px">
    <div><label class="lbl">Name</label><input class="in" data-c="name" maxlength="120" value="${esc(x.name || '')}"></div>
    <div><label class="lbl">Role</label><input class="in" data-c="role" maxlength="160" value="${esc(x.role || '')}"></div>
    <div><label class="lbl">Email</label><input class="in" data-c="email" maxlength="160" value="${esc(x.email || '')}"></div>
    <div><label class="lbl">Phone</label><input class="in" data-c="phone" maxlength="40" value="${esc(x.phone || '')}"></div>
    <div class="full"><label class="lbl">Notes</label><input class="in" data-c="notes" maxlength="1000" value="${esc(x.notes || '')}"></div></div>`;
function supForm(s) {
  s = s || { contacts: [] };
  const c = contactRow;
  return `<div class="frm">
    <div class="full"><label class="lbl" for="ms-n">Name</label><input class="in" id="ms-n" maxlength="160" value="${esc(s.name || '')}"></div>
    <div><label class="lbl" for="ms-g">Kind</label><select class="sel" id="ms-g">${[['VENUE', 'Venue'], ['SUPPLIER', 'Supplier'], ['LEAGUE', 'League or cup'], ['OTHER', 'Other']].map(([k, v]) => opt(k, v, (s.group || 'SUPPLIER') === k)).join('')}</select></div>
    <div><label class="lbl" for="ms-w">What they supply</label><input class="in" id="ms-w" maxlength="200" value="${esc(s.supplies || '')}"></div>
    <div class="full"><label class="lbl" for="ms-notes">Notes</label><textarea class="in" id="ms-notes" rows="3" maxlength="4000">${esc(s.notes || '')}</textarea></div>
  </div><div id="ms-contacts">${(s.contacts || []).map(c).join('')}</div>
  <div style="margin-top:8px"><a class="lnk2" data-act="mgSupContact">+ Add a contact</a></div><div id="ms-err" style="margin-top:10px"></div>`;
}
M.mgSupContact = () => $('ms-contacts').insertAdjacentHTML('beforeend', contactRow({}));
const supBody = () => ({
  name: val('ms-n'), group: val('ms-g'), supplies: val('ms-w') || null, notes: val('ms-notes') || null,
  contacts: [...$('ms-contacts').querySelectorAll('[data-contact]')].map((el) => Object.fromEntries([...el.querySelectorAll('[data-c]')].map((i) => [i.dataset.c, i.value.trim() || null]))).filter((x) => x.name),
});
M.mgSupNew = () => openDrawer('New supplier', supForm() + '<div class="row-end"><button class="btn ghost" data-act="closeDrawer">Cancel</button><button class="btn" data-act="mgSupCreate">Add</button></div>', true);
M.mgSupCreate = async () => { try { await api('/management/suppliers', { method: 'POST', body: JSON.stringify(supBody()) }); closeDrawer(); toast('Added'); VIEWS.mgmtPayables(); } catch (e) { err('ms-err', e); } };
M.mgSupEdit = (id) => { const s = PY.suppliers.find((x) => x.id === id); openDrawer(s.name, supForm(s) + `<div class="row-end"><button class="btn ghost" data-act="closeDrawer">Cancel</button><button class="btn" data-act="mgSupSave" data-a1="${id}">Save</button></div>`, true); };
M.mgSupSave = async (id) => { try { await api('/management/suppliers/' + id, { method: 'PATCH', body: JSON.stringify(supBody()) }); closeDrawer(); toast('Saved'); VIEWS.mgmtPayables(); } catch (e) { err('ms-err', e); } };

// =====================================================================================
// 4. Season planner
// =====================================================================================
const PL = { id: null, plan: null, list: null, timer: null, dirty: false };
const PL_LEVELS = ['HPC', 'Advanced White', 'Advanced Blue', 'Development'];
const ROUTES = [['stay', 'Stay at Active, Al Maryah'], ['school', 'School partnership'], ['second', 'Second location']];
VIEWS.mgmtPlanner = async () => {
  const edit = can('planner.edit');
  PL.list = await api('/management/plans');
  if (!PL.id && PL.list.length) PL.id = (PL.list.find((p) => !p.appliedSeasonId) || PL.list[PL.list.length - 1]).id;
  $('page-acts').innerHTML = (PL.list.length > 1 ? `<select class="sel" id="pl-pick">${PL.list.map((p) => opt(p.id, p.season, p.id === PL.id)).join('')}</select> ` : '') + (edit ? '<button class="btn sm ghost" data-act="mgPlanNew">+ New plan</button>' : '');
  $('pl-pick')?.addEventListener('change', () => { PL.id = $('pl-pick').value; VIEWS.mgmtPlanner(); });
  if (!PL.id) { $('view').innerHTML = `<div class="card empty"><b>No season plan yet.</b><br><span class="mini">Start one for next season; it has no effect on anything until a finalised version is applied.</span>${edit ? '<div style="margin-top:12px"><button class="btn" data-act="mgPlanNew">+ New plan</button></div>' : ''}</div>`; return; }
  PL.plan = await api('/management/plans/' + PL.id);
  renderPlan();
};
M.mgPlanNew = () => openDrawer('New season plan', `<label class="lbl" for="pn-s">Season</label><input class="in" id="pn-s" placeholder="2027-28" maxlength="7"><div id="pn-err" style="margin-top:8px"></div><div class="row-end"><button class="btn ghost" data-act="closeDrawer">Cancel</button><button class="btn" data-act="mgPlanCreate">Create</button></div>`);
M.mgPlanCreate = async () => { try { const p = await api('/management/plans', { method: 'POST', body: JSON.stringify({ season: val('pn-s') }) }); PL.id = p.id; closeDrawer(); VIEWS.mgmtPlanner(); } catch (e) { err('pn-err', e); } };

function plInput(path, v, o = {}) {
  const dis = can('planner.edit') ? '' : ' disabled';
  if (o.opts) return `<select class="sel" data-pl="${path}"${dis}>${['', ...o.opts].map((x) => opt(x, x || '—', String(v ?? '') === x)).join('')}</select>`;
  return `<input class="in" data-pl="${path}" type="${o.type || 'text'}" value="${esc(v ?? '')}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''}${o.type === 'number' ? ' step="any"' : ''}${dis}>`;
}
function plTable(key, cols, calc, foot) {
  const d = PL.plan.data, rows = d[key] || [], edit = can('planner.edit');
  return `<div class="card tblwrap"><table class="mg-ptbl"><thead><tr>${cols.map((c) => `<th>${esc(c.label)}</th>`).join('')}${(calc || []).map((c) => `<th class="num">${esc(c.label)}</th>`).join('')}${edit ? '<th></th>' : ''}</tr></thead><tbody>
    ${rows.map((r, i) => `<tr>${cols.map((c) => `<td>${plInput(`${key}.${i}.${c.k}`, r[c.k], c)}</td>`).join('')}${(calc || []).map((c) => `<td class="num">${esc(c.fn(r, i) ?? '')}</td>`).join('')}${edit ? `<td><button class="btn sm ghost" data-act="mgPlRow" data-a1="${key}" data-a2="${i}" title="Remove this row">×</button></td>` : ''}</tr>`).join('')}
    </tbody>${foot ? `<tfoot><tr>${foot}</tr></tfoot>` : ''}</table></div>${edit ? `<div style="margin-top:6px"><a class="lnk2 mini" data-act="mgPlRow" data-a1="${key}">+ Add a row</a></div>` : ''}`;
}
const outLines = (ls) => (ls && ls.length ? `<div class="mg-out">${ls.map((l) => `<div class="${l.warn ? 'w' : ''}"><b>${esc(l.label)}</b> ${esc(l.text)}</div>`).join('')}</div>` : '');
/** A table over rows another table owns (the athletes on each price band): a label cell first, no add or remove. */
function plFixed(key, head, label, cols, calc, foot) {
  const rows = PL.plan.data[key] || [];
  return `<div class="card tblwrap"><table class="mg-ptbl"><thead><tr><th>${esc(head)}</th>${cols.map((c) => `<th>${esc(c.label)}</th>`).join('')}${(calc || []).map((c) => `<th class="num">${esc(c.label)}</th>`).join('')}</tr></thead><tbody>
    ${rows.map((r, i) => `<tr><td class="mg-nw">${esc(label(r))}</td>${cols.map((c) => `<td>${plInput(`${key}.${i}.${c.k}`, r[c.k], c)}</td>`).join('')}${(calc || []).map((c) => `<td class="num">${esc(c.fn(r, i) ?? '')}</td>`).join('')}</tr>`).join('')}
    </tbody>${foot ? `<tfoot><tr>${foot}</tr></tfoot>` : ''}</table></div>`;
}
const PKG = ['Term 1', 'Term 2', 'Term 3', 'Terms 1 & 2', 'Terms 2 & 3', 'Full season'];
const BASES = ['All fees', 'Full season', 'Full season, Term 1, Terms 1 & 2', 'Full season, 3 a week'];
const sec = (title, body, extra) => `<section class="card mg-psec"><h3><span>${title}</span>${extra || ''}</h3>${body}</section>`;
function renderPlan() {
  const p = PL.plan, d = p.data, s = p.sums, edit = can('planner.edit');
  const steps = p.steps.map((st, i) => { const x = d.steps[st.key] || {}; return `<tr><td class="mg-nw">${i + 1}. ${esc(st.label)}</td><td>${plInput(`steps.${st.key}.who`, x.who)}</td><td>${plInput(`steps.${st.key}.st`, x.st, { opts: ['Not started', 'Under way', 'Settled'] })}</td><td>${plInput(`steps.${st.key}.due`, x.due, { type: 'date' })}</td><td>${plInput(`steps.${st.key}.note`, x.note)}</td></tr>`; }).join('');
  const cal = [['trials', null, 'Open trials week (Monday)'], ['t1a', 't1b', 'Term 1'], ['t2a', 't2b', 'Term 2'], ['t3a', 't3b', 'Term 3'], ['ramA', 'ramB', 'Ramadan (expected)'], ['lock', null, 'Content locked and approved']]
    .map(([a, b, l], i) => `<tr><td class="mg-nw">${l}</td><td>${plInput('cal.' + a, d.cal[a], { type: 'date' })}</td><td>${b ? plInput('cal.' + b, d.cal[b], { type: 'date' }) : ''}</td><td class="num mini">${i >= 1 && i <= 3 ? (s.weeks[i - 1] ? `${s.weeks[i - 1]} weeks · ${[1, 2, 3].map((n) => s.weeks[i - 1] * n).join(' / ')} sessions` : '') : ''}</td></tr>`).join('');
  const prices = PKG.map((l, j) => ({ label: l, fn: (r, i) => (s.prices[i] ? n0(s.prices[i][j]) : '') }));
  const money4 = [{ k: 't1', label: 'Term 1', type: 'number' }, { k: 't2', label: 'Term 2', type: 'number' }, { k: 't3', label: 'Term 3', type: 'number' }, { k: 'off', label: 'Off-season', type: 'number' }];
  const b = s.budget;
  const totalRow = (first, cols, total, pad = 0) => `<th>${first}</th>${'<th></th>'.repeat(pad)}${['t1', 't2', 't3', 'off'].map((k) => `<th class="num">${n0(cols[k])}</th>`).join('')}<th class="num">${n0(total)}</th>${edit ? '<th></th>' : ''}`;
  const budget = p.budgetVisible && b ? sec('Business plan <span class="mini">· planner budget only</span>', `
      <div class="mg-sub">1 · Athletes by package</div>
      <div class="frm mg-inline"><div><label class="lbl">Pitch limit: most athletes training in one term</label>${plInput('limit', d.limit, { type: 'number' })}</div></div>
      ${plFixed('rates', 'Price band', (r) => r.band || '', PKG.map((l, j) => ({ k: 'a' + j, label: l, type: 'number' })),
        [{ label: 'Athletes', fn: (r) => { const n = [0, 1, 2, 3, 4, 5].reduce((a, j) => a + (Number(r['a' + j]) || 0), 0); return n ? n : ''; } }, { label: 'Fees (AED)', fn: (r, i) => (b.feesPerBand[i] ? n0(b.feesPerBand[i]) : '') }],
        `<th>Total</th>${b.byPackage.map((x) => `<th class="num">${x}</th>`).join('')}<th class="num">${b.registered}</th><th class="num">${n0(b.gross)}</th>`)}
      ${outLines(b.athletes)}
      <div class="mg-sub">2 · Discounts</div>
      ${plTable('disc', [{ k: 'name', label: 'Discount' }, { k: 'share', label: 'Share of athletes (%)', type: 'number' }, { k: 'rate', label: 'Rate (%)', type: 'number' }, { k: 'base', label: 'Applies to', opts: BASES }],
        [{ label: 'Amount (AED)', fn: (r, i) => (b.discounts[i] ? n0(b.discounts[i]) : '') }], `<th>Total</th><th></th><th></th><th></th><th class="num">${n0(b.discountTotal)}</th>${edit ? '<th></th>' : ''}`)}
      <div class="mg-sub">3 · Season cost by period</div>
      <div class="mini mg-note">${b.periods ? `Term 1 ${b.periods[0]} weeks (to the first day of Term 2, breaks included) · Term 2 ${b.periods[1]} · Term 3 ${b.periods[2]} (to the Monday after its last day) · Off-season ${b.periods[3]}, the rest of a 52-week year.` : 'Enter the term dates to see how many weeks each period covers.'} Pay lines stay blank here: their totals are in the workbook.</div>
      ${plTable('costs', [{ k: 'line', label: 'Cost line' }, { k: 'note', label: 'Basis' }, ...money4], [{ label: 'Season', fn: (r, i) => (b.costRows[i] ? n0(b.costRows[i]) : '') }], totalRow('Total', b.costCols, b.costs, 1))}
      <div class="mg-sub">4 · Other income by period</div>
      ${plTable('revenue', [{ k: 'line', label: 'Income line' }, ...money4], [{ label: 'Season', fn: (r, i) => (b.incomeRows[i] ? n0(b.incomeRows[i]) : '') }], totalRow('Total', b.incomeCols, b.otherIncome))}
      <div class="mg-sub">5 · What it works out</div>
      <div class="mg-sumgrid">
        <div><span class="mg-k">Fees</span><b>${money(b.gross)}</b></div><div><span class="mg-k">Discounts</span><b>− ${money(b.discountTotal)}</b></div>
        <div><span class="mg-k">Net fees</span><b>${money(b.netFees)}</b></div><div><span class="mg-k">Season cost</span><b>${money(b.costs)}</b></div>
        <div><span class="mg-k">${b.profit < 0 ? 'Loss' : 'Net profit'} from fees</span><b class="${b.profit < 0 && b.costs ? 'mg-warn' : ''}">${money(Math.abs(b.profit))}</b></div>
        <div><span class="mg-k">With other income</span><b>${money(b.profitWithIncome)}</b></div>
        ${b.costPerTeam ? `<div><span class="mg-k">Cost per team</span><b>${money(b.costPerTeam)}</b></div>` : ''}${b.breakEvenPerAthlete ? `<div><span class="mg-k">Break-even an athlete</span><b>${money(b.breakEvenPerAthlete)}</b></div>` : ''}
      </div>${outLines(b.lines.filter((l) => ['Still blank', 'Venue plan', 'Check'].includes(l.label)))}`) : '';
  const versions = p.versions.length ? p.versions.map((v) => `<div class="mg-line"><span><b>Version ${v.version}</b> · ${dtm(v.finalisedAt)}${v.appliedAt ? ` · applied ${dtm(v.appliedAt)}` : ''}</span><span class="mini mg-nw"><a class="lnk2" data-act="mgPlanPdf" data-a1="${v.id}" data-a2="${v.version}">PDF</a>${can('planner.apply') ? ` · <a class="lnk2" data-act="mgPlanApply" data-a1="${v.id}">Apply</a>` : ''}</span></div>`).join('') : '<div class="mg-empty">Not finalised yet.</div>';
  const fact = (k, v) => `<div><span class="mg-k">${k}</span><b>${esc(v)}</b></div>`;
  $('view').innerHTML = `
    <div class="mg-two mg-two-plan">
      <section class="card mg-psec"><h3><span>Where the planning stands · ${esc(p.season)}</span><span id="pl-status" class="mini">${edit ? 'Saved as you type' : 'Read only'}</span></h3>
        <div class="mg-sumgrid">${fact('Steps settled', `${s.steps.settled} of ${s.steps.of}`)}${fact('Next step', s.steps.next ? s.steps.next.label + (s.steps.next.due ? ', due ' + shortDay(s.steps.next.due) : '') : 'All seven are settled')}
          ${fact('Route', s.summary.route)}${fact('Calendar', s.summary.calendar)}${fact('Venue', s.summary.venue)}${fact('Teams', s.summary.teams)}
          ${p.budgetVisible ? fact('Pitch limit', s.summary.pitchLimit) + fact('Budget', s.summary.budget) : ''}${fact('Content', s.summary.content)}</div></section>
      ${sec('Versions', versions + (edit ? '<div class="mg-foot"><button class="btn sm" data-act="mgPlanFinalise">Finalise a new version</button> A finalised version is never edited; until one is applied, the plan changes nothing.</div>' : ''))}
    </div>
    ${sec('The season', `<div class="frm"><div><label class="lbl">Name in the system</label>${plInput('seasonName', d.seasonName, { ph: 'Season 11' })}</div><div><label class="lbl">Route</label>${plInput('route', (ROUTES.find((r) => r[0] === d.route) || ['', ''])[1], { opts: ROUTES.map((r) => r[1]) })}</div><div class="full"><label class="lbl">What was agreed</label>${plInput('routeNote', d.routeNote, { ph: 'With Sergio and Hussein; limits on cost or headcount' })}</div></div>`)}
    ${sec('The seven steps', `<div class="tblwrap"><table class="mg-ptbl"><thead><tr><th>Step</th><th>With</th><th>Status</th><th>Due</th><th>Outcome and notes</th></tr></thead><tbody>${steps}</tbody></table></div>`)}
    ${sec('Calendar', `<div class="tblwrap"><table class="mg-ptbl"><thead><tr><th></th><th>From</th><th>To</th><th class="num">Training</th></tr></thead><tbody>${cal}</tbody></table></div>
      <div class="mg-sub">Breaks <span class="mini">· a week wholly inside a break is not a training week</span></div>${plTable('breaks', [{ k: 'name', label: 'Break' }, { k: 'from', label: 'From', type: 'date' }, { k: 'to', label: 'To', type: 'date' }])}${outLines(s.calendar)}`)}
    ${sec('Venue plan', `<div class="mini mg-note">One row per period on one pitch at one set of hours, with its rate an hour and hours a week (15 unless typed). The Indoor Dome is for Ramadan only; the grass pitch is shared on a rotation with another academy.</div>
      ${plTable('venue', [{ k: 'from', label: 'From', type: 'date' }, { k: 'to', label: 'To', type: 'date' }, { k: 'pitch', label: 'Pitch', opts: ['Grass Pitch 1', 'Artificial Pitch 3', 'Indoor Dome', 'Other venue'] }, { k: 'hours', label: 'Hours', ph: '5:00 to 8:00 pm' }, { k: 'rate', label: 'AED an hour', type: 'number' }, { k: 'hpw', label: 'Hours a week', type: 'number', ph: '15' }, { k: 'space', label: 'Space', ph: 'Full, half' }, { k: 'ok', label: 'Venue', opts: ['Requested', 'Confirmed'] }, { k: 'note', label: 'Notes' }],
        [{ label: 'Weeks', fn: (r, i) => s.venueWeeks[i] || '' }, { label: 'Cost (AED)', fn: (r, i) => (s.venueCosts[i] ? n0(s.venueCosts[i]) : '') }],
        s.venueTotal ? `<th>Total</th>${'<th></th>'.repeat(9)}<th class="num">${n0(s.venueTotal)}</th>${edit ? '<th></th>' : ''}` : '')}${outLines(s.venue)}`)}
    ${sec('Team split', plTable('teams', [{ k: 'name', label: 'Team' }, { k: 'level', label: 'Level', opts: PL_LEVELS }, { k: 'coach', label: 'Coach' }, { k: 'days', label: 'Days', ph: 'Mon, Wed' }, { k: 'slot', label: 'Slot', opts: ['Early', 'Late'] }, { k: 'part', label: 'Part of the pitch' }, { k: 'players', label: 'Players', type: 'number' }, { k: 'max', label: 'Limit', type: 'number' }]) + outLines(s.teams),
      edit && can('team.view') ? '<a class="lnk2 mini" data-act="mgPlanStart" data-a1="teams">Start from this season\'s teams</a>' : '')}
    ${sec('Market research', plTable('market', [{ k: 'academy', label: 'Academy' }, { k: 'level', label: 'Level or age' }, { k: 'price', label: 'Term price', type: 'number' }, { k: 'weeks', label: 'Weeks', type: 'number' }, { k: 'n', label: 'A week', type: 'number' }, { k: 'last', label: 'Per session last year', type: 'number' }, { k: 'note', label: 'Notes' }], [{ label: 'Per session', fn: (r, i) => (s.market[i]?.perSession != null ? s.market[i].perSession : '') }, { label: 'Change', fn: (r, i) => (s.market[i]?.changePct != null ? s.market[i].changePct + '%' : '') }]))}
    ${sec('Prices', `<div class="mini mg-note">A day rate per band (AED, VAT included). Term 1 and Term 2 are the day rate × sessions; the factors set the rest. Apply writes them to the new season's price list (age categories from the band's name unless typed); Finance → Price list owns them after that.</div>
      <div class="frm mg-inline"><div><label class="lbl">Term 3 factor</label>${plInput('f.t3', d.f.t3, { type: 'number' })}</div><div><label class="lbl">Terms 1 & 2 factor</label>${plInput('f.t12', d.f.t12, { type: 'number' })}</div><div><label class="lbl">Terms 2 & 3 factor</label>${plInput('f.t23', d.f.t23, { type: 'number' })}</div></div>
      ${plTable('rates', [{ k: 'band', label: 'Band' }, { k: 'n', label: 'A week', type: 'number' }, { k: 'rate', label: 'Day rate', type: 'number' }, { k: 'categories', label: 'Age categories', ph: 'from the name' }], prices)}`,
      edit && can('invoice.view') ? '<a class="lnk2 mini" data-act="mgPlanStart" data-a1="prices">Start from this season\'s prices</a>' : '')}
    ${budget}
    ${sec('Content and marketing', plTable('content', [{ k: 'item', label: 'Item' }, { k: 'owner', label: 'Owner' }, { k: 'due', label: 'Due', type: 'date' }, { k: 'status', label: 'Status', opts: ['Not started', 'Drafted', 'In review', 'Approved'] }, { k: 'note', label: 'Notes' }]) + outLines(s.content))}`;
  $('view').querySelectorAll('[data-pl]').forEach((el) => el.addEventListener('input', () => plSet(el)));
  $('view').querySelectorAll('select[data-pl]').forEach((el) => el.addEventListener('change', () => plSet(el)));
}

function plSet(el) {
  const path = el.dataset.pl.split('.'), d = PL.plan.data;
  let v = el.type === 'number' ? (el.value === '' ? '' : Number(el.value)) : el.value;
  if (path[0] === 'route') v = (ROUTES.find((r) => r[1] === v) || [''])[0];
  if (path[path.length - 1] === 'categories') v = String(v).split(/[,\s]+/).map((x) => x.trim().toUpperCase()).filter(Boolean);
  let o = d; for (let i = 0; i < path.length - 1; i++) { const k = path[i]; o[k] = o[k] ?? (/^\d+$/.test(path[i + 1]) ? [] : {}); o = o[k]; }
  o[path[path.length - 1]] = v;
  $('pl-status').textContent = 'Saving…';
  clearTimeout(PL.timer); PL.timer = setTimeout(plSave, 900);
}
async function plSave(rerender) {
  try {
    const r = await api('/management/plans/' + PL.id, { method: 'PATCH', body: JSON.stringify({ data: PL.plan.data }) });
    PL.plan.sums = r.sums; PL.plan.versions = r.versions;
    if (rerender) { PL.plan = r; renderPlan(); } else { $('pl-status').textContent = 'Saved.'; refreshSums(); }
  } catch (e) { $('pl-status').innerHTML = `<span class="mg-warn">Not saved: ${esc(e.message)}</span>`; }
}
/** Update the worked-out cells without redrawing the inputs (so typing isn't interrupted). */
function refreshSums() {
  const y = window.scrollY, active = document.activeElement?.dataset?.pl, pos = document.activeElement?.selectionStart;
  renderPlan(); window.scrollTo(0, y);
  if (active) { const el = $('view').querySelector(`[data-pl="${active}"]`); if (el) { el.focus(); try { if (pos != null) el.setSelectionRange(pos, pos); } catch {} } }
  $('pl-status').textContent = 'Saved.';
}
M.mgPlRow = (key, i) => { const d = PL.plan.data; d[key] = d[key] || []; if (i === undefined) d[key].push({}); else d[key].splice(Number(i), 1); plSave(true); };
M.mgPlanStart = async (what) => { try { PL.plan = await api(`/management/plans/${PL.id}/start-${what}`, { method: 'POST', body: '{}' }); renderPlan(); toast(what === 'teams' ? 'Teams copied from this season' : 'Day rates worked out from this season\'s price list'); } catch (e) { toast(e.message); } };
M.mgPlanFinalise = async () => {
  if (!confirm('Finalise a new numbered version of this plan? It is locked; later changes make the next version.')) return;
  clearTimeout(PL.timer); await plSave();
  try { const v = await api(`/management/plans/${PL.id}/finalise`, { method: 'POST', body: '{}' }); toast(`Version ${v.version} finalised`); VIEWS.mgmtPlanner(); } catch (e) { toast(e.message); }
};
M.mgPlanPdf = async (id, v) => { try { await fetchFile(`/management/plan-versions/${id}/pdf`, `season-plan-v${v}.pdf`, true); } catch (e) { toast(e.message); } };
M.mgPlanApply = async (id) => {
  const v = await api('/management/plan-versions/' + id);
  const name = v.data.seasonName || '';
  openDrawer(`Apply version ${v.version}`, `<p style="margin-top:0">This creates <b>${esc(name || 'the new season')}</b> as a season that is <b>not active</b>, with its three terms, the breaks as closures, Ramadan, the training-hours windows, the teams with coach, days and slot, and the season's price list. It changes nothing in the current season, and running it again adds only what is missing.</p>
    ${v.problems.length ? `<div class="note bad">${v.problems.map(esc).join('<br>')}</div>` : `<label class="lbl" for="pa-c">Type <b>APPLY ${esc(name)}</b> to confirm</label><input class="in" id="pa-c" autocomplete="off">`}
    ${v.applyReport ? `<div class="mini" style="margin-top:10px">Last applied ${dtm(v.appliedAt)}: ${v.applyReport.created.length} created, ${v.applyReport.existing.length} already there.</div>` : ''}
    <div id="pa-err" style="margin-top:10px"></div>
    <div class="row-end"><button class="btn ghost" data-act="closeDrawer">Cancel</button>${v.problems.length ? '' : `<button class="btn" data-act="mgPlanApplyGo" data-a1="${id}">Apply</button>`}</div>`, true);
};
M.mgPlanApplyGo = async (id) => {
  try {
    const r = await api(`/management/plan-versions/${id}/apply`, { method: 'POST', body: JSON.stringify({ confirm: val('pa-c') }) });
    const ul = (t, xs) => (xs.length ? `<h4 style="margin:10px 0 4px">${t} (${xs.length})</h4><div class="mini" style="white-space:pre-wrap">${xs.map(esc).join('\n')}</div>` : '');
    openDrawer(`Applied: ${esc(r.season)}`, `<p style="margin-top:0">${esc(r.season)} is set up and not active. Open Operations → Seasons, Teams and Finance → Price list to check it.</p>${ul('Created', r.created)}${ul('Already there, left alone', r.existing)}${ul('Not done', r.skipped)}<div class="row-end"><button class="btn" data-act="closeDrawer">Close</button></div>`, true);
    VIEWS.mgmtPlanner();
  } catch (e) { err('pa-err', e); }
};

// =====================================================================================
// 5. Playbook: the call guide (Maureen from day one, on a phone too), policy, rulings, how-to
// =====================================================================================
const PB = { section: 'CALL_GUIDE', topic: '', search: '', data: null };
const SECTIONS = [['CALL_GUIDE', 'Call guide'], ['POLICY', 'Refund policy'], ['RULING', 'Rulings'], ['HOW_TO', 'How-to notes'], ['ROLE_GUIDE', 'Role guides']];
const ROLES = [['general-admin', 'General Admin'], ['finance', 'Finance'], ['operations', 'Operations'], ['technical-director', 'Technical Director'], ['coach', 'Coach'], ['sales', 'Sales / Front Desk']];
VIEWS.mgmtPlaybook = async () => {
  const edit = can('playbook.edit');
  PB.data = await api('/management/playbook' + q({ section: PB.section, search: PB.search, includeInactive: edit }));
  $('page-acts').innerHTML = edit ? '<button class="btn sm" data-act="mgPbNew">+ New entry</button>' : '';
  const calc = PB.data.calculators;
  const calcs = PB.section === 'CALL_GUIDE' && (calc.lateJoiner || calc.instalments) ? `<details class="card mg-entry" style="margin-bottom:12px"><summary><b>Quote calculators</b><span class="mini">late joiner · instalments</span></summary><div class="mg-body">
      ${calc.lateJoiner ? `<div class="frm">
        <div><label class="lbl" for="lj-cat">Age category</label><select class="sel" id="lj-cat">${['U6', 'U8', 'U10', 'U12', 'U14', 'U16', 'U18', 'GIRLS'].map((c) => opt(c, c === 'GIRLS' ? 'Girls' : c, c === 'U10')).join('')}</select></div>
        <div><label class="lbl" for="lj-n">Sessions a week</label><select class="sel" id="lj-n">${[1, 2, 3].map((n) => opt(n, n, n === 2)).join('')}</select></div>
        <div><label class="lbl" for="lj-p">Option</label><select class="sel" id="lj-p">${[['T1', 'Term 1'], ['T2', 'Term 2'], ['T3', 'Term 3'], ['T1_2', 'Terms 1 & 2'], ['T2_3', 'Terms 2 & 3'], ['FULL', 'Full season']].map(([k, v]) => opt(k, v, k === 'T2')).join('')}</select></div>
        <div><label class="lbl" for="lj-d">Starts on</label><input class="in" type="date" id="lj-d" value="${dubaiToday()}"></div>
      </div><div class="row-end" style="justify-content:flex-start"><button class="btn sm" data-act="mgLateQuote">Late-joiner quote</button></div><div id="lj-out"></div>` : ''}
      ${calc.instalments ? `<div class="frm" style="margin-top:12px"><div><label class="lbl" for="iq-t">Invoice total (AED)</label><input class="in" type="number" id="iq-t" min="1" step="0.01"></div><div><label class="lbl" for="iq-c">Instalments</label><select class="sel" id="iq-c">${[2, 3, 4, 5].map((n) => opt(n, n)).join('')}</select></div></div>
        <div class="row-end" style="justify-content:flex-start"><button class="btn sm ghost" data-act="mgInstQuote">Instalment quote</button></div><div id="iq-out"></div>` : ''}
      <div class="mg-empty">Quotes only, from the same price list and services the invoice uses. The invoice works the figure out again when the child is registered.</div>
    </div></details>` : '';
  const entries = PB.data.entries.filter((e) => !PB.topic || e.topic === PB.topic);
  const topics = PB.data.topics;
  $('view').innerHTML = `<div class="card mg-flt"><div style="flex:1;min-width:200px"><label class="lbl" for="pb-q">Search the Playbook</label><input class="in" id="pb-q" type="search" value="${esc(PB.search)}" placeholder="refund, kit, trial, Ramadan…" style="width:100%"></div></div>
    <div class="tabs">${SECTIONS.map(([k, t]) => `<button class="tab ${PB.section === k ? 'on' : ''}" data-act="mgPbSec" data-a1="${k}">${t}</button>`).join('')}</div>
    ${topics.length > 1 ? `<div class="chips" style="margin-bottom:12px"><button class="chipbtn ${!PB.topic ? 'on' : ''}" data-act="mgPbTopic" data-a1="">All</button>${topics.map((t) => `<button class="chipbtn ${PB.topic === t ? 'on' : ''}" data-act="mgPbTopic" data-a1="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}
    ${calcs}
    ${entries.length ? entries.map((e) => `<details class="card mg-entry" style="margin-bottom:8px${e.isActive ? '' : ';opacity:.55'}"${PB.search ? ' open' : ''}>
      <summary><span><b>${esc(e.question)}</b>${e.live.length ? ' <span class="pill p-info">live</span>' : ''}${e.section === 'RULING' ? ' <span class="pill p-warn">ruling</span>' : ''}${e.isActive ? '' : ' <span class="pill p-mute">hidden</span>'}</span><span class="mini">${esc(e.topic)}</span></summary>
      <div class="mg-body">${e.say ? `<div class="mini">${e.section === 'POLICY' ? 'Word for word from the website Terms' : e.section === 'RULING' ? 'Ruling' : 'Say'}</div><div class="mg-say">${esc(e.say)}</div>` : ''}
        ${e.know ? `<div class="mg-know">${esc(e.know)}</div>` : ''}
        <div class="mini" style="margin-top:8px">${e.source ? esc(e.source) : ''}${e.sourceDate ? ' · ' + d1(e.sourceDate) : ''}${edit ? ` · ${e.audience.length ? 'for ' + e.audience.map((a) => (ROLES.find((r) => r[0] === a) || [a, a])[1]).join(', ') : 'for everyone with the Playbook'} · <a class="lnk2" data-act="mgPbEdit" data-a1="${e.id}">Edit</a>` : ''}</div></div></details>`).join('')
      : `<div class="card empty">${PB.search ? 'Nothing matches.' : 'No entries in this section yet.'}</div>`}`;
  let t; $('pb-q').addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { PB.search = $('pb-q').value.trim(); VIEWS.mgmtPlaybook().then(() => { const el = $('pb-q'); el.focus(); el.setSelectionRange(el.value.length, el.value.length); }); }, 350); });
};
M.mgPbSec = (k) => { PB.section = k; PB.topic = ''; VIEWS.mgmtPlaybook(); };
M.mgPbTopic = (k) => { PB.topic = k; VIEWS.mgmtPlaybook(); };
M.mgLateQuote = async () => {
  const c = val('lj-cat');
  try {
    const r = await api('/management/playbook/quote/late-joiner' + q({ category: c === 'GIRLS' ? undefined : c, girlsOnly: c === 'GIRLS', sessionsPerWeek: val('lj-n'), package: val('lj-p'), startDate: val('lj-d') }));
    $('lj-out').innerHTML = r.ok ? `<div class="note info" style="margin-top:8px"><b>${money(r.amount)}</b> for ${esc(r.option)}, ${esc(r.category)}, ${r.sessionsPerWeek} a week${r.prorated ? ` (full price ${money(r.fullPrice)})` : ''}.<br><span class="mini">${esc(r.note)}</span></div>` : `<div class="note warn" style="margin-top:8px">${esc(r.reason)}</div>`;
  } catch (e) { $('lj-out').innerHTML = `<div class="note bad" style="margin-top:8px">${esc(e.message)}</div>`; }
};
M.mgInstQuote = async () => {
  try {
    const r = await api('/management/playbook/quote/instalments' + q({ total: val('iq-t'), count: val('iq-c') }));
    $('iq-out').innerHTML = r.available ? `<div class="card tblwrap" style="margin-top:8px"><table><thead><tr><th>#</th><th class="num">Share</th><th class="num">Amount</th><th>Due</th></tr></thead><tbody>${r.rows.map((x) => `<tr><td>${x.seq}</td><td class="num">${x.percent}%</td><td class="num">${money(x.amount)}</td><td>${d1(x.dueDate)}</td></tr>`).join('')}</tbody></table></div>` : `<div class="note warn" style="margin-top:8px">${esc(r.reason)}</div>`;
  } catch (e) { $('iq-out').innerHTML = `<div class="note bad" style="margin-top:8px">${esc(e.message)}</div>`; }
};
function pbForm(e) {
  e = e || { section: PB.section, audience: [] };
  const locked = e.section === 'POLICY' && e.id;
  return `<div class="frm">
    <div><label class="lbl" for="pe-sec">Section</label><select class="sel" id="pe-sec"${locked ? ' disabled' : ''}>${SECTIONS.map(([k, v]) => opt(k, v, e.section === k)).join('')}</select></div>
    <div><label class="lbl" for="pe-top">Topic</label><input class="in" id="pe-top" maxlength="80" value="${esc(e.topic || '')}" placeholder="Joining, Fees, Kit…"></div>
    <div class="full"><label class="lbl" for="pe-q">Question</label><input class="in" id="pe-q" maxlength="2000" value="${esc(e.question || '')}"></div>
    <div class="full"><label class="lbl" for="pe-say">What to say</label><textarea class="in" id="pe-say" rows="5" maxlength="8000"${locked ? ' readonly' : ''}>${esc(e.sayText ?? e.say ?? '')}</textarea>
      <div class="mini">${locked ? 'The refund policy is the website wording, word for word: change the website, then load the new wording.' : 'Live values: {{trainingNow}} · {{nextTerm}} · {{cutoffs}} · {{saving23}} · {{price:U10:2:T1}} · {{policy:P2}}'}</div></div>
    <div class="full"><label class="lbl" for="pe-know">What to know</label><textarea class="in" id="pe-know" rows="5" maxlength="8000">${esc(e.know || '')}</textarea></div>
    <div class="full"><span class="lbl">Who reads it</span><div class="chips">${ROLES.map(([k, v]) => `<label class="chipbtn"><input type="checkbox" data-aud="${k}" ${e.audience.includes(k) ? 'checked' : ''}> ${v}</label>`).join('')}</div><div class="mini">None ticked = everyone with the Playbook. Coaches never see fees, so leave them off money entries.</div></div>
    <div><label class="lbl" for="pe-src">Source</label><input class="in" id="pe-src" maxlength="1000" value="${esc(e.source || '')}"></div>
    <div><label class="lbl" for="pe-date">Date</label><input class="in" type="date" id="pe-date" value="${esc(e.sourceDate || '')}"></div>
    <div><label class="lbl" for="pe-ord">Order</label><input class="in" type="number" id="pe-ord" value="${e.sortOrder ?? 0}"></div>
    ${e.id ? `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="pe-act" ${e.isActive ? 'checked' : ''}> Shown</label>` : ''}
  </div><div id="pe-err" style="margin-top:10px"></div>`;
}
const pbBody = (e) => {
  const b = { topic: val('pe-top'), question: val('pe-q'), know: val('pe-know') || null, audience: [...document.querySelectorAll('[data-aud]')].filter((x) => x.checked).map((x) => x.dataset.aud), source: val('pe-src') || null, sourceDate: val('pe-date') || null, sortOrder: Number(val('pe-ord') || 0) };
  if (!(e && e.section === 'POLICY')) { b.section = val('pe-sec'); b.say = val('pe-say') || null; }
  if ($('pe-act')) b.isActive = $('pe-act').checked;
  return b;
};
M.mgPbNew = () => openDrawer('New Playbook entry', pbForm() + '<div class="row-end"><button class="btn ghost" data-act="closeDrawer">Cancel</button><button class="btn" data-act="mgPbCreate">Add</button></div>', true);
M.mgPbCreate = async () => { try { await api('/management/playbook', { method: 'POST', body: JSON.stringify(pbBody()) }); closeDrawer(); toast('Added'); VIEWS.mgmtPlaybook(); } catch (e) { err('pe-err', e); } };
M.mgPbEdit = (id) => { const e = PB.data.entries.find((x) => x.id === id); openDrawer('Playbook entry', pbForm(e) + `<div class="row-end">${e.section !== 'POLICY' ? `<button class="btn ghost" data-act="mgPbDelete" data-a1="${id}">Delete</button>` : ''}<button class="btn ghost" data-act="closeDrawer">Cancel</button><button class="btn" data-act="mgPbSave" data-a1="${id}">Save</button></div>`, true); };
M.mgPbSave = async (id) => { const e = PB.data.entries.find((x) => x.id === id); try { await api('/management/playbook/' + id, { method: 'PATCH', body: JSON.stringify(pbBody(e)) }); closeDrawer(); toast('Saved'); VIEWS.mgmtPlaybook(); } catch (x) { err('pe-err', x); } };
M.mgPbDelete = async (id) => { if (!confirm('Delete this entry for good? (Untick "Shown" to hide it instead.)')) return; try { await api('/management/playbook/' + id, { method: 'DELETE' }); closeDrawer(); toast('Deleted'); VIEWS.mgmtPlaybook(); } catch (e) { err('pe-err', e); } };

Object.assign(ACTIONS, M);
})();
