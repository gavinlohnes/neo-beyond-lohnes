# TRAIN items left after Dec 29: short briefs

- **Authorization:** the TRAIN audit (2026-12-25, `grayson/train-audit-2026-12-25.md`) and Gavin's 2026-12-25 20:41Z
  **"Build and grow Beyond as much as you can and merge everything"**. **Timing:** no training-engine change before the
  Dec 28 dry run (coordinator, 2026-12-26), so each item here waits until after Dec 29.
- **Why they wait:** each item below either changes `src/engine/**` (outside F1's files) or needs a pick from Gavin.
  F1 built the audit's no-pick, no-engine items: the finer groups for Arms and Legs (#1046, in review), plus the earlier
  weekly sets, rep records, gym equipment and "Go easy on" lines (row 11).
- **Checked first:** "change all remaining sets in one tap" was closed with no build on 2026-12-14 (`suggestedInputFor`
  already carries the weight to later sets; build order row 8). The TRAIN one-app research file named in the request
  isn't in the repo; of the build order's gap ranks from it, rank 3 (workout cards) is done, rank 6 is closed, and rank 2, the
  watch-app test (row 12), stays open on Gavin's phone and computer.
- **This doc is docs only.** Each build is its own PR under DEV-FLOW-002.

## 1. Best set and best session volume as records (engine, no pick)

- **Today:** `src/engine/personalRecords.ts` knows HEAVIEST, REPS and TIME. Volume shows as a workout total (the
  history line and the finish card), on the recap for lifts done this time and last, and per lift over 28 days in
  REVIEW's "Am I getting stronger?" (`engine/strengthReview.ts`). It is never a record. A lift's page shows its sets, EST. MAX and best at each rep count.
- **Build:** add `VOLUME_SET` (weight × reps beats every earlier working set of that lift) and `VOLUME_SESSION` (the
  session's working-set volume for that lift beats every earlier session). They show on the lift page's records and in
  RECORDS, in words ("Best set volume: 160 × 12"). No new alert or toast mid-workout.
- **Lane:** PROTECTED (`src/engine/**`, PR rule). Size S. Builder F1 after Dec 29, on Gavin's word for the engine file.
- **Risk:** records already shown keep their kind. Tests cover ties (a tie is not a record), warm-ups, drop sets and
  free-text substitutes, the same as HEAVIEST.

## 2. Max effort check-in (engine, and a pick)

- **Today:** each lift's EST. MAX comes from his logged sets, with no set time to re-test a lift. The standard tests
  (`StandardTestSheet.tsx`) are sit-ups, sit-and-reach and the 1.5-mile run, not lift tests.
- **Pick for Gavin:** should the last week of each block offer one heavy check set on a main lift (a. yes, one top set
  of 3 to 5 reps on that week's day; b. no, EST. MAX from logs is enough)? My pick is b, because his logs already
  re-estimate each lift every session and a cut is a poor time for heavy check sets.
- **Build if a:** the block's last week adds one marked top set to a main lift; its result feeds EST. MAX like any set.
- **Lane:** PROTECTED (changes the plan the engine builds). Size S to M.

## 3. Strong or Hevy CSV import (a pick)

- **Pick for Gavin:** does he have old workouts in Strong or Hevy he wants in BEYOND? If not, skip it.
- **Build if yes:** a one-time import that reads the CSV, shows a count by month and lift before anything is saved,
  and writes past workouts so records and charts see them. The past-workout command can't take them as it stands: it
  needs a day BEYOND already has, at most 30 days back, and no drop sets. So the import needs its own write path (or a
  widened command) that tags every session with one import id, so one undo removes the whole import.
- **Lane:** PROTECTED (writes history; touches records). Size M to L; the builder sizes it after reading the command.

## 4. Home-screen widget (native, and a pick)

- **Today:** lock-screen set control exists, and Health Bridge has one home-screen widget (`BriefWidget`) with the
  brief and the next key moment (shift, eating window, caffeine, tasks). There is no training widget.
- **Pick for Gavin:** which one widget, if any (a. this week's workouts done; b. next workout and its time window;
  c. none)?
- **Build if a or b:** add the training line to `BriefWidget`, or a second widget if he wants it separate (part of
  the pick), reading one small summary BEYOND hands it. It needs
  a Health Bridge release and his phone check.
- **Lane:** PROTECTED (native app, release). Size M.

## Not building

- **Per-muscle recovery %:** a freshness score conflicts with BEYOND's "no readiness scores" doctrine. "Last trained"
  days and weekly sets already show the facts without a score.
- **Weighted bodyweight moves:** added load on a dip or pull-up already logs as weight, and heavier already counts as
  better, so records are right today (assisted draft #958, section 2.5). Only assisted moves need new handling, and
  that draft is skipped for now.
- **Warm-ups for machines and dumbbells:** excluded by the audit, because row 11's plate and warm-up helper (item 4)
  was skipped.
- **Mixed units:** lb only; not needed.
