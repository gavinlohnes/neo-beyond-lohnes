# GRAYSON-FLAKES-006: three master flakes from 2026-12-26 (EVOLUTION-BACKLOG R10)

- **Authorization:** EVOLUTION-BACKLOG row R10 ("the rest Ready (any lane, tests only)"), under the 2026-12-26 charter.
- **Lane: ROUTINE.** Tests only. No app change, and no assertion is weakened. **Builder:** Claude Code.
  **Branch:** `claude/r10-flakes`. **Starting commit:** `origin/master` `f021779e`.

## What failed
These come from every red or re-run CI job from 2026-12-20 to 12-27. Three browser tests failed on master runs:

| Test | Seen | What CI showed | Cause | Fix |
|---|---|---|---|---|
| `TrainOneHanded`, "TRAIN at 360 px, normal text size" | master run 51952908619 | `font100 home: controls found: expected 0 to be greater than 2` | The test measured TRAIN after a fixed 400 ms. On a busy runner TRAIN hadn't loaded yet, so there was nothing to measure. | Wait for START WORKOUT before measuring the home screen, and for the first exercise's "More for…" button before measuring the live workout. The 400 ms settle stays. |
| `BodyDash001`, "opens DATA on the numbers…" | master runs 51950448937 and 51941490644's first attempt | `Cannot read properties of null (reading 'click')` on the water card's UNDO | The new total (40 oz) can show a render before the UNDO line does, because the tiles re-read before the confirmation is set. | Poll for the UNDO button before tapping it. |
| `SavedMealUndo001`, "#895 review note 4…" | master run 51943318402 | `Cannot find … group 'Saved meal Turkey wrap' … PUT AWAY` | `handleArchiveSavedMeal` shows the UNDO, then awaits `refresh()`. The test put the wrap away "from another screen" as soon as the UNDO showed. When the re-read landed after that, it dropped the wrap's card, so there was nothing left to tap. | Wait until the re-read is done (the shake's card has left) and the wrap's PUT AWAY is enabled. Only then put the wrap away from the other screen. The card is still stale when the test taps it, so the test checks the same thing as before. |
| `Alfred006`, "writes last week's review once…" | #1064 and #1132's shard 1 | `Your week, Dec 21–Dec 27` not found, with REVIEW showing but closed | REVIEW shows as soon as the review is written, about 130 ms before TODAY stops moving, then drops about 60 px. Measured 2027-01-01 by logging its position each frame. So on a busy runner the tap most likely landed where it had been; the miss itself hasn't been reproduced locally. | Wait for REVIEW to show and for `todaySettled()`, then tap. Every check is unchanged. |

Each file passes locally. Each was run one file at a time.

## Not fixed here
- **`AlfredWeek.tsx`'s `busy` ref** drops a review that is still being written if `active` goes false and back to true
  mid-write. It was once suspected for `Alfred006`. It is an app change, so it would need its own row.
- **TapFixes001's welcome check and "three tests tap CHECK IN without `todaySettled()`"** are named in R10. Neither failed
  in the jobs read, so they wait for a log.

## Leverage gate
- **REUSE:** FLAKES-003's rule of waiting for a condition rather than a fixed time, and `expect.poll` / `expect.element`.
- **OWN:** three waits.
- **BUILD FROM SCRATCH:** none.
