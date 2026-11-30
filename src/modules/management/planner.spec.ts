import {
  applyProblems, athletesByPackage, bandCategories, blankPlan, costPeriods, discountAmount, fees, levelOf, normalisePlan, onThePitch, packagePrices,
  planLevel, planSums, termWeeks, trainingWeeks, venueCost, weekdaysOf,
} from './planner';
import { buildChart, comingUp, isPublicHoliday, isRamadan, isSalesWindow, pitchTone } from './season-chart';
import { cutoffText, hubLiveToText, liveTokens, renderLive, seasonPosition } from './live-text';

describe('season planner sums', () => {
  it('counts training weeks by their Monday and drops a week wholly inside a break', () => {
    // Mon 31 Aug – Fri 11 Dec 2026: 15 weeks; a break Mon 12 – Fri 16 Oct takes one out.
    expect(trainingWeeks('2026-08-31', '2026-12-11', [])).toHaveLength(15);
    expect(trainingWeeks('2026-08-31', '2026-12-11', [{ name: 'Mid-term', from: '2026-10-12', to: '2026-10-16' }])).toHaveLength(14);
    // A break covering only Mon–Wed does not take the week out.
    expect(trainingWeeks('2026-08-31', '2026-12-11', [{ name: 'Short', from: '2026-10-12', to: '2026-10-14' }])).toHaveLength(15);
    // A term starting on a Tuesday counts from its Monday.
    expect(trainingWeeks('2026-09-01', '2026-09-11', [])).toEqual(['2026-08-31', '2026-09-07']);
    expect(trainingWeeks('', '2026-09-11', [])).toEqual([]);
    expect(trainingWeeks('2026-09-11', '2026-09-01', [])).toEqual([]);
  });

  it('works out the six package prices the hub way', () => {
    // 2 a week at AED 60 a day; 15 / 9 / 11 weeks; factors 0.7 / 0.75 / 0.9.
    const p = packagePrices(60, 2, [15, 9, 11], { t3: 0.7, t12: 0.75, t23: 0.9 });
    // T1 1800, T2 1080, T3 924, T1&2 2160, T2&3 1803.6→1804, Full 2160+924
    expect(p).toEqual([1800, 1080, 924, 2160, 1804, 3084]);
  });

  it('flags the venue, team and calendar checks', () => {
    const d = normalisePlan({
      season: '2027-28',
      cal: { t1a: '2027-08-30', t1b: '2027-09-10', t2a: '2027-09-06', t2b: '2027-09-17', t3a: '2027-09-20', t3b: '2027-09-24', ramA: '2028-01-24', ramB: '2028-02-22', trials: '2027-08-30', lock: '2027-09-01' },
      venue: [{ from: '2027-08-30', to: '2027-09-03', pitch: 'Indoor Dome' }, { from: '2027-09-06', to: '2027-09-24', pitch: 'Grass Pitch 1' }],
      teams: [
        { name: 'U10 Dev 1', level: 'Development', coach: 'Pol', days: 'Tue, Thu', slot: 'Early', players: 18, max: 16 },
        { name: 'U12 Dev 1', level: 'Development', coach: 'Pol', days: 'Tue', slot: 'Early', players: 10 },
        { name: 'U14 HPC', level: 'HPC', coach: '', days: 'Mon, Wed, Fri', slot: 'Late', players: 12 },
      ],
      costs: [{ line: 'Venue', t1: 100000, t2: 100000, t3: 50000, off: 0 }, { line: 'Coach salaries' }],
      revenue: [{ line: 'Kit sales', t1: 20000 }],
    });
    const s = planSums(d, '2027-08-01');
    const all = (ls: Array<{ text: string; warn?: boolean }>) => ls.filter((l) => l.warn).map((l) => l.text).join(' | ');
    expect(all(s.calendar)).toMatch(/Term 2 starts before Term 1 ends/);
    expect(all(s.calendar)).toMatch(/open trials week should be the week before Term 1/);
    expect(all(s.calendar)).toMatch(/content lock is after the open trials week/);
    expect(all(s.venue)).toMatch(/Dome is booked .* outside the Ramadan dates/);
    expect(s.venue.find((l) => l.label === 'Grass')).toBeTruthy();
    expect(all(s.teams)).toMatch(/1 team with no coach: U14 HPC/);
    expect(all(s.teams)).toMatch(/Pol has U10 Dev 1 and U12 Dev 1 on tue early/);
    expect(all(s.teams)).toMatch(/Over the limit: U10 Dev 1 \(18 of 16\)/);
    // No athletes entered: break-even falls back to the players in the team split (40).
    expect(s.budget).toMatchObject({ costs: 250000, otherIncome: 20000, gross: 0, profit: -250000, profitWithIncome: -230000, costPerTeam: 83333, breakEvenPerAthlete: 6250, blank: ['Coach salaries'] });
    expect(s.steps).toMatchObject({ settled: 0, of: 7 });
  });

  it('works out price per session and the change in market research', () => {
    const d = normalisePlan({ season: '2027-28', market: [{ academy: 'A', price: 3000, weeks: 15, n: 2, last: 95 }] });
    expect(planSums(d, '2027-01-01').market[0]).toEqual({ perSession: 100, changePct: 5.3 });
  });

  it('says what stops a version from being applied', () => {
    const d = blankPlan('2027-28');
    expect(applyProblems(d).join(' ')).toMatch(/name the system will use/);
    d.seasonName = 'Season 11';
    d.cal = { ...d.cal, t1a: '2027-08-30', t1b: '2027-12-10', t2a: '2028-01-03', t2b: '2028-03-10', t3a: '2028-03-20', t3b: '2028-05-26' };
    expect(applyProblems(d)).toEqual([]);
    d.teams = [{ name: 'U10 A' }, { name: 'U10 A' }];
    d.rates = [{ band: 'x', n: 2, rate: 50 }];
    expect(applyProblems(d).join(' ')).toMatch(/same name: U10 A.*no age categories/);
    expect(termWeeks(d).map((w) => w.length)).toEqual([15, 10, 10]);
  });

  it('maps levels and days to the system', () => {
    expect(levelOf('Advanced Blue')).toEqual({ level: 'ADVANCED', squad: 'BLUE' });
    expect(levelOf('HPC')).toEqual({ level: 'HPC', squad: null });
    expect(levelOf(undefined)).toEqual({ level: 'DEVELOPMENT', squad: null });
    expect(planLevel('ADVANCED', 'WHITE')).toBe('Advanced White');
    expect(weekdaysOf('Mon, Wed / fri, monday')).toEqual(['MON', 'WED', 'FRI']);
  });
});

describe('Playbook live values', () => {
  it('fills the tokens and never leaves a blank', () => {
    const v = { trainingNow: 'Training is from 5:00 to 8:00 pm.', cutoffs: null, price: (c: string, n: number, p: string) => (c === 'U10' && n === 2 && p === 'T1' ? 'AED 2,455' : null), policy: (k: string) => (k === 'P1' ? 'A bank charge of 3%.' : null) };
    expect(renderLive('{{trainingNow}} Term 1 is {{price:U10:2:T1}}. {{policy:P1}}', v)).toBe('Training is from 5:00 to 8:00 pm. Term 1 is AED 2,455. A bank charge of 3%.');
    expect(renderLive('{{cutoffs}} {{policy:P9}}', v)).toBe('[cutoffs not available] [policy P9 not available]');
    expect(liveTokens('{{nextTerm}} and {{price:U8:1:T2}}')).toEqual(['nextTerm', 'price:U8:1:T2']);
  });

  it('turns the hub export\'s live answers into tokens', () => {
    expect(hubLiveToText({ live: 'trainingNow' })).toBe('{{trainingNow}}');
    expect(hubLiveToText({ live: "() => quote('P2') + ' ' + cutoffs()" })).toBe('{{policy:P2}} {{cutoffs}}');
    expect(hubLiveToText({ live: "quote('P4a')" })).toBe('{{policy:P4a}}');
    expect(hubLiveToText('Plain text')).toBe('Plain text');
  });

  it('gives the notice cut-off seven days before each coming term', () => {
    const t = cutoffText([{ name: 'Term 2', startDate: '2027-01-04' }, { name: 'Term 3', startDate: '2027-03-15' }, { name: 'Term 1', startDate: '2026-08-31' }], '2026-11-28');
    expect(t).toContain('For Term 2 (starting Monday 4 January 2027), written notice by Monday 28 December 2026.');
    expect(t).toContain('Term 3 (starting Monday 15 March 2027), written notice by Monday 8 March 2027.');
    expect(t).not.toContain('Term 1');
  });

  it('says where the season is', () => {
    const p = seasonPosition([{ name: 'Term 1', startDate: '2026-08-31', endDate: '2026-12-11', weeks: 15 }, { name: 'Term 2', startDate: '2027-01-04', endDate: '2027-03-05', weeks: 9 }], '2026-11-28');
    expect(p.term).toMatchObject({ name: 'Term 1', week: 13, weeks: 15, weeksLeft: 2 });
    expect(p.next).toMatchObject({ name: 'Term 2', daysAway: 37 });
    expect(seasonPosition([], '2026-11-28')).toEqual({ term: null, next: null });
  });
});

describe('business plan (the budget workbook method)', () => {
  const plan = () => normalisePlan({
    season: '2027-28',
    cal: { t1a: '2027-08-30', t1b: '2027-12-10', t2a: '2028-01-03', t2b: '2028-03-03', t3a: '2028-03-13', t3b: '2028-05-26' },
    f: { t3: 0.7, t12: 0.75, t23: 0.9 }, limit: 100,
    rates: [
      { band: 'U10–U18, 2 a week', n: 2, rate: 100, a0: 10, a1: 5, a2: 4, a3: 3, a4: 2, a5: 50 },
      { band: 'U9–U15, 3 a week', n: 3, rate: 100, a5: 40 },
    ],
    disc: [
      { name: 'Returning', share: 50, rate: 10, base: 'Full season, Term 1, Terms 1 & 2' },
      { name: 'Long-standing', share: 25, rate: 20, base: 'Full season, 3 a week' },
      { name: 'Sibling', rate: 15, base: 'All fees' },
    ],
  }, '2027-28');

  it('counts athletes on the pitch per term the workbook way', () => {
    // Term 1 = T1 + T1&2 + Full; Term 2 = T2 + T1&2 + T2&3 + Full; Term 3 = T3 + T2&3 + Full.
    expect(athletesByPackage(plan())).toEqual([10, 5, 4, 3, 2, 90]);
    expect(onThePitch(plan())).toEqual([103, 100, 96]);
    const s = planSums(plan(), '2027-01-01');
    expect(s.budget.athletes.find((l) => l.label === 'On the pitch')).toMatchObject({ warn: true });   // 103 > 100
    expect(s.budget.athletes.find((l) => l.label === 'Room left')!.text).toBe('Term 1: over by 3 · Term 2: 0 · Term 3: 4');
  });

  it('works out fees as athletes × package price, and each discount on its base', () => {
    const p = plan(), wk = termWeeks(p).map((w) => w.length) as [number, number, number];
    expect(wk).toEqual([15, 9, 11]);
    const f = fees(p, wk);
    const pr2 = packagePrices(100, 2, wk, p.f), pr3 = packagePrices(100, 3, wk, p.f);
    expect(f.by[5]).toBe(50 * pr2[5] + 40 * pr3[5]);
    expect(f.fullSeason3).toBe(40 * pr3[5]);
    expect(f.gross).toBe(10 * pr2[0] + 5 * pr2[1] + 4 * pr2[2] + 3 * pr2[3] + 2 * pr2[4] + 50 * pr2[5] + 40 * pr3[5]);
    expect(discountAmount(p.disc[0], f)).toBeCloseTo((f.by[0] + f.by[3] + f.by[5]) * 0.5 * 0.1, 6);
    expect(discountAmount(p.disc[1], f)).toBeCloseTo(f.fullSeason3 * 0.25 * 0.2, 6);
    expect(discountAmount(p.disc[2], f)).toBe(0);                          // no share entered
    const s = planSums(p, '2027-01-01');
    expect(s.budget.netFees).toBe(Math.round(f.gross - discountAmount(p.disc[0], f) - discountAmount(p.disc[1], f)));
  });

  it('costs a venue period at its rate, 15 hours a week unless typed', () => {
    const p = plan(), tw = termWeeks(p);
    expect(venueCost({ from: '2027-08-30', to: '2027-12-10', rate: 450 }, tw)).toBe(15 * 15 * 450);
    expect(venueCost({ from: '2028-01-03', to: '2028-05-26', rate: 500, hpw: 12 }, tw)).toBe(20 * 12 * 500);
    expect(venueCost({ from: '2027-08-30', to: '2027-12-10' }, tw)).toBe(0);
  });

  it('splits the year into the four cost periods', () => {
    // Term 1 30 Aug → 3 Jan, Term 2 → 13 Mar, Term 3 → the Monday after 26 May (29 May); the rest of 52 weeks off-season.
    expect(costPeriods(plan().cal)).toEqual([18, 10, 11, 13]);
    expect(costPeriods({ t1a: '2027-08-30' })).toBeNull();
  });

  it("reads a band's age categories from its name for the price list", () => {
    expect(bandCategories({ band: 'U6, U8, 2 a week' })).toEqual(['U6', 'U8']);
    expect(bandCategories({ band: 'U10–U18, 1 a week' })).toEqual(['U10', 'U12', 'U14', 'U16', 'U18']);
    expect(bandCategories({ band: 'U9–U15, 3 a week' })).toEqual(['U10', 'U12', 'U14']);
    expect(bandCategories({ band: 'Girls, 2 a week' })).toEqual(['GIRLS']);
    expect(bandCategories({ band: 'Advanced and HPC', categories: ['U12'] })).toEqual(['U12']);
    expect(bandCategories({ band: 'Advanced and HPC' })).toEqual([]);
  });
});

describe('Today: season chart and Coming up', () => {
  const terms = [{ name: 'Term 1', startDate: '2026-08-31', endDate: '2026-12-11', weeks: 15 }, { name: 'Term 2', startDate: '2027-01-04', endDate: '2027-03-05', weeks: 9 }];
  const ev = (kind: string, title: string, startDate: string, endDate = startDate, extra: any = {}) => ({ id: title, kind, title, startDate, endDate, ...extra });
  const events = [
    ev('HOLIDAY', 'Winter break', '2026-12-14', '2027-01-01', { noTraining: true }),
    ev('HOLIDAY', 'Eid al-Fitr', '2027-03-09', '2027-03-11', { noTraining: true }),
    ev('EVENT', 'Ramadan — adjusted schedule', '2027-02-08', '2027-03-09'),
    ev('PITCH_BOOKING', 'Grass Pitch 1, 6-9 pm', '2026-08-31', '2026-10-30'),
    ev('PITCH_BOOKING', 'Indoor Dome', '2027-02-01', '2027-03-05'),
    ev('MANAGEMENT', 'Term 2 sales window', '2026-12-15', '2027-01-31', { important: true }),
    ev('MANAGEMENT', 'Pay the venue', '2026-12-01', '2026-12-01', { important: true }),
    ev('MANAGEMENT', 'Routine check', '2026-12-02'),
    ev('MANAGEMENT', 'Winter break: no pitch booked', '2026-12-14', '2026-12-14', { important: true }),
    ev('SCHOOL', 'Winter break for students', '2026-12-14', '2027-01-01'),
  ];

  it('sorts the calendar into the chart lanes', () => {
    const c = buildChart(terms, events as any, '2026-11-29')!;
    expect(c.from).toBe('2026-08-16');
    expect(c.terms.map((x) => x.label)).toEqual(['Term 1', 'Term 2']);
    expect(c.breaks.map((x) => x.label)).toEqual(['Winter break']);
    expect(c.holidays.map((x) => x.label)).toEqual(['Eid al-Fitr']);
    expect(c.pitch.map((x) => x.tone)).toEqual(['grass', 'dome']);
    expect(c.sales.map((x) => x.label)).toEqual(['Term 2 sales window']);
    expect(c.ramadan).toHaveLength(1);
    expect(c.school).toHaveLength(1);
    expect(c.keyDates.map((x) => x.label)).toEqual(['Pay the venue', 'Winter break: no pitch booked']);
    expect(pitchTone('Astroturf Pitch 3')).toBe('astro');
    expect(buildChart([], events as any, '2026-11-29')).toBeNull();
  });

  it("keeps Coming up to the important dates, the system's own entry first", () => {
    const c = comingUp('2026-11-29', '2027-01-13', terms, events as any, [{ id: 'c1', name: 'Mina Cup', startDate: '2027-01-10', endDate: '2027-01-12' }]);
    expect(c.map((x) => `${x.date} ${x.kind} ${x.what}`)).toEqual([
      '2026-12-01 key Pay the venue',
      '2026-12-11 term Term 1 ends',
      '2026-12-14 closure Winter break: no training',   // the key date on the same day is dropped
      '2026-12-15 key Term 2 sales window',
      '2027-01-04 term Term 2 starts',
      '2027-01-10 competition Mina Cup',
    ]);
    expect(isSalesWindow(events[5] as any)).toBe(true);
    expect(isPublicHoliday(events[1] as any)).toBe(true);
    expect(isRamadan(events[2] as any)).toBe(true);
  });
});
