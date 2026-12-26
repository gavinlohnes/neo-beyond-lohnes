# TRAIN items left after Dec 29: short briefs

- **Authorization:** the TRAIN audit (2026-12-25, `grayson/train-audit-2026-12-25.md`) and Gavin's 2026-12-25 20:41Z
  **"Build and grow Beyond as much as you can and merge everything"**. **Timing:** no training-engine change before the
  Dec 28 dry run (coordinator, 2026-12-26), so each item here waits until after Dec 29.
- **Why they wait:** every item below either changes `src/engine/**` (outside F1's files) or needs a pick from Gavin.
  F1 built the audit's no-pick, no-engine items: the finer groups for Arms and Legs (#1046), plus the earlier
  weekly sets, rep records, gym equipment, photo and "Go easy on" lines (row 11).
- **Checked first:** "change all remaining sets in one tap" was closed with no build on 2026-12-14 (`suggestedInputFor`
  already carries the weight to later sets; build order row 8). The TRAIN one-app research file named in the request
  isn't in the repo; the build order's gap ranks from it are done or closed.
- **This doc is docs only.** Each build is its own PR under DEV-FLOW-002.

## 1. Best set and best session volume as records (engine, no pick)

- **Today:** `engine/personalRecords.ts` knows HEAVIEST, REPS and TIME. A lift's page shows session volume but never
  calls it a record (`trainHistoryQueries.ts`).
- **Build:** add `VOLUME_SET` (weight × reps beats every earlier working set of that lift) and `VOLUME_SESSION` (the
  session's working-set volume for that lift beats every earlier session). They show on the lift page's records and in
  RECORDS, in words ("Best set volume: 160 × 12"). No new alert or toast mid-workout.
- **Lane:** PROTECTED (`src/engine/**`, PR rule). Size S. Builder F1 after Dec 29, on Gavin's word for the engine file.
- **Risk:** records already shown keep their kind. Tests cover ties (a tie is not a record), warm-ups, drop sets and
  free-text substitutes, the same as HEAVIEST.

## 2. Weighted bodyweight moves (engine, and a pick)

- **Today:** a dip or pull-up with a belt logs as plain weight, so its records mix added load with nothing.
- **Pick for Gavin:** does he do weighted dips or pull-ups? If not, skip it, like assisted chin-ups (#958 draft).
- **Build if yes:** an exercise kind "bodyweight plus load", where the weight box reads "Added lb" and records and the
  chart count added load. It shares the new exercise field with the assisted draft, so build both from one brief.
- **Lane:** PROTECTED (new exercise field, PR rule, progression engine). Size M.

## 3. Max effort check-in (a pick)

- **Today:** standard tests (`StandardTestSheet.tsx`) and EST. MAX from his logs, with no set time to re-test.
- **Pick for Gavin:** should the last week of each block offer one standard test (a. yes, offered on that week's day
  line; b. no, EST. MAX from logs is enough)? My pick is b, because his logs already re-estimate each lift and a cut is a
  poor time for max tests.
- **Build if a:** one quiet line on the block's last week that opens the existing test sheet. No plan change.
- **Lane:** FEATURE if it only opens the sheet; PROTECTED if it changes the plan. Size S.

## 4. Strong or Hevy CSV import (a pick)

- **Pick for Gavin:** does he have old workouts in Strong or Hevy he wants in BEYOND? If not, skip it.
- **Build if yes:** a one-time import that reads the CSV, shows a count by month and lift before anything is saved,
  and writes past workouts through the past-workout command (so records and charts see them). Undo removes the whole
  import.
- **Lane:** PROTECTED (writes history; touches records). Size M.

## 5. Home-screen widget (native, and a pick)

- **Today:** lock-screen set control exists; there is no home-screen widget.
- **Pick for Gavin:** which one widget, if any (a. this week's workouts done; b. next workout and its time window;
  c. none)?
- **Build if a or b:** an Android widget in the Health Bridge app that reads one small summary BEYOND hands it. It needs
  a Health Bridge release and his phone check.
- **Lane:** PROTECTED (native app, release). Size M.

## Not building

- **Per-muscle recovery %:** a freshness score conflicts with BEYOND's "no readiness scores" doctrine. "Last trained"
  days and weekly sets already show the facts without a score.
- **Warm-ups for machines and dumbbells:** excluded by the audit; his gym is machines and the barbell helper was skipped.
- **Mixed units:** lb only; not needed.
