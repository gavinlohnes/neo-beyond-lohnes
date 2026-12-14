# Current checkpoint · now

One page, kept current (pick 7 of the [GRAYSON operating plan](../decisions/GRAYSON-OPERATING-PLAN.md)). History to
2026-12-13 is in [the checkpoint history](archive/CHECKPOINT-HISTORY-to-2026-12-13.md); built rows are in
[the build order's done archive](archive/GRAYSON-BUILD-ORDER-DONE.md). Replace lines here; don't add a log.

- **Updated:** 2026-12-14, from master `a3b2f25` (#857, #875 to #877, #878 and #880 merged; sprint mode, six lanes).
- **Objective:** the polish block, Dec 14 to Jan 1 (L18, then one polish pass per tab), toward "One night in BEYOND" on
  his Wed Dec 30 work night (dry run Dec 28) and the block 1 review on Jan 3. The work order is **Next up** at the top of [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md).
- **Builders (sprint mode, Gavin 2026-12-13 23:37 CT: "Well let's enter sprint mode and get after it"):** Claude Code
  ("Project GRAYSON TRAIN builder") has FUEL (L18d, Forms fixes, P-FUEL), then P-TIME and P-LOG-2. The TODAY Duet lane
  has TODAY's last fixes, then MORE's Settings; the YOU Duet lane has YOU's second PR. F1 has the workout cards; F2 has
  brisk minutes. P-LOG and P-SHARED go to the first polish lanes to finish their tabs. Where lanes meet is in the build
  order's **Sprint rules** (S1 to S8). Codex is backup only.
- **Merging:** non-Protected PRs merge under DEV-FLOW-002's delegation (independent exact-head PASS, green CI); Gavin,
  2026-12-12: "You may merge everything you can from now on." Docs PRs that only record his pick merge after green CI.
  Protected work waits for his merge.

## Open PRs

- **L18d**, [#879](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/879) (Claude Code, PROTECTED, **Gavin merges**): FUEL's first row is four buttons;
  PROTEIN on +LOG.
- **Workout cards brief**, [#881](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/881) (F1, docs, **Gavin merges**): GRAYSON-WORKOUT-CARDS-001. "Same weight for every
  set left" needed no build: each next set already starts at what he just logged.
- **Brisk minutes slice A**, [#882](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/882) (F2, PROTECTED, **Gavin merges**): Health Bridge 0.18.0 counts brisk
  minutes. He installs it only after his recheck of 0.17.2 (sprint rule S1).
- **TODAY plain words on shift and no empty next card**, [#884](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/884) (TODAY lane, PROTECTED, **Gavin merges**).
- **YOU weight screen**, [#885](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/885) (YOU lane, FEATURE): the form stays open, FIX and DOESN'T COUNT on every
  weigh-in row (FP-W6, FP-W7).
- **Sprint lanes**, [#883](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/883) (beyond-research, docs, **Gavin merges**): Next up for six lanes, the Sprint rules S1 to S8, P-SHARED
  and the new F1, F2 and P-SHARED lane lines.
- **[#694](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/694)**, ASKS-COUNT-001: stale; needs a move to the next Dexie version and a fresh review before it can
  merge. Not on Next up.

## Merged since the last checkpoint

- **FUEL:** L18c, [#857](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/857) (saved-meal UNDO, Put away and BRING BACK).
- **TRAIN (F1):** L2 [#861](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/861) with fixes [#878](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/878) and [#880](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/880) (Health Bridge 0.17.2); P-TRAIN-2 #862, #865, #866, #868, #870;
  supersets #871 (brief), #875, #876, #877; L13 #872; L14 #873.
- **F2:** L6b [#863](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/863); a wrong Garmin night [#867](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/867).
- **TODAY:** #860, #864, #869, #874. **YOU:** Layout A [#858](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/858). **Docs:** lanes #859, forms pass #855.

## Next action

1. Claude Code: L18d ([#879](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/879)) for Gavin's merge, then Forms fixes, P-FUEL, P-TIME (rule S6), P-LOG-2.
2. The TODAY Duet lane: plain words on shift and the empty next card, then MORE's Settings fixes with Y4 after YOU's
   one-search PR merges (rule S4).
3. The YOU Duet lane: one search, FP-W6 and the shot log rows (rules S2, S4, S5).
4. F1: workout cards once #881 merges.
5. F2: brisk minutes slice A, the only Health Bridge PR (rule S1); slice B under rule S2.
6. P-LOG once L18d merges, and P-SHARED: the first polish lanes to finish their tabs (rule S7).

## Phone checks waiting (Mon Dec 14)

The five kept checks are listed in the build order's Phone checks section; the rest are retired. A test copy passed
all five on 2026-12-12 (checks 1, 2 and 5 against the code only, not tapped).

## Remaining risks

- Known flakes cost about 31 CI re-runs since Nov 23; FLAKES-006 (the Duet lane) takes the three open ones. When
  MetricPage002 next fails on CI, fix the race its trace names.
- The saved-link forwarding paths must keep working as screens move in Design 1.
- D1b's welcome is timed off the boot sequence's end; a new launch path that shouldn't get it joins App's skip list.
