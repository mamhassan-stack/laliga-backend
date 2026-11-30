import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { MgmtPayable, MgmtSupplier, PayableStatus } from '../../database/entities';
import { dubaiDatePlus, dubaiToday } from '../../common/dubai-date';

const r2 = (n: number) => Math.round(n * 100) / 100;
/** Statuses that still have to be paid (or approved and then paid). */
export const OWED: PayableStatus[] = ['QUOTED', 'AWAITING_APPROVAL', 'APPROVED', 'OUTSTANDING'];
const MAX_PDF = 3 * 1024 * 1024;

/**
 * Suppliers and payables (brief section 4): money the academy owes to the venue, the kit
 * supplier, leagues and so on. Nothing here touches customer invoices or the revenue figures.
 */
@Injectable()
export class ManagementPayablesService {
  constructor(
    @InjectRepository(MgmtSupplier) private readonly suppliers: Repository<MgmtSupplier>,
    @InjectRepository(MgmtPayable) private readonly payables: Repository<MgmtPayable>,
  ) {}

  // -------------------------------------------------------------- suppliers

  async listSuppliers(q: { group?: string; search?: string; includeInactive?: boolean }) {
    const qb = this.suppliers.createQueryBuilder('s').orderBy('s.name', 'ASC');
    if (!q.includeInactive) qb.andWhere('s.isActive = true');
    if (q.group) qb.andWhere('s.group = :g', { g: q.group });
    if (q.search) {
      const s = `%${q.search.trim()}%`;
      qb.andWhere(new Brackets((b) => b.where('s.name ILIKE :s', { s }).orWhere('s.supplies ILIKE :s', { s }).orWhere('s.contacts::text ILIKE :s', { s })));
    }
    const rows = await qb.getMany();
    const sums: any[] = rows.length ? await this.payables.manager.query(
      `SELECT "supplierId", count(*) FILTER (WHERE status = ANY($1))::int AS open, COALESCE(sum(amount) FILTER (WHERE status = ANY($1)), 0)::float AS owed
       FROM mgmt_payables WHERE "supplierId" = ANY($2) GROUP BY "supplierId"`, [OWED, rows.map((r) => r.id)]) : [];
    return rows.map((s) => {
      const x = sums.find((y) => y.supplierId === s.id);
      return { ...s, openPayables: x?.open ?? 0, owed: r2(x?.owed ?? 0) };
    });
  }

  async createSupplier(dto: Partial<MgmtSupplier>) {
    if (await this.suppliers.findOne({ where: { name: dto.name! } })) throw new BadRequestException('A supplier with this name already exists.');
    return this.suppliers.save(this.suppliers.create({ ...dto, contacts: dto.contacts ?? [] }));
  }

  async updateSupplier(id: string, dto: Partial<MgmtSupplier>) {
    const s = await this.suppliers.findOne({ where: { id } });
    if (!s) throw new NotFoundException('Supplier not found');
    if (dto.name && dto.name !== s.name && (await this.suppliers.findOne({ where: { name: dto.name } }))) throw new BadRequestException('A supplier with this name already exists.');
    Object.assign(s, dto);
    return this.suppliers.save(s);
  }

  // --------------------------------------------------------------- payables

  async listPayables(q: { status?: string; supplierId?: string; due?: 'overdue' | 'next14'; search?: string; from?: string; to?: string }) {
    const qb = this.payables.createQueryBuilder('p').leftJoinAndSelect('p.supplier', 's').leftJoinAndSelect('p.approvedBy', 'ab');
    if (q.status === 'OWED') qb.andWhere('p.status IN (:...owed)', { owed: OWED });
    else if (q.status) qb.andWhere('p.status = :st', { st: q.status });
    if (q.supplierId) qb.andWhere('p.supplierId = :sid', { sid: q.supplierId });
    const today = dubaiToday();
    if (q.due === 'overdue') qb.andWhere('p.dueDate < :today AND p.status IN (:...owed)', { today, owed: OWED });
    if (q.due === 'next14') qb.andWhere('p.dueDate BETWEEN :today AND :to14 AND p.status IN (:...owed)', { today, to14: dubaiDatePlus(14), owed: OWED });
    if (q.from) qb.andWhere('(p.dueDate >= :from OR p.paidOn >= :from)', { from: q.from });
    if (q.to) qb.andWhere('(p.dueDate <= :to OR p.paidOn <= :to)', { to: q.to });
    if (q.search) {
      const s = `%${q.search.trim()}%`;
      qb.andWhere(new Brackets((b) => b.where('p.what ILIKE :s', { s }).orWhere('p.reference ILIKE :s', { s }).orWhere('s.name ILIKE :s', { s })));
    }
    qb.orderBy(`CASE WHEN p.status IN ('PAID') THEN 1 ELSE 0 END`, 'ASC').addOrderBy('p.dueDate', 'ASC', 'NULLS LAST').addOrderBy('p.createdAt', 'ASC');
    const rows = await qb.getMany();
    const data = rows.map((p) => this.view(p, today));
    const filtered = Object.values(q).some((v) => v);
    const all = filtered ? (await this.payables.find()).map((p) => this.view(p, today)) : data;
    return { data, totals: this.totals(data), overall: this.totals(all) };
  }

  /** Still to pay, overdue, awaiting approval, paid and receivable for a set of payables. */
  private totals(rows: Array<ReturnType<ManagementPayablesService['view']>>) {
    const sum = (f: (x: typeof rows[number]) => boolean) => r2(rows.filter(f).reduce((a, x) => a + (x.amount ?? 0), 0));
    return {
      owed: sum((x) => OWED.includes(x.status)), overdue: sum((x) => x.overdue),
      awaitingApproval: rows.filter((x) => x.status === 'AWAITING_APPROVAL').length,
      paid: sum((x) => x.status === 'PAID'), receivable: sum((x) => x.status === 'RECEIVABLE'),
      unknownAmounts: rows.filter((x) => x.amount == null && x.status !== 'PAID').length,
    };
  }

  view(p: MgmtPayable, today = dubaiToday()) {
    return {
      id: p.id, supplierId: p.supplierId, supplier: p.supplier?.name ?? null, what: p.what,
      amount: p.amount != null ? Number(p.amount) : null, reference: p.reference ?? null, dueDate: p.dueDate ?? null,
      status: p.status, approvedBy: p.approvedBy?.fullName ?? null, approvedAt: p.approvedAt ?? null, paidOn: p.paidOn ?? null,
      notes: p.notes ?? null, source: p.source ?? null, document: p.documentName ? { name: p.documentName, size: p.documentSize } : null,
      overdue: OWED.includes(p.status) && !!p.dueDate && p.dueDate < today,
    };
  }

  private async find(id: string) {
    const p = await this.payables.findOne({ where: { id }, relations: { supplier: true, approvedBy: true } });
    if (!p) throw new NotFoundException('Payable not found');
    return p;
  }

  async getPayable(id: string) { return this.view(await this.find(id)); }

  async createPayable(dto: Partial<MgmtPayable> & { amount?: any }, actorId: string) {
    if (!(await this.suppliers.findOne({ where: { id: dto.supplierId! } }))) throw new BadRequestException('Pick a supplier.');
    if (dto.status === 'APPROVED') throw new BadRequestException('A payable is approved with the Approve button, which records who approved it.');
    const p = await this.payables.save(this.payables.create({
      ...dto, amount: dto.amount == null ? null : Number(dto.amount).toFixed(2), createdById: actorId,
      paidOn: dto.status === 'PAID' ? (dto.paidOn || dubaiToday()) : (dto.paidOn ?? null),
    }));
    return this.getPayable(p.id);
  }

  async updatePayable(id: string, dto: Partial<MgmtPayable> & { amount?: any }) {
    const p = await this.find(id);
    if (dto.status === 'APPROVED' && p.status !== 'APPROVED') throw new BadRequestException('A payable is approved with the Approve button, which records who approved it.');
    if (dto.supplierId && !(await this.suppliers.findOne({ where: { id: dto.supplierId } }))) throw new BadRequestException('Pick a supplier.');
    const patch: Partial<MgmtPayable> = { ...dto, amount: dto.amount === undefined ? undefined : dto.amount == null ? null : Number(dto.amount).toFixed(2) };
    if (patch.amount === undefined) delete patch.amount;
    // A changed amount needs approving again.
    if (p.status === 'APPROVED' && patch.amount !== undefined && patch.amount !== p.amount) Object.assign(patch, { status: 'AWAITING_APPROVAL', approvedById: null, approvedAt: null });
    if (dto.status === 'PAID' && !dto.paidOn && !p.paidOn) patch.paidOn = dubaiToday();
    if (dto.status && dto.status !== 'PAID' && dto.paidOn === undefined) patch.paidOn = null;
    await this.payables.update(id, patch);
    return this.getPayable(id);
  }

  /** The approval step (Karim, open point 3): records who approved and when. */
  async approve(id: string, actorId: string) {
    const p = await this.find(id);
    if (!['QUOTED', 'AWAITING_APPROVAL', 'OUTSTANDING'].includes(p.status)) throw new BadRequestException(`A payable that is ${p.status.toLowerCase().replace('_', ' ')} can't be approved.`);
    if (p.amount == null) throw new BadRequestException('Enter the amount before approving.');
    await this.payables.update(id, { status: 'APPROVED', approvedById: actorId, approvedAt: new Date() });
    return this.getPayable(id);
  }

  async remove(id: string) {
    const p = await this.find(id);
    if (p.status === 'PAID') throw new BadRequestException('A paid payable stays on record.');
    await this.payables.delete(id);
    return { id, deleted: true };
  }

  async attach(id: string, file: { name: string; base64: string }) {
    await this.find(id);
    const buf = Buffer.from(file.base64, 'base64');
    if (!buf.length) throw new BadRequestException('The file is empty.');
    if (buf.length > MAX_PDF) throw new BadRequestException('The PDF is larger than 3 MB.');
    if (buf.subarray(0, 5).toString('latin1') !== '%PDF-') throw new BadRequestException('Attach a PDF file.');
    await this.payables.update(id, { documentName: file.name.slice(0, 200), documentSize: buf.length, documentContent: buf });
    return this.getPayable(id);
  }

  async document(id: string) {
    const p = await this.payables.createQueryBuilder('p').addSelect('p.documentContent').where('p.id = :id', { id }).getOne();
    if (!p?.documentContent) throw new NotFoundException('No document attached');
    return { name: p.documentName || 'document.pdf', content: p.documentContent };
  }

  /** Payables due or paid in a period, for the Finance recap and Today. */
  async period(from: string, to: string) {
    const rows: any[] = await this.payables.manager.query(
      `SELECT count(*) FILTER (WHERE status = ANY($3) AND "dueDate" BETWEEN $1 AND $2)::int AS "dueCount",
              COALESCE(sum(amount) FILTER (WHERE status = ANY($3) AND "dueDate" BETWEEN $1 AND $2), 0)::float AS "dueAmount",
              count(*) FILTER (WHERE status = 'PAID' AND "paidOn" BETWEEN $1 AND $2)::int AS "paidCount",
              COALESCE(sum(amount) FILTER (WHERE status = 'PAID' AND "paidOn" BETWEEN $1 AND $2), 0)::float AS "paidAmount",
              count(*) FILTER (WHERE status = ANY($3) AND "dueDate" < $1)::int AS "overdueCount",
              COALESCE(sum(amount) FILTER (WHERE status = ANY($3) AND "dueDate" < $1), 0)::float AS "overdueAmount"
       FROM mgmt_payables`, [from, to, OWED]);
    const r = rows[0];
    return { due: { count: r.dueCount, amount: r2(r.dueAmount) }, paid: { count: r.paidCount, amount: r2(r.paidAmount) }, overdueBefore: { count: r.overdueCount, amount: r2(r.overdueAmount) } };
  }
}
