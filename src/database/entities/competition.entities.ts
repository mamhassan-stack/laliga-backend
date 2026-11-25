import {
  Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, OneToMany,
  PrimaryGeneratedColumn, Unique, UpdateDateColumn,
} from 'typeorm';
import { Coach, Player } from './people.entities';
import { Season } from './structure.entities';
import { Invoice } from './finance.entities';

const dec = { type: 'decimal', precision: 10, scale: 2 } as const;

/**
 * Competitions the academy enters beyond the weekly training (Karim, 25 Nov 2026): Mina Cup,
 * Abu Dhabi Cup, Ramadan Cup, international trips. Coaches set up the squads by hand and may
 * pick players from any age group or team. Nothing here changes a child's training team.
 */
export const COMPETITION_KINDS = ['MINA_CUP', 'ABU_DHABI_CUP', 'RAMADAN_CUP', 'INTERNATIONAL', 'OTHER'] as const;
export type CompetitionKind = (typeof COMPETITION_KINDS)[number];
/** Planned → open (squads being picked) → done; cancelled instead of deleted once players are in. */
export const COMPETITION_STATUSES = ['PLANNED', 'DONE', 'CANCELLED'] as const;
export type CompetitionStatus = (typeof COMPETITION_STATUSES)[number];
export const ENTRY_STATUSES = ['INVITED', 'CONFIRMED', 'DECLINED'] as const;
export type EntryStatus = (typeof ENTRY_STATUSES)[number];

@Entity('competitions')
export class Competition {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 120 }) name: string;
  @Index() @Column({ type: 'varchar', length: 20 }) kind: CompetitionKind;
  @Index() @Column({ type: 'uuid', nullable: true }) seasonId?: string | null;
  @ManyToOne(() => Season, { nullable: true }) @JoinColumn({ name: 'seasonId' }) season?: Season | null;
  @Column({ type: 'date', nullable: true }) startDate?: string | null;
  @Column({ type: 'date', nullable: true }) endDate?: string | null;
  /** Venue, city, or country for a trip abroad. */
  @Column({ type: 'varchar', length: 160, nullable: true }) location?: string | null;
  @Column({ type: 'text', nullable: true }) notes?: string | null;
  /** Optional fee per player, VAT included. Invoiced to confirmed players with one button. */
  @Column({ ...dec, nullable: true }) feeAmount?: string | null;
  @Index() @Column({ type: 'varchar', length: 12, default: 'PLANNED' }) status: CompetitionStatus;
  @Column({ type: 'varchar', length: 250, nullable: true }) cancelReason?: string | null;
  @Column({ type: 'uuid', nullable: true }) createdById?: string | null;
  @OneToMany(() => CompetitionSquad, (s) => s.competition) squads: CompetitionSquad[];
  @CreateDateColumn() createdAt: Date;
  @UpdateDateColumn() updatedAt: Date;
}

/** One squad the academy enters, e.g. "U12 A" or "Mixed U13/U14". */
@Entity('competition_squads')
export class CompetitionSquad {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column({ type: 'uuid' }) competitionId: string;
  @ManyToOne(() => Competition, (c) => c.squads, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'competitionId' }) competition: Competition;
  @Column({ type: 'varchar', length: 80 }) name: string;
  /** The category the squad plays in, as the competition names it (free text: "U12", "U13 Girls"). */
  @Column({ type: 'varchar', length: 40, nullable: true }) category?: string | null;
  @Column({ type: 'uuid', nullable: true }) coachId?: string | null;
  @ManyToOne(() => Coach, { nullable: true }) @JoinColumn({ name: 'coachId' }) coach?: Coach | null;
  @Column({ type: 'int', nullable: true }) maxPlayers?: number | null;
  @Column({ type: 'text', nullable: true }) notes?: string | null;
  @Column({ type: 'int', default: 0 }) sortOrder: number;
  @OneToMany(() => CompetitionEntry, (e) => e.squad) entries: CompetitionEntry[];
  @CreateDateColumn() createdAt: Date;
  @UpdateDateColumn() updatedAt: Date;
}

/** A child in a competition squad. A child is in at most one squad per competition. */
@Entity('competition_entries')
@Unique('UQ_competition_entry_player', ['competitionId', 'playerId'])
export class CompetitionEntry {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column({ type: 'uuid' }) competitionId: string;
  @Index() @Column({ type: 'uuid' }) squadId: string;
  @ManyToOne(() => CompetitionSquad, (s) => s.entries, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'squadId' }) squad: CompetitionSquad;
  @Index() @Column({ type: 'uuid' }) playerId: string;
  @ManyToOne(() => Player) @JoinColumn({ name: 'playerId' }) player: Player;
  @Column({ type: 'varchar', length: 12, default: 'INVITED' }) status: EntryStatus;
  /** Shirt number or position, as the coach wants to note it. */
  @Column({ type: 'varchar', length: 40, nullable: true }) note?: string | null;
  /** The invoice for the competition fee, once raised. */
  @Column({ type: 'uuid', nullable: true }) invoiceId?: string | null;
  @ManyToOne(() => Invoice, { nullable: true }) @JoinColumn({ name: 'invoiceId' }) invoice?: Invoice | null;
  @Column({ type: 'uuid', nullable: true }) addedById?: string | null;
  @Column({ type: 'timestamptz', nullable: true }) statusAt?: Date | null;
  @CreateDateColumn() createdAt: Date;
  @UpdateDateColumn() updatedAt: Date;
}
