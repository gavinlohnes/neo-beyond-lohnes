# GRAYSON-BLOCK-SPLIT-001: the block review shows each muscle's weekly sets against the last block

- **Authorization:** TRAIN audit (2026-12-25) runner-up, "muscle split vs last block in the block review". Gavin,
  2026-12-25 20:41Z: **"Build and grow Beyond as much as you can and merge everything"**. **Timing:** no training-engine
  change before the Dec 28 dry run (coordinator, 2026-12-26). This is built after Dec 29 and before the Jan 3 block
  review.
- **Lane:** this brief is docs only. **The build is PROTECTED:** it changes `src/engine/blockReview.ts`'s output (a new
  review line), and `src/engine/**` is outside F1's files. It needs Gavin's word for that file. His "merge everything"
  covers the merge after green CI and a fresh exact-head PASS.
- **Builder:** F1, branch `claude/grayson-block-split-001`, from fresh `origin/master` after Dec 29.

## 1. What he has today (checked in code)

- The block review (`application/trainingBlock.ts` `getBlockReview` → `engine/blockReview.ts` `buildBlockReview`)
  shows up to seven lines: sessions, main lifts, stalls, weight, sleep, focus and a rough week. It shows no muscle split.
- TRAIN's home already shows this week's working sets per muscle and last week's (#943, `weeklySetsByMuscle` in
  `application/trainHomeQueries.ts`, by `groupForExercise`).
- Saved reviews keep their lines (`saveBlockReview` stores `lines`). An older review keeps the lines it was saved with.

## 2. Recommended build

1. **Facts in the application layer:** `getBlockReview` counts working sets per muscle group (the same rules as #943:
   finished sessions, `isWorkingSet`, no substitutes, `groupForExercise`) for this block and the block before it
   (`effectiveBlocks(state.history)`), as an average per week. Up to five groups with the largest change go in.
2. **One new line in the engine:** `BlockReviewInput.muscleSplit?: { group: string; now: number; before: number }[]`,
   and a `SPLIT` line: "Sets a week by muscle, this block against the last: Chest 12 → 14, Back 10 → 9, Legs 8 → 8."
   With no earlier block, the line reads "Sets a week by muscle this block: …". It shows no line without sets.
3. **No new suggestion:** the line only informs. The suggestions (swap, drop, fewer days, pace, add a set) don't change.
4. **Nothing else moves:** saved reviews keep their lines, the UI renders the new line like the others, and no
   stored data, command or event changes.

## 3. Risk

- **Low to medium.** The engine's other lines and every suggestion stay as they are. The risk is in the new counting
  (block edges on lived days, rough weeks, light weeks), so it reuses the review's own `inBlock` and rough-week
  filters and #943's set rules, with tests for each edge.
- `ReviewLines` keys each line by `kind`, so `SPLIT` must be unique per review (it is: one line).
- A saved review from before the build has no `SPLIT` line, which is correct.

## 4. Acceptance

- Engine tests: the line's wording with and without an earlier block; no line without sets; up to five groups.
- Application tests: working sets only, finished sessions only, no substitutes, rough-week sessions left out, block
  edges by lived day.
- A browser test at 360 px: the line wraps, with no clipping and a clean axe run. A synthetic screenshot.
- Phone check: TRAIN › Progress › REVIEW THE BLOCK (shows on the block's last day).

## 5. Out of scope

A chart, sets per muscle as a suggestion, and changing the focus line.
