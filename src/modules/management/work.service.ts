import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import {
  AcademyEvent, AcademyEventKind, MgmtDecision, MgmtPlaybookEntry, MgmtTask, User,
} from '../../database/entities';
import type { AuthUser } from '../../common/decorators/current-user.decorator';
import { dubaiToday } from '../../common/dubai-date';
import { AcademyCalendarService } from '../academy-calendar/academy-calendar.service';

const has = (u: AuthUser, p: string) => u.permissions.includes('*') || u.permissions.includes(p);
/** Management can see and edit every task; anyone else with management.view sees the ones they own. */
export const editsAll = (u: AuthUser) => has(u, 'management.edit');

export interface TaskQuery { ownerId?: string; urgency?: string; status?: 'OPEN' | 'DONE' | 'ALL'; workstream?: string; search?: string; due?: 'overdue' | 'week' }

/** Tasks, decisions and management reminders (brief section 2). */
@Injectable()
export class ManagementWorkService {
  constructor(
    @InjectRepository(MgmtTask) private readonly tasks: Repository<MgmtTask>,
    @InjectRepository(MgmtDecision) private readonly decisions: Repository<MgmtDecision>,
    @InjectRepository(MgmtPlaybookEntry) private readonly playbook: Repository<MgmtPlaybookEntry>,
    @InjectRepository(AcademyEvent) private readonly events: Repository<AcademyEvent>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly calendar: AcademyCalendarService,
  ) {}

  // ------------------------------------------------------------------ tasks

  async listTasks(q: TaskQuery, u: AuthUser) {
    const qb = this.tasks.createQueryBuilder('t').leftJoinAndSelect('t.owner', 'o');
    if (!editsAll(u)) qb.andWhere('t.ownerId = :me', { me: u.id });
    else if (q.ownerId === 'none') qb.andWhere('t.ownerId IS NULL');
    else if (q.ownerId) qb.andWhere('t.ownerId = :oid', { oid: q.ownerId });
    if (q.urgency) qb.andWhere('t.urgency = :urg', { urg: q.urgency });
    if (q.workstream) qb.andWhere('t.workstream = :ws', { ws: q.workstream });
    const status = q.status ?? 'OPEN';
    if (status !== 'ALL') qb.andWhere('t.status = :st', { st: status });
    const today = dubaiToday();
    if (q.due === 'overdue') qb.andWhere('t.dueDate < :today', { today });
    if (q.due === 'week') qb.andWhere('t.dueDate BETWEEN :today AND (:today::date + 7)', { today });
    if (q.search) {
      const s = `%${q.search.trim()}%`;
      qb.andWhere(new Brackets((b) => b.where('t.title ILIKE :s', { s }).orWhere('t.detail ILIKE :s', { s }).orWhere('t.party ILIKE :s', { s })));
    }
    qb.orderBy(`CASE t.urgency WHEN 'NOW' THEN 0 WHEN 'SOON' THEN 1 WHEN 'TERM' THEN 2 WHEN 'RECURRING' THEN 3 ELSE 4 END`, 'ASC')
      .addOrderBy('t.dueDate', 'ASC', 'NULLS LAST').addOrderBy('t.createdAt', 'ASC');
    const rows = await qb.getMany();
    return rows.map((t) => this.taskView(t, today));
  }

  taskView(t: MgmtTask, today = dubaiToday()) {
    return {
      id: t.id, title: t.title, detail: t.detail ?? null, urgency: t.urgency, dueDate: t.dueDate ?? null, workstream: t.workstream ?? null,
      party: t.party ?? null, source: t.source ?? null, status: t.status, doneAt: t.doneAt ?? null,
      ownerId: t.ownerId ?? null, owner: t.owner ? t.owner.fullName : (t.ownerName ?? null),
      overdue: t.status === 'OPEN' && !!t.dueDate && t.dueDate < today,
    };
  }

  private async findTask(id: string, u: AuthUser) {
    const t = await this.tasks.findOne({ where: { id }, relations: { owner: true } });
    if (!t) throw new NotFoundException('Task not found');
    if (!editsAll(u) && t.ownerId !== u.id) throw new ForbiddenException('You can only change your own tasks.');
    return t;
  }

  private async checkOwner(ownerId?: string | null) {
    if (!ownerId) return;
    if (!(await this.users.findOne({ where: { id: ownerId } }))) throw new BadRequestException('The owner must be a staff user.');
  }

  async createTask(dto: Partial<MgmtTask>, u: AuthUser) {
    if (!editsAll(u)) dto.ownerId = u.id;      // someone without management.edit adds tasks for themselves
    await this.checkOwner(dto.ownerId);
    const t = await this.tasks.save(this.tasks.create({ ...dto, status: 'OPEN', createdById: u.id }));
    return this.taskView((await this.tasks.findOne({ where: { id: t.id }, relations: { owner: true } }))!);
  }

  async updateTask(id: string, dto: Partial<MgmtTask>, u: AuthUser) {
    const t = await this.findTask(id, u);
    if (!editsAll(u)) delete dto.ownerId;      // only management hands a task to someone else
    if (dto.ownerId !== undefined) { await this.checkOwner(dto.ownerId); if (dto.ownerId) dto.ownerName = null; }
    await this.tasks.update(t.id, dto);
    return this.taskView((await this.tasks.findOne({ where: { id }, relations: { owner: true } }))!);
  }

  async setTaskDone(id: string, done: boolean, u: AuthUser) {
    const t = await this.findTask(id, u);
    await this.tasks.update(t.id, done ? { status: 'DONE', doneAt: new Date(), doneById: u.id } : { status: 'OPEN', doneAt: null, doneById: null });
    return this.taskView((await this.tasks.findOne({ where: { id }, relations: { owner: true } }))!);
  }

  async removeTask(id: string, u: AuthUser) {
    const t = await this.findTask(id, u);
    await this.tasks.delete(t.id);
    return { id, deleted: true };
  }

  /** Staff users a task can be given to. */
  async owners() {
    const rows = await this.users.find({ where: { isActive: true } as any, order: { fullName: 'ASC' } });
    return rows.map((r) => ({ id: r.id, name: r.fullName }));
  }

  // -------------------------------------------------------------- decisions

  async listDecisions(q: { status?: 'OPEN' | 'ANSWERED' | 'ALL'; kind?: string; workstream?: string; search?: string }) {
    const qb = this.decisions.createQueryBuilder('d');
    const status = q.status ?? 'OPEN';
    if (status !== 'ALL') qb.andWhere('d.status = :st', { st: status });
    if (q.kind) qb.andWhere('d.kind = :k', { k: q.kind });
    if (q.workstream) qb.andWhere('d.workstream = :ws', { ws: q.workstream });
    if (q.search) {
      const s = `%${q.search.trim()}%`;
      qb.andWhere(new Brackets((b) => b.where('d.question ILIKE :s', { s }).orWhere('d.context ILIKE :s', { s }).orWhere('d.answer ILIKE :s', { s })));
    }
    qb.orderBy('d.status', 'DESC').addOrderBy('d.answeredAt', 'DESC', 'NULLS FIRST').addOrderBy('d.createdAt', 'ASC');
    return qb.getMany();
  }

  async createDecision(dto: Partial<MgmtDecision>, u: AuthUser) {
    return this.decisions.save(this.decisions.create({ ...dto, status: 'OPEN', createdById: u.id }));
  }

  async updateDecision(id: string, dto: Partial<MgmtDecision>) {
    const d = await this.decisions.findOne({ where: { id } });
    if (!d) throw new NotFoundException('Decision not found');
    await this.decisions.update(id, dto);
    return this.decisions.findOne({ where: { id } });
  }

  /**
   * Record the answer. An answered ruling becomes a Playbook entry (section RULING), marked as a
   * ruling with who answered and when; answering it again updates that entry.
   */
  async answerDecision(id: string, dto: { answer: string; toPlaybook?: boolean; topic?: string }, u: AuthUser) {
    const d = await this.decisions.findOne({ where: { id } });
    if (!d) throw new NotFoundException('Decision not found');
    const me = await this.users.findOne({ where: { id: u.id } });
    const now = new Date();
    await this.decisions.update(id, { answer: dto.answer, status: 'ANSWERED', answeredAt: now, answeredById: u.id });
    const toPlaybook = dto.toPlaybook ?? d.kind === 'RULING';
    if (toPlaybook) {
      const fields = {
        section: 'RULING' as const, topic: dto.topic || 'Rulings', question: d.question, say: dto.answer, know: d.context ?? null,
        source: `Ruling by ${me?.fullName ?? 'management'}`, sourceDate: dubaiToday(now), decisionId: d.id, updatedById: u.id,
      };
      if (d.playbookEntryId && (await this.playbook.findOne({ where: { id: d.playbookEntryId } }))) {
        await this.playbook.update(d.playbookEntryId, fields);
      } else {
        const e = await this.playbook.save(this.playbook.create({ ...fields, audience: [], sortOrder: 0, isActive: true }));
        await this.decisions.update(id, { playbookEntryId: e.id });
      }
    }
    return this.decisions.findOne({ where: { id } });
  }

  async reopenDecision(id: string) {
    const d = await this.decisions.findOne({ where: { id } });
    if (!d) throw new NotFoundException('Decision not found');
    await this.decisions.update(id, { status: 'OPEN' });
    return this.decisions.findOne({ where: { id } });
  }

  // -------------------------------------------------------------- reminders

  /**
   * Key dates (kind MANAGEMENT) and the Ministry school calendar (kind SCHOOL): both live in academy_events,
   * so there is one calendar, and neither is ever a closure.
   */
  async listReminders(q: { from?: string; to?: string; kind?: 'MANAGEMENT' | 'SCHOOL' }) {
    return this.calendar.list({ kind: (q.kind ?? 'MANAGEMENT') as AcademyEventKind, from: q.from, to: q.to });
  }

  async createReminder(dto: { title: string; startDate: string; endDate?: string; notes?: string; concerns?: string; repeatRule?: string; important?: boolean; kind?: 'MANAGEMENT' | 'SCHOOL' }) {
    const kind = (dto.kind ?? 'MANAGEMENT') as AcademyEventKind;
    return this.calendar.create({ ...dto, kind, noTraining: false, important: kind === AcademyEventKind.MANAGEMENT ? !!dto.important : false });
  }

  async updateReminder(id: string, dto: Partial<AcademyEvent>) {
    await this.reminder(id);
    delete (dto as any).kind; delete (dto as any).noTraining;
    return this.calendar.update(id, dto);
  }

  async removeReminder(id: string) {
    await this.reminder(id);
    return this.calendar.remove(id);
  }

  private async reminder(id: string) {
    const e = await this.events.findOne({ where: { id } });
    if (!e || (e.kind !== AcademyEventKind.MANAGEMENT && e.kind !== AcademyEventKind.SCHOOL)) throw new NotFoundException('Key date not found (other calendar entries are changed on the academy calendar).');
    return e;
  }
}
