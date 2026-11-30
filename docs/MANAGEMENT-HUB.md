# Management hub: hand-over

Built 28 Nov 2026 from Mahmoud's brief ("Management hub module — brief for Karim", 27 Nov 2026) and his hub
mock-up. Changed 29 Nov 2026 after Karim's review and Mahmoud's updated section 5 (the budget-workbook business
plan). Branch `management-hub`. This note is for the developer who merges it into the live codebase.

## What it is

A **Management** group in the admin menu (between Finance and Engagement) with five pages. The brief's Finance
recap was dropped (Karim, 29 Nov 2026).

| Page | Key | Permission | What it does |
|---|---|---|---|
| Today | `mgmtToday` | `management.view` | Starts with the **season chart** (the hub's strip, in the LALIGA brand colours). Then the **school calendar and key dates** table and **Coming up**, which lists only the important dates. Then the action list. Each line opens the screen that owns it. |
| Tasks & decisions | `mgmtTasks` | `management.view` | Four tabs: tasks, decisions, key dates and the school calendar. |
| Payables | `mgmtPayables` | `payable.view` | Payables, and suppliers with their contacts. No link to customer invoices or revenue. |
| Season planner | `mgmtPlanner` | `planner.view` | One plan per future season, finalised into locked versions and applied to create the new season. |
| Playbook | `mgmtPlaybook` | `playbook.view` | Call guide, refund policy (word for word), rulings and how-to notes. Live values, search, and the late-joiner and instalment quote calculators. Works on a phone. |

**Today, in detail**
- **Season chart:** terms and breaks, pitch bookings, sales windows, Ramadan, the Ministry school calendar, public
  holidays, important key dates and today.
- **Coming up:** term starts and ends, closures, Ramadan, holidays, competitions and the key dates ticked
  important. It covers the next six weeks, eight dates at most. A key date on the same day as one of the system's
  own entries is dropped.
- **Action list:** tasks due, decisions waiting, trial follow-ups, full teams, today's sessions and registers,
  money overdue, payables due, stock LOW or OUT, and the next planning step.

**Tasks & decisions, in detail**
- **Tasks:** owner, urgency, due date, workstream.
- **Decisions:** an answered ruling becomes a Playbook ruling.
- **Key dates:** kind `MANAGEMENT` in `academy_events`, with a ★ "important" tick that puts a date in Coming up.
- **School calendar:** kind `SCHOOL` in `academy_events`.

**Payables, in detail**
- Each payable has a status, an approval (`payable.approve`), a paid date and an attached PDF (up to 3 MB).
- Suppliers are a compact list; a row opens to show its contacts.

**Season planner, in detail**
- Sections: seven steps, calendar, breaks, venue plan, team split, market research, prices, the business plan
  (`planner.budget`, below) and content.
- Each venue period has a rate an hour and hours a week (15 unless typed), so it is costed.
- **Finalise** makes a numbered, locked version with a PDF.
- **Apply** (`planner.apply`) creates the new season, not active.

**Nothing is set in two places.** Prices stay in Price list, terms in Seasons, teams in Teams, hours in Training
hours. The only write outside the module's own tables is the planner's Apply, through `StructureService`,
`TeamsService`, `AcademyCalendarService` and the price list, and it never touches the current season.

## The business plan (brief section 5, as updated by Mahmoud on 28 Nov 2026)

It follows the academy's budget workbook, in five parts. The sums live in `planner.ts`: pure and unit-tested.
They were also run on the same plan as the hub's own `plFees`, `plDisc` and `plCalc`, with identical results:
fees, discounts, net fees, athletes on the pitch per term, venue costs and training weeks.

1. **Athletes by package.** For each price band, the athletes on each of the six packages (`a0`–`a5` on the band).
   - A pitch limit (`limit`, 308 by default) is tested term by term:
     - Term 1 = Term 1 + Terms 1 & 2 + Full season;
     - Term 2 = Term 2 + Terms 1 & 2 + Terms 2 & 3 + Full season;
     - Term 3 = Term 3 + Terms 2 & 3 + Full season.
   - It shows the room left in each term, and the places in the team split against the limit.
2. **Discounts** (`disc`): name, share of athletes %, rate %, and the fees it applies to. The four bases are all
   fees; full season; full season, Term 1 and Terms 1 & 2; full season at three a week.
3. **Season cost by period** (`costs`, each line with a basis note):
   - Term 1 runs to the first day of Term 2, breaks included.
   - Term 2 runs to the first day of Term 3.
   - Term 3 runs to the Monday after its last day.
   - The off-season is the rest of a 52-week year, as the hub works it out.
4. **Other income by period** (`revenue`): kit sales, league and competition charges, camps and trips, and
   sponsorship. Training fees are worked out, not typed.
5. **What it works out:**
   - fees (athletes × package price), discounts and net fees;
   - season cost, and net profit from fees and with other income;
   - the cost lines still blank;
   - the venue plan's cost against the Venue line;
   - cost per team and break-even per athlete.

**Who sees it**
- The pay lines are named but blank on purpose: the hub page was open to anyone with its link.
- The whole block is `planner.budget` only. Someone without `planner.budget` never receives it, and their saves
  keep it as it was.
- Apply reads each band's age categories from its name unless they are typed ("U10–U18" gives U10 to U18,
  "Girls" gives GIRLS).

## The one file to adapt: `src/modules/management/system-bridge.ts`

Two screens the brief reads are **not in this copy of the backend**:
- Settings → Training hours, and Settings → Instalment policy (`POST /instalments/suggest`);
- Operations → Coach attendance.

Every part of the module reads them only through `ManagementBridge`:

| Method | Used by | Default here | On the live codebase |
|---|---|---|---|
| `trainingWindow(today)` | Today, Playbook `{{trainingNow}}` | Earliest start and latest end of the active season's teams, plus the calendar's Ramadan entry | Call the Training hours service: the window in force and the next change |
| `instalmentQuote({ total, startDate, count })` | Playbook instalment calculator | `available: false` with the reason | Call the service behind `POST /instalments/suggest` |
| `coachDaysUnmarked(from, to)` | Today → Gaps | `available: false` | Coach attendance: part-time coach days with sessions and no mark |
| `writeTrainingHours(seasonId, windows)` | Planner Apply | Reports each window as "not created" | Create the per-term and Ramadan windows for the new season, skipping any already there |

To adapt a method:
1. Inject the service in the constructor.
2. Import its module in `management.module.ts`.
3. Replace the method's body.

While a method returns `available: false`, the pages show its reason text, so nothing shows a made-up figure.

## Small changes outside the module

**`academy_events`**
- Two new kinds: `MANAGEMENT` (key dates) and `SCHOOL` (the Ministry school calendar).
- Three new columns: `concerns`, `repeatRule` and `important`.
- `GET /academy-events` leaves both new kinds out unless asked for by kind. `kind=MANAGEMENT` needs
  `management.view`, because key-date notes carry supplier amounts and coaches can list the calendar.
- `POST /academy-events` refuses both kinds: they are added from the Management pages.
- Neither kind is ever a closure. The dashboard timeline already lists only its own kinds.

**Season chart lanes** (`season-chart.ts`)

| Lane | Where it comes from |
|---|---|
| Terms | Seasons |
| Breaks | `HOLIDAY` entries |
| Pitch | `PITCH_BOOKING` entries, coloured grass, astroturf or Dome from the title |
| Sales windows | key dates whose title says "sales window" or "drive" |
| Ramadan | the calendar's Ramadan entry |
| School | `SCHOOL` entries |
| Public holidays | short entries named Eid, National Day and the like |

For the pitch colours to show, name each booking after its pitch: "Grass Pitch 1, 6–9 pm", "Astroturf Pitch 3 …",
"Indoor Dome …".

**Other files**
- `permissions.catalog.ts`:
  - actions `budget` and `apply`;
  - modules `management`, `payable`, `planner` and `playbook`;
  - the role defaults below. The seed applies them on deploy, as it does for every system role.
- `CompetitionsModule` now exports its service, and `app.module.ts` registers `ManagementModule`.
- `app-setup.ts`: a 4.2 MB body limit on `POST /api/v1/management/payables/:id/document` only. That fits a 3 MB
  PDF in base64, under Vercel's 4.5 MB request cap.
- `public/index.html` loads `public/management.js` and `public/management.css` after `app.js`:
  - The pages live in their own file so they merge cleanly. `management.js` adds its `PAGES`, `VIEWS` and
    actions to the ones in `app.js`, so it must load after `app.js`.
  - It also adds a **☰ Menu** button on screens below 760 px. The admin hides its side menu there, and Maureen
    must reach the call guide from a phone.
  - `management.css` uses the LALIGA brand colours (coral #FF4B44, ink #00001B, turquoise #00D4D6) and follows
    the admin's light/dark switch.

## Permissions (brief defaults, with Karim's calls on the open points)

| Role | Gets |
|---|---|
| Super Admin | everything (`*`) |
| General Admin (Maureen) | `playbook.view` (call guide, live answers, both calculators) and `management.view` (Today; her own tasks; decisions and key dates read-only) |
| Finance | `payable.view`, `payable.edit`, `playbook.view` |
| Coach | `playbook.view` only. Calculators and money entries are hidden: each entry lists the roles that see it, and the loader limits Fees, Paying, Cancelling, the policy and the rulings to General Admin, Finance and Sales. |
| Others | nothing new; add per role in System → Roles |

- `payable.approve`, `planner.apply` and `planner.budget` are Super Admin only.
- "Head coach edits the team split" needs a per-user grant, because a permission covers the whole planner page.
  Give the head coach a custom role with `planner.view` + `planner.edit`. The business plan stays hidden from
  them (`planner.budget`).

## Decisions taken on the brief's open points

1. **Roles:** as above.
2. **Apply creates the price list:** yes. It writes one row per age category and sessions-a-week band, priced
   from the plan's day rates and its own calendar. After Apply, Finance → Price list owns the rows.
3. **Payables approval:** yes. An Approve button records who approved and when. Changing an approved amount
   sends it back to "Awaiting approval". Paid payables can't be deleted.
4. **Part-time hourly rates:** never held.
5. **Arabic Playbook:** not built. The admin is in English; entries can hold Arabic text if management writes it.

## Loading Mahmoud's export

```
npm run management:load -- --dir ./seed            # dry run: prints what it would create, update or skip
npm run management:load -- --dir ./seed --apply    # writes, in one transaction
```

- **Safe to run again.** Rows are matched by the hub's own ids, Playbook entries by a stable key, suppliers by
  name, and key dates and school dates by kind, title and date.
- **Owners** are matched to staff users by first name. Unmatched names (Accounts, Coaches) are kept as a name
  on the task.
- **People:** the team and coach rows of `people.json` are never loaded, because they are users. The rest become
  suppliers, grouped by organisation.
- **School dates:** all of them go in as kind `SCHOOL`, and none is a closure. Closures change the training
  schedule and stay with Operations.
- **Important key dates:** the first load ticks the season's own dates, the sales windows and the notice
  cut-offs. A later load never resets a tick someone changed.
- **The 2027-28 plan draft** is created only if there is no plan for that season yet. Use the export of
  28 Nov 2026 or later: it carries the new business plan fields.
- **Before live:** ask Mahmoud for a fresh export (the hub stays in use until then) and rehearse on a Neon
  branch. The files hold supplier amounts and business contacts, so keep them out of the repository.

## Deploying

1. Merge the branch. The migration `1795939493955-ManagementHub` runs with `npm run release`.
   `docs/sql/management-hub.sql` is the same change by hand, for a database where migrations can't run.
2. The seed applies the new permissions and role defaults.
3. Adapt `system-bridge.ts` (above).
4. Load the export (above).
5. In the academy calendar, name the pitch bookings after their pitch so the chart can colour them.

## Tests

`src/modules/management/planner.spec.ts` (unit, 17 tests) covers:
- training weeks and package prices;
- athletes on the pitch per term, fees and discounts;
- venue cost, cost periods and band categories;
- the venue, team and calendar checks, and what stops Apply;
- live values, notice cut-offs and the season position;
- the chart lanes and Coming up.

`test/management.e2e-spec.ts` (e2e) covers:
- each role's access, with Maureen on the Playbook and calculators;
- Playbook audiences and live values; the policy can't be reworded;
- own tasks only; a ruling becoming a Playbook entry;
- key dates hidden from coaches;
- payable approval with no effect on revenue;
- Finalise and Apply: an inactive season, terms and price list; run twice with no duplicates; never into a
  season the plan didn't make;
- Today: the chart, the school calendar (never a closure, hidden from the general list) and only important
  dates in Coming up. The Finance recap is gone.
