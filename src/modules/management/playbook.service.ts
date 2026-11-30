import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { Brackets, DataSource, Repository } from 'typeorm';
import { MgmtPlaybookEntry, TermPackage } from '../../database/entities';
import type { AuthUser } from '../../common/decorators/current-user.decorator';
import { seesMoney } from '../../common/money-visibility';
import { dubaiToday } from '../../common/dubai-date';
import { PricingService } from '../finance/pricing.service';
import { ProrationService } from '../finance/proration.service';
import { PACKAGE_LABEL, PACKAGES } from '../finance/pricing';
import { ManagementBridge } from './system-bridge';
import { cutoffText, liveTokens, LiveValues, longDate, renderLive } from './live-text';

const has = (u: AuthUser, p: string) => u.permissions.includes('*') || u.permissions.includes(p);
const aed = (n: number) => `AED ${n.toLocaleString('en-GB', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * The Playbook (brief section 6): reference content edited by management and read by role.
 * Maureen (General Admin) has playbook.view from day one, so the call guide, its live answers
 * and the two quote calculators work for her without any other Management permission.
 */
@Injectable()
export class ManagementPlaybookService {
  constructor(
    @InjectRepository(MgmtPlaybookEntry) private readonly entries: Repository<MgmtPlaybookEntry>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly pricing: PricingService,
    private readonly proration: ProrationService,
    private readonly bridge: ManagementBridge,
  ) {}

  /** Entries the user may read: those for their role, or for everyone. */
  async list(q: { section?: string; topic?: string; search?: string; includeInactive?: boolean }, u: AuthUser) {
    const edits = has(u, 'playbook.edit');
    const qb = this.entries.createQueryBuilder('e');
    if (!(edits && q.includeInactive)) qb.andWhere('e.isActive = true');
    if (!edits) qb.andWhere(`(cardinality(e.audience) = 0 OR :role = ANY(e.audience))`, { role: u.role || '' });
    if (q.section) qb.andWhere('e.section = :sec', { sec: q.section });
    if (q.topic) qb.andWhere('e.topic = :topic', { topic: q.topic });
    if (q.search) {
      const s = `%${q.search.trim()}%`;
      qb.andWhere(new Brackets((b) => b.where('e.question ILIKE :s', { s }).orWhere('e.say ILIKE :s', { s }).orWhere('e.know ILIKE :s', { s }).orWhere('e.topic ILIKE :s', { s })));
    }
    qb.orderBy(`CASE e.section WHEN 'CALL_GUIDE' THEN 0 WHEN 'POLICY' THEN 1 WHEN 'RULING' THEN 2 WHEN 'HOW_TO' THEN 3 ELSE 4 END`, 'ASC')
      .addOrderBy('e.sortOrder', 'ASC').addOrderBy('e.createdAt', 'ASC');
    const rows = await qb.getMany();
    const live = await this.liveValues(u);
    return {
      entries: rows.map((e) => ({
        id: e.id, section: e.section, topic: e.topic, question: e.question,
        say: renderLive(e.say, live), sayText: edits ? e.say ?? null : undefined, live: liveTokens(e.say),
        know: e.know ?? null, audience: e.audience, source: e.source ?? null, sourceDate: e.sourceDate ?? null,
        sortOrder: e.sortOrder, isActive: e.isActive, decisionId: e.decisionId ?? null, updatedAt: e.updatedAt,
      })),
      topics: [...new Set(rows.map((e) => e.topic))],
      calculators: { lateJoiner: seesMoney(u), instalments: seesMoney(u) },
    };
  }

  /** The values live tokens are filled with, worked out from the system now. */
  async liveValues(u: AuthUser | null): Promise<LiveValues> {
    const today = dubaiToday();
    const money = !u || seesMoney(u);
    const [season] = await this.ds.query(`SELECT id FROM seasons WHERE "isActive" ORDER BY "startDate" DESC NULLS LAST LIMIT 1`);
    const terms: any[] = await this.ds.query(
      `SELECT t.name, t."startDate"::text AS "startDate" FROM terms t JOIN seasons s ON s.id = t."seasonId"
       WHERE t.type = 'TERM' AND t."isActive" AND t."startDate" > $1 AND (s."isActive" OR s."startDate" > $1)
       ORDER BY t."startDate" LIMIT 4`, [today]);
    const tw = await this.bridge.trainingWindow(today);
    const policies = await this.entries.find({ where: { section: 'POLICY', isActive: true } });
    const policy = new Map(policies.filter((p) => p.hubKey?.startsWith('policy:')).map((p) => [p.hubKey!.slice(7), p.say ?? '']));

    let saving23: string | null = null;
    let prices: Awaited<ReturnType<PricingService['priceList']>> | null = null;
    if (season && money) {
      try { prices = await this.pricing.priceList(season.id); } catch { prices = null; }
      const pcts = (prices?.tiers ?? []).flatMap((t) => t.rows).filter((r) => r.isActive && r.prices.T2 && r.prices.T3 && r.prices.T2_3)
        .map((r) => ({ r, pct: Math.round((1 - r.prices.T2_3! / (r.prices.T2! + r.prices.T3!)) * 1000) / 10 }));
      if (pcts.length) {
        const lo = Math.min(...pcts.map((x) => x.pct)), hi = Math.max(...pcts.map((x) => x.pct));
        const ex = pcts.find((x) => x.r.category === 'U10') || pcts[0];
        saving23 = `Yes. Booking Terms 2 & 3 together saves ${lo === hi ? `${lo}%` : `between ${lo}% and ${hi}%`} on booking Term 2 and Term 3 separately`
          + ` (for example ${ex.r.category}: ${aed(ex.r.prices.T2_3!)} instead of ${aed(ex.r.prices.T2! + ex.r.prices.T3!)}).`;
      }
    }
    return {
      trainingNow: tw.now ? `Training is from ${tw.now}.${tw.next ? ' ' + tw.next + '.' : ''}` : null,
      nextTerm: terms[0] ? `${terms[0].name} starts on ${longDate(terms[0].startDate)}.` : null,
      cutoffs: cutoffText(terms, today),
      saving23: money ? saving23 : '[the office gives prices]',
      price: (cat, n, pkg) => {
        if (!money) return '[the office gives prices]';
        const row = (prices?.tiers ?? []).find((t) => t.sessionsPerWeek === n)?.rows.find((r) => r.category === cat && r.isActive);
        const v = row?.prices?.[pkg as TermPackage];
        return v ? aed(v) : null;
      },
      policy: (k) => policy.get(k) ?? null,
    };
  }

  async create(dto: Partial<MgmtPlaybookEntry>, actorId: string) {
    return this.entries.save(this.entries.create({ ...dto, audience: dto.audience ?? [], updatedById: actorId }));
  }

  async update(id: string, dto: Partial<MgmtPlaybookEntry>, actorId: string) {
    const e = await this.entries.findOne({ where: { id } });
    if (!e) throw new NotFoundException('Playbook entry not found');
    // The refund policy is the website's wording, word for word: it is replaced from a new
    // export, never reworded here.
    if (e.section === 'POLICY' && dto.say !== undefined && dto.say !== e.say) {
      throw new BadRequestException('The refund policy is quoted word for word from the website Terms. Change the website first, then load the new wording.');
    }
    await this.entries.update(id, { ...dto, updatedById: actorId });
    return this.entries.findOne({ where: { id } });
  }

  async remove(id: string) {
    const e = await this.entries.findOne({ where: { id } });
    if (!e) throw new NotFoundException('Playbook entry not found');
    if (e.section === 'POLICY') throw new BadRequestException('The refund policy paragraphs stay; hide one by switching it off instead.');
    await this.entries.delete(id);
    return { id, deleted: true };
  }

  // ------------------------------------------------------------ calculators

  /**
   * Late-joiner quote: the price-list price for the option, prorated from the start date by the
   * same service and the same rounding the invoice uses (ratio × VAT-inclusive price, to the fil).
   */
  async lateJoinerQuote(q: { category?: string; girlsOnly?: boolean; sessionsPerWeek: number; package: TermPackage; startDate: string; teamId?: string }) {
    const [season] = await this.ds.query(`SELECT id, name FROM seasons WHERE "isActive" ORDER BY "startDate" DESC NULLS LAST LIMIT 1`);
    if (!season) throw new BadRequestException('There is no active season.');
    if (!PACKAGES.includes(q.package)) throw new BadRequestException('Pick a term option.');
    const price = await this.pricing.resolve({ seasonId: season.id, package: q.package, sessionsPerWeek: q.sessionsPerWeek, category: q.category, girlsOnly: q.girlsOnly });
    if (!('ok' in price) || price.ok !== true) return { ok: false, reason: (price as any).reason };
    const terms = await this.pricing.packageTerms(season.id, q.package);
    let team: any = null;
    if (q.teamId) [team] = await this.ds.query(`SELECT id, "trainingDays" FROM teams WHERE id = $1`, [q.teamId]);
    if (team && typeof team.trainingDays === 'string') team.trainingDays = team.trainingDays.replace(/[{}]/g, '').split(',').filter(Boolean);
    const pr = await this.proration.forPurchase(terms, team, q.startDate, q.sessionsPerWeek);
    const amount = pr ? r2(price.inclVat * pr.ratio) : price.inclVat;
    return {
      ok: true, season: season.name, option: PACKAGE_LABEL[q.package], category: price.category, sessionsPerWeek: q.sessionsPerWeek,
      fullPrice: price.inclVat, amount, prorated: !!pr,
      sessionsLeft: pr?.sessionsLeft ?? null, sessionsTotal: pr?.sessionsTotal ?? null, basis: pr?.basis ?? null,
      terms: price.terms,
      note: pr ? `${pr.sessionsLeft} of ${pr.sessionsTotal} sessions left from ${q.startDate}. Quote only: the invoice works it out again when the child is registered.`
        : 'Starts on or before the first day: full price.',
    };
  }

  /** Instalment quote: the system's own instalment policy (see system-bridge.ts). */
  async instalmentQuote(q: { total: number; startDate?: string; count?: number }) {
    return this.bridge.instalmentQuote(q);
  }
}
