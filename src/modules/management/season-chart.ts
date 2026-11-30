/**
 * The season chart on Today (the hub's season strip, Mahmoud's brief and Karim's comments of 29 Nov 2026),
 * and Today's "Coming up". Pure: it sorts academy calendar entries into lanes; nothing here is typed in.
 *
 * Lanes, each from the screen that owns it:
 *  - Terms        Operations → Seasons (terms), with the breaks (closures) cut into them
 *  - Pitch        academy calendar, kind PITCH_BOOKING (grass, astroturf or the Dome from the title)
 *  - Sales        key dates (kind MANAGEMENT) whose title names a sales window or drive
 *  - Ramadan      the academy calendar's Ramadan entry
 *  - School       the Ministry school calendar (kind SCHOOL)
 *  - Marks        public holidays (diamonds) and the key dates marked important (ticks)
 */

export interface ChartEvent {
  id: string; kind: string; title: string; startDate: string; endDate: string;
  noTraining?: boolean; important?: boolean; concerns?: string | null; notes?: string | null;
}
export interface Span { id?: string; label: string; from: string; to: string; tone?: string; note?: string | null }
export interface ComingItem { date: string; to?: string | null; what: string; kind: string; link?: string | null; id?: string | null; note?: string | null }

/** Coming up shows the important dates of the next six weeks, at most this many. */
export const COMING_DAYS = 45;
export const COMING_MAX = 8;

const HOLIDAY = /\b(eid|national day|commemoration|public holiday|hijri|new year|islamic new year|isra|prophet)\b/i;
const SALES = /\b(sales window|drive)\b/i;
const addDays = (s: string, n: number) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000) + 1;

/** Grass, astroturf or the Dome, from a pitch booking's title. */
export function pitchTone(title: string): 'grass' | 'astro' | 'dome' | 'pitch' {
  if (/dome|indoor/i.test(title)) return 'dome';
  if (/astro|artificial|pitch 3/i.test(title)) return 'astro';
  if (/grass|pitch 1/i.test(title)) return 'grass';
  return 'pitch';
}
export const isPublicHoliday = (e: ChartEvent) => e.kind !== 'SCHOOL' && e.kind !== 'MANAGEMENT' && HOLIDAY.test(e.title) && days(e.startDate, e.endDate) <= 6;
export const isRamadan = (e: ChartEvent) => e.kind !== 'MANAGEMENT' && e.kind !== 'SCHOOL' && /ramadan/i.test(e.title);
export const isBreak = (e: ChartEvent) => e.kind === 'HOLIDAY' && !isPublicHoliday(e);
export const isSalesWindow = (e: ChartEvent) => e.kind === 'MANAGEMENT' && SALES.test(e.title) && e.endDate > e.startDate;

export function buildChart(terms: Array<{ name: string; startDate?: string | null; endDate?: string | null; weeks?: number | null }>, events: ChartEvent[], today: string) {
  const ts = terms.filter((t) => t.startDate && t.endDate);
  if (!ts.length) return null;
  // Two weeks before the first term to ten days after the last, as the hub draws it.
  const from = addDays(ts[0].startDate!, -15), to = addDays(ts[ts.length - 1].endDate!, 10);
  const inside = (e: { startDate: string; endDate: string }) => e.endDate >= from && e.startDate <= to;
  const ev = events.filter(inside);
  const span = (e: ChartEvent, tone?: string): Span => ({ id: e.id, label: e.title, from: e.startDate, to: e.endDate, tone, note: e.notes ?? null });
  return {
    from, to, today,
    terms: ts.map((t) => ({ label: t.name, from: t.startDate!, to: t.endDate!, weeks: t.weeks ?? null })),
    breaks: ev.filter(isBreak).map((e) => span(e, e.noTraining ? 'closed' : 'open')),
    pitch: ev.filter((e) => e.kind === 'PITCH_BOOKING').map((e) => span(e, pitchTone(e.title))),
    sales: ev.filter(isSalesWindow).map((e) => span(e)),
    ramadan: ev.filter(isRamadan).map((e) => span(e)),
    school: ev.filter((e) => e.kind === 'SCHOOL').map((e) => span(e, e.startDate === e.endDate ? 'day' : 'period')),
    holidays: ev.filter(isPublicHoliday).map((e) => span(e)),
    keyDates: ev.filter((e) => e.kind === 'MANAGEMENT' && e.important && !isSalesWindow(e)).map((e) => span(e)),
    competitions: [] as Span[],
  };
}

/**
 * Coming up: only the dates that matter, in the next COMING_DAYS days. Term starts and ends,
 * closures, Ramadan, public holidays, competitions and the key dates marked important. School dates,
 * pitch moves and ordinary reminders are on the chart and in the lists, not here.
 */
export function comingUp(today: string, until: string, terms: Array<{ name: string; startDate?: string | null; endDate?: string | null }>, events: ChartEvent[], competitions: Array<{ id: string; name: string; startDate: string; endDate: string }>): ComingItem[] {
  const within = (d?: string | null) => !!d && d >= today && d <= until;
  const out: ComingItem[] = [];
  for (const t of terms) {
    if (within(t.startDate)) out.push({ date: t.startDate!, what: `${t.name} starts`, kind: 'term', link: 'sessions' });
    if (within(t.endDate)) out.push({ date: t.endDate!, what: `${t.name} ends`, kind: 'term', link: 'sessions' });
  }
  for (const e of events) {
    const live = within(e.startDate) || (e.startDate < today && e.endDate >= today && e.noTraining);
    if (!live) continue;
    if (e.kind === 'HOLIDAY' && e.noTraining) out.push({ date: e.startDate, to: e.endDate, what: `${e.title}: no training`, kind: 'closure' });
    else if (isPublicHoliday(e)) out.push({ date: e.startDate, to: e.endDate, what: e.title, kind: 'holiday', note: e.notes ?? null });
    else if (isRamadan(e)) out.push({ date: e.startDate, to: e.endDate, what: e.title, kind: 'ramadan', note: e.notes ?? null });
    else if (e.kind === 'MANAGEMENT' && e.important) out.push({ date: e.startDate, to: e.endDate !== e.startDate ? e.endDate : null, what: e.title, kind: 'key', id: e.id, note: e.concerns ?? null });
  }
  for (const c of competitions) if (within(c.startDate)) out.push({ date: c.startDate, to: c.endDate !== c.startDate ? c.endDate : null, what: c.name, kind: 'competition', id: c.id });
  // A key date on the same day as a term date, closure, holiday or Ramadan says the same thing: the system's entry wins.
  const systemDays = new Set(out.filter((x) => x.kind !== 'key' && x.kind !== 'competition').map((x) => x.date));
  const seen = new Set<string>();
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .filter((x) => !(x.kind === 'key' && systemDays.has(x.date)))
    .filter((x) => { const k = `${x.date}|${x.what}`; if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, COMING_MAX);
}
