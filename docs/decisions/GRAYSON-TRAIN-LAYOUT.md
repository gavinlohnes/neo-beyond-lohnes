# GRAYSON-TRAIN-LAYOUT — TRAIN in three clean moments (owner go, 2026-11-28; built 2026-11-29)

Gavin, 2026-11-28 20:58 CT: TRAIN "feels messy and overly complicated. Not like a professionally designed experience."
21:01 CT: "Ya, I think you should guide tonights work flow." Merging the [brief](../agent/GRAYSON-TRAIN-LAYOUT-001.md)
(#766) approved its defaults. Gavin, 2026-11-29: build row X6 as **one PR** (the brief planned two), keep the one-tap
row (HOME, RUN, STRETCH, EMPTY) under START, nothing deleted, tabs unchanged.

**Amends** TRAIN-HOME-001 (the command bar shrinks to one line: the date and day context; the purpose line goes) and
GYM-001 (Gym Mode is no longer opt-in: it is the workout). Neither is a Protected lock. Nothing stored, no event, no
Dexie version, no Engine or recommendation change, no new colour token; the four tabs and their labels are unchanged.

## As built

- **Before a workout:** A · B · C as one control (the sequence in its order, or his routines in their saved order),
  the block line, the routine title and "N exercises · N sets ›" (a tap unfolds the list in place), one red START
  (its accessible name keeps what it starts: "START NEXT · B", "START WORKOUT"), "Or start:" HOME · RUN · STRETCH ·
  EMPTY (neutral, one tap each), the check-in line. Below a hairline, one list: **PLAN** (Routines, with MY PROGRAMME
  inside; This week; Variant and why; Planned work; Draft my 3-day plan; Preview calibration; Running plan; Stretch
  routines), **LOOK BACK** (History, with TRAINING SUMMARY folded in; Records; Progress), **LEARN** (Library).
- **HOME** starts the picked routine's home twin: a selected sequence member with a valid link starts
  with its linked programme context. A routine with an independent twin starts that twin. When a twin is missing or
  its link needs review, HOME opens the setup panel.
  **STRETCH** starts the routine that fits the hour, else opens the stretch routines. **RUN** is RunningPanel's own
  start; the plan editor, live run and finish sheet are RunningPanel's as before.
- **During:** Gym Mode, full screen, screen kept awake. Routine and "Exercise 2 of 6", a thin progress line, EXIT
  (to TRAIN's list; RESUME WORKOUT comes back). The name, "Set 2 of 3 · 8–12 reps", "Last time 135 × 10", Delta's
  line, weight and reps prefilled from the existing suggestion, one red DONE SET (handleLogSet). Logged sets are rows;
  a tap opens the fix sheet. The rest ring, with −15, +15, SKIP REST, the buzz switch and the lock-screen switch.
  PAIN OR SOMETHING WRONG in quiet amber. A Next peek pinned at the bottom opens the exercise list by tap or swipe up
  (every exercise, jump, ADD EXERCISE, FINISH: COMPLETE and PARTIAL held, STOP). The ⋯ sheet holds HOW TO, NOTE,
  LAST TIME, BEST, HISTORY, progression, set type and reps left, SKIP SET, ADD DROP, SWAP, substitution and FIND BY
  MUSCLE, and Delta's reasons. When every set is logged, COMPLETE (held) takes DONE SET's place and the red.
- **After:** one end card: "Workout B done · 52 min" (or "saved, partial"), WHAT WENT UP (records and next-time
  increases; "Same as last time. That counts." when nothing went up; on the first saved session of that routine and
  variant, "Nothing earlier to compare with yet. Next time compares with this one.", polish audit R3, 2026-12-13), one Delta line with the rest behind "More from
  Delta", Next up, KEEP CHANGES and SAVE AS ROUTINE when they apply, one row of feel tags, DONE and ASK ALFRED. Exercises,
  sets, minutes, volume, other next-time changes and the recap sit behind Details. Garmin's heart rate and calories
  show, marked GARMIN, only when X5 has already matched a Garmin workout.
- **Library:** search first, muscle chips (and the body map) under it, the explainer behind "?". One list across his
  exercises, the reference list and the open set, tagged MINE, LIBRARY or OPEN. A row opens one sheet: HOW TO, NOTE,
  ADD TO MY EXERCISES or EDIT (copy) or ARCHIVE, HIDE, Timed, and ADD TO ROUTINE (the routine editor's own ADD and
  SAVE). MORE's entry opens the same screen.

## Builder choices inside the defaults (each his to change in one line)

- Routine logs are quiet: the one-tap UNDO after every set and SAME AS LAST TIME are gone. DONE SET with the prefilled
  numbers is the same one tap, and a logged row opens the fix sheet, where remove and its 8 s Undo live (Nov 24 rule).
- Delta's WHY? stays inside Delta's own line; the ⋯ sheet also lists the reasons.
- A timed exercise keeps its own red START / DONE; DONE SET (log typed seconds) is neutral there, so there is one red.
- The rest ring sits under the logged sets; the Next peek stays pinned so DONE SET and the list are always reachable.
