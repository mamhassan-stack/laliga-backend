import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app-setup';
import { termWeeks, normalisePlan } from '../src/modules/management/planner';

/** The Management hub (Mahmoud's brief, 27 Nov 2026): permissions, tasks, payables, Playbook, planner Apply. */
describe('Management hub (e2e)', () => {
  let app: INestApplication;
  let http: any;
  let admin: string, coach: string, gen: string, fin: string, genId: string;
  const uniq = Date.now();
  const H = (t: string) => ({ Authorization: `Bearer ${t}` });
  const api = (t: string) => ({
    get: (p: string) => request(http).get('/api/v1' + p).set(H(t)),
    post: (p: string, b: any = {}) => request(http).post('/api/v1' + p).set(H(t)).send(b),
    patch: (p: string, b: any = {}) => request(http).patch('/api/v1' + p).set(H(t)).send(b),
    del: (p: string) => request(http).delete('/api/v1' + p).set(H(t)),
  });

  beforeAll(async () => {
    const m = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(m.createNestApplication({ bodyParser: false }));
    await app.init();
    http = app.getHttpServer();
    const login = async (email: string, password: string) => (await request(http).post('/api/v1/auth/login').send({ email, password }).expect(201)).body.accessToken;
    admin = await login('admin@laligaacademy.local', 'Admin@12345');
    coach = await login('sergio@laligaacademy.local', 'Coach@12345');
    const roles = (await api(admin).get('/roles').expect(200)).body;
    const make = async (slug: string, name: string) => {
      const pw = `Mgmt-${uniq}-${slug}`;
      const u = (await api(admin).post('/users', { fullName: `${name} ${uniq}`, email: `${slug}${uniq}@example.com`, roleId: roles.find((r: any) => r.slug === slug).id, password: pw }).expect(201)).body;
      return { id: u.id, token: await login(u.email, pw) };
    };
    const g = await make('general-admin', 'Maureen'); gen = g.token; genId = g.id;
    fin = (await make('finance', 'Farook')).token;
  }, 90000);
  afterAll(async () => { await app.close(); });

  it('gives each role only its pages: Maureen the Playbook from day one; coaches the Playbook only', async () => {
    // General Admin (Maureen): Playbook, calculators, Today, own tasks; not payables or the planner.
    await api(gen).get('/management/playbook').expect(200);
    await api(gen).get('/management/today').expect(200);
    await api(gen).get('/management/payables').expect(403);
    await api(gen).get('/management/plans').expect(403);
    const q = (await api(gen).get('/management/playbook/quote/late-joiner?category=U10&sessionsPerWeek=2&package=T1&startDate=2026-08-31').expect(200)).body;
    expect(q).toMatchObject({ ok: true, prorated: false });
    expect(q.amount).toBe(q.fullPrice);
    // Finance: payables, no planner. (The Finance recap was dropped, 29 Nov 2026.)
    await api(fin).get('/management/finance-recap').expect(404);
    await api(fin).get('/management/payables').expect(200);
    await api(fin).get('/management/plans').expect(403);
    await api(fin).post('/management/payables/00000000-0000-0000-0000-000000000000/approve').expect(403);   // approval: Super Admin only
    // Coach: Playbook only, and no calculators (no fees).
    await api(coach).get('/management/playbook').expect(200);
    await api(coach).get('/management/today').expect(403);
    await api(coach).get('/management/playbook/quote/late-joiner?category=U10&sessionsPerWeek=2&package=T1&startDate=2026-09-14').expect(403);
  });

  it('shows Playbook entries by audience, fills live values and keeps the refund policy word for word', async () => {
    const money = (await api(admin).post('/management/playbook', { section: 'CALL_GUIDE', topic: 'Fees', question: `How much is Term 1? ${uniq}`, say: 'Term 1 is {{price:U10:2:T1}}. {{nextTerm}}', audience: ['general-admin', 'finance'] }).expect(201)).body;
    const all = (await api(admin).post('/management/playbook', { section: 'CALL_GUIDE', topic: 'Training', question: `When is training? ${uniq}`, say: '{{trainingNow}}' }).expect(201)).body;
    const forGen = (await api(gen).get(`/management/playbook?search=${uniq}`).expect(200)).body.entries;
    expect(forGen.map((e: any) => e.id).sort()).toEqual([money.id, all.id].sort());
    expect(forGen.find((e: any) => e.id === money.id).say).toMatch(/^Term 1 is AED [\d,]+\./);
    expect(forGen.find((e: any) => e.id === all.id).say).toMatch(/^Training is from /);
    const forCoach = (await api(coach).get(`/management/playbook?search=${uniq}`).expect(200)).body;
    expect(forCoach.entries.map((e: any) => e.id)).toEqual([all.id]);
    expect(forCoach.calculators).toEqual({ lateJoiner: false, instalments: false });
    // Only management edits; the policy is never reworded here.
    await api(gen).patch(`/management/playbook/${all.id}`, { know: 'x' }).expect(403);
    const pol = (await api(admin).post('/management/playbook', { section: 'POLICY', topic: 'Cancellations and refunds', question: `P ${uniq}`, say: 'A bank charge of 3% will be deducted.' }).expect(201)).body;
    expect((await api(admin).patch(`/management/playbook/${pol.id}`, { say: 'Reworded' }).expect(400)).body.message).toMatch(/word for word/);
    await api(admin).del(`/management/playbook/${pol.id}`).expect(400);
  });

  it('lets Maureen see and tick only her own tasks; management sees all', async () => {
    const mine = (await api(admin).post('/management/tasks', { title: `Call the parents ${uniq}`, ownerId: genId, urgency: 'NOW', dueDate: '2026-11-01' }).expect(201)).body;
    const other = (await api(admin).post('/management/tasks', { title: `Venue follow-up ${uniq}`, urgency: 'SOON' }).expect(201)).body;
    const seen = (await api(gen).get(`/management/tasks?search=${uniq}`).expect(200)).body.map((t: any) => t.id);
    expect(seen).toEqual([mine.id]);
    expect((await api(gen).post(`/management/tasks/${mine.id}/done`, { done: true }).expect(200)).body.status).toBe('DONE');
    await api(gen).post(`/management/tasks/${other.id}/done`, { done: true }).expect(403);
    await api(gen).del(`/management/tasks/${mine.id}`).expect(403);
    const all = (await api(admin).get(`/management/tasks?search=${uniq}&status=ALL`).expect(200)).body.map((t: any) => t.id);
    expect(all.sort()).toEqual([mine.id, other.id].sort());
    // Decisions: an answered ruling becomes a Playbook ruling.
    const d = (await api(admin).post('/management/decisions', { kind: 'RULING', question: `Refund after a move abroad? ${uniq}` }).expect(201)).body;
    await api(gen).post(`/management/decisions/${d.id}/answer`, { answer: 'No' }).expect(403);
    const a = (await api(admin).post(`/management/decisions/${d.id}/answer`, { answer: 'Balance of the remaining sessions, in cash.' }).expect(200)).body;
    expect(a.status).toBe('ANSWERED');
    const r = (await api(admin).get(`/management/playbook?section=RULING&search=${uniq}`).expect(200)).body.entries;
    expect(r[0]).toMatchObject({ section: 'RULING', say: 'Balance of the remaining sessions, in cash.', decisionId: d.id });
  });

  it('keeps management reminders in the one calendar but out of everyone else\'s list', async () => {
    const e = (await api(admin).post('/management/reminders', { title: `Pay the venue ${uniq}`, startDate: '2027-01-10', concerns: 'Accounts', repeatRule: 'TERMLY' }).expect(201)).body;
    expect(e).toMatchObject({ kind: 'MANAGEMENT', noTraining: false, concerns: 'Accounts', repeatRule: 'TERMLY' });
    const listed = (await api(coach).get('/academy-events?from=2027-01-01&to=2027-01-31').expect(200)).body.map((x: any) => x.id);
    expect(listed).not.toContain(e.id);
    await api(coach).get('/academy-events?kind=MANAGEMENT').expect(403);
    await api(admin).post('/academy-events', { kind: 'MANAGEMENT', title: 'Sneaky', startDate: '2027-01-10' }).expect(403);
    expect((await api(gen).get('/management/reminders?from=2027-01-01&to=2027-01-31').expect(200)).body.map((x: any) => x.id)).toContain(e.id);
  });

  it('records payables with an approval step and no effect on revenue', async () => {
    const before = (await api(admin).get('/dashboard/overview').expect(200)).body.finance?.revenue?.total;
    const s = (await api(fin).post('/management/suppliers', { name: `Kit Co ${uniq}`, group: 'SUPPLIER', contacts: [{ name: 'Javid', email: 'kit@example.com' }] }).expect(201)).body;
    const p = (await api(fin).post('/management/payables', { supplierId: s.id, what: 'Match kits', amount: 1050, status: 'AWAITING_APPROVAL', dueDate: '2026-12-01' }).expect(201)).body;
    await api(fin).post('/management/payables', { supplierId: s.id, what: 'x', status: 'APPROVED' }).expect(400);
    const ok = (await api(admin).post(`/management/payables/${p.id}/approve`).expect(200)).body;
    expect(ok.status).toBe('APPROVED');
    expect(ok.approvedBy).toBeTruthy();
    // A new amount needs approving again; paid ones stay on record.
    expect((await api(fin).patch(`/management/payables/${p.id}`, { amount: 1100 }).expect(200)).body).toMatchObject({ status: 'AWAITING_APPROVAL', approvedBy: null });
    expect((await api(fin).patch(`/management/payables/${p.id}`, { status: 'PAID' }).expect(200)).body.paidOn).toBeTruthy();
    await api(fin).del(`/management/payables/${p.id}`).expect(400);
    // A PDF only.
    await api(fin).post(`/management/payables/${p.id}/document`, { name: 'x.pdf', base64: Buffer.from('not a pdf').toString('base64') }).expect(400);
    await api(fin).post(`/management/payables/${p.id}/document`, { name: 'inv.pdf', base64: Buffer.from('%PDF-1.4 test').toString('base64') }).expect(200);
    await api(fin).get(`/management/payables/${p.id}/document`).expect(200).expect('Content-Type', /pdf/);
    const after = (await api(admin).get('/dashboard/overview').expect(200)).body.finance?.revenue?.total;
    expect(after).toBe(before);
  });

  it('finalises a plan into numbered versions and applies one as a new, inactive season, safely twice', async () => {
    const year = 2100 + (uniq % 800);
    const season = `${year}-01`;
    const name = `Season Plan ${uniq}`;
    const active = (await api(admin).get('/seasons').expect(200)).body.find((s: any) => s.isActive);
    const plan = (await api(admin).post('/management/plans', { season }).expect(201)).body;
    await api(gen).post('/management/plans', { season: '2099-00' }).expect(403);
    await api(admin).post(`/management/plans/${plan.id}/start-teams`).expect(200);
    const withPrices = (await api(admin).post(`/management/plans/${plan.id}/start-prices`).expect(200)).body;
    expect(withPrices.data.teams.length).toBeGreaterThan(0);
    expect(withPrices.data.rates.length).toBeGreaterThan(0);
    const data = { ...withPrices.data, seasonName: name,
      cal: { ...withPrices.data.cal, t1a: '2090-08-28', t1b: '2090-12-08', t2a: '2091-01-08', t2b: '2091-03-09', t3a: '2091-03-19', t3b: '2091-05-25', ramA: '2091-01-15', ramB: '2091-02-14' },
      breaks: [{ name: 'Mid-term', from: '2090-10-16', to: '2090-10-20' }] };
    await api(admin).patch(`/management/plans/${plan.id}`, { data }).expect(200);
    const v1 = (await api(admin).post(`/management/plans/${plan.id}/finalise`).expect(200)).body;
    const v2 = (await api(admin).post(`/management/plans/${plan.id}/finalise`).expect(200)).body;
    expect([v1.version, v2.version]).toEqual([1, 2]);
    await api(admin).get(`/management/plan-versions/${v2.id}/pdf`).expect(200).expect('Content-Type', /pdf/);
    // Only the latest version, only with the typed confirmation, only for planner.apply.
    await api(admin).post(`/management/plan-versions/${v1.id}/apply`, { confirm: `APPLY ${name}` }).expect(400);
    await api(admin).post(`/management/plan-versions/${v2.id}/apply`, { confirm: 'yes' }).expect(400);
    await api(fin).post(`/management/plan-versions/${v2.id}/apply`, { confirm: `APPLY ${name}` }).expect(403);
    const r1 = (await api(admin).post(`/management/plan-versions/${v2.id}/apply`, { confirm: `APPLY ${name}` }).expect(200)).body;
    expect(r1.created.length).toBeGreaterThan(5);
    const made = (await api(admin).get('/seasons').expect(200)).body.find((s: any) => s.name === name);
    expect(made.isActive).toBe(false);
    expect((await api(admin).get('/seasons').expect(200)).body.find((s: any) => s.isActive).id).toBe(active.id);   // current season untouched
    const terms = (await api(admin).get(`/terms?seasonId=${made.id}`).expect(200)).body;
    const weeks = termWeeks(normalisePlan(data, season)).map((w) => w.length);
    expect(terms.map((t: any) => [t.name, t.weeks])).toEqual([['Term 1', weeks[0]], ['Term 2', weeks[1]], ['Term 3', weeks[2]]]);
    expect(weeks[0]).toBeGreaterThan(10);
    const list = (await api(admin).get(`/price-list?seasonId=${made.id}`).expect(200)).body;
    expect(list.tiers.flatMap((t: any) => t.rows).length).toBe(withPrices.data.rates.length);
    // Again: nothing new, everything reported as already there.
    const r2 = (await api(admin).post(`/management/plan-versions/${v2.id}/apply`, { confirm: `APPLY ${name}` }).expect(200)).body;
    expect(r2.created).toEqual([]);
    expect(r2.existing.length).toBe(r1.created.length);
    // A season with that name the plan didn't make is never written into.
    const other = (await api(admin).post('/management/plans', { season: `${year}-02` }).expect(201)).body;
    await api(admin).patch(`/management/plans/${other.id}`, { data: { ...data, season: other.season } }).expect(200);
    const ov = (await api(admin).post(`/management/plans/${other.id}/finalise`).expect(200)).body;
    await api(admin).post(`/management/plan-versions/${ov.id}/apply`, { confirm: `APPLY ${name}` }).expect(403);
    const audit = (await api(admin).get('/audit-logs?action=planner.apply').expect(200)).body;
    expect(JSON.stringify(audit)).toContain('planner.apply');
  });

  it('builds Today from the system: the season chart, the school calendar and only the important dates', async () => {
    const t = (await api(admin).get('/management/today').expect(200)).body;
    expect(t.season.term ?? t.season.next).toBeTruthy();
    expect(t.season.training.source).toBeTruthy();
    expect(t.money).toBeTruthy();
    expect((await api(gen).get('/management/today').expect(200)).body.planner).toBeNull();   // no planner.view
    expect(t.chart.terms.length).toBeGreaterThan(0);
    expect(t.coming.length).toBeLessThanOrEqual(8);
    expect(t.coming.every((c: any) => ['term', 'closure', 'holiday', 'ramadan', 'key', 'competition'].includes(c.kind))).toBe(true);
    // A school date is drawn and listed, never a closure, and stays out of the general calendar list.
    const sd = (await api(admin).post('/management/reminders', { kind: 'SCHOOL', title: `Exams ${uniq}`, startDate: t.today, concerns: 'Ministry calendar', notes: 'Training as normal' }).expect(201)).body;
    expect(sd).toMatchObject({ kind: 'SCHOOL', noTraining: false, important: false });
    const t2 = (await api(admin).get('/management/today').expect(200)).body;
    expect(t2.schoolDates.map((x: any) => x.id)).toContain(sd.id);
    expect(t2.chart.school.map((x: any) => x.id)).toContain(sd.id);
    expect((await api(coach).get(`/academy-events?from=${t.today}&to=${t.today}`).expect(200)).body.map((x: any) => x.id)).not.toContain(sd.id);
    // Only key dates marked important reach Coming up.
    const plain = (await api(admin).post('/management/reminders', { title: `Plain ${uniq}`, startDate: t.today }).expect(201)).body;
    const star = (await api(admin).post('/management/reminders', { title: `Star ${uniq}`, startDate: t.today, important: true }).expect(201)).body;
    const t3 = (await api(admin).get('/management/today').expect(200)).body;
    const coming = JSON.stringify(t3.coming);
    expect(coming).not.toContain(`Plain ${uniq}`);
    expect(t3.coming.length === 8 || coming.includes(`Star ${uniq}`)).toBe(true);
    await api(admin).patch(`/management/reminders/${plain.id}`, { important: true }).expect(200);
    await api(admin).del(`/management/reminders/${star.id}`).expect(200);
  });
});
