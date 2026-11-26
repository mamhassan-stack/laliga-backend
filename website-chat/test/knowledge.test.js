'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('../src/knowledge.js');

const REQUIRED_TOPICS = ['about', 'programmes', 'development', 'advanced', 'hpc', 'which-team', 'times', 'venue',
  'terms', 'fees', 'kits', 'competitions', 'camps', 'siblings', 'girls', 'rules', 'portal', 'forgot-password',
  'reports', 'online-payment', 'coaches', 'contact', 'trial'];
const COPY_KEYS = ['title', 'status', 'placeholder', 'teaser', 'greeting', 'notSure', 'prorationNote', 'trialAnswer',
  'handoffAnswer', 'btnWhatsapp', 'btnTrial', 'btnFeesPage', 'girlsNote', 'tooYoung', 'tooOld', 'coachConfirms',
  'born2012', 'feesHandoff', 'monthlyAnswer'];

test('every topic has en and ar answers and keywords', () => {
  for (const t of K.topics) {
    assert.ok(t.answer.en && t.answer.ar, `answers for ${t.id}`);
    assert.ok(t.keywords.en.length > 0 && t.keywords.ar.length > 0, `keywords for ${t.id}`);
    assert.ok(t.title && t.title.en && t.title.ar, `title for ${t.id}`);
  }
});

test('required topic ids exist and are unique', () => {
  const ids = K.topics.map((t) => t.id);
  for (const id of REQUIRED_TOPICS) assert.ok(ids.includes(id), `missing ${id}`);
  assert.equal(new Set(ids).size, ids.length);
});

test('buttons point at real targets', () => {
  const ids = new Set(K.topics.map((t) => t.id));
  for (const t of K.topics) for (const b of t.buttons) {
    assert.ok(ids.has(b) || ['whatsapp', 'trial', 'fees-page'].includes(b), `${t.id} → ${b}`);
  }
  for (const q of K.quickButtons) assert.ok(ids.has(q), `quick ${q}`);
});

test('prices match the fees page', () => {
  const p = K.prices;
  assert.deepEqual(p.development2x.lower.aed, [4092, 2455, 1910, 4910, 3930, 6820]);
  assert.deepEqual(p.development2x.upper.aed, [5610, 3366, 2618, 6732, 5387, 9350]);
  assert.deepEqual(p.advanced3x.main.aed, [8415, 5049, 3927, 10100, 8079, 14027]);
  assert.deepEqual(p.advanced3x.older.aed, [8415, 5049, 3927, 6732, 5834, 10659]);
  assert.deepEqual(p.girls2x, [3630, 2178, 1694, 4356, 3488, 6050]);
  assert.equal(p.kits.development, 350);
  assert.equal(p.kits.advancedHpc, 550);
  assert.deepEqual(p.termOptions, ['t1', 't2', 't3', 't12', 't23', 'full']);
});

test('no answer text contains a prorated figure', () => {
  for (const t of K.topics) for (const lang of ['en', 'ar']) {
    const a = t.answer[lang];
    assert.ok(!(/prorat|pro rata/i.test(a) && /\d{3,}/.test(a.replace(/971\s?55\s?947\s?3832|\+971[\d ]+/g, ''))), `${t.id}/${lang}`);
  }
});

test('copy keys exist in both languages', () => {
  for (const lang of ['en', 'ar']) for (const k of COPY_KEYS) assert.ok(K.copy[lang][k], `${lang}.${k}`);
});

test('contact details', () => {
  assert.equal(K.contact.whatsapp, '971559473832');
  assert.equal(K.contact.feesUrl, 'https://laligaacademyabudhabi.com/price');
  assert.ok(K.contact.waText.en && K.contact.waText.ar);
});
