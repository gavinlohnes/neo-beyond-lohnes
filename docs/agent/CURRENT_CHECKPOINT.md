# Current checkpoint · now

One page, kept current (pick 7 of the [GRAYSON operating plan](../decisions/GRAYSON-OPERATING-PLAN.md)). History to
2026-12-13 is in [the checkpoint history](archive/CHECKPOINT-HISTORY-to-2026-12-13.md); built rows are in
[the build order's done archive](archive/GRAYSON-BUILD-ORDER-DONE.md). Replace lines here; don't add a log.

- **Updated:** 2026-12-13, from master `f075767` (#848, #851, #853 and #854 merged; L18c open as #857).
- **Objective:** the polish block, Dec 14 to Jan 1 (L18, then one polish pass per tab), toward the Jan 2 to 3 milestone
  "One night in GRAYSON". The work order is **Next up** at the top of [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md).
- **Builders:** Claude Code ("Project GRAYSON TRAIN builder") is the standing builder, on FUEL. The Duet lane (a
  Claude Duet thread from Gavin's main chat) has TRAIN; it reviewed #847 and built #849. Codex is backup only.
- **Merging:** non-Protected PRs merge under DEV-FLOW-002's delegation (independent exact-head PASS, green CI); Gavin,
  2026-12-12: "You may merge everything you can from now on." Docs PRs that only record his pick merge after green CI.
  Protected work waits for his merge.

## Open PRs

- **L18c**, [#857](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/857) (Claude Code, branch `claude/grayson-train-builder-83144p`, PROTECTED: a saved meal's put-away
  becomes reversible, **Gavin merges**): SAVE CHANGES on a saved meal shows "Saved." with UNDO, which puts back every
  field and the source; ARCHIVE is Put away with UNDO; MY MEALS ends with "Put away (n)", each with BRING BACK. It also
  takes the L18b re-review's notes 1, 4 and 5. Decision
  [GRAYSON-SAVED-MEAL-PUT-AWAY](../decisions/GRAYSON-SAVED-MEAL-PUT-AWAY.md).
- **FLAKES-006**, [#852](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/852) (the Duet lane, tests only): TODAY
  waits until it stops moving; early TODAY taps wait; the coach cards test runs in any order.
- **[#694](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/694)**, ASKS-COUNT-001: stale; needs a move to the
  next Dexie version and a fresh review before it can merge. Not on Next up.

## Merged since the last checkpoint

- **L18b**, [#853](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/853), 2026-12-13, merged by Gavin: an ask
  before a second log of a saved meal inside his window, and KEEP ONE with one UNDO. Decision
  [GRAYSON-DOUBLE-LOG](../decisions/GRAYSON-DOUBLE-LOG.md).
- **Operating plan**, [#848](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/848), 2026-12-13, merged by Gavin:
  DEV-FLOW-002's pick-record and phone-check amendment; Next up and the standing line.
- **TRAIN fixes**, [#851](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/851) and
  [#854](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/854), 2026-12-13 (the Duet lane): History dates a
  night-shift workout by its work night, with its clock time; a removed workout names the night it'd come back to.

## Next action

1. The Duet lane: FLAKES-006 ([#852](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/852)), then the rest of
   P-TRAIN.
2. Claude Code: L18c is [#857](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/857), for Gavin's merge once its independent review passes and CI is green. L18d follows
   once it merges (PROTECTED), then P-FUEL.

## Phone checks waiting (Mon Dec 14)

The five kept checks are listed in the build order's Phone checks section; the rest are retired. A test copy passed
all five on 2026-12-12 (checks 1, 2 and 5 against the code only, not tapped).

## Remaining risks

- Known flakes cost about 31 CI re-runs since Nov 23; FLAKES-006 (the Duet lane) takes the three open ones. When
  MetricPage002 next fails on CI, fix the race its trace names.
- The saved-link forwarding paths must keep working as screens move in Design 1.
- D1b's welcome is timed off the boot sequence's end; a new launch path that shouldn't get it joins App's skip list.
