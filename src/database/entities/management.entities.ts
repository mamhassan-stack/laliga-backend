import {
  Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique, UpdateDateColumn,
} from 'typeorm';
import { User } from './auth.entities';

/**
 * The Management hub (Mahmoud's brief, 27 Nov 2026): an extra layer for running the academy.
 * These tables hold only what the system had nowhere to keep — tasks, decisions, suppliers and
 * payables, next-season plans and the Playbook. Prices, terms, teams, hours and invoices stay
 * where they are; the Management pages read them and link to the screen that owns them.
 */

export const TASK_URGENCIES = ['NOW', 'SOON', 'TERM', 'RECURRING', 'LATER'] as const;
export type TaskUrgency = (typeof TASK_URGENCIES)[number];
export const TASK_STATUSES = ['OPEN', 'DONE'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

@Entity('mgmt_tasks')
export class MgmtTask {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 200 }) title: string;
  @Column({ type: 'text', nullable: true }) detail?: string | null;
  /** The staff user who owns it. */
  @Index() @Column({ type: 'uuid', nullable: true }) ownerId?: string | null;
  @ManyToOne(() => User, { nullable: true }) @JoinColumn({ name: 'ownerId' }) owner?: User | null;
  /** Owner by name when it isn't a staff user (Accounts, the coaches, the venue). */
  @Column({ type: 'varchar', length: 80, nullable: true }) ownerName?: string | null;
  /** The outside party it is with, if any (a supplier, the venue, a league). */
  @Column({ type: 'varchar', length: 160, nullable: true }) party?: string | null;
  @Index() @Column({ type: 'varchar', length: 10, default: 'SOON' }) urgency: TaskUrgency;
  @Index() @Column({ type: 'date', nullable: true }) dueDate?: string | null;
  /** Workstream key, as the Playbook's how-to notes name them (coaches, parents, venue …). */
  @Index() @Column({ type: 'varchar', length: 40, nullable: true }) workstream?: string | null;
  /** Where the task came from (an email, a meeting). */
  @Column({ type: 'text', nullable: true }) source?: string | null;
  @Index() @Column({ type: 'varchar', length: 6, default: 'OPEN' }) status: TaskStatus;
  @Column({ type: 'timestamptz', nullable: true }) doneAt?: Date | null;
  @Column({ type: 'uuid', nullable: true }) doneById?: string | null;
  /** Id in the hub export (t-01 …), so a second load updates instead of duplicating. */
  @Index({ unique: true }) @Column({ type: 'varchar', length: 40, nullable: true }) hubId?: string | null;
  @Column({ type: 'uuid', nullable: true }) createdById?: string | null;
  @CreateDateColumn() createdAt: Date;
  @UpdateDateColumn() updatedAt: Date;
}

export const DECISION_KINDS = ['RULING', 'CONFLICT', 'QUESTION', 'GAP'] as const;
export type DecisionKind = (typeof DECISION_KINDS)[number];

@Entity('mgmt_decisions')
export class MgmtDecision {
  @PrimaryGeneratedColumn('uuid') id: string;
  /** RULING = needs a ruling, CONFLICT = sources disagree, QUESTION, GAP = nothing says. */
  @Index() @Column({ type: 'varchar', length: 10 }) kind: DecisionKind;
  @Column({ type: 'text' }) question: string;
  @Column({ type: 'text', nullable: true }) context?: string | null;
  /** Who it is with (Mahmoud, Karim, the venue, Accounts). */
  @Column({ type: 'varchar', length: 120, nullable: true }) withWho?: string | null;
  @Index() @Column({ type: 'varchar', length: 40, nullable: true }) workstream?: string | null;
  @Index() @Column({ type: 'varchar', length: 8, default: 'OPEN' }) status: 'OPEN' | 'ANSWERED';
  @Column({ type: 'text', nullable: true }) answer?: string | null;
  @Column({ type: 'timestamptz', nullable: true }) answeredAt?: Date | null;
  @Column({ type: 'uuid', nullable: true }) answeredById?: string | null;
  /** The Playbook entry an answered ruling became. */
  @Column({ type: 'uuid', nullable: true }) playbookEntryId?: string | null;
  @Index({ unique: true }) @Column({ type: 'varchar', length: 40, nullable: true }) hubId?: string | null;
  @Column({ type: 'uuid', nullable: true }) createdById?: string | null;
  @CreateDateColumn() createdAt: Date;
  @UpdateDateColumn() updatedAt: Date;
}

export const SUPPLIER_GROUPS = ['VENUE', 'SUPPLIER', 'LEAGUE', 'OTHER'] as const;
export type SupplierGroup = (typeof SUPPLIER_GROUPS)[number];
export interface SupplierContact { name: string; role?: string | null; email?: string | null; phone?: string | null; notes?: string | null }

/** Venues, kit suppliers, leagues and cups. Staff and coaches are Users, never suppliers. */
@Entity('mgmt_suppliers')
export class MgmtSupplier {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index({ unique: true }) @Column({ type: 'varchar', length: 160 }) name: string;
  @Column({ type: 'varchar', length: 10, default: 'SUPPLIER' }) group: SupplierGroup;
  /** What they supply: "Puma kits and printing", "Pitches at Al Maryah". */
  @Column({ type: 'varchar', length: 200, nullable: true }) supplies?: string | null;
  @Column({ type: 'jsonb', default: () => "'[]'" }) contacts: SupplierContact[];
  @Column({ type: 'text', nullable: true }) notes?: string | null;
  @Column({ default: true }) isActive: boolean;
  @CreateDateColumn() createdAt: Date;
  @UpdateDateColumn() updatedAt: Date;
}

export const PAYABLE_STATUSES = ['QUOTED', 'AWAITING_APPROVAL', 'APPROVED', 'OUTSTANDING', 'PAID', 'RECEIVABLE'] as const;
export type PayableStatus = (typeof PAYABLE_STATUSES)[number];

/** Money the academy owes (or is owed outside the invoices). No link to customer invoices or revenue. */
@Entity('mgmt_payables')
export class MgmtPayable {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column({ type: 'uuid' }) supplierId: string;
  @ManyToOne(() => MgmtSupplier) @JoinColumn({ name: 'supplierId' }) supplier: MgmtSupplier;
  @Column({ type: 'text' }) what: string;
  /** VAT included. Empty while the figure is not known. */
  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true }) amount?: string | null;
  /** The supplier's invoice or quotation number and date. */
  @Column({ type: 'varchar', length: 160, nullable: true }) reference?: string | null;
  @Index() @Column({ type: 'date', nullable: true }) dueDate?: string | null;
  @Index() @Column({ type: 'varchar', length: 20, default: 'OUTSTANDING' }) status: PayableStatus;
  @Column({ type: 'uuid', nullable: true }) approvedById?: string | null;
  @ManyToOne(() => User, { nullable: true }) @JoinColumn({ name: 'approvedById' }) approvedBy?: User | null;
  @Column({ type: 'timestamptz', nullable: true }) approvedAt?: Date | null;
  @Index() @Column({ type: 'date', nullable: true }) paidOn?: string | null;
  @Column({ type: 'text', nullable: true }) notes?: string | null;
  @Column({ type: 'text', nullable: true }) source?: string | null;
  /** One attached PDF (the supplier's invoice or quotation). */
  @Column({ type: 'varchar', length: 200, nullable: true }) documentName?: string | null;
  @Column({ type: 'int', nullable: true }) documentSize?: number | null;
  @Column({ type: 'bytea', nullable: true, select: false }) documentContent?: Buffer | null;
  @Index({ unique: true }) @Column({ type: 'varchar', length: 40, nullable: true }) hubId?: string | null;
  @Column({ type: 'uuid', nullable: true }) createdById?: string | null;
  @CreateDateColumn() createdAt: Date;
  @UpdateDateColumn() updatedAt: Date;
}

/** One plan per future season ("2027-28"): the draft the planner page saves as you type. */
@Entity('mgmt_season_plans')
export class MgmtSeasonPlan {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index({ unique: true }) @Column({ type: 'varchar', length: 40 }) season: string;
  @Column({ type: 'jsonb' }) data: Record<string, any>;
  /** The season Apply created, once it has run. */
  @Column({ type: 'uuid', nullable: true }) appliedSeasonId?: string | null;
  @Column({ type: 'uuid', nullable: true }) updatedById?: string | null;
  @CreateDateColumn() createdAt: Date;
  @UpdateDateColumn() updatedAt: Date;
}

/** A finalised, numbered copy of a plan. Never edited: a change makes the next version. */
@Entity('mgmt_season_plan_versions')
@Unique('UQ_mgmt_plan_version', ['planId', 'version'])
export class MgmtSeasonPlanVersion {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column({ type: 'uuid' }) planId: string;
  @ManyToOne(() => MgmtSeasonPlan, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'planId' }) plan: MgmtSeasonPlan;
  @Column({ type: 'int' }) version: number;
  @Column({ type: 'jsonb' }) data: Record<string, any>;
  @Column({ type: 'timestamptz' }) finalisedAt: Date;
  @Column({ type: 'uuid', nullable: true }) finalisedById?: string | null;
  @Column({ type: 'timestamptz', nullable: true }) appliedAt?: Date | null;
  @Column({ type: 'uuid', nullable: true }) appliedById?: string | null;
  /** What the last Apply created or found already there. */
  @Column({ type: 'jsonb', nullable: true }) applyReport?: Record<string, any> | null;
  @CreateDateColumn() createdAt: Date;
}

export const PLAYBOOK_SECTIONS = ['CALL_GUIDE', 'POLICY', 'RULING', 'HOW_TO', 'ROLE_GUIDE'] as const;
export type PlaybookSection = (typeof PLAYBOOK_SECTIONS)[number];

/**
 * Reference content, edited by management, read by role. "What to say" may hold live values
 * written as {{trainingNow}}, {{cutoffs}}, {{nextTerm}}, {{saving23}}, {{price:U10:2:T1}} or
 * {{policy:P2}}; they are filled in from the system each time the entry is read.
 */
@Entity('mgmt_playbook_entries')
export class MgmtPlaybookEntry {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column({ type: 'varchar', length: 12 }) section: PlaybookSection;
  @Index() @Column({ type: 'varchar', length: 80 }) topic: string;
  @Column({ type: 'text' }) question: string;
  @Column({ type: 'text', nullable: true }) say?: string | null;
  @Column({ type: 'text', nullable: true }) know?: string | null;
  /** Role slugs that see it. Empty = everyone with playbook.view. */
  @Column({ type: 'text', array: true, default: () => "'{}'" }) audience: string[];
  @Column({ type: 'text', nullable: true }) source?: string | null;
  @Column({ type: 'date', nullable: true }) sourceDate?: string | null;
  @Column({ type: 'int', default: 0 }) sortOrder: number;
  @Column({ default: true }) isActive: boolean;
  /** The decision this ruling was answered in. */
  @Column({ type: 'uuid', nullable: true }) decisionId?: string | null;
  /** Stable key from the hub export (policy:P2, guide:12, ws:coaches), so a reload updates in place. */
  @Index({ unique: true }) @Column({ type: 'varchar', length: 60, nullable: true }) hubKey?: string | null;
  @Column({ type: 'uuid', nullable: true }) updatedById?: string | null;
  @CreateDateColumn() createdAt: Date;
  @UpdateDateColumn() updatedAt: Date;
}
