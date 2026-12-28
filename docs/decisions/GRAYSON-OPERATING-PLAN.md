# GRAYSON-OPERATING-PLAN — how GRAYSON is planned, built and checked (owner picks, 2026-12-12)

Gavin, 2026-12-12, 22:27 CT, in his main chat, on the 16 numbered picks of the "GRAYSON operating plan" (a Claude Doc
written in beyond-research the same night): **"I also approve of all 16 of your suggestions."** The plan's case: 208
merged PRs in three weeks, about 1 in 7 a fix; the 16 feature PRs since Dec 9 not yet tried on his phone; FUEL hard
enough to use that breakfast was logged four times on Dec 12; a 411 KB checkpoint and a 44 KB build order for every
builder to read first.

| # | Pick | Where it lives |
|---|---|---|
| 1 | beyond-research is the only planning home | [Build order](../agent/GRAYSON-BUILD-ORDER.md) header |
| 2 | Archive beyond-stewardship-product-evolution (it can be brought back) | Gavin's app, not the repo |
| 3 | Codex is backup only, when Claude Code is out and a deadline is at risk | Build order, How builders work |
| 4 | A Next up list (3 to 5 rows, each with its builder) at the top of the build order, and one standing builder line | Build order, Next up and Standing builder line |
| 5 | The main chat sends the standing line to Claude Code's "Project GRAYSON TRAIN builder" chat when he says "go" | Gavin's main chat |
| 6 | Docs PRs that only record his picks merge themselves after green CI | [DEV-FLOW-002](../agent/DEV-FLOW-002.md), "Pick-record PRs" amendment |
| 7 | Trim the checkpoint to one page and archive the history; the build order keeps Next up and open rows, done rows archived | [CURRENT_CHECKPOINT](../agent/CURRENT_CHECKPOINT.md); [checkpoint history](../agent/archive/CHECKPOINT-HISTORY-to-2026-12-13.md); [done rows](../agent/archive/GRAYSON-BUILD-ORDER-DONE.md) |
| 8 | Polish block Dec 14 to Jan 1: L18, then one polish PR each for FUEL, YOU, TODAY, TRAIN and +LOG; no new feature rows until Jan 3 unless the Jan 2 review needs them (amended 2026-12-13: feature lanes start now, below) | Build order, Polish block; [GRAYSON-POLISH-001](../agent/GRAYSON-POLISH-001.md) |
| 9 | From Jan 3, one fix for every two features, counted in the build order; three friction notes on a tab move its polish row onto Next up | Build order, Polish block |
| 10 | A weekly friction night and "Friction:" notes in the main chat, filed by tab | Build order, Friction list |
| 11 | Clear phone checks on Mon Dec 14: keep 5, retire the rest | Build order, Phone checks |
| 12 | Every PR brings phone-width screenshots and a phone check of 3 taps or fewer | DEV-FLOW-002 amendment; build order |
| 13 | Claude Code works in one-sitting slices, started when he wakes, and waits for usage resets | Build order, How builders work |
| 14 | Claude Duet threads take audits, reviews, check prep, mockups and flaky tests through Jan 8 | Gavin's main chat and beyond-research |
| 15 | A Claude Duet thread builds polish fixes on a tab the build order gives it and Claude Code isn't touching | Build order, How builders work (its tab: TRAIN) |
| 16 | "One night in GRAYSON" is the Jan 2 to 3 milestone (moved 2026-12-13: "One night in BEYOND" on Wed Dec 30, review Jan 3; below) | Build order, milestone |

Changes Gavin can make in a word: the Next up list, the Duet lane's tab, the friction night, the five kept phone
checks. Pick 6 and pick 12 amend DEV-FLOW-002, so revoking either is a governance change like any other.

## Polish layouts for TODAY and FUEL (owner pick, 2026-12-12)

Gavin, 2026-12-12, 22:41 CT, in his main chat, shown the mockup page "BEYOND TODAY and FUEL mockups" (two layouts per
screen): **"1 A and A"**, Layout A for TODAY and Layout A for FUEL.

- **TODAY, Layout A:** Design 1's order. No "What kind of day?" question when a saved schedule sets the day (the app
  already works this way; with no schedule it still asks); then the shift strip, Delta's line, one red action, sleep, food, protein and water, and what's next tonight.
- **FUEL, Layout A:** one scroll in the L18 order. Totals; water and the eating window under them; the red "Tell Delta
  what you ate"; today's meals with a visible Fix label; five short saved-meal rows with a search; the ask before
  logging the same meal twice; the four buttons.
  **Amended 2026-12-25 (Gavin, Dec 28 dry-run sweep):** "Your saved meals" with its Log buttons moves up to right under
  the totals and "Change targets in YOU", above water and the eating window, so a saved meal logs without a scroll at
  360 px ([#936](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/936)). The rest of the order holds.
- **Where it lives:** the P-TODAY and P-FUEL sections of [GRAYSON-POLISH-001](../agent/GRAYSON-POLISH-001.md). P-TODAY
  stays PROTECTED (Gavin merges).
- **Not picked by this answer, waiting on his call:** one-tap fixes in a meal's Fix sheet (Ate half, 1½ servings,
  Double) and 24-hour times everywhere. Both show on the mockup page.
- **The app's name:** BEYOND stays, everywhere. "Keep BEYOND" (22:29 CT, for the header), then at 23:05 CT "I think
  I'd like to keep "BEYOND" as the name. Update what you need." It replaces the Dec 8 pick "GRAYSON, everywhere";
  recorded in [GRAYSON-PLAIN-WORDS](GRAYSON-PLAIN-WORDS.md). Lines on screen that call the app GRAYSON read BEYOND too
  (23:23 CT, "Yes, BEYOND there too"). Project and file names (GRAYSON-*) are unchanged.

## Milestone night and YOU layout (owner picks, 2026-12-13)

- Gavin, in his main chat, on when to walk the milestone night: **"Wed Dec 30"**. "One night in BEYOND" (his naming
  call keeps BEYOND) is his Wed Dec 30 work night, since Jan 1 to 3 are nights off. The block 1 review stays on Jan 3,
  the block's last day, when REVIEW THE BLOCK opens. The Dec 28 dry run in a test copy stays. Pick 16 otherwise holds.
- Gavin, in his main chat, shown the mockup page "BEYOND YOU mockups": **"We will go with option 1. For YOU"**, Layout
  A, trim the scroll: one page with the repeats removed, the weight card and one red LOG WEIGH-IN on top, the Cave as
  a row of chips. [GRAYSON-POLISH-001](../agent/GRAYSON-POLISH-001.md), YOU, gives the order.
- Gavin, in his main chat: **"852 is merged. Start the YOU builder now."** A second Claude Duet thread, the YOU Duet
  lane, builds P-YOU (Layout A and the weigh-in UNDO) for his merge, beside Claude Code's FUEL rows, under the file
  rule in [the build order](../agent/GRAYSON-BUILD-ORDER.md), How builders work. Pick 15's one builder per tab holds:
  TRAIN and YOU are the Duet threads', FUEL is Claude Code's.
- Gavin, in his main chat, asked about three choices (one-tap ½ to 2 servings when he fixes a meal, 24-hour times
  everywhere with a typed time box, one day label per night shift): **"Yes to all 3 of those things"**. Servings go in
  P-FUEL; times and days are the P-TIME row in [GRAYSON-POLISH-001](../agent/GRAYSON-POLISH-001.md).
- Gavin, in his main chat: **"Start TODAY build"**. The Duet lane, its TRAIN PRs merged, builds P-TODAY (Layout A
  and QUICK LOG's "log it again?") for his merge; the rest of TRAIN goes to Claude Code after P-FUEL. Three lanes:
  Claude Code FUEL then TRAIN, the Duet lane TODAY, the YOU Duet lane YOU.
- Gavin, in his main chat, shown three +LOG layouts: **"+LOG layout B"**, the grid of tiles, Just logged and the hold
  row. It is P-LOG in [GRAYSON-POLISH-001](../agent/GRAYSON-POLISH-001.md). Its URGE to Craving is his 2026-12-08 pick,
  shipped early only if he says so; Weigh-in and Daily checks wait on his call.

## Feature work starts now (owner pick, 2026-12-13)

- Gavin, in his main chat, after the feature order for Jan 3 was posted: **"We can actually start feature
  implementation now. I want to use this time wisely"**. Then, on the plan of two Claude Duet feature lanes (F1 on
  TRAIN features, F2 on the stall check and the Garmin rows) beside Claude Code's FUEL rows and the two polish lanes,
  with every PR reviewed, screenshotted and phone-checked before it reaches him, merges in two sittings on his work
  nights and PRs only opened on his nights off: **"Yes, set it up"**.
- This amends pick 8: feature rows no longer wait for Jan 3. The order is L2, L6b, a wrong Garmin night, supersets,
  brisk minutes, L13, L14; lanes, files and the work-night rhythm are in
  [the build order](../agent/GRAYSON-BUILD-ORDER.md) (Feature lanes; How builders work). P-TRAIN-2 moves to F1 so
  all of TRAIN has one builder. Pick 9's one fix after every two features still counts from Jan 3.
