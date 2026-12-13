# GRAYSON-BODY-DATA-001 — body data for the cut: pace as a percent, steps to the goal, photos with numbers, waist-to-height, a steady lean-mass line

- **Authorization:** Gavin, 2026-12-09 07:44 CT, to the weekly GRAYSON scout's five body-data ideas (Backlog rows
  SC-11 to SC-15, scout post 2026-12-09): **"All five"**. Idea 4 (SC-14) is an add-on to the tape body-fat idea
  (SC-1), so SC-1's base (a neck tape site, a stored height and the body-fat estimate) comes with it. Merging this
  brief is his approval of the defaults below. Slice L17d is PROTECTED and also needs his merge of its own PR.
- **His picks (Gavin, 2026-12-09 07:56 CT, "Go with your picks"):** L17 goes after L16 and before L13; L17a turns
  amber when the 7-day rate is faster than his saved pace (the same test the block review uses), not only past 1%.
- **Row:** L17 in [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md). Five PRs, L17a to L17e, one at a time, one builder.
- **Lanes:** L17a, L17b, L17c and L17e are **FEATURE** (reads of records BEYOND already keeps plus localStorage
  display preferences). L17d is **PROTECTED**: a new measurement site in the event schema and a new stored field on
  the nutrition-targets row, both of which reach validation and the backup file.
- **Starting commit:** `origin/master` `7854315` (L16a to L16c merged). Re-fetch before each slice.
- **Builder:** Claude Code ("Project GRAYSON TRAIN builder") unless the build order names another. Branches
  `claude/grayson-body-data-a` to `-e`. **Active PR:** linked in GitHub once opened.
- **Order:** row L17 in the build order: after L16, before L13. Recheck open PRs at build time. While other PRs
  are open, leave the campaign tracker and the checkpoint to the oldest open PR (DEV-FLOW-002 rule 2).

## Objective and benefit

He is cutting toward 165 to 170 lb by summer 2027 while keeping his lifts. Today YOU / Weight shows a trend weight,
past 5-lb steps ("Down 10 lb since Oct 2") and a goal date; Review shows the weekly change as a percent; YOU / Photos
can already put two photos side by side; YOU / Measurements logs his waist. Nothing joins these into the questions he
actually asks: am I losing too fast, when do I reach the next step, is fat coming off my middle when the scale
stalls, and am I keeping muscle. After this, each answer sits where he already looks, from numbers he already logs
(plus one neck tape and his height once).

## What the code has today (read on `7854315`, not plan rows)

| # | Idea | Already built | New in this brief |
|---|---|---|---|
| 1 | Weekly loss as a % of body weight against his pace (SC-11) | Weekly rate as lb and % in Review → Weight details (`engine/weightAnswers.ts` `weeklyRate`, `WeightDetails.tsx`); his pace stored as `weightChangeTargetPercentPerWeek` (0.5 to 1.0, set at the block review, `trainingBlock.ts`); L6a's guardrail already says "losing faster than planned" in amber (`StrengthGuardrailCard.tsx`) | The % and his pace on YOU / Weight, amber when faster |
| 2 | Waist-to-height ratio (SC-12) | Waist tape with correction chain (`MEASUREMENT_SITES`, `BodyComposition.tsx`) | Stored height (L17d) and the ratio with its own line (L17e) |
| 3 | Steps toward 165 to 170 with projected dates (SC-13) | Past whole 5-lb steps (`describeMilestone`), weight milestones on the timeline, one goal date from a 28-day least-squares line (`projectGoalDate`, `bodyTrendQueries.ts`) | The next steps ahead, each with its date, step size his to set |
| 4 | Steady lean-mass line (SC-14, on SC-1) | Trend smoothing (`smoothWeights`, GRAYSON-WEIGHT-TREND-001) | Neck site and height (L17d); body-fat estimate and a smoothed lean-mass line (L17e) |
| 5 | Two progress photos side by side (SC-15) | Same-pose compare, two photo pickers, date captions (`ProgressPhotos.tsx`, REVIEW-001) | That day's trend weight and waist under each photo |

## Locked rules this brief keeps

No score, grade, range band or population benchmark. No streak, badge, animation or celebration; a reached step is
marked in plain words. No guilt copy. Amber only for a warning; red only as Design 1 allows, never on these lines.
Everything he enters is editable with UNDO. No new screen: every line lands on an existing YOU screen and names it
below. Garmin may only lower advice; Health Connect sends no body-composition data, so nothing here reads Garmin.
Progress photos stay on his phone: no share image, no export of the comparison, nothing sent anywhere. Estimates say
"estimate" wherever they show. The goal-date projection stays warning-free (Drop 5).

## Slices

### L17a — pace as a percent on YOU / Weight (FEATURE, read only)

1. Under the trend readout on YOU / Weight (and the weight metric sheet, wherever `WeightTrend` draws its facts), one
   line: **"Last 7 days: down 0.8% of body weight a week · your pace 0.75%"**.
2. The rate is the same rolling 7-lived-day rate L6a's strength guardrail and L8's block review use, so the three
   never disagree. If those differ in the code, the builder reuses the guardrail's and says which in the PR.
3. **Amber when faster than his saved pace** (his pick, Dec 9; the same test the guardrail uses), with one plain why under it:
   "Faster than your pace. Losing faster is the main way a cut costs muscle." Slower, level or gaining reads in
   neutral ink with no comment.
4. No pace saved: the % shows alone, plus "No pace set. Set one in YOU › Settings › Targets."
5. Not enough weigh-ins: nothing new shows (the existing "Trend shows after 5 weigh-ins over a week" stays).
6. A "Why this number?" line: "Your trend's change over the last 7 days, as a share of your weight. Your pace is the
   one you set at the block review."

**L17a build notes (2026-12-11, branch `claude/grayson-body-data-a`):**
- **One rate.** `application/weeklyPace.ts` `sevenDayTrendRate` is the guardrail's own code moved out: the smoothed trend
  at the start of the last 7 finished lived days against its last weigh-in inside them, with his trend window's
  smoothing. `strengthGuardrailQueries.ts` now calls it and `fasterThanPace`, so YOU / Weight and the guardrail read
  the same number. The guardrail's behaviour is unchanged, and its tests pass untouched. The one difference: with no
  pace saved, the guardrail still compares against 1% (as before), while this line shows no amber and says no pace is set.
- **The line.** `weeklyPaceLine`: "Last 7 days: down 0.8% of body weight a week · your pace 0.75%", "up …" when
  gaining, "level" when it rounds to 0. One decimal, or two where one would hide which side of his pace it falls on
  (0.82 against 0.8 reads 0.82). Amber (`--warning`) only when faster, with "Faster than your pace. Losing faster is the
  main way a cut costs muscle." A "Why this number?" disclosure (`WhyDisclosure`) under it.
- **Where.** `WeightTrend` draws it under the trend readout when the caller passes `pacePercent` (a number, or null for
  no pace) and the facts show. YOU / Weight's card (`BodyScreen`) and the weight metric sheet (`MetricDetailSheet`,
  through `metricDetailQueries`) pass it. BodyProgress's copies pass none, so no line there. Under 5 weigh-ins over a
  week (`trendReady`), nothing new shows.
- **Tests.** `tests/weeklyPace.test.ts` (faster, equal, slower, gaining, level, no pace, the second decimal, the 7-day
  window's edges, words); `tests/browser/WeeklyPace001.test.tsx` (YOU / Weight through the app: amber in `--warning`
  with the why, plain, no pace, too few weigh-ins, no line without a pace or with facts hidden; axe at 320/360/412).
  Screenshots: `screenshots/GRAYSON-BODY-DATA-001/l17a-faster-360.png`, `l17a-plain-360.png`, `l17a-no-pace-360.png`.

**L17a follow-up, one weekly number in Review (2026-12-12, branch `claude/grayson-body-data-c`, FEATURE, read only).**
Gavin, 2026-12-12, on L17a's review finding that Review → Weight details showed a different weekly percent: "Yes, that
makes sense to me." Review's **Rate** row now reads `sevenDayTrendRate` (lb per week = the trend's change; percent =
that change over the trend at the start), for the 7 finished lived days ending at the hub's `overview.to`, the same 7
days as YOU / Weight and the guardrail. "Building up" says what the trend needs. The method text says it's the same
number and that it moves a few days after the weekly means. Left as is: the hub's own answer ("1.4 lb lower · latest
7-day mean versus previous 7") and the weekly summaries, which compare means and say so; `engine/weightAnswers.ts`
`weeklyRate` stays with its tests. Tests: `tests/integration/weightAnswersPace.test.ts` (Review's rate equals
`sevenDayTrendRate` and the YOU / Weight line's percent; building up); `ReviewWeightDetails` now expects the trend's
−0.9 lb · −0.45% where the means read −1.43 lb. No new event, no Dexie version, no Engine change.

### L17b — the next steps to the goal on YOU / Weight (FEATURE, read only plus one preference)

1. Under the goal date, **"Next steps"**: the next three whole steps below his latest weight, then the goal, each
   with its date from the same least-squares slope `projectGoalDate` uses (refactor to expose the slope; the goal
   date itself must not change). Example at 201.3 lb, goal 170, step 5: "200 lb · about Dec 20", "195 lb · about
   Jan 17", "190 lb · about Feb 14", "Goal 170 lb · about Jun 6".
2. No projection (too few weigh-ins, or not heading toward the goal): the steps show without dates and one line says
   "Dates show once your trend heads toward your goal." No goal saved: the section doesn't show.
3. The last step reached reads plainly: "Reached 205 lb on Nov 30." No colour, icon or animation.
4. **Step size is his:** 2, 5 or 10 lb (5 is the default), a localStorage preference under the chart beside Show
   trend and Smoothing, travelling with the native backup like those two. The past-milestone line and the timeline
   keep their 5-lb steps.

**L17b build notes (2026-12-12, branch `claude/grayson-body-data-b`, stacked on the L17a follow-up):**
- **One line.** `bodyTrendQueries.goalLine` is `projectGoalDate`'s least-squares fit moved out unchanged; `lineReaches`
  dates any weight on it, and `projectGoalDate` is now `goalLine` plus `lineReaches(goal)` with the same 3-year cap. Its
  tests pass untouched, so the goal date is the same.
- **The steps.** `application/goalSteps.ts` `goalSteps`: the next three whole steps past his latest scale weight (201.3
  by 5: 200, 195, 190; sitting on 200: 195 first), never at or past the goal, then the goal with `projectGoalDate`'s
  own date. "about now" when the line is already past a step. With no projection, no dates and "Dates show once your
  trend heads toward your goal." Absent with no goal, no weigh-ins, or the goal reached. Mirrors for a gain goal.
- **Reached.** "Reached 205 lb on Dec 3.": the whole step at or just past his latest weight, dated from the first
  weigh-in of the run that has stayed past it; nothing if he was never on the far side of it.
- **Step size.** `stepLbs` (2, 5 or 10; 5 by default and for older saved preferences) joins the weight trend
  preference (`beyond:weightTrendPreference`), which the native backup already carries; the select sits in the trend
  settings group and shows only with a goal saved. The past-milestone line and the timeline keep their 5-lb steps.
- **Where.** `WeightTrend` draws "Next steps" under the goal line when the caller passes `steps`: YOU / Weight and the
  weight metric sheet. BodyProgress passes none.
- **L17a review fixes.** (1) `weeklyPaceLine` goes to a third decimal when two still hide which side of his pace it
  falls on (0.802 against 0.8), and its comment no longer claims equal numbers can't show. (2) PR screenshots go through
  `tests/browser/helpers/elementShot.ts`, which hides the fixed header and nav and fits the whole card; L17a's three
  were retaken with it. Also #836's note: the follow-up's comments say "L17a follow-up", not "L17c".
- **A race fixed on the way.** `MetricChange001` tapped TODAY's Protein tile before TODAY settled and missed it on
  #836's CI (shard 4; it doesn't touch weight). It now waits on `todaySettled()` first, as FLAKES-004's four do.
  `DailyChecks001` read FUEL's Eating window section straight after the tab switch and found none on a full local run;
  it now waits for the section to show.
- **Tests.** `tests/goalSteps.test.ts` (steps by 2/5/10, on a step, near the goal, dates from the line and the goal's
  matching `projectGoalDate`, about now, undated, absent, reached and its reset, gain); `tests/weeklyPace.test.ts`
  third decimal; `tests/weightTrend.test.ts` step size read; `tests/persistence/settingsTransfer.test.ts` carries it
  through a backup; `tests/browser/WeightSteps001.test.tsx` (YOU / Weight: dated steps with the goal date matching the
  goal line, reached, axe at 320/360/412; 10 lb and a reload; undated; no goal). Screenshots:
  `screenshots/GRAYSON-BODY-DATA-001/l17b-steps-360.png`, `l17b-step-10-360.png`, `l17b-undated-360.png`.

### L17c — numbers under the two photos on YOU / Photos (FEATURE, read only)

1. In the existing comparison, each caption adds that day's trend weight and waist: **"Nov 2 · trend 203.4 lb ·
   waist 41.0 in"**.
2. Trend weight comes from the smoothed series on the photo's date; waist from the nearest waist tape within 7 days
   either side. Missing reads "no weigh-in near this day" or "no waist near this day", never a guess.
3. Under the pair, one neutral line of differences: "−8.1 lb trend · −2.0 in waist". No verdict words.
4. Unchanged: same pose only, hidden photos stay out, no share or export, images never leave the device.

L17c build notes (2026-12-12, branch `claude/grayson-body-data-l17c`):

- **Numbers.** `src/application/photoNumbers.ts`. The trend is the last point of the smoothed series (his chosen
  trend window's `TREND_ALPHA`) on the photo's day or up to 7 days before it, so a photo never borrows a later
  weigh-in. The waist is the nearest waist tape within 7 days either side; a tie goes to the earlier day, two on one
  day to the later logged. Missing reads "no weigh-in near this day" / "no waist near this day". `getPhotoNumbers`
  reads the existing weight history and waist measurements; nothing new is stored.
- **Captions.** Each caption in the comparison reads "Nov 10, 2026 · trend 211.3 lb · waist 43.0 in"; a number never
  splits from its unit across lines, the "no … near this day" text may wrap. Under the pair, "−7.1 lb trend · −2.0 in
  waist" (first to second, Unicode minus), only for the numbers both photos have, and not when one photo is chosen
  twice. No verdict words, no colour. Hidden photos, same pose only and no share are unchanged.
- **L17b review carry-overs (notes 2 to 6).** Undated steps now say why: the line is already at the goal
  ("…no dates until your weigh-ins catch up."), the goal is over three years out, or too few weigh-ins
  (`goalLine` NONE gains `why`: FEW / AWAY / PAST). The Step size select hides when there are no next steps (goal
  reached or none set). "Next steps" is an h3 under the card's heading; the Reached line gets its own spacing. Tests
  added for goal reached and for the weight metric sheet showing the same steps; WeightSteps001's axe runs include
  best-practice. Note 1 (the goal date shows twice) waits on Gavin.
- **Tests.** `tests/photoNumbers.test.ts` (trend on or before the day only, waist nearest within 7 days and ties,
  missing text, difference only where both); `tests/goalSteps.test.ts` (PAST and FAR wording);
  `tests/browser/PhotoNumbers001.test.tsx` (numbers and difference, axe at 320/360/412; missing numbers with no
  difference and no overflow at 320). Screenshots: `screenshots/GRAYSON-BODY-DATA-001/l17c-photos-360.png`,
  `l17c-photos-missing-360.png`.

L17c follow-up (2026-12-12, branch `claude/grayson-body-data-l17c-fix`, #838's review notes 1 to 4, and the goal date once):

- The photo numbers re-read when YOU / Photos shows again, so a weigh-in or waist logged elsewhere appears without
  changing a photo or reloading.
- A waist tie goes to the earlier day by its date, not by log order, so a back-filled tape can't win it.
- The difference line subtracts the numbers as the captions show them (tenths): 43.0 and 41.3 read "−1.7", and a
  sliver reads "0.0", never "−0.0".
- "weigh-in" no longer splits at its hyphen across caption lines; `l17c-photos-missing-360.png` retaken.
- The goal date shows once (Gavin, 2026-12-12: "feel free to hide it so it doesn't appear twice"): while the next
  steps show, their last line carries it and the separate "Goal … at this pace, about …" line hides. Where there are
  no steps (no step list passed, e.g. YOUR PROGRESS), that line shows as before. L17b's screenshots retaken.
- The difference's tenths round with `toFixed`, as the captions do (a waist stored as 40.05 reads 40.0 in both);
  from this PR's first review.
- Tests: `tests/photoNumbers.test.ts` (out-of-order back-fill tie, caption-matched difference), and
  `tests/browser/PhotoNumbers001.test.tsx` (log a waist from Measurements, come back to Photos, the number shows;
  fails without the fix).

### L17d — height once, and a neck tape site (PROTECTED; Gavin merges)

1. **Height:** one optional field on the nutrition-targets row (`heightInches`, 48 to 96, one decimal), set in
   YOU › Settings › Targets, saved and undone the same way his other Targets changes are, additive so older rows
   and backups stay valid. Validation in `nutritionTargetValidation.ts`; backup and restore round-trip tests.
2. **Neck:** add `NECK` to `MEASUREMENT_SITES`, logged and corrected exactly like the others (same correction chain,
   UNDO, past dates). Waist stays the primary site; neck is optional. YOU / Measurements' hint becomes "Waist first.
   Add your neck on the same day for a body-fat estimate."
3. Old backups without either restore unchanged; a backup with them restores both. The protected historical
   fixtures are not edited.
4. No reading uses height or neck yet in this slice; L17e adds the readings.

L17d build notes (2026-12-12, branch `claude/grayson-train-builder-83144p`, Gavin's go: "build row L17d"):

- **Height.** `NutritionTargets.heightInches?` (`domain/common/types.ts`), validated in
  `nutritionTargetValidation.ts` as 48 to 96 with one decimal at most ("Height takes one decimal at most"); on the
  input schema it is nullable, so blank clears it, like the water target. `updateNutritionTargets` carries it through
  every other save. YOU › Settings › Targets has "Height (inches)" under Goal weight, opens filled, and SAVE shows
  "· height 70.5 in" in the summary with the usual UNDO (`saveNutritionTargets` puts the whole row back). A stored row
  with a height outside the range fails the read check like any other bad field, so the defaults show. No Dexie
  version: the row is one stored object and the field is not indexed.
- **Neck.** `NECK` is the last entry of `MEASUREMENT_SITES`, so the event validation, the site picker, the latest
  measurements, history, CORRECT, the History removal and its put-back, Review's measurement summaries and the
  monthly review take it as they take the other optional sites. Waist stays first and the default. The hint reads
  "Waist first. Add your neck on the same day for a body-fat estimate. Use the date you measured." The latest
  measurements grid now has an odd tile after waist, so the last tile spans the row (no empty cell).
- **Nothing reads them yet.** No ratio, estimate or line; L17e adds the readings.
- **Backups.** dexie-export-import carries both as they are: a backup with them restores both, and one without them
  restores unchanged (the row and events compare equal). The protected fixtures are not edited.
- **One existing test changed its example.** `tests/integration/measurements.test.ts` used `NECK` as its made-up
  "bad site"; it now uses `THIGH`, still refused, with a comment.
- **Tests.** `tests/integration/bodyDataHeightNeck.test.ts` (height default, save, carry-through, clear, bounds and
  decimals, bad stored row, UNDO with and without an earlier height; neck validation, past date, correction chain with
  the original kept, stale correction refused, future date refused, removal and put-back; backup with both and
  without either). `tests/browser/BodyDataHeightNeck.test.tsx` (neck logged and corrected from YOU / Measurements at
  320, 360 and 412 with axe and no overflow; height save, summary and UNDO; opens filled, a second decimal refused
  with nothing written, blank clears). Screenshots: `screenshots/GRAYSON-BODY-DATA-001/l17d-measurements-neck-360.png`,
  `l17d-targets-height-360.png`.

### L17e — waist-to-height, body-fat estimate and the steady lean-mass line (FEATURE, read only)

1. **Waist-to-height** on YOU / Measurements under the waist row: "Waist-to-height 0.52" and a small neutral line of
   its history. No cutoff line, no "healthy" range. Needs height; without it: "Add your height in YOU › Settings ›
   Targets to see waist-to-height."
2. **Body-fat estimate** from a day with both waist and neck: the US Navy circumference formula's men's form
   (Hodgdon and Beckett, 1984; public), in inches:
   `86.010 × log10(waist − neck) − 70.041 × log10(height) + 36.76`. A unit test pins it against worked values.
3. **Steady lean-mass line** on YOU / Weight, beside the weight trend (a second small chart, same neutral ink):
   body-fat estimates smoothed with the same elapsed-time method and Smoothing setting as trend weight, and lean
   mass = that day's trend weight × (1 − smoothed body fat). Readout: "Lean mass about 148 lb (estimate) · body fat
   about 27% (estimate)". It shows after 3 waist-and-neck days spread over at least 14 days; before that,
   "Lean-mass line shows after 3 waist-and-neck tapes over 2 weeks."
4. **Says why:** "How is this worked out?" gives the formula, that it uses his own tape and height, and that tape
   estimates can be off by about 3 to 4 points, so the line's direction matters more than its number.
5. Exclusions: no lean-mass warning, no hook into the block review or Delta's advice yet (a later item needing his
   OK), and no change to targets, protein or calories.

**L17e build notes (2026-12-13, FEATURE, Builder merges).**

- **One pure module.** `src/application/tapeEstimates.ts` holds the ratio, the formula, the tape days and the line;
  no database, no Engine change, no new event, no stored field. The screens read tapes with `getMeasurements()` and
  height from the targets row.
- **Tape days.** A date counts when it has both a waist and a neck tape; when either was taped twice that day, the
  later logged one counts (corrections already resolve to the effective value). A day whose formula gives nothing
  (neck not smaller than waist, or a result outside 0 to 100) does not count toward the floor.
- **Smoothing.** Body-fat estimates are smoothed on elapsed days with the weight trend's own alpha (the Smoothing
  window on YOU / Weight), so a gap of g days moves the line by 1 − (1 − alpha)^g. Lean mass is the trend weight of
  the tape day, or of the last weigh-in up to 7 days before it (never after), times 1 − smoothed body fat. A tape
  day with no trend weight that close is skipped; when none has one, the card says "Lean-mass line shows once your
  weight trend reaches your tape days."
- **Where it sits.** Inside the weight card on YOU / Weight, under the trend chart and above the trend settings, in
  the same neutral ink. Its chart is at least 4 lb tall so a sub-pound wobble reads flat. Without height:
  "Add your height in YOU › Settings › Targets to see the lean-mass line." The sparse state adds "N of 3 so far."
  The chart-less weight copies (Progress, Review) do not show it. Tapes are read again when PROGRESS closes, so a
  tape logged in Measurements shows on return.
- **Waist-to-height** sits in the waist tile on YOU / Measurements: "Waist-to-height 0.57" and, from two waist dates,
  a small grey line. No cutoff, range or verdict words.
- **Tests.** `tests/tapeEstimates.test.ts` (ratio and series; the formula pinned to four worked values and its null
  cases; tape-day pairing; the 3-day and 14-day floor; elapsed-day smoothing worked by hand; a slower Smoothing
  moving less; the 7-day look-back; no height; no trend; the readout). `tests/browser/BodyDataLeanMass.test.tsx`
  (the line, readout and disclosure at 320, 360 and 412 with axe and no overflow; empty, sparse and no-height states;
  no line on the chart-less card; waist-to-height and its line at 320, 360 and 412; no height then one waist; the
  full app reading tapes and height onto YOU / Weight). Screenshots: `l17e-lean-mass-360.png`,
  `l17e-lean-mass-empty-360.png`, `l17e-lean-mass-sparse-360.png`, `l17e-lean-mass-no-height-360.png`,
  `l17e-waist-height-360.png`, `l17e-waist-height-no-height-360.png`. The stray `day-targets-320.png` that an older
  test wrote into this folder is removed.
- **Follow-up (L17e review nits, 2026-12-13).** With three or more tape days spread over less than two weeks, the
  waiting line adds "3 so far, 9 days apart; the line needs 14." in place of "3 of 3 so far." "Show trend: Off"
  hides only the weight trend's chart and line: the lean-mass line stays, since it is its own read (it uses the trend
  weights, not the drawn trend). The date helpers come from `weightTrend.ts` (one copy). New tests: a weigh-in only
  after a tape day gives that day no point (never after), and a tape logged while PROGRESS is open shows on YOU /
  Weight once PROGRESS closes. `MoreScreen` and `Dictate001` write screenshots only when the shots folder is their
  own, so they no longer land in this folder or in `work-boundary-001`.

## Acceptance evidence

- Unit tests for each pure read: the % rate and amber test (faster, equal, slower, gaining, no pace); step dates
  matching `projectGoalDate` for the last step; caption lookups with and without a nearby weigh-in or waist; the
  ratio; the formula; lean-mass smoothing and its show floor.
- L17d: schema, validation and backup round-trip tests; correcting and voiding a neck tape; height save and UNDO;
  an old backup restores unchanged.
- Phone-width screenshots with synthetic data for each changed screen, including the empty and sparse states named
  above and amber versus plain on L17a.
- Fresh-context review at each PR's exact head; green CI. FEATURE slices follow the owner merge delegation; L17d
  waits for Gavin.

## REUSE / OWN / BUILD FROM SCRATCH

- **REUSE:** `weeklyRate` and the guardrail's rolling rate, `smoothWeights`, `projectGoalDate` and
  `describeMilestone`, the existing photo comparison, the measurement correction chain, Targets save and UNDO, the
  US Navy circumference formula (public). Product patterns from Libra (percent change), MacroFactor (waist-to-height,
  before and after), Happy Scale (milestone dates) and openScale (tape body fat); openScale is GPL-3.0, so its code
  is not copied, only the public formula it also uses.
- **OWN:** mapping to his saved pace and goal, his tape days, the amber rule, the wording, where each line sits.
- **BUILD FROM SCRATCH:** none.

## Out of scope

Scale body-fat imports, sharing or exporting photos, range scores, a women's-form formula (needs a hip tape), any
change to calories, protein, the block review or Delta, and any change to the existing milestone or goal-date
wording.
