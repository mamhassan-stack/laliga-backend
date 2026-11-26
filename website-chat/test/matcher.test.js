'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('../src/knowledge.js');
const M = require('../src/matcher.js');

test('normalise folds Arabic variants and digits', () => {
  assert.equal(M.normalise('أكاديمية  ٢٠١٥'), 'اكاديميه 2015');
  assert.equal(M.normalise('  HOW Much?? '), 'how much');
  assert.equal(M.normalise('إِلى'), 'الي');
});

test('normalise keeps dates and cuts long input', () => {
  assert.equal(M.normalise('born 12/03/2015!'), 'born 12/03/2015');
  assert.equal(M.normalise('a'.repeat(2000)).length, 500);
});

test('detectLang', () => {
  assert.equal(M.detectLang('كم السعر'), 'ar');
  assert.equal(M.detectLang('price?'), 'en');
  assert.equal(M.detectLang('2015'), null);
  assert.equal(M.detectLang(''), null);
});

test('parseBirthYear', () => {
  assert.deepEqual(M.parseBirthYear('born 12/03/2015'), { year: 2015, month: 3 });
  assert.deepEqual(M.parseBirthYear('my son is 2017'), { year: 2017, month: null });
  assert.deepEqual(M.parseBirthYear('مواليد ٢٠١٨'), { year: 2018, month: null });
  assert.deepEqual(M.parseBirthYear('05/2022'), { year: 2022, month: 5 });
  assert.equal(M.parseBirthYear('call me at 0559473832'), null);
  assert.equal(M.parseBirthYear('1999'), null);
  assert.equal(M.parseBirthYear('season 2026-27'), null);
});

test('ageGroupFor', () => {
  assert.deepEqual(M.ageGroupFor({ year: 2015, month: null }, K), { code: 'U12' });
  assert.deepEqual(M.ageGroupFor({ year: 2018, month: null }, K), { code: 'U9' });
  assert.deepEqual(M.ageGroupFor({ year: 2011, month: null }, K), { code: 'U16' });
  assert.deepEqual(M.ageGroupFor({ year: 2012, month: null }, K), { decide: '2012' });
  assert.deepEqual(M.ageGroupFor({ year: 2022, month: 5 }, K), { code: 'U6' });
  assert.deepEqual(M.ageGroupFor({ year: 2022, month: null }, K), { code: 'U6' });
  assert.deepEqual(M.ageGroupFor({ year: 2022, month: 9 }, K), { outside: 'young' });
  assert.deepEqual(M.ageGroupFor({ year: 2023, month: null }, K), { outside: 'young' });
  assert.deepEqual(M.ageGroupFor({ year: 2008, month: null }, K), { outside: 'old' });
  assert.deepEqual(M.ageGroupFor({ year: 2020, month: null }, K), { code: 'U8' });
});

const noFigure = (text) => !/\d{3,}/.test(text.replace(/\+?971[\d\s]*/g, '').replace(/laligaacademyabudhabi\.com\S*/g, ''));

const CASES = [
  ['How much is the full season for development U10?', 'fees-exact', 'en', (t) => t.includes('9,350')],
  ['price for advanced born 2016 term 2', 'fees-exact', 'en', (t) => t.includes('5,049')],
  ['كم سعر الموسم الكامل للتطوير مواليد ٢٠١٥', 'fees-exact', 'ar', (t) => t.includes('9,350')],
  ['how much are the fees?', 'fees-table', 'en', (t) => t.includes('https://laligaacademyabudhabi.com/price')],
  ['fees for U6', 'fees-table', 'en', (t) => t.includes('6,820') && t.includes('3,930') && !t.includes('3,830')],
  ['how much if we start in January?', 'handoff', 'en', noFigure],
  ['what is the prorated amount?', 'handoff', 'en', noFigure],
  ['can we pay in instalments', 'handoff', 'en', noFigure],
  ['كم السعر إذا بدأنا الآن', 'handoff', 'ar', noFigure],
  ['price for one session a week', 'fees-handoff', 'en', noFigure],
  ['price for U8 advanced', 'fees-handoff', 'en', noFigure],
  ['fees for my daughter', 'girls-fees', 'en', (t) => t.includes('6,050') && t.includes('no girls-only teams')],
  ['I want to book a trial', 'trial', 'en', (t) => !/confirmed/i.test(t)],
  ['ابغى اسجل ولدي', 'trial', 'ar', (t) => t.includes('واتساب')],
  ['my son was born in 2015', 'which-team', 'en', (t) => t.includes('U12')],
  ['born 2023', 'which-team', 'en', (t) => t.includes('young')],
  ['born 2012', 'which-team', 'en', (t) => t.includes('2012')],
  ['where do you train?', 'venue', 'en', (t) => t.includes('Al Maryah')],
  ['when does term 2 start', 'terms', 'en', (t) => t.includes('4 Jan')],
  ['I forgot my password', 'forgot-password', 'en', (t) => t.includes('60 minutes')],
  ['do girls play?', 'girls', 'en', () => true],
  ['asdfgh', 'not-sure', 'en', () => true],
  ['', 'empty', 'en', () => true],
  ['   ', 'empty', 'en', () => true],
  ['<img src=x onerror=alert(1)>', 'not-sure', 'en', (t) => !t.includes('<img')],
  ['a'.repeat(2000), 'not-sure', 'en', () => true],
];

for (const [text, id, lang, check] of CASES) {
  test(`answer: ${JSON.stringify(text.slice(0, 50))} → ${id}`, () => {
    const r = M.answer(text, null, K);
    assert.equal(r.id, id);
    assert.equal(r.lang, lang);
    assert.ok(check(r.text), r.text);
    for (const b of r.buttons) assert.ok(b.label && b.action, JSON.stringify(b));
  });
}

test('every price answer carries the proration note', () => {
  for (const q of ['How much is the full season for development U10?', 'fees for U6', 'fees for my daughter']) {
    assert.ok(M.answer(q, null, K).text.includes(K.copy.en.prorationNote), q);
  }
  assert.ok(M.answer('كم سعر الموسم الكامل للتطوير مواليد ٢٠١٥', null, K).text.includes(K.copy.ar.prorationNote));
});

test('hand-off and trial replies offer WhatsApp and the trial form', () => {
  for (const q of ['what is the prorated amount?', 'I want to book a trial']) {
    const acts = M.answer(q, null, K).buttons.map((b) => b.action);
    assert.ok(acts.includes('whatsapp') && acts.includes('trial'), q);
  }
});

test('answerTopic gives the chosen language and labelled buttons', () => {
  const r = M.answerTopic('fees', 'ar', K);
  assert.equal(r.lang, 'ar');
  assert.equal(r.id, 'fees');
  assert.ok(r.buttons.length > 0 && r.buttons.every((b) => b.label));
});

test('the lang argument overrides detection', () => {
  assert.equal(M.answer('where do you train?', 'ar', K).lang, 'ar');
});

test('Arabic price line uses the Arabic comma', () => {
  const t = M.answer('كم سعر الموسم الكامل للتطوير مواليد ٢٠١٥', null, K).text;
  assert.ok(t.split('\n')[0].includes('، الموسم الكامل'), t);
});

// ---- final review fixes -----------------------------------------------------------
const ids = (q) => M.answer(q, null, K).id;

test('C1: start-date / remaining / mid-term fee questions never get a figure', () => {
  const qs = ['price for the remainder of term 2 u12 development', 'pro-rated fee for term 2 u12 development', 'prorate u12 fees',
    'كم الرسوم للحصص الباقية من الفصل الثاني تحت ١٢ تطوير', 'how much for the rest of term u12', 'fees for remaining term u12',
    'we missed 3 weeks how much u12', 'partial term fees u12', 'fees u12 half term', 'how much u12 half season', 'fees u12 second half',
    'fees 2015 joining halfway', 'fees 2015 joining midway', 'late joining price u12', 'fees after 2 weeks u12',
    'how much for U12 for the last 4 weeks', 'price for 5 weeks u12', 'how much after the winter break u12', 'fees u12 after christmas',
    'fees u12 this week', 'fees u12 later in the term', 'fees u12 coming soon', 'fees u12 jan', 'fees u12 feb', 'fees u12 sept',
    'fees u12 in july', 'fees u12 in august', 'cost for 2015 dev if we come in Feb', 'fees U12 development term 2 jan',
    'born 2015 begins term 2 cost', 'كم رسوم نص الفصل تحت ١٢', 'كم الرسوم لباقي الفصل تحت ١٢', 'السعر لبقية الفصل مواليد 2015',
    'كم الرسوم بعد العطلة تحت ١٢', 'كم السعر من الاسبوع الجاي تحت ١٢', 'كم السعر من الشهر الجاي مواليد ٢٠١٥'];
  for (const q of qs) {
    const r = M.answer(q, null, K);
    assert.ok(['handoff', 'fees-handoff'].includes(r.id), q + ' → ' + r.id);
    assert.ok(noFigure(r.text), q);
  }
});

test('I1: options not on the fees page get no figure', () => {
  for (const q of ['fees u12 one day', 'كم سعر يوم في الاسبوع تحت ١٠', 'fees u12 3 days a week development', 'how much hpc u12 2 days',
    'fees for 2015 born, 2 days a week advanced', 'price per session u10']) {
    const r = M.answer(q, null, K);
    assert.ok(['handoff', 'fees-handoff'].includes(r.id), q + ' → ' + r.id);
    assert.ok(noFigure(r.text), q);
  }
});

test('I2: instalments, offers and siblings in a fee question go to the team', () => {
  for (const q of ['pay in 2 parts u12 fees', 'fees u12 offer', 'fees u12 promo code', 'early bird fees u12', 'any offers u12 fees',
    'how much for siblings u12', 'two kids u12 and u10 how much', 'price for brothers u12']) {
    const r = M.answer(q, null, K);
    assert.equal(r.id, 'handoff', q);
    assert.ok(noFigure(r.text), q);
  }
  assert.equal(ids('can siblings come to the trial together?'), 'siblings');
});

test('I3: "how much" / "كم" about time, age or numbers is not a fee question', () => {
  for (const q of ['كم عمر ابني', 'كم حصة في الاسبوع', 'كم مدة التدريب', 'كم عدد اللاعبين', 'how much training per week',
    'how much time is a session']) {
    assert.ok(!/^fees/.test(ids(q)), q + ' → ' + ids(q));
  }
});

test('I4: the price of kit, competitions, camps and the trial answers that thing', () => {
  assert.equal(ids('how much is the kit'), 'kits');
  assert.equal(ids('kit price'), 'kits');
  assert.equal(ids('price of the uniform'), 'kits');
  assert.equal(ids('كم سعر الطقم'), 'kits');
  assert.equal(ids('how much is the mina cup'), 'competitions');
  assert.equal(ids('how much is the trip to spain'), 'competitions');
  assert.equal(ids('how much is the summer camp'), 'camps');
  assert.equal(ids('how much is the man city league'), 'competitions');
  assert.equal(ids('how much is the free trial'), 'trial');
  assert.equal(ids('trial price u12'), 'trial');
});

test('I5: plain fee questions are not handed off by ordinary words', () => {
  for (const q of ['may I know the fees for u12', 'fees from u12 development', 'what are the fees for children from 2015',
    'how much is development for kids now', 'كم رسوم الانضمام تحت ١٢']) {
    assert.ok(/^fees/.test(ids(q)), q + ' → ' + ids(q));
  }
});

test('I6: a price question that mentions joining gets the price, with the trial button', () => {
  for (const q of ['how much to join u12', 'fees to register u12']) {
    const r = M.answer(q, null, K);
    assert.equal(r.id, 'fees-table', q);
    assert.ok(r.buttons.some((b) => b.action === 'trial'), q);
  }
});

test('Karim 26 Nov: monthly fee questions say fees are per term, no figure', () => {
  for (const q of ['monthly fees u12', 'can I pay monthly?', 'كم الرسوم شهريا تحت ١٠']) {
    const r = M.answer(q, null, K);
    assert.equal(r.id, 'fees-monthly', q + ' → ' + r.id);
    assert.ok(r.text === K.copy[r.lang].monthlyAnswer, q);
    assert.ok(r.buttons.some((b) => b.action === 'link'), q);
  }
});

test('Karim 26 Nov: corrected answers', () => {
  const t = (id, l) => K.topics.find((x) => x.id === id).answer[l];
  assert.ok(/technical/.test(t('programmes', 'en')) && /tactical/.test(t('programmes', 'en')));
  assert.ok(!/filming|flu/i.test(t('rules', 'en')) && /make-up/.test(t('rules', 'en')));
  assert.ok(!/office/.test(t('reports', 'en')) && /by email/.test(t('reports', 'en')));
  assert.ok(/payment link/.test(t('online-payment', 'en')) && !/coming soon/i.test(t('online-payment', 'en')));
  assert.ok(/availability/.test(t('terms', 'en')));
  for (const id of ['venue', 'times']) assert.ok(t(id, 'ar').includes('ACTIVE Al Maryah Island') && !t(id, 'ar').includes('جزيرة الماريه'), id);
  assert.equal(K.copy.en.status, 'Answers in English or Arabic, at any time');
  assert.equal(K.copy.ar.status, 'نجيب بالعربية أو الانجليزية، في أي وقت');
});

test('payment questions reach the paying-online answer', () => {
  for (const q of ['how can I pay', 'can I pay by card?', 'كيف ادفع']) assert.equal(M.answer(q, null, K).id, 'online-payment', q);
});

test('Karim 26 Nov (2nd pass): Development is about developing skills, not playing for fun', () => {
  const d = K.topics.find((x) => x.id === 'development');
  assert.ok(!/for fun/i.test(d.answer.en) && /develop their skills/.test(d.answer.en));
  assert.ok(!d.answer.ar.includes('للاستمتاع') && d.answer.ar.includes('تطوير مهاراتهم'));
});

test('Karim 26 Nov: no motto in the About answer', () => {
  const a = K.topics.find((x) => x.id === 'about').answer;
  assert.ok(!/motto|good people/i.test(a.en) && !a.ar.includes('شعارنا'));
});
