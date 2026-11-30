/**
 * Load Mahmoud's Management Hub export (the seed/*.json files, 27 Nov 2026) into the Management
 * tables. Dry run by default: it reads everything, matches owners and suppliers, and prints what
 * it would create, update or skip. Add --apply to write, in one transaction.
 *
 *   npm run management:load -- --dir ./seed            (dry run)
 *   npm run management:load -- --dir ./seed --apply     (write)
 *
 * Safe to run again with a fresh export: rows are matched by the hub's own ids (t-01, q-01,
 * p-01), Playbook entries by a stable key (guide:12, policy:P2, ruling:3, ws:coaches), suppliers
 * by name, key dates and school dates by kind, title and date. Rehearse on a copy (a Neon branch) first, as for every
 * import. The export holds supplier amounts and business contacts: keep it out of the repository.
 *
 * What it never does: load the team and coach rows of people.json (they are Users), touch the
 * fees, terms, pitch periods or teams (the system holds them), or mark a date as a closure
 * (closures change the training schedule and stay with Operations on the academy calendar). The Ministry
 * school calendar is loaded in full as its own kind (SCHOOL), for the season chart and Today's school table.
 */
import 'reflect-metadata';
import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';
import { AppDataSource } from '../database/data-source';
import {
  AcademyEvent, AcademyEventKind, MgmtDecision, MgmtPayable, MgmtPlaybookEntry, MgmtSeasonPlan, MgmtSupplier, MgmtTask, User,
} from '../database/entities';
import { hubLiveToText } from '../modules/management/live-text';
import { blankPlan, normalisePlan } from '../modules/management/planner';

dotenv.config();

const args = process.argv.slice(2);
const dirAt = args.indexOf('--dir');
const DIR = dirAt >= 0 && args[dirAt + 1] ? args[dirAt + 1] : './seed';
const APPLY = args.includes('--apply');

const isDate = (s: any) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const str = (v: any) => (v == null ? '' : String(v)).trim();
const read = (f: string) => {
  const p = path.join(DIR, f);
  if (!fs.existsSync(p)) { console.log(`  (no ${f})`); return null; }
  return JSON.parse(fs.readFileSync(p, 'utf8'));
};
const joinList = (v: any) => (Array.isArray(v) ? v.map((x) => `- ${str(x)}`).join('\n') : str(v));

/** Roles that see money (the call guide's fees, payments and refunds). Coaches never do. */
const MONEY_ROLES = ['general-admin', 'finance', 'sales'];
const MONEY_TOPICS = ['Fees', 'Paying', 'Cancelling'];
/** Who reads the how-to notes to start with (management edits it per entry). */
const HOWTO_ROLES = ['general-admin', 'finance'];

/** Key dates that start as "important": the season's own dates, the sales windows and the notice cut-offs. */
const importantKeyDate = (d: any) => str(d.cat) === 'season' || /sales window|written notice/i.test(str(d.title));

const STATUS_MAP: Record<string, MgmtPayable['status']> = {
  outstanding: 'OUTSTANDING', 'pending-approval': 'AWAITING_APPROVAL', quoted: 'QUOTED', receivable: 'RECEIVABLE', paid: 'PAID', unknown: 'OUTSTANDING',
};

async function run() {
  if (!fs.existsSync(DIR)) throw new Error(`No folder ${DIR}. Pass --dir <folder with the seed JSON files>.`);
  const ds = await AppDataSource.initialize();
  const host = (() => { try { return new URL(process.env.DATABASE_URL || '').host; } catch { return '?'; } })();
  console.log(`${APPLY ? 'LOADING' : 'DRY RUN (add --apply to write)'} from ${path.resolve(DIR)} into ${host}`);
  const report: Record<string, { create: number; update: number; skip: string[] }> = {};
  const note = (k: string) => (report[k] ??= { create: 0, update: 0, skip: [] });

  const qr = ds.createQueryRunner();
  await qr.connect();
  await qr.startTransaction();
  const m = qr.manager;
  try {
    const users = await m.find(User, { where: { isActive: true } as any });
    const userByFirst = (name: string) => {
      const n = str(name).toLowerCase();
      if (!n) return null;
      const hits = users.filter((u) => u.fullName.toLowerCase() === n || u.fullName.toLowerCase().split(/\s+/)[0] === n);
      return hits.length === 1 ? hits[0] : null;
    };
    const upsert = async <T extends { id?: string }>(entity: any, where: any, fields: Partial<T>, key: string) => {
      const have = await m.findOne(entity, { where });
      if (have) { await m.update(entity, (have as any).id, fields as any); note(key).update++; return have as any; }
      note(key).create++;
      return m.save(entity, m.create(entity, { ...where, ...fields } as any));
    };

    // ---- Tasks
    const unmatched = new Map<string, number>();
    for (const t of read('tasks.json') ?? []) {
      const owner = userByFirst(t.owner);
      if (t.owner && !owner) unmatched.set(str(t.owner), (unmatched.get(str(t.owner)) ?? 0) + 1);
      const detail = [str(t.detail), t.amount != null ? `Amount: AED ${Number(t.amount).toLocaleString('en-GB')}` : ''].filter(Boolean).join('\n\n');
      await upsert<MgmtTask>(MgmtTask, { hubId: t.id }, {
        title: str(t.title).slice(0, 200), detail: detail || null, ownerId: owner?.id ?? null, ownerName: owner ? null : (str(t.owner) || null),
        party: str(t.party) || null, urgency: (str(t.urgency).toUpperCase() || 'SOON') as any, dueDate: isDate(t.due) ? t.due : null,
        workstream: str(t.ws) || null, source: str(t.source) || null,
        status: t.status === 'done' ? 'DONE' : 'OPEN', doneAt: t.status === 'done' && t.doneAt ? new Date(t.doneAt) : null,
      }, 'tasks');
    }
    for (const [name, n] of unmatched) note('tasks').skip.push(`owner "${name}" on ${n} task${n === 1 ? '' : 's'}: kept as a name (no single staff user called that; set the owner later)`);

    // ---- Decisions (the export's open questions)
    for (const q of read('questions.json') ?? []) {
      const answered = q.status === 'resolved' || !!str(q.answer);
      await upsert<MgmtDecision>(MgmtDecision, { hubId: q.id }, {
        kind: (str(q.kind).toUpperCase() || 'QUESTION') as any, question: str(q.q), context: str(q.why) || null, withWho: str(q.ask) || null,
        workstream: str(q.ws) || null, status: answered ? 'ANSWERED' : 'OPEN', answer: str(q.answer) || null,
        answeredAt: answered && q.resolvedAt ? new Date(q.resolvedAt) : null,
      }, 'decisions');
    }

    // ---- Management reminders (key dates) in the academy calendar
    for (const d of read('dates.json') ?? []) {
      if (!isDate(d.start)) { note('reminders').skip.push(`${d.id}: "${d.title}" has no start date`); continue; }
      const notes = [str(d.note), d.certainty ? `Certainty: ${d.certainty}` : '', d.remind ? `Remind: ${d.remind}` : '', d.source ? `Source: ${d.source}` : ''].filter(Boolean).join('\n');
      const repeat = ['weekly', 'monthly', 'termly', 'yearly'].includes(str(d.repeat).toLowerCase()) ? str(d.repeat).toUpperCase() : null;
      const where = { kind: AcademyEventKind.MANAGEMENT, title: str(d.title).slice(0, 255), startDate: d.start };
      const fields = { endDate: isDate(d.end) ? d.end : d.start, notes: notes || null, concerns: str(d.cat) || null, repeatRule: repeat, noTraining: false };
      // "Important" (shown under Today → Coming up) is set once, on the first load; a later load never resets it.
      if (await m.findOne(AcademyEvent, { where })) await upsert<AcademyEvent>(AcademyEvent, where, fields, 'reminders');
      else await upsert<AcademyEvent>(AcademyEvent, where, { ...fields, important: importantKeyDate(d) }, 'reminders');
    }

    // ---- The Ministry school calendar, all of it, as its own kind (never a closure: closures stay with Operations)
    for (const c of read('calendar-school-and-academy-dates.json') ?? []) {
      if (!isDate(c.from)) continue;
      await upsert<AcademyEvent>(AcademyEvent, { kind: AcademyEventKind.SCHOOL, title: str(c.what).slice(0, 255), startDate: c.from }, {
        endDate: isDate(c.to) ? c.to : c.from, noTraining: false, concerns: str(c.whoseDate).slice(0, 120) || null, notes: str(c.atTheAcademy) || null,
      }, 'school dates');
    }

    // ---- Suppliers and contacts (team and coach rows are Users and are never loaded)
    const people: any[] = read('people.json') ?? [];
    const byOrg = new Map<string, any[]>();
    for (const p of people.filter((x) => !['team', 'coach'].includes(x.group))) {
      const name = (str(p.org) || str(p.name)).split(',')[0].trim().slice(0, 160);
      if (!byOrg.has(name)) byOrg.set(name, []);
      byOrg.get(name)!.push(p);
    }
    note('contacts skipped').skip.push(`${people.filter((x) => ['team', 'coach'].includes(x.group)).length} team and coach rows (they are staff users)`);
    for (const [name, rows] of byOrg) {
      const group = ({ venue: 'VENUE', supplier: 'SUPPLIER', league: 'LEAGUE' } as any)[rows[0].group] ?? 'OTHER';
      const contacts = rows.map((p) => ({ name: str(p.name), role: str(p.role) || null, email: str(p.email) || null, phone: str(p.phone) || null, notes: str(p.what) || null }));
      const have = await m.findOne(MgmtSupplier, { where: { name } });
      if (have) {
        const keep = (have.contacts || []).filter((c) => !contacts.some((x) => x.name === c.name));
        await m.update(MgmtSupplier, have.id, { group, contacts: [...keep, ...contacts] as any });
        note('suppliers').update++;
      } else {
        await m.save(MgmtSupplier, m.create(MgmtSupplier, { name, group, contacts, supplies: null, isActive: true }));
        note('suppliers').create++;
      }
    }

    // ---- Payables
    const suppliers = await m.find(MgmtSupplier);
    const findSupplier = (party: string) => {
      const p = party.toLowerCase(), first = p.split('/')[0].trim();
      return suppliers.find((s) => s.name.toLowerCase() === p)
        ?? suppliers.find((s) => s.name.toLowerCase().startsWith(p) || p.startsWith(s.name.toLowerCase()))
        ?? suppliers.find((s) => first.length >= 4 && s.name.toLowerCase().includes(first));
    };
    for (const p of read('payables.json') ?? []) {
      const party = str(p.party) || 'Unknown supplier';
      let s = findSupplier(party);
      if (!s) {
        s = await m.save(MgmtSupplier, m.create(MgmtSupplier, { name: party.slice(0, 160), group: 'OTHER', contacts: [], isActive: true }));
        suppliers.push(s);
        note('suppliers').create++;
        note('payables').skip.push(`${p.id}: no contact for "${party}", supplier created with no contact details`);
      }
      const status = STATUS_MAP[str(p.status)] ?? 'OUTSTANDING';
      const notes = [p.status === 'unknown' ? 'Status unknown in the hub export: check.' : '', str(p.note)].filter(Boolean).join(' ');
      await upsert<MgmtPayable>(MgmtPayable, { hubId: p.id }, {
        supplierId: s.id, what: str(p.what), amount: p.amount != null && p.amount !== '' ? Number(p.amount).toFixed(2) : null,
        reference: str(p.ref) || null, dueDate: isDate(p.due) ? p.due : null, status, notes: notes || null, source: str(p.source) || null,
      }, 'payables');
    }

    // ---- Playbook: call guide, refund policy word for word, rulings, workstream notes
    const guide: any[] = read('playbook-call-guide.json') ?? [];
    for (const [i, e] of guide.entries()) {
      const money = MONEY_TOPICS.includes(str(e.topic));
      await upsert<MgmtPlaybookEntry>(MgmtPlaybookEntry, { hubKey: `guide:${i + 1}` }, {
        section: 'CALL_GUIDE', topic: str(e.topic).slice(0, 80) || 'General', question: str(e.question), say: hubLiveToText(e.say) || null,
        know: typeof e.know === 'string' ? e.know : null, audience: money ? MONEY_ROLES : [], sortOrder: (i + 1) * 10, isActive: true,
        source: 'Management Hub call guide', sourceDate: '2026-11-27',
      }, 'playbook');
    }
    const policy = read('playbook-refund-policy-verbatim.json') ?? {};
    for (const [i, [k, text]] of Object.entries(policy).entries()) {
      await upsert<MgmtPlaybookEntry>(MgmtPlaybookEntry, { hubKey: `policy:${k}` }, {
        section: 'POLICY', topic: 'Cancellations and refunds', question: `Website Terms, paragraph ${k}`, say: String(text), know: null,
        audience: MONEY_ROLES, sortOrder: (i + 1) * 10, isActive: true, source: 'laligaacademyabudhabi.com Terms, "Cancelations and Refunds", word for word', sourceDate: '2026-11-23',
      }, 'playbook');
    }
    for (const [i, r] of (read('playbook-house-rulings.json') ?? []).entries()) {
      await upsert<MgmtPlaybookEntry>(MgmtPlaybookEntry, { hubKey: `ruling:${i + 1}` }, {
        section: 'RULING', topic: 'Refund rulings', question: str(r.situation), say: str(r.ruling), know: r.paidAs ? `Paid as: ${str(r.paidAs)}` : null,
        audience: MONEY_ROLES, sortOrder: (i + 1) * 10, isActive: true, source: "Mahmoud's rulings, 24 and 25 November 2026", sourceDate: '2026-11-25',
      }, 'playbook');
    }
    for (const [i, w] of (read('playbook-workstreams.json') ?? []).entries()) {
      const know = [
        w.lead ? `Lead: ${str(w.lead)}` : '', w.withWho ? `With: ${str(w.withWho)}` : '', w.rhythm ? `Rhythm: ${str(w.rhythm)}` : '',
        w.what ? `What it is: ${str(w.what)}` : '', w.now ? `Where it stands: ${str(w.now)}` : '',
        w.how ? `Steps:\n${joinList(w.how)}` : '', w.portal ? `Screens: ${str(w.portal)}` : '', w.watch ? `Watch:\n${joinList(w.watch)}` : '',
      ].filter(Boolean).join('\n\n');
      await upsert<MgmtPlaybookEntry>(MgmtPlaybookEntry, { hubKey: `ws:${str(w.key)}` }, {
        section: 'HOW_TO', topic: str(w.name).slice(0, 80) || str(w.key), question: `How ${str(w.name) || str(w.key)} runs`, say: null, know,
        audience: HOWTO_ROLES, sortOrder: (i + 1) * 10, isActive: true,
        source: 'Management Hub workstream notes (from Karim\'s emails and the season workbook, Nov 2026): starting text, to be edited', sourceDate: '2026-11-27',
      }, 'playbook');
    }

    // ---- The 2027-28 plan draft (only if there is no plan for that season yet)
    const sp = read('season-plan-2027-28.json');
    if (sp) {
      const season = str(sp.season) || '2027-28';
      if (await m.findOne(MgmtSeasonPlan, { where: { season } })) note('season plan').skip.push(`${season}: a plan already exists, left as it is`);
      else {
        const d = normalisePlan(sp, season);
        // The export's bands carry no age categories; take them from the blank plan's bands of the same name.
        const blank = blankPlan(season);
        d.rates = d.rates.map((r) => ({ ...r, categories: r.categories ?? blank.rates.find((b) => b.band === r.band)?.categories ?? [] }));
        await m.save(MgmtSeasonPlan, m.create(MgmtSeasonPlan, { season, data: d as any }));
        note('season plan').create++;
      }
    }

    for (const [k, r] of Object.entries(report)) {
      console.log(`  ${k.padEnd(16)} create ${String(r.create).padStart(3)} · update ${String(r.update).padStart(3)}${r.skip.length ? ` · notes ${r.skip.length}` : ''}`);
      r.skip.forEach((s) => console.log(`      - ${s}`));
    }
    if (APPLY) { await qr.commitTransaction(); console.log('Written.'); }
    else { await qr.rollbackTransaction(); console.log('Dry run: nothing written.'); }
  } catch (e) {
    await qr.rollbackTransaction();
    throw e;
  } finally {
    await qr.release();
    await ds.destroy();
  }
}

run().catch((e) => { console.error(e.message || e); process.exit(1); });
