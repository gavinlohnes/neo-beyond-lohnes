# GRAYSON-GYM-EQUIPMENT-001: SWAP's suggestions leave out equipment his gym doesn't have

- **Authorization:** Gavin, 2026-12-14, main chat: **"Let's focus strictly on improving, expanding and deepening the Train
  // work out capabilities."** Feature lanes row 11, item 7's audit (`/mnt/project-files/grayson/train-audit-2026-12-25.md`,
  pick 3, after Fitbod's gym profile). 2026-12-25 10:38Z, main chat: **"Merge with out me. The goal is progressing and
  using all of our usage up … I want all of it used up while making a ton of progress and improvements"**, so F1
  merges after green CI and a fresh exact-head PASS.
- **Lane:** this brief is docs only. **The build is FEATURE:** a preference on this phone that travels in backups, like
  `beyond.dropStep.v1`. No command, event, table or Dexie version.
- **Builder:** F1. Branch `claude/grayson-gym-equipment-001`. **Reviewer:** a fresh-context reviewer, exact head.
- **Files:**
  - TRAIN's own: `application/workoutChanges.ts` (`swapCandidates`), a new `application/gymEquipment.ts`,
    `ui/screens/train/WorkoutChanges.tsx` (the SWAP sheet), CSS at the end of `trainFoundation.css`, and tests.
  - `persistence/settingsTransfer.ts` (one allowlist line).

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
4. **It travels:** the setting is kept in `beyond.gymEquipment.v1` and goes in backups.

## 3. Acceptance

- Unit tests:
  - with nothing marked, the suggestions are identical;
  - marking Barbell drops library barbell moves but keeps his own barbell exercise;
  - a bad stored value reads as none;
  - the backup round-trip.
- A browser test at 360 px: SWAP › CHANGE › Barbell, then the suggestions refresh with no barbell move; nothing is
  clipped, axe is clean, and the text is 16 px.
- 360 px screenshot with synthetic data.
- Phone check, three taps: TRAIN › START › SWAP › CHANGE (on the exercise's sheet).

## 4. Out of scope

A Smith machine kind (the library has no Smith machine moves yet), filtering ADD EXERCISE's full list, and the HOME twin.

## 5. Leverage gate

**REUSE:** the SWAP sheet, `swapCandidates` and the preference pattern.
**NEW:** one small preference and one line. Active PR: pending.
