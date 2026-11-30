import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

/**
 * THE ONE FILE TO ADAPT when this module moves to a codebase that has the newer screens.
 *
 * The brief reads three things from screens that are not in every copy of this backend:
 *   - Settings → Training hours (the training window in force, the next change, Ramadan dates)
 *   - Settings → Instalment policy / POST /instalments/suggest (an instalment quote)
 *   - Operations → Coach attendance (part-time coach days with sessions and no mark)
 * and Apply writes the training-hours windows for the new season.
 *
 * Every other module of the Management hub calls only these methods for those things. Where the
 * screen exists, replace the body with a call to its service (inject it in the constructor and
 * import its module in management.module.ts). Where it doesn't, the defaults below either read
 * the nearest thing this copy holds (team times, the Ramadan event) or say plainly that the
 * figure is not available — they never invent one.
 */

export interface TrainingWindow {
  /** "5:00 to 8:00 pm" — the window in force today. */
  now: string | null;
  /** The next change, if one is known: "From Mon 8 Feb 2027 (Ramadan): 3:00 to 6:00 pm". */
  next: string | null;
  /** Where the figure came from, shown under it. */
  source: string;
}
export interface InstalmentQuote {
  available: boolean;
  reason?: string;
  rows?: Array<{ seq: number; percent: number; amount: number; dueDate: string }>;
}
export interface CoachGaps {
  available: boolean;
  reason?: string;
  rows?: Array<{ coachId: string; name: string; date: string; sessions: number }>;
}
export interface TrainingHoursWindow { from: string; to: string; label: string; start?: string | null; end?: string | null }

const NOT_HERE = (what: string, screen: string) => `${what} comes from ${screen}, which this copy of the system doesn't have.`;

const hm = (t?: string | null) => {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  const h12 = ((h + 11) % 12) + 1;
  return `${h12}:${String(m).padStart(2, '0')}`;
};
const ampm = (t?: string | null) => (t && Number(t.split(':')[0]) >= 12 ? 'pm' : 'am');

@Injectable()
export class ManagementBridge {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  /** Settings → Training hours. Default: the earliest start and latest end of the active teams, and the Ramadan event. */
  async trainingWindow(today: string): Promise<TrainingWindow> {
    const [r] = await this.ds.query(
      `SELECT min("startTime")::text AS s, max("endTime")::text AS e FROM teams t
       JOIN seasons se ON se.id = t."seasonId" AND se."isActive" WHERE t."isActive" AND t."startTime" IS NOT NULL`);
    const [ram] = await this.ds.query(
      `SELECT title, "startDate"::text AS "startDate", "endDate"::text AS "endDate", notes FROM academy_events
       WHERE title ILIKE '%ramadan%' AND kind <> 'MANAGEMENT' AND "endDate" >= $1 ORDER BY "startDate" LIMIT 1`, [today]);
    const now = r?.s && r?.e ? `${hm(r.s)} to ${hm(r.e)} ${ampm(r.e)}` : null;
    let next: string | null = null;
    if (ram) next = ram.startDate <= today
      ? `Ramadan timetable until ${ram.endDate}${ram.notes ? ` (${ram.notes})` : ''}`
      : `From ${ram.startDate}: ${ram.title}${ram.notes ? ` (${ram.notes})` : ''}`;
    return { now, next, source: 'Teams (start and end times) and the academy calendar' };
  }

  /** Settings → Instalment policy (POST /instalments/suggest). Not in this copy. */
  async instalmentQuote(_q: { total: number; startDate?: string | null; count?: number | null }): Promise<InstalmentQuote> {
    return { available: false, reason: NOT_HERE('The instalment quote', 'Settings → Instalment policy') };
  }

  /** Operations → Coach attendance: part-time coach days this week with sessions and no mark. Not in this copy. */
  async coachDaysUnmarked(_from: string, _to: string): Promise<CoachGaps> {
    return { available: false, reason: NOT_HERE('Coach days without a mark', 'Operations → Coach attendance') };
  }

  /**
   * Apply: write the new season's training-hours windows (per term, and Ramadan).
   * Default: nothing to write to, so it reports them as not created.
   */
  async writeTrainingHours(_seasonId: string, windows: TrainingHoursWindow[]): Promise<{ created: string[]; skipped: string[] }> {
    return { created: [], skipped: windows.map((w) => `${w.label} (${w.from} to ${w.to}): ${NOT_HERE('Training hours', 'Settings → Training hours')}`) };
  }
}
