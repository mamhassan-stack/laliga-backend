# LaLiga Academy Website Chat Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A frontend-only chat widget for laligaacademyabudhabi.com, in the "Coral pitch" LALIGA look, that answers visitors' questions in English and Arabic from a written knowledge list and hands trials, prorated amounts and personal matters to WhatsApp or the trial pop-up.

**Architecture:** Plain browser JavaScript, no framework and no runtime dependencies. Pure logic (`matcher.js`) and data (`knowledge.js`) are tested with Node's built-in test runner. The UI (`widget.js` + `styles.js`) renders in a Shadow DOM. A small Node script concatenates everything into the hand-over folder `website-chat/dist/laliga-chat/`.

**Tech Stack:** ES2019 browser JS (UMD-style files usable from Node `require`), `node --test` (Node 24), no npm packages.

**Spec:** `docs/superpowers/specs/2026-11-26-website-chat-design.md`

## Global Constraints

- Lives in `website-chat/` at the repo root; never touches `src/`, `public/` or the admin backend. Nothing is sent to any server; no AI, no analytics.
- Only `sessionStorage` is used (teaser shown, open/closed, current conversation), always inside try/catch.
- Colours: coral `#FF4B44` (main), ink `#00001B`, light beige `#EAEAEA`, white, turquoise `#00D4D6` and soft purple `#9B5CFF` only as small highlights; no rich-black backgrounds.
- Fonts: `LALIGA Headline Wide Bold` / `Std Bold` for titles, buttons and prices; `LALIGA Text` for messages; loaded from `data-fonts` if given, else Arial. Arabic: `Noto Kufi Arabic`, then Tahoma/Arial, with `dir="rtl"`.
- WhatsApp: `+971 55 947 3832` → `https://wa.me/971559473832?text=<ready message in the visitor's language>`.
- Fees page: `https://laligaacademyabudhabi.com/price`. Portal: `https://laligaacademyabudhabi.com/login`.
- Never output a prorated, mid-term, remaining-sessions, instalment or discount amount, and never confirm a trial.
- Every price answer ends with the proration sentence (EN): "If your child joins after the term has started, the fee is prorated for the sessions already missed — the team confirms the exact amount." (AR equivalent in the knowledge file.)
- Visitor text is always inserted as text (`textContent`), never as HTML.
- Commit only paths under `website-chat/` plus the files named in a task. Other uncommitted work in the repo (`whatsapp-agent/`, other docs, `.claude/`) belongs to other sessions and is left alone. No pushing.

## Review Focus

1. **Arabic input** (Arabic letters with alef/ya/ta-marbuta variants, diacritics, Eastern Arabic digits "٢٠١٥") → the same topic as the English equivalent, with the answer in Arabic. Pinned in Task 2 and Task 3.
2. **Fee questions that imply a start date** ("how much if we start in January", "price from next week", "كم السعر إذا بدأنا الآن") → hand-off, never a figure, even though a fee word is present. Pinned in Task 3.
3. **Hostile or odd input** (empty, only spaces, 2,000 characters, `<img src=x onerror=alert(1)>`) → no crash; the text shows literally; long input is cut at 500 characters before matching. Pinned in Task 3 (matcher) and Task 4 (rendering).
4. **The host page** loads Bootstrap/jQuery, includes the script twice, or the knowledge file fails to load → no style leak in either direction, one launcher only, and a working "message us on WhatsApp" fallback. Pinned in Task 4.
5. **Storage blocked** (private mode, `sessionStorage` throws) → the widget still opens and answers; it just doesn't remember. Pinned in Task 4.

---

## File structure

```
website-chat/
  src/knowledge.js     data only: copy (EN/AR), topics, keywords, age table, teams, prices, terms, contact
  src/matcher.js       pure functions: normalise, detectLang, parseBirthYear, ageGroupFor, answer
  src/styles.js        CSS string for the Shadow DOM (Coral pitch)
  src/widget.js        UI: config from the <script> tag, launcher, teaser, window, rendering, buttons
  build.js             node build.js → dist/laliga-chat/{laliga-chat.js, laliga-chat-knowledge.js, logo, INSTALL.md, demo.html}
  assets/logo-on-light.png   copied from public/brand/
  INSTALL.md           for the old site's developer
  demo.html            blank test page + a Bootstrap page variant
  test/knowledge.test.js
  test/matcher.test.js
```

Module pattern for `knowledge.js` and `matcher.js` (so the browser and Node share them):
```js
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LaLigaChatMatcher = factory();          // knowledge.js: root.LALIGA_CHAT_KNOWLEDGE
})(typeof self !== 'undefined' ? self : this, function () { /* ... */ return api; });
```

---

### Task 1: Knowledge file

**Files:**
- Create: `website-chat/src/knowledge.js`
- Test: `website-chat/test/knowledge.test.js`

**Interfaces:**
- Produces `LALIGA_CHAT_KNOWLEDGE` (Node: `require('../src/knowledge.js')`) with this shape:
  ```js
  {
    version: '2026-27',
    contact: { whatsapp: '971559473832', whatsappDisplay: '+971 55 947 3832', feesUrl, portalUrl,
               waText: { en: "Hi LaLiga Academy, I'd like to know more about…", ar: '…' } },
    copy: { en: {...}, ar: {...} },   // keys: title, status, placeholder, teaser, greeting, notSure, prorationNote,
                                      // trialAnswer, handoffAnswer, btnWhatsapp, btnTrial, btnFeesPage, girlsNote,
                                      // tooYoung, tooOld, coachConfirms, born2012
    quickButtons: ['programmes','which-team','fees','times','terms','trial'],   // topic ids, in order
    topics: [ { id, keywords: { en: [..], ar: [..] }, answer: { en, ar }, buttons: [topicId|'whatsapp'|'trial'|'fees-page'] } ],
    handoffWords: { en: [..], ar: [..] },   // prorated, pro rata, mid-term, mid term, start now, starting, from january…, instalment, installment,
                                            // discount, refund, cancel, invoice, payment, complaint, my son's/daughter's account…
    trialWords:   { en: [..], ar: [..] },   // trial, try, book, register, join, sign up, enrol, enroll…
    feeWords:     { en: [..], ar: [..] },   // price, cost, fee, fees, how much, aed, dirham… / سعر، رسوم، كم، تكلفة
    ageGroups: [ { code:'U6', from:'2021-01', to:'2022-06' }, { code:'U8', from:'2019-01', to:'2020-12' },
                 { code:'U9', year:2018 }, { code:'U10', year:2017 }, { code:'U11', year:2016 }, { code:'U12', year:2015 },
                 { code:'U13', year:2014 }, { code:'U14', year:2013 }, { code:'U16', years:[2011,2012] },
                 { code:'U18', years:[2009,2010] } ],          // 2012: coaches decide (born2012 copy)
    teams: { U6:{dev:'Tue & Thu'}, U8:{dev:'Tue & Thu', adv:'Tue & Thu'}, U9:{dev:'U10 Development, Tue & Thu', adv:'Tue & Thu'}, … },
           // from the WhatsApp agent KNOWLEDGE "TEAMS, DAYS AND SLOT" block (whatsapp-agent/laliga_whatsapp_agent.py)
    prices: {
      termOptions: ['t1','t2','t3','t12','t23','full'],          // labels in copy: Term 1 (15 weeks) … Full season
      development2x: { lower: { bands:['U6','U8'], aed:[4092,2455,1910,4910,3930,6820] },
                       upper: { bands:['U9','U10','U11','U12','U13','U14','U16','U18'], aed:[5610,3366,2618,6732,5387,9350] } },
      advanced3x:    { main:  { bands:['U9','U10','U11','U12','U13','U14','U15'], aed:[8415,5049,3927,10100,8079,14027] },
                       older: { bands:['U16','U18'], aed:[8415,5049,3927,6732,5834,10659] } },
      girls2x: [3630,2178,1694,4356,3488,6050],
      kits: { development: 350, advancedHpc: 550 },
      leagues: ['Man City League','Mina Cup','Ramadan Cup','Abu Dhabi Cup']
    },
    terms: { t1: { en:'Term 1: until Fri 11 Dec 2026 (15 weeks)', ar }, t2: { en:'Term 2: Mon 4 Jan – Fri 5 Mar 2027 (9 weeks)', ar },
             t3: { en:'Term 3: Mon 15 Mar – Fri 28 May 2027 (10 weeks)', ar }, notes: { en:'Winter break after Term 1; spring break 5–9 Apr…', ar } }
  }
  ```
- Topic ids that must exist: `about, programmes, development, advanced, hpc, which-team, times, venue, terms, fees, kits, competitions, camps, siblings, girls, rules, portal, forgot-password, reports, online-payment, coaches, contact, trial`.
- Answer text may use `**bold**` and `\n` only. Content comes from the spec's "What it can answer" section and the WhatsApp agent's KNOWLEDGE block (same facts; drop the booking/collect-details parts). Arabic answers are drafted now and marked for native review in Task 5.

- [ ] **Step 1: Write the failing tests** in `website-chat/test/knowledge.test.js` (`node:test` + `node:assert/strict`):
  - `every topic has en and ar answers and keywords` — for each topic, `answer.en`, `answer.ar`, `keywords.en.length > 0`, `keywords.ar.length > 0`.
  - `required topic ids exist` — the 23 ids listed above are all present; ids are unique.
  - `buttons point at real targets` — each button is a topic id or one of `whatsapp`, `trial`, `fees-page`; each `quickButtons` id is a topic.
  - `prices match the fees page` — `development2x.lower.aed` deep-equals `[4092,2455,1910,4910,3930,6820]`; `development2x.upper.aed` `[5610,3366,2618,6732,5387,9350]`; `advanced3x.main.aed` `[8415,5049,3927,10100,8079,14027]`; `advanced3x.older.aed` `[8415,5049,3927,6732,5834,10659]`; `girls2x` `[3630,2178,1694,4356,3488,6050]`; kits 350 / 550.
  - `no answer text contains a prorated figure` — no topic answer matches `/prorat|pro rata/i` together with a digit sequence (the proration sentence lives in `copy.*.prorationNote`, without figures).
  - `copy keys exist in both languages` — the 18 copy keys listed above exist in `copy.en` and `copy.ar`.
  - `contact` — `whatsapp === '971559473832'`, `feesUrl === 'https://laligaacademyabudhabi.com/price'`.
- [ ] **Step 2: Run to verify it fails**
  Run: `node --test website-chat/test/`  Expected: FAIL, `Cannot find module '../src/knowledge.js'`.
- [ ] **Step 3: Write `website-chat/src/knowledge.js`** with the shape above, using the module pattern.
- [ ] **Step 4: Run to verify it passes**
  Run: `node --test website-chat/test/`  Expected: all knowledge tests PASS.
- [ ] **Step 5: Commit**
  ```bash
  git add website-chat/src/knowledge.js website-chat/test/knowledge.test.js
  git commit -m "Website chat: knowledge list (EN/AR), 2026/27 fees-page prices, age table"
  ```

---

### Task 2: Text helpers — normalise, language, birth year, age group

**Files:**
- Create: `website-chat/src/matcher.js`
- Test: `website-chat/test/matcher.test.js`

**Interfaces:**
- Consumes: `LALIGA_CHAT_KNOWLEDGE.ageGroups` (Task 1).
- Produces (all exported on the matcher API):
  - `normalise(text: string): string` — lower case; trims and collapses spaces; Eastern Arabic and Persian digits → ASCII; Arabic: remove diacritics and tatweel, `أ إ آ → ا`, `ى → ي`, `ة → ه`; strips punctuation except `/` and `-` between digits; cuts to 500 characters before anything else.
  - `detectLang(text: string): 'en' | 'ar' | null` — `'ar'` if any Arabic letter, `'en'` if any Latin letter, else `null`.
  - `parseBirthYear(text: string): { year: number, month: number | null } | null` — finds `dd/mm/yyyy`, `dd-mm-yyyy`, `mm/yyyy` or a standalone 4-digit year between 2000 and 2025 (after normalise, so Arabic digits work); also "born in 2015", "مواليد ٢٠١٥".
  - `ageGroupFor(birth: {year, month}, K): { code: string } | { decide: '2012' } | { outside: 'young' | 'old' }` — U6 covers Jan 2021–Jun 2022 (a 2022 birth with month > 6, or a later year, is `young`; 2022 with unknown month counts as U6); before 2009 `old`; 2012 → `{ decide: '2012' }`.

- [ ] **Step 1: Write the failing tests** in `website-chat/test/matcher.test.js`:
  - `normalise folds Arabic variants and digits` — `normalise('أكاديمية  ٢٠١٥')` === `'اكاديميه 2015'`; `normalise('  HOW Much?? ')` === `'how much'`.
  - `normalise cuts long input` — `normalise('a'.repeat(2000)).length` === 500.
  - `detectLang` — `'كم السعر'` → `'ar'`; `'price?'` → `'en'`; `'2015'` → `null`; `''` → `null`.
  - `parseBirthYear` — `'born 12/03/2015'` → `{year:2015, month:3}`; `'my son is 2017'` → `{year:2017, month:null}`; `'مواليد ٢٠١٨'` → `{year:2018, month:null}`; `'call me at 0559473832'` → `null`; `'1999'` → `null`.
  - `ageGroupFor` — 2015 → `{code:'U12'}`; 2018 → `{code:'U9'}`; 2011 → `{code:'U16'}`; 2012 → `{decide:'2012'}`; `{year:2022, month:5}` → `{code:'U6'}`; `{year:2022, month:9}` → `{outside:'young'}`; 2023 → `{outside:'young'}`; 2008 → `{outside:'old'}`; 2020 → `{code:'U8'}`.
- [ ] **Step 2: Run to verify it fails**
  Run: `node --test website-chat/test/`  Expected: FAIL, `Cannot find module '../src/matcher.js'`.
- [ ] **Step 3: Implement the four functions** in `website-chat/src/matcher.js` (module pattern, global `LaLigaChatMatcher`).
- [ ] **Step 4: Run to verify it passes**
  Run: `node --test website-chat/test/`  Expected: PASS.
- [ ] **Step 5: Commit**
  ```bash
  git add website-chat/src/matcher.js website-chat/test/matcher.test.js
  git commit -m "Website chat: text helpers (Arabic folding, birth year, age group)"
  ```

---

### Task 3: Answering — the rules and topic search

**Files:**
- Modify: `website-chat/src/matcher.js`
- Modify: `website-chat/test/matcher.test.js`

**Interfaces:**
- Consumes: Task 1 knowledge, Task 2 helpers.
- Produces:
  - `answer(text: string, lang: 'en' | 'ar' | null, K): Reply`
  - `answerTopic(topicId: string, lang: 'en' | 'ar', K): Reply` — used by the quick buttons.
  - `type Reply = { id: string, lang: 'en'|'ar', text: string, buttons: Array<{ label: string, action: 'ask'|'whatsapp'|'trial'|'link', value?: string }> }`
  - `id` values: a topic id, or one of `handoff`, `trial`, `which-team`, `fees-exact`, `fees-table`, `fees-handoff`, `girls-fees`, `not-sure`, `empty`.
- Language: `lang` argument if given, else `detectLang(text)`, else `'en'`.
- Rule order (first match wins), exactly as the spec:
  1. Empty after normalise → `empty` (greeting + quick buttons).
  2. Any `handoffWords` hit, or a fee word together with a start-time phrase (`start`, `starting`, `from`, `next week`, a month name, `now`, `بدأ/نبدأ/من الآن/الشهر`) → `handoff`: `copy.handoffAnswer` + buttons `whatsapp`, `trial`.
  3. Any `trialWords` hit → `trial`: `copy.trialAnswer` + buttons `whatsapp` (primary), `trial`.
  4. Fee words present →
     - `1x`, `once a week`, `one session`, `مره` → `fees-handoff` (no figure; WhatsApp).
     - `girl`, `daughter`, `بنت`, `ابنتي` → `girls-fees`: Girls row as a table + `copy.girlsNote` + `prorationNote`.
     - A band found (birth year → `ageGroupFor`, or `u9`… written) and a programme (`development|dev` / `advanced|hpc|high performance`) and a term option (`term 1`, `term 2`, `term 3`, `terms 1 and 2`, `1&2`, `terms 2 and 3`, `full season`, `season`) → `fees-exact`: one figure, e.g. "U10 Development, Full season (2× a week): **AED 9,350**", then `prorationNote`.
     - Otherwise (band and/or programme known) → `fees-table`: the matching price rows for that band (both programmes if unknown), the kit prices, the fees-page link, then `prorationNote`. No band → the table for all bands is too long: show the band chooser buttons U6–U18 plus the fees-page link.
     - A combination not on the fees page (e.g. U8 Advanced, U18 Development 3×) → `fees-handoff`.
  5. A birth year found → `which-team`: age group, the programmes and days for it from `K.teams`, plus `copy.coachConfirms`; `young`/`old` → `copy.tooYoung`/`copy.tooOld` + WhatsApp; 2012 → `copy.born2012`.
  6. Topic search: score = number of the topic's keywords (normalised) found in the text, multi-word keywords counting 2; pick the highest; ties go to the earlier topic in `K.topics`. Score 0 → `not-sure`: `copy.notSure` + WhatsApp + the quick buttons.
- Button mapping: topic id → `{ label: topic title in lang, action:'ask', value: id }`; `whatsapp` → `{ action:'whatsapp' }` with the label `copy.btnWhatsapp`; `trial` → `{ action:'trial' }`; `fees-page` → `{ action:'link', value: K.contact.feesUrl }`.

- [ ] **Step 1: Write the failing tests** (add to `matcher.test.js`). A table test `answers land on the right reply` — each row `[text, expected id, lang]`:
  - `['How much is the full season for development U10?', 'fees-exact', 'en']` and the text contains `9,350` and the proration note.
  - `['price for advanced born 2016 term 2', 'fees-exact', 'en']` and contains `5,049`.
  - `['كم سعر الموسم الكامل للتطوير مواليد ٢٠١٥', 'fees-exact', 'ar']` and contains `9,350` (or `٩٬٣٥٠` if Arabic digits are chosen — pick one and assert it).
  - `['how much are the fees?', 'fees-table', 'en']` and contains the fees-page URL.
  - `['fees for U6', 'fees-table', 'en']` and contains `6,820` and `3,930` (not `3,830`).
  - `['how much if we start in January?', 'handoff', 'en']`, `['what is the prorated amount?', 'handoff', 'en']`, `['can we pay in instalments', 'handoff', 'en']`, `['كم السعر إذا بدأنا الآن', 'handoff', 'ar']` — and none contains a digit sequence of 3+ digits.
  - `['price for one session a week', 'fees-handoff', 'en']` — no 3+ digit sequence except the phone number.
  - `['fees for my daughter', 'girls-fees', 'en']` and contains `6,050` and the girls note.
  - `['I want to book a trial', 'trial', 'en']`, `['ابغى اسجل ولدي', 'trial', 'ar']` — never contains "confirmed".
  - `['my son was born in 2015', 'which-team', 'en']` and contains `U12`; `['born 2023', 'which-team', 'en']` with the too-young copy; `['born 2012', 'which-team', 'en']` with the born-2012 copy.
  - `['where do you train?', 'venue', 'en']` and contains `Al Maryah`; `['when does term 2 start', 'terms', 'en']`; `['I forgot my password', 'forgot-password', 'en']`; `['do girls play?', 'girls', 'en']`.
  - `['asdfgh', 'not-sure', 'en']`; `['', 'empty', 'en']`; `['   ', 'empty', 'en']`.
  - `['<img src=x onerror=alert(1)>', 'not-sure', 'en']` — and the reply text does not contain `<img` (the matcher never echoes input).
  - `['a'.repeat(2000), 'not-sure', 'en']` — returns within the test without throwing.
  - `answerTopic('fees','ar',K).lang === 'ar'` and every button has a non-empty `label`.
- [ ] **Step 2: Run to verify it fails**
  Run: `node --test website-chat/test/`  Expected: FAIL, `answer is not a function`.
- [ ] **Step 3: Implement `answer` and `answerTopic`** in `website-chat/src/matcher.js` following the rule order above. Prices are formatted `AED 9,350` (EN) and the same digits in Arabic text; a table is plain lines, `Term 1 (15 weeks): AED 5,610`.
- [ ] **Step 4: Run to verify it passes**
  Run: `node --test website-chat/test/`  Expected: all PASS. Adjust keywords in `knowledge.js` (not the rules) when a topic row fails.
- [ ] **Step 5: Commit**
  ```bash
  git add website-chat/src/matcher.js website-chat/src/knowledge.js website-chat/test/matcher.test.js
  git commit -m "Website chat: answer rules (hand-off first, trial, fees from the fees page, which team, topics)"
  ```

---

### Task 4: The widget (Coral pitch) and the build

**Files:**
- Create: `website-chat/src/styles.js`, `website-chat/src/widget.js`, `website-chat/build.js`, `website-chat/demo.html`, `website-chat/assets/logo-on-light.png` (copy of `public/brand/logo-on-light.png`)
- Produces: `website-chat/dist/laliga-chat/` (git-ignored): `laliga-chat.js`, `laliga-chat-knowledge.js`, `logo-on-light.png`, `demo.html`
- Modify: `.gitignore` (add `website-chat/dist/`)

**Interfaces:**
- Consumes: `LaLigaChatMatcher.answer / answerTopic` (Task 3), `LALIGA_CHAT_KNOWLEDGE` (Task 1).
- `build.js`: `laliga-chat.js` = `matcher.js` + `styles.js` + `widget.js` concatenated in one IIFE; `laliga-chat-knowledge.js` = `knowledge.js` as is. Run with `node website-chat/build.js`.
- Script-tag config read by `widget.js` from `document.currentScript`: `data-trial` (CSS selector to click, or the name of a global function), `data-trial-url` (fallback link), `data-fonts` (folder URL holding the LALIGA `.otf` files named as in the LaLiga fonts zip), `data-position` (`right` default | `left`), `data-lang` (`en` | `ar`, default from `<html lang>`), `data-knowledge` (URL; default: `laliga-chat-knowledge.js` next to the script).
- Public API: `window.LaLigaChat = { open(), close(), setLang(lang) }`. A second inclusion of the script does nothing when `window.LaLigaChat` already exists.

- [ ] **Step 1: Write `styles.js`** exporting one CSS string for the Shadow DOM, matching the approved mockup (`.superpowers/brainstorm/643-1795703831/content/chat-directions.html`, direction A): launcher 58px coral circle with the 8×8 secret-code speech-bubble SVG (paths as in the mockup's launcher); window 360×560, radius 18px, shadow; coral header with the logo on a white badge, title in Headline Wide Bold, turquoise status dot, the white cut-out shapes at 22% opacity; academy bubbles `#F3F3F3`, visitor bubbles `#00001B`/white; coral outline pills, the primary pill filled; input row with the coral send button; `@media (max-width: 480px)` full screen; `[dir=rtl]` mirrors the layout and the launcher side; `@media (prefers-reduced-motion: reduce)` turns off the animations. Fonts declared with `@font-face` only when `data-fonts` is set.
- [ ] **Step 2: Write `widget.js`**:
  - Creates one host `<div id="laliga-chat-root">` with `attachShadow({mode:'open'})`, injects the CSS and the markup; never adds global styles.
  - Loads the knowledge script (`data-knowledge` or the default URL). If it fails, the window shows `copy`-free fallback text "Message us on WhatsApp: +971 55 947 3832" with the WhatsApp button (hard-coded EN/AR strings in `widget.js`).
  - Launcher (`button`, `aria-label` "Open chat with LaLiga Academy"); window `role="dialog"` `aria-modal="false"` with a labelled title; Esc closes; focus moves to the input when opened and back to the launcher when closed; Tab stays inside the open window.
  - Teaser bubble after 8 s, once per visit (`sessionStorage['laliga-chat-teaser']`), hidden as soon as the chat opens or the teaser is closed.
  - Messages rendered with `textContent`; `**bold**` turned into `<strong>` by splitting the text and creating nodes (never `innerHTML` with visitor text); `\n` → line breaks.
  - Buttons: `ask` → shows the label as the visitor's message and `answerTopic(value)`; `whatsapp` → `window.open('https://wa.me/971559473832?text=' + encodeURIComponent(K.contact.waText[lang]), '_blank', 'noopener')`; `trial` → click `document.querySelector(data-trial)` if it exists, else call `window[data-trial]()` if it's a function, else open `data-trial-url`, else open WhatsApp; `link` → open the URL in a new tab.
  - Typed text: shown as the visitor's message, then `answer(text, currentLang, K)` after a 400–700 ms "typing" dots delay. A question typed in Arabic switches the reply language for that reply; the EN/عربي switch in the header sets `currentLang` and the window `dir`.
  - Conversation, open state and language kept in `sessionStorage['laliga-chat-state']` (JSON, last 40 messages), every access in try/catch.
- [ ] **Step 3: Write `build.js`, `demo.html` and the `.gitignore` line.** `demo.html` has two links: the plain page, and `?bootstrap=1`, which loads Bootstrap 4.6.2 from `cdn.jsdelivr.net/npm/bootstrap@4.6.2/dist/css/bootstrap.min.css` and a `<button id="open-trial-popup">` whose click shows an alert "trial pop-up opened"; the script tag uses `data-trial="#open-trial-popup"`. A third link `?ar=1` sets `<html lang="ar" dir="rtl">`.
- [ ] **Step 4: Build and check the tests still pass**
  Run: `node website-chat/build.js && node --test website-chat/test/`
  Expected: `dist/laliga-chat/` contains the four files; tests PASS.
- [ ] **Step 5: Check in the browser** (serve `website-chat/dist/laliga-chat/` with `npx --yes http-server@14.1.1 website-chat/dist/laliga-chat -p 5177` in the background, open `http://localhost:5177/demo.html` in the browser pane):
  - It looks like mockup A at desktop width and is full screen at 375px.
  - Ask "fees for U6": `AED 3,930` shows, plus the proration line. Ask "how much if we start now": no figure.
  - Type `<img src=x onerror=alert(1)>`: it shows as literal text and no alert fires.
  - `?bootstrap=1`: the widget looks identical and the page's own buttons are unchanged. "Book a free trial" fires the page's alert.
  - `?ar=1`: right-to-left, launcher on the left, Arabic greeting.
  - Paste the script tag twice into the demo (devtools): still one launcher.
  - In the devtools console, `Object.defineProperty(window,'sessionStorage',{get(){throw new Error('blocked')}})` and reload: the chat still opens and answers.
  - Block `laliga-chat-knowledge.js` (rename it in dist): the fallback WhatsApp message shows.
- [ ] **Step 6: Commit**
  ```bash
  git add website-chat/src/styles.js website-chat/src/widget.js website-chat/build.js website-chat/demo.html website-chat/assets/logo-on-light.png .gitignore
  git commit -m "Website chat: Coral pitch widget in a Shadow DOM, demo page and build"
  ```

---

### Task 5: Hand-over package for the old site's developer

**Files:**
- Create: `website-chat/INSTALL.md`, `website-chat/ANSWERS.md` (generated)
- Modify: `website-chat/build.js` (copy `INSTALL.md` into dist; generate `ANSWERS.md`; produce `website-chat/dist/laliga-chat.zip` with PowerShell `Compress-Archive` when on Windows, else `zip`)
- Modify: `.dockerignore` (add `website-chat`), `PROGRESS.md` (new section, house style), `CLAUDE.md` ("Where things are" row: Website chat → `website-chat/`, spec)

**Interfaces:**
- Consumes: Task 4 build output.

- [ ] **Step 1: Write `INSTALL.md`** (plain English, for a PHP/Laravel developer): copy the `laliga-chat/` folder to the site's public folder; add the one script line before `</body>` in the main layout, with every `data-` option explained; how to find the selector of the existing free-trial pop-up button for `data-trial`; set `data-fonts` to the folder where the site already keeps the LALIGA font files; nothing is sent to any server and no cookies are set; how to update prices or term dates (edit `laliga-chat-knowledge.js` only); how to test (`demo.html`); how to remove it (delete the line).
- [ ] **Step 2: Generate `ANSWERS.md`** from `knowledge.js` in `build.js`: every topic with its EN and AR answer side by side, the copy strings and the price table, so Karim can review the wording and a native speaker can check the Arabic.
- [ ] **Step 3: Check the package**
  Run: `node website-chat/build.js && node --test website-chat/test/`
  Expected: `website-chat/dist/laliga-chat.zip` exists and holds `laliga-chat.js`, `laliga-chat-knowledge.js`, `logo-on-light.png`, `demo.html`, `INSTALL.md`; tests PASS.
- [ ] **Step 4: Check on the new homepage too**: copy `dist/laliga-chat/` next to a scratch copy of `C:\Users\karim\Downloads\laliga-homepage-v6\laliga-homepage-v6\index.html` (in the scratchpad, not in Downloads), add the script line with `data-trial="a[href='#book']"`, open it in the browser pane: the widget shows, and "Book a free trial" scrolls to the booking section.
- [ ] **Step 5: Update `PROGRESS.md` and `CLAUDE.md`, add `website-chat` to `.dockerignore`, and commit**
  ```bash
  git add website-chat/INSTALL.md website-chat/ANSWERS.md website-chat/build.js .dockerignore PROGRESS.md CLAUDE.md
  git commit -m "Website chat: hand-over package (install guide, answer list for review)"
  ```
