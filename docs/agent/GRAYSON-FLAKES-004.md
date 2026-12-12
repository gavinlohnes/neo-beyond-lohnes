# GRAYSON-FLAKES-004: four browser tests that lost a race on CI

- **Authorization:** Gavin, 2026-12-11: **"Yes, close 833 and do all of that"**. "That" was: land L16i (#832), then one
  small PR that makes the tests failing at random on CI reliable, then L17 slice a.
- **Lane: ROUTINE (tests) plus one app focus race.** Gavin merges, after an independent exact-head review and green CI.
- **Starting commit:** `origin/master` `c7c57f29`. **Builder:** Claude Code. **Branch:** `claude/grayson-flakes-004`.

## Objective and benefit
On 2026-12-10 and 12-11, CI failed four different browser tests on PRs that didn't touch them. Three of the failures
were on #832's head `b07ccee7`; the fourth was on master's run after #831 merged. Each one cost a re-run and a wait
before Gavin could merge. All four already used `expect.poll` or `expect.element` (the 5 s window from POLL-WINDOW-001),
so the earlier fix (FLAKES-003: wait for focus, don't read it) didn't cover them. Each was a real ordering race. On a
busy runner the losing order came up.

| Test | What raced | Fix |
|---|---|---|
| `TrainWeekPlan.test.tsx`, "shows two weeks…" | After USE THIS WEEK, WeekPlan moves focus to its "Your week" heading in an effect once the save ends. The test focused Thursday and pressed Enter; when the effect ran between the two, Enter landed on the heading and the day editor never opened ("Thursday Dec 3" heading not found). | The test waits for the heading's focus before focusing Thursday. |
| `RedesignToday.test.tsx`, "keeps the compact TODAY hierarchy…" | The final render tapped CHECK IN before TONIGHT'S ENERGY arrived and moved the page, so the tap could miss and the sheet never opened. | `await todaySettled()` before the tap, as FLAKES-003 rule 3 asks. |
| `Walkthrough002.test.tsx`, "walks a night-shift stretch…" | Same: WEEK AHEAD was tapped before TODAY settled. | `await todaySettled()` before the tap. |
| `ConnectedHealth.test.tsx`, "reopens the current correction…" | **An app race.** FULL HISTORY switches tabs, and the tab switch (`showTab`) focuses the visible page heading on the next animation frame. History focuses the record he asked for once its read lands. When the read landed before that frame, the heading took focus back, so keyboard and screen-reader focus ended on "YOU // RECORD HISTORY" instead of the record. | `HistoryScreen` focuses the record two frames later (it still scrolls it into view at once), so it always comes after the tab switch. It re-checks that the record is still on the page and still the one asked for. |

## Rules (CI-FLAKE-001, still in force)
No skips, no `.only`, and no assertion loosened or deleted. No blanket timeout or retry increase. The app change is limited
to the race: History still focuses the same record, only later.

## Acceptance
- The four tests pass locally, and the full suite passes locally and on CI.
- REUSE / OWN / BUILD FROM SCRATCH in the PR body.

## Not reproduced locally
A local run of CI's shard 1 passed in full. Running with every core held busy made unrelated tests time out at 15 s,
not these four. So each fix follows from reading the code's ordering, as recorded above. If one of these tests flakes
again, the table says what to look at first.
