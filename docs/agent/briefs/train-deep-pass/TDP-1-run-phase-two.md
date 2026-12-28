# TDP-1: the run plan keeps going after week 9 (the 1.5-mile phase)

- **Authorization:** Gavin, 2026-12-28 04:47Z, approving "a TRAIN deep pass"; approved:
  Gavin, 2026-12-28 05:02Z (23:02 CT Dec 27), main chat: **"Queue all four"**. GRAYSON-TRAIN-RUN-001 left this open: "The 1.5-mile phase comes next. No invented 1.5-mile content;
  that is B4 and the SPECIFIC phase, each needing its own go."
- **Build go:** Gavin, 2026-12-28, starting the TRAIN builder: "Build the TRAIN deep pass from the briefs". What was
  settled while building is in [TDP-1-RUN-PHASE-TWO](../../../decisions/TDP-1-RUN-PHASE-TWO.md).
- **Lane:** PROTECTED (adds plan content and a stored phase to `runningPlan`, links the standards target). Builder merges
  after green CI and a fresh exact-head PASS while his "Merge with out me" stands.
- **Starting commit:** latest `origin/master`; written against `a3d2f1f`.
- **Builder:** TRAIN's builder. Branch `claude/tdp-1-run-phase-two`.
- **Files (TRAIN's):** `src/domain/workout/runningPlan.ts`, `src/application/runningQueries.ts`,
  `src/application/runningCommands.ts`, `src/persistence/runningSessionValidation.ts`,
  `src/ui/screens/train/RunningSession.tsx`, `RunningPlanEditor.tsx`, `RunningLevel.tsx`, `trainCopy.ts`, tests.
  Read only: `src/domain/workout/standardTests.ts`, `src/domain/health/workoutImport.ts`.

## Today (code at a3d2f1f)
- `RunningPhase = "FOUNDATION" | "SPECIFIC"`; only FOUNDATION has weeks (9, run/walk to 30 min). After week 9 run 3 the
  card says foundation is done and nothing follows.
- Segment kinds: WARMUP, RUN, WALK, COOLDOWN. Garmin runs import with distance, pace and heart rate and can count as a
  plan run (`countGarminRun`). The standards panel stores his own 1.5-mile target (`RUN_1_5_MILE`, seconds).

## Build
1. **Phase two content:** an 8-week SPECIFIC phase, 2-3 runs a week (his `runsPerWeek`): one easy run that grows by
   about 10% a week, one interval run (e.g. 400 m-equivalent fast/slow repeats by time), one optional steady run. Week 4
   and week 8 are lighter. Cite the source the builder bases it on in the PR (a public, reputable 1.5-mile or 5K
   progression); no invented sports science.
2. **Pace from his own runs:** when a Garmin run is linked, the interval run's fast part shows "about m:ss a mile",
   worked out from his 1.5-mile target if set, otherwise from his recent Garmin pace. Words only, no score. If neither
   exists, time-only cues as today.
3. **New segment words, same kinds:** fast and easy parts keep kind RUN with their own cue text ("Fast for 90 seconds",
   "Easy jog"), so Health Bridge needs no change. **His own cue words win:** where he has set his own words for a cue kind (`prefs.words[kind]`, `runCueText`), they replace a part's own words, as today; a part's own words only fill in where he set none (planning lead's decision, 2026-12-28). A stored per-part words field makes this PROTECTED, as the lane line says.
4. **Week 9 end card:** "Foundation done" gains START PHASE TWO, with UNDO. He can also stay on foundation or pick his
   start week (reuse RUN-LEVEL's one question).
5. **Every week editable** in the plan editor, with reset to the default, as foundation is now.
6. **A 1.5-mile check at week 8:** the last run is a timed 1.5 miles that offers to save into the standards panel (his
   tap, never automatic).

## Excluded
No race plans, no VO2 max, no Garmin Coach push, no new Bridge kinds, no Engine change, nothing on TODAY.

## Done when
A seeded user at week 9 run 3 sees START PHASE TWO; phase two runs play with cues locked; a linked Garmin run shows pace
words; UNDO restores foundation; old run history is unchanged (snapshot rule). Screenshots: end card, a phase-two
interval run live, the plan editor's phase two.
REUSE: running plan, cues, editor, RUN-LEVEL question. OWN: phase-two weeks, pace words. BUILD FROM SCRATCH: none.
