# GRAYSON-FLAKES-005: catch the two remaining CI flakes in the act

- **Authorization:** Gavin, 2026-12-12: **"Do FLAKES-005"**, offered as: the MealRoundTrip focus race, the MetricPage002
  weight sheet sometimes not opening (master went red after #836), and similar CI flakes.
- **Lane: ROUTINE (tests only).** Gavin merges, after an independent exact-head review and green CI.
- **Starting commit:** `origin/master` `d4264bac`. **Builder:** Claude Code. **Branch:** `claude/grayson-flakes-005`.

## What failed, and how often
Every red or re-run CI job from 2026-12-05 to 12-12 was read. Most failures were already fixed by FLAKES-002, FLAKES-004
and L17b's two race fixes. Two remain:

| Test | Seen | What CI showed |
|---|---|---|
| `MealRoundTrip.test.tsx`, the reopen-recovery focus tests (both the delayed and the held-read case, operator didn't move focus) | 6 times (#837, #832's checks, three PRs on 12-09, one master run) | After reopening the meal tools during a recovery read, focus ended on **New meal name** instead of the saved meal's **LOG**. |
| `MetricPage002.test.tsx`, "TODAY's WEIGHT opens WEIGHT…" | once (master after #836) | The Weight tile was tapped after TODAY settled; the WEIGHT sheet never opened, and no other sheet was open. |

## Why this PR doesn't change the app yet
Neither could be made to fail reliably here:
- MealRoundTrip failed once in about a hundred local runs with the CPU held busy.
- MetricPage002 passed 40 out of 40.

Reading the code gives candidates but no proof:
- **MealRoundTrip:** BODY's shortcut landing keeps any focus already inside the meal tools as "the operator's choice", so whatever put focus on New meal name first wins.
- **MetricPage002:** the tap may land during a layout change, or TODAY may drop the open.

An app change on a guess could hide the real cause or break the focus rule the tests protect. So this PR makes the next CI failure say exactly what happened.

## Change
- `tests/browser/helpers/raceTrace.ts` records each focus move (with the app code that made it), each tap (what it hit,
  where), and each sheet opening or closing. `trace.check(assertion)` attaches the trace to that assertion's failure
  only; a passing test discards it.
- MealRoundTrip's two reopen-recovery focus tests and MetricPage002's WEIGHT tap check their flaky assertion through it.
- Checked by breaking MetricPage002 on purpose (tapping Water): the failure read
  `click span "32oz"… focus button "CLOSE" from src/ui/components/LogSheet.tsx… open dialog "HYDRATION"`.

## Found on this PR's own CI: taps before TODAY settled
This PR's first CI run failed `Garmin004.test.tsx` the same way MetricPage002 did: a TODAY tile was tapped and its sheet
(STEPS) never opened. Garmin004 tapped straight after render, before `todaySettled()`, which breaks FLAKES-003 rule 3:
TONIGHT'S ENERGY arrives after the first paint and moves the page under the tap.
- Garmin004's five tests now wait for `todaySettled()` before their first tap, and the STEPS open is traced too.
- A sweep found nine more files that tap TODAY's tiles, Comms or CHECK IN straight after render. Each now waits too:
  CaveFile, ConnectedHealth, FoodSources001, NavPaths, OwnerGo001, SheetsFoundation001, SuitPace, SuitSystemsS8 and
  UnusualForYou (two tests).
- Header controls (Ask Alfred, Search, the nav bar) don't move with TODAY's content and are left as they are.
- The ten files pass locally: 56 tests.

## Rules (CI-FLAKE-001, still in force)
No skips, no `.only`, no assertion loosened or deleted, no timeout or retry raised. Every assertion is unchanged.

## Next
When either test next fails on CI, its log names the code that moved focus or what the tap hit; fix that race in a
follow-up with a test that holds that order.
