import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import PDFDocument from 'pdfkit';
import {
  AcademyEvent, AcademyEventKind, MgmtSeasonPlan, MgmtSeasonPlanVersion, PriceListEntry, ProgramType, Season, Team, Term, User,
} from '../../database/entities';
import type { AuthUser } from '../../common/decorators/current-user.decorator';
import { dubaiToday } from '../../common/dubai-date';
import { AuditService } from '../../audit/audit.service';
import { StructureService } from '../structure/structure.service';
import { TeamsService } from '../teams/teams.service';
import { AcademyCalendarService } from '../academy-calendar/academy-calendar.service';
import { PricingService } from '../finance/pricing.service';
import { ManagementBridge } from './system-bridge';
import {
  PACKAGE_NAMES, PACKAGE_ORDER, PLAN_STEPS, PlanData, applyProblems, bandCategories, blankPlan, levelOf, normalisePlan, num, packagePrices, planLevel, planSums, termWeeks, weekdaysOf,
} from './planner';

const has = (u: AuthUser, p: string) => u.permissions.includes('*') || u.permissions.includes(p);
const sees = (u: AuthUser) => has(u, 'planner.budget');
const TERM_NAMES = ['Term 1', 'Term 2', 'Term 3'];

/**
 * The season planner (brief section 5): one plan per future season, saved as a draft, finalised
 * into numbered versions, and — the only write the Management hub makes outside its own tables —
 * applied to a new season through the existing services.
 */
@Injectable()
export class ManagementPlannerService {
  constructor(
    @InjectRepository(MgmtSeasonPlan) private readonly plans: Repository<MgmtSeasonPlan>,
    @InjectRepository(MgmtSeasonPlanVersion) private readonly versions: Repository<MgmtSeasonPlanVersion>,
    @InjectRepository(Season) private readonly seasons: Repository<Season>,
    @InjectRepository(Term) private readonly terms: Repository<Term>,
    @InjectRepository(Team) private readonly teamRepo: Repository<Team>,
    @InjectRepository(PriceListEntry) private readonly priceRows: Repository<PriceListEntry>,
    @InjectRepository(AcademyEvent) private readonly events: Repository<AcademyEvent>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly structure: StructureService,
    private readonly teams: TeamsService,
    private readonly calendar: AcademyCalendarService,
    private readonly pricing: PricingService,
    private readonly bridge: ManagementBridge,
    private readonly audit: AuditService,
  ) {}

  /** The business plan is planner.budget only: other readers get the plan without it. */
  /** The business plan: athletes by package (a0–a5 on each band), discounts, costs, other income, the pitch limit. */
  private forUser(d: PlanData, u: AuthUser) {
    if (sees(u)) return d;
    const { costs: _c, revenue: _r, disc: _d, limit: _l, ...rest } = d;
    const rates = d.rates.map(({ a0: _0, a1: _1, a2: _2, a3: _3, a4: _4, a5: _5, ...r }) => r);
    return { ...rest, rates, costs: [], revenue: [], disc: [] } as PlanData;
  }
  private sumsFor(d: PlanData, u: AuthUser) {
    const s = planSums(d, dubaiToday());
    return sees(u) ? s : { ...s, budget: null };
  }

  async list() {
    const rows = await this.plans.find({ order: { season: 'ASC' } });
    const vs: any[] = rows.length ? await this.ds.query(
      `SELECT "planId", max(version)::int AS latest, max("appliedAt") AS "appliedAt" FROM mgmt_season_plan_versions WHERE "planId" = ANY($1) GROUP BY "planId"`, [rows.map((r) => r.id)]) : [];
    return rows.map((p) => {
      const v = vs.find((x) => x.planId === p.id);
      const s = planSums(normalisePlan(p.data, p.season), dubaiToday());
      return { id: p.id, season: p.season, updatedAt: p.updatedAt, latestVersion: v?.latest ?? null, appliedAt: v?.appliedAt ?? null, appliedSeasonId: p.appliedSeasonId ?? null, steps: s.steps };
    });
  }

  private async find(id: string) {
    const p = await this.plans.findOne({ where: { id } });
    if (!p) throw new NotFoundException('Plan not found');
    return p;
  }

  async get(id: string, u: AuthUser) {
    const p = await this.find(id);
    const d = normalisePlan(p.data, p.season);
    const versions = await this.versions.find({ where: { planId: id }, order: { version: 'DESC' } });
    return {
      id: p.id, season: p.season, updatedAt: p.updatedAt, appliedSeasonId: p.appliedSeasonId ?? null,
      data: this.forUser(d, u), sums: this.sumsFor(d, u), steps: PLAN_STEPS,
      budgetVisible: sees(u),
      versions: versions.map((v) => ({ id: v.id, version: v.version, finalisedAt: v.finalisedAt, appliedAt: v.appliedAt ?? null, applyReport: v.applyReport ?? null })),
    };
  }

  async create(season: string, u: AuthUser, data?: any) {
    if (!/^\d{4}-\d{2}$/.test(season)) throw new BadRequestException('Name the plan by its season, for example 2027-28.');
    if (await this.plans.findOne({ where: { season } })) throw new BadRequestException(`There is already a plan for ${season}.`);
    const d = data ? normalisePlan(data, season) : blankPlan(season);
    d.season = season;
    const p = await this.plans.save(this.plans.create({ season, data: d as any, updatedById: u.id }));
    return this.get(p.id, u);
  }

  /** Save the draft. A user without planner.budget can't see the business plan, so their save keeps it as it was. */
  async save(id: string, data: any, u: AuthUser) {
    const p = await this.find(id);
    const d = normalisePlan(data, p.season);
    d.season = p.season;
    if (!sees(u)) {
      // Someone without planner.budget never saw the business plan, so their save keeps it as it was.
      const old = normalisePlan(p.data, p.season);
      d.costs = old.costs; d.revenue = old.revenue; d.disc = old.disc; d.limit = old.limit;
      d.rates = d.rates.map((r) => {
        const was = old.rates.find((o) => o.band === r.band && String(o.n) === String(r.n));
        const { a0: _0, a1: _1, a2: _2, a3: _3, a4: _4, a5: _5, ...rest } = r;
        return was ? { ...rest, a0: was.a0, a1: was.a1, a2: was.a2, a3: was.a3, a4: was.a4, a5: was.a5 } : rest;
      });
    }
    await this.plans.update(id, { data: d as any, updatedById: u.id });
    return this.get(id, u);
  }

  /** "Start from this season": the team split from Teams (only when the split is empty). */
  async startTeams(id: string, u: AuthUser) {
    const p = await this.find(id);
    const d = normalisePlan(p.data, p.season);
    if (d.teams.some((t) => String(t.name || '').trim())) throw new BadRequestException('The team split already has rows. Remove them first to start again from this season.');
    const season = await this.seasons.findOne({ where: { isActive: true } });
    if (!season) throw new BadRequestException('There is no active season to copy from.');
    const rows = (await this.teams.list()).filter((t) => t.seasonId === season.id);
    const day = (w: string) => w.charAt(0) + w.slice(1).toLowerCase();
    const counts: any[] = rows.length ? await this.ds.query(
      `SELECT "currentTeamId" AS id, count(*)::int AS n FROM players WHERE "currentTeamId" = ANY($1) AND "archivedAt" IS NULL GROUP BY 1`, [rows.map((t) => t.id)]) : [];
    d.teams = rows.map((t) => ({
      name: t.name, level: planLevel(t.level, t.squad), coach: t.headCoach?.user?.fullName ?? '', coachId: t.headCoachId ?? null,
      days: (t.trainingDays || []).map(day).join(', '), slot: t.startTime && t.startTime < '18:00' ? 'Early' : t.startTime ? 'Late' : '',
      part: '', players: counts.find((c) => c.id === t.id)?.n ?? '', max: t.capacity,
      ageCodes: t.ageCodes, ageGroupId: t.ageGroupId ?? null, locationId: t.locationId ?? null,
      start: t.startTime ?? null, end: t.endTime ?? null, girlsOnly: t.girlsOnly,
    }));
    return this.save(id, d, u);
  }

  /** "Start from this season": a day rate per price-list row (its Term 1 price ÷ Term 1 sessions). */
  async startPrices(id: string, u: AuthUser) {
    const p = await this.find(id);
    const d = normalisePlan(p.data, p.season);
    if (d.rates.some((r) => num(r.rate))) throw new BadRequestException('Day rates are already entered. Clear them first to start again from this season.');
    const season = await this.seasons.findOne({ where: { isActive: true } });
    if (!season) throw new BadRequestException('There is no active season to copy from.');
    const list = await this.pricing.priceList(season.id);
    const t1Weeks = list.packages.find((x) => x.code === 'T1')?.weeks || 0;
    if (!t1Weeks) throw new BadRequestException('Term 1 of this season has no number of weeks, so a day rate can\'t be worked out.');
    d.rates = list.tiers.flatMap((t) => t.rows.filter((r) => r.isActive && r.prices.T1).map((r) => ({
      band: `${r.category}, ${t.sessionsPerWeek} a week`, n: t.sessionsPerWeek, categories: [r.category],
      rate: Math.round((r.prices.T1! / (t1Weeks * t.sessionsPerWeek)) * 100) / 100,
    })));
    return this.save(id, d, u);
  }

  // ------------------------------------------------------------- versions

  /** Lock a dated, numbered copy. A finalised version is never edited; a change makes a new version. */
  async finalise(id: string, u: AuthUser) {
    const p = await this.find(id);
    const last = await this.versions.findOne({ where: { planId: id }, order: { version: 'DESC' } });
    const v = await this.versions.save(this.versions.create({
      planId: id, version: (last?.version ?? 0) + 1, data: normalisePlan(p.data, p.season) as any, finalisedAt: new Date(), finalisedById: u.id,
    }));
    await this.audit.record({ actorId: u.id, action: 'planner.finalise', entity: 'season_plan', entityId: id, metadata: { season: p.season, version: v.version, versionId: v.id } });
    return { id: v.id, planId: id, version: v.version, finalisedAt: v.finalisedAt };
  }

  private async findVersion(versionId: string) {
    const v = await this.versions.findOne({ where: { id: versionId }, relations: { plan: true } });
    if (!v) throw new NotFoundException('Plan version not found');
    return v;
  }

  async getVersion(versionId: string, u: AuthUser) {
    const v = await this.findVersion(versionId);
    const d = normalisePlan(v.data, v.plan.season);
    return { id: v.id, planId: v.planId, season: v.plan.season, version: v.version, finalisedAt: v.finalisedAt, appliedAt: v.appliedAt ?? null, applyReport: v.applyReport ?? null, data: this.forUser(d, u), sums: this.sumsFor(d, u), problems: applyProblems(d) };
  }

  /** The season plan PDF of a finalised version. The business plan is printed only for planner.budget. */
  async pdf(versionId: string, u: AuthUser): Promise<{ name: string; buffer: Buffer }> {
    const v = await this.findVersion(versionId);
    const d = normalisePlan(v.data, v.plan.season);
    const s = planSums(d, dubaiToday());
    const by = v.finalisedById ? await this.users.findOne({ where: { id: v.finalisedById } }) : null;
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    const done = new Promise<void>((res) => doc.on('end', () => res()));
    const h = (t: string) => { doc.moveDown(0.8).font('Helvetica-Bold').fontSize(12).fillColor('#111').text(t); doc.moveDown(0.2).font('Helvetica').fontSize(9.5).fillColor('#222'); };
    const line = (l: { label: string; text: string; warn?: boolean }) => doc.fillColor(l.warn ? '#b42318' : '#222').text(`${l.label}: ${l.text}`).fillColor('#222');
    const aed = (n: number) => 'AED ' + Math.round(n).toLocaleString('en-GB');

    doc.font('Helvetica-Bold').fontSize(16).text(`Season plan ${d.season}${d.seasonName ? ` (${d.seasonName})` : ''}`);
    doc.font('Helvetica').fontSize(9).fillColor('#555').text(`Version ${v.version}, finalised ${v.finalisedAt.toISOString().slice(0, 10)}${by ? ` by ${by.fullName}` : ''}. LaLiga Academy Abu Dhabi.`).fillColor('#222');
    h('Where the planning stands');
    doc.text(`Steps settled: ${s.steps.settled} of ${s.steps.of}. Route: ${s.summary.route}. Calendar: ${s.summary.calendar}. Venue: ${s.summary.venue}. Teams: ${s.summary.teams}. Content: ${s.summary.content}.`);
    for (const st of PLAN_STEPS) { const x = d.steps[st.key] || {}; doc.text(`${st.label} — ${x.st || 'Not started'}${x.who ? `, with ${x.who}` : ''}${x.due ? `, due ${x.due}` : ''}${x.note ? `. ${x.note}` : ''}`); }
    h('Calendar');
    const tw = termWeeks(d);
    TERM_NAMES.forEach((t, i) => { const a = (d.cal as any)[`t${i + 1}a`], b = (d.cal as any)[`t${i + 1}b`]; doc.text(`${t}: ${a || '—'} to ${b || '—'} · ${tw[i].length} training weeks`); });
    if (d.cal.trials) doc.text(`Open trials week: ${d.cal.trials}`);
    if (d.cal.ramA) doc.text(`Ramadan (expected): ${d.cal.ramA} to ${d.cal.ramB || '—'}`);
    for (const b of d.breaks.filter((x) => x.from)) doc.text(`${b.name || 'Break'}: ${b.from} to ${b.to}`);
    s.calendar.forEach(line);
    h('Venue plan');
    d.venue.forEach((x, i) => doc.text(`${x.from || '—'} to ${x.to || '—'} · ${x.pitch || '—'} · ${x.hours || ''} · ${x.space || ''} · ${x.ok || ''} (${s.venueWeeks[i]} weeks${s.venueCosts[i] ? `, ${num(x.hpw) || 15} h a week at AED ${num(x.rate)}: ${aed(s.venueCosts[i])}` : ''})${x.note ? ' · ' + x.note : ''}`));
    if (s.venueTotal) doc.text(`Venue plan total: ${aed(s.venueTotal)}`);
    s.venue.forEach(line);
    h('Team split');
    d.teams.filter((t) => t.name).forEach((t) => doc.text(`${t.name} · ${t.level || 'no level'} · ${t.coach || 'no coach'} · ${t.days || ''} ${t.slot || ''} · ${t.part || ''} · ${num(t.players) || 0} expected${num(t.max) ? ` of ${num(t.max)}` : ''}`));
    s.teams.forEach(line);
    h('Prices (VAT included)');
    doc.text('Term 1, Term 2, Term 3, Terms 1 & 2, Terms 2 & 3, Full season');
    d.rates.forEach((r, i) => s.prices[i] && doc.text(`${r.band || ''} (${num(r.n)} a week, day rate ${num(r.rate)}): ${s.prices[i]!.map((x) => x.toLocaleString('en-GB')).join(' · ')}`));
    if (has(u, 'planner.budget')) {
      const b = s.budget;
      h('Business plan');
      doc.text(`Athletes by package (${PACKAGE_NAMES.join(', ')}): ${b.byPackage.join(' / ')}, ${b.registered} in all. On the pitch: ${b.onThePitch.map((x, i) => `Term ${i + 1} ${x}`).join(', ')}${b.limit ? ` (limit ${b.limit})` : ''}.`);
      d.rates.forEach((r, i) => b.feesPerBand[i] && doc.text(`${r.band || ''}: ${[0, 1, 2, 3, 4, 5].map((j) => num((r as any)['a' + j])).join(' / ')} athletes, fees ${aed(b.feesPerBand[i])}`));
      d.disc.forEach((x, i) => b.discounts[i] && doc.text(`Discount · ${x.name}: ${num(x.share)}% of athletes at ${num(x.rate)}% on ${x.base || 'all fees'}, ${aed(b.discounts[i])}`));
      d.costs.forEach((c, i) => doc.text(`Cost · ${c.line}${c.note ? ` (${c.note})` : ''}: ${b.costRows[i] ? aed(b.costRows[i]) : 'blank'}`));
      d.revenue.forEach((c, i) => b.incomeRows[i] && doc.text(`Other income · ${c.line}: ${aed(b.incomeRows[i])}`));
      b.lines.forEach(line);
    }
    h('Content and marketing');
    d.content.filter((c) => c.item).forEach((c) => doc.text(`${c.item} · ${c.status || 'Not started'}${c.owner ? ` · ${c.owner}` : ''}${c.due ? ` · due ${c.due}` : ''}`));
    s.content.forEach(line);
    doc.end();
    await done;
    return { name: `season-plan-${d.season}-v${v.version}.pdf`, buffer: Buffer.concat(chunks) };
  }

  // ----------------------------------------------------------------- apply

  /**
   * Apply a finalised version: create, through the existing services, the season (not active)
   * with its three terms, the closures, Ramadan, the training-hours windows (system-bridge), the
   * teams with coach, days and slot, and the price list for that season. Safe to run again: what
   * is already there is reported and left alone. Nothing in the current season is changed.
   */
  async apply(versionId: string, confirm: string, u: AuthUser) {
    const v = await this.findVersion(versionId);
    const plan = v.plan;
    const d = normalisePlan(v.data, plan.season);
    const problems = applyProblems(d);
    if (problems.length) throw new BadRequestException(`This version can't be applied yet: ${problems.join(' ')}`);
    const name = String(d.seasonName).trim();
    if (confirm.trim() !== `APPLY ${name}`) throw new BadRequestException(`Type APPLY ${name} to confirm.`);
    const latest = await this.versions.findOne({ where: { planId: plan.id }, order: { version: 'DESC' } });
    if (latest && latest.version !== v.version) throw new BadRequestException(`Version ${latest.version} is newer: apply the latest finalised version.`);

    const created: string[] = [], existing: string[] = [], skipped: string[] = [];
    // 1. The season, never active, never one this plan didn't make.
    let season = await this.seasons.findOne({ where: { name } });
    if (season && season.id !== plan.appliedSeasonId) {
      throw new ForbiddenException(`A season called ${name} already exists and wasn't made from this plan. Pick another name; the planner never writes into an existing season.`);
    }
    if (season?.isActive) throw new ForbiddenException(`${name} is the active season: Apply changes nothing in the current season.`);
    if (!season) {
      season = await this.structure.createSeason({ name, startDate: d.cal.t1a, endDate: d.cal.t3b, isActive: false });
      created.push(`Season ${name} (not active)`);
      await this.plans.update(plan.id, { appliedSeasonId: season.id });
    } else existing.push(`Season ${name}`);

    // 2. Terms 1–3 with their training weeks.
    const tw = termWeeks(d);
    for (let i = 0; i < 3; i++) {
      const startDate = (d.cal as any)[`t${i + 1}a`], endDate = (d.cal as any)[`t${i + 1}b`];
      const have = await this.terms.findOne({ where: { seasonId: season.id, name: TERM_NAMES[i] } });
      if (have) { existing.push(`${TERM_NAMES[i]} (${have.startDate} to ${have.endDate})`); continue; }
      await this.structure.createTerm({ seasonId: season.id, name: TERM_NAMES[i], type: ProgramType.TERM, startDate, endDate, weeks: tw[i].length, isActive: true });
      created.push(`${TERM_NAMES[i]}: ${startDate} to ${endDate}, ${tw[i].length} weeks`);
    }

    // 3. Closures (the breaks) and Ramadan in the academy calendar.
    const event = async (kind: AcademyEventKind, title: string, startDate: string, endDate: string, noTraining: boolean, notes?: string) => {
      const have = await this.events.findOne({ where: { seasonId: season!.id, kind, title, startDate } });
      if (have) { existing.push(`${title} (${startDate})`); return; }
      await this.calendar.create({ seasonId: season!.id, kind, title, startDate, endDate, noTraining, notes: notes ?? null });
      created.push(`${title}: ${startDate} to ${endDate}`);
    };
    for (const b of d.breaks.filter((x) => x.from && x.to)) await event(AcademyEventKind.HOLIDAY, b.name || 'Break', b.from!, b.to!, true);
    if (d.cal.ramA && d.cal.ramB) await event(AcademyEventKind.EVENT, 'Ramadan — adjusted schedule', d.cal.ramA, d.cal.ramB, false, `From the season plan ${plan.season}, version ${v.version}`);

    // 4. Training-hours windows per term and for Ramadan (Settings → Training hours, via system-bridge).
    const windows = TERM_NAMES.map((t, i) => ({ label: t, from: (d.cal as any)[`t${i + 1}a`], to: (d.cal as any)[`t${i + 1}b`] }));
    if (d.cal.ramA && d.cal.ramB) windows.push({ label: 'Ramadan', from: d.cal.ramA, to: d.cal.ramB });
    const hours = await this.bridge.writeTrainingHours(season.id, windows);
    created.push(...hours.created); skipped.push(...hours.skipped);

    // 5. Teams with coach, days and slot.
    for (const t of d.teams.filter((x) => String(x.name || '').trim())) {
      const nm = String(t.name).trim();
      if (await this.teamRepo.findOne({ where: { seasonId: season.id, name: nm } })) { existing.push(`Team ${nm}`); continue; }
      const lv = levelOf(t.level);
      const coachOk = t.coachId ? (await this.ds.query(`SELECT 1 FROM coaches WHERE id = $1`, [t.coachId])).length > 0 : false;
      await this.teams.create({
        name: nm, seasonId: season.id, level: lv.level as any, squad: lv.squad as any, ageCodes: t.ageCodes ?? [], ageGroupId: t.ageGroupId ?? undefined,
        locationId: t.locationId ?? undefined, headCoachId: coachOk ? t.coachId! : undefined, capacity: num(t.max) || 20,
        trainingDays: weekdaysOf(t.days) as any, startTime: t.start ?? null, endTime: t.end ?? null, girlsOnly: !!t.girlsOnly, isActive: true,
      });
      created.push(`Team ${nm}${coachOk ? '' : t.coach ? ` (coach "${t.coach}" not matched to a coach account: set it in Teams)` : ' (no coach yet)'}`);
    }

    // 6. The price list for the season, from the day rates and the plan's own calendar.
    const wk = tw.map((x) => x.length) as [number, number, number];
    for (const r of d.rates.filter((x) => num(x.rate) && num(x.n))) {
      const pr = packagePrices(num(r.rate), num(r.n), wk, d.f);
      const prices = Object.fromEntries(PACKAGE_ORDER.map((k, i) => [k, pr[i]]).filter(([, x]) => Number(x) > 0));
      for (const category of bandCategories(r)) {
        const have = await this.priceRows.findOne({ where: { seasonId: season.id, sessionsPerWeek: num(r.n), category } });
        if (have) { existing.push(`Price ${category}, ${num(r.n)} a week`); continue; }
        await this.priceRows.save(this.priceRows.create({ seasonId: season.id, sessionsPerWeek: num(r.n), category, sessionRate: num(r.rate).toFixed(2), prices, isActive: true }));
        created.push(`Price ${category}, ${num(r.n)} a week: ${pr.join(' / ')}`);
      }
    }

    const report = { seasonId: season.id, season: name, version: v.version, at: new Date().toISOString(), created, existing, skipped };
    await this.versions.update(v.id, { appliedAt: new Date(), appliedById: u.id, applyReport: report as any });
    await this.audit.record({ actorId: u.id, action: 'planner.apply', entity: 'season_plan', entityId: plan.id, metadata: { season: plan.season, version: v.version, versionId: v.id, seasonId: season.id, created: created.length, existing: existing.length, skipped: skipped.length } });
    return report;
  }
}
