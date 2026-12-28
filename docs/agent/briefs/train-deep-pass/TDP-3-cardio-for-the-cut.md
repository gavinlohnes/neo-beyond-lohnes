# TDP-3: cardio for the cut (planned sessions with cues)

- **Authorization:** as the deep pass (Gavin, 2026-12-28 04:47Z); approved: Gavin, 2026-12-28 05:02Z (23:02 CT Dec 27), main chat: **"Queue all four"**. Serves his cut while lifts hold.
- **Build go:** Gavin, 2026-12-28, starting the TRAIN builder. Built as PROTECTED (a new session kind). What was settled is in
  [TDP-3-CARDIO-FOR-THE-CUT](../../../decisions/TDP-3-CARDIO-FOR-THE-CUT.md).
- **Lane:** FEATURE if sessions are stored with the existing running session record unchanged (a session with its own
  segments and a label); PROTECTED if a new session kind, table field or event is needed. Builder decides after reading
  `runningSessionValidation.ts` and says which in the PR.
- **Starting commit:** latest `origin/master`, after TDP-1 merges.
- **Builder:** TRAIN's builder. Branch `claude/tdp-3-cardio`. After TDP-1 (shares the run files).
- **Files:** `src/domain/workout/` (a new `cardioSessions.ts`), `src/ui/screens/train/WorkoutCards.tsx`,
  `src/domain/workout/workoutCards.ts`, `RunningSession.tsx` (label only), `trainCopy.ts`, tests.

## Today
- Garmin cardio imports afterwards with heart rate. Nothing plans a cardio session in BEYOND; workout cards cover lifts,
  HOME, stretch and runs.

## Build
1. Five editable starter sessions, each a set of timed parts on the run engine: incline walk, bike steady, bike
   intervals, stair climber, rower intervals. 20-40 min. Names, parts and times all editable, with reset.
2. They show as workout cards with "about N min" and the time chips, START red like every start button.
3. Cues: the same voice/buzz settings as runs ("Buzz only" works); each part's own words (his own cue words win, as TDP-1 step 3 says), kinds RUN/WALK reused so
   Health Bridge needs no change.
4. A Garmin cardio activity at the same time links to the session, as runs do.
5. Weekly line on TRAIN's week bar: "Cardio: 2 sessions · 55 min". No target, no score.

## Excluded
No calorie burn claims from BEYOND (Garmin's number shows as Garmin's), no heart-rate zones, no new Bridge code.

## Done when
He starts "Incline walk" from Workouts, hears or feels each part change locked, finishes, sees it in History; editing
and reset work. Screenshots: cards with cardio, a live cardio part, the edit sheet.
REUSE: run engine, cues, workout cards, Garmin link. OWN: cardio starter sessions.
