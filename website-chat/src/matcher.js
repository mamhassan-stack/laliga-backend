/*
 * LaLiga Academy website chat — matcher (pure functions, no DOM).
 * Shared by the browser widget and the Node tests.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LaLigaChatMatcher = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_INPUT = 500;

  function normalise(text) {
    var s = String(text == null ? '' : text).slice(0, MAX_INPUT).toLowerCase();
    s = s.replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); })
      .replace(/[ً-ْٰـ]/g, '')
      .replace(/[أإآ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه');
    s = s.replace(/[^\p{L}\p{N}\s\/-]/gu, ' ')
      .replace(/(^|[^\d])[\/-]|[\/-](?=[^\d]|$)/g, '$1 ');
    return s.replace(/\s+/g, ' ').trim();
  }

  function detectLang(text) {
    var s = String(text == null ? '' : text);
    if (/[؀-ۿ]/.test(s)) return 'ar';
    if (/[a-z]/i.test(s)) return 'en';
    return null;
  }

  function validYear(y) { return y >= 2000 && y <= 2025; }

  function parseBirthYear(text) {
    var s = normalise(text), m;
    m = s.match(/(?:^|[^\d])(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})(?![\d])/);
    if (m && validYear(+m[3]) && +m[2] >= 1 && +m[2] <= 12) return { year: +m[3], month: +m[2] };
    m = s.match(/(?:^|[^\d\/-])(\d{1,2})[\/-](\d{4})(?![\d\/-])/);
    if (m && validYear(+m[2]) && +m[1] >= 1 && +m[1] <= 12) return { year: +m[2], month: +m[1] };
    var re = /(?:^|[^\d\/-])(\d{4})(?![\d\/-])/g;
    while ((m = re.exec(s))) if (validYear(+m[1])) return { year: +m[1], month: null };
    return null;
  }

  function ym(str) { var p = str.split('-'); return +p[0] * 100 + +p[1]; }

  function ageGroupFor(birth, K) {
    var y = birth.year, mo = birth.month || 1;
    if (y > 2022 || (y === 2022 && birth.month && birth.month > 6)) return { outside: 'young' };
    if (y < 2009) return { outside: 'old' };
    var v = y * 100 + mo;
    for (var i = 0; i < K.ageGroups.length; i++) {
      var g = K.ageGroups[i];
      if (v >= ym(g.from) && v <= ym(g.to)) {
        if (g.decideYear === y) return { decide: String(y) };
        return { code: g.code };
      }
    }
    return { outside: y >= 2021 ? 'young' : 'old' };
  }

  return { normalise: normalise, detectLang: detectLang, parseBirthYear: parseBirthYear, ageGroupFor: ageGroupFor };
});
