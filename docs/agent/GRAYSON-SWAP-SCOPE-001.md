# GRAYSON-SWAP-SCOPE-001 — swap an exercise for today only, or from now on, at the moment he swaps

- **Authorization:** Gavin, 2026-12-02 21:48 CT, asked which of the weekly scout's four training ideas to brief:
  **"All four"**. This is idea 2, "Swap for today or from now on (Hevy)". His standing rule: **"I should be able to edit
  and tweak or correct everything in this app."** Merging this brief approves the defaults below.
- **Lane: FEATURE.** No new event, table, Dexie version, Engine or TODAY change. "Today only" is the existing
  `WORKOUT_PLAN_CHANGED` swap; "From now on" saves through ROUTINE-EDIT-001's existing routine command with its UNDO.
  If the builder finds either needs a new event or a change to the routine command, stop and ask (it becomes PROTECTED).
  Independent exact-head review, green CI; the Builder may merge under DEV-FLOW-002's owner merge delegation.
- **Starting commit:** `origin/master` `79b99b84` or later. Re-fetch before starting.
- **Builder:** Claude Code, "Project GRAYSON TRAIN builder". Branch `claude/grayson-swap-scope-001`.
  **Reviewer:** a fresh-context reviewer.
- **Order:** **L11** in [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md) ("Training block additions"), after L9a.

## Objective and benefit
The leg press is broken this week, or he finds a chest move he likes better. Today (WORKOUT-CHANGES-001, #735) SWAP
works mid-workout, but every change waits for one question on the end card, **KEEP FOR NEXT TIME** or **JUST TODAY**,
and that one answer covers every change in the workout. So he can't keep one swap and drop another, and the choice
comes after he has stopped thinking about it.

After this, the SWAP sheet asks right there, in one tap: **Today only** (already selected) or **From now on**. From now
on updates the routine at once, with UNDO. The end card only asks about the changes he hasn't already decided.

**Benchmark (Hevy, read by the weekly scout 2026-12-02):** replacing an exercise offers a choice to replace it in the
workout only or in the routine too ([Hevy community update, July](https://www.hevyapp.com/community-updates/july-26/)).
**What we copy:** the choice at the swap. **What we add:** his three same-muscle suggestions with last numbers (already
built), and "also in B?" when the exercise is in more than one of his routines. **What we keep out:** anything saved
without his tap.

## Reuse / own / build from scratch
- **REUSE:** `swapExerciseInSession`, `getSwapSuggestions`, `routineToKeep`, `keepWorkoutChanges`
  (`application/workoutChanges.ts`); ROUTINE-EDIT-001's routine command and UNDO; `SwapSheet` and `KeepChangesLine`
  (`ui/screens/train/WorkoutChanges.tsx`); History copy (`historyCopy.ts`).
- **OWN:** the per-swap choice, the "also in" check, and which changes the end card still asks about.
- **BUILD FROM SCRATCH:** none.

## Recommended defaults (approved when Gavin merges this brief)
1. **On the SWAP sheet,** after he picks a move (a suggestion, SEARCH or free text), one row with two choices:
   **TODAY ONLY** (selected) and **FROM NOW ON**, then the swap happens. Free text is today only (it has no library id
   to save into a routine), and the row says so in one line.
2. **FROM NOW ON** swaps the exercise in this routine at once through the routine command, in the same slot, keeping
   that slot's sets and rest, with a one-line **UNDO** under the exercise ("Saved to Workout A. UNDO"). The programme
   stays in step, as KEEP does today.
3. **Also in another routine:** when the swapped-out exercise is in another of his routines (A, B, C, custom or a home
   twin), the row adds one line, "Also in Workout B." with **JUST A** (default) and **A AND B**. Never more than that.
4. **The end card** asks only about changes not already decided. A swap he chose TODAY ONLY counts as decided too: the
   end card doesn't ask about it. When every change was decided at the swap, the end card shows nothing for changes.
   Adds, removals and order still ask once at the end, as today.
5. **History** marks a swap "(today only)" or "(saved to Workout A)".
6. **Block review tie:** a FROM NOW ON swap mid-block is a routine change; L8's block review compares the old lift up
   to the swap and the new one from its first session. If L8 has already merged, check it does this; if not, leave
   a note for L8's builder in the PR.
7. **Tap count:** a swap that sticks is 3 taps (SWAP, a suggestion, FROM NOW ON). A today-only swap stays 2.

## Everything is his to change
The choice at each swap; UNDO on FROM NOW ON in the workout and in the routine editor's own UNDO afterwards; the
routine itself in ROUTINE-EDIT-001's editor.

## Design principles check (Vision, Nov 24)
- **One tap for the usual:** today only is pre-selected. **Asks nothing extra:** the end card asks less than today.
- **Always says why:** each suggestion keeps its muscle and last numbers. **Yours to change:** UNDO everywhere.

## Scope
- `application/workoutChanges.ts`: a `scope` on the swap, the save through the routine command, the "also in" read,
  and the end card's undecided-changes read. `ui/screens/train/WorkoutChanges.tsx` + css; `historyCopy.ts`.
- Tests: TODAY ONLY leaves the routine as it was; FROM NOW ON saves through the routine command in the same slot with
  sets and rest kept, and UNDO restores it; "Also in B" shows only when the exercise is in another routine, JUST A
  changes A only, A AND B changes both, one UNDO puts both back; free text is today only; the end card skips decided
  swaps and still asks about adds, removals and order; History marks both kinds; REDUCED takes the saved swap; Gym
  mode and lock-screen sets still work; 320 px and axe on the SWAP sheet and the end card.

## Excluded
A swap for a set number of days (a rough week, L12, covers sore or hurt areas). Swapping before START. A new event.
TODAY, Engine, Dexie or Health Bridge changes.

## Acceptance
- Phone check: in Workout A, SWAP the leg press, pick a suggestion, tap FROM NOW ON. "Saved to Workout A." shows.
  Finish: the end card doesn't ask about it. Open Workout A in the routine editor: the new move is in the leg press's
  slot. UNDO it there.

## Decision record
- The choice moves to the swap, because that's when he knows why he's swapping.
- Today only stays the default, because a broken machine is more common than a permanent change.

## Stop and ask Gavin if
- A FROM NOW ON swap would remove an exercise a standards test or the current block's emphasis counts on.

## Risks
- **Two ways to keep a change:** the end card must never ask about a swap already decided; tested.
