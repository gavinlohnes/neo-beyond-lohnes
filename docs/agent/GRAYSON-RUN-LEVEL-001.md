# GRAYSON-RUN-LEVEL-001 — start the 9-week run plan at your level, and step back a week in one tap

- **Authorization:** Gavin, 2026-12-02 21:48 CT, asked which of the weekly scout's four training ideas to brief:
  **"All four"**. This is idea 3, "Start the 9-week run plan at your level (Runna)", an add-on to Backlog B1 (built as
  TRAIN-RUN-001, #666). His standing rule: **"I should be able to edit and tweak or correct everything in this app."**
  Merging this brief approves the defaults below.
- **Lane: FEATURE.** No new event, table, Dexie version, Engine, TODAY or Health Bridge change. Moving his place uses
  the existing `setRunningPosition` (`RUNNING_PLAN_POSITION_SET`, reason `JUMP`) and `undoRunningAdvance`-style UNDO.
  If a new event or reason is needed, stop and ask (it becomes PROTECTED). Independent exact-head review, green CI; the
  Builder may merge under DEV-FLOW-002's owner merge delegation.
- **Starting commit:** `origin/master` `79b99b84` or later. Re-fetch before starting.
- **Builder:** Claude Code, "Project GRAYSON TRAIN builder". Branch `claude/grayson-run-level-001`.
  **Reviewer:** a fresh-context reviewer.
- **Order:** **L13** in [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md) ("Training block additions"), after L8.

## Objective and benefit
The run plan starts every new runner at Week 1, Run 1 (`projectRunningPosition`). He can already jump to any run with
**MAKE NEXT**, but it's inside the plan list (`RunningPlanEditor.tsx`) and nothing tells him where to start. Week 1 is
eight one-minute runs; if he can already run ten minutes, that's three weeks of runs that are too easy. And when a week
is too hard, a partial run just says "Repeat it when you're ready", with no easy way to step back.

After this, before his first run, the running row asks one question, **"How long can you run without stopping right
now?"**, and puts him at the matching week, with UNDO. After two stopped runs in a row in the same week, the finish
card offers **STEP BACK TO WEEK N** in one tap.

**Benchmark (Runna's beginner plans, read by the weekly scout 2026-12-02,
[IT Brief](https://itbrief.news/story/runna-revamps-beginner-plans-with-flexible-guidance)):** a beginner plan that
starts from where the runner is. **What we copy:** a starting point from his level. **What we add:** his Garmin runs
as a hint, and a calm way back a week. **What we keep out:** any rating of him and any fitness test he didn't ask for.

## Reuse / own / build from scratch
- **REUSE:** `setRunningPosition`, `projectRunningPosition`, `getRunningHome` (`application/runningCommands.ts`,
  `runningQueries.ts`); the finish sheet (`RunningFinishSheet` in `RunningSession.tsx`); the plan's weeks
  (`RUNNING_PLAN_FOUNDATION`, `runningPlan.ts`); X5's matched Garmin runs (`useGarminTraining`).
- **OWN:** the answer-to-week table and the step-back offer.
- **BUILD FROM SCRATCH:** none.

## Recommended defaults (approved when Gavin merges this brief)
1. **When it shows:** on the running row and the plan list, only while he has no finished run in the plan and his
   place is still Week 1, Run 1. Once answered, skipped or after any run, it's gone. He can bring it back from the plan
   list's **START AT MY LEVEL** at any time before Week 9.
2. **The question,** one tap: **NOT YET** → Week 1 · **ABOUT 3 MINUTES** → Week 3 · **ABOUT 5 MINUTES** → Week 4 ·
   **ABOUT 20 MINUTES** → Week 5 · **ABOUT 25 MINUTES** → Week 7 · **30 MINUTES** → Week 9. The rule behind it, from the
   plan data: the highest week in which no run asks for a longer non-stop run than his answer, so every run that week is
   one he can do (on the NHS pattern: Week 3's longest is 3 min, Week 4's 5, Week 5's 20, Week 7's 25, Week 9's 30).
   He lands on Run 1 of that week. **NOT SURE** keeps Week 1.
3. **The line after:** "Starting at Week 4, Run 1: runs of 3 and 5 minutes. Too easy or too hard? Change it any time
   in the plan." with **UNDO**.
4. **Garmin hint:** when X5 has Garmin runs in the last 60 days, one muted line under the question: "Your Garmin runs:
   longest 24 min (Nov 28)." Only a hint: Garmin's time includes walking, so it never picks the week for him.
5. **Step back:** when the last two finished runs in the plan were both stopped early (status PARTIAL) in the same week,
   the finish card adds **STEP BACK TO WEEK N** (the week before) beside REPEAT THIS RUN, with UNDO. Not shown in
   Week 1. A stop marked PAIN shows the existing pain line and no step-back offer.
6. **Never:** "failed", "behind", red, or a count of stopped runs.

## Everything is his to change
The answer (UNDO, or START AT MY LEVEL again); his place any time with MAKE NEXT, as now; STEP BACK and its UNDO.

## Design principles check (Vision, Nov 24)
- **One tap for the usual:** one question, once. **Asks nothing** after his first run. **Always says why:** the line
  names the week's run lengths. **Calm:** stepping back is an offer, never automatic.

## Scope
- `domain/workout/runningPlan.ts`: a pure `startWeekForMinutes` from the plan's weeks (so an edited plan still works).
- `application/runningQueries.ts`: whether to ask, and the step-back check. `RunningSession.tsx`,
  `RunningPlanEditor.tsx` (+ css).
- Tests: each answer lands on the right week from the plan data, including after he's edited the plan; NOT SURE keeps
  Week 1; it shows only before any run at Week 1, Run 1, and comes back from START AT MY LEVEL; UNDO returns to Week 1,
  Run 1; the Garmin hint shows only with Garmin runs in 60 days and never moves him; step back shows after two PARTIAL
  runs in the same week, not in Week 1, not after PAIN, and UNDO works; copy holds none of the words under "Never";
  320 px and axe on the running row with the question and on the finish card.

## Excluded
A timed test run. Plans past Week 9 (Backlog gap 8). Pace or distance targets. New events. Health Bridge changes.

## Acceptance
- Phone check (on a scratch copy or before his first run): TRAIN · RUN. Answer ABOUT 5 MINUTES. The row says Week 4,
  Run 1. UNDO puts it back to Week 1, Run 1.

## Decision record
- One question, not a test run, because asking increasingly little beats a new session type.
- Round down to the week he can do, so every run that week is one he can finish.

## Risks
- **A wrong answer:** UNDO, the plan's MAKE NEXT, and the step-back offer all fix it.
