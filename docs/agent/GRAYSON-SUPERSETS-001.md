# GRAYSON-SUPERSETS-001 — the partner exercise comes up by itself, and an exercise can move mid-workout

- **Authorization:** Gavin, 2026-12-13, in his main chat: **"We can actually start feature implementation now. I want
  to use this time wisely"**, then, on the feature lanes, **"Yes, set it up"**. Row 4 of the feature lanes in
  [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md) asks for this brief first. Supersets are his APPS-PICKS-003 pick 18
  (2026-11-07), stored today as `supersetWithNext` but shown only as a line of text. His standing rule: **"I should be
  able to edit and tweak or correct everything in this app."** Merging this brief approves the defaults below.
- **Lanes, three PRs, in this order:**
  - **K, KEEP keeps a superset whole: PROTECTED**, small and first. What KEEP FOR NEXT TIME saves changes (B.6's sentences
    marked (PR K), in `routineToKeep`), so A never makes a pair he didn't from a saved routine.
  - **A, supersets come up by themselves: FEATURE.** Display and focus only, in `src/ui/screens/train/**`, plus at
    most a read-only query. No new event, field, table or Dexie version. It uses the stored `supersetWithNext`.
  - **B, move an exercise: PROTECTED.** A new kind of today-only change, `MOVE`, in the existing `WORKOUT_PLAN_CHANGED`
    event (`src/domain/workout/workoutChanges.ts` and its payload check). No new table, no Dexie version.
  - Each gets an independent exact-head review, green CI, 360 px screenshots and a phone check. Gavin merges.
- **Reuse / own / build from scratch:** REUSE `supersetWithNext`, `WORKOUT_PLAN_CHANGED`, `projectWorkoutPlan`,
  `routineToKeep` and KEEP FOR NEXT TIME, `useUndoWindow` and `FIX_UNDO_MS`, `restNextSet`, `startRest` and `skipRest`.
  OWN the group helper, KEEP's group rule and the MOVE change. BUILD FROM SCRATCH: none.
- **Starting commit:** `origin/master` with this brief merged. Re-fetch before starting.
- **Builder:** F1, the TRAIN feature lane (a Claude Duet thread). Branches `claude/grayson-supersets-k`,
  `claude/grayson-supersets-a` and `claude/grayson-supersets-b`. **Reviewer:** a fresh-context reviewer. **Active PRs:**
  pending.

## Objective and benefit
Today a superset is a note. In the routine editor he can tick **Superset with next** (`RoutineEditor.tsx`). In the live
workout that only prints "Superset: then Seated row, back to back" (`TrainScreen.tsx`, SUPERSET-001), and nothing else
changes: after a set of the first exercise, the rest timer starts and the same exercise stays on screen. He has to
skip the rest and tap through the exercise list to reach the partner, every round.

He also can't move an exercise. He can jump to any exercise from the list, but the list, the Next peek and the next
set the rest alert names stay in the plan's order. So when the leg press is taken, everything still points him at it.

After this:
- **K:** KEEP FOR NEXT TIME never saves a superset pair he didn't make, so a skipped partner can't pair the next
  exercise by mistake.
- **A:** in a superset, logging a set brings up the partner's next set by itself, with a 30 second rest to get to it
  (Gavin's pick, Dec 13). The exercise's own rest starts after the round. The Next peek and the rest alert say what really comes next.
- **B:** in the exercise list, **DO NEXT** and **DO LAST** move an exercise in today's workout. The Next peek, the
  list and the rest alert follow his new order. At the end, the existing "You changed this workout." line offers to
  keep the order.

**Benchmark (Hevy Help, read 2026-12-13):** Hevy's Smart Superset Scrolling "automatically scrolls to the next exercise
of a superset when you mark a set as complete", and after the last exercise of the round "it scrolls back up to the
bench press" ([What are Supersets?](https://help.hevyapp.com/hc/en-us/articles/35650286563095)). For a circuit, Hevy says
to "Set a rest timer after the final exercise to mark the end of one full circuit"
([Circuits, Intervals and Supersets](https://help.hevyapp.com/hc/en-us/articles/36954623739415)). **What we copy:** the
partner comes up by itself, and the full rest comes after the round. **What we add:** it's on without a setting, because he
ticked Superset with next himself; and the rest alert on his locked phone names the right next set. **What we keep
out:** dragging exercises around mid-set (two buttons do it in one tap at 360 px with a sweaty thumb), and supersets
made in the live workout (the routine editor already does it, and a live one would need a new stored change).

## Recommended defaults (approved when Gavin merges this brief)

### A. Supersets come up by themselves (FEATURE)
1. **A group:** an exercise with `supersetWithNext` and the one after it. Two linked in a row make a group of three (a
   circuit). The last exercise of a workout never links (the editor already prevents it).
2. **Only pairs the routine made.** A pair counts only when the routine as the workout started has those same two
   exercises next to each other, linked. So on a REDUCED day the exercise the cut leaves at the end is on its own;
   when one of a pair is removed, the other is on its own; and no ADD (or MOVE, in B) pairs exercises the routine
   didn't. A's helper checks this against the routine as the workout started (`routineBase`). A swap's new exercise
   stands in for the one it replaced (a swap keeps the slot's superset, as today), so swapping one of a pair keeps the
   pair: the helper maps a swapped-in exercise back to the routine's through the session's SWAP changes, as
   `routineStillToAsk`'s alias map does, for every SWAP whatever its scope. A swap that keeps the old exercise's done
   sets leaves both in today's plan (the old one at its sets done, then the new one); the helper treats them as one
   slot.
3. **Rounds:** round n is each exercise's set n, whatever order the sets were logged in. **After a working set** of an
   exercise in a group, the next exercise in the group that still has sets left comes up
   by itself, at its next set, and a 30 second rest starts (`SUPERSET_ROUND_REST_SECONDS = 30`, fixed, not a
   setting: Gavin's pick, Dec 13, to get between stations). That rest replaces any rest still running, and the rest
   alert names the partner's set. After the set that ends a round (the last exercise in the
   group that still had a set left this round), the rest starts with that exercise's rest, and the group's first
   exercise with sets left comes up.
4. **Uneven sets:** the exercises with sets left keep going round, with the 30 second rest between them. Once only one has sets left, it carries on
   alone with its own rest after each set.
5. **Warm-ups and drop sets:** a warm-up keeps him on its exercise, with no rest, as today. A drop set is logged on
   its own exercise as today: after the working set the partner is on screen, so he jumps back (EXERCISES, then the
   exercise), logs the drop with no rest as today, and then the partner comes up again with the 30 second rest. A drop on the
   exercise that ends a round skips the round's rest, as a drop skips a running rest today, so the next round starts
   straight away.
6. **He can still go anywhere.** A jump to another exercise works as today. When he comes back, the group picks up at
   the next set due.
7. **On screen:** the cue line becomes "Superset · then Seated row" on every exercise but the group's last, and
   "Superset · back to Bench press" on the last, naming the group's first exercise with sets left (no cue once only one
   exercise in the group has sets left). The Next peek names the partner during a round ("Next: Seated row ·
   set 2"). The rest alert's line ("set 2 of 3, 135 for 10") names the set that comes up after the rest: during the 30
   seconds inside a round, the partner's set; after the round, the group's first exercise with sets left. Once the whole group is done, the Next peek and the rest alert go back to plan order,
   as today.
8. **The lock screen stays as it is in A.** It keeps offering sets in plan order, with a rest after each DONE
   (`lockScreenPlanned`, `application/lockScreenSets.ts`). It follows the group in a later PR, briefed with it.
9. **REDUCED and RECOVERY** keep their own exercises (and item 2 settles a group the cut splits).
10. **Tap bar:** zero taps to reach the partner, against two today (EXERCISES, then the partner).

### B. Move an exercise in today's workout (PROTECTED)
1. **Where:** in the exercise list the Next peek opens. Each exercise with no sets done shows **DO NEXT** (it moves to
   right after the exercise he's on) and **DO LAST** (it moves to the end). One tap each. An exercise with sets done,
   and the one he's on, show neither. For a superset group, DO NEXT and DO LAST show only when no exercise in the group
   has sets done and he isn't on any of them.
2. **Superset groups move together.** Moving any exercise in a group moves the whole group. An exercise can't land
   inside a group: DO NEXT while he's on a group places it after the group.
3. **What's recorded:** one `WORKOUT_PLAN_CHANGED` event with a new change kind,
   `{ kind: "MOVE", exerciseId, afterExerciseId }` (`afterExerciseId` null for first), under the session's lived day
   (USER), as ADD, SWAP and REMOVE are. `projectWorkoutPlan` applies it to today's order only; the routine changes only
   on KEEP FOR NEXT TIME, as today. An id that's no longer in today's plan is ignored. `projectWorkoutPlan` also keeps
   the flags honest for today: it drops a flag from today's base that the cut left on the last exercise, and a REMOVE
   clears the flag of the exercise before the one removed.
4. **UNDO:** "Moved Leg press to the end." shows UNDO for 8 seconds, like the app's other 8-second UNDOs (ADD, SWAP
   and REMOVE have none today). UNDO writes the opposite
   move. Moving it back by hand works too.
5. **Everything follows the new order:** the list, the Next peek, which exercise comes up when one is finished, the rest
   alert's next set, and the lock screen (`lockScreenPlanned` is built from today's exercises, so it follows for free).
6. **At the end:** when the order he did them in differs from the routine (as a jump already does today), "You changed
   this workout." shows, and KEEP FOR NEXT TIME saves that order (done in the order done, then the ones not done, in
   the routine's order). A move he didn't follow asks nothing. `routineStillToAsk` handles MOVE (today it reads every
   kind but ADD and REMOVE as a SWAP). **(PR K)** What KEEP saves keeps each superset group together, in the routine's
   group order, placed where its first done exercise falls, so no pair the routine didn't have is saved; a flag whose
   partner left the routine drops; a swapped pair still saves as a pair. Today `routineToKeep` can save [A, C, D, B]
   from [A, B, C, D] with A and B paired (B not done), which pairs A with C.
7. **Backups and readers:** backups without MOVE read unchanged, and a backup round-trips a MOVE. History's copy names
   it ("Moved Leg press to the end."). An older app shown a MOVE (a newer backup restored on an older build) would
   label it "Removed from today's workout" in History; that's accepted, since it's today-only and changes no sets.
8. **Tap bar:** EXERCISES, then DO LAST: 2 taps.

## Everything is his to change
Which exercises are paired (Superset with next in the routine editor, as today), every move with UNDO, and KEEP FOR
NEXT TIME or JUST TODAY at the end.

## Design principles check (Vision, Nov 24)
- **One tap for the usual:** the partner needs no tap; a move is one. **Asks nothing:** no new setting and no question.
  **Calm:** the cue line he already sees says what comes next. **Always says why:** "Superset" on the line that moved
  him.

## Scope
- **K:** `routineToKeep` in `src/domain/workout/workoutChanges.ts`, and tests: a group partly done, or done around a
  jump, saves no new pair; a group partly done with nothing else changed asks nothing; a flag whose partner was
  removed drops; a group done whole keeps its pair; a swapped pair still saves as a pair.
- **A:** `TrainScreen.tsx` (where focus goes after a set, when the rest starts and ends, `restNextSet`, and the cue
  and Next peek strings it builds, `context` and `nextLabel`; `GymMode.tsx` only shows them), a pure helper beside
  them for the group, checked against the routine as the workout started (read through the existing workout-plan reads
  in `src/application/workoutChanges.ts`, or a new read-only query there; no write), and the next set due, and tests.
- **B:** `src/domain/workout/workoutChanges.ts` (MOVE and the flag tidying in `projectWorkoutPlan`, and MOVE in
  `routineStillToAsk`), the payload check `workoutPlanChangedPayloadSchema` in
  `src/persistence/workoutTemplateValidation.ts`, a `moveExerciseInSession` command in `src/application/workoutChanges.ts`,
  the exercise list in `TrainScreen.tsx`, `historyCopy.ts` (one line), and tests.
- **Tests (A):** a two-exercise group alternates with a 30 second rest inside a round and the exercise's own rest
  after it; a set inside a round replaces a running rest, and its alert names the partner; a group of three, including 4/4/3 sets; a warm-up stays put; a drop set
  after a jump back; a jump away and back; the rest alert names the group's first exercise with sets left; REDUCED
  leaves the cut's last exercise on its own; swapping one of a pair (with and without sets kept) keeps the pair; an ADD after it doesn't pair; removing one of a pair leaves the other on
  its own; the lock screen unchanged; 360 px screenshots and axe on the live workout.
- **Tests (B):** DO NEXT and DO LAST; a group moves together; a group with sets done can't move; nothing lands inside a
  group; a MOVE on a REDUCED day pairs nothing new; UNDO; a move he didn't follow asks nothing at the end; the Next peek, the
  rest alert and the lock screen follow the new order; KEEP FOR NEXT TIME saves the done order; an unknown id is
  ignored; a native backup round-trip; an older backup without MOVE reads unchanged; 360 px screenshots and axe on the
  list.

## Excluded
Making or breaking a superset during a live workout. Supersets on the lock screen (a later PR). Dragging to reorder. A setting for the rest inside a round (it's
always 30 seconds). Anything in the Health Bridge build (the rest alert's line already comes from the app). Built-in
workouts gaining supersets.

## Acceptance (phone checks)
- **K:** in a workout with a superset (bench press then seated row), skip the seated row and do the rest in order: no
  "You changed this workout." line. In another, skip the seated row and do the two exercises after it in the other
  order: KEEP FOR NEXT TIME, then the routine editor shows bench press still paired with the seated row, and no new
  Superset with next.
- **A:** in the routine editor, tick Superset with next on bench press (2 taps), start that workout, log a bench set:
  the seated row comes up with a 30 second rest; log it: the seated row's own rest starts, then bench is back.
- **B:** in a workout, open EXERCISES and tap DO LAST on an exercise: it's at the end of the list and the Next peek
  names the one after the current exercise.

## Decision record
- On without a setting: he already chose the pair in the routine editor, so the app follows his choice.
- 30 seconds inside a round (Gavin's pick, Dec 13): enough to get between stations, short enough to keep it a superset.
  The rest after the round is the exercise's own.
- Two buttons, not drag: one tap, works at 360 px, and keeps the list readable.
- MOVE is today only, like every other live change, so one busy gym night doesn't rewrite the routine.

## Stop and ask Gavin if
- Moving needs anything beyond the one new change kind (a new event type, table or Dexie version).
- The rest alert needs a new Health Bridge build to name the partner.
