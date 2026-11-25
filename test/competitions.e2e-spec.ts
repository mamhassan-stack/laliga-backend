import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app-setup';

/** Competition squads (Karim, 25 Nov 2026): manual squads, players from any age group, statuses, optional fee. */
describe('Competitions (e2e)', () => {
  let app: INestApplication;
  let http: any;
  let admin: string, coach: string;
  const uniq = Date.now();
  const A = () => ({ Authorization: `Bearer ${admin}` });
  const C = () => ({ Authorization: `Bearer ${coach}` });
  let kids: any[] = [];

  beforeAll(async () => {
    const m = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(m.createNestApplication({ bodyParser: false }));
    await app.init();
    http = app.getHttpServer();
    admin = (await request(http).post('/api/v1/auth/login').send({ email: 'admin@laligaacademy.local', password: 'Admin@12345' })).body.accessToken;
    coach = (await request(http).post('/api/v1/auth/login').send({ email: 'sergio@laligaacademy.local', password: 'Coach@12345' })).body.accessToken;
    const g = (await request(http).post('/api/v1/guardians').set(A()).send({
      fullName: `Cup ${uniq}`, email: `cup${uniq}@example.com`, mobile: `+97153${String(uniq).slice(-7)}`,
    }).expect(201)).body;
    for (const [first, dob] of [['Omar', '2015-03-01'], ['Ali', '2014-05-02'], ['Sami', '2013-07-03']]) {
      kids.push((await request(http).post('/api/v1/players').set(A()).send({ guardianId: g.id, firstName: first, lastName: `Cup${uniq}`, gender: 'MALE', dateOfBirth: dob, sendWelcome: false }).expect(201)).body);
    }
  }, 60000);
  afterAll(async () => { await app.close(); });

  it('a coach creates a competition and a mixed-age squad, and picks players from several age groups', async () => {
    const c = (await request(http).post('/api/v1/competitions').set(C()).send({ name: `Mina Cup ${uniq}`, kind: 'MINA_CUP', startDate: '2027-03-25', endDate: '2027-03-27', location: 'Dubai' }).expect(201)).body;
    expect(c).toMatchObject({ kind: 'MINA_CUP', kindLabel: 'Mina Cup', status: 'PLANNED' });
    expect(c.feeAmount).toBeUndefined();                       // coaches never see fees
    const sq = (await request(http).post(`/api/v1/competitions/${c.id}/squads`).set(C()).send({ name: 'Mixed U13/U14', category: 'U14', maxPlayers: 3 }).expect(201)).body;
    const cand = (await request(http).get(`/api/v1/competitions/${c.id}/candidates?search=Cup${uniq}`).set(C()).expect(200)).body;
    expect(cand.map((x: any) => x.id).sort()).toEqual(kids.map((k) => k.id).sort());
    await request(http).post(`/api/v1/competition-squads/${sq.id}/players`).set(C()).send({ playerIds: kids.map((k) => k.id) }).expect(201);
    const d = (await request(http).get(`/api/v1/competitions/${c.id}`).set(C()).expect(200)).body;
    expect(new Set(d.squads[0].players.map((p: any) => p.category)).size).toBeGreaterThan(1);   // different age groups
    expect(d.counts).toEqual({ invited: 3, confirmed: 0, declined: 0 });
    // the same child can't be in two squads of one competition; a full squad refuses more
    const sq2 = (await request(http).post(`/api/v1/competitions/${c.id}/squads`).set(C()).send({ name: 'U12 B' }).expect(201)).body;
    expect((await request(http).post(`/api/v1/competition-squads/${sq2.id}/players`).set(C()).send({ playerIds: [kids[0].id] }).expect(400)).body.message).toMatch(/Already in this competition/);
    // move between squads, set statuses and a note
    const omar = d.squads[0].players.find((p: any) => p.playerId === kids[0].id);
    await request(http).patch(`/api/v1/competition-entries/${omar.id}`).set(C()).send({ squadId: sq2.id, status: 'CONFIRMED', note: 'GK' }).expect(200);
    const ali = d.squads[0].players.find((p: any) => p.playerId === kids[1].id);
    await request(http).patch(`/api/v1/competition-entries/${ali.id}`).set(C()).send({ status: 'DECLINED' }).expect(200);
    const d2 = (await request(http).get(`/api/v1/competitions/${c.id}`).set(C()).expect(200)).body;
    expect(d2.counts).toEqual({ invited: 1, confirmed: 1, declined: 1 });
    expect(d2.squads.find((s: any) => s.id === sq2.id).players[0]).toMatchObject({ playerId: kids[0].id, status: 'CONFIRMED', note: 'GK' });
    // the export lists every player with date of birth
    const csv = (await request(http).get(`/api/v1/competitions/${c.id}/export.csv`).set(C()).expect(200)).text;
    expect(csv).toContain('Date of birth');
    expect(csv).toContain('01/03/2015');
    // a squad with players can't be deleted; the competition is cancelled, not deleted
    await request(http).delete(`/api/v1/competition-squads/${sq2.id}`).set(C()).expect(400);
    await request(http).delete(`/api/v1/competitions/${c.id}`).set(C()).expect(400);
    // done → still cancellable; cancelled → restore, or remove for good
    await request(http).patch(`/api/v1/competitions/${c.id}`).set(C()).send({ status: 'DONE' }).expect(200);
    await request(http).post(`/api/v1/competitions/${c.id}/cancel`).set(C()).send({ reason: 'Postponed by the organisers' }).expect(200);
    await request(http).post(`/api/v1/competition-squads/${sq.id}/players`).set(C()).send({ playerIds: [kids[1].id] }).expect(400);
    expect((await request(http).post(`/api/v1/competitions/${c.id}/restore`).set(C()).expect(200)).body.status).toBe('PLANNED');
    await request(http).post(`/api/v1/competitions/${c.id}/cancel`).set(C()).send({ reason: 'Cancelled for good' }).expect(200);
    await request(http).delete(`/api/v1/competitions/${c.id}`).set(C()).expect(200);
    await request(http).get(`/api/v1/competitions/${c.id}`).set(C()).expect(404);
  });

  it('the office sets a fee and invoices confirmed players once; a coach cannot', async () => {
    const c = (await request(http).post('/api/v1/competitions').set(A()).send({ name: `Abu Dhabi Cup ${uniq}`, kind: 'ABU_DHABI_CUP', feeAmount: 250 }).expect(201)).body;
    expect(c.feeAmount).toBe(250);
    const sq = (await request(http).post(`/api/v1/competitions/${c.id}/squads`).set(A()).send({ name: 'U12 A' }).expect(201)).body;
    await request(http).post(`/api/v1/competition-squads/${sq.id}/players`).set(A()).send({ playerIds: [kids[0].id, kids[1].id], status: 'CONFIRMED' }).expect(201);
    await request(http).post(`/api/v1/competition-squads/${sq.id}/players`).set(A()).send({ playerIds: [kids[2].id] }).expect(201);   // invited
    await request(http).post(`/api/v1/competitions/${c.id}/invoice`).set(C()).expect(403);
    const r = (await request(http).post(`/api/v1/competitions/${c.id}/invoice`).set(A()).expect(200)).body;
    expect(r).toMatchObject({ invoiced: 2, total: 500 });
    expect((await request(http).post(`/api/v1/competitions/${c.id}/invoice`).set(A()).expect(200)).body.invoiced).toBe(0);   // not twice
    const d = (await request(http).get(`/api/v1/competitions/${c.id}`).set(A()).expect(200)).body;
    const omar = d.squads[0].players.find((p: any) => p.playerId === kids[0].id);
    expect(omar.invoice).toMatchObject({ number: expect.any(String), status: 'ISSUED' });
    const inv = (await request(http).get(`/api/v1/invoices/${omar.invoice.id}`).set(A()).expect(200)).body;
    expect(Number(inv.total)).toBe(250);
    expect(inv.lineItems[0]).toMatchObject({ stream: 'ABU_DHABI_CUP' });
    // invoiced: can't be removed or declined until the invoice is cancelled; the fee can't change
    await request(http).delete(`/api/v1/competition-entries/${omar.id}`).set(A()).expect(400);
    await request(http).patch(`/api/v1/competition-entries/${omar.id}`).set(A()).send({ status: 'DECLINED' }).expect(400);
    await request(http).patch(`/api/v1/competitions/${c.id}`).set(A()).send({ feeAmount: 300 }).expect(400);
    // a coach sees no invoice details
    const dc = (await request(http).get(`/api/v1/competitions/${c.id}`).set(C()).expect(200)).body;
    expect(dc.feeAmount).toBeUndefined();
    expect(dc.squads[0].players[0].invoice).toBeUndefined();
    // a late joiner: confirmed after the others were invoiced, invoiced on their own
    const sami = d.squads[0].players.find((p: any) => p.playerId === kids[2].id);
    await request(http).post(`/api/v1/competition-entries/${sami.id}/invoice`).set(A()).expect(400);          // still Invited
    await request(http).patch(`/api/v1/competition-entries/${sami.id}`).set(A()).send({ status: 'CONFIRMED' }).expect(200);
    expect((await request(http).get(`/api/v1/competitions/${c.id}`).set(A()).expect(200)).body.toInvoice).toBe(1);
    expect((await request(http).post(`/api/v1/competition-entries/${sami.id}/invoice`).set(A()).expect(200)).body).toMatchObject({ invoiced: 1, total: 250 });
    await request(http).post(`/api/v1/competition-entries/${sami.id}/invoice`).set(A()).expect(400);          // not twice
    // the player page lists the competition with its invoice (office) — and without it (coach)
    const mine = (await request(http).get(`/api/v1/players/${kids[2].id}/competitions`).set(A()).expect(200)).body;
    expect(mine.find((x: any) => x.id === c.id)).toMatchObject({ squad: 'U12 A', status: 'CONFIRMED', invoice: { number: expect.any(String) } });
    expect((await request(http).get(`/api/v1/players/${kids[2].id}/competitions`).set(C()).expect(200)).body[0].invoice).toBeUndefined();
    // the fee invoice is also the child's own invoice, on the player page
    const prof = (await request(http).get(`/api/v1/players/${kids[2].id}/profile`).set(A()).expect(200)).body;
    expect(JSON.stringify(prof.invoices)).toContain('Abu Dhabi Cup');
    // a cancelled competition with standing fee invoices can't be removed
    await request(http).post(`/api/v1/competitions/${c.id}/cancel`).set(A()).send({ reason: 'Test' }).expect(200);
    expect((await request(http).delete(`/api/v1/competitions/${c.id}`).set(A()).expect(400)).body.message).toMatch(/fee invoices are still standing/);
  });
});
