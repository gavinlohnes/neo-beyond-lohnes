# GRAYSON-GOAL-RANGE-001: an optional low end for the goal weight

- **Status:** locked (Gavin, 2026-12-28, main chat, on the suggestion to add a low end so weekly review v2's goal bar can
  show his range: **"What ever you think is best for me"**).
- **Lane:** FEATURE. One optional, additive field on the `nutritionTargets` row (`goalWeightLowLbs`). No Dexie version,
  no index, no event; older rows and backups without it still parse and read as a single goal (the same path as
  `waterTargetOz` and `heightInches`).

## Decision
- `goalWeightLbs` stays the goal and is the high end. `goalWeightLowLbs` is optional, 50–1000 lb, always under the goal;
  a low end with no goal, or at or above it, is refused in plain words and nothing is saved.
- MORE › TARGETS gets one optional box, "Goal range, low end (lb)". Blank clears it; the existing targets UNDO covers it.
- WEEK IN REVIEW's GOAL row shows the range ("GOAL · 165–170 LB"), a quiet grey span on the band bar, and how many of the
  week's weigh-ins sat inside it beside how many were above the goal. Plain counts: no "on track", no score.
- Nothing else reads the low end yet: projections, the next-steps line and Weekly's calorie proposal keep using the goal.

## Leverage gate
- **REUSE:** the targets row and its optional-field pattern (L17d height, C4.6 water), the targets form and UNDO.
- **OWN:** the range rule (low under goal) and the GOAL row's in-range count.
- **BUILD FROM SCRATCH:** none.
