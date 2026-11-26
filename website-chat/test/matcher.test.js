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
