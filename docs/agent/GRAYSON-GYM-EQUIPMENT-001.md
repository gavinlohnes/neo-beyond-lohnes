# GRAYSON-GYM-EQUIPMENT-001: SWAP's suggestions leave out equipment his gym doesn't have

- **Authorization:** Gavin, 2026-12-14, main chat: **"Let's focus strictly on improving, expanding and deepening the Train
  // work out capabilities."** Feature lanes row 11, item 7's audit (`/mnt/project-files/grayson/train-audit-2026-12-25.md`,
  third recommendation, after Fitbod's gym profile; the audit's ranking, not Gavin's pick). 2026-12-25 10:38Z, main chat: **"Merge with out me. The goal is progressing and
  using all of our usage up … I want all of it used up while making a ton of progress and improvements"**, so F1
  merges after green CI and a fresh exact-head PASS.
- **Lane:** this brief is docs only. **The build is FEATURE:** a view setting kept on this phone only, like the body
  map's chips (`beyond.bodyMap.v1`), so it is **not** in backups (the audit: FEATURE if kept a view setting, PROTECTED
  if a saved gym profile carried in backups). No command, event, table, Dexie version or backup change. Putting it in
  backups later is Gavin's call, as a PROTECTED change.
- **Builder:** F1. Branch `claude/grayson-gym-equipment-001`. **Reviewer:** a fresh-context reviewer, exact head.
- **Files:**
  - TRAIN's own: `application/workoutChanges.ts` (the two ranking calls, `getSwapSuggestions` and
    `getRoutineSwapOptions`, not `swapCandidates`, which also names one-off routines and muscle groups), a new
    `application/gymEquipment.ts`, `ui/screens/train/WorkoutChanges.tsx` (the SWAP sheet), CSS at the end of
    `trainFoundation.css`, and tests.

## 1. What he has today (checked in code)

- SWAP during a workout suggests three moves for the same muscle group, ranked by the equipment he has used in the
  last 60 days (`rankSwapSuggestions`). The block review's swap uses the same candidates.
- The library holds 13 barbell lifts and a kettlebell and an ab wheel move. His gym is mostly machines, cables and
  dumbbells, so SWAP can offer a barbell lift he can't do there.

## 2. Recommended defaults

1. **Where:** the SWAP sheet gains one line under its suggestions: **"Not at my gym: none · CHANGE"**. CHANGE opens one
   chip per kind of equipment in the library besides bodyweight: Barbell, Dumbbell, Machine, Cable, Kettlebell and
   Ab Wheel. Each is pressed or not, and the setting saves on a tap.
2. **What it does:** a library move that uses equipment he marked is left out of SWAP's suggestions and the block
   review's same-muscle swap. His own exercises are never left out, since he made them. SEARCH still finds everything.
3. **Default:** nothing is marked, so every list is exactly today's.
4. **On this phone:** the setting is kept in `beyond.gymEquipment.v1`, on this phone only, like the body map's chips.
5. **Why not the body map's chips:** those choose what the body map shows ("only machines"); this marks what his gym
   lacks. The two mean different things, so one doesn't drive the other.

## 3. Acceptance

- Unit tests:
  - with nothing marked, the suggestions are identical;
  - marking Barbell drops library barbell moves but keeps his own barbell exercise;
  - a bad stored value reads as none;
  - a one-off routine's name and a lift's muscle group are unchanged when Barbell is marked.
- A browser test at 360 px: SWAP › CHANGE › Barbell, then the suggestions refresh with no barbell move; nothing is
  clipped, axe is clean, and the text is 16 px.
- 360 px screenshot with synthetic data.
- Phone check: TRAIN › START, then the exercise's ⋯ › SWAP › CHANGE (four taps after START).

## 4. Out of scope

A Smith machine kind (the library has no Smith machine moves yet), filtering ADD EXERCISE's full list, and the HOME twin.

## 5. Leverage gate

**REUSE:** the SWAP sheet, the ranker and the body map's on-phone view-setting pattern.
**NEW:** one small preference and one line. Active PR: pending.
