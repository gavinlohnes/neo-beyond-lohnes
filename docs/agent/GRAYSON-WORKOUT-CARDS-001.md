# GRAYSON-WORKOUT-CARDS-001 — every workout as a card, and "I have 25 minutes"

- **Authorization:** Gavin, 2026-12-13, beyond-research: he was offered "Workout library cards: your A, B, C, home,
  stretch and run workouts as cards with time and muscles, plus an 'I have 25 minutes' filter. I'd write its brief
  first." The build order lists it after row 7 (L14) of Feature lanes: **"workout library cards with a '25 minutes'
  filter (needs a brief)"**. 2026-12-13 23:37 CT, main chat: **"Well let's enter sprint mode and get after it"**.
  His standing rule: **"I should be able to edit and tweak or correct everything in this app."** Merging this brief
  approves the defaults below.
- **Lane: FEATURE.** A read-only view of the workouts TRAIN already has, each starting through the start it already
  uses. No domain event, table, Dexie version, Engine rule or navigation change. If the build finds it needs any of
  those, it stops and asks.
- **Starting commit:** latest `origin/master`. Written against `a3b2f25` (after #880). Re-fetch before starting.
- **Builder:** F1, the TRAIN feature lane (a Claude Duet thread). Branch `claude/grayson-workout-cards-001`.
  **Reviewer:** a fresh-context reviewer, exact head, posted on the PR.
- **Files:** TRAIN only (F1's files): a new `src/ui/screens/train/WorkoutCards.tsx` and its CSS, a small pure module
  for the minutes and muscles (`src/domain/workout/workoutCards.ts`), one row in TRAIN's list in `TrainScreen.tsx`,
  and tests. Nothing in TODAY, FUEL, YOU or MORE.

## Objective and benefit
On a work night with a short window, he wants to know which workout fits and start it. Today that takes reading:
checked in code at `a3b2f25`:

- TRAIN's START runs the picked routine. "Or start:" (`TrainStartRow.tsx`) offers HOME, RUN, STRETCH and EMPTY as
  small buttons without their length or muscles.
- A, B, C and his own routines live under PLAN › Routines (an editor, not a chooser). Home workouts, Stretch routines
  and Running plan are three more rows, each its own screen.
- TRAIN already knows each workout's length: `estimateWorkoutMinutes` (`domain/workout/workoutTime.ts`) for strength
  with his rest times, `stretchRoutineSeconds` (`domain/workout/stretchLibrary.ts`) for a stretch, and the running
  plan's next session. It knows each exercise's muscle group through `TEMPLATE_TO_LIBRARY_ID`
  (`domain/workout/exerciseHowTo.ts`) and `EXERCISE_LIBRARY` (`domain/workout/exerciseLibrary.ts`).

After this, one screen shows every workout he has as a card, with about how long it takes, what it works and when he
last did it, and one tap on a time chip shows only what fits.

**Benchmark:** Fitbod's and Apple Fitness+'s workout browse (a card per workout with its length and focus, filtered by
time). **What we copy:** a card with length and focus, and a time filter. **What we keep out:** pictures, trainers,
streaks and anything that ranks him.

## Recommended defaults (approved when Gavin merges this brief)
1. **Where.** A new first row in TRAIN's PLAN list, **Workouts**, with a live detail like "9 workouts". It opens the
   cards with ‹ TRAIN back, like Library. START and "Or start:" stay exactly as they are. Routines stays the place to
   edit.
2. **The cards,** in four groups, each card one tap to read and one tap to start:
   - **GYM:** A, B, C, then his own routines, in his routine order.
   - **HOME:** each routine's home twin that exists ("A at home").
   - **STRETCH:** each stretch routine.
   - **RUN:** the next run in his running plan, if he has one.
3. **What a card says,** in three short lines:
   - the name and **about N min** (strength rounds to 5 minutes, as today; a stretch and a run say their own length);
   - **what it works**, up to three muscle groups in the order of the most sets ("Chest, back, arms"); a stretch says
     "Stretch", a run "Run";
   - **last done**: "Tonight", "Thu" or "Dec 2", or "Not yet". A card done today is marked done; it can still start.
4. **START on each card** starts it through the start that workout already uses: the routine start (with its
   programme context when it's a sequence member), the home twin start, the stretch start, or the running plan's
   START RUN. While a workout is running, the cards still show, and START is off with "A workout is running."
5. **"I have" time chips** above the cards: **Any · 15 · 25 · 40 · 60 min**. A chip shows only workouts that fit in
   that time (about N min ≤ the chip), in the same groups. Nothing fits: "Nothing fits in 15 minutes. The shortest is
   Stretch, about 20 min." The chip resets to Any each time he opens Workouts (a view choice, nothing saved).
6. **His day counts.** A card marks **Suggested** when it's the workout TRAIN's START would run now, so the cards and
   START never disagree. A light week shows a strength card's light-week length.
7. **Calm.** No scores, no "you should", no streaks. Words only from what TRAIN already says.

## Ideas held for later (not in this build; each needs his yes)
- **A shorter version that fits:** a card that doesn't fit the chip offers "Short: 2 sets each, about 25 min", the way
  the light week trims sets.
- **Muscles rested:** with the fresh muscle map (offered 2026-12-13), a card could add "legs rested 3 days".

## Acceptance
- A 360 px screenshot of Workouts with Any, and with 25 min, in the PR.
- Unit tests for the pure module: minutes per card kind, the top three muscle groups by set count, the fit filter and
  the "nothing fits" line.
- A browser test: Workouts opens from TRAIN's list, 25 min hides a 45 min routine, START on a card starts that
  routine through its usual start.
- Phone check, three taps: TRAIN › Workouts › **25 min**. Only workouts that fit show, each with its minutes and
  muscles.
