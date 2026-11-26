# LaLiga Academy website chat — design (26 Nov 2026)

## Why
Visitors to laligaacademyabudhabi.com have questions about programmes, teams, times, term dates and fees. Karim
wants a chat on the website that answers them at any hour, in the LaLiga look. Trials and anything personal
stay with people: the WhatsApp number is answered by a member of the team (the WhatsApp agent built earlier on
26 Nov stays switched off).

## Decided by Karim
- **Answers questions only.** It never books, collects details or confirms a trial. For a trial, or to join,
  it sends the visitor to **WhatsApp (+971 55 947 3832)** or the **free-trial pop-up form**, and says the team
  will get back with the confirmation.
- **Prices:** it may give the **standard prices** from the 2026/27 price list (the fees page), or point to the
  fees page. It **never gives or confirms a prorated / mid-term amount, an instalment split or a discount
  amount**: those come from the admin team once the family is in touch.
- **Frontend only.** Nothing is added to the admin backend or any server: no AI, no keys, no stored chats.
- **Look: "A · Coral pitch"** (mockup `.superpowers/brainstorm/…/chat-directions.html`), following the LALIGA
  brand manual (v7, 2023) and the LALIGA fonts.
- **Built in this repository, then handed to the old site's developer**, who installs it on the current live
  website. It must also work on the new homepage later without changes.

## Approaches
1. **Guided assistant written into the page (chosen).** Quick-reply buttons plus a typed-question search over
   a knowledge list we write, in English and Arabic. Free, no key, no server, can't invent a price or promise
   a trial. Limit: an unusual question gets "not sure, message us on WhatsApp" rather than a clever reply.
2. Real AI assistant with its key in a small function on the homepage's Vercel project. Smarter with odd
   questions, but per-message cost, occasional wrong wording of prices/dates, and server code after all.
   Possible later upgrade: the window, buttons and knowledge carry over.
3. Ready-made chat service (Tidio etc.). Monthly fee, chats held by the vendor, less control over the look.

## What the visitor sees
**Launcher:** coral circle bottom-right (bottom-left in Arabic) with a new "secret code" icon: four brand
shapes on the manual's 8×8 grid reading as a speech bubble (quarter circle, square, triangle tail, quarter
circle), in white. Once per visit, ~8 s after load, a small teaser "Questions? Ask us 👋" appears beside it and
fades; never again that visit once closed or opened (sessionStorage).

**Window (desktop ~360×560, phone full screen):**
- Coral #FF4B44 header: academy logo on a white rounded badge, "ASK THE ACADEMY" (LALIGA Headline Wide Bold),
  a turquoise #00D4D6 dot with "Answers in English or العربية, any time", close button. Brand shapes cut in
  white at ~22% opacity in the header's top-right (sizes and spacing per the manual: shapes kept apart by at
  least 1/8 of the smallest shape).
- White chat area. Academy bubbles light grey (#F3F3F3), visitor bubbles near-black #00001B with white text.
  Prices in LALIGA Headline Std Bold.
- Reply buttons under each answer: coral outline pills; the main action filled coral.
- Input "Type your question…" with a coral send button. EN/عربي switch in the header.
- Colour proportions follow the manual: coral main, white/light-beige backgrounds, black for contrast,
  turquoise/soft purple only as small highlights; no rich-black backgrounds.
- **Fonts:** LALIGA Headline (titles, buttons, prices) and LALIGA Text (messages). The live site already serves
  the LALIGA fonts, so the widget uses the site's own files where present (configurable URL), else Arial (the
  manual's fallback). Arabic: Noto Kufi Arabic (as the parent portal) with full right-to-left layout.

## What it can answer (first version)
Opening message: "Hi! 👋 Ask me about programmes, teams, training times, term dates or fees." with buttons
**Programmes · Which team? · Fees · Training times · Term dates · Free trial**.

Topics, written from the same sources as the WhatsApp agent's knowledge (handbook, guidebook, website,
Karim's Management Hub), in EN and AR:
- About the academy, the methodology and four pillars, coaches, recent titles.
- Programmes: Development / Advanced / HPC, who each is for, sessions a week, session length.
- **Which team?** — the visitor gives the child's birth year (or date of birth); the chat names the age group
  and the programmes/teams that take it, with days and slot, using the age table (incl. play-up and
  "too young / too old"). Always adds that the coach confirms the level after the free trial.
- Training days and times, venue (ACTIVE Al Maryah Island), matches on Sundays.
- Term dates 2026/27, breaks, Ramadan note (times confirmed by coaches).
- **Fees (Karim, 26 Nov):** the chat quotes **only what the public fees page shows**
  (laligaacademyabudhabi.com/price), VAT included, by term option (Term 1/2/3, Terms 1&2, Terms 2&3, Full
  season):
  - Development, 2× a week: U6/U8 4,092 · 2,455 · 1,910 · 4,910 · **3,930** · 6,820 (the page says 3,830 for
    Terms 2&3; 3,930 is right and Karim corrects the page). U10–U16: 5,610 · 3,366 · 2,618 · 6,732 · 5,387 · 9,350.
  - Advanced & HPC, 3× a week: U9–U15: 8,415 · 5,049 · 3,927 · 10,100 · 8,079 · 14,027. U16/U18: 8,415 · 5,049 ·
    3,927 · 6,732 · 5,834 · 10,659 (quoted as the page shows them).
  - Kits: Development 350 (PUMA training set), Advanced & HPC 550 (PUMA training & match set). Leagues/cups
    offered: Man City League, Mina Cup, Ramadan Cup, Abu Dhabi Cup (no league price is on the page, so none is
    quoted). Ramadan note: Term 2 is priced with the holy month taken into account.
  - **Every price answer ends with:** if the child joins after the term has started, the fee is prorated for
    the sessions already missed, and the exact amount is confirmed by the team (WhatsApp button).
  - **1× a week, or any combination not on the page** → no figure; the team gives it on WhatsApp.
  - **Girls (Karim, 26 Nov):** give the Girls price from the admin price list (2× a week: 3,630 · 2,178 · 1,694
    · 4,356 · 3,488 · 6,050), and say there are no girls-only teams at the moment, she is welcome to join the
    boys' team of her age, and the Girls rate stays the same there.
  - Asked generally → a compact price table for the visitor's age band plus the fees page link.
  - Prices live in one table in the knowledge file; when the season or the fees page changes, that table is
    updated (the fees page and the admin price list should agree).
- Competitions (names only, fees separate), camps (dates not published → WhatsApp), siblings (a discount
  exists; amounts from the team), house rules, kit.
- Existing parents: portal link, forgot password, term reports, "online payment coming soon".

**Always handed to the team (WhatsApp / trial form buttons, no figures):** joining mid-term or "how much if we
start now", prorated or remaining-sessions amounts, instalments, discount amounts, refunds and cancellations,
anything about a family's own invoice, payment, child or account, complaints, unannounced dates (Abu Dhabi
Cup, Ramadan times, camps, trips).

**Trial / join intent** ("book", "trial", "register", "join", Arabic equivalents): "The first step is a free
trial. Send us a message on WhatsApp or fill in the free-trial form, and the team will get back to you with the
confirmation." + buttons **💬 WhatsApp us** (opens `wa.me/971559473832` with a ready message in the visitor's
language) and **Book a free trial** (opens the site's pop-up form, see Installation).

**Not understood:** "I'm not sure about that one. Our team can help on WhatsApp." + WhatsApp button + the
topic buttons.

## How it works (frontend only)
- One self-contained script `laliga-chat.js` (no framework, no external requests except the font/logo files
  it is told about). Renders inside a **Shadow DOM** so the old site's Bootstrap/jQuery styles can't break it
  and it can't break the site. Accessible: button and dialog roles, focus trap, Esc closes, keyboard
  navigation, screen-reader labels, respects `prefers-reduced-motion`.
- **Knowledge file** `laliga-chat-knowledge.js`: plain data the academy can update without touching code —
  topics with answers (EN + AR), keywords/synonyms per language, follow-up buttons, the age table, the price
  table and the term dates. Prices and dates live in one place each.
- **Matching:** normalise the typed text (lower case, Arabic letter variants and diacritics folded, digits in
  both scripts), detect language, then score topics by keyword hits. Before topic search, fixed rules run in
  this order: (1) hand-off words (prorated, mid-term, start now, instalment, discount amount, refund, cancel,
  invoice, complaint…) → hand-off answer; (2) trial/join words → trial answer; (3) a year or date of birth →
  "which team" answer; (4) fee question with an age band/sessions/term option found → that exact list price,
  else the band's table. Below a confidence threshold → "not sure" answer.
- Nothing is sent anywhere and nothing is stored except sessionStorage flags (teaser shown, open/closed,
  the current conversation so a page change within the visit keeps it).
- Language: follows the page's `<html lang>`/`dir` first, then what the visitor types; the switch overrides.

## Installation (what the developer receives)
A folder `laliga-chat/` (built from `website-chat/` in this repo) with `laliga-chat.js`,
`laliga-chat-knowledge.js`, the logo, and `INSTALL.md`. One line before `</body>` on every page:
```html
<script src="/laliga-chat/laliga-chat.js" defer
        data-trial="#their-popup-trigger"  data-fonts="/path/to/their/lalig-fonts/"></script>
```
- `data-trial`: CSS selector of the element that opens the existing free-trial pop-up (the chat clicks it), or
  a global function name; if neither works, the chat falls back to the website's trial page/section URL
  (`data-trial-url`). The developer fills this in for the live site; on the new homepage it points at `#book`.
- `data-fonts`: folder of the site's LALIGA font files; omitted → Arial.
- `data-position="left"` optional. A test page `demo.html` shows the widget on a blank page.

## Testing
- Unit tests for the matcher on a table of real questions in EN and AR (incl. typos and Arabic variants): each
  must land on the right topic, and every pricing question that implies a start date, instalments or a
  discount must land on the hand-off answer, never a figure.
- Price answers checked against the fees page figures above (and the Girls row against the admin price list,
  `src/database/seed-academy.ts`, PRICE_SHEET); every price answer carries the proration sentence.
- Manual check in the browser: desktop, phone width, Arabic RTL, keyboard only, on a page that loads Bootstrap
  (to prove the Shadow DOM isolation), and on the new homepage v6.

## Non-goals and anti-goals
- No booking, no forms, no personal data, no AI, no server, no analytics in this version.
- Anti-goals: a prorated/mid-term/discount figure ever shown; a trial ever "confirmed"; the widget breaking or
  restyling the live site; prices that drift from the fees page (one price table, updated with the season).

## Calls made in writing this (Karim to check)
- Teaser bubble once per visit after ~8 s; conversation kept for the visit only (sessionStorage).
- Shadow DOM isolation; fonts taken from the live site's own LALIGA files (it already serves them), Arial
  otherwise. Note: the LaLiga font files carry "no web embedding" (homepage audit) — LaLiga's OK is still the
  academy's to obtain; the widget works with Arial if needed.
- Free text that mentions a start date ("starting next week", "from January") counts as a prorated question →
  hand-off, never a figure.
- Arabic answers are drafted by the builder and checked by a native speaker before handover.

## Left to the builder
Exact wording (Karim reviews the answer list before handover; Arabic checked by a native speaker), keyword
lists, scoring threshold, animation details, file layout inside `website-chat/`, build step (if any).
