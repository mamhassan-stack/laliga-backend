import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import {
  Competition, CompetitionEntry, CompetitionKind, CompetitionSquad, EntryStatus, Player, RevenueStream,
} from '../../database/entities';
import { PlayerDeskService } from '../player-desk/player-desk.service';

export const KIND_LABEL: Record<CompetitionKind, string> = {
  MINA_CUP: 'Mina Cup', ABU_DHABI_CUP: 'Abu Dhabi Cup', RAMADAN_CUP: 'Ramadan Cup', INTERNATIONAL: 'International', OTHER: 'Other',
};
/** The revenue line a competition fee is reported under (dashboard revenue streams). */
const KIND_STREAM: Record<CompetitionKind, RevenueStream> = {
  MINA_CUP: RevenueStream.OTHER, ABU_DHABI_CUP: RevenueStream.ABU_DHABI_CUP, RAMADAN_CUP: RevenueStream.RAMADAN_CUP,
  INTERNATIONAL: RevenueStream.OTHER, OTHER: RevenueStream.OTHER,
};
const r2 = (n: number) => Math.round(n * 100) / 100;
const clean = (v: any) => (v == null ? null : String(v).trim() || null);

/**
 * Competition squads (Karim, 25 Nov 2026): coaches set up each competition by hand, name the
 * squads, and pick players from any age group or team. Each player is Invited, Confirmed or
 * Declined. An optional fee per player is invoiced to confirmed players by office staff.
 * A competition with players in it is cancelled, never deleted.
 */
@Injectable()
export class CompetitionsService {
  constructor(
    @InjectRepository(Competition) private readonly comps: Repository<Competition>,
    @InjectRepository(CompetitionSquad) private readonly squads: Repository<CompetitionSquad>,
    @InjectRepository(CompetitionEntry) private readonly entries: Repository<CompetitionEntry>,
    @InjectRepository(Player) private readonly players: Repository<Player>,
    private readonly ds: DataSource,
    private readonly desk: PlayerDeskService,
  ) {}

  // ---------------------------------------------------------------- competitions

  async list(q: { seasonId?: string; status?: string; kind?: string }) {
    const where: string[] = []; const params: any[] = [];
    const p = (v: any) => { params.push(v); return `$${params.length}`; };
    if (q.seasonId) where.push(`c."seasonId" = ${p(q.seasonId)}`);
    if (q.status) where.push(`c.status = ${p(q.status)}`);
    if (q.kind) where.push(`c.kind = ${p(q.kind)}`);
    const rows: any[] = await this.ds.query(
      `SELECT c.id, c.name, c.kind, c.status, c."startDate"::text AS "startDate", c."endDate"::text AS "endDate", c.location,
              c."feeAmount"::float AS "feeAmount", s.name AS season,
              (SELECT count(*)::int FROM competition_squads q WHERE q."competitionId" = c.id) AS squads,
              (SELECT count(*)::int FROM competition_entries e WHERE e."competitionId" = c.id AND e.status = 'INVITED') AS invited,
              (SELECT count(*)::int FROM competition_entries e WHERE e."competitionId" = c.id AND e.status = 'CONFIRMED') AS confirmed,
              (SELECT count(*)::int FROM competition_entries e WHERE e."competitionId" = c.id AND e.status = 'DECLINED') AS declined
       FROM competitions c LEFT JOIN seasons s ON s.id = c."seasonId"
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY (c.status = 'CANCELLED'), c."startDate" NULLS LAST, c.name`, params);
    return rows.map((r) => ({ ...r, kindLabel: KIND_LABEL[r.kind as CompetitionKind] ?? r.kind }));
  }

  async create(input: { name: string; kind: CompetitionKind; seasonId?: string; startDate?: string; endDate?: string; location?: string; notes?: string; feeAmount?: number | null }, actorId?: string) {
    this.checkDates(input.startDate, input.endDate);
    const seasonId = input.seasonId ?? (await this.ds.query(`SELECT id FROM seasons WHERE "isActive" ORDER BY "startDate" DESC NULLS LAST LIMIT 1`))[0]?.id ?? null;
    const c = await this.comps.save(this.comps.create({
      name: input.name.trim(), kind: input.kind, seasonId, startDate: input.startDate || null, endDate: input.endDate || null,
      location: clean(input.location), notes: clean(input.notes), feeAmount: input.feeAmount ? r2(input.feeAmount).toFixed(2) : null,
      status: 'PLANNED', createdById: actorId ?? null,
    }));
    return this.get(c.id, true);
  }

  async update(id: string, input: { name?: string; kind?: CompetitionKind; startDate?: string | null; endDate?: string | null; location?: string | null; notes?: string | null; feeAmount?: number | null; status?: 'PLANNED' | 'DONE' }) {
    const c = await this.find(id);
    if (c.status === 'CANCELLED') throw new BadRequestException('This competition is cancelled.');
    const patch: Partial<Competition> = {};
    if (input.name !== undefined) patch.name = input.name.trim();
    if (input.kind !== undefined) patch.kind = input.kind;
    if (input.startDate !== undefined) patch.startDate = input.startDate || null;
    if (input.endDate !== undefined) patch.endDate = input.endDate || null;
    if (input.location !== undefined) patch.location = clean(input.location);
    if (input.notes !== undefined) patch.notes = clean(input.notes);
    if (input.status !== undefined) patch.status = input.status;
    if (input.feeAmount !== undefined) {
      const invoiced = (await this.invoicedIds(id)).length;
      if (invoiced && r2(Number(input.feeAmount || 0)) !== r2(Number(c.feeAmount || 0))) {
        throw new BadRequestException(`The fee has already been invoiced to ${invoiced} player${invoiced === 1 ? '' : 's'} — it can't be changed now.`);
      }
      patch.feeAmount = input.feeAmount ? r2(input.feeAmount).toFixed(2) : null;
    }
    this.checkDates(patch.startDate ?? c.startDate, patch.endDate ?? c.endDate);
    await this.comps.update(id, patch);
    return this.get(id, true);
  }

  /** Cancelled, not deleted, once anyone is in it. Invoices already raised stay; cancel them from Invoices. */
  async cancel(id: string, reason: string) {
    const c = await this.find(id);
    if (c.status === 'CANCELLED') return this.get(id, true);
    await this.comps.update(id, { status: 'CANCELLED', cancelReason: reason.trim() });
    return this.get(id, true);
  }

  /** Bring a cancelled competition back (Karim, 25 Nov 2026). */
  async restore(id: string) {
    const c = await this.find(id);
    if (c.status === 'CANCELLED') await this.comps.update(id, { status: 'PLANNED', cancelReason: null });
    return this.get(id, true);
  }

  /**
   * Remove a competition: straight away when nobody is in it; otherwise only once it is
   * cancelled. Fee invoices still standing must be cancelled first, so no money record is
   * left pointing at a competition that no longer exists.
   */
  async remove(id: string) {
    const c = await this.find(id);
    const n = await this.entries.count({ where: { competitionId: id } });
    if (n && c.status !== 'CANCELLED') throw new BadRequestException(`${n} player${n === 1 ? ' is' : 's are'} in this competition — cancel it first, then remove it.`);
    const live = (await this.invoicedIds(id)).length;
    if (live) throw new BadRequestException(`${live} fee invoice${live === 1 ? ' is' : 's are'} still standing — cancel or refund ${live === 1 ? 'it' : 'them'} from Invoices first.`);
    await this.comps.delete(id);
    return { deleted: true };
  }

  /** Everything the competition page shows. Fees and invoices only for roles that see money. */
  async get(id: string, money: boolean) {
    const c = await this.comps.findOne({ where: { id }, relations: { season: true } });
    if (!c) throw new NotFoundException('Competition not found');
    const squads = await this.squads.find({ where: { competitionId: id }, relations: { coach: { user: true } }, order: { sortOrder: 'ASC', createdAt: 'ASC' } });
    const rows: any[] = await this.ds.query(
      `SELECT e.id, e."squadId", e.status, e.note, e."statusAt", e."invoiceId", i.number AS "invoiceNumber", i.status AS "invoiceStatus",
              p.id AS "playerId", p.reference, p."firstName" || ' ' || p."lastName" AS name, p."dateOfBirth"::text AS dob, p.gender,
              p."archivedAt" IS NOT NULL AS archived, ag.code AS category, t.name AS team
       FROM competition_entries e JOIN players p ON p.id = e."playerId"
       LEFT JOIN age_groups ag ON ag.id = p."ageGroupId" LEFT JOIN teams t ON t.id = p."currentTeamId"
       LEFT JOIN invoices i ON i.id = e."invoiceId"
       WHERE e."competitionId" = $1 ORDER BY p."dateOfBirth", p."firstName"`, [id]);
    const entry = (r: any) => ({
      id: r.id, playerId: r.playerId, reference: r.reference, name: r.name, dob: r.dob, gender: r.gender, category: r.category, team: r.team,
      status: r.status as EntryStatus, note: r.note, statusAt: r.statusAt, archived: r.archived,
      ...(money ? { invoice: r.invoiceId ? { id: r.invoiceId, number: r.invoiceNumber, status: r.invoiceStatus } : null } : {}),
    });
    const counts = (list: any[]) => ({ invited: list.filter((e) => e.status === 'INVITED').length, confirmed: list.filter((e) => e.status === 'CONFIRMED').length, declined: list.filter((e) => e.status === 'DECLINED').length });
    return {
      id: c.id, name: c.name, kind: c.kind, kindLabel: KIND_LABEL[c.kind] ?? c.kind, status: c.status, cancelReason: c.cancelReason ?? null,
      season: c.season ? { id: c.season.id, name: c.season.name } : null, startDate: c.startDate, endDate: c.endDate, location: c.location, notes: c.notes,
      ...(money ? { feeAmount: c.feeAmount != null ? Number(c.feeAmount) : null, toInvoice: rows.filter((r) => r.status === 'CONFIRMED' && !r.invoiceId && !r.archived).length } : {}),
      counts: counts(rows),
      squads: squads.map((s) => {
        const list = rows.filter((r) => r.squadId === s.id).map(entry);
        return {
          id: s.id, name: s.name, category: s.category, maxPlayers: s.maxPlayers, notes: s.notes, sortOrder: s.sortOrder,
          coach: s.coach ? { id: s.coach.id, name: (s.coach as any).user?.fullName ?? null } : null,
          counts: counts(list), players: list,
        };
      }),
    };
  }

  // ---------------------------------------------------------------- squads

  async addSquad(competitionId: string, input: { name: string; category?: string; coachId?: string | null; maxPlayers?: number | null; notes?: string }) {
    const c = await this.openOne(competitionId);
    const n = await this.squads.count({ where: { competitionId } });
    const s = await this.squads.save(this.squads.create({
      competitionId: c.id, name: input.name.trim(), category: clean(input.category), coachId: input.coachId || null,
      maxPlayers: input.maxPlayers || null, notes: clean(input.notes), sortOrder: n,
    }));
    return { id: s.id };
  }

  async updateSquad(id: string, input: { name?: string; category?: string | null; coachId?: string | null; maxPlayers?: number | null; notes?: string | null }) {
    const s = await this.squad(id);
    await this.openOne(s.competitionId);
    const patch: Partial<CompetitionSquad> = {};
    if (input.name !== undefined) patch.name = input.name.trim();
    if (input.category !== undefined) patch.category = clean(input.category);
    if (input.coachId !== undefined) patch.coachId = input.coachId || null;
    if (input.maxPlayers !== undefined) {
      const inIt = await this.entries.count({ where: { squadId: id, status: In(['INVITED', 'CONFIRMED']) } });
      if (input.maxPlayers && inIt > input.maxPlayers) throw new BadRequestException(`${inIt} players are already in this squad.`);
      patch.maxPlayers = input.maxPlayers || null;
    }
    if (input.notes !== undefined) patch.notes = clean(input.notes);
    await this.squads.update(id, patch);
    return { id };
  }

  async removeSquad(id: string) {
    const s = await this.squad(id);
    await this.openOne(s.competitionId);
    const n = await this.entries.count({ where: { squadId: id } });
    if (n) throw new BadRequestException(`Move or remove the ${n} player${n === 1 ? '' : 's'} in this squad first.`);
    await this.squads.delete(id);
    return { deleted: true };
  }

  // ---------------------------------------------------------------- players

  /** Players for the picker: any age group or team, not archived; marks who is already in this competition. */
  async candidates(competitionId: string, q: { search?: string; ageGroupId?: string; teamId?: string; gender?: string }) {
    await this.find(competitionId);
    const where: string[] = ['p."archivedAt" IS NULL']; const params: any[] = [competitionId];
    const p = (v: any) => { params.push(v); return `$${params.length}`; };
    if (q.search) { const s = p(`%${q.search.trim()}%`); where.push(`(p."firstName" || ' ' || p."lastName" ILIKE ${s} OR p.reference ILIKE ${s})`); }
    if (q.ageGroupId) where.push(`p."ageGroupId" = ${p(q.ageGroupId)}`);
    if (q.teamId) where.push(`p."currentTeamId" = ${p(q.teamId)}`);
    if (q.gender) where.push(`p.gender = ${p(q.gender)}`);
    return this.ds.query(
      `SELECT p.id, p.reference, p."firstName" || ' ' || p."lastName" AS name, p."dateOfBirth"::text AS dob, p.gender, ag.code AS category, t.name AS team,
              (SELECT q.name FROM competition_entries e JOIN competition_squads q ON q.id = e."squadId" WHERE e."competitionId" = $1 AND e."playerId" = p.id) AS "inSquad"
       FROM players p LEFT JOIN age_groups ag ON ag.id = p."ageGroupId" LEFT JOIN teams t ON t.id = p."currentTeamId"
       WHERE ${where.join(' AND ')}
       ORDER BY p."dateOfBirth" DESC, p."firstName" LIMIT 300`, params);
  }

  /** Add players to a squad (any age group). A child already in another squad of this competition is refused — move them instead. */
  async addPlayers(squadId: string, input: { playerIds: string[]; status?: EntryStatus }, actorId?: string) {
    const s = await this.squad(squadId);
    await this.openOne(s.competitionId);
    const ids = [...new Set(input.playerIds)];
    const kids = await this.players.find({ where: { id: In(ids) } });
    if (kids.length !== ids.length) throw new BadRequestException('One of the players was not found.');
    const archived = kids.filter((k) => k.archivedAt);
    if (archived.length) throw new BadRequestException(`${archived.map((k) => k.firstName + ' ' + k.lastName).join(', ')} ${archived.length === 1 ? 'is' : 'are'} archived.`);
    const already: any[] = await this.ds.query(
      `SELECT p."firstName" || ' ' || p."lastName" AS name, q.name AS squad FROM competition_entries e
       JOIN players p ON p.id = e."playerId" JOIN competition_squads q ON q.id = e."squadId"
       WHERE e."competitionId" = $1 AND e."playerId" = ANY($2)`, [s.competitionId, ids]);
    if (already.length) throw new BadRequestException(`Already in this competition: ${already.map((a) => `${a.name} (${a.squad})`).join(', ')}. Move them from their squad instead.`);
    if (s.maxPlayers) {
      const inIt = await this.entries.count({ where: { squadId, status: In(['INVITED', 'CONFIRMED']) } });
      if (inIt + ids.length > s.maxPlayers) throw new BadRequestException(`${s.name} takes ${s.maxPlayers} players; ${inIt} are in it already.`);
    }
    const status = input.status ?? 'INVITED';
    await this.entries.save(ids.map((playerId) => this.entries.create({
      competitionId: s.competitionId, squadId, playerId, status, addedById: actorId ?? null, statusAt: new Date(),
    })));
    return { added: ids.length };
  }

  /** Change a player's status or note, or move them to another squad of the same competition. */
  async updateEntry(id: string, input: { status?: EntryStatus; note?: string | null; squadId?: string }) {
    const e = await this.entries.findOne({ where: { id } });
    if (!e) throw new NotFoundException('Player entry not found');
    await this.openOne(e.competitionId);
    const patch: Partial<CompetitionEntry> = {};
    if (input.status && input.status !== e.status) {
      if (input.status !== 'CONFIRMED' && e.invoiceId && await this.invoiceLive(e.invoiceId)) {
        throw new BadRequestException('This player has been invoiced for the fee — cancel or refund that invoice first.');
      }
      patch.status = input.status; patch.statusAt = new Date();
    }
    if (input.note !== undefined) patch.note = clean(input.note);
    if (input.squadId && input.squadId !== e.squadId) {
      const to = await this.squad(input.squadId);
      if (to.competitionId !== e.competitionId) throw new BadRequestException('That squad belongs to another competition.');
      if (to.maxPlayers) {
        const inIt = await this.entries.count({ where: { squadId: to.id, status: In(['INVITED', 'CONFIRMED']) } });
        if (inIt >= to.maxPlayers) throw new BadRequestException(`${to.name} is full (${to.maxPlayers} players).`);
      }
      patch.squadId = to.id;
    }
    if (Object.keys(patch).length) await this.entries.update(id, patch);
    return { id };
  }

  async removeEntry(id: string) {
    const e = await this.entries.findOne({ where: { id } });
    if (!e) throw new NotFoundException('Player entry not found');
    await this.openOne(e.competitionId);
    if (e.invoiceId && await this.invoiceLive(e.invoiceId)) throw new BadRequestException('This player has been invoiced for the fee — cancel or refund that invoice first, or mark them Declined.');
    await this.entries.delete(id);
    return { removed: true };
  }

  // ---------------------------------------------------------------- fee

  /** Invoice the fee to every confirmed player not invoiced yet: one invoice per child, under Add items. */
  async invoiceConfirmed(competitionId: string, actorId?: string) {
    const c = await this.openOne(competitionId);
    const fee = Number(c.feeAmount || 0);
    if (!(fee > 0)) throw new BadRequestException('Set the fee per player first.');
    const todo = await this.entries.find({ where: { competitionId, status: 'CONFIRMED' }, relations: { player: true } });
    const live = new Set(await this.invoicedIds(competitionId));
    const pending = todo.filter((e) => !(e.invoiceId && live.has(e.invoiceId)) && !e.player.archivedAt);
    const made: string[] = [];
    for (const e of pending) {
      const inv = await this.raise(c, e, actorId);
      made.push(inv.number);
    }
    return { invoiced: made.length, invoices: made, total: r2(made.length * fee) };
  }

  /** Invoice the fee to one confirmed player (e.g. someone who joined after the others were invoiced). */
  async invoiceOne(entryId: string, actorId?: string) {
    const e = await this.entries.findOne({ where: { id: entryId }, relations: { player: true } });
    if (!e) throw new NotFoundException('Player entry not found');
    const c = await this.openOne(e.competitionId);
    if (!(Number(c.feeAmount || 0) > 0)) throw new BadRequestException('Set the fee per player first.');
    if (e.status !== 'CONFIRMED') throw new BadRequestException('Mark the player Confirmed first.');
    if (e.invoiceId && await this.invoiceLive(e.invoiceId)) throw new BadRequestException('This player has already been invoiced.');
    if (e.player.archivedAt) throw new BadRequestException('This child is archived.');
    const inv = await this.raise(c, e, actorId);
    return { invoiced: 1, invoices: [inv.number], total: r2(Number(c.feeAmount)) };
  }

  /** One fee invoice for one child, under Add items; the entry keeps the link. */
  private async raise(c: Competition, e: CompetitionEntry, actorId?: string) {
    const when = c.startDate ? ` (${c.startDate.slice(8, 10)}/${c.startDate.slice(5, 7)}/${c.startDate.slice(0, 4)})` : '';
    const r = await this.desk.addItems(e.playerId, {
      items: [{ description: `${c.name}${when}`, amountInclVat: Number(c.feeAmount), stream: KIND_STREAM[c.kind] }],
      notes: `Competition fee — ${c.name}`,
    }, actorId);
    await this.entries.update(e.id, { invoiceId: r.invoice.id });
    return r.invoice;
  }

  /** A child's competitions, for the player page. */
  async forPlayer(playerId: string, money: boolean) {
    const rows: any[] = await this.ds.query(
      `SELECT c.id, c.name, c.kind, c.status AS "competitionStatus", c."startDate"::text AS "startDate", c."endDate"::text AS "endDate", c.location,
              q.name AS squad, e.status, e.note, e."invoiceId", i.number AS "invoiceNumber", i.status AS "invoiceStatus"
       FROM competition_entries e JOIN competitions c ON c.id = e."competitionId" JOIN competition_squads q ON q.id = e."squadId"
       LEFT JOIN invoices i ON i.id = e."invoiceId"
       WHERE e."playerId" = $1 ORDER BY c."startDate" DESC NULLS LAST, c.name`, [playerId]);
    return rows.map((r) => ({
      id: r.id, name: r.name, kindLabel: KIND_LABEL[r.kind as CompetitionKind] ?? r.kind, competitionStatus: r.competitionStatus,
      startDate: r.startDate, endDate: r.endDate, location: r.location, squad: r.squad, status: r.status, note: r.note,
      ...(money ? { invoice: r.invoiceId ? { id: r.invoiceId, number: r.invoiceNumber, status: r.invoiceStatus } : null } : {}),
    }));
  }

  // ---------------------------------------------------------------- export

  async csv(id: string) {
    const c = await this.get(id, false);
    const rows: Array<Array<string | number | null>> = [];
    for (const s of c.squads) for (const p of s.players) {
      rows.push([s.name, s.category, s.coach?.name ?? null, p.reference, p.name, p.dob ? p.dob.split('-').reverse().join('/') : null, p.gender === 'FEMALE' ? 'Girl' : 'Boy', p.category, p.team, p.status[0] + p.status.slice(1).toLowerCase(), p.note]);
    }
    const header = ['Squad', 'Squad category', 'Coach', 'Player No', 'Player name', 'Date of birth', 'Gender', 'Age group', 'Training team', 'Status', 'Note'];
    const cell = (v: any) => { if (v == null) return ''; const s = String(v); const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
    return { fileName: `${c.name.replace(/[^\w -]/g, '').trim() || 'competition'} squads.csv`, body: '﻿' + [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') };
  }

  // ---------------------------------------------------------------- helpers

  private async find(id: string) {
    const c = await this.comps.findOne({ where: { id } });
    if (!c) throw new NotFoundException('Competition not found');
    return c;
  }
  private async openOne(id: string) {
    const c = await this.find(id);
    if (c.status === 'CANCELLED') throw new BadRequestException('This competition is cancelled.');
    return c;
  }
  private async squad(id: string) {
    const s = await this.squads.findOne({ where: { id } });
    if (!s) throw new NotFoundException('Squad not found');
    return s;
  }
  private checkDates(from?: string | null, to?: string | null) {
    if (from && to && to < from) throw new BadRequestException('The end date is before the start date.');
  }
  /** Fee invoices of this competition that still stand (not cancelled). */
  private async invoicedIds(competitionId: string): Promise<string[]> {
    const rows: any[] = await this.ds.query(
      `SELECT e."invoiceId" AS id FROM competition_entries e JOIN invoices i ON i.id = e."invoiceId"
       WHERE e."competitionId" = $1 AND i.status <> 'CANCELLED'`, [competitionId]);
    return rows.map((r) => r.id);
  }
  private async invoiceLive(invoiceId: string) {
    const [r] = await this.ds.query(`SELECT status FROM invoices WHERE id = $1`, [invoiceId]);
    return !!r && r.status !== 'CANCELLED';
  }
}
