import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AcademyEvent, MgmtDecision, MgmtSeasonPlan } from '../../database/entities';
import type { AuthUser } from '../../common/decorators/current-user.decorator';
import { seesMoney } from '../../common/money-visibility';
import { dubaiDatePlus, dubaiToday } from '../../common/dubai-date';
import { SessionsService } from '../scheduling/sessions.service';
import { AttendanceService } from '../scheduling/attendance.service';
import { LeadsService } from '../registration/leads.service';
import { TeamsService } from '../teams/teams.service';
import { PaymentRemindersService } from '../notifications/payment-reminders.service';
import { InventoryService } from '../inventory/inventory.service';
import { CompetitionsService } from '../competitions/competitions.service';
import { ManagementBridge } from './system-bridge';
import { ManagementWorkService, editsAll } from './work.service';
import { ManagementPayablesService } from './payables.service';
import { normalisePlan, planSums } from './planner';
import { seasonPosition } from './live-text';
import { COMING_DAYS, ChartEvent, buildChart, comingUp } from './season-chart';

const has = (u: AuthUser, p: string) => u.permissions.includes('*') || u.permissions.includes(p);
const r2 = (n: number) => Math.round(n * 100) / 100;
/** The Abu Dhabi clock time of a stored timestamp, "17:00". */
const dubaiTime = (d: Date | string) => new Date(new Date(d).getTime() + 4 * 3600000).toISOString().slice(11, 16);

/**
 * Today (brief section 1): the manager's action list. Each line names the screen that owns it
 * (`link`) so the page opens that screen; nothing here is a second copy of a figure. Blocks a
 * user's role can't see (money, payables, the planner) are left out, not shown empty.
 */
@Injectable()
export class ManagementTodayService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(MgmtDecision) private readonly decisions: Repository<MgmtDecision>,
    @InjectRepository(MgmtSeasonPlan) private readonly plans: Repository<MgmtSeasonPlan>,
    @InjectRepository(AcademyEvent) private readonly events: Repository<AcademyEvent>,
    private readonly sessions: SessionsService,
    private readonly attendance: AttendanceService,
    private readonly leads: LeadsService,
    private readonly teams: TeamsService,
    private readonly reminders: PaymentRemindersService,
    private readonly inventory: InventoryService,
    private readonly competitions: CompetitionsService,
    private readonly bridge: ManagementBridge,
    private readonly work: ManagementWorkService,
    private readonly payables: ManagementPayablesService,
  ) {}

  /** Academy calendar entries around the season, for the chart, the school-calendar table and Coming up. */
  private async seasonChart(terms: any[], today: string, management: boolean) {
    const first = terms[0]?.startDate ?? today, last = terms[terms.length - 1]?.endDate ?? dubaiDatePlus(270);
    const rows = await this.events.createQueryBuilder('e')
      .where('e.endDate >= :a AND e.startDate <= :b', { a: dubaiDatePlus(-60, new Date(first + 'T12:00:00Z')), b: dubaiDatePlus(60, new Date(last + 'T12:00:00Z')) })
      .andWhere(management ? '1=1' : `e.kind <> 'MANAGEMENT'`)
      .orderBy('e.startDate', 'ASC').getMany();
    const events: ChartEvent[] = rows.map((e) => ({
      id: e.id, kind: e.kind, title: e.title, startDate: e.startDate, endDate: e.endDate, noTraining: e.noTraining,
      important: e.important, concerns: e.concerns ?? null, notes: e.notes ?? null,
    }));
    return { events, chart: buildChart(terms, events, today), school: events.filter((e) => e.kind === 'SCHOOL') };
  }

  async today(u: AuthUser, now = new Date()) {
    const today = dubaiToday(now), yesterday = dubaiDatePlus(-1, now);
    const money = seesMoney(u);
    const [season] = await this.ds.query(`SELECT id, name FROM seasons WHERE "isActive" ORDER BY "startDate" DESC NULLS LAST LIMIT 1`);
    const terms: any[] = season ? await this.ds.query(
      `SELECT name, "startDate"::text AS "startDate", "endDate"::text AS "endDate", weeks FROM terms
       WHERE "seasonId" = $1 AND type = 'TERM' AND "isActive" ORDER BY "startDate"`, [season.id]) : [];

    // Where the season is.
    const pos = seasonPosition(terms, today);
    const tw = await this.bridge.trainingWindow(today);

    // Happening today: sessions by slot with coach; registers not taken; trials; competitions.
    const dayStart = new Date(`${today}T00:00:00+04:00`), dayEnd = new Date(`${today}T23:59:59+04:00`);
    const sess = has(u, 'session.view') ? await this.sessions.list({ from: dayStart.toISOString(), to: dayEnd.toISOString() }) : [];
    const sessionRows = sess.filter((s: any) => !s.isCancelled).map((s: any) => ({
      id: s.id, time: `${dubaiTime(s.startsAt)}–${dubaiTime(s.endsAt)}`, team: s.team?.name ?? s.title ?? s.type,
      coach: s.coach?.user?.fullName ?? null, type: s.type,
    }));
    const slots = [...new Set(sessionRows.map((s) => s.time))].sort().map((time) => ({ time, sessions: sessionRows.filter((s) => s.time === time) }));
    const unsubmitted = has(u, 'attendance.view') ? await this.attendance.unsubmitted(2) : [];
    const trialsToday = has(u, 'lead.view') ? (await this.leads.list({ status: 'TRIAL_BOOKED' as any, trialFrom: today, trialTo: today, limit: 100 })).data : [];
    const comps = has(u, 'competition.view')
      ? (await this.ds.query(`SELECT id, name, "startDate"::text AS "startDate", "endDate"::text AS "endDate" FROM competitions
           WHERE status <> 'CANCELLED' AND "startDate" <= $1 AND COALESCE("endDate", "startDate") >= $1 ORDER BY "startDate"`, [today])) : [];

    // Needs doing.
    const myTasks = await this.work.listTasks({ status: 'OPEN' }, u);
    const tasksDue = myTasks.filter((t) => t.dueDate && t.dueDate <= today);
    const decisionsWaiting = editsAll(u) ? await this.decisions.count({ where: { status: 'OPEN' } }) : null;
    const followUps = has(u, 'lead.view')
      ? (await this.leads.list({ status: 'TRIAL_ATTENDED' as any, trialTo: yesterday, limit: 100 })).data : [];
    const fullTeams: any[] = [];
    if (has(u, 'team.view') && season) {
      for (const t of (await this.teams.list()).filter((x) => x.seasonId === season.id)) {
        const r = await this.teams.roster(t.id);
        if (r.count >= r.capacity) fullTeams.push({ id: t.id, name: t.name, count: r.count, capacity: r.capacity });
      }
    }

    // Money.
    let moneyBlock: any = null;
    if (money) {
      const overdue = await this.reminders.list({ show: 'overdue' });
      const withPlan = overdue.data.filter((r: any) => r.hasPlan), plain = overdue.data.filter((r: any) => !r.hasPlan);
      const toInvoice: any[] = [];
      if (has(u, 'competition.view')) {
        for (const c of await this.competitions.list({ status: 'PLANNED' })) {
          if (c.feeAmount == null) continue;
          const d: any = await this.competitions.get(c.id, true);
          const confirmed = d.squads.flatMap((s: any) => s.players).filter((e: any) => e.status === 'CONFIRMED' && !e.archived);
          const notInvoiced = confirmed.filter((e: any) => !e.invoice || e.invoice.status === 'CANCELLED').length;
          const unpaid = confirmed.filter((e: any) => e.invoice && !['PAID', 'CANCELLED'].includes(e.invoice.status)).length;
          if (notInvoiced || unpaid) toInvoice.push({ id: c.id, name: c.name, notInvoiced, unpaid });
        }
      }
      moneyBlock = {
        instalmentsOverdue: { count: withPlan.length, amount: r2(withPlan.reduce((a: number, r: any) => a + r.dueNow, 0)) },
        invoicesOverdue: { count: plain.length, amount: r2(plain.reduce((a: number, r: any) => a + r.dueNow, 0)) },
        competitions: toInvoice,
      };
    }
    const payablesDue = has(u, 'payable.view') ? (await this.payables.listPayables({ due: 'next14' })) : null;
    const payablesOverdue = has(u, 'payable.view') ? (await this.payables.listPayables({ due: 'overdue' })) : null;

    // Gaps.
    const monday = dubaiDatePlus(-((new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7), now);
    const coachGaps = has(u, 'attendance.view') ? await this.bridge.coachDaysUnmarked(monday, today) : null;
    const stock = has(u, 'inventory.view') ? (await this.inventory.list({})).items.filter((i: any) => i.status !== 'OK')
      .map((i: any) => ({ id: i.id, sku: i.sku, name: i.name, size: i.size, stock: i.currentStock, status: i.status })) : [];

    // The season chart and the school calendar, and Coming up: only the dates that matter.
    const chart = await this.seasonChart(terms, today, has(u, 'management.view'));
    const comps45 = has(u, 'competition.view')
      ? await this.ds.query(`SELECT id, name, "startDate"::text AS "startDate", COALESCE("endDate", "startDate")::text AS "endDate" FROM competitions
           WHERE status <> 'CANCELLED' AND "startDate" BETWEEN $1 AND $2 ORDER BY "startDate"`, [today, dubaiDatePlus(COMING_DAYS, now)]) : [];
    const coming = comingUp(today, dubaiDatePlus(COMING_DAYS, now), terms, chart.events, comps45);

    // Planner: the next planning step of the open plan.
    let planner: any = null;
    if (has(u, 'planner.view')) {
      const open = await this.plans.createQueryBuilder('p').where('p.appliedSeasonId IS NULL').orderBy('p.season', 'ASC').getOne();
      if (open) {
        const s = planSums(normalisePlan(open.data, open.season), today);
        planner = { id: open.id, season: open.season, settled: s.steps.settled, of: s.steps.of, next: s.steps.next };
      }
    }

    return {
      today, generatedAt: now.toISOString(),
      season: season ? { id: season.id, name: season.name, ...pos, training: tw } : null,
      happening: {
        slots, sessions: sessionRows.length,
        registersOpen: unsubmitted.map((x: any) => ({ sessionId: x.sessionId, team: x.team, at: x.startsAt, marked: x.marked, roster: x.roster })),
        trials: trialsToday.map((l: any) => ({ id: l.id, child: l.playerName, parent: l.guardianName, team: l.trialTeamName ?? null, at: l.trialDate })),
        competitions: comps,
      },
      needs: {
        tasks: tasksDue, tasksOpen: myTasks.length, decisionsWaiting,
        followUps: followUps.map((l: any) => ({ id: l.id, child: l.playerName, parent: l.guardianName, trialDate: l.trialDate })),
        fullTeams,
      },
      money: moneyBlock,
      payables: payablesDue ? {
        next14: { count: payablesDue.data.length, amount: payablesDue.totals.owed, rows: payablesDue.data.slice(0, 8) },
        overdue: { count: payablesOverdue!.data.length, amount: payablesOverdue!.totals.owed },
        awaitingApproval: payablesDue.totals.awaitingApproval,
      } : null,
      gaps: { coaches: coachGaps, stock },
      coming,
      chart: chart.chart,
      schoolDates: chart.school,
      planner,
    };
  }
}
