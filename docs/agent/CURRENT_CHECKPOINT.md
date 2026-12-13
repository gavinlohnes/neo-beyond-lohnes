# Current checkpoint · now

One page, kept current (pick 7 of the [GRAYSON operating plan](../decisions/GRAYSON-OPERATING-PLAN.md)). History to
2026-12-13 is in [the checkpoint history](archive/CHECKPOINT-HISTORY-to-2026-12-13.md); built rows are in
[the build order's done archive](archive/GRAYSON-BUILD-ORDER-DONE.md). Replace lines here; don't add a log.

- **Updated:** 2026-12-13, from master `f7de8ba` (#847, #849 and #850 merged; L18b open as #853).
- **Objective:** the polish block, Dec 14 to Jan 1 (L18, then one polish pass per tab), toward the Jan 2 to 3 milestone
  "One night in GRAYSON". The work order is **Next up** at the top of [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md).
- **Builders:** Claude Code ("Project GRAYSON TRAIN builder") is the standing builder, on FUEL. The Duet lane (a
  Claude Duet thread from Gavin's main chat) has TRAIN; it reviewed #847 and built #849. Codex is backup only.
- **Merging:** non-Protected PRs merge under DEV-FLOW-002's delegation (independent exact-head PASS, green CI); Gavin,
  2026-12-12: "You may merge everything you can from now on." Docs PRs that only record his pick merge after green CI.
  Protected work waits for his merge.

## Open PRs

- **L18b**, [#853](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/853) (Claude Code, branch
  `claude/grayson-train-builder-83144p`, PROTECTED: amends OWNER-GO-001, **Gavin merges**): an ask before a second log
  of a saved meal inside his window (1 hour by default, or Off), on every saved-meal Log; KEEP ONE with one UNDO on
  Today's meals and a past day in Food history. It also takes #847's note: an edit on FUEL lets go of the saved rows'
  held order. Decision [GRAYSON-DOUBLE-LOG](../decisions/GRAYSON-DOUBLE-LOG.md).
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
- **Nine leftover review notes**, [#850](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/850), 2026-12-13, by
  the Builder: six from L17e (#845), three from C2.6 (#842). Notes in GRAYSON-BODY-DATA-001 and
  GRAYSON-WORK-BOUNDARY-001.

## Next action

1. The Duet lane: the TRAIN fixes PR (R9, R10) for Gavin's merge, then FLAKES-006 (test-only flake fixes from the
   Dec 2026 hunt), then the rest of P-TRAIN.
2. Claude Code: L18b is [#853](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/853), ready for Gavin's merge once
   its re-review passes and CI is green. L18c and L18d follow in order once it merges (PROTECTED, each waits for his
   merge), then P-FUEL.

## Phone checks waiting (Mon Dec 14)

The five kept checks are listed in the build order's Phone checks section; the rest are retired. A test copy passed
all five on 2026-12-12 (checks 1, 2 and 5 against the code only, not tapped).

## Remaining risks

- Known flakes cost about 31 CI re-runs since Nov 23; FLAKES-006 (the Duet lane) takes the three open ones. When
  MetricPage002 next fails on CI, fix the race its trace names.
- The saved-link forwarding paths must keep working as screens move in Design 1.
- D1b's welcome is timed off the boot sequence's end; a new launch path that shouldn't get it joins App's skip list.
