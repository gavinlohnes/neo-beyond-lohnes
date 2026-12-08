# GRAYSON-PLATEAU-001 — a calm plateau: tell water from a real stall, then one fix a week

- **Authorization:** Gavin, 2026-11-30 01:17 CT, in the planning project's chat, answering the plan for Round 6 (the
  weeks 3–8 plateau research) as two parts, with the maintenance week left out:
  > "Brief it as L6"

  The plan he answered: Part 1 from block start (smoothed trend, water explainer, weigh-ins tagged by shift, logging
  check); Part 2 by about Dec 28 (weekly one-fix check-in, calorie update, strength guardrail, sleep-first nudge, step
  watch); no maintenance week; strength guardrail and protein floor weighted higher, because keeping muscle is the goal.
  His pace pick, 2026-11-29: **"Let Delta set it"**, 0.5–1% of body weight a week, adjusted at each block review. His
  standing rule: **"I should be able to edit and tweak or correct everything in this app."** **Merging this brief
  approves the defaults below**, including the two amendments under "Conflicts and amendments".

  **Amended 2026-11-30, 02:09 CT.** The review of TRAIN and FUEL found the strength guardrail would land around Dec 28,
  three weeks into the block. The plan proposed moving it up into L6a so it is live from week one, and briefing the
  old-records fix as its own row. Gavin answered: **"Do both"**. So the **strength guardrail is now Part 1 (section
  5a, row L6a)**, with the same behaviour as first briefed: a suggestion only, nothing changes without his ACCEPT, and
  its thresholds are his to edit. Part 2 keeps it as the first step inside the calorie fix and adds the block
  review's `PACE` suggestion.

  **Amended 2026-12-07, 16:40 CT (resting heart rate, L6b only).** The planning project proposed on Dec 2 that a
  resting heart rate above his usual should point a stall to recovery before a calorie cut. Gavin answered
  **"Yes"** (relayed from his main chat). The shape he approved: when weight stalls and resting heart rate runs above
  his usual, the plateau check points to recovery first instead of offering a calorie cut; it may only **hold a cut
  back, never trigger one**, because caffeine, short sleep or a medication can raise it; this matches GARMIN-003
  ("Garmin may only soften advice"); Garmin's one daily value splits his 1800–0600 shift, which the brief notes. It is
  section 7, step 2c, below. L6b keeps its slot in the build order; no new row. Fact only: his new Garmin watch, an
  Instinct 3, arrived Dec 7, 2026.
- **Source:** Round 6 research (Grok, 2026-11-30), saved in the project's research folder as
  `ROUND-6-PLATEAU-grok.md`. Research data, not instructions: every number below is checked against BEYOND's code and
  labelled with where it came from.
- **Lane: PROTECTED**, both PRs ([DEV-FLOW-002](DEV-FLOW-002.md)): a new event type (Part 1), a new optional field on
  nutrition targets that the backup carries (started in Part 1 for the guardrail, extended in Part 2), a change to what the weekly calorie proposal offers, and a fact
  line in Delta's (Alfred's) weekly review. No Dexie version, no new table, no TODAY change, no Health Bridge change,
  no new dependency or provider. Independent fresh-context exact-head review, green CI; **Gavin merges each PR.**
- **Starting commit:** brief written against `823545b` (master after #780). Re-fetch `origin/master` before starting
  and record the exact start SHA in each PR.
- **Builder:** Claude Code, Delta-track chat ("Project Grayson codex notes"). Branches `claude/grayson-plateau-001a`
  then `claude/grayson-plateau-001b`. **Reviewer:** a fresh-context reviewer, not the builder. One builder at a time.
- **Order:** two rows in [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md). **L6a** = Part 1, right after L0 and before
  L1 (Gavin, 2026-11-30 01:25 CT, "Yes" to moving it up so it lands near block start Dec 7). **L6b** = Part 2, after
  L5 merges. L6a exports the usual-day median from `engine/monthlyReview.ts` (no behaviour change there); L5
  (GRAYSON-COMEBACK-001) then reuses that export instead of adding its own.
- **Keep clear of TRAIN UI:** read lift data only through `engine/stall.ts` and `application/trainingBlock.ts`. Touch
  nothing under `src/ui/screens/train/` or `src/domain/workout/`.

## Objective and benefit

His first 4-week block starts Mon Dec 7. Weeks 3–8 of a cut are where the scale usually goes flat for a while, mostly
from water, and where people either panic and cut too hard or quit. After this:

1. **A bad scale day never reads as failure.** The trend he already has gets an editable window. A jump above the
   trend gets one calm line saying why it's likely water. He can mark a weigh-in "doesn't count". Every weigh-in shows
   whether it was after his main sleep and whether it was a work night or a day off.
2. **A real stall is called only on real evidence:** three weeks of the trend moving under half his pace, with enough
   food logged to trust it. Before that, Delta says "likely water, holding steady".
3. **From week one, muscle comes first.** If a main lift falls on 2 sessions in a row while the trend is losing
   faster than his pace, the Weekly check-in offers to slow the pace instead of cutting more (section 5a, L6a).
4. **When it is real, Delta offers one fix a week, never a pile.** In a fixed order: check the data, then calories,
   then steps, then sleep. Each with **Accept / Keep last week / Set my own**. Muscle comes first: if strength is
   falling, Delta slows the pace instead of cutting more, and it never cuts calories while protein is short.

**Benchmark:** MacroFactor's patience (it ignores a 1–4 day gap from the trend and adjusts weekly, "adherence
neutral"), RP Diet Coach's weekly review (Accept, repeat last week or set your own; a stall needs 3 weekly reviews in
a row), and Libra's user-set trend window. We copy the patience and the one-choice review, not their methods or looks.

## What already exists (verified on `823545b`)

Most of the machinery is built. This brief connects and deepens it; it replaces nothing.

- **Trend:** `application/weightTrend.ts` (GRAYSON-WEIGHT-TREND-001). Time-aware exponential average (`1 − 0.9^g` for a
  g-day gap), last weigh-in per local day, Steady 10% / Quicker 20% in `persistence/weightTrendPreference.ts`, drawn
  by `ui/screens/body/WeightTrend.tsx`.
- **Burn estimate:** `engine/expenditure.ts`. 28-day intake minus the weight slope × 3,500, as a range; days with no
  food are missing, never zero; days marked "Not fully logged" leave intake (`FOOD_DAY_PARTIAL_SET`,
  `application/foodDayMark.ts`).
- **Weekly calorie proposal:** `application/targetProposal.ts` + `ui/screens/weekly/CalorieProposal.tsx` in the
  Weekly check-in (TARGET-PROPOSAL-001/002, Gavin Nov 14–15). Already caps a step at **150 kcal a week**
  (`MAX_WEEKLY_STEP_KCAL`), 1,000 under / 500 over burn, his own floor (1,500 unless set), SAVE with UNDO or KEEP.
- **Targets:** `NutritionTargets` holds `weightChangeTargetPercentPerWeek` (his pace), `calorieFloorKcal`,
  `proteinMultiplierGPerLb` (1.0 g/lb), day targets by WORK / RECOVERY / OFF, and the protein heads-up. Edited in
  `ui/screens/more/NutritionTargetsSettings.tsx`.
- **Weigh-in timing:** `engine/weightAnswers.ts` `weighInTiming` already counts weigh-ins after the lived day's main
  sleep; `dailySwing` gives his usual day-to-day swing (median, 5+ pairs).
- **Day kinds:** `application/eatingWindowReview.ts` `kindsOf(rows)` gives each lived day WORK, RECOVERY or OFF.
- **Sleep and steps:** Garmin main sleep (`engine/sleepRhythm.ts`, `MAIN_SLEEP_MIN_MINUTES` 180) and steps by lived day
  (`application/measuredQueries.ts`, `engine/personalBaselines.ts`).
- **Resting heart rate (verified 2026-12-07 on `b8ca70e`; no new plumbing):** Health Bridge already reads Health
  Connect's `RestingHeartRateRecord` (`android/health-bridge/.../MainActivity.kt`, sent as `restingHeartRate` by
  `ActivityExport.kt`). BEYOND stores each reading in the `externalRestingHeartRates` table (`persistence/db.ts`).
  `domain/health/measuredSeries.ts` `restingByPeriod` gives the lowest reading per lived day (16:30 edges).
  `domain/health/baselines.ts` gives his usual: the median of those values over the last 28 days, needing 14 or more
  (`BASELINE_WINDOW_DAYS`, `BASELINE_MIN_SAMPLES`, GARMIN-003). `domain/health/unusual.ts` `usualRange` with
  `UNUSUAL_SPECS.resting` gives his usual range (10th–90th percentile of the 28 measured lived days before, at least
  6 bpm wide, 14 or more needed; ROTATION-002). `application/measuredQueries.ts` `getMeasuredSnapshot` serves both,
  and the resting heart rate page (`ui/metrics/MetricDetailSheet.tsx`) draws the usual line and the "unusual for
  you" note. Today every one of these is display-only; L6b is the first reader that lets it affect advice, and only
  to hold a cut back.
- **Lifts:** `engine/stall.ts` `buildExerciseHistories` (top set per session per exercise, drop sets excluded);
  `application/trainingBlock.ts` names each routine's first exercise as a main lift; `engine/blockReview.ts` writes
  the block review's suggestions.
- **Delta's weekly review:** `application/alfred/alfredReview.ts` writes one review per finished Monday–Sunday week
  from `reviewContext`.

## Part 1 — L6a, from block start

### 1. The trend window is his to set
- The Smoothing setting under the chart becomes **Window**: **5 days** (20%, today's Quicker), **7 days** (14%),
  **10 days** (10%, today's Steady, **default**), **14 days** (7%). Saved values `STEADY` and `QUICKER` read as 10 and
  5, so nothing he sees today changes. Labels say days, not percentages.
- Source: Libra's editable 7-day window; The Hacker's Diet 10%. Default stays 10 because it's what he already uses.

### 2. "Doesn't count" on a weigh-in
- A new event, `BODYWEIGHT_EXCLUDED_SET` `{ commandId, loggedEventId, excluded: boolean }`, on the weigh-in's own day.
  Newest wins; unmarking is the same event with `excluded: false`. Same pattern as `FOOD_DAY_PARTIAL_SET`: undoable,
  backed up like every event, named in History.
- A marked weigh-in leaves the trend, the burn estimate, the calorie proposal, the stall rule and best-since. BODY's
  weigh-in list still shows it, greyed, with **Doesn't count · COUNT IT**. The tap sits beside the existing remove
  control. **Nothing is ever marked without his tap.**
- Implement it in `getBodyweightHistory()` so every reader drops excluded weigh-ins at one place, and add an `excluded`
  flag to `getBodyweightHistoryWithSources()` for BODY's list. The builder checks every caller of both.

### 3. The water explainer
- When his newest weigh-in sits above the trend by more than **twice his usual day-to-day swing** (`dailySwing`), or by
  **2 lb** before his swing is known, BODY's weight card shows one line under the readout, with **DOESN'T COUNT**.
- The line names the first reason the data shows, from the lived day before the weigh-in:
  1. Carbs above his usual (logged carbs above the top quarter of his last 28 logged days): "Yesterday's carbs were
     higher than usual. Each gram of stored carbs holds about 3 to 4 g of water, so the scale jumps for a day or two."
  2. Sodium above his usual (only when sodium is recorded): "Yesterday was saltier than usual. Salt holds water for a
     day or two."
  3. Main sleep under his sleep floor (Part 2's setting, 6.5 h until it exists): "Short sleep can hold water for a
     day."
  4. Otherwise: "One weigh-in moves with water and food. Your trend barely moved."
- Neutral ink, no arrow, no red. It goes once the next weigh-in is back inside the band.
- Source for the 3–4 g figure: Olsson & Saltin 1970. The 2× swing and 2 lb thresholds are **my defaults, no source**.

### 4. Every weigh-in says when it was
- BODY's weigh-in list tags each row **after sleep** when `weighInTiming`'s rule holds, and **work night**, **first day
  off** or **day off** from `kindsOf`. Derived on read, never stored.
- "Morning" means after his main sleep, whatever the clock says. The "What's the trend?" disclosure adds: "Weigh in
  after your main sleep, before you eat. On work days that's afternoon."

### 5. The logging check, without blame
- At the top of the Weekly check-in, one line, from the last 7 finished lived days:
  - Enough: "Food is logged on 6 of the last 7 days. That's enough for the numbers."
  - Not enough (under **5 of 7**, counting a day marked "Not fully logged" as not logged, or 2 or more short days
    he hasn't answered): "Food is logged on 4 of the last 7 days, so the burn estimate is working from less. Fill in
    or mark the short days and it firms up." with **SHOW THE DAYS** (the existing short-days row).
- Short days use the usual-day median (exported here from `engine/monthlyReview.ts`) and `SHORT_DAY_SHARE`; reuse,
  don't copy. 5 of 7 is **my default, no
  source**.

### 5a. The strength guardrail, from week one (moved up from Part 2, Gavin 2026-11-30: "Do both")
- **When:** a main lift's top set (estimated max, `weight × (1 + reps/30)`, as `strengthReview.ts`) fell on **2
  sessions in a row** (each lower than the one before), **and** the trend lost faster than his pace over the finished
  week (`pace % × trend weight`). Main lifts come from `application/trainingBlock.ts` (each routine's first exercise);
  histories from `engine/stall.ts` `buildExerciseHistories` (drop sets already excluded). It runs every week, stall
  or not, because losing too fast is the bigger risk to his goal.
- **Sessions that don't count**, because a lower top set there is the plan, not a slip: any session whose
  `sessionType` isn't `STANDARD`, or whose `programmeContext.form` is HOME or SHORT; and, for that lift, a session
  where `engine/progression.ts` would have advised DELOAD or RE_ENTRY (a 4-session stall, or 14+ days off),
  recomputed from history on read, since taking the advice isn't stored. A lighter last week keeps the weights, so
  it counts.
- **No pace set:** compare against 1.0% of body weight a week (the top of the Helms bound), and the offer is "Set your
  pace to 0.75%" instead of a slower step. Part 2's section 9 later handles a missing pace in general.
- **Where:** the top of the Weekly check-in's CALORIES FOR THIS WEEK section (Part 2 renames it THIS WEEK). One amber
  line, his own numbers: "Bench fell on your last 2 sessions while you're losing faster than planned. Slowing the pace
  keeps the muscle." In the first 14 days of trend data it adds: "Some of the early drop is likely water."
- **The offer:** **ACCEPT** (red) slows `weightChangeTargetPercentPerWeek` by **0.25 points**, never below **0.5%**,
  through `saveNutritionTargets` with UNDO, and the calorie aim follows the new pace; **KEEP LAST WEEK** writes
  nothing; **SET MY OWN** opens the pace inline, prefilled. While the line shows, that week's calorie proposal is
  withheld (amendment 3 below), with one line: "Calories stay where they are this week." Nothing is stored about the
  choice. No alert, no TODAY line, no TRAIN change.
- **Settings (his to edit, Reset to default):** a **Strength guardrail** row in TARGETS: On or Off (default On),
  sessions falling **2** (choices 2–4), slow by **0.25** points (0.1–0.5), never slower than **0.5%** (0.25–1.0).
  Stored in the optional `plateau` object on `NutritionTargets` (the `proteinHeadsUp` precedent: optional, additive,
  validated in `nutritionTargetValidation.ts`, carried by the backup). L6a creates the object with these keys only;
  L6b adds its own keys to it.
- Defaults: 2 sessions and the 0.25 step are **my defaults, no source**; the 0.5% floor is the Helms bound.

### Part 1 settings
Under the chart, with the existing Show trend switch: **Window** (5, 7, 10, 14 days) and **Water line** (On or Off;
jump band 1.5×, 2× or 3× his swing). Both in the existing `beyond:weightTrendPreference` key, which already travels
with the backup. The strength guardrail's settings live in TARGETS (section 5a).

## Part 2 — L6b, by about Dec 28

Nothing in Part 2 can fire before about 21 days of data, so it is needed by about Dec 28, three weeks into the block.

### 6. The stall rule
- Each finished week (the Weekly check-in's last 7 days), compare the trend's change with his pace:
  `target change = pace % × trend weight`, less the shift allowance (below).
- **On pace:** the trend moved at least half the target. **Under:** less than half.
- **1 week under:** "Likely water, holding steady." **2 weeks under:** "Watching it. One more week tells." **3 weeks
  under in a row, with the logging check passing each week: a stall.** Only a stall opens the one fix.
- Defaults: **3 weeks** (choices 2–5) and **half** the pace (choices a quarter, half, three quarters). Grounded in RP's
  3 weekly reviews and MacroFactor's "don't react to a perceived plateau"; the exact half-pace rule is **my default, no
  source**.
- **Shift allowance:** expected burn is **3% lower** on work-night lived days (McHill 2014, about 3% on the 2nd and 3rd
  night shift), so a week of mostly nights isn't misread. It adjusts only the target change used by this rule, never
  the burn estimate shown or the calorie proposal's maths. Setting 0–5%, 0 turns it off.

### 7. One fix a week, in a fixed order
In the Weekly check-in, the "CALORIES FOR THIS WEEK" section becomes **THIS WEEK**. When there's no stall it shows
"On pace. Nothing to change." (or the 1- or 2-week line), and the existing calorie proposal stays below as it is
today. When there is a stall, it shows **only the first fix that applies**, with its reason in one sentence:

1. **Check the data.** The logging check fails, or more than one weigh-in this week is marked "doesn't count":
   "Before changing anything, fill in the short days so the numbers are right."
2. **Calories**, and inside it, muscle first:
   - **a. Strength guardrail.** Built in L6a (section 5a), reused here unchanged: when it applies, it is the fix
     shown and no calorie cut is offered. It already runs every week, stall or not.
   - **b. Protein first.** Protein averaged under **90%** of his target on the week's logged days: no cut is offered;
     the fix is protein. "Protein averaged 152 g of your 180 g. Getting that up comes before eating less."
   - **c. Recovery first (resting heart rate).** Applies only when the calorie update below would lower calories.
     If his resting heart rate ran above his usual over the finished week, no cut is offered; the fix is recovery.
     "Your resting heart rate averaged 63 this week, above your usual 55 to 59. Rest and sleep come before eating
     less, so calories stay where they are this week." With **GOT IT** and **KEEP LAST WEEK**; neither writes.
     - **Above usual:** the median of the week's measured lived days (`restingByPeriod`, lowest reading per lived
       day) is above the top of `usualRange(…, UNUSUAL_SPECS.resting)` built from the 28 measured lived days before
       the week. Reuse that function; don't copy it or add a new threshold. It needs **4 or more** measured days in
       the week (**my default, no source**) and the range's own 14-day floor; with less, this step is skipped and
       the week goes on as if it weren't there.
     - **Hold only, never a trigger.** A high resting heart rate never opens a stall, never deepens or starts a cut,
       never changes pace, protein, steps, sleep or training, and never shows when there is no stall or the
       proposal would not lower calories. A low or usual reading changes nothing. It is a reason to wait, not a
       cause: caffeine, short sleep, illness or a medication can all raise it, so Delta names no cause and makes
       no medical claim.
     - **No cap needed.** The usual rolls over 28 days, so a lasting rise (a new watch, a new routine) becomes his
       usual within a few weeks and the hold stops on its own. The stall run keeps counting while held, so the
       cut is offered the first week the reading is back inside his range.
     - **Shift caveat (for the builder and reviewer).** Garmin publishes one resting heart rate a calendar day, and
       BEYOND files it in the lived day its timestamp falls in. His 1800–0600 shift crosses midnight, so one Garmin
       day mixes the end of one shift, his daytime sleep and the start of the next, and a work-night value isn't
       measured the same way as an off-day value. That is why this rule compares a week's median against a 28-day
       usual (both a mix of work and off days) and never judges a single day, and doesn't split by day kind (too
       few readings each). Note it in the decision record; don't try to correct for it.
   - **d. Calorie update.** The existing `proposeCalorieTarget`, unchanged in maths. It never touches protein.
3. **Steps.** The 14-day average of Garmin steps is down more than **15%** from the 28 days before it (10+ days with
   steps in each): "Your steps are down about 18% from your usual. Getting back to about 8,400 a day comes before
   eating less." No step goal is stored.
4. **Sleep.** Main sleep averaged under **6.5 h** over the last 14 lived days: "Your sleep averaged 5 h 40 m. Short
   sleep slows fat loss and raises hunger, so protecting sleep after your 06:00 finish comes first."

Steps and sleep show only when the calorie fix doesn't apply (FITS, or held at his floor), as he approved the order.
The recovery hold (2c) is not a calorie fix: when it holds the cut, steps and sleep still don't show that week, so
he sees one fix.
A **Fix order** setting offers the other way round: **Calories first** (default) or **Sleep and steps first**.

### 8. Accept, Keep last week, Set my own
- Number fixes (pace, calories): **ACCEPT** (red, the one main action) saves through `saveNutritionTargets` with UNDO,
  as today; **KEEP LAST WEEK** changes nothing; **SET MY OWN** opens the number inline, prefilled.
- Data, protein, steps and sleep fixes: **GOT IT** and **KEEP LAST WEEK**; neither writes anything. Data has **SHOW THE
  DAYS**.
- Nothing is stored about the choice. Weekly is opened on purpose, so it never nags. No alert, no TODAY line.

### 9. Pace, set by Delta
- When he has no pace set, the first fix is "Set your pace. Delta suggests 0.75% of your body weight a week" with
  ACCEPT / SET MY OWN.
- Pace bounds **0.5–1.0%** (Helms et al., for keeping muscle), editable. The 0.75% start and 0.25 step are **my
  defaults, no source**.
- **Block review** (`engine/blockReview.ts`) gets one more suggestion, `PACE`: at the block's end, if a main lift fell
  across the block while the trend lost faster than his pace, suggest 0.25 points slower; otherwise none. It joins the
  existing ranked suggestions under the same cap.

### 10. Delta says the same thing
Delta's weekly review (`alfredReview.ts` `reviewContext`) gets one fact line: the week's stall state and the fix
shown, from the same function. Delta may explain it, never suggest a different fix, a bigger cut, a fast, or a
maintenance week. When the fix is the resting heart rate hold, Delta names no cause for the reading.

### Part 2 settings
A **Plateau** group in TARGETS, every value with Reset to default, stored as an optional `plateau` object on
`NutritionTargets` (the `proteinHeadsUp` precedent: optional, additive, validated in `nutritionTargetValidation.ts`,
carried by the backup):

| Setting | Default | Where it came from |
|---|---|---|
| Stall after | 3 weeks under (2–5) | RP's 3 weekly reviews |
| Under means less than | half the pace | **no source** (mine) |
| Logged days needed | 5 of 7 | **no source** (mine) |
| Calorie step cap | 150 kcal a week (100–250) | today's `MAX_WEEKLY_STEP_KCAL`, Gavin Nov 14; no app publishes one |
| Strength guardrail | 2 sessions falling (built in L6a, section 5a) | **no source** (mine) |
| Protein first under | 90% of target | **no source** (mine) |
| Step drop | 15% | **no source** (mine) |
| Sleep floor | 6.5 h | **no source** (mine) |
| Resting heart rate hold | On (On or Off); 4 measured days a week | GARMIN-003; above usual = ROTATION-002's usual range; 4 days mine |
| Shift allowance | 3% lower burn on work nights | McHill 2014 |
| Pace | 0.5–1.0%, start 0.75, step 0.25 | Helms et al.; start and step mine |
| Fix order | Calories first | Gavin's approved order |

The calorie floor stays his existing setting. Maintenance week: not built, and no setting for it (Gavin, Nov 30).

## Words and look
- Calm. No streaks, badges, scores, red numbers, arrows, exclamation marks, or "missed", "failed", "behind", "get
  back on track", "deficit". Red only on ACCEPT. Amber only on the strength guardrail's line (a warning).
- Says why in one sentence, always with his own numbers.
- **No medical claims and no medication logic.** Delta speaks about patterns in his own numbers, never a diagnosis,
  and nothing reads, names or adjusts for any medication.

## Conflicts and amendments (approved when Gavin merges this brief)
1. **GARMIN-003 "Garmin may only soften advice":** steps and sleep come from Garmin. Here they can only replace a
   calorie cut with a gentler ask. They never deepen a cut, raise a calorie target, or change training advice.
   Resting heart rate (section 7, 2c) is the same: it can only hold a cut back, never trigger, deepen or start one.
   Compliant; noted for the reviewer. GARMIN-004's note that the measured series are display-only stays true of
   those functions; L6b reads them, it doesn't change them.
2. **GARMIN-003 "Compare against your own baselines, rolling 28 days":** the step watch does (its own 28 days). The
   sleep floor is an absolute 6.5 h, because the evidence (Nedeltcheva 2010; Tasali 2022) is in hours of sleep. Merging
   this brief amends GARMIN-003 for this one rule; the floor is his to change.
3. **TARGET-PROPOSAL-001:** the 150 kcal step becomes his setting (default unchanged), and the proposal is withheld
   when the strength guardrail or protein-first fix applies. Merging this brief amends it for those two cases. The
   guardrail's case takes effect with L6a; the step setting and the protein case with L6b.
4. **NAV-001, FIELD-AUTHORITY, BRAND-MARK-003:** no navigation, TODAY or Delta-mark change. Design 1 folds MORE into
   YOU later; THIS WEEK moves with the Weekly check-in wherever that lands.
5. **Grok's order vs "sleep-first":** the research lists sleep last but also says protect sleep before cutting. His
   approved order is used as the default; the Fix order setting holds the other way.

## Scope

**L6a (Part 1):**
- `src/domain/common/types.ts`: `BODYWEIGHT_EXCLUDED_SET` event type and payload.
- `src/application/weighInExclusion.ts` (new): mark, unmark, read; `bodyTrendQueries.ts`: exclusion in
  `getBodyweightHistory()`, `excluded` flag on the sources read.
- `src/application/weightTrend.ts`, `persistence/weightTrendPreference.ts`: window choices, water line setting, read
  of old values.
- `src/engine/waterExplainer.ts` (new, pure): band and first reason.
- `src/engine/strengthGuardrail.ts` (new, pure): the guardrail rule, sessions that don't count, the pace step and
  floor. `src/application/strengthGuardrailQueries.ts` (new): main-lift histories, the week's trend change, the pace.
- `src/domain/common/types.ts` + `persistence/nutritionTargetValidation.ts`: the optional `plateau` object with the
  guardrail keys; `ui/screens/more/NutritionTargetsSettings.tsx`: the Strength guardrail row.
- `src/application/targetProposal.ts` consumers in `ui/screens/weekly/`: withhold the proposal while the guardrail
  line shows (no change to the proposal's maths).
- `src/engine/monthlyReview.ts`: export the usual-day median (no behaviour change).
- `src/application/weeklyQueries.ts` + `ui/screens/weekly/`: the logging line.
- `ui/screens/body/WeightTrend.tsx`, BODY's weigh-in list: explainer, DOESN'T COUNT, tags.
- `ui/screens/history/historyCopy.ts`: the event's History line.

**L6b (Part 2):**
- `src/engine/plateau.ts` (new, pure): stall state, fix order (calling L6a's `strengthGuardrail.ts`), protein gate,
  resting heart rate hold (using `domain/health/unusual.ts` `usualRange`), steps, sleep, shift allowance.
- `src/application/plateauQueries.ts` (new): gathers weekly trend, logging, protein, steps, sleep, resting heart rate
  by lived day (the existing `externalRestingHeartRates` rows through `restingByPeriod`, read only), main-lift
  histories.
- `src/application/targetProposal.ts`: step cap from settings (no other maths change).
- `src/domain/common/types.ts` + `persistence/nutritionTargetValidation.ts`: L6b's keys added to the optional
  `plateau` object L6a created.
- `ui/screens/weekly/` (THIS WEEK, replacing the CALORIES FOR THIS WEEK wrapper), `NutritionTargetsSettings.tsx`
  (Plateau group).
- `engine/blockReview.ts` + `application/trainingBlock.ts`: the `PACE` suggestion.
- `application/alfred/alfredReview.ts`: the fact line.

## Excluded
Maintenance week or refeeds; fasting plans; waist or body-fat input; moving the burn estimate onto the trend; Garmin
burned calories; any TODAY line or phone alert; changes to how weigh-ins are logged, corrected or removed; kilograms;
step goals; any TRAIN screen change; Dexie version or new table; Health Bridge; any change to how resting heart
rate is imported, stored, baselined or shown.

## Files
- **In scope:** the files under Scope, their CSS, tests, `docs/decisions/GRAYSON-PLATEAU.md` (both PRs add to it),
  `docs/agent/screenshots/GRAYSON-PLATEAU-001/`.
- **Off limits:** `src/persistence/db.ts`, `src/ui/screens/train/**`, `src/domain/workout/**`,
  `src/ui/screens/today/**`, `engine/expenditure.ts`'s maths, `android/**`, `package.json`,
  `test-fixtures/protected/**`.

## REUSE / OWN / BUILD FROM SCRATCH
- **REUSE:** the trend smoothing, burn estimate and calorie proposal; the `FOOD_DAY_PARTIAL_SET` event pattern for the
  weigh-in mark; `dailySwing`, `weighInTiming`, `kindsOf`, the monthly review's usual-day median and `SHORT_DAY_SHARE`; `stall.ts`
  histories and `strengthReview.ts`'s estimated max; personal-baseline step windows; the `proteinHeadsUp` settings
  precedent; `saveNutritionTargets` with UNDO; the block review's suggestion list. Patterns from MacroFactor, RP Diet
  Coach, Carbon and Libra (Round 6 research).
- **OWN:** the stall rule, the one-fix order, the guardrails, the water reasons, the copy and the defaults.
- **BUILD FROM SCRATCH:** none; no library.

## Acceptance

**L6a:**
- Pure tests (`TZ=UTC` and `TZ=America/Chicago`): the 10-day window equals today's Steady output exactly; 5 days equals
  Quicker; saved `STEADY` / `QUICKER` read as 10 / 5.
- A weigh-in marked "doesn't count" leaves the trend, the burn estimate's slope and the proposal; COUNT IT brings it
  back; UNDO works; a backup round-trip keeps the mark; History names it.
- Water line: a weigh-in 3 lb over the trend with a usual swing of 1 lb shows the line; after a high-carb day the
  carbs reason shows; with no carbs or sodium data, the plain line; the next weigh-in inside the band hides it.
- Tags: a weigh-in after the logged main sleep on a work night shows "after sleep · work night".
- Logging line: 6 of 7 logged shows the enough line; 4 of 7 shows the fill-in line with SHOW THE DAYS; a day marked
  "Not fully logged" counts as not logged.
- Copy check: none of the banned words; no red on BODY's new lines.
- Strength guardrail: a main lift falling on 2 sessions in a row while losing faster than pace shows the amber line
  with ACCEPT, KEEP LAST WEEK and SET MY OWN, and withholds that week's calorie proposal; ACCEPT slows the pace 0.25
  points with UNDO, never below 0.5%; KEEP LAST WEEK writes nothing; falling lifts with on-pace loss, or fast loss
  with steady lifts, show nothing; REDUCED, RECOVERY, HOME and SHORT sessions, and sessions where DELOAD or RE_ENTRY
  applied, don't count; no pace set gives
  "Set your pace to 0.75%"; the water sentence shows in the first 14 days of trend data; Off hides it; every setting
  saves, validates, survives a backup round-trip and resets; an old backup without `plateau` restores with defaults.

**L6b:**
- Stall: 1, 2 and 3 weeks under half the pace give the three states; a week with the logging check failing breaks
  the run; his settings of 2 and 5 weeks; the shift allowance lowers the target change only (burn readout unchanged).
- Order: with a stall and a failing logging check, only the data fix shows; when L6a's strength guardrail applies,
  THIS WEEK shows its slow-pace fix and no calorie cut, even with no stall; protein
  under 90% gives the protein fix and no cut; a stall whose proposal would cut, with the week's resting heart rate
  median above his usual range on 4+ measured days, gives the recovery fix and no cut; the same with resting heart
  rate inside or below his range, or on only 3 measured days, or with under 14 days of usual, gives the calorie
  update; a high resting heart rate with no stall, or with a FITS or floor-held proposal, shows nothing and changes
  nothing; the held week still counts toward the stall run, and the next week with resting heart rate back in range
  offers the cut; the hold Off gives the calorie update; a FITS proposal with steps down 20% gives the steps fix; with steps fine
  and sleep 5.5 h, the sleep fix; Fix order "Sleep and steps first" puts steps then sleep ahead of a cut.
- Never: a proposal that changes `proteinMultiplierGPerLb`; a target under his floor; a step over his cap; a pace
  outside his bounds; Garmin data raising a target; resting heart rate opening a stall or starting or deepening a cut.
- ACCEPT saves with UNDO; KEEP LAST WEEK and GOT IT write nothing.
- Settings: each value saves, validates, survives a backup round-trip and resets to default; an old backup without
  `plateau` restores with defaults.
- Block review: a falling main lift with fast loss adds one `PACE` suggestion; otherwise none.
- Delta's weekly review context contains the fix line and the same fix as THIS WEEK.
- Copy check: the recovery line names no cause, condition or medication.
- Screenshots of THIS WEEK in each state (the recovery fix included) and the Plateau settings at 360 px; `npm run verify` proportionate under
  DEV-FLOW-002; phone check by Gavin before merge.
