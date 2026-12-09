# GRAYSON-SHOT-LOG-001 — the shot log: shots, side effects, food noise, dose on the trend, a shot-day mover, a doctor page

- **Authorization:** Gavin, 2026-12-02 22:26 CT, in the planning project's chat. Shown the six parts below (row L15,
  "Shot log", built after L9b and L9c and ahead of L12, the estimated drug-level chart left out), he answered **"Yes,
  write L15"**. The research behind it is Grok Round 10 (medication companion apps, saved Dec 2 in the planning
  files). His standing rules: **"I should be able to edit and tweak or correct everything in this
  app"**; Delta never acts without his yes and always says why; no scores, no streaks, no guilt; data stays on his
  phone and his Drive. **Merging this brief approves the scope and the defaults below**, each marked as his to change.
- **Lane: PROTECTED.** Health records (a medication, its dose and symptoms), new event types and payload validators, a
  new phone-alert kind inside the notification contract, and what Delta may read and say about a medication. No Dexie
  version, no new table, no Engine change, no TODAY change, no TRAIN UI change, no Health Bridge (Android) change, no
  new dependency or provider. Two PRs (L15a, L15b), each with green CI, a fresh-context reviewer's exact-head PASS, and
  **Gavin merges**.
- **Starting commit:** written against `d1133d8` (master after #792). Starts only after L9b and L9c have merged.
  Re-fetch `origin/master` and record the exact start SHA in each PR.
- **Builder:** whichever builder is free after L9c, one at a time. By default Claude Code "Project GRAYSON TRAIN
  builder", which builds L9b and L9c just before and L12 just after; Gavin may name another chat. Branches
  `claude/grayson-shot-log-001a` and `-001b`. **Reviewer:** a fresh-context reviewer, never the builder.
- **Order:** row **L15** in [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md): after L9c, ahead of L12. See "Why this
  slot".

## Objective and benefit

GRAYSON has no place for a weekly injectable medication. The only medication thing in the app is Minimum Day's MEDS
tick, which by a locked rule stores no name or dose. So the shot,
how he felt after it, and when the dose changed live in his head or in a second app, and Delta can't plan around a
rough day after a shot. Round 10's users said the same: the worst setup is "a generic tracker with a medication field
slapped on, or two apps to juggle", and the next worst is lost data.

After this, one home holds it:

1. **Shot log:** one tap logs dose, site and time. The next site is suggested. One quiet reminder on shot day.
2. **Side effects:** a 0–10 rating for each of his own symptoms, shown against days since the shot.
3. **Food noise:** an optional one-tap daily slider, shown the same way, as information only.
4. **Dose on the weight trend:** a mark where the dose changed and the trend's pace since then. It never suggests a
   dose.
5. **Shot-day mover:** for shift weeks. He picks the day; GRAYSON checks the gap from his last shot and to the next one
   and moves it only on his yes.
6. **Doctor page:** one page of his own logs that he edits before showing his prescriber.

GRAYSON records and shows. It never changes, suggests or judges a dose, a day or a symptom. The most it ever says is
"worth raising with your prescriber".

## What already exists (checked on `d1133d8`)

- **No medication, injection or dose record anywhere.** `markMedsCompleted` (`src/application/commands.ts`) and
  `GenericCompletionPayload` (`src/domain/common/types.ts`) are Minimum Day's MEDS tick: "no medication names/doses
  stored" by the locked MEDS minimum. **That stays as it is.** The shot log is a separate, opt-in record; it doesn't
  read, write or satisfy MEDS.
- **Design rules already written for this:** `docs/GRAYSON_INTEGRATED_HEALTH_MISSION.md`, "Clinician-led medication
  context": medication name, dose, schedule and symptom history are private operator data, not repository facts; the
  product may prepare "an accurate question or trend summary for Gavin's clinician" and may not "change dosage/timing,
  recommend starting/stopping treatment, diagnose adverse effects, declare a symptom safe or convert an absent symptom
  log into evidence that treatment is well tolerated". `docs/GRAYSON_TRAIN_INTELLIGENCE.md` section 9 says the same for
  TRAIN. This brief follows both; see "A conflict, resolved" for Part 5.
- **Records as events, no table:** body measurements are `MEASUREMENT_LOGGED` / `_CORRECTED` / `_VOIDED` events with no
  table (`application/measurementCommands.ts`, `measurementQueries.ts`, `domain/body/types.ts`,
  `persistence/bodyRecordValidation.ts`, `application/unscopedEvents.ts`'s `logUnscopedEvent`). L6a's "doesn't count"
  mark (`application/weighInExclusion.ts`, `BODYWEIGHT_EXCLUDED_SET`) is the newest-wins pattern with UNDO through
  `writeAtomically`. The events table already rides in the native backup, the Drive backup (L0, #788) and restore, so
  new event types need no backup-format change.
- **Weight trend (L6a, #791):** `ui/screens/body/WeightTrend.tsx` draws the 60-day scale line, the smoothed trend
  (`application/weightTrend.ts`, his window 5/7/10/14 days), the goal line, and L6a's "doesn't count" and water line.
  `application/bodyTrendQueries.ts` and `weighInEvidence.ts` feed it. `application/strengthGuardrailQueries.ts` and
  `engine/strengthGuardrail.ts` are the guardrail; the pace is `weightChangeTargetPercentPerWeek` on
  `NutritionTargets`.
- **Weekly check-in:** `ui/screens/weekly/WeeklyCheckInScreen.tsx` with `Section`s (PROTEIN, EXPENDITURE, CALORIES FOR
  THIS WEEK with L6a's `StrengthGuardrailCard`, BURDEN), fed by `application/weeklyQueries.ts`.
- **Phone alerts:** `application/bridgePlan.ts` builds the moments Health Bridge shows: kinds `BEFORE_SHIFT`,
  `SHIFT_DONE`, `TASK_DUE`, `WAKE`, `WINDOW_OPEN`; `applyAlertContract` drops kinds he turned off, quiet hours and
  anything on the clock, then keeps **`MAX_PER_DAY = 3`** per lived day by `KIND_PRIORITY`. Settings in
  `application/keyMomentAlerts.ts` and `persistence/keyMomentAlertsValidation.ts` (`KEY_MOMENT_KINDS`), UI in
  `ui/screens/more/KeyMomentAlerts.tsx`. **Health Bridge is kind-agnostic** (`android/.../Moments.kt` keeps `kind` as
  a string of up to 20 characters; `MomentAlerts.kt` posts one notification per moment), so a new kind needs no
  Android change. GRAYSON-WINDOW-ALERT-001 added `WINDOW_OPEN` exactly this way. **The cap is still 3:** the cap of 4
  and editable alert names and times are L4 (GRAYSON-SHIFT-PLAN-001), which comes after L15.
- **Logging sheets:** `ui/components/RecordSheets.tsx` and `LogSheet.tsx` open PROTEIN, WATER, MEAL, SLEEP,
  BODYWEIGHT, NOTE and URGE (the quit tracker, `ui/screens/body/QuitTracker.tsx`, is the precedent for an optional
  tracker with its own sheet). DATA is `ui/screens/body/BodyScreen.tsx` (about 2,750 lines: mount new UI from its own
  files, don't grow it).
- **Export:** `application/recordsExport.ts` (EXPORT-001) writes readable CSVs by area (`EXPORT_AREAS`), with
  `csvCell` guarding formula injection.
- **History:** `ui/screens/history/historyCopy.ts` names each event type in History.
- **Delta:** `application/operatorContext.ts` builds what Delta reads; note- and journal-based facts follow the
  personal opt-in (`deltaFacts.ts`). Delta's standing rules are `PERSONA` in `application/alfred/alfredClient.ts`.
- **Protein:** FUEL's protein total and target, F3's heads-up (`proteinPatternQueries.ts`) and L6a's protein floor
  already exist. L15 doesn't change them.

## What he sees

### Turning it on (MORE → Shot log, L15a)

Off until he turns it on. Setup is one screen, every field prefilled and editable later:

- **Name** on screen: "Shot" (he can type his medication's name; it stays on his phone).
- **Dose unit:** mg. **Usual day:** a weekday. **Reminder:** On, at 17:00 on shot day (one alert a week).
- **Sites:** belly left, belly right, thigh left, thigh right, arm left, arm right, in that rotation order. Add,
  rename, reorder or hide.
- **Symptoms:** nausea, heartburn, constipation, diarrhoea, tiredness, headache, injection site. Add, rename, reorder
  or hide. Hiding keeps every past rating.
- **Food noise slider:** On or Off (default Off: it's optional).
- **Shortest gap between shots:** 72 hours by default (a once-weekly label rule, cited under Defaults); editable to
  what his prescriber or his medication's label says.
- **"Let Delta read your shot log?"** YES / NO, asked once with nothing preselected. Changeable here any time.

Turning Shot log Off hides it everywhere and stops the reminder; nothing is deleted. Every setting has RESET TO
DEFAULT.

### 1. Shot log (L15a)

- **Where:** a SHOT button in the LOG sheet and in DATA's recording actions, and a SHOT LOG section in DATA (own
  file, e.g. `ui/screens/body/ShotLog.tsx`), all only while Shot log is on.
- **Log a shot:** one sheet with **dose** (prefilled with his last logged dose, never any other number), **site** (the
  next one in his rotation preselected, with the reason "Last: belly left"), **time** (now; editable, back to any past
  date, never the future), an optional note. **LOG SHOT** saves. UNDO on the confirmation.
- **The section shows:** "Last shot Sun Nov 29, 17:10 · 5 mg · belly left (4 days ago). Next: Sun Dec 6." and the last
  8 shots, each tap-to-fix (dose, site, time, note) or remove, with UNDO. Nothing is ever red or "missed". A week with
  no shot logged shows nothing extra; the next-shot line simply moves on.
- **Reminder:** a new alert kind `SHOT_DAY` at his time on the next shot day, only when no shot is logged since the
  last one was due. Text: "Shot day. Log it in GRAYSON when it's done." It sits inside the contract: his per-kind
  switch, quiet hours, quiet on the clock, and the daily cap of 3. Priority after `SHIFT_DONE`, before `TASK_DUE`
  (mine, his to change once L4 makes the list editable). At the default 17:00 it lands before an 18:00 shift. If the
  cap drops it, DATA's next-shot line still shows the day.

### 2. Side effects (L15a)

- **Log:** in the SHOT LOG section and as a step offered after LOG SHOT ("How are you feeling? You can rate this
  later."): each of his symptoms on 0–10 for this lived day, one tap each, any left blank. Fix any past day, with UNDO.
- **Shown against the shot:** a small table, rows his symptoms, columns **days since shot 0–6**, each cell his average
  rating over the last 4 shots (his setting, 2–12), with how many ratings it rests on. Neutral ink, no colours, no
  verdict. Blank where he logged nothing; a blank is never read as "no side effects".
- **A high rating:** after he saves an 8 or more, one quiet line under it: "If that's severe or won't settle, it's worth
  raising with your prescriber." Never red, never a diagnosis, never "safe".

### 3. Food noise (L15a)

- With the slider On, the SHOT LOG section shows "Food noise today" on 0–10 (0 quiet, 10 loud), one tap, editable later
  for any day, with UNDO.
- It joins the side-effects table as its own row and the weekly check-in as an average. Copy says it's information only;
  nothing reads a loud day as a failure, and no calorie, pace or dose logic reads it.

### 4. Dose on the weight trend (L15b)

- A dose change is the first logged shot at a different dose from the one before. `WeightTrend.tsx` gains a thin
  vertical tick at each dose change inside its 60 days, with "5 mg" beside it (screen readers get "dose 2.5 to 5 mg on
  Nov 12").
- One line under the chart: "On 5 mg since Nov 12 (3 weeks). Trend since then: about 0.8% a week." Shown only with at
  least 2 weeks and the trend's usual minimums on that dose; it reads the same trend and "doesn't count" marks the chart
  uses.
- **It never says to raise, lower or hold a dose.** It doesn't read a slow trend as "the dose stopped working". When
  L6b's real-stall rule is built later, its stall card may add "Worth raising with your prescriber" for him on a shot
  log; that line belongs to L6b, not here.

### 5. Shot-day mover (L15b)

- In the SHOT LOG section: **MOVE THIS WEEK'S SHOT**. He picks a day and time (default his usual time).
- GRAYSON checks two gaps against his shortest gap (72 hours by default): last shot → the moved shot, and the moved shot
  → the shot after it (his usual day the week after). It shows both: "4 days after your last shot. 3 days before your
  next (Sun Dec 13)." Both at or over the gap: **MOVE IT** (red, the one action). Under the gap on either side: it says
  which and by how much, and offers **MOVE IT** only for days that fit. There's no override button: the rule is the
  label's and his to change in setup.
- MOVE IT changes only the next due day and the reminder, with UNDO. **ALSO FROM NOW ON** (secondary) makes the new
  weekday his usual day, with UNDO.
- His shift calendar shows beside each day (work night, day off), so he can pick a day off himself. **GRAYSON never
  picks a day for him and never brings the mover up on its own**; see "A conflict, resolved".

### 6. Doctor page (L15b)

- In the SHOT LOG section: **DOCTOR PAGE**. It builds one page from his own logs over a period he picks (default since
  his last doctor page, else the last 12 weeks):
  - Medication name and current dose, since when; every dose change with its date.
  - Shots logged in the period ("11 shots in 12 weeks"), sites used. No "missed" count.
  - Side effects: each symptom's days rated, average and highest, and the day after the shot it ran highest. Food noise
    the same way, if on.
  - Trend weight start and end and the pace a week; protein average against target over logged days; each main lift
    held, up or down (the existing strength readers).
  - **Questions for my prescriber:** an empty box he fills in.
  - A footer: "From my own logs in GRAYSON. Not a medical record."
- **Everything on it is editable** before he shows it: any line can be changed or removed, and his edited copy is kept on
  the phone until he taps START FRESH. **SHARE** uses the phone's share sheet (text), **PRINT** the browser's print.
  Nothing is sent anywhere by GRAYSON.
- It states facts. No line advises, interprets or says a dose is right.

### Weekly check-in and History (L15b)

- With Shot log on, the weekly check-in gains a SHOTS section: shots logged this week with dose, the two highest-rated
  symptoms with the day after the shot they ran highest, and food noise's average. Read-only, no grade.
- History names every new event ("Shot logged", "Shot fixed", "Shot removed", "Side effects rated", "Food noise
  rated", "Shot moved", "Shot log settings changed").

### Delta (L15b)

- Only when he answered YES in setup **and** the personal opt-in is on, `operatorContext.ts` adds a short SHOT LOG fact:
  current dose and since when, last shot and next due day, the side-effects table in words, food noise's average, and
  the dose line from Part 4. With either one off, Delta sees nothing about shots.
- `PERSONA` gains one rule: Delta never suggests, changes or comments on a dose or which day to take a shot, never calls
  a symptom safe or a side effect of anything, and at most says "worth raising with your prescriber". It may use the
  facts to plan the rest of the day (a lighter meal, a shorter workout) the way it already does, always saying why and
  never acting without his yes.
- Delta doesn't log shots, ratings or moves in this row. Telling Delta "I took my shot" can come later.

## A conflict, resolved (surfaced, not silently reconciled)

`GRAYSON_INTEGRATED_HEALTH_MISSION.md` says the product "may not change dosage/timing". Part 5 moves a shot day. Gavin's
direct approval of the mover ranks above that design candidate (AGENTS.md authority order), but the brief keeps both
true: **he** picks the day, the mover only checks his rule and saves his choice, and GRAYSON never proposes a day,
never times a shot around side effects or shifts, and never prompts a move. If Gavin later wants GRAYSON to suggest a
day (for example, a shot before days off), that's a new decision for him and a dated amendment to that doc first.

## Why this slot (after L9c, ahead of L12)

- His block runs Dec 7 to Jan 3. Built early, the log holds a block's worth of history by the Jan 2 review.
- It's independent of TRAIN, so it doesn't collide with L9b, L9c or L12's files, and it has no Dexie version, so it
  doesn't wait on L3's v30.
- **L8 keeps its Dec 28 deadline.** If L15 hasn't merged by Dec 18, L8 goes ahead of whatever is left of L15 and L12
  (mine, his to change).

## Scope

### L15a (Parts 1, 2, 3, setup, reminder, export)

- `src/domain/common/types.ts` and a new `src/domain/body/shotLog.ts`: events, all unscoped (dated by their own time or
  lived day, like measurements), **no Dexie version**:
  - `SHOT_LOGGED {commandId, takenAt, dose, unit, siteId, note?}`, `SHOT_LOG_CORRECTED {commandId, rootEventId, ...
    changed fields}`, `SHOT_LOG_VOIDED {commandId, rootEventId}` with UNDO, as measurements do.
  - `SHOT_SYMPTOMS_SET {commandId, livedDayStart, ratings: {symptomId: 0..10 | null}}` and `FOOD_NOISE_SET
    {commandId, livedDayStart, rating: 0..10 | null}`: newest per lived day wins; UNDO writes the prior value, as
    `weighInExclusion.ts` does.
  - `SHOT_PLAN_SET {commandId, plan}`: the whole setup (on, name, unit, usual weekday and time, reminder on, sites,
    symptoms, food noise on, shortest gap hours, Delta reads, table shots 2–12, `nextShotOn?`); newest wins; UNDO.
- `src/persistence/shotLogValidation.ts`: zod for every payload; reads never throw (malformed reads as defaults or is
  skipped, like `keyMomentAlertsValidation.ts`). Doses 0 < dose ≤ 1000, finite; ratings integers 0–10. Read
  `.claude/rules/persistence.md` first.
- `src/application/shotLogCommands.ts` and `shotLogQueries.ts`: log, fix, remove, rate, food noise, plan; next site;
  next due day; days since shot; the side-effects table. All writes through `writeAtomically` with UNDO.
- `src/application/bridgePlan.ts`, `persistence/keyMomentAlertsValidation.ts`, `domain/common/types.ts`
  (`KeyMomentKind`), `ui/screens/more/KeyMomentAlerts.tsx`: the `SHOT_DAY` kind, its place in `KIND_PRIORITY`, its own
  switch. **`MAX_PER_DAY` stays 3**; the cap is L4's.
- `src/application/recordsExport.ts`: a "Shots" area (shot rows; one row per lived day with ratings and food noise).
- UI, each in its own file: `ui/screens/more/ShotLogSettings.tsx`, `ui/screens/body/ShotLog.tsx` (section, sheet,
  table), wired into `RecordSheets.tsx` / `LogSheet.tsx` and mounted from `BodyScreen.tsx` with as few lines as
  possible. `ui/screens/history/historyCopy.ts` for the L15a events.
- Docs: `docs/decisions/GRAYSON-SHOT-LOG.md` (the defaults as approved), `docs/agent/CURRENT_CHECKPOINT.md`.

### L15b (Parts 4, 5, 6, weekly, Delta)

- `ui/screens/body/WeightTrend.tsx`: an optional `doseMarks` prop and the dose line; `BodyScreen.tsx` passes it.
  `MetricDetailSheet.tsx` may pass it too.
- `application/shotLogQueries.ts`: dose changes, the pace since the last change (reusing `weightTrend.ts`), the
  mover's gap check, the doctor page's facts (reusing `strengthReviewQueries.ts`, protein readers and
  `weighInEvidence.ts`). `shotLogCommands.ts`: move (sets `nextShotOn`, or the usual day for ALSO FROM NOW ON) with UNDO.
- `ui/screens/body/ShotLog.tsx` (or `ShotMover.tsx`, `DoctorPage.tsx`): the mover and the doctor page, his edited copy
  kept in a small preference beside the others in `src/persistence/` (like `weightTrendPreference.ts`).
- `application/weeklyQueries.ts` and `ui/screens/weekly/WeeklyCheckInScreen.tsx`: the SHOTS section.
- `application/operatorContext.ts`: the SHOT LOG fact behind both switches. `application/alfred/alfredClient.ts`:
  the one `PERSONA` rule.
- `historyCopy.ts` for the move. Decision note and checkpoint updated; this row moves to Done with both PR numbers.

## Excluded

- The estimated drug-level chart (Round 10: "a guess dressed up as data"; users called it "eye candy").
- Any dose suggestion, titration schedule, dose reminder beyond "shot day", or a verdict on a dose, a symptom or a
  stall. Any automatic or suggested shot day.
- Protein, the strength guardrail and relative strength (L6a has them; L8 reads lifts), hydration and fibre targets,
  low-appetite meal ideas (later, with L1's meal lookup), refills, pharmacy, cost or supply.
- Delta writing to the shot log; any TODAY line or card; TRAIN UI; Health Bridge or Android changes; Google Calendar
  events; a new provider, dependency, table or Dexie version.
- Changing Minimum Day's MEDS tick or its locked "no names or doses" rule.
- Design 1's look (D1 restyles these screens later; use today's DATA and MORE styles).

## Files

- **In scope:** the files under Scope, their CSS and tests, `docs/decisions/GRAYSON-SHOT-LOG.md`,
  `docs/agent/screenshots/GRAYSON-SHOT-LOG-001/`.
- **Off limits:** `src/persistence/db.ts`, `src/engine/**` (read only), `engine/strengthGuardrail.ts` and
  `weightTrend.ts`'s maths (read, don't change), `src/ui/screens/today/**`, `src/ui/screens/train/**`, `android/**`,
  `package.json`, `test-fixtures/protected/**`, the MEDS command and payload.
- **Privacy in the repo:** no real medication name, dose, site, symptom or date of his anywhere: tests, fixtures,
  screenshots and PR text use made-up values ("Shot", 2.5 and 5 mg).

## REUSE / OWN / BUILD FROM SCRATCH

- **REUSE:** the measurement record pattern (logged, corrected, voided with UNDO) and L6a's newest-wins mark;
  `logUnscopedEvent` and `writeAtomically`; the moments plan and alert contract (as `WINDOW_OPEN` joined it); the
  quit tracker's optional sheet; `WeightTrend.tsx` and `weightTrend.ts`; the strength and protein readers; EXPORT-001's
  CSV writer; the operator context and personal opt-in. Product patterns from Shotsy, MeAgain, Glapp and MyFitnessPal's
  medication log (Round 10).
- **OWN:** the site rotation, the days-since-shot table, the gap check, the dose marks, the doctor page's contents, and
  the night-shift fit (lived days, his shift calendar beside the mover, quiet on the clock).
- **BUILD FROM SCRATCH:** none.

## Defaults and where they come from

| Default | Value | Source |
|---|---|---|
| Shot log | Off until he turns it on | **mine** (optional tool, like Minimum Day) |
| Reminder | On, 17:00 on shot day, one a week | Round 10 (one reminder, not a nag); time **mine** |
| Alert priority | after `SHIFT_DONE`, before `TASK_DUE`; cap stays 3 until L4 | **mine** |
| Sites and order | belly, thigh, arm, left and right | Round 10 (users ask how to rotate); order **mine** |
| Symptoms | 7 listed above, editable | Round 10 (custom symptoms); list **mine** |
| Rating scale | 0–10 | Round 10 (Shotsy, MeAgain) |
| Table | days since shot 0–6, last 4 shots | **mine** |
| High-rating line | at 8 or more | **mine, no source** |
| Food noise | Off; 0–10 when on | Round 10 (Glapp; Medscape on food noise as a signal) |
| Shortest gap | 72 hours | a once-weekly label rule as given by [Drugs.com](https://www.drugs.com/medical-answers/you-take-zepbound-mounjaro-ozempic-day-early-3583044/) (Round 10); medications differ, so it's editable |
| Dose line | at least 2 weeks on the dose | **mine** |
| Doctor page period | since the last one, else 12 weeks | **mine** |
| Delta reads | asked once, nothing preselected | **mine** (health data reaches the approved Anthropic provider only with his yes) |

## Tests

- Shot log: log, fix and remove with UNDO; dose prefill is the last logged dose; a future time is refused; next site
  follows the rotation and skips hidden sites; next due day follows the usual day, `nextShotOn` and a late shot.
- Ratings: newest per lived day wins; UNDO restores the prior value; a hidden symptom keeps its history; blanks stay
  blank in the table (never 0); the table averages over his shot count and shows how many ratings each cell rests on;
  the 8+ line appears at 8, not 7.
- Reminder: `SHOT_DAY` appears on the due day at his time; not after a shot is logged for that week; dropped by its
  switch, quiet hours and on the clock; with three higher-priority moments it's dropped; `MAX_PER_DAY` is still 3;
  older settings without the kind parse unchanged.
- Dose marks: a change is the first shot at a new dose; the pace line needs 2 weeks; "doesn't count" weigh-ins are left
  out as the chart leaves them out.
- Mover: 72 h on both sides passes; 71 h on either side fails and says which; ALSO FROM NOW ON changes the usual day;
  UNDO restores both; his edited gap is used.
- Doctor page: facts match the records; no "missed" count; edits survive closing and reopening; START FRESH rebuilds.
- Delta: no SHOT LOG fact with either switch off; with both on, the fact has no advice words; `PERSONA` carries the
  rule.
- Backup: export, restore and Drive backup round-trip every new event; an older backup restores with Shot log off.
- Export: the Shots CSV has one row per shot and per rated day, empty cells for blanks, formula-safe cells.
- Privacy: a check that no test or fixture uses a real brand name as a logged medication.

## Acceptance (phone check)

1. MORE → Shot log: turn it on, keep the defaults, answer the Delta question.
2. LOG → SHOT: the dose is blank the first time, then prefilled; the site is suggested; LOG SHOT; UNDO; log it again.
3. Rate two symptoms and food noise; fix yesterday's rating; the table shows them under the right day since the shot.
4. DATA → the weight trend shows the dose mark and the dose line after a test dose change.
5. MOVE THIS WEEK'S SHOT to a day 2 days after the last shot: refused with the reason; a day 4 days after: MOVE IT,
   then UNDO.
6. DOCTOR PAGE: edit a line, add a question, close, reopen (the edit is kept), SHARE as text.
7. MORE → Alerts shows "Shot day" with its own switch.

## Stop and ask Gavin if

- Any part seems to need a TODAY, TRAIN UI or Health Bridge change, a new table or a Dexie version.
- The alert cap of 3 would make the shot reminder drop on most shot days (for example, his shot day is a work night
  with three earlier alerts): ask whether to raise its priority or wait for L4's cap of 4.
- Anything would have GRAYSON suggest a dose, a day or a reading of a symptom.
- L15 would push L8 past Dec 28.

## Risks

- **A medication is a health matter:** GRAYSON only records and shows, never advises; the gap rule is the label's, his
  to change; the only nudge is "worth raising with your prescriber".
- **Privacy:** his medication data stays on the phone and his Drive backup; Delta sees it only with two yeses; nothing
  real enters the repo.
- **Too many taps:** a shot is one tap after the first time; ratings and food noise are optional and one tap each.
- **Alert crowding:** one alert a week inside the current cap, its own switch; L4's cap of 4 eases it.
