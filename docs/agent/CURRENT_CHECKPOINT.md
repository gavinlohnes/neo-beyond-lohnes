# Current checkpoint · now

One page, kept current (pick 7 of the [GRAYSON operating plan](../decisions/GRAYSON-OPERATING-PLAN.md)). History to
2026-12-13 is in [the checkpoint history](archive/CHECKPOINT-HISTORY-to-2026-12-13.md); built rows are in
[the build order's done archive](archive/GRAYSON-BUILD-ORDER-DONE.md). Replace lines here; don't add a log.

- **Updated:** 2026-12-13, from master `f075767` (#848, #851, #853 and #854 merged; the forms pass folded into the
  polish brief).
- **Objective:** the polish block, Dec 14 to Jan 1 (L18, then one polish pass per tab), toward "One night in BEYOND" on
  his Wed Dec 30 work night (dry run Dec 28) and the block 1 review on Jan 3. The work order is **Next up** at the top of [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md).
- **Builders:** Claude Code ("Project GRAYSON TRAIN builder") is the standing builder, on FUEL. The Duet lane (a
  Claude Duet thread from Gavin's main chat) has TRAIN; it reviewed #847 and built #849. Codex is backup only.
- **Merging:** non-Protected PRs merge under DEV-FLOW-002's delegation (independent exact-head PASS, green CI); Gavin,
  2026-12-12: "You may merge everything you can from now on." Docs PRs that only record his pick merge after green CI.
  Protected work waits for his merge.

## Open PRs

- **FLAKES-006**, [#852](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/852) (the Duet lane, ROUTINE, tests
  only): the open flakes from the Dec 2026 hunt.
- **Forms pass into the polish brief** (branch `claude/project-thread-4w34si`, docs; adds new work, so **Gavin
  merges**): 36 forms fixes and the demo-script gaps by tab in [GRAYSON-POLISH-001](GRAYSON-POLISH-001.md), a
  new Next up row (Forms fixes), his YOU Layout A pick, and the demo night moved to Wed Dec 30.
- **[#694](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/694)**, ASKS-COUNT-001: stale; needs a move to the
  next Dexie version and a fresh review before it can merge. Not on Next up.

## Merged since the last checkpoint

- **Operating plan**, [#848](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/848), 2026-12-13, merged by Gavin:
  his 16 picks, Next up, the polish brief, BEYOND stays the name.
- **TRAIN fixes**, [#851](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/851) (R10, a past workout's bodyweight
  sets save) and [#854](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/854) (R9, History names the work night).
- **L18b**, [#853](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/853): an ask before a second log of a saved
  meal, on FUEL and +LOG; KEEP ONE with UNDO. Decision [GRAYSON-DOUBLE-LOG](../decisions/GRAYSON-DOUBLE-LOG.md).

## Next action

1. The Duet lane: FLAKES-006 ([#852](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/852)), then the rest of
   P-TRAIN, now with the forms pass's past-workout fixes.
2. Claude Code: L18c, then L18d (PROTECTED, each waits for his merge), then Forms fixes (an emptied meal box saves 0,
   FITS NOW ignores its time, UNDO on a weigh-in, Daily checks' fast to the lock screen), then P-FUEL, then P-YOU in
   his Layout A.
3. Gavin's calls, listed in GRAYSON-POLISH-001: meal servings (½ to 2), 24-hour times with a typed time box, and one
   day label.

## Phone checks waiting (Mon Dec 14)

The five kept checks are listed in the build order's Phone checks section; the rest are retired. A test copy passed
all five on 2026-12-12 (checks 1, 2 and 5 against the code only, not tapped).

## Remaining risks

- Known flakes cost about 31 CI re-runs since Nov 23; FLAKES-006 (the Duet lane) takes the three open ones. When
  MetricPage002 next fails on CI, fix the race its trace names.
- The saved-link forwarding paths must keep working as screens move in Design 1.
- D1b's welcome is timed off the boot sequence's end; a new launch path that shouldn't get it joins App's skip list.
