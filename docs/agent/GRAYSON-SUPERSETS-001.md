# GRAYSON-SUPERSETS-001 — the partner exercise comes up by itself, and an exercise can move mid-workout

- **Authorization:** Gavin, 2026-12-13, in his main chat: **"We can actually start feature implementation now. I want
  to use this time wisely"**, then, on the feature lanes, **"Yes, set it up"**. Row 4 of the feature lanes in
  [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md) asks for this brief first. Supersets are his APPS-PICKS-003 pick 18
  (2026-11-07), stored today as `supersetWithNext` but shown only as a line of text. His standing rule: **"I should be
  able to edit and tweak or correct everything in this app."** Merging this brief approves the defaults below.
- **Lanes, two PRs:**
  - **A, supersets come up by themselves: FEATURE.** Display and focus only, in `src/ui/screens/train/**`. No new
    event, field, table or Dexie version. It uses the stored `supersetWithNext`.
  - **B, move an exercise: PROTECTED.** A new kind of today-only change, `MOVE`, in the existing `WORKOUT_PLAN_CHANGED`
    event (`src/domain/workout/workoutChanges.ts` and its payload check). No new table, no Dexie version.
  - Each gets an independent exact-head review, green CI, 360 px screenshots and a phone check. Gavin merges.
- **Starting commit:** `origin/master` with this brief merged. Re-fetch before starting.
- **Builder:** F1, the TRAIN feature lane (a Claude Duet thread). Branches `claude/grayson-supersets-a` and
  `claude/grayson-supersets-b`. **Reviewer:** a fresh-context reviewer.

## Objective and benefit
Today a superset is a note. In the routine editor he can tick **Superset with next** (`RoutineEditor.tsx`). In the live
workout that only prints "Superset: then Seated row, back to back" (`TrainScreen.tsx`, SUPERSET-001), and nothing else
changes: after a set of the first exercise, the rest timer starts and the same exercise stays on screen. He has to
skip the rest and tap through the exercise list to reach the partner, every round.

He also can't move an exercise. He can jump to any exercise from the list, but the list, the Next peek and the next
set the rest alert names stay in the plan's order. So when the leg press is taken, everything still points him at it.

After this:
- **A:** in a superset, logging a set brings up the partner's next set by itself, with no rest between them. The rest
  starts after the round. The Next peek and the rest alert say what really comes next.
- **B:** in the exercise list, **DO NEXT** and **DO LAST** move an exercise in today's workout. The Next peek, the
  list and the rest alert follow his new order. At the end, the existing "You changed this workout." line offers to
  keep the order.

**Benchmark (Hevy Help, read 2026-12-13):** Hevy's Smart Superset Scrolling "automatically scrolls to the next exercise
of a superset when you mark a set as complete", and after the last exercise of the round "it scrolls back up to the
bench press" ([What are Supersets?](https://help.hevyapp.com/hc/en-us/articles/35650286563095)). For a circuit, Hevy says
to "Set a rest timer after the final exercise to mark the end of one full circuit"
([Circuits, Intervals and Supersets](https://help.hevyapp.com/hc/en-us/articles/36954623739415)). **What we copy:** the
partner comes up by itself, and the rest comes after the round. **What we add:** it's on without a setting, because he
ticked Superset with next himself; and the rest alert on his locked phone names the right next set. **What we keep
out:** dragging exercises around mid-set (two buttons do it in one tap at 360 px with a sweaty thumb), and supersets
made in the live workout (the routine editor already does it, and a live one would need a new stored change).

## Recommended defaults (approved when Gavin merges this brief)

### A. Supersets come up by themselves (FEATURE)
1. **A group:** an exercise with `supersetWithNext` and the one after it. Two linked in a row make a group of three (a
   circuit). The last exercise of a workout never links (the editor already prevents it).
2. **After a working set** of an exercise in a group, the next exercise in the group that still has sets left comes up
   by itself, at its next set, and no rest starts. After the set that ends a round (the last exercise in the group
   that still had a set left this round), the rest starts with that exercise's rest, and the group's first exercise
   with sets left comes up.
3. **Uneven sets:** when one exercise in the group has run out of sets, the others carry on with normal rest after
   each set, as if on their own.
4. **Warm-ups and drop sets** don't move him: a warm-up of the first exercise keeps him on it, and a drop set stays on
   its exercise, as today.
5. **He can still go anywhere.** A jump to another exercise works as today. When he comes back, the group picks up at
   the next set due.
6. **On screen:** the cue line becomes "Superset · then Seated row" on the first and "Superset · back to Bench press"
   on the last. The Next peek names the partner during a round ("Next: Seated row · set 2"). The rest alert's line
   ("set 2 of 3, 135 for 10") names the set that comes up after the rest, which is the first exercise's next set.
7. **REDUCED and RECOVERY** keep their own exercises. A group cut in half by REDUCED is two single exercises.
8. **Tap bar:** zero taps to reach the partner, against two today (EXERCISES, then the partner).

### B. Move an exercise in today's workout (PROTECTED)
1. **Where:** in the exercise list the Next peek opens. Each exercise with no sets done shows **DO NEXT** (it moves to
   right after the exercise he's on) and **DO LAST** (it moves to the end). One tap each. An exercise with sets done,
   and the one he's on, show neither.
2. **Superset groups move together.** Moving any exercise in a group moves the whole group. An exercise can't land
   inside a group: DO NEXT after the first exercise of a group places it after the group.
3. **What's recorded:** one `WORKOUT_PLAN_CHANGED` event with a new change kind,
   `{ kind: "MOVE", exerciseId, afterExerciseId }` (`afterExerciseId` null for first), under the session's lived day
   (USER), as ADD, SWAP and REMOVE are. `projectWorkoutPlan` applies it to today's order only; the routine changes only
   on KEEP FOR NEXT TIME, as today. An id that's no longer in today's plan is ignored.
4. **UNDO:** "Moved Leg press to the end." shows UNDO for 8 seconds, like the other fixes. UNDO writes the opposite
   move. Moving it back by hand works too.
5. **Everything follows the new order:** the list, the Next peek, which exercise comes up when one is finished, the rest
   alert's next set, and the lock screen.
6. **At the end:** a move counts as a change, so "You changed this workout." shows. **KEEP FOR NEXT TIME** saves the
   order he did them in, as the existing rule does (done in the order done, then the ones not done).
7. **Backups and readers:** older app versions and backups without MOVE read unchanged. A backup round-trips a MOVE.
   History's copy names it ("Moved Leg press to the end.").
8. **Tap bar:** EXERCISES, then DO LAST: 2 taps.

## Everything is his to change
Which exercises are paired (Superset with next in the routine editor, as today), every move with UNDO, and KEEP FOR
NEXT TIME or JUST TODAY at the end.

## Design principles check (Vision, Nov 24)
- **One tap for the usual:** the partner needs no tap; a move is one. **Asks nothing:** no new setting and no question.
  **Calm:** the cue line he already sees says what comes next. **Always says why:** "Superset" on the line that moved
  him.

## Scope
- **A:** `TrainScreen.tsx` (where focus goes after a set, when the rest starts, `restNextSet` and the Next peek in
  group order), `GymMode.tsx` (the cue and peek lines), a pure helper beside them for the group and the next set due,
  and tests.
- **B:** `src/domain/workout/workoutChanges.ts` (MOVE in `projectWorkoutPlan`), the payload check in
  `src/application/workoutChanges.ts`, a `moveExerciseInSession` command, the exercise list in `TrainScreen.tsx`,
  `historyCopy.ts` (one line), and tests.
- **Tests (A):** a two-exercise group alternates with no rest inside a round and the rest after it; a group of three;
  uneven sets; a warm-up stays put; a jump away and back; the rest alert names the first exercise's next set; REDUCED
  splits a group; 360 px screenshots and axe on the live workout.
- **Tests (B):** DO NEXT and DO LAST; a group moves together; nothing lands inside a group; UNDO; the Next peek, the
  rest alert and the lock screen follow the new order; KEEP FOR NEXT TIME saves the done order; an unknown id is
  ignored; a native backup round-trip; an older backup without MOVE reads unchanged; 360 px screenshots and axe on the
  list.

## Excluded
Making or breaking a superset during a live workout. Dragging to reorder. A separate rest time for inside a round (it's
always none). Anything in the Health Bridge build (the rest alert's line already comes from the app). Built-in
workouts gaining supersets.

## Acceptance (phone checks)
- **A:** in the routine editor, tick Superset with next on bench press (2 taps), start that workout, log a bench set:
  the seated row comes up with no rest; log it: the rest starts, then bench is back.
- **B:** in a workout, open EXERCISES and tap DO LAST on an exercise: it's at the end of the list and the Next peek
  names the one after the current exercise.

## Decision record
- On without a setting: he already chose the pair in the routine editor, so the app follows his choice.
- No rest inside a round, because back to back is what a superset is; the rest after the round is the exercise's own.
- Two buttons, not drag: one tap, works at 360 px, and keeps the list readable.
- MOVE is today only, like every other live change, so one busy gym night doesn't rewrite the routine.

## Stop and ask Gavin if
- A superset should get its own rest time inside a round (some people want 15 to 30 seconds to walk between stations).
- Moving needs anything beyond the one new change kind (a new event type, table or Dexie version).
- The rest alert needs a new Health Bridge build to name the partner.
