/**
 * Pure sums and checks of the season planner, the same rules as the hub's Next season tab
 * (Mahmoud, Nov 2026). Kept free of the database so they are unit-tested and the page, the
 * PDF and Apply all use one formula.
 */

export const PLAN_STEPS: Array<{ key: string; label: string; who: string; due: string }> = [
  { key: 's1', label: 'Routes for next season', who: 'Sergio', due: '' },
  { key: 's2', label: 'Agree the operating model', who: 'Hussein', due: '' },
  { key: 's3', label: 'Teams, levels and the split', who: 'Sergio and the coaches', due: '' },
  { key: 's4', label: 'Confirm plan, times and pitches with the venue', who: 'The venue', due: '' },
  { key: 's5', label: 'Market research', who: 'Maureen', due: '' },
  { key: 's6', label: 'Business plan and prices', who: 'Hussein, Farook', due: '' },
  { key: 's7', label: 'Content and marketing plan locked', who: 'Shafeeq, Amit, Maureen', due: '' },
];
export const STEP_STATUSES = ['Not started', 'Under way', 'Settled'];
export const PLAN_LEVELS = ['HPC', 'Advanced White', 'Advanced Blue', 'Development'];
export const PLAN_ROUTES: Array<[string, string]> = [['stay', 'Stay at Active, Al Maryah'], ['school', 'School partnership'], ['second', 'Second location']];
export const PITCHES = ['Grass Pitch 1', 'Artificial Pitch 3', 'Indoor Dome', 'Other venue'];
export const CONTENT_STATUSES = ['Not started', 'Drafted', 'In review', 'Approved'];
/** Term 1 and Term 2 at the day rate; Term 3, Terms 1 & 2 and Terms 2 & 3 by these factors. */
export const DEFAULT_FACTORS = { t3: 0.7, t12: 0.75, t23: 0.9 };
export const DEFAULT_LIMIT = 308;
/** The fees a discount applies to (the budget workbook's four bases). */
export const DISCOUNT_BASES = ['All fees', 'Full season', 'Full season, Term 1, Terms 1 & 2', 'Full season, 3 a week'];
export const PACKAGE_NAMES = ['Term 1', 'Term 2', 'Term 3', 'Terms 1 & 2', 'Terms 2 & 3', 'Full season'];
/** Hours a week a venue period is booked for when none is typed. */
export const DEFAULT_HOURS_A_WEEK = 15;

export interface PlanData {
  season: string;                 // "2027-28"
  seasonName?: string;            // the name the system will use, e.g. "Season 11"
  route?: string; routeNote?: string;
  steps: Record<string, { who?: string; st?: string; due?: string; note?: string }>;
  cal: { trials?: string; t1a?: string; t1b?: string; t2a?: string; t2b?: string; t3a?: string; t3b?: string; ramA?: string; ramB?: string; lock?: string };
  breaks: Array<{ name?: string; from?: string; to?: string }>;
  /** A venue period; rate = AED an hour, hpw = hours a week (15 unless typed). */
  venue: Array<{ from?: string; to?: string; pitch?: string; hours?: string; space?: string; ok?: string; note?: string; rate?: number | string; hpw?: number | string }>;
  teams: Array<{
    name?: string; level?: string; coach?: string; coachId?: string | null; days?: string; slot?: string; part?: string;
    players?: number | string; max?: number | string;
    /** Copied by "Start from this season", so Apply can create the team in full. */
    ageCodes?: string[]; ageGroupId?: string | null; locationId?: string | null; start?: string | null; end?: string | null; girlsOnly?: boolean;
  }>;
  market: Array<{ academy?: string; level?: string; price?: number | string; weeks?: number | string; n?: number | string; last?: number | string; venue?: string; note?: string }>;
  /** A price band. a0–a5 = athletes expected on Term 1, Term 2, Term 3, Terms 1 & 2, Terms 2 & 3, Full season. */
  rates: Array<{ band?: string; n?: number | string; rate?: number | string; categories?: string[]; a0?: number | string; a1?: number | string; a2?: number | string; a3?: number | string; a4?: number | string; a5?: number | string }>;
  f: { t3?: number | string; t12?: number | string; t23?: number | string };
  /** Pitch limit: the most athletes training in any one term (308 by default). */
  limit?: number | string;
  /** Discounts: share of athletes and rate in per cent, and the fees they apply to (DISCOUNT_BASES). */
  disc: Array<{ name?: string; share?: number | string; rate?: number | string; base?: string }>;
  /** Season cost lines, by period, with a basis note. */
  costs: Array<MoneyLine & { note?: string }>;
  /** Other income only (training fees are worked out). */
  revenue: Array<MoneyLine>;
  content: Array<{ item?: string; owner?: string; due?: string; status?: string; note?: string }>;
}
export interface MoneyLine { line?: string; t1?: number | string; t2?: number | string; t3?: number | string; off?: number | string }

const isDate = (s: any): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
export const num = (v: any): number => { const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN; return Number.isFinite(n) ? n : 0; };
const str = (v: any) => (v == null ? '' : String(v)).trim();
export const addDays = (s: string, n: number) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** A blank plan for a season, with the hub's default lines. */
export function blankPlan(season: string): PlanData {
  return {
    season, seasonName: '', route: '', routeNote: '',
    steps: Object.fromEntries(PLAN_STEPS.map((s) => [s.key, { who: s.who, st: 'Not started', due: s.due, note: '' }])),
    cal: { trials: '', t1a: '', t1b: '', t2a: '', t2b: '', t3a: '', t3b: '', ramA: '', ramB: '', lock: '' },
    breaks: [{ name: 'Winter break' }, { name: 'Spring break' }],
    venue: [], teams: [], market: [],
    rates: [{ band: 'Development U6, U8', n: 2 }, { band: 'Development U10 to U18', n: 2 }, { band: 'Girls', n: 2 }, { band: 'Advanced and HPC', n: 3 }],
    f: { ...DEFAULT_FACTORS },
    limit: DEFAULT_LIMIT,
    disc: [['Early bird', 10, 'Full season'], ['Returning athlete', 15, 'Full season, Term 1, Terms 1 & 2'], ['Long-standing athlete, six years or more', 25, 'Full season, 3 a week'],
      ['Sibling, second child', 15, 'All fees'], ['Sibling, third child onwards', 25, 'All fees']].map(([name, rate, base]) => ({ name: name as string, rate, base: base as string })),
    costs: ['Coach salaries, full-time', 'Coach pay, part-time', 'Coach accommodation', 'Coach visas', 'Coach air tickets', 'Coach health insurance',
      'Operational salaries', 'Developer', 'Venue', 'Kits and branding', 'Equipment, new', 'League and competition fees', 'Digital marketing',
      'Merchant fee', 'Vehicle', 'Admin fee', 'Mobiles', 'Office rent and wifi', 'Miscellaneous: laundry, family day'].map((line) => ({ line })),
    revenue: ['Kit sales', 'League and competition charges', 'Camps and trips', 'Sponsorship'].map((line) => ({ line })),
    content: ['Season calendar', 'Price list', 'Handbook', 'Website update', 'Renewal offer to current players', 'Open trials week campaign',
      'Emailer, English and Arabic', 'Social posts, English and Arabic', 'Term 2 drive plan', 'Term 3 drive plan'].map((item) => ({ item, status: 'Not started' })),
  };
}

/** Fill the gaps of a saved plan (an old export, or a draft missing a block) from a blank one. */
export function normalisePlan(d: any, season?: string): PlanData {
  const b = blankPlan(str(d?.season) || season || '');
  const arr = (v: any, fb: any[]) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object' && Object.keys(x).length) : fb);
  const steps: PlanData['steps'] = {};
  for (const s of PLAN_STEPS) steps[s.key] = { ...b.steps[s.key], ...(d?.steps?.[s.key] || {}) };
  return {
    ...b, ...(d || {}),
    season: str(d?.season) || b.season,
    steps,
    cal: { ...b.cal, ...(d?.cal || {}) },
    f: { ...b.f, ...(d?.f || {}) },
    breaks: arr(d?.breaks, b.breaks), venue: arr(d?.venue, []), teams: arr(d?.teams, []), market: arr(d?.market, []),
    rates: arr(d?.rates, b.rates), costs: arr(d?.costs, b.costs), revenue: arr(d?.revenue, b.revenue), content: arr(d?.content, b.content),
    disc: arr(d?.disc, b.disc), limit: d?.limit ?? b.limit,
  };
}

/**
 * The training weeks between two dates, as the Monday of each week. A week that falls
 * wholly inside a break (Monday to Friday) is not a training week.
 */
export function trainingWeeks(from: string | undefined, to: string | undefined, breaks: PlanData['breaks']): string[] {
  if (!isDate(from) || !isDate(to) || to < from) return [];
  const d0 = new Date(from + 'T00:00:00Z');
  let w = addDays(from, -((d0.getUTCDay() + 6) % 7));
  const out: string[] = [];
  for (; w <= to; w = addDays(w, 7)) {
    const fri = addDays(w, 4);
    if (!breaks.some((x) => isDate(x.from) && isDate(x.to) && x.from! <= w && x.to! >= fri)) out.push(w);
  }
  return out;
}

export function termWeeks(p: PlanData): [string[], string[], string[]] {
  return [trainingWeeks(p.cal.t1a, p.cal.t1b, p.breaks), trainingWeeks(p.cal.t2a, p.cal.t2b, p.breaks), trainingWeeks(p.cal.t3a, p.cal.t3b, p.breaks)];
}

/**
 * The six package prices for a day rate (VAT included), in price-list order:
 * Term 1, Term 2, Term 3, Terms 1 & 2, Terms 2 & 3, Full season.
 * Term 1 / Term 2 = rate × sessions; Term 3 = rate × sessions × f.t3;
 * Terms 1 & 2 = (T1 + T2) × f.t12; Terms 2 & 3 = (T2 + T3) × f.t23; Full season = Terms 1 & 2 + Term 3.
 */
export function packagePrices(rate: number, perWeek: number, weeks: [number, number, number], f: PlanData['f']): number[] {
  const t1 = rate * perWeek * weeks[0], t2 = rate * perWeek * weeks[1], t3 = rate * perWeek * weeks[2] * num(f.t3);
  const t12 = (t1 + t2) * num(f.t12), t23 = (t2 + t3) * num(f.t23);
  return [t1, t2, t3, t12, t23, t12 + t3].map((x) => Math.round(x));
}
export const PACKAGE_ORDER = ['T1', 'T2', 'T3', 'T1_2', 'T2_3', 'FULL'] as const;

// ---------------------------------------------------------------- business plan (the budget workbook's method)

/** Athletes a band expects on a package: j = 0 Term 1 … 5 Full season. */
export const athletes = (r: PlanData['rates'][number], j: number) => num((r as any)['a' + j]);
/** Athletes expected on each package across all bands. */
export function athletesByPackage(p: PlanData): number[] {
  return [0, 1, 2, 3, 4, 5].map((j) => p.rates.reduce((a, r) => a + athletes(r, j), 0));
}
/**
 * Athletes on the pitch in each term:
 * Term 1 = Term 1 + Terms 1 & 2 + Full season;
 * Term 2 = Term 2 + Terms 1 & 2 + Terms 2 & 3 + Full season;
 * Term 3 = Term 3 + Terms 2 & 3 + Full season.
 */
export function onThePitch(p: PlanData): [number, number, number] {
  const a = athletesByPackage(p);
  return [a[0] + a[3] + a[5], a[1] + a[3] + a[4] + a[5], a[2] + a[4] + a[5]];
}
/** Fees = athletes × package price, by package; the full season at three a week kept apart for that discount. */
export function fees(p: PlanData, weeks: [number, number, number]) {
  const by = [0, 0, 0, 0, 0, 0];
  let fullSeason3 = 0;
  const perBand = p.rates.map((r) => {
    if (!num(r.rate) || !num(r.n)) return 0;
    const pr = packagePrices(num(r.rate), num(r.n), weeks, p.f);
    let band = 0;
    for (let j = 0; j < 6; j++) {
      const v = athletes(r, j) * pr[j];
      by[j] += v; band += v;
      if (j === 5 && num(r.n) === 3) fullSeason3 += v;
    }
    return band;
  });
  return { by, gross: by.reduce((a, b) => a + b, 0), fullSeason3, perBand };
}
/** A discount's amount: the fees of its base × share of athletes × rate (both in per cent). */
export function discountAmount(d: PlanData['disc'][number], f: ReturnType<typeof fees>): number {
  const base = d.base === 'Full season' ? f.by[5]
    : d.base === 'Full season, Term 1, Terms 1 & 2' ? f.by[0] + f.by[3] + f.by[5]
      : d.base === 'Full season, 3 a week' ? f.fullSeason3
        : f.gross;
  return (base * num(d.share)) / 100 * num(d.rate) / 100;
}
/** The training weeks a venue period covers, and its cost: weeks × hours a week (15 unless typed) × rate an hour. */
export function venueWeeks(v: PlanData['venue'][number], tw: string[][]): number {
  return ([] as string[]).concat(...tw).filter((w) => isDate(v.from) && isDate(v.to) && v.from! <= addDays(w, 4) && v.to! >= w).length;
}
export function venueCost(v: PlanData['venue'][number], tw: string[][]): number {
  return venueWeeks(v, tw) * (num(v.hpw) || DEFAULT_HOURS_A_WEEK) * num(v.rate);
}
/**
 * The four cost periods, in weeks: Term 1 = its first day to the first day of Term 2 (breaks included);
 * Term 2 = to the first day of Term 3; Term 3 = to the Monday after its last day; the off-season is the
 * rest of a 52-week year. Null until the term dates are in order.
 */
export function costPeriods(cal: PlanData['cal']): [number, number, number, number] | null {
  const { t1a, t2a, t3a, t3b } = cal;
  if (!isDate(t1a) || !isDate(t2a) || !isDate(t3a) || !isDate(t3b) || !(t1a < t2a && t2a < t3a && t3a <= t3b)) return null;
  const d = new Date(t3b + 'T00:00:00Z');
  const toMon = ((8 - d.getUTCDay()) % 7) || 7;
  const monAfter = addDays(t3b, toMon);
  const wk = (a: string, b: string) => Math.round(((Date.parse(b) - Date.parse(a)) / 86400000 / 7) * 10) / 10;
  const w = [wk(t1a, t2a), wk(t2a, t3a), wk(t3a, monAfter)];
  return [w[0], w[1], w[2], Math.round((52 - w[0] - w[1] - w[2]) * 10) / 10];
}
const PERIODS = ['t1', 't2', 't3', 'off'] as const;
export const lineTotal = (r: MoneyLine) => num(r.t1) + num(r.t2) + num(r.t3) + num(r.off);

/** Age categories a price band covers, read from its name when it carries none ("U10–U18", "U6, U8", "Girls"). */
export function bandCategories(r: PlanData['rates'][number]): string[] {
  if (r.categories && r.categories.length) return r.categories;
  const b = str(r.band);
  if (/girl/i.test(b)) return ['GIRLS'];
  const codes = [6, 8, 10, 12, 14, 16, 18];
  const out = new Set<number>();
  for (const m of b.matchAll(/U(\d{1,2})\s*(?:[–-]|to)\s*U?(\d{1,2})/gi)) codes.filter((c) => c >= +m[1] && c <= +m[2]).forEach((c) => out.add(c));
  const rest = b.replace(/U(\d{1,2})\s*(?:[–-]|to)\s*U?(\d{1,2})/gi, '');
  for (const m of rest.matchAll(/U(\d{1,2})/gi)) if (codes.includes(+m[1])) out.add(+m[1]);
  return [...out].sort((a, z) => a - z).map((c) => `U${c}`);
}

export interface Line { label: string; text: string; warn?: boolean }

/** Everything the planner page shows under its blocks: totals, checks and the one-line summary. */
export function planSums(p: PlanData, today: string) {
  const tw = termWeeks(p), wk = tw.map((x) => x.length) as [number, number, number], allW = wk[0] + wk[1] + wk[2];
  const calendar: Line[] = [];
  if (allW) calendar.push({ label: 'Season', text: `${plural(allW, 'training week')}: ${[1, 2, 3].map((n) => allW * n).join(' / ')} sessions at 1 / 2 / 3 a week` });
  if (isDate(p.cal.trials) && isDate(p.cal.t1a) && p.cal.trials >= p.cal.t1a) calendar.push({ label: 'Check', text: 'The open trials week should be the week before Term 1 starts.', warn: true });
  for (const [a, b, msg] of [['t1b', 't2a', 'Term 2 starts before Term 1 ends.'], ['t2b', 't3a', 'Term 3 starts before Term 2 ends.']] as const) {
    if (isDate(p.cal[a]) && isDate(p.cal[b]) && p.cal[b]! <= p.cal[a]!) calendar.push({ label: 'Check', text: msg, warn: true });
  }
  if (isDate(p.cal.lock) && isDate(p.cal.trials) && p.cal.lock > p.cal.trials) calendar.push({ label: 'Check', text: 'The content lock is after the open trials week.', warn: true });

  // Venue: every training week needs a pitch; the Dome is for Ramadan only; the grass is shared.
  const venue: Line[] = [];
  const vr = p.venue.filter((x) => isDate(x.from) && isDate(x.to));
  const bare = ([] as string[]).concat(...tw).filter((w) => !vr.some((x) => x.from! <= addDays(w, 4) && x.to! >= w));
  const ram = isDate(p.cal.ramA) && isDate(p.cal.ramB);
  if (allW) venue.push({ label: 'Coverage', text: bare.length ? `${plural(bare.length, 'training week')} with no pitch yet, the first starting ${bare[0]}` : 'Every training week has a pitch', warn: bare.length > 0 });
  for (const x of vr) {
    if (x.pitch === 'Indoor Dome' && !(ram && x.from! >= p.cal.ramA! && x.to! <= p.cal.ramB!)) venue.push({ label: 'Check', text: `The Dome is booked from ${x.from} to ${x.to}, outside the Ramadan dates in the calendar.`, warn: true });
    if (ram && x.from! <= p.cal.ramB! && x.to! >= p.cal.ramA! && x.pitch && x.pitch !== 'Indoor Dome') venue.push({ label: 'Check', text: `${x.pitch} from ${x.from} overlaps Ramadan, when training is in the Dome.`, warn: true });
  }
  const grass = vr.filter((x) => x.pitch === 'Grass Pitch 1').length;
  if (grass) venue.push({ label: 'Grass', text: `${plural(grass, 'period')} on the grass: confirm the rotation weeks with the venue against the other academy.` });
  const weeksOf = (x: PlanData['venue'][number]) => ([] as string[]).concat(...tw).filter((w) => isDate(x.from) && isDate(x.to) && x.from! <= addDays(w, 4) && x.to! >= w).length;

  // Team split: totals by level, load per coach, no coach, a coach on two teams in one slot.
  const teams: Line[] = [];
  const tms = p.teams.filter((x) => str(x.name));
  const players = tms.reduce((a, x) => a + num(x.players), 0);
  const days = (x: PlanData['teams'][number]) => str(x.days).split(/[,\s]+/).map((d) => d.slice(0, 3).toLowerCase()).filter(Boolean);
  const coaches = [...new Set(tms.map((x) => str(x.coach)).filter(Boolean))];
  if (tms.length) {
    const noLevel = tms.filter((x) => !x.level).length;
    teams.push({ label: 'Teams', text: `${tms.length} in all: ${PLAN_LEVELS.map((l) => `${tms.filter((x) => x.level === l).length} ${l}`).join(', ')}${noLevel ? `, ${noLevel} with no level` : ''}` });
    teams.push({ label: 'Players', text: `${players} expected: ${PLAN_LEVELS.map((l) => `${tms.filter((x) => x.level === l).reduce((a, x) => a + num(x.players), 0)} ${l}`).join(', ')}` });
    if (coaches.length) teams.push({ label: 'Coaches', text: coaches.map((c) => { const mine = tms.filter((x) => str(x.coach) === c); return `${c} ${plural(mine.length, 'team')}, ${mine.reduce((a, x) => a + days(x).length, 0)} sessions a week`; }).join(' · ') });
    const none = tms.filter((x) => !str(x.coach));
    if (none.length) teams.push({ label: 'Check', text: `${plural(none.length, 'team')} with no coach: ${none.map((x) => x.name).join(', ')}`, warn: true });
    for (const c of coaches) {
      const seen: Record<string, string[]> = {};
      tms.filter((x) => str(x.coach) === c && x.slot).forEach((x) => days(x).forEach((d) => { const k = `${d} ${String(x.slot).toLowerCase()}`; (seen[k] = seen[k] || []).push(String(x.name)); }));
      for (const [k, v] of Object.entries(seen)) if (v.length > 1) teams.push({ label: 'Clash', text: `${c} has ${v.join(' and ')} on ${k}.`, warn: true });
    }
    const over = tms.filter((x) => num(x.max) && num(x.players) > num(x.max));
    if (over.length) teams.push({ label: 'Check', text: `Over the limit: ${over.map((x) => `${x.name} (${num(x.players)} of ${num(x.max)})`).join(', ')}`, warn: true });
  }

  // Market research: price per session and the change on last year's rate.
  const market = p.market.map((r) => {
    const per = num(r.price) && num(r.weeks) && num(r.n) ? Math.round((num(r.price) / (num(r.weeks) * num(r.n))) * 100) / 100 : null;
    const change = per != null && num(r.last) ? Math.round((per / num(r.last) - 1) * 1000) / 10 : null;
    return { perSession: per, changePct: change };
  });

  const prices = p.rates.map((r) => (num(r.rate) && num(r.n) ? packagePrices(num(r.rate), num(r.n), wk, p.f) : null));

  // Venue costs from the venue plan's rates.
  const venueCosts = p.venue.map((v) => Math.round(venueCost(v, tw)));
  const venueTotal = venueCosts.reduce((a, b) => a + b, 0);

  // Business plan: athletes by package, fees, discounts, cost and other income by period.
  const byPackage = athletesByPackage(p), registered = byPackage.reduce((a, b) => a + b, 0);
  const pitch = onThePitch(p), limit = num(p.limit);
  const athletesLines: Line[] = [];
  if (registered) {
    athletesLines.push({ label: 'On the pitch', text: pitch.map((x, i) => `Term ${i + 1}: ${x}`).join(' · ') + (limit ? `, against a limit of ${limit} in any one term` : ''), warn: limit > 0 && pitch.some((x) => x > limit) });
    if (limit) athletesLines.push({ label: 'Room left', text: pitch.map((x, i) => `Term ${i + 1}: ${x > limit ? `over by ${x - limit}` : limit - x}`).join(' · ') });
  }
  const places = tms.reduce((a, x) => a + (num(x.max) || num(x.players)), 0);
  if (places) athletesLines.push({ label: 'Team split', text: `${plural(places, 'place')} across ${plural(tms.length, 'team')}${limit && places > limit ? ', more than the pitch limit' : ''}`, warn: limit > 0 && places > limit });

  const fee = fees(p, wk);
  const discounts = p.disc.map((d) => Math.round(discountAmount(d, fee)));
  const discountTotal = p.disc.reduce((a, d) => a + discountAmount(d, fee), 0);
  const netFees = fee.gross - discountTotal;
  const colTotals = (rows: MoneyLine[]) => Object.fromEntries(PERIODS.map((k) => [k, rows.reduce((a, r) => a + num(r[k]), 0)])) as Record<typeof PERIODS[number], number>;
  const costCols = colTotals(p.costs), incomeCols = colTotals(p.revenue);
  const costs = p.costs.reduce((a, r) => a + lineTotal(r), 0), otherIncome = p.revenue.reduce((a, r) => a + lineTotal(r), 0);
  const blank = p.costs.filter((r) => str(r.line) && !lineTotal(r)).map((r) => str(r.line));
  const venueLine = p.costs.find((r) => /^venue/i.test(str(r.line)));
  const periods = costPeriods(p.cal);
  const R0 = (x: number) => `AED ${Math.round(x).toLocaleString('en-GB')}`;
  const budgetLines: Line[] = [];
  budgetLines.push({ label: 'Fees', text: `${R0(fee.gross)} gross, less ${R0(discountTotal)} in discounts, leaves ${R0(netFees)}` });
  if (registered && !fee.gross) budgetLines.push({ label: 'Check', text: 'Fees are nil: enter the term dates and a day rate for each price band.', warn: true });
  budgetLines.push({ label: 'Season cost', text: `${R0(costs)}${costs ? `: Term 1 ${R0(costCols.t1)} · Term 2 ${R0(costCols.t2)} · Term 3 ${R0(costCols.t3)} · Off-season ${R0(costCols.off)}` : ''}` });
  budgetLines.push({ label: netFees - costs < 0 ? 'Loss from training fees' : 'Net profit from training fees', text: R0(Math.abs(netFees - costs)), warn: netFees - costs < 0 && costs > 0 });
  if (otherIncome) budgetLines.push({ label: 'With other income', text: `${R0(netFees + otherIncome - costs)}, after ${R0(otherIncome)} of other income` });
  if (blank.length) budgetLines.push({ label: 'Still blank', text: `${plural(blank.length, 'cost line')}, left out of the profit above: ${blank.join(', ')}`, warn: true });
  if (venueTotal) budgetLines.push({ label: 'Venue plan', text: `${R0(venueTotal)} from the rates in the venue plan${venueLine ? `, against ${R0(lineTotal(venueLine))} on the ${str(venueLine.line)} cost line` : ''}` });
  if (costs && tms.length) budgetLines.push({ label: 'Cost per team', text: `${R0(costs / tms.length)} across ${plural(tms.length, 'team')}` });
  const headcount = registered || players;
  if (costs && headcount) budgetLines.push({ label: 'Break-even', text: `${R0(costs / headcount)} an athlete across ${plural(headcount, 'athlete')}` });
  const budget = {
    byPackage, registered, onThePitch: pitch, limit, athletes: athletesLines,
    feesByPackage: fee.by.map(Math.round), gross: Math.round(fee.gross), feesPerBand: fee.perBand.map(Math.round),
    discounts, discountTotal: Math.round(discountTotal), netFees: Math.round(netFees),
    costs, costCols, costRows: p.costs.map(lineTotal), otherIncome, incomeCols, incomeRows: p.revenue.map(lineTotal),
    profit: Math.round(netFees - costs), profitWithIncome: Math.round(netFees + otherIncome - costs), blank,
    periods, venueTotal,
    costPerTeam: costs && tms.length ? Math.round(costs / tms.length) : null,
    breakEvenPerAthlete: costs && headcount ? Math.round(costs / headcount) : null,
    lines: budgetLines,
  };

  const cn = p.content.filter((x) => str(x.item)), approved = cn.filter((x) => x.status === 'Approved').length;
  const content: Line[] = [];
  if (cn.length) content.push({ label: 'Approved', text: `${approved} of ${cn.length}${isDate(p.cal.lock) ? `; lock on ${p.cal.lock}${today <= p.cal.lock! ? '' : ', passed'}` : ''}`, warn: isDate(p.cal.lock) && today > p.cal.lock! && approved < cn.length });
  for (const x of cn) if (isDate(x.due) && x.due! < today && x.status !== 'Approved') content.push({ label: 'Late', text: `${x.item} was due ${x.due}`, warn: true });

  const open = PLAN_STEPS.filter((s) => (p.steps[s.key]?.st || 'Not started') !== 'Settled');
  const next = open[0] ? { key: open[0].key, label: open[0].label, due: p.steps[open[0].key]?.due || null, who: p.steps[open[0].key]?.who || open[0].who } : null;

  return {
    weeks: wk, allWeeks: allW, calendar, venue, venueWeeks: p.venue.map(weeksOf), venueCosts, venueTotal, teams, market, prices, budget, content,
    steps: { settled: PLAN_STEPS.length - open.length, of: PLAN_STEPS.length, next },
    summary: {
      route: (PLAN_ROUTES.find((r) => r[0] === p.route) || ['', 'Not chosen yet'])[1],
      calendar: allW ? `${plural(allW, 'training week')} in three terms` : 'Term dates not entered',
      venue: !vr.length ? 'No periods entered' : bare.length ? `${plural(bare.length, 'week')} without a pitch` : 'Every week covered',
      teams: tms.length ? `${plural(tms.length, 'team')}, ${players} players expected` : 'Split not entered',
      pitchLimit: registered ? (limit && pitch.some((x) => x > limit) ? `Over the limit of ${limit} in a term` : `Most in a term: ${Math.max(...pitch)}${limit ? ` of ${limit}` : ''}`) : 'Athletes not entered',
      budget: costs || fee.gross ? `${netFees - costs < 0 ? 'Loss' : 'Net profit'} of ${R0(Math.abs(netFees - costs))} from training fees${blank.length ? `, with ${plural(blank.length, 'cost line')} blank` : ''}` : 'Not entered',
      content: `${approved} of ${cn.length} approved`,
    },
  };
}

/** Planner level → the system's team level and squad. */
export function levelOf(level?: string): { level: 'HPC' | 'ADVANCED' | 'DEVELOPMENT'; squad: 'WHITE' | 'BLUE' | null } {
  if (level === 'HPC') return { level: 'HPC', squad: null };
  if (level === 'Advanced White') return { level: 'ADVANCED', squad: 'WHITE' };
  if (level === 'Advanced Blue') return { level: 'ADVANCED', squad: 'BLUE' };
  return { level: 'DEVELOPMENT', squad: null };
}
/** The planner level a system team shows as. */
export function planLevel(level?: string | null, squad?: string | null): string {
  if (level === 'HPC') return 'HPC';
  if (level === 'ADVANCED') return squad === 'BLUE' ? 'Advanced Blue' : 'Advanced White';
  return 'Development';
}
const DAY_CODES: Record<string, string> = { mon: 'MON', tue: 'TUE', wed: 'WED', thu: 'THU', fri: 'FRI', sat: 'SAT', sun: 'SUN' };
/** "Mon, Wed" → ['MON', 'WED']. */
export function weekdaysOf(days?: string): string[] {
  return [...new Set(str(days).split(/[,\s/]+/).map((d) => DAY_CODES[d.slice(0, 3).toLowerCase()]).filter(Boolean))];
}

/** What stops a finalised plan from being applied. Empty = it can be applied. */
export function applyProblems(p: PlanData): string[] {
  const out: string[] = [];
  if (!str(p.seasonName)) out.push('Give the season the name the system will use (for example "Season 11").');
  for (const [a, b, t] of [['t1a', 't1b', 'Term 1'], ['t2a', 't2b', 'Term 2'], ['t3a', 't3b', 'Term 3']] as const) {
    if (!isDate(p.cal[a]) || !isDate(p.cal[b])) out.push(`${t} needs a first and a last day.`);
    else if (p.cal[b]! < p.cal[a]!) out.push(`${t} ends before it starts.`);
  }
  if (isDate(p.cal.t1b) && isDate(p.cal.t2a) && p.cal.t2a! <= p.cal.t1b!) out.push('Term 2 starts before Term 1 ends.');
  if (isDate(p.cal.t2b) && isDate(p.cal.t3a) && p.cal.t3a! <= p.cal.t2b!) out.push('Term 3 starts before Term 2 ends.');
  for (const b of p.breaks) if ((b.from || b.to) && (!isDate(b.from) || !isDate(b.to) || b.to! < b.from!)) out.push(`The break "${b.name || 'unnamed'}" needs a first and a last day.`);
  const names = p.teams.map((t) => str(t.name)).filter(Boolean);
  const dup = names.filter((n, i) => names.indexOf(n) !== i);
  if (dup.length) out.push(`Two teams have the same name: ${[...new Set(dup)].join(', ')}.`);
  for (const r of p.rates) if (num(r.rate) && !bandCategories(r).length) out.push(`The price band "${r.band || ''}" has a day rate but no age categories, so it can't go on the price list.`);
  return out;
}
