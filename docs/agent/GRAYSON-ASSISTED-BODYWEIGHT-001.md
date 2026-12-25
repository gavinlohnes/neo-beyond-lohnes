# GRAYSON-ASSISTED-BODYWEIGHT-001 — assisted chin-ups and dips count less help as progress

- **Authorization:** TRAIN audit (2026-12-25, `grayson/train-audit-2026-12-25.md`, item 4), the audit's ranking and
  not yet Gavin's pick. Gavin, 2026-12-25 10:38Z: **"Merge with out me. The goal is progressing and using all of our
  usage up since reset is today. I want all of it used up while making a ton of progress and improvements."** That
  covers merging this docs-only brief after a PASS. **The build waits for Gavin's yes (section 3).**
- **Lane:** this brief is docs only. **The build is PROTECTED:** it adds a value to a stored routine field
  (`measure`), changes what counts as a record for those lifts, and changes the progression engine.
- **Builder:** F1, branch `claude/grayson-assisted-bodyweight-001`, starting from fresh `origin/master`.
  **Reviewer:** a fresh-context reviewer, exact head, posted on the PR.
- **Files (TRAIN's own, rule S3):** `domain/workout/types.ts` (`ExerciseMeasure`), `engine/progression.ts`,
  `application/trainHistoryQueries.ts` (records and rep records), `ui/screens/train/RoutineEditor.tsx`,
  `ui/screens/train/trainCopy.ts`, the set row's weight label in `TrainScreen.tsx`, and tests.

## 1. What he has today (checked in code)

- The library has Chin-Up, Chest Dip and Triceps Dip as bodyweight moves. Each set logs one weight, 0 or more
  (`logSet` refuses below 0).
- On an assisted machine, the weight he enters is the help the machine gives. Today a heavier number reads as a
  record and as progress (records, rep records, e1RM, the progression engine), so an easier set looks like a better
  one.
- A routine exercise already has a `measure` field: absent or `"REPS"` counts reps, and `"TIME"` (GRAYSON-SET-TYPES-001)
  counts how long a hold lasted. The routine editor sets it with a "Timed" box.

## 2. Recommended defaults

1. **A third measure, `"ASSISTED"`:** the routine editor's exercise row gets an "Assisted (less help is progress)"
   box beside "Timed". Nothing changes for any exercise until he ticks it.
2. **Logging:** the weight box reads **HELP (LB)** instead of the weight label. Sets are still stored as plain
   weight; only the meaning flips.
3. **Records:** for an assisted lift, the best is the **least** help at a rep count (a lower number wins). e1RM isn't
   shown for it, because it doesn't mean anything here. Rep records use "the least help for this many reps or more".
4. **Advice:** once every working set reaches the top of the rep range, TRAIN suggests **less help** by the exercise's
   step. A miss holds, and deload adds help back. His own progression rule (GRAYSON-PROGRESSION-RULE-001) applies the
   same way. At 0 lb help the advice says "No help left: try it on your own" and stops.
5. **Weighted chin-ups and dips need nothing new:** added weight already counts as heavier = better. The label stays
   the plain weight.
6. **Nothing else moves:** volume, weekly sets per muscle, history and backups read the same stored sets as today.

## 3. Gavin's pick

1. **Build it:** yes or no. If yes, the build is PROTECTED and merges under "Merge with out me" after green CI and a
   fresh exact-head PASS.

## 4. Acceptance

- Engine tests: an assisted lift at the top of the range suggests less help; a miss holds; deload adds help; 0 lb
  help stops; his own rule's step and "two in a row" apply.
- Records tests: a lower help number is the record; a plain lift is unchanged.
- A browser test at 360 px: the routine editor's box, the HELP (LB) label, and the advice line, with no clipping and
  a clean axe run.
- 360 px screenshots with synthetic data only.
- Phone check, three taps: TRAIN › ROUTINES › the routine, then the exercise's box.

## 5. Out of scope

A bodyweight field, total load (bodyweight plus added weight), a new exercise type in the library, and CSV import.

## 6. Leverage gate

**REUSE:** the `measure` field and the "Timed" box pattern, the progression engine's prescription, and the records
queries. **NEW:** one measure value and its inverted comparisons. Active PR: pending.
