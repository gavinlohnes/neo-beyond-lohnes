# GRAYSON-PLATEAU-001 Part 1

Gavin approved the Part 1 defaults with the brief and moved the strength guardrail into L6a on Nov 30. See [the brief](../agent/GRAYSON-PLATEAU-001.md).

- The trend window defaults to 10 days. Previous Steady and Quicker preferences read as 10 and 5 days. The window and water line travel with the existing backup setting.
- “Doesn't count” appends a mark on the original weigh-in's day. Trend and burn readers omit it. The original entry, its corrections and its mark remain in the backup and History.
- Weekly shows the logging check over seven finished lived days. The guardrail uses completed lift history and the trend over the finished week. Its settings are editable in TARGETS and travel with nutrition targets.
- The strength guardrail amends TARGET-PROPOSAL-001. While the guardrail is visible, Weekly holds the calorie proposal. ACCEPT saves only the pace through the existing target command with UNDO. KEEP LAST WEEK records nothing.

# GRAYSON-PLATEAU-001 Part 2 (L6b)

Built to [the brief](../agent/GRAYSON-PLATEAU-001.md) Part 2 with its defaults (Gavin, 2026-11-30 and 2026-12-07). One pure function decides
(`src/engine/plateau.ts`); `src/application/plateauQueries.ts` gathers the weeks and the Garmin series; the Weekly
check-in's THIS WEEK and Delta's weekly review both read its result.

- **Weeks.** A week is the check-in's own window, the last 7 finished lived days, then the 7 before, and so on. Its change
  is L17a's `sevenDayTrendRate` (the same rate the strength guardrail reads), with the trend window he set.
- **Target change.** pace % × the trend weight at the week's start. The shift allowance takes 3% of today's burn
  estimate (the middle of its range) off the expected burn for each lived day he declared WORK; with no estimate there
  is no allowance. It changes only this rule's target, never the burn readout or the proposal.
- **The run.** Counted from the newest week back. A week with no trend ends it. An older week whose logging check
  failed ends it (its number can't be trusted). The newest week's own logging doesn't end it: a stall with this week's
  logging short opens the data fix, which the brief's order puts first ("with a stall and a failing logging check, only
  the data fix shows"). The logging check is the L6a one with his "Logged days needed".
- **Which fix.** Strength guardrail (any week) → set a pace → nothing unless a stall → data → the calorie group
  (protein under his percent; a resting heart rate hold when the proposal would lower calories; the calorie update when
  the proposal offers a number) → steps → sleep. "Sleep and steps first" moves steps and sleep ahead of the calorie
  group, never ahead of data. The calorie fix "doesn't apply" when the proposal fits, is held at his floor or is waiting.
- **Set a pace** shows where the proposal would have said it waits for a rate (a goal under his weight, a burn estimate,
  no pace): it takes that message's place. With no estimate yet the proposal's own waiting line shows as before. With a
  goal to hold or gain, the stall rule stays out of the way.
- **Resting heart rate.** The finished week's measured lived days (lowest reading each, `restingByPeriod`), median,
  against `usualRange(…, UNUSUAL_SPECS.resting)` over the 28 lived days before the week. Needs his measured-days setting
  (4) and the range's own 14-sample floor. **Shift caveat:** Garmin publishes one resting heart rate a calendar day and
  BEYOND files it in the lived day its time falls in, so a work-night value mixes the end of one shift, his daytime sleep
  and the start of the next. That is why the rule compares a week's median with a 28-day usual (both mixed) and never
  judges one day or splits by day kind. Not corrected for.
- **Steps.** The last 14 lived days against the 28 before, measured days only, 10 or more on each side. The usual
  shown is rounded to 100.
- **Sleep.** Main sleep (3 h or more, the longest starting in each lived day) over the last 14 lived days, with at least
  7 measured nights (my default, no source; fewer nights say nothing).
- **Choices.** ACCEPT (red, the one main action) saves through `saveNutritionTargets` with UNDO; SET MY OWN opens the
  number, prefilled (calories: his floor or more; pace: his slowest to fastest pace in 0.25 steps). KEEP LAST WEEK and
  GOT IT write nothing. Nothing is stored about the choice.
- **Settings.** The Plateau group in TARGETS, stored as optional keys on the existing `plateau` object beside L6a's,
  validated and carried by the backup; a row or backup without them reads as the defaults. RESET PLATEAU puts every L6b
  value back; RESET STRENGTH GUARDRAIL now keeps the L6b values (it used to replace the whole object). The 150 kcal
  weekly step is his "Calorie step cap" (TARGET-PROPOSAL-001 amended, as the brief says); the proposal's STEP note names
  his number. Pace bounds: L6a's "Slowest suggested pace" and a new "Fastest pace" (default 1.0%).
- **Delta.** `reviewContext` adds one PLATEAU CHECK line, read as of the week's last lived day's end, with the state and
  the fix THIS WEEK shows, and says Delta may explain it, never suggest a different fix, a bigger cut, a fast or a
  maintenance week; on the recovery fix it names no cause.
- **Rough weeks** (GRAYSON-COMEBACK-001 section 8). A week with any lived day covered by a rough week never counts as a
  stalled week: an older one ends the run like a week with short logging, and when the newest week is rough THIS WEEK
  reads "A rough week, so it doesn't count toward a stall." with the proposal as usual. Read with `roughWeekDates()`, the
  same reader L6a's guardrail and L8 use.
- **Review notes kept as built.** The ask fixes (data, protein, recovery, steps, sleep) show the stall line above them,
  as the calorie fix does. Delta's fact line names the calorie fix without "below". Protein first also fires when last week's proposal fits (the brief's protein test
  does not depend on a cut). Delta reads the check as of Monday 16:30 after the week; THIS WEEK reads it when Weekly
  opens, so they match on the Monday they matter. The suggested pace is held inside his slowest and fastest pace, and a
  stored row may still hold a slowest pace above the fastest (no cross-field rule, so L6a rows stay valid).
- **Block review `PACE`** (section 9) was built in L8 (`engine/blockReview.ts`); L6b doesn't change it.
- **Follow-ups.** The Part 1 logging line at the top of Weekly still counts 5 of 7 (`weeklyLogging.ts`); with "Logged
  days needed" at 6 or 7 it can read enough while THIS WEEK asks for the short days. The resting, step and sleep periods
  follow each day's start like the rest of the Garmin code, so a day started late can leave 6 measured days, not 7.
  When the proposal waits, "aiming to lose" reads the latest weigh-in while the proposal reads the week's average.
- **Follow-up, not F2's file:** `engine/waterExplainer.ts` still uses its own 6.5 h sleep constant; Part 1 said to use
  Part 2's Sleep floor setting.
