# GRAYSON-FLAKES-005: catch the two remaining CI flakes in the act

- **Authorization:** Gavin, 2026-12-12: **"Do FLAKES-005"**, offered as: the MealRoundTrip focus race, the MetricPage002
  weight sheet sometimes not opening (master went red after #836), and similar CI flakes.
- **Lane: ROUTINE** (tests, plus one small BODY focus fix found by the trace). Merged as #840 by the Builder under
  Gavin's 2026-12-12 merge delegation, after an independent exact-head PASS and green CI.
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

## Caught: MealRoundTrip's focus race (app fix)
The second CI run (head db77bc86, tests 2/4) hit the MealRoundTrip flake, and the trace named the code:
```
+848ms  focus button "BACK TO MY MEALS" from LogSheet.tsx (the sheet's first-control RAF)
+1208ms focus input#new-meal-name from tick (BodyScreen.tsx, the shortcut landing)
now: focus on input#new-meal-name; expected the saved meal's LOG
```
BODY's landing tick waits while `busyRef` is set, then focuses the first *enabled* control in the meal anchor.
`setBusy(false)` clears `busyRef` at once, but LOG keeps `disabled={busy}` until React commits. A tick that fires in
that gap skips the still-disabled LOG and lands on the name field, which is never disabled.
- Fix: `busyShownRef` follows the committed `busy || foodSearchBusy` (a layout effect), and the tick also waits on it.
  So the landing only runs once the DOM shows the controls enabled.
- Local check: the two reopen-recovery tests, 25 runs each (100 tests) under 4 busy CPU loops, all pass. The 19 BODY,
  meal and shortcut browser files pass: 166 tests.
- Trace helper review notes 1 and 2 (#840): a failed `check()` now stops its own listeners, and dialogs named by
  `aria-labelledby` print their name.

MetricPage002's WEIGHT sheet stays traced; it has not failed again since.

## Rules (CI-FLAKE-001, still in force)
No skips, no `.only`, no assertion loosened or deleted, no timeout or retry raised. Every assertion is unchanged.

## Next
When MetricPage002 next fails on CI, its log names what the tap hit; fix that race in a follow-up. The traces stay
in place on MealRoundTrip too, so if its focus test ever fails again the log shows whether this was the only race.
