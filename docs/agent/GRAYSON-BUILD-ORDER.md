# GRAYSON build order — the one queue each builder works from

- **Authorization:** Gavin, 2026-11-24. 07:02 CT: "first the hard pieces that other features plug into." 07:07 CT:
  "Yes. put this order into the briefs and write the TODAY split brief."
- **Operating plan:** Gavin, 2026-12-12, 22:27 CT, in his main chat, on the 16 picks of the GRAYSON operating plan:
  **"I also approve of all 16 of your suggestions."** Recorded in
  [GRAYSON-OPERATING-PLAN](../decisions/GRAYSON-OPERATING-PLAN.md). Picks 4 and 7 to 16 shape this file.
- **Rule:** build the hard pieces other features plug into first, then the quick ones that plug into them. Keep **one
  big TODAY change open at a time**, and **one Health Bridge (Android) change open at a time**.
- **This file wins** over any older "Order" line in a brief. Each queued brief's Order line now points here. When a
  row is built, it moves to [the done archive](archive/GRAYSON-BUILD-ORDER-DONE.md) with its PR numbers (pick 7).
  beyond-research, Gavin's planning chat, is the only planning home and keeps this file (pick 1); Gavin changes the
  order whenever he likes.

## Next up

Every builder starts here. A few rows, in order, each with its builder (pick 4), one or two for each lane. A builder takes the first row
with its name that isn't waiting; Gavin's picks change this list, never the standing line below. beyond-research
refills it as rows merge, so it never runs dry.

| # | Row | Builder | Waits on | Lane |
|---|---|---|---|---|
| 1 | **L18d**, FUEL's first row down to four ([GRAYSON-SAVED-MEALS-001](GRAYSON-SAVED-MEALS-001.md)); L18c merged ([#857](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/857)) | Claude Code ("Project GRAYSON TRAIN builder") | L18d is [#879](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/879), waiting for review and Gavin's merge | PROTECTED |
| 2 | **P-YOU**, the YOU polish pass in his Layout A, with the weigh-in UNDO (FP-W1) ([GRAYSON-POLISH-001](GRAYSON-POLISH-001.md), YOU) | The YOU Duet lane (in progress since 2026-12-13) | nothing; it follows the file rule in How builders work while Claude Code's FUEL rows are open; Gavin merges | FEATURE |
| 3 | **P-TODAY**, the TODAY polish pass in his Layout A, with QUICK LOG's "log it again?" (FP-M11) ([GRAYSON-POLISH-001](GRAYSON-POLISH-001.md), TODAY) | The Duet lane (in progress since 2026-12-13) | nothing (FLAKES-006 merged, [#852](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/852)); the file rule in How builders work; Gavin merges | PROTECTED |
| 4 | **Forms fixes**: an emptied meal box saves 0 (FP-M3), FITS NOW ignores its WHEN chip (FP-M5), Daily checks' fast doesn't reach the lock screen (G1); one small PR ([GRAYSON-POLISH-001](GRAYSON-POLISH-001.md), Forms fixes) | Claude Code ("Project GRAYSON TRAIN builder") | L18d merged (L18c also changes `RecordSheets.tsx`) | FEATURE |
| 5 | **P-FUEL**, the FUEL polish pass ([GRAYSON-POLISH-001](GRAYSON-POLISH-001.md), FUEL list) | Claude Code ("Project GRAYSON TRAIN builder") | L18d merged | FEATURE |
| 6 | **L2**, rest alert with the phone locked ([GRAYSON-REST-ALERT-001](GRAYSON-REST-ALERT-001.md)), then **P-TRAIN-2** while L2 waits on his phone check | F1, the TRAIN feature lane (a Claude Duet thread, from 2026-12-13) | L2 is [#861](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/861), waiting for review, Gavin's merge and his phone check with Health Bridge 0.17; it is the only Health Bridge PR open | PROTECTED (Health Bridge; a new Bridge build he installs) |
| 7 | **L6b**, a real stall and one fix a week ([GRAYSON-PLATEAU-001](GRAYSON-PLATEAU-001.md) Part 2); aim to merge before block 2 starts Mon Jan 4 | F2, the second feature lane (a Claude Duet thread, from 2026-12-13) | nothing (its only tie to L5, the usual-day median, is already exported as `usualDayMedian` in `src/engine/monthlyReview.ts`); Gavin merges | PROTECTED |

## Standing builder line

Gavin's main chat sends this same line to Claude Code's "Project GRAYSON TRAIN builder" chat when he says "go" (picks
4 and 5). It never changes; Next up does.

```
Standing line: fetch fresh origin/master and read Next up at the top of docs/agent/GRAYSON-BUILD-ORDER.md. Take the first row whose builder is Claude Code and that isn't waiting, and build it under docs/agent/DEV-FLOW-002.md in a slice you can finish this sitting. Merge it yourself when the rules allow; otherwise leave it ready for Gavin's merge. Update that row and docs/agent/CURRENT_CHECKPOINT.md, then take the next Claude Code row. Stop and say why when no Claude Code row is ready, a row needs Gavin's pick, or your usage is running low.
```

### Feature lane lines (Gavin, 2026-12-13: "Yes, set it up")

Gavin's main chat starts each feature lane as a Claude Duet thread with its line, and adds his work nights and nights
off for the weeks ahead (they stay out of this public file).

```
F1 lane line: you are BEYOND's TRAIN feature builder (F1). Fetch fresh origin/master and read docs/agent/GRAYSON-BUILD-ORDER.md: Next up, How builders work (F1's files) and Feature lanes. Build F1's rows in order under docs/agent/DEV-FLOW-002.md: L2 (docs/agent/GRAYSON-REST-ALERT-001.md); P-TRAIN-2 (docs/agent/GRAYSON-POLISH-001.md, TRAIN leftovers) while L2 waits on his phone check; a short supersets brief as a docs PR for his merge; then supersets and moving an exercise mid-workout; L13; L14. Change only F1's files. Every PR gets an independent exact-head review, 360 px screenshots of every screen it changes and a phone check of three taps or fewer before it reaches Gavin. Line PRs up for his two merge sittings on work nights; on his nights off, open PRs only. Update your row and docs/agent/CURRENT_CHECKPOINT.md. Stop and say why when a row needs his pick, a file belongs to another lane, or your usage runs low.
```

```
F2 lane line: you are BEYOND's second feature builder (F2). Fetch fresh origin/master and read docs/agent/GRAYSON-BUILD-ORDER.md: Next up, How builders work (F2's files) and Feature lanes. Build F2's rows in order under docs/agent/DEV-FLOW-002.md: L6b (docs/agent/GRAYSON-PLATEAU-001.md, Part 2), aiming to merge before block 2 starts Mon Jan 4; then a wrong Garmin night (docs/agent/GRAYSON-SLEEP-WRONG-001.md), its screens only after the YOU lane's sleep sheet PRs merge; then brisk minutes (docs/agent/GRAYSON-BRISK-001.md), slice A only after L2 has merged and Gavin has installed that Health Bridge build, slice B only after P-YOU's last PR merges. Change only F2's files. Every PR gets an independent exact-head review, 360 px screenshots of every screen it changes and a phone check of three taps or fewer before it reaches Gavin. Line PRs up for his two merge sittings on work nights; on his nights off, open PRs only. Update your row and docs/agent/CURRENT_CHECKPOINT.md. Stop and say why when a row needs his pick, a file belongs to another lane, or your usage runs low.
```

## How builders work (operating plan, 2026-12-12)

- **One builder per tab (pick 15), five lanes from 2026-12-13.** Claude Code is the standing builder, on FUEL (L18c,
  L18d, Forms fixes, P-FUEL), then P-TIME and P-LOG-2 (P-TRAIN-2 moved to F1 with the rest of TRAIN). P-LOG (+LOG, his
  Layout B) goes to the first polish Duet lane to finish its tab. Four Claude Duet threads, started from Gavin's main
  chat, each build on their own branch, under DEV-FLOW-002 like any Builder: two polish lanes (TODAY and YOU) and two
  feature lanes (F1 and F2):
  - **The Duet lane: TODAY** (Gavin, 2026-12-13, in his main chat: **"Start TODAY build"**). Its TRAIN PRs all
    merged: [#849](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/849),
    [#851](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/851),
    [#852](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/852) (FLAKES-006),
    [#854](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/854) and
    [#856](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/856). It may change `src/ui/screens/today/**`,
    `tests/browser/helpers/todaySettled.ts`, tests that cover only TODAY,
    `docs/agent/screenshots/GRAYSON-POLISH-001/today/` and the P-TODAY lines of its brief. It may import
    `src/application/**` and `src/ui/components/**` (FP-M11 reuses L18b's `MealRepeat.tsx` and `mealRepeat.ts`, and
    FP-T10 the existing `markEatingWindow(boundary, at)`) but never edits them (L18c, [#857](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/857), is changing
    `MealRepeat.tsx`); a fix that needs one goes back on Next up for Claude Code. It never touches `src/app/App.tsx`,
    `src/ui/screens/body/**`, `src/ui/screens/train/**`, `src/engine/**`, `src/persistence/**` or Health Bridge.
    D1 (Delta's sheet, `AlfredSheet.tsx`) is Claude Code's, with P-LOG-2. `src/ui/screens/today/SleepMetricSheet.tsx`
    is YOU's sleep sheet: the YOU lane's [#858](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/858) changes it,
    so the TODAY lane leaves it alone until #858 merges. P-TODAY is PROTECTED: independent exact-head review and
    Gavin's merge.
  - **The YOU Duet lane: YOU** (Gavin, 2026-12-13, in his main chat: **"852 is merged. Start the YOU builder now."**).
    It builds P-YOU, for Gavin's merge, while Claude Code builds L18c, L18d, Forms fixes and P-FUEL.
  - **F1, the TRAIN feature lane** (Gavin, 2026-12-13, in his main chat: **"We can actually start feature
    implementation now."**, then **"Yes, set it up"**). Rows: L2, P-TRAIN-2, the supersets brief, supersets and moving
    an exercise mid-workout, L13, L14. It owns all of TRAIN: `src/ui/screens/train/**`, `src/domain/workout/**`, the
    workout, running, stretch and run-cue files in `src/application/` (`runCueBridge.ts`, `stretchSession.ts`,
    `trainQueries.ts`, `trainHistoryQueries.ts`, `workoutFixCommands.ts`, `runningQueries.ts` and new workout-note
    files), `src/ui/components/QuickTags.tsx` (R4), `src/persistence/settingsTransfer.ts` (L14's routine notes) and
    `android/health-bridge/**` until L2 merges. It never touches `src/app/App.tsx`, TODAY, FUEL, YOU, `BodyScreen.tsx`
    or `src/engine/**`.
  - **F2, the second feature lane** (same words). Rows: L6b, a wrong Garmin night (SLEEP-WRONG-001), brisk minutes
    (BRISK-001). It owns `src/engine/plateau.ts` (new), `src/engine/strengthGuardrail.ts`, `src/application/plateauQueries.ts`
    (new), `strengthGuardrailQueries.ts`, `targetProposal.ts`, `weeklyQueries.ts`, `src/ui/screens/weekly/**`,
    `src/ui/screens/more/NutritionTargetsSettings.tsx`, the sleep import files (`domain/health/sleepImport.ts`,
    `externalSleepQueries.ts`, `externalSleepCommands.ts`, `garminSleep.ts`, `wholePictureQueries.ts`),
    `domain/health/activityImport.ts`, `measuredQueries.ts`, `src/ui/screens/health/ImportedSleepEvidence.tsx` and
    `src/ui/screens/review/WeekInNumbers.tsx`. Three of its pieces sit in other lanes' files, so they wait:
    SLEEP-WRONG's change to `src/ui/screens/today/SleepMetricSheet.tsx` (YOU's sleep sheet) waits for every YOU PR that
    changes it to merge, and builds the application side first; BRISK's STEPS card in `BodyDashboard.tsx`'s health
    block waits for P-YOU's last PR; BRISK's slice A is a Health Bridge change (below). It never touches `App.tsx`,
    TODAY's other files, TRAIN, FUEL or `BodyScreen.tsx`.
  - **Health Bridge, one PR at a time.** L2 (F1) goes first. BRISK's slice A (F2) opens only after L2 has merged and
    Gavin has installed that Bridge build and done L2's phone check, so two Bridge versions never wait on him at once.
    From then `android/health-bridge/**` is F2's until BRISK's slice A merges.
  - **Shared by the feature lanes and Claude Code:** `src/domain/common/types.ts` (event types), the persistence
    validation files, `src/ui/screens/history/historyCopy.ts` and Delta's context files in `src/application/alfred/`.
    Add new entries only (a new event type at the end of its list, a new case, a new line); change an existing one only
    after the other lanes' open PRs merge. No lane adds a Dexie version or changes `src/persistence/db.ts` without
    Gavin's pick.
- **The file rule for three lanes.** TODAY's files are its own, so the TODAY lane meets the others only in shared
  stylesheets and tests (below). FUEL and YOU both live in `src/ui/screens/body/BodyScreen.tsx`, but in separate
  parts of it, so both run now under this rule:
  - **YOU's parts of `BodyScreen.tsx`:** the YOU page (the `overviewOnly` return, from `const weighIns` to its closing
    `</div>;`), the weigh-in sheet (`weightSheetContent`), the sleep sheet (`sleepSheetContent`), and existing lines
    that serve only weight, sleep or the YOU page. New YOU state and handlers go in one new block just above
    `const weighIns`.
  - **FUEL's parts, Claude Code's:** `mealSheetContent`, `waterSheetContent`, the protein sheet, the `fuelOnly`
    return, and the meal, water, protein and saved-meal state and handlers. L18c's put-away and UNDO live here.
  - **Shared, so neither edits them while the other's PR is open:** the component's props list, the `dashboard`
    helper, `handleUndoLog`, `refresh` and other handlers both use. A PR that needs one waits for the other's open PR
    to merge, then makes the change. FP-W1 needs none: its UNDO button calls the existing `handleUndoLog("BODYWEIGHT")`.
  - **Other files.** YOU's: `BodyDashboard.tsx`'s health block only (FUEL's water and nutrition blocks are Claude
    Code's), `DataHome.tsx`, `CaveVitals.tsx`, `NotFullyLoggedRow.tsx` and `notFullyLogged.css` (also shown in FUEL's
    Food history, so Claude Code leaves them alone until P-YOU merges), `WeightTrend.tsx`, `BodyProgress`, the sleep
    metric sheet, `ShotLog.tsx`, `ShotMover.tsx`, `src/ui/youAreas.ts`, and for the one-search item `SystemsHome.tsx`
    and `MoreScreen.tsx`'s search box only. Claude Code's: `LogEntrySheet.tsx`, `RecordSheets.tsx`, `FoodHistory.tsx`,
    `DailyChecksScreen.tsx`, `EatingWindowSetup.tsx` and `fuelMeals.css`. The YOU lane never touches
    `src/app/App.tsx`, `src/application/**`, `src/engine/**`, `src/persistence/**`, TODAY, TRAIN or Health Bridge.
  - **Stylesheets all three use** (`global.css`, `suitPolish.css`, `bodyDashboard.css`): add new rules at the end
    under a comment naming the tab; change an existing shared rule only after the other lanes' open PRs merge.
  - **TRAIN's files** are F1's now (above); no other lane edits them. P-TIME changes no TRAIN file: F1 switches
    TRAIN's text to P-TIME's shared helpers in its next PR after P-TIME merges.
  - **+LOG (P-LOG, his Layout B):** the lane that takes it changes only `RecordSheets.tsx`'s `target === "log"` block,
    `logSheet.css`, a new `QuickLogRow` and the +LOG button's hold in `App.tsx`'s nav block, after L18d merges. The
    MEAL sheet and the rest of `RecordSheets.tsx` stay Claude Code's.
  - **Tests:** each lane puts new tests in new files named for its tab; in a shared test file (`BodyScreen.test.tsx`,
    `BodyDash001`, `RedesignBody`, `BodyPrimaryNavigation`, and app-wide ones like `Audit.test.tsx`) each changes only
    its own tab's cases. A TODAY change that breaks another tab's test fixes that test's TODAY step only.
  - **Whoever merges second** merges fresh master into its branch (no rebase or force-push), keeps the first PR's lines,
    reruns the full suite and retakes its 360 px screenshots before it is merged. It also re-taps L18d's "Change
    targets in YOU", which must still land on Targets in YOU › Settings.
  - YOU rows that need a Claude Code file wait for a second YOU PR after that file's row merges: FP-W7 (FIX on a
    weigh-in row uses the shared fix sheet, `LogEntrySheet.tsx`) waits for P-FUEL; FP-T6 goes with P-TRAIN-2 to F1.
- **Codex is backup only (pick 3)**, when Claude Code is out of usage and a deadline is at risk. beyond-research moves
  the row to Codex ("Audit GRAYSON Launch 1.0 Status") first; the two never build at once.
- **One-sitting slices (pick 13).** Claude Code takes slices it can finish in one sitting, started when Gavin wakes on
  a work night so the PR is ready the next evening. When usage runs out it waits for the reset.
- **Pick-record PRs merge themselves (pick 6).** A docs-only PR that only writes down Gavin's own pick merges after
  green CI, under DEV-FLOW-002's "Pick-record PRs" amendment of 2026-12-12 ([DEV-FLOW-002](DEV-FLOW-002.md)).
  New briefs and new scope still go to him.
- **Every PR ends with a phone check (pick 12):** a "Phone check" of three taps or fewer, and test-browser screenshots
  at phone width of every screen it changes. Gavin checks them in a batch on friction night; non-Protected PRs don't
  wait on his check.
- **Work-night rhythm (Gavin, 2026-12-13: "Yes, set it up").** Every PR from every lane reaches him already reviewed
  (an independent exact-head review), with its phone-width screenshots and its phone check of three taps or fewer.
  On his work nights he merges and phone-checks in two short sittings, early and late in the shift, so builders line
  their PRs up for those. On his nights off builders keep working but only open PRs, so a stack is ready for his next
  shift and nothing asks for him while he sleeps. Non-Protected PRs still merge under DEV-FLOW-002's delegation.
- **Every new screen has a home** in TODAY, FUEL, +LOG, TRAIN or YOU. Its brief names the tab and the path of at most
  two taps, as recorded in [NAV-002](../decisions/NAV-002.md).

## Polish block, Dec 14 to Jan 1 (picks 8 and 9)

Gavin's last stretch of block 1 polishes what he touches every night. In this order: L18a to L18d (the breakfast
problem), then one polish PR per tab. Feature rows run beside it from 2026-12-13 in the feature lanes F1 and F2
(Gavin: "We can actually start feature implementation now."), which replaces pick 8's "no new feature rows until
Jan 3". A polish
pass walks its tab at phone width as if it's 2:30 AM on shift and fixes taps, words, empty screens and look-alike
buttons, aiming at every common job in two taps or fewer; no new screens or data. Each pass's list is in
[GRAYSON-POLISH-001](GRAYSON-POLISH-001.md), from the Dec 13 polish audit.

| # | Piece | Brief | Builder | Waits on | Lane |
|---|---|---|---|---|---|
| L18 | FUEL's meals in order, four PRs (the row below) | [GRAYSON-SAVED-MEALS-001](GRAYSON-SAVED-MEALS-001.md) | Claude Code ("Project GRAYSON TRAIN builder") | as its row | a FEATURE; b, c, d PROTECTED |
| P-FUEL | FUEL polish pass in his Layout A, with his one-tap servings (FP-M1) | [GRAYSON-POLISH-001](GRAYSON-POLISH-001.md), FUEL | Claude Code | L18d merged | FEATURE |
| P-TRAIN-2 | The rest of TRAIN: the Duet lane's leftovers (R1, R2, R4, R8, R3's timer time), FP-T6, and the TRAIN rows it didn't reach (R7, FP-T2 to FP-T5, FP-T7); R6 waits on his call | [GRAYSON-POLISH-001](GRAYSON-POLISH-001.md), TRAIN leftovers | F1, the TRAIN feature lane (moved from Claude Code, 2026-12-13) | L2's PR open (F1 builds it while L2 waits on his phone check). First PR [#862](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/862) (R1, R3 without a domain change, R4, R8, FP-T7); R2 needs a 360 px screenshot; R7, FP-T2 to FP-T5 and FP-T6 next | FEATURE |
| P-TIME | 24-hour times with a typed time box, and one day label on night shift (his picks, 2026-12-13), two PRs | [GRAYSON-POLISH-001](GRAYSON-POLISH-001.md), Times and days | Claude Code | P-FUEL merged, and no P-YOU or P-TODAY PR open (it changes shared components and their text); it changes no TRAIN file | FEATURE (PROTECTED only if a record's day would move) |
| P-TRAIN | TRAIN polish pass | [GRAYSON-POLISH-001](GRAYSON-POLISH-001.md), TRAIN | The Duet lane | done: [#849](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/849), [#851](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/851), [#854](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/854), [#856](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/856), all merged; the rest moved to P-TRAIN-2 | FEATURE |
| P-YOU | YOU polish pass in his Layout A (trim the scroll), with FP-W1 | [GRAYSON-POLISH-001](GRAYSON-POLISH-001.md), YOU | The YOU Duet lane (in progress) | nothing; the file rule in How builders work | FEATURE (his pick approves it if `check:risk` says PROTECTED); Gavin merges |
| P-TODAY | TODAY polish pass in his Layout A, with FP-M11 | [GRAYSON-POLISH-001](GRAYSON-POLISH-001.md), TODAY | The Duet lane (in progress) | nothing; the file rule in How builders work | PROTECTED (what TODAY shows); Gavin merges |
| P-LOG | +LOG in his Layout B: the grid, Just logged and the hold row | [GRAYSON-POLISH-001](GRAYSON-POLISH-001.md), +LOG | The first Duet lane to finish its tab (TODAY or YOU); Claude Code after Forms fixes if neither is free | L18d merged (L18c and L18d change `RecordSheets.tsx` beside the log block) | FEATURE |
| P-LOG-2 | +LOG's MEAL sheet rows and Delta's sheet (D1) | [GRAYSON-POLISH-001](GRAYSON-POLISH-001.md), +LOG's MEAL sheet | Claude Code | P-TIME merged | FEATURE |

**Test files between builders.** FLAKES-006 merged ([#852](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/852)),
so the TODAY Duet lane now owns `tests/browser/helpers/todaySettled.ts`: Layout A and T5 change what it waits on, and
it updates the helper in its P-TODAY PR. Of the files that call `todaySettled`, the FUEL ones (`WaterTarget`,
`FoodSources001`) are the likeliest to meet an L18 slice or P-FUEL; whichever builder opens its PR second leaves such
a file for the other or waits for the first PR to merge.

The plan's own order was FUEL, YOU, TODAY, TRAIN, +LOG. TRAIN moved to the Duet lane (pick 15) because it shares no
files with L18 or the other passes; Claude Code's order is unchanged.

**From Jan 3 (pick 9):** one fix for every two features, counted here. A fix is a polish pass, a friction fix or a
review follow-up. Three friction notes on one tab move that tab's polish row onto Next up.

- **Count since Jan 3:** features 0, fixes 0.

## Milestone: "One night in BEYOND", Wed Dec 30, and the block review, Jan 3 (pick 16)

Gavin, 2026-12-13, in his main chat: **"Wed Dec 30"**. The live demo is his Wed Dec 30 work night (Jan 1 to 3 are
nights off); the block 1 review stays on Jan 3, when its button opens; the dry run stays on Dec 28 in a test copy.
The name uses BEYOND, by his naming call.

A full work night walked on his phone without hunting, then the block 1 review on clean data:

1. **1630:** open TODAY and see sleep, the shift and tonight's plan without tapping.
2. **Dinner:** log a saved meal in 2 taps, then fix it in 2 taps.
3. **Fast:** start it and see the lock-screen timer.
4. **Gym:** start and finish a workout in TRAIN as easily as in Garmin Connect.
5. **Jan 3 review:** block 1 on clean data, with weekly pace against his 0.5 to 1%, main lifts up, held or down, and
   at most 3 changes to accept.

Each step works first time on his phone, and someone new could follow it (his tap-test goal). A Duet thread dry-runs
the whole night on Dec 28 in a test copy, so Dec 30 is a demo, not a debug.

## Friction list (pick 10)

On his first night off each week Gavin uses GRAYSON for 20 to 30 minutes, and any time something bugs him he texts
his main chat a line starting "Friction:". beyond-research files each note here under its tab. Three notes on one tab
put that tab's polish row on Next up.

| Tab | Notes (date, his words in short) | Count |
|---|---|---|
| TODAY | none yet | 0 |
| FUEL | none yet | 0 |
| +LOG | none yet | 0 |
| TRAIN | none yet | 0 |
| YOU | none yet | 0 |

## Phone checks (picks 11 and 12)

Cleared in one sitting on Mon Dec 14, his friction night. These five stay, because the block review reads their data (a test copy passed all five on 2026-12-12; checks 1, 2 and 5 were
checked against the code there, not tapped, so his taps still count):

1. YOU › Weight: the weight window, "Doesn't count", undo.
2. FUEL: edit a meal on a past day, undo.
3. TRAIN › History: log a past workout, add an exercise, undo.
4. Remove a planned workout, and TODAY stops counting it.
5. Daily checks: start and end a fast, see the lock-screen timer.

Retired or folded into friction night: the Weekly check-in line, the Targets guardrail change and reset, the Delta fix,
and the new body data screens. The Garmin run test happens on his next real run. From now on every PR brings its own
check (pick 12, above).

## Feature lanes, from 2026-12-13 (Gavin: "Yes, set it up")

Gavin, 2026-12-13, in his main chat, after the feature order for Jan 3 was posted: **"We can actually start feature
implementation now. I want to use this time wisely"**; then, on the plan of two Claude Duet feature lanes beside
Claude Code's FUEL rows and the two polish lanes, merging in two sittings on work nights: **"Yes, set it up"**.
Feature work starts now instead of Jan 3, in this order:

| # | Row | Lane | Waits on | Lane rule |
|---|---|---|---|---|
| 1 | **L2**, rest alert with the phone locked ([GRAYSON-REST-ALERT-001](GRAYSON-REST-ALERT-001.md)) | F1 | nothing | PROTECTED (Health Bridge) |
| 2 | **L6b**, a real stall and one fix a week ([GRAYSON-PLATEAU-001](GRAYSON-PLATEAU-001.md) Part 2); aim to merge before block 2 starts Mon Jan 4 | F2 | nothing | PROTECTED |
| 3 | **A wrong Garmin night**: set it aside or use his own times ([GRAYSON-SLEEP-WRONG-001](GRAYSON-SLEEP-WRONG-001.md)) | F2, after L6b | its sleep sheet change waits for the YOU lane's sleep sheet PRs | PROTECTED |
| 4 | **Supersets**: the partner exercise comes up by itself, and an exercise can move mid-workout ([GRAYSON-SUPERSETS-001](GRAYSON-SUPERSETS-001.md), merged 2026-12-13 with a 30 second rest inside a round; K is [#875](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/875), A [#876](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/876), B next to them) | F1, after L2 and P-TRAIN-2 | its brief merged | K (KEEP keeps a superset whole): PROTECTED, first; A (comes up by itself): FEATURE; B (DO NEXT, DO LAST): PROTECTED, a new MOVE change kind |
| 5 | **Brisk minutes** from his Garmin steps ([GRAYSON-BRISK-001](GRAYSON-BRISK-001.md)), two PRs | F2, after SLEEP-WRONG | slice A: L2 merged and that Bridge build installed; slice B: his phone check of slice A, and P-YOU's last PR merged | PROTECTED (Health Bridge) |
| 6 | **L13**, start the run plan at your level ([GRAYSON-RUN-LEVEL-001](GRAYSON-RUN-LEVEL-001.md)) | F1, after supersets | nothing | FEATURE |
| 7 | **L14**, workout notes ([GRAYSON-WORKOUT-NOTES-001](GRAYSON-WORKOUT-NOTES-001.md)) | F1, after L13 | nothing | PROTECTED |

The fixes between features stay where they are: 24-hour times and one day label are P-TIME (Claude Code), and the tab
with the most friction notes gets its row on Next up (pick 9). After row 7: workout library cards with a "25 minutes"
filter ([GRAYSON-WORKOUT-CARDS-001](GRAYSON-WORKOUT-CARDS-001.md), F1, brief merged in #881; the build merged in [#889](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/889) on Dec 14; "same weight
for every set left" needs no build: each next set already starts at the weight and reps just logged), then **L3 > L4 > L5 > D1 > L10 > L7**. Their rows are below. Done rows (L6a, L8, L9, L11, L12, L15, L16, L17, D1a, D1b and Launch 1.0)
are in [the done archive](archive/GRAYSON-BUILD-ORDER-DONE.md).

## FUEL's meals in order (Gavin, 2026-12-12: "it took me a long time to find where to even go")

From his FUEL screenshot on a work night. Gavin, 20:34 CT: "The 2nd screen shot is the saved meals. It takes up most of
the page on the fuel tab and I think it looks bad and it isn't organised. I also tried to add and edit a meal I had for
breakfast and it took me a long time to find where to even go as well as to edit it. I ended up logging the meal 3 more
times before I figured it out." **L18 comes after L17 and moves no existing row:** read the order as ... > L16 > L17 >
**L18** > L13 > L14 > L1 onward. Its slices go one at a time, a to d, by one builder. Gavin, 21:03 CT: **"Yes to both"**,
so L18b (ask before a second log) and L18d (four FUEL buttons now) are in; L18a follows Design 1 item 14's FUEL order, so Design 1 restyles it later rather than redoing it.

| # | Piece | Brief | Builder | Waits on | Lane |
|---|---|---|---|---|---|
| L18 | FUEL: today's meals open first, one tap to fix (a); saved meals as five short rows with a search, a small Log and "Logged 7:42 PM", the rest behind All saved meals (a); an ask before a second log within the hour with FIX THAT ONE, and KEEP ONE for repeats (b); UNDO on a saved meal's edit and BRING BACK for a put-away meal (c); Design 1's four FUEL buttons now (d) | [GRAYSON-SAVED-MEALS-001](GRAYSON-SAVED-MEALS-001.md). Four PRs, L18a to L18d: a [#847](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/847) (merged 2026-12-13); b [#853](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/853) open for Gavin's merge | Claude Code ("Project GRAYSON TRAIN builder") | L17 merged (all slices); no TODAY, Engine, event, Dexie or Health Bridge change | a FEATURE; b, c, d PROTECTED |

## Training block additions (Gavin, 2026-12-02: "All four")

From the weekly GRAYSON scout's four training and running ideas (Dec 2). Gavin, 21:48 CT, asked which to brief:
**"All four"**. Ideas 1 and 2 matter most during the training block (Dec 7 to Jan 3), so they slot in early; 3 and 4
follow L8. **This section places these four rows in the 1.1 order above**, which stays as written: read it as
L6a > L9a > **L11** > L9b > L9c > **L15** > L8 > **L12** > **L13** > **L14** > L1 onward (L15, the shot log, is
placed in its own section below). One builder at a time, as always. When the table above
is next edited (for example after PR #790 merges), these rows can move into it.

| # | Piece | Brief | Builder | Waits on | Lane |
|---|---|---|---|---|---|
| L13 | Start the 9-week run plan at your level: one question before the first run, a Garmin hint, and STEP BACK a week after two stopped runs | [GRAYSON-RUN-LEVEL-001](GRAYSON-RUN-LEVEL-001.md) (scout idea 3, add-on to B1) | F1, the TRAIN feature lane (2026-12-13) | L8 merged; no Health Bridge change | FEATURE |
| L14 | A note on a whole routine, and notes for today only on an exercise or the workout, kept in History and readable by Delta and the block review | [GRAYSON-WORKOUT-NOTES-001](GRAYSON-WORKOUT-NOTES-001.md) (scout idea 4, extends B10) | F1, the TRAIN feature lane (2026-12-13) | L13 merged; no TODAY, Engine or Health Bridge change | PROTECTED |

Ties to rows above: L8 compares the old lift up to a permanent swap (L11) and the replacement from its first session. L12 adds the rough-week display and limits the comparison to full weeks. L14 can add workout notes. Part A of
COMEBACK (L5) says "Rough week done" when a planned rough week covered the gap. L6b doesn't count a rough week as a
stalled week.

## Launch 1.1, after 1.0 (Gavin, 2026-11-27)

Gavin, 22:17 CT: **"We will just focus on getting to 1.1"**; 22:28 CT, on these briefs: **"You start here and get
ready for a builder to start."** **No 1.1 row starts until 1.0's last row, X6, merges.** (1.0 is done; its
section is in the done archive.) Builders take turns (Gavin, 18:52 CT: "one at a time"): one row is built at a time, in this order. From 2026-12-13 the
feature lanes above build L2, L6b, L13 and L14 beside each other (Gavin: "Yes, set it up"); one builder per row still holds.
A fresh-context reviewer on every PR; Gavin merges every PROTECTED row.

| # | Piece | Brief | Builder | Waits on | Lane |
|---|---|---|---|---|---|
| L2 | Rest alert with the phone locked | [GRAYSON-REST-ALERT-001](GRAYSON-REST-ALERT-001.md) | F1, the TRAIN feature lane (2026-12-13) | L1 merged; the only Health Bridge change open | PROTECTED |
| L3 | Photo of a nutrition label fills a food | [GRAYSON-LABEL-SCAN-001](GRAYSON-LABEL-SCAN-001.md) | Delta-track ("Project Grayson codex notes") | L2 merged; uses L1's source field; Dexie v30 | PROTECTED |
| L4 | Delta sees tonight's shift plan; buzz at the caffeine cutoff; alert cap 4; every alert's name and time editable | [GRAYSON-SHIFT-PLAN-001](GRAYSON-SHIFT-PLAN-001.md) (Gavin, 2026-11-29: "Add both"; "Raise cap to 4... I can change the name and times"). Two PRs: L4a Parts A and B, L4b Part C. Lift-timed fasting reuses its shift-plan read | Delta-track ("Project Grayson codex notes") | L3 merged; L4b after L4a; no Health Bridge change | PROTECTED |
| L5 | "Back after 4 days": after 3 or more quiet lived days, one TODAY quiet line says pick up from today, with one tap to mark gap days not fully logged so the burn estimate stays honest | [GRAYSON-COMEBACK-001](GRAYSON-COMEBACK-001.md) (Gavin, 2026-11-29: "Move it to 1.1") | Delta-track ("Project Grayson codex notes") | L4b merged; reuses the usual-day median L6a exports; one TODAY PR open at a time; no TRAIN files | PROTECTED |
| L6b | A real stall only after 3 weeks under half pace, then one fix a week in order: data, calories (strength, protein and a resting heart rate above his usual first; resting heart rate may only hold a cut back), steps, sleep | [GRAYSON-PLATEAU-001](GRAYSON-PLATEAU-001.md) Part 2 (Gavin, 2026-11-30: "Brief it as L6"; 2026-12-07: "Yes" to the resting heart rate hold, section 7 step 2c). No maintenance week. Needed by about Dec 28. The block review's `PACE` suggestion (Part 2 section 9) is built in L8 instead; L6b reuses it | F2, the second feature lane (2026-12-13) | nothing: its only tie to L5 is the usual-day median, already exported (`usualDayMedian`, `monthlyReview.ts`); no TODAY, TRAIN UI or Health Bridge change | PROTECTED |
| D1 | Design 1: one design system, tabs TODAY · FUEL · +LOG · TRAIN · YOU (MORE folded into YOU), the red Delta mark on every screen, one-tap repeat logs, TRAIN HUD, night mode on his schedule | [GRAYSON-DESIGN-002](GRAYSON-DESIGN-002.md) (Gavin, 2026-11-30: "All three"; "Make it the Delta mark"; "Fold MORE into YOU"; "Add all five"). Supersedes DESIGN-001. One PR per slice, A to J. Slice D's navigation part is built first as D1a (above) | Claude Code (Gavin names the chat) | **L6b merged** (L7 comes after D1: Gavin, 2026-11-30, "Go with your picks"); no Design PR while a 1.1 PR is open; one Design PR at a time | PROTECTED |
| L10 | CPAP nights from myAir: import his myAir file (re-runnable, UNDO), fix a day sleep split across two myAir dates first, one line under sleep on YOU beside Garmin (no score, streaks or colors), every night's mask time, AHI and leak editable (marked edited, undoable, kept through re-imports; Gavin, 2026-12-01: "Add edits first"), ask once with one tap when Garmin sleep is well over mask time, and a day-off sleep note L7 reads to put the sleep block first | [GRAYSON-CPAP-IMPORT-001](GRAYSON-CPAP-IMPORT-001.md) (Gavin, 2026-12-01: started "Write the CPAP sleep import brief?" from his Tasks page). One PR. No real myAir data or figures in the repo | Gavin names the chat | D1 (every slice) merged; L3's Dexie v30 landed; no TODAY, Engine or Health Bridge change | PROTECTED |
| L7 | Delta plans the night: talk it through, one editable draft card, "Add to my night", a timeline built around the shift with a locked sleep block, then meal windows, workout fit, running late, skip, sleep-safe reminders and standing rules | [GRAYSON-NIGHTPLAN-001](GRAYSON-NIGHTPLAN-001.md) (Gavin, 2026-11-30: "Brief it as L7"; his Moonshot bet 1). Two PRs: L7a Parts 1, 2, 3, 9; L7b the rest. Gavin, 2026-11-30 07:46 CT, "Go with your picks": after Design 1, fasting tie kept, alerts stay at 4 | Delta-track ("Project Grayson codex notes") | D1 (every slice) merged, then L10 (only Part 3 item 4 reads it; L7a ships without it if L10 isn't in); L7b after L7a; one TODAY PR open at a time; no Health Bridge change | PROTECTED |

Also on the 1.1 list, not briefed yet: sets per muscle, the stall with its reason and the shift-shaped session. The
muscle-keeper is now the strength guardrail in L6a (Gavin, 2026-11-30: "Do both"). Recipes and micronutrients come later, not in 1.1. Design 1 (row D1) waits until after 1.1, then L10 (CPAP nights, Gavin 2026-12-01), then L7 (the night plan).

## Parked queues (after the 1.1 rows)

The two older queues below wait until the feature order above is done; nothing in them is on Next up. Built rows
moved to the done archive on 2026-12-13 (pick 7); the rest keep their numbers and order.

### Delta-track Claude Code session `ccr-380c4225` (TODAY, sleep, home; Grok Bot's queue)

Grok Bot ran out of usage on 2026-11-24 at about 8:35 PM CT. Gavin gave its unstarted briefs to the Delta-track session
(2026-11-25, his pick "1"). Its rows 1 to 5 (TODAY-SPLIT-003, TODAY-CALM-001, PLAN-FRESH-001, DICTATE-001,
WORK-RECORD-001) are built and listed under Done. If the session is already partway into C6.6 (the earned challenge
ladder), it finishes that first. Every row gets a fresh-context reviewer; a FEATURE row may self-merge with green CI
and that reviewer's PASS; Gavin merges every PROTECTED row. Still one TODAY PR open at a time across both sessions.

**FUEL first (Gavin, 2026-11-25: "the first 2 area we get to being above amazing is nutrition and Train"):** [GRAYSON-DAY-TARGETS-001](GRAYSON-DAY-TARGETS-001.md), a calorie target for each kind of day, goes next after WINDOW-REVIEW-001 and any row already open, ahead of the unstarted rows below. PROTECTED. Then, from Gavin's "Brief all four" (2026-11-26): [GRAYSON-FITS-NOW-001](GRAYSON-FITS-NOW-001.md), his own saved meals that fit what's left of today (FEATURE), then [GRAYSON-PROTEIN-HEADSUP-001](GRAYSON-PROTEIN-HEADSUP-001.md), one calm line when protein runs well under target on several logged days (PROTECTED).

| # | Brief | Row | Why here | Lane |
|---|---|---|---|---|
| 6 | [GRAYSON-WINDOW-REVIEW-001](GRAYSON-WINDOW-REVIEW-001.md) | C4.8c | The smart eating window. In review (branch `ccr-380c4225-window-review`). | PROTECTED |
| 7 | [GRAYSON-BRISK-001](GRAYSON-BRISK-001.md) | NHS Active 10 | **Moved to F2 (Feature lanes, row 5), 2026-12-13.** Brisk minutes from Garmin steps. The only open Health Bridge change; slice B after his phone check of slice A. WEEKLY-ACTION's brisk option plugs in. | PROTECTED |
| 8 | [GRAYSON-QUIT-BREATHE-001](GRAYSON-QUIT-BREATHE-001.md) | NHS Quit Smoking | Quick: a breathing guide inside the quit tracker. No shared files with BRISK, so build it while BRISK waits on the phone check. | PROTECTED |
| 10 | [GRAYSON-HOME-PEOPLE-EDIT-001](GRAYSON-HOME-PEOPLE-EDIT-001.md) | E6 | Edit or remove home jobs, people's dates and facts where he sees them, with undo. After HOME-LASTDONE (same panel). | PROTECTED |
| 11 | [GRAYSON-SLEEP-WRONG-001](GRAYSON-SLEEP-WRONG-001.md) | E7 | **Moved to F2 (Feature lanes, row 3), 2026-12-13.** Set aside a wrong Garmin night, or use his own times for it, everywhere that night is read. After FLIP-PLAN (both touch `shiftSleepPlan.ts`). | PROTECTED |
| 12 | [GRAYSON-COMING-UP-001](GRAYSON-COMING-UP-001.md) | C3.2 | A task, home job or date can show up days before it's due, by its own lead time; the Engine's arbitration is unchanged. C7.3's lead-time alert plugs in. A TODAY change. After HOME-PEOPLE-EDIT (same forms). | PROTECTED |
| 13 | [GRAYSON-ALERT-KINDS-001](GRAYSON-ALERT-KINDS-001.md) | C7.3 | Two new phone alerts: something coming up (on by default) and the caffeine cut-off (off by default), inside the 3-a-day cap. No Health Bridge change. After COMING-UP (it reads the lead time). | PROTECTED |
| 14 | [GRAYSON-ALERT-QUIET-001](GRAYSON-ALERT-QUIET-001.md) | E14 | Quiet hours that follow his sleep after shifts and on days off, and one buzz for alerts that land together. After ALERT-KINDS (same files). | PROTECTED |
| 15 | [GRAYSON-DAY-OFF-SHAPE-001](GRAYSON-DAY-OFF-SHAPE-001.md) | C3.3 | One Shape today? card on a day off: recovery, one house thing, the next workout, an optional person, and the open time left. Nothing written until KEEP THIS. On RUN OVER it carries the recovery contract. A TODAY change. B17 plugs in. | PROTECTED |

### Claude Code (TRAIN, then DATA)

### Then the queue below

| # | Brief | Row | Why here | Lane |
|---|---|---|---|---|
| 5 | [GRAYSON-YOUR-NUMBERS-001](GRAYSON-YOUR-NUMBERS-001.md) | E9 | One page and one store for the numbers GRAYSON judges him by. E10 and every later rule read their numbers here. Two slices. | PROTECTED |
| 10 | [GRAYSON-ASKS-COUNT-001](GRAYSON-ASKS-COUNT-001.md) | B15 | Open as #694. WORK-RECORD-001 (#706) merged first with Dexie v28, so #694 moves to v29 (and `CURRENT_SCHEMA_VERSION` in its migration test) and gets a fresh-context review. | PROTECTED |
| 11 | [GRAYSON-NOT-RIGHT-001](GRAYSON-NOT-RIGHT-001.md) | E8 | "That's not right" on every Why, saved into ONE-MEMORY's store. E10 reads these corrections. ONE-MEMORY merged (#704), so it can start. | PROTECTED |
| 12 | [GRAYSON-DELTA-READS-001](GRAYSON-DELTA-READS-001.md) | C5.5 | What Delta may read, per kind of record, with today's behaviour as the default; then which private kinds stay out of the Drive backup. Two slices. Doesn't need ONE-MEMORY, so build it first if NOT-RIGHT is still waiting. | PROTECTED |
| 13 | [GRAYSON-TEACH-DEFAULTS-001](GRAYSON-TEACH-DEFAULTS-001.md) | E10 | After the same fix three times, Delta offers to change the number behind it, on his tap. Needs YOUR-NUMBERS and NOT-RIGHT. | PROTECTED |
| 14 | [GRAYSON-MISSION-REVIEW-001](GRAYSON-MISSION-REVIEW-001.md) | C4.5 | **Slice A moved to the Delta-track session for Launch 1.0 (F4); slice B stays here, after 1.0.** Two slices: "Not fully logged" days leave the burn estimate, then one monthly Mission panel with at most one change. Slice B after ASKS-COUNT (#694). | PROTECTED |
| 15 | [GRAYSON-EXPORT-ALL-001](GRAYSON-EXPORT-ALL-001.md) | C8.3 | Read-only CSV areas for sleep, check-ins, journal, notes, home, people and work record. Shares no files with the rows above, so build it whenever the next one waits on a merge. | FEATURE |
| 16 | [GRAYSON-WEEKLY-ACTION-001](GRAYSON-WEEKLY-ACTION-001.md) | NHS Weight Loss Plan | One suggested weekly focus tied to his targets, in the Mission review's order. After MISSION-REVIEW-001; changes REVIEW-001's "no recommendation" rule for the focus only. | PROTECTED |
| 17 | [GRAYSON-STARTER-HABITS-001](GRAYSON-STARTER-HABITS-001.md) | NHS Drink Free Days | Quick: one-tap starters in Add a habit, including drink-free days. Shares no files with the rows above. | FEATURE |
| 18 | [GRAYSON-MONTH-PATTERNS-001](GRAYSON-MONTH-PATTERNS-001.md) | C5.4 | Energy, mood and stress by shift-week position, short sleep and training over 28 days; floors of 5 a side; Delta only with personal opt-in. After DELTA-READS. | PROTECTED |
| 19 | [GRAYSON-EDITED-MARK-001](GRAYSON-EDITED-MARK-001.md) | E4 | Quick: one "edited" mark on every fixed value, with what it was a tap away. Display only. | FEATURE |
| 21 | [GRAYSON-CAFFEINE-LOG-001](GRAYSON-CAFFEINE-LOG-001.md) | C4.3 | One-tap caffeine log, log only (Gavin's "Yes", 2026-11-25). After HABIT-EDIT if open (both add a removal type). | PROTECTED |
| 22 | [GRAYSON-TELL-DELTA-FIX-001](GRAYSON-TELL-DELTA-FIX-001.md) | E11 | Fix sleep, weight, check-ins and sets from the last 7 days by telling Delta, through the existing correction commands, each on a card he confirms. | PROTECTED |
| 23 | [GRAYSON-RESTORE-DRILL-001](GRAYSON-RESTORE-DRILL-001.md) | C8.2 | A full trial restore into a scratch copy that's then deleted; his data is never written. Shares no files with the rows above. | PROTECTED |
| 24 | [GRAYSON-CHECKIN-WORDS-001](GRAYSON-CHECKIN-WORDS-001.md) | C5.1, C5.2 | Optional feeling word and what's behind it, then how Delta should help today. Never read by capacity or the Engine. Two slices. After TELL-DELTA-FIX (both touch check-in corrections and Delta). | PROTECTED |

LOCKSCREEN-001 used to be last in Claude Code's TRAIN queue, after NOTES-001. It now comes before the quick content
briefs. It still needs TRAIN-EDIT-001 first; it and NOTES-001 both touch `TrainScreen.tsx`, so whichever is second
rebases. YOUR-NUMBERS-001 shares `progression.ts`, `coachCards.ts` and `restMemory.ts` with the TRAIN rows; it
rebases on whatever merged first.
