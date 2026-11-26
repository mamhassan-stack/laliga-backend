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

  // ---- word matching -------------------------------------------------------
  var AR_PREFIX = '(?:و|ف|ب|ل|ال|لل|بال|وال|فال|كال)?';
  var reCache = {};
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function kwRegex(kw) {
    var k = normalise(kw);
    if (reCache[k]) return reCache[k];
    var re;
    if (/[؀-ۿ]/.test(k)) {
      re = new RegExp('(?:^|\\s)' + AR_PREFIX + esc(k) + (k.length <= 2 ? '(?=\\s|$)' : ''));
    } else {
      re = new RegExp('(?:^|[^\\p{L}\\p{N}])' + esc(k) + '(?=$|[^\\p{L}\\p{N}])', 'u');
    }
    return (reCache[k] = re);
  }
  function hits(text, list) {
    var n = 0;
    for (var i = 0; i < list.length; i++) if (kwRegex(list[i]).test(text)) n += normalise(list[i]).indexOf(' ') > 0 ? 2 : 1;
    return n;
  }
  function anyHit(text, words) { return hits(text, words.en.concat(words.ar)) > 0; }

  var START_WORDS = ['start', 'starting', 'starts', 'begin', 'beginning', 'now', 'next week', 'next month', 'from',
    'january', 'february', 'march', 'april', 'may', 'june', 'september', 'october', 'november', 'december',
    'بدا', 'نبدا', 'بدانا', 'يبدا', 'الان', 'الشهر القادم', 'الاسبوع القادم', 'يناير', 'فبراير', 'مارس', 'ابريل',
    'مايو', 'يونيو', 'سبتمبر', 'اكتوبر', 'نوفمبر', 'ديسمبر'];
  var ONCE_WORDS = ['1x', 'once a week', 'one session', '1 session', 'one day a week', '1 day a week', 'once',
    'مره في الاسبوع', 'مره واحده', 'حصه واحده', 'يوم واحد'];
  var GIRL_WORDS = ['girl', 'girls', 'daughter', 'بنت', 'بنات', 'ابنتي'];
  var DEV_WORDS = ['development', 'dev', 'beginner', 'beginners', '2x', 'twice', '2 times', 'تطوير'];
  var ADV_WORDS = ['advanced', 'hpc', 'high performance', 'elite', '3x', '3 times', 'three times', '3 sessions',
    'متقدم', 'الاداء العالي', 'نخبه'];
  var TWICE_WORDS = ['2x', 'twice', '2 times', '2 sessions', 'two sessions', 'مرتين'];
  var TERM_PATTERNS = [
    ['t12', /terms? (?:1|one) (?:and )?2|1 2 terms?|الفصلين ال?اول و ?ال?ثاني|الفصل ال?اول و ?ال?ثاني/],
    ['t23', /terms? (?:2|two) (?:and )?3|2 3 terms?|الفصلين ال?ثاني و ?ال?ثالث|الفصل ال?ثاني و ?ال?ثالث/],
    ['full', /full season|whole season|all season|entire season|the season|الموسم الكامل|موسم كامل|كل الموسم/],
    ['t1', /term (?:1|one)\b|first term|الفصل ال?اول/],
    ['t2', /term (?:2|two)\b|second term|الفصل ال?ثاني/],
    ['t3', /term (?:3|three)\b|third term|الفصل ال?ثالث/]
  ];

  function money(n) { return 'AED ' + n.toLocaleString('en-US'); }

  // ---- replies --------------------------------------------------------------
  function topicById(K, id) { for (var i = 0; i < K.topics.length; i++) if (K.topics[i].id === id) return K.topics[i]; return null; }
  function button(K, lang, b) {
    var c = K.copy[lang];
    if (b === 'whatsapp') return { label: c.btnWhatsapp, action: 'whatsapp' };
    if (b === 'trial') return { label: c.btnTrial, action: 'trial' };
    if (b === 'fees-page') return { label: c.btnFeesPage, action: 'link', value: K.contact.feesUrl };
    var t = topicById(K, b);
    return t ? { label: t.title[lang], action: 'ask', value: b } : null;
  }
  function reply(K, lang, id, text, btns) {
    var out = [];
    (btns || []).forEach(function (b) { var x = typeof b === 'string' ? button(K, lang, b) : b; if (x) out.push(x); });
    return { id: id, lang: lang, text: text, buttons: out };
  }
  function quick(K) { return K.quickButtons.slice(); }

  function answerTopic(topicId, lang, K) {
    var t = topicById(K, topicId);
    if (!t) return reply(K, lang, 'not-sure', K.copy[lang].notSure, ['whatsapp'].concat(quick(K)));
    return reply(K, lang, t.id, t.answer[lang], t.buttons);
  }

  // ---- fees -----------------------------------------------------------------
  function findBand(text, K) {
    var m = text.match(/(?:^|\s)(?:u|under|تحت)\s?(6|8|9|10|11|12|13|14|15|16|18)(?=\s|$)/);
    if (m) return { code: 'U' + m[1] };
    var b = parseBirthYear(text);
    return b ? ageGroupFor(b, K) : null;
  }
  function priceRow(K, prog, band) {
    var p = K.prices;
    var groups = prog === 'dev' ? [p.development2x.lower, p.development2x.upper] : [p.advanced3x.main, p.advanced3x.older];
    for (var i = 0; i < groups.length; i++) if (groups[i].bands.indexOf(band) >= 0) return groups[i].aed;
    return null;
  }
  function rowLines(K, lang, aed) {
    var names = K.copy[lang].termNames;
    return aed.map(function (v, i) { return names[i] + ': **' + money(v) + '**'; }).join('\n');
  }
  function progLabel(K, lang, prog) {
    var c = K.copy[lang];
    return prog === 'dev' ? c.programmeNames.dev + ' (' + c.perWeek2 + ')' : c.programmeNames.advhpc + ' (' + c.perWeek3 + ')';
  }
  function feesAnswer(text, lang, K) {
    var c = K.copy[lang];
    var tail = '\n\n' + c.prorationNote;
    var feeBtns = ['whatsapp', 'trial', 'fees-page'];
    if (hits(text, ONCE_WORDS)) return reply(K, lang, 'fees-handoff', c.feesHandoff, ['whatsapp', 'fees-page']);
    if (hits(text, GIRL_WORDS)) {
      return reply(K, lang, 'girls-fees', c.girlsIntro + '\n' + rowLines(K, lang, K.prices.girls2x) + '\n\n' + c.girlsNote + tail, feeBtns);
    }
    var band = findBand(text, K);
    if (band && band.outside) return reply(K, lang, 'which-team', band.outside === 'young' ? c.tooYoung : c.tooOld, ['whatsapp']);
    var dev = hits(text, DEV_WORDS) > 0, adv = hits(text, ADV_WORDS) > 0;
    if (adv && hits(text, TWICE_WORDS)) return reply(K, lang, 'fees-handoff', c.feesHandoff, ['whatsapp', 'fees-page']);
    var prog = dev && !adv ? 'dev' : adv && !dev ? 'adv' : null;
    var code = band && band.code;
    if (!code) {
      if (band && band.decide) return bandChooser(K, lang, c.born2012 + '\n' + c.chooseAge);
      return bandChooser(K, lang, c.chooseAge);
    }
    var term = null;
    for (var i = 0; i < TERM_PATTERNS.length; i++) if (TERM_PATTERNS[i][1].test(text)) { term = TERM_PATTERNS[i][0]; break; }
    if (prog) {
      var aed = priceRow(K, prog, code);
      if (!aed) return reply(K, lang, 'fees-handoff', c.feesHandoff, ['whatsapp', 'fees-page']);
      if (term) {
        var idx = K.prices.termOptions.indexOf(term);
        return reply(K, lang, 'fees-exact', code + ' ' + progLabel(K, lang, prog) + (lang === 'ar' ? '، ' : ', ') + c.termNames[idx] + ': **' + money(aed[idx]) + '**' + tail, feeBtns);
      }
      return reply(K, lang, 'fees-table', c.priceIntro + '\n**' + code + ' ' + progLabel(K, lang, prog) + '**\n' + rowLines(K, lang, aed) +
        '\n\n' + c.kitsLine + '\n' + K.contact.feesUrl + tail, feeBtns);
    }
    var parts = [];
    ['dev', 'adv'].forEach(function (pg) {
      var row = priceRow(K, pg, code);
      if (row) parts.push('**' + code + ' ' + progLabel(K, lang, pg) + '**\n' + rowLines(K, lang, row));
    });
    if (!parts.length) return reply(K, lang, 'fees-handoff', c.feesHandoff, ['whatsapp', 'fees-page']);
    return reply(K, lang, 'fees-table', c.priceIntro + '\n' + parts.join('\n\n') + '\n\n' + c.kitsLine + '\n' + K.contact.feesUrl + tail, feeBtns);
  }
  function bandChooser(K, lang, intro) {
    var word = lang === 'ar' ? 'رسوم ' : 'fees ';
    var btns = ['U6', 'U8', 'U9', 'U10', 'U11', 'U12', 'U13', 'U14', 'U16', 'U18'].map(function (b) {
      return { label: b, action: 'say', value: word + b };
    });
    btns.push(button(K, lang, 'fees-page'));
    return reply(K, lang, 'fees-table', intro + '\n' + K.contact.feesUrl, btns);
  }

  // ---- which team -------------------------------------------------------------
  function whichTeam(birth, lang, K) {
    var c = K.copy[lang], g = ageGroupFor(birth, K);
    if (g.outside) return reply(K, lang, 'which-team', g.outside === 'young' ? c.tooYoung : c.tooOld, ['whatsapp']);
    if (g.decide) return reply(K, lang, 'which-team', c.born2012, ['trial', 'whatsapp']);
    var lines = (K.teams[g.code] || []).map(function (t) { return '• ' + t[lang]; }).join('\n');
    var intro = c.whichTeamIntro.replace(/\{year\}/g, String(birth.year)).replace(/\{code\}/g, g.code);
    return reply(K, lang, 'which-team', intro + '\n' + lines + '\n\n' + c.coachConfirms, ['fees', 'times', 'trial']);
  }

  // ---- main entry ---------------------------------------------------------------
  function answer(text, lang, K) {
    var raw = String(text == null ? '' : text).slice(0, MAX_INPUT);
    var L = lang || detectLang(raw) || 'en';
    var c = K.copy[L];
    var s = normalise(raw);
    if (!s) return reply(K, L, 'empty', c.greeting, quick(K));
    var isFee = anyHit(s, K.feeWords);
    if (anyHit(s, K.handoffWords) || (isFee && hits(s, START_WORDS))) {
      return reply(K, L, 'handoff', c.handoffAnswer, ['whatsapp', 'trial']);
    }
    if (anyHit(s, K.trialWords)) return reply(K, L, 'trial', c.trialAnswer, ['whatsapp', 'trial']);
    if (isFee) return feesAnswer(s, L, K);
    var birth = parseBirthYear(s);
    if (birth) return whichTeam(birth, L, K);
    var best = null, bestScore = 0;
    for (var i = 0; i < K.topics.length; i++) {
      var t = K.topics[i], sc = hits(s, t.keywords.en.concat(t.keywords.ar));
      if (sc > bestScore) { best = t; bestScore = sc; }
    }
    if (!best) return reply(K, L, 'not-sure', c.notSure, ['whatsapp'].concat(quick(K)));
    return answerTopic(best.id, L, K);
  }

  return { normalise: normalise, detectLang: detectLang, parseBirthYear: parseBirthYear, ageGroupFor: ageGroupFor,
    answer: answer, answerTopic: answerTopic };
});
