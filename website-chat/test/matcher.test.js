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
