# GRAYSON-NAV-MAP-001 — Where to find everything

Phase 1 of D1a. Code baseline `8bf2ef4` (master after #803). This PR is the map for Gavin's approval. D1a changes where screens are found. Logo, red workout starts, today's action priority, record behavior, corrections and Undo keep their current contracts. No database work.

[Navigation first](GRAYSON-NAV-FIRST-001.md) pulls forward the placement decisions in [Design 1](GRAYSON-DESIGN-002.md#d-five-tabs-today--fuel--log--train--you-amends-nav-001). NAV-001's old bar is superseded for this slice. FIELD-AUTHORITY still governs TODAY and BRAND-MARK-003 still governs the emblem. Gavin confirmed that cleanup retires obsolete UI routes and dead links while pins, bookmarks, history/back, `?go=`, share entry and Delta links continue to resolve. L15b already merged in #801. Its weekly shots, doctor page, shot-day mover and trend annotations are part of the current inventory.

## Reading the paths

Current and proposed counts start at the chosen tab's landing. For example, `MORE / Review / Weekly check-in (2)` costs three taps from elsewhere, including the tab. **+LOG counts from the bottom bar**, because it is a sheet, so `+LOG / SHOT (2)` includes opening it. A row on a landing is visible by label on scroll and costs zero taps to see. Search paths count opening/focusing search and selecting a result. Values marked **deep** take more than two taps today. **Hidden** means the path depends on existing data, enablement or an active operation. **Orphan** means there is no working visible route from the live shell to that surface. **Duplicate** identifies multiple entrances or views to consolidate without losing any function.

A destination test stops when the requested panel or its record picker is visible. Choosing the day, meal, exercise or record and executing a confirm, hold, save or Undo are part of using that panel. Tests for record-specific sheets additionally select representative records to verify the round trip. No deep link may select a record, enable a setting, fabricate a day, start a workout or authorize a restore on the user's behalf.

## TODAY and +LOG

Sources: [app shell](../../src/app/App.tsx), [TODAY](../../src/ui/screens/today/TodayScreen.tsx), [TODAY tools](../../src/ui/screens/today/TodayTools.tsx), [tool inventory](../../src/ui/screens/today/shiftClock.ts), [record sheets](../../src/ui/components/RecordSheets.tsx).

| Screen or panel | Current path | Home and proposed path |
|---|---|---|
| Day orientation, start-day choice, context/shift band, next action, quick numbers, quiet lines, plans/reminders, backup warning, closed day | TODAY (0, state dependent) | TODAY (0) |
| Recommendation, why, accept/decline, decline reflection, commitments and decision prompts | TODAY / next action or WHY (0–1, hidden by state) | TODAY / next action or WHY (0–1) |
| Check-in form and edit | TODAY / CHECK IN (1, state dependent); MORE / On shift / TODAY TOOLS / Check in (**deep**, duplicate) | TODAY / CHECK IN (1); YOU / On shift / Check in (2, opens existing form) |
| Start/mark work, work context, end day | TODAY / relevant phase row or Tools / row (1–2); MORE / On shift / TODAY TOOLS / row (**deep**) | TODAY phase actions remain; YOU / On shift / Work context, Mark work ended or End day (2 each) |
| Shift catch-up, shift change, handoff, reset, shift-down, cooldown and intensity | TODAY / phase row or Tools / row (1–2; the More daily tools disclosure can make it **deep**); MORE / On shift / TODAY TOOLS / row (**deep**) | TODAY / contextual phase row (1) or YOU / On shift / named tool (2) for standing access |
| Active workout, reset or shift-down card; resume and safety/recovery states | TODAY (0–1, hidden by state) | TODAY (0–1); full workout opens TRAIN |
| WATER and MEAL quick actions | TODAY / WATER or MEAL (1, duplicate) | TODAY contextual quick actions (1), shared sheets |
| Fast Capture and Drive home | TODAY / visible phase action or Tools (1–2, state dependent); MORE search (2) | +LOG / NOTE (2) for Quick Capture; YOU / On shift / Drive home (2) for voice driving mode |
| Full log chooser | Bottom LOG (1) | +LOG (1) |
| Record water, meal, sleep/nap, bodyweight, note, urge | LOG / WATER, MEAL, SLEEP, BODYWEIGHT, NOTE or URGE (2 each) | +LOG / same named row (2 each); FUEL owns food and hydration browsing |
| Workout set | LOG / WORKOUT SET → TRAIN (2, navigates to the workout) | +LOG / WORKOUT SET → TRAIN (2); TRAIN owns the session and set editor |
| Delta conversation | LOG / SAY IT TO ALFRED (2); header and contextual Ask Delta links (duplicates) | +LOG / existing assistant row (2); YOU owns saved learning and review |
| Shot form | LOG / SHOT (2, only while on); full DATA's SHOT button exists in code but is outside the overview render used by App | +LOG / SHOT (2, same enablement); YOU / Shot log opens the history and ratings |
| Water custom amount and entries | LOG / WATER / Custom amount & entries (**deep**, 3 including LOG) | FUEL / Water / Custom amount & entries (2) |
| Meal tools, meal form variants and entry correction | LOG / MEAL / relevant control (**deep**, 3+ including LOG) | FUEL paths below; the logging shortcut stays |

## FUEL

Sources: [record sheets](../../src/ui/components/RecordSheets.tsx), [body and food surfaces](../../src/ui/screens/body/BodyScreen.tsx), [meal plan](../../src/ui/screens/body/MealPlanPanel.tsx).

| Screen or panel | Current path | Home and proposed path |
|---|---|---|
| Today's calories, protein, FITS-NOW and protein heads-up, food-source labels | Totals on DATA dashboard/readings (0–1). FITS-NOW on LOG / MEAL (2); protein heads-up in LOG / MEAL / More meal tools & corrections (**deep**, 3 including LOG) | FUEL (0, same conditions) |
| Today's meal diary, time/amount fix, hold removal, Undo | LOG / MEAL / TODAY'S FOOD / meal (**deep**); DATA / History / recorded meal (1–2) | FUEL / Today's meals / meal (2) |
| MEAL list, NEW MEAL, QUICK ADD, saved portions, WHEN and DAY | LOG / MEAL (2); form or portion then **deep** | FUEL / Log a meal / New meal, Quick add or named meal (2); day/time controls inside form (L18d: the MEAL button is "Log a meal") |
| MY MEALS, EDIT SAVED MEAL and archive | MORE / Settings / MY MEALS (2); named meal / EDIT SAVED MEAL (**deep**) | FUEL / Saved meals / named meal (2); edit and archive on that record surface (L18c: archive is now Put away with UNDO; BRING BACK under MY MEALS › Put away (n)) |
| Food lookup, online match detail, barcode scanner, food portion, manual macros, label and spoken previews | LOG / MEAL / named option (**deep**); MORE search / FOOD LOOKUP (2, optional); More meal tools & corrections also embeds the existing forms | FUEL / Scan barcode (1, in the four-button row) or the Food lookup row (1, when Food lookup is on); result or entry mode (2). Preserve hidden-feature and camera-permission checks |
| Meal tools and corrections, meal plan and grocery list | LOG / MEAL / More meal tools & corrections (**deep**, 3 including LOG); PLAN MY MEALS is inline in MEAL (2 including LOG, then scroll). MORE search / MEAL PLAN + GROCERY LIST (2) opens that same MEAL sheet | FUEL / Meal tools row (1); grocery and planning panels inside (2). L18d: the meal plan is FUEL's own "Plan my meals" section lower on the page, Draft a plan (1); the "Meal plan + grocery list" button is gone |
| Water totals, pace, quick/custom amount, recorded water and sources | DATA / Today's readings or LOG / WATER; Custom amount & entries is **deep** via LOG | FUEL's water section: an add button (1, logs), or its + (Log water) to the WATER sheet (1), then Custom amount & entries (2). L18d: the Water button left FUEL's row and the water card gained the + its nutrition card already had; +LOG / WATER (2) is unchanged; historical sources still open YOU |
| Nutrition explanation, WHY THIS TARGET | LOG / MEAL / More meal tools & corrections / WHY THIS TARGET (**deep**, 4 including LOG, when a target has parts) | FUEL / Why this target (1). Settings editor stays in YOU: FUEL / Change targets in YOU (1), the quiet link under the totals (L18d, Targets option A; the TARGETS button is gone) |
| Protein-only form and entries | MORE search / PROTEIN ONLY (2); standalone button is in full DATA render | FUEL / Protein only row under Today's meals (1); +LOG / PROTEIN (2, L18d adds it to +LOG's list); Entries (2) |
| Eating window, schedule and settings, review, why and exceptions | DATA / EATING WINDOW · OFF/ON (1, setup is visible even when off); TODAY has contextual lines and review when enabled (duplicates) | FUEL / Eating window (1), then schedule, review or why (2) |
| Historical food day, mark incomplete, add meal to a past day | DATA / Health history / day / ADD A MEAL TO THIS DAY (**deep**); controls tied to selected lived day | YOU owns the full day browser (Health history, unchanged). FUEL / Food history (1) opens FUEL's own food history on the most recent past day with food (GRAYSON-TAP-FIXES-001): a meal there is 2 taps to its fix sheet, any of the last 7 days is 3; it stays in FUEL. Add meal reopens existing FUEL sheet with exact day attached |

## TRAIN

Sources: [TRAIN shell and OPTIONS rows](../../src/ui/screens/train/TrainScreen.tsx), [history](../../src/ui/screens/train/TrainingHistory.tsx), [records](../../src/ui/screens/train/RecordsList.tsx).

| Screen or panel | Current path | Home and proposed path |
|---|---|---|
| Workout A/B/C, next routine, programme context, readiness, plan, start/resume | TRAIN (0); START/RESUME (1, current state/gates apply) | TRAIN (0–1), red starts |
| Home workouts, setup and routine review | TRAIN / HOME (1, opens setup if none chosen; starts a configured home workout otherwise); SET UP HOME or CHANGE opens the routine review (2 from the setup path) | TRAIN / Home workouts / Set up home or Change home routines (2). The named panel opens without starting anything. Keep the quick HOME action and existing red Starts |
| Live workout, current set, timer, rest, warmup/ramp, exercises, progression/substitution, set details, fix, how-to and notes | TRAIN / start or resume (1), then live controls (1–2; exercise list → exercise → HOW TO is **deep**) | TRAIN / resume (1); exercise/set/notes/how-to entry from the session (2). Keep gym and lock-screen surfaces contextual |
| Finish, recap, review, run match/end, discard/partial confirmation | TRAIN / active workout / named control or completion state (2+; record operation) | TRAIN / Active workout (1), Finish/recap controls (2); preserve confirmation |
| Routines list, A/B/C or custom editor, custom plan draft, variant and why, planned work, calibration walkthrough | TRAIN / OPTIONS / named row (2); routine editor takes named routine (**deep**) | TRAIN / Routines / named routine (2); Options / Variant and why, Planned work, Draft my 3-day plan, Walk through the first exercise (2 each) |
| This week, block/strength review, programme and rotation | TRAIN / OPTIONS / This week or Progress (2); further disclosures can be **deep** | TRAIN / This week or Progress (1); named review under it (2) |
| Running plan, live run and cues, debrief, imported Garmin training | TRAIN / OPTIONS / Running plan (2, when available); contextual run actions | TRAIN / Running (1); named plan, run controls or records (2) |
| Stretch routines, routine editor and player | TRAIN / OPTIONS / Stretch routines (2); edit/play (**deep**) | TRAIN / Stretch routines / selected routine (2); edit/play on routine surface |
| Exercise library, exercise detail, lift history, strength curve, standard test | TRAIN / OPTIONS / Library (2) or MORE / Plan / EXERCISE LIBRARY (2, duplicate); detail is **deep** | TRAIN / Library / selected exercise (2); lift history and tests stay attached to the exercise; retire separate browse listing in YOU |
| History, back-log workout, completed workout detail, retime/remove/Undo, set and exercise edits | TRAIN / OPTIONS / History (2); workout row or LOG A PAST WORKOUT (**deep**) | TRAIN / History / named workout or Log a past workout (2), same fixes |
| Records, Progress, body map, sets per muscle, progression and PRs | TRAIN / OPTIONS / Records or Progress (2); DATA / Training records (1, shortcut) | TRAIN / Records or Progress (1); named view (2). YOU keeps Training records shortcut |

## YOU and the health surfaces

Sources: [live DATA mount](../../src/app/App.tsx), [DATA home](../../src/ui/screens/body/DataHome.tsx), [body screens](../../src/ui/screens/body/BodyScreen.tsx), [health history](../../src/ui/screens/body/HealthHistory.tsx), [weight and other progress](../../src/ui/screens/body/BodyProgress.tsx), [shot log](../../src/ui/screens/body/ShotLog.tsx).

| Screen or panel | Current path | Home and proposed path |
|---|---|---|
| Body dashboard, health readings, status and shortcuts | DATA / Today's readings (0–1) | YOU (0); food copies link to FUEL |
| Weight trend; weigh-ins, exclusion and source details | DATA / Weight (1) or Today's readings / Weigh-ins (2). Drill-down to point/source can be **deep** | YOU / Weight (1); trend, weigh-ins and source picker by label (2) |
| Last recorded weight window | DATA / Weight / Last recorded weight window (2, **hidden** unless enough weigh-ins and latest at least 90 days old) | YOU / Weight / Last recorded weight window (2 under same condition). Keep the panel visible by its own label when eligible |
| Sleep metric, imported sleep/activity evidence, rhythm, source inspection | DATA / sleep tile or Health history / metric (1–2); source drill-down is **deep** | YOU / Sleep / Rhythm, Sources or imported evidence (2) |
| Other metric views: calories, protein, water, training, weight/sleep, chart ranges and record evidence | DATA / Today's readings / metric (2); point selection can be **deep** | YOU / Health metrics / named metric (2); FUEL and TRAIN link to the same views where relevant |
| Health history, Days, month/calendar and dated records | DATA / History shortcut or Health history disclosure (1), dates/older day controls and Recorded entries (**deep** in combinations) | YOU / Health history (1); days/calendar and named history views (2). Selected-day entries, source/record correction, full History, Not fully logged and Add meal remain part of the selected day |
| Photos, measurements, measured sheet, body composition and transformation timeline | DATA / Photos or Measurements (1); named entry or form (2+, record operation) | YOU / Photos or Measurements (1); named collection, sheet or timeline (2) |
| Whole picture, Your rotation | DATA / Whole picture or Your rotation (1) | YOU / same VIEWS shortcut (1) |
| Cave Numbers, Tonight, Route, Brief, Vitals, File, Log, Month | DATA / named Cave view (0–1) | YOU / named Cave view (0–1); keep current cave deep links and inspect-day targets |
| Shot log, side effects, optional food noise, days-since-shot table and history/fix/Undo | **Orphan in the default DATA dashboard.** App mounts DATA with `overviewOnly`, whose render exits before `ShotLogSection`. The section exists in full BodyScreen, and +LOG can record a dose when enabled, but that does not open the log | YOU / Shot log (1); ratings, history and record picker visible there (1–2 after enabling). Provide the Shot log settings link when off |
| Shot-day mover and doctor's page | **Orphan with the full shot section**; L15b components exist | YOU / Shot log / MOVE THIS WEEK’S SHOT or DOCTOR PAGE (2); maintain confirmation, undo and sharing as implemented |
| Shot settings and alert | MORE / Settings / SHOT LOG (2), switch off initially | YOU / Settings / Shot log settings (2); keep opt-in and alert behavior |
| Garmin activity and imported sleep history | DATA / Health history / GARMIN (2); Show more or individual evidence follows | YOU / Health history / Garmin (2); preserve the imported-source controls |
| Workouts over time | DATA / Weight / WORKOUTS OVER TIME (2) | YOU / Health progress / Workouts over time (2), same metric sheet |
| Recent lived days, accomplishment timeline, your usual, recorded clean days | DATA / Weight or another progress entry / named disclosure (1–2; records conditional) | YOU / Health progress / named panel (2); share links from Weight and Weekly when the same information appears |
| History event timeline vs health history | MORE / Review / HISTORY (2), DATA / dated source / FULL HISTORY (**deep**). **Duplicate label** for different views | YOU / Review / Record history and YOU / Health history; preserve round-trip to selected source |

## YOU and the directory

Sources: [MORE screen and view switch](../../src/ui/screens/more/MoreScreen.tsx), [capability catalog](../../src/ui/systemCatalog.ts). Under YOU, group names below are visible disclosures. Every listed destination gets either a named row in its home or a direct focus target. Selecting a row such as Weekly interview opens that exact panel. It does not land on the parent and ask Gavin to open another disclosure.

| Screen or panel | Current path | Home and proposed path |
|---|---|---|
| Directory, search, favorites/pins, recents | MORE (0), query / result (2) | YOU (0), search accesses each home (2). Pins and recents continue to resolve |
| Rotation command, Import health data and its preview, Systems readout, Advisory | MORE / Review / Rotation command or Import health data; Systems / Systems or Advisory (2 each) | YOU / Review or Systems / same name (2), with saved source and import preview preserved |
| Weekly check-in | MORE / Review / WEEKLY CHECK-IN (2 after MORE). Discoverable, but buried behind the generic tab and group | YOU / Weekly check-in (1), then any panel below (2) |
| Weekly interview | MORE search / WEEKLY INTERVIEW (2); Review / Weekly check-in / Open weekly interview (**deep**) | YOU / Weekly check-in / Weekly interview (2) |
| Weekly food logging, short days, last 28 days, 12-week training grid, findings, your usual, weight, training, quit, shots, protein, expenditure, calories for this week and burden | MORE / Review / Weekly check-in / section (2 for inline sections, **deep** for Show the days/12 weeks); conditional data | YOU / Weekly check-in / visible section (1 for inline, 2 for disclosure). Existing proposal and edit controls remain |
| Mirror and After action report | MORE / Review / MIRROR or AFTER ACTION REPORT (2); Weekly check-in disclosures are **deep** duplicates | YOU / Review / Mirror or After action report (2). Weekly cross-links open the same surfaces |
| Week ahead, week planner, calendar export and Google Calendar | MORE / Review / Weekly check-in / Show week ahead (**deep**), then its controls; Google Calendar catalog row currently opens Weekly, before the actual panel | YOU / Weekly check-in / Week ahead, Week planner, Calendar export or Google Calendar (2 via focused rows) |
| Review, recommendations and evidence, Delta learning/personal understanding, patterns, monthly/yearly reviews | MORE / Review / REVIEW (2); Weekly, monthly & detailed reviews adds a disclosure (**deep**). DELTA, PATTERNS and MONTHLY REVIEW have search aliases. Monthly review search opens REVIEW | YOU / Review / Review, Delta, Patterns, Monthly review or Year review (2, exact focus). Whole picture and linked records remain available |
| Record history, Decision journal, Search records | MORE / Review / HISTORY, DECISION JOURNAL or SEARCH RECORDS (2); record detail uses selection | YOU / Review / Record history, Decision journal or Search records (2) |
| Plan today, smart lists, Missions & obligations, projects/steps, life, shift routines, habits | MORE / Plan / named entry (2); Projects leads to INTENT, Habits to LIFE without selecting the specific panel; individual lists are **deep** via parent | YOU / Plan / named entry (2, focus supporting subpanel by name) |
| Life panels: direction, plans, routines, habits, people, home, memory; edit or inspect chosen person/home item | MORE / Plan / LIFE / subtab (**deep**); PEOPLE and HOME have direct search paths (2, duplicate views) | YOU / Life / named subpanel (2); select the single existing People/Home presentation with forwarding links |
| Work schedule, schedule exceptions, rotation, work dates, family calendar, work record | MORE / Plan / WORK SCHEDULE (2); Work record via its schedule link (**deep**) or search (2) | YOU / Plan / Work schedule or Work record (2). Keep existing date, exception and linked record tools in their panels |
| Daily note, capture inbox, saved/shared items, collections, highlights, time capsule, shift handoff notes | MORE / Notes / named row (2); Time capsule also has a Settings entry; header/LOG note enters quick capture, not the inbox | YOU / Notes / named row (2). Mine the same inbox/view from shortcuts; +LOG owns new note capture |
| Today tools, Stealth, context/phase helpers, Minimum Day, Small Steps and Drive home | MORE / On shift / TODAY TOOLS / tool (**deep**), or search (2); Minimum Day and Small Steps hidden unless enabled; Stealth also uses long-press on emblem | YOU / On shift / named row (2); preserve TODAY's contextual tools and existing emblem gesture |
| Workout, routines, exercise library; meal, water, protein, food lookup, saved meals, meal plan, FUEL readout | MORE / Plan or Settings / named row (2) or search-only entries (2); **duplicates** of dedicated or contextual screens | TRAIN or FUEL as mapped above. YOU search stays cross-tab. Fold the FUEL readout into the existing FUEL landing without losing its readings |
| Targets (nutrition and personal review targets), quit settings, alerts, check-in reminder | MORE / Settings / named panel (1–2, scroll); nested config can be **deep** | YOU / Settings / Targets, Quit tracker settings, Alerts or Check-in reminder (2 each) |
| TODAY quiet lines, voice/dictation, Train stretch suggestions, Hidden features | MORE / Settings / TODAY, Voice, Train or Hidden features (2) | YOU / Settings / same named item (2) |
| Snippets, Automations, What BEYOND should remember, A place to start and guided teaching | MORE / Settings / named row (2); teaching may link back to guide (**deep** alternate route) | YOU / Settings / named row (2), preserve guide and teaching links |
| Rest buzz, drop-set step and Garmin workout settings | MORE / Settings / rest-buzz and drop-set controls (1 by scroll); Garmin controls in the TRAIN surface where offered | YOU / Settings / Train (2) for preferences. TRAIN / Garmin (1) for workout management |
| Diagnostics, app/build info and data checks | MORE / Settings / Diagnostics (2 via named disclosure or search) | YOU / Settings / Diagnostics (2) |
| Back up my data, native export/share, readable CSV, automatic backup and file check, Drive, restore picker/preview and Undo restore | MORE / Back up my data (quick action) or Backup & recovery / named panel (1–2); restore preview and commit are guided steps | YOU / Settings / Back up my data (2, first row); YOU / Backup & recovery / named panel (2); settings then backup at bottom |

Unlisted *controls* inside these panels stay with their owners. For example, weekly calendar export format and sync status stay with Calendar export and Google Calendar, and workout set save remains a set operation. If a distinct screen or disclosure requires another navigation tap in practice, the relevant slice must add a labelled direct entry rather than counting it as an operation.

## App-wide surfaces and compatibility

| Surface | Current path | Home and proposed path |
|---|---|---|
| Launch/boot recovery, update banner, offline or load-error recovery | App launch or runtime condition (0) | App-wide (0); TODAY is the ordinary landing. Preserve existing launch shortcuts and live-session behavior |
| Assistant confirm/preview, evidence and deep-link destinations | Header assistant or LOG / SAY IT TO ALFRED (1–2); choosing a proposal opens the relevant surface | +LOG / assistant (2); each proposal/evidence link opens the relevant home and requires its existing confirmation |
| Share target and saved inbox | OS Share (external); MORE / Notes / SAVED (2) | OS Share remains valid; YOU / Notes / Saved (2) |
| Device sync and imported preview | Android `?go=sync`, in-app sync fallback, or MORE / Review / Import health data (2) | YOU / Review / Import health data (2); sync shortcut and fallback stay operational |
| Lock/exit stealth and workout lock-screen actions | Global emblem gesture or active workout (state dependent) | Preserve the global gesture and TRAIN session entry. These modes are exercised conditionally in path tests |

## Priorities, compatibility and proof

1. **(a) Bar and YOU shell.** Move the current DATA and MORE panels and TARGETS under YOU. Give FUEL its existing components and TRAIN its own library/routines, with the YOU records shortcut intact. Keep legacy entries forwarding during the move. Preserve Settings and Backup & recovery ordering and the existing first backup action within Settings.
2. **(b) Missing or hard-to-find entries.** Shot log first, with separate history, logging and enablement paths. Next, direct Weekly check-in and Last recorded weight window. Give every deep, hidden-by-navigation or search-only surface its listed named entry. Conditional views are tested with eligible and ineligible states. This is placement work.
3. **(c) Cleanup.** Retire obsolete tab UI, duplicate presentation and dead UI links. Retain the compatibility dispatcher for legacy pins, histories/back, bookmarks, `?go=`, share entry and Delta deep links. Check each old entry opens its promised destination and returns to a sensible parent.
4. **Acceptance for the slice PRs.** Table-driven Chromium paths match the named panels above, including one per destination when a row groups several labels. Each test enters the correct home tab, taps labelled controls and asserts the specific panel, sheet, heading or focused region in at most two taps. Verify the full +LOG sheet from the bottom bar. Use fixtures for live workouts, saved records, shot enablement and a weight window older than 90 days. Retain existing navigation and edit/Undo regression tests. For tab and link migration, verify the actual accessible controls, back, history, pins, recents and old entry contracts. Verify emblem and red workout starts with the existing style checks or screenshot evidence. No implementation or path test is introduced by the Phase 1 map PR.

## The five tabs

- **TODAY** — Your day, shift, check-in and next action.
- **FUEL** — Food and water, saved meals, meal plans, eating window and what goes into your targets.
- **+LOG** — Record a meal, water, sleep, weight, a note, an urge, a shot when enabled, or jump to a workout set.
- **TRAIN** — Start or resume a workout, manage routines, find exercises, and review lifts and workout history.
- **YOU** — Weight and health history, Shot log, Weekly check-in, plans and notes. Targets, settings and backup are at the bottom.
