# Current checkpoint · now

One page, kept current (pick 7 of the [GRAYSON operating plan](../decisions/GRAYSON-OPERATING-PLAN.md)). History to
2026-12-13 is in [the checkpoint history](archive/CHECKPOINT-HISTORY-to-2026-12-13.md); built rows are in
[the build order's done archive](archive/GRAYSON-BUILD-ORDER-DONE.md). Replace lines here; don't add a log.

- **Updated:** 2026-12-13, from master `90fb2f2` (#847 and #849 merged).
- **Objective:** the polish block, Dec 14 to Jan 1 (L18, then one polish pass per tab), toward the Jan 2 to 3 milestone
  "One night in GRAYSON". The work order is **Next up** at the top of [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md).
- **Builders:** Claude Code ("Project GRAYSON TRAIN builder") is the standing builder, on FUEL. The Duet lane (a
  Claude Duet thread from Gavin's main chat) has TRAIN; it reviewed #847 and built #849. Codex is backup only.
- **Merging:** non-Protected PRs merge under DEV-FLOW-002's delegation (independent exact-head PASS, green CI); Gavin,
  2026-12-12: "You may merge everything you can from now on." Docs PRs that only record his pick merge after green CI.
  Protected work waits for his merge.

## Open PRs

- **TRAIN fixes** (the Duet lane, being built; Gavin merges): R9 History's work-night date and R10 the past-workout
  bodyweight save, in [GRAYSON-POLISH-001](GRAYSON-POLISH-001.md).
- **Operating plan**, [#848](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/848) (branch `claude/project-thread-4w34si`, docs, Protected governance: DEV-FLOW-002's
  pick-record and phone-check amendment, so Gavin merges).
- **[#694](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/694)**, ASKS-COUNT-001: stale; needs a move to the
  next Dexie version and a fresh review before it can merge. Not on Next up.

## Merged since the last checkpoint

- **L18a**, [#847](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/847), 2026-12-13: FUEL's meals in order,
  today's meals first and saved meals as five short rows. Its review found nothing blocking; follow-ups are on L18b,
  L18d, the L18 follow-up and P-FUEL (F10).
- **TRAIN end card**, [#849](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/849), 2026-12-13, merged by
  Gavin: a routine's first workout no longer says "Same as last time"; "Next up: Workout B".

## Next action

1. The Duet lane: the TRAIN fixes PR (R9, R10) for Gavin's merge, then the rest of P-TRAIN.
2. Claude Code: one small PR for the nine leftover review notes (six from L17e #845, three from C2.6 #842: clear a
   stale "On shift" note when a later check finds him off shift; tests for a day started before 16:30 and for that
   stale note; drop four Dictate001 screenshots in `screenshots/work-boundary-001/`; the L17e notes are on #845), plus #847's note that saved-row order can lag behind an edit.
3. Then L18b, L18c, L18d in order (PROTECTED, each waits for Gavin's merge), then P-FUEL.

## Phone checks waiting (Mon Dec 14)

The five kept checks are listed in the build order's Phone checks section; the rest are retired. A test copy passed
all five on 2026-12-12 (checks 1, 2 and 5 against the code only, not tapped).

## Remaining risks

- When MetricPage002 next fails on CI, fix the race its trace names.
- The saved-link forwarding paths must keep working as screens move in Design 1.
- D1b's welcome is timed off the boot sequence's end; a new launch path that shouldn't get it joins App's skip list.
