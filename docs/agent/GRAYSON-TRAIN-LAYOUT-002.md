# GRAYSON-TRAIN-LAYOUT-002 — TRAIN's start screen, finished: every start red, one Options, plain words

- **Authorization:** Gavin, 2026-11-29 evening CT, answering a five-point review of TRAIN (quoted as relayed from his
  main chat):
  > "1. I will over ride my previous decision. I like that all of the buttons to start a work out are red. 2. Approved
  > 3. Approved. 4. Let's do check in for suggestions 5. You can fix this any way you see fit. The logo I designed will
  > stay. That took me some time to design and get correct. Yes, on a gym day, the top card could just say "Workout B,
  > 4 exercises, about 45 min" with one red Start. Everything else goes under one Options button."

  **Merging this brief approves the defaults below.** His standing rule still holds: **"I should be able to edit and
  tweak or correct everything in this app."**
- **Lane: FEATURE** (TRAIN presentation and copy only). No stored data, event, table, Dexie version, Engine,
  recommendation, Garmin or Health Bridge change; the four tabs and their labels stay as they are (NAV-001 untouched); no
  new colour token (BRAND-MARK-003 untouched). Copy changes keep their meaning exactly: they say the same thing about
  who decides what in plainer words, so recommendation authority is unchanged. As in Launch 1.0, **Gavin merges**, after
  green CI and a fresh-context reviewer's exact-head PASS posted on the PR. **If `npm run check:risk -- <start-sha>` flags
  a Protected path, or the build seems to need a stored setting, a new event or a new token, stop and ask Gavin.**
- **Starting commit:** brief written against `3c5ff04` (master after #767, X6). Re-fetch `origin/master` before starting
  and record the exact start SHA in the PR.
- **Builder:** Codex (built #767). Branch `codex/grayson-train-layout-002`. **Reviewer:** a fresh-context reviewer, not
  the builder. **One builder only;** builders take turns (Gavin, Nov 27: "one at a time").
- **Order:** right after X6, inside Launch 1.0 (target: merged and phone-checked by Fri Dec 4; his block starts Mon Dec 7).
  The builder adds it as row X7 to the Launch 1.0 table in [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md) in its PR.

## Step 0, before anything else: master is red, so #767 never reached his phone

Master's **Deploy to GitHub Pages** run for `3c5ff04` (run 46297451276, 2026-11-29 18:50 UTC) failed in
`tests (4/4)`: `tests/browser/FieldRehearsal.test.tsx` › "walks TODAY and the whole cave, preflight at 360px, on eight
weeks of rotation" › `TRAIN: expected [ 'color-contrast: .train-start' ] to deeply equal []` (line 166). Build and
deploy were skipped, so the live app is still #765's build, the **old** TRAIN. Gavin's review was of that old screen:
the stretch/run/empty placement, the button pile and "You choose the session" are already gone in #767.

Under DEV-FLOW-002's red-master rule this fix is Codex's (#767's builder). Fix it first, as its own small ROUTINE PR,
inside X6's objective (make `.train-start` pass axe colour contrast in every state the rehearsal reaches, without
weakening the assertion or the test). Gavin merges it; confirm the Pages deploy then succeeds. Only then start the
build below from the new master. If a fix PR for master already exists when you start, review it instead.

## What the start screen is now (master `3c5ff04`)
`TrainScreen.tsx` lines ~1723-1806, `TrainStartRow.tsx`, `TrainList.tsx`, `TrainingProgrammePanel.tsx`:
1. Header (`OperatorHeader`, "BEYOND // TRAIN" with his logo glyph) and the date and day line.
2. A · B · C picker (`.train-pick`), block line, light-week line, a title from body areas
   (`sentenceCase(suggestedSummary.bodyAreas)`), then "N exercises · N sets ›" (`.train-count`, unfolds the list).
3. One red START (`btn-primary train-start`).
4. "Or start:" HOME · RUN · STRETCH · EMPTY, all `btn-secondary` (TrainStartRow's comment: "none is red").
5. "Check in for a suggested session." with QUICK CHECK-IN (ALL GOOD), when no check-in yet.
6. Below it, always open, `TrainList` with 12 rows: PLAN (Routines, This week, Variant and why, Planned work, Draft my
   3-day plan, **Preview calibration**, Running plan, Stretch routines), LOOK BACK (History, Records, Progress), LEARN
   (Library).

Inside Routines, MY PROGRAMME (`TrainingProgrammePanel.tsx`) has **ACTIVATE A → B → C** as `btn-primary` when no
programme exists (line 185), START HOME · X red but START SHORT · X and START PLANNED WORKOUT neutral (lines 157, 179),
and copy such as "Neither changes recovery authority." (line 184), "Capacity guidance … Selected start form … The
sequence chooses what to train; capacity guidance and your explicit choice still choose how." (line 155) and "Guided
start is paused. Review the sequence before GRAYSON names a next workout. Direct workout choice remains available above."
(line 161).

## Recommended defaults (approved when Gavin merges this brief)

### 1. Every button that starts a workout is red; nothing else is
This amends FIELD-AUTHORITY-001 ("one red") **for TRAIN's start buttons only**, on Gavin's words above. Record it in
`docs/decisions/GRAYSON-TRAIN-LAYOUT-002.md` (one file, per DEV-FLOW-002's conflict-free records).
- **Red (`btn-primary`):** START; the "Or start" row's HOME, RUN, STRETCH, EMPTY; RESUME WORKOUT; START RECOVERY; START
  RUN (`RunningSession.tsx`); START SHORT · X, START HOME · X, START PLANNED WORKOUT (`TrainingProgrammePanel.tsx`);
  each routine's START in `StretchRoutinesPanel.tsx` (lines 78, 87) and the starts in `HomeStartChoice.tsx`. Rule for anything not
  listed: if pressing it begins a strength, home, run, stretch or recovery session, it is red.
- **Not red:** ACTIVATE A → B → C becomes `btn-secondary` (it sets up a plan; it starts nothing), and so does
  HomeStartChoice's USE THESE (line 116, it links home routines; the starts at lines 129 and 144 turn red), as do EDIT PROGRAMME,
  START A BLOCK (`BlockCycle.tsx`, starts a training block, not a workout), confirmations, and everything inside a live
  workout, which keeps X6's rule (one red DONE SET or COMPLETE; a timed set's own START/DONE as built).
- The four small "Or start" buttons stay smaller than START and keep their size and 48 px height; START stays the
  biggest red. Red contrast passes axe at 320, 360 and 412 px in every state (enabled, disabled, busy).
- Update the layout tests' "one red per screen" helper (`tests/browser/TrainLayout.test.tsx` `visibleRed`) to the new
  rule: before a workout, the visible reds are exactly the start buttons; during one, exactly one. Change the assertion,
  never loosen it.

### 2. One Options button holds everything else
- Under the check-in line, one neutral full-width **OPTIONS** button (`aria-expanded`, chevron) replaces the always-open
  list. A tap opens TrainList in place, same three groups and rows, same order; a second tap closes it.
- Opening a row and coming back (`rememberListRow` / `returnToList`) reopens Options with focus on that row, so nothing is
  further away than today: TRAIN, OPTIONS, the row.
- Mid-workout (workout running, Gym Mode closed), the list's rows (Routines, History, Records, Progress, Library) sit
  under the same OPTIONS button below RESUME WORKOUT.
- Whether Options was left open is remembered only for this visit (component state); no stored setting.

### 3. The one-tap row stays directly under START
X6 already put HOME · RUN · STRETCH · EMPTY directly under START (TrainStartRow). Keep it there, now red (item 1), with
the stretch "fits now" line under it. RUN shows only when a run plan exists (as now); with none, the row is HOME ·
STRETCH · EMPTY. Nothing about what each button starts changes.

### 4. "Check in for a suggested session" stays; conflicting wording goes
- Keep "Check in for a suggested session." and QUICK CHECK-IN (ALL GOOD) as they are, under the "Or start" row.
- #767 already removed "Prepare your workout. You choose the session." Make sure no other TRAIN text contradicts the
  check-in line. Replace the programme panel's "Direct workout choice remains available above." and the long
  out-of-order sentences in Variant and why (`TrainScreen.tsx` ~1661-1667) with short plain ones (item 6).

### 5. The gym-day top card: "Workout B · 4 exercises · about 45 min", one red START
- **Title:** "Workout B": the A/B/C key when the picked routine is a sequence member, otherwise "Workout" and his routine
  name as saved ("Workout Push day"). The body-area title moves into the unfolded list's first line.
- **Count line** (still the tap that unfolds the exercise list in place): "4 exercises · about 45 min ›". Sets move into
  the unfolded list (each row already shows "3 × 8–12"). REDUCED or RECOVERY still shows its word as now.
- **"About M min"** comes from his real routine, as a pure function in `src/domain/workout/` with unit tests: for each
  exercise, sets × (45 s of work, or a timed exercise's `targetSec`) + rest between sets (the routine's `restSeconds`,
  else his remembered rest from `restSecondsFor`, else the 90 s default), + 60 s to set up each exercise; no rest after
  the last set. Round to the nearest 5 minutes, at least 5. It is an estimate, worded "about", stored nowhere, and moves
  when he edits sets or rests in the routine editor (that is how he tweaks it). With no exercises, show no time.
- Under it, as now: one red START, then the red "Or start" row, then the check-in line, then OPTIONS. Rest-day, block
  and light-week lines stay where they are, only when they apply.

At 360 × 740 with a real three-routine sequence and no check-in yet, everything from the header to OPTIONS fits above the
fold.

### 6. The last session line and the jargon (Gavin: "fix this any way you see fit")
**11 sets in 1 min (why it happens):** `getLastStrengthSession()` (`src/application/trainQueries.ts` ~339) and
`durationOf()` (`src/application/trainHistoryQueries.ts` ~53) both take minutes as `endedAt − startedAt`. When a whole
workout's sets are typed in after the fact, or a test session is finished seconds after starting, that is a real
record of one minute and the line reads "11 working sets · 1 min". The sets are real data; the minutes are not a
workout length. (Sep 1 being the newest lift also means nothing newer was logged as a strength session.)
- Add one shared read-side helper used by both queries and by the end card: when the minutes are less than one per
  working set (or the session has no `endedAt`), show **"time not recorded"** in place of minutes. Never change, hide
  or delete a session, a set or a stored time; History still lists the session with its sets.
- The History row's detail ("B · Mon") shows the date ("B · Sep 1") when the session is more than 6 days old, so an old
  session never reads like this week's.
- Builder cannot tell real sessions from test ones in his data, so nothing is filtered by guessing. If Gavin wants a
  session gone, that is his call through the existing fix routes.

**Plain words**, same meaning (builder may fix other jargon on these same surfaces the same way, and lists each change
in the PR):
| Now | Plain |
| --- | --- |
| List row "Preview calibration" | "Walk through the first exercise" |
| "Neither changes recovery authority." | "Either way, your check-in still sets how hard today goes." |
| "Capacity guidance: X. Selected start form: Y. The sequence chooses what to train; capacity guidance and your explicit choice still choose how." | "Today's check-in suggests X. You picked Y. A → B → C picks the workout; you and your check-in pick how hard." |
| "Guided start is paused. Review the sequence before GRAYSON names a next workout. Direct workout choice remains available above." and the matching line under START (`TrainScreen.tsx` ~1774) | "GRAYSON can't tell which workout is next. Check A → B → C in Routines, or pick one above." |
| "START NEXT is ready in the command surface above." | "Your next workout is ready at the top of TRAIN." |
| Variant and why's "You chose sequence member B · X out of order. The active sequence currently names …" | "You picked B out of order. C is still next. Finishing B counts as B." (with the real keys and names) |

### 7. What stays exactly as it is
- **His logo** (the `OperatorHeader` "BEYOND // TRAIN" tile and glyph): untouched, pixel for pixel. Gavin: "The logo I
  designed will stay."
- The white chat button and the MORE tab: untouched (Design 1 later).
- Gym Mode, the end card's layout and the library from X6: untouched apart from item 6's minutes line.
- Tabs, routes, what every button starts, every stored thing. Nothing deleted: every row and control is still reachable.

## Leverage gate
**BUILD OWNED / REUSE.** Reuses TrainList, TrainStartRow, the existing `btn-primary`/`btn-secondary` styles,
`restSecondsFor` and the existing focus-return helpers. The only new code is the duration estimate and the
plausible-minutes helper, both small pure functions with no fitting library.

## Done when
- Step 0's fix is merged and the Pages deploy for it succeeded.
- CI green on the exact head; a fresh-context reviewer's exact-head PASS posted on the PR.
- Focused browser tests: every start red and nothing else before a workout; one red during; OPTIONS opens and closes the
  same rows and focus returns to the row; top card reads "Workout B · N exercises · about M min" from a real routine and
  the minutes move when a rest or set count is edited; a session with 11 sets and 1 minute shows "time not recorded" and
  keeps its 11 sets; jargon strings gone; axe clean at 320/360/412.
- **360 px phone screenshots in the PR**, realistic synthetic data: start screen (Options closed), Options open, no
  check-in yet, mid-workout with RESUME, MY PROGRAMME with no programme (ACTIVATE neutral), History showing the old
  session with "time not recorded" and its date.
- The PR description lists passed, failed, skipped and unrun checks, and that the phone check is still Gavin's.
