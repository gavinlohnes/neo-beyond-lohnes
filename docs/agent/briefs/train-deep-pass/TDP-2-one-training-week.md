# TDP-2: one training week (runs and cardio in WEEK PLAN)

- **Authorization:** as the deep pass (Gavin, 2026-12-28 04:47Z); approved: Gavin, 2026-12-28 05:02Z (23:02 CT Dec 27), main chat: **"Queue all four"**.
- **Build go:** Gavin, 2026-12-28, starting the TRAIN builder. What was settled while building is in
  [TDP-2-ONE-TRAINING-WEEK](../../../decisions/TDP-2-ONE-TRAINING-WEEK.md).
- **Lane:** PROTECTED (the stored week plan gains run days).
- **Starting commit:** latest `origin/master` after TDP-1 merges.
- **Builder:** TRAIN's builder. Branch `claude/tdp-2-one-training-week`.
- **Files:** `src/application/weekPlan.ts`, `src/ui/screens/train/WeekPlan.tsx`, `weekPlan.css`,
  `src/application/runningQueries.ts` (new functions only), tests. Check `weekPlan.ts` is still TRAIN's in the build
  order before starting; if another lane imports it, add functions, don't change existing ones (rule S3).
  Not touched: `src/application/weekPlannerCommands.ts` (that's the tasks week, not TRAIN).

## Today
- WEEK PLAN (GRAYSON-WEEK-PLAN-001) lays routines A/B/C on his Week A and Week B with JUST THIS DAY, EVERY WEEK A (B),
  MOVE TO and UNDO. Runs have only `runsPerWeek` and `weekStartsOn`; they aren't placed on days.

## Build
1. Each day can hold a lift, a run (next plan run), a cardio session (TDP-3, once merged), stretch, or rest; a day may
   hold a lift and a run.
2. First time: BEYOND lays the runs on days off from lifting where it can, never on the night before a shift's first
   day if he marked it (reuse `trainWindow`), and shows it to look at before USE THIS WEEK.
3. Same controls as today for every kind: change, move, every Week A/B, UNDO.
4. One calm line when legs and the interval run land on the same day or back to back: "Legs and intervals back to back.
   Keep it, or move the run?" No warning colour beyond amber, no score.
5. TRAIN's next-workout card reads the planned day (lift or run), so START opens the right one.

## Excluded
No calendar writes (Delta to Google Calendar is 1.1), no auto moves without his tap, nothing on TODAY (the Night Loop
reads it later through existing queries).

## Done when
A week shows lifts and runs together on Week A and Week B; moving a run and UNDO work; START follows the plan; old weeks
unchanged. Screenshots at 360 px: first-time preview, a Week A with two runs, the back-to-back line.
REUSE: WEEK PLAN, train window, running queries. OWN: day kinds, back-to-back line.
