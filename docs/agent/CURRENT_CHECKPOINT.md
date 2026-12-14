# Current checkpoint · now

One page, kept current (pick 7 of the [GRAYSON operating plan](../decisions/GRAYSON-OPERATING-PLAN.md)). History to
2026-12-13 is in [the checkpoint history](archive/CHECKPOINT-HISTORY-to-2026-12-13.md); built rows are in
[the build order's done archive](archive/GRAYSON-BUILD-ORDER-DONE.md). Replace lines here; don't add a log.

- **Updated:** 2026-12-13, from master `ed19898` (#855 and #856 merged; five lanes at once, feature work started).
- **Objective:** the polish block, Dec 14 to Jan 1 (L18, then one polish pass per tab), toward "One night in BEYOND" on
  his Wed Dec 30 work night (dry run Dec 28) and the block 1 review on Jan 3. The work order is **Next up** at the top of [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md).
- **Builders (five lanes, from 2026-12-13):** Claude Code ("Project GRAYSON TRAIN builder") has FUEL, then P-TIME and
  P-LOG-2. The Duet lane has TODAY; the YOU Duet lane has YOU. Two feature lanes started on Gavin's "Yes, set it up":
  F1 (TRAIN features: L2, P-TRAIN-2, supersets, L13, L14) and F2 (L6b, a wrong Garmin night, brisk minutes). The file
  rule and the work-night rhythm are in the build order's How builders work. Codex is backup only.
- **Merging:** non-Protected PRs merge under DEV-FLOW-002's delegation (independent exact-head PASS, green CI); Gavin,
  2026-12-12: "You may merge everything you can from now on." Docs PRs that only record his pick merge after green CI.
  Protected work waits for his merge.

## Open PRs

- **L18d**, [#879](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/879) (Claude Code, PROTECTED, **Gavin merges**): FUEL's first row is four buttons (Log a
  meal, Scan barcode, My meals, Food history); Change targets in YOU link; PROTEIN on +LOG. L18c (#857) merged
  2026-12-14. Next for Claude Code: Forms fixes, then P-FUEL, after L18d merges.
- **P-YOU**, [#858](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/858) (the YOU Duet lane; Gavin merges): YOU in his Layout A with the weigh-in UNDO.
- **P-TODAY** (the Duet lane, being built; PROTECTED, Gavin merges): TODAY in his Layout A with QUICK LOG's "log it
  again?".
- **Lanes and picks** (branch `claude/project-thread-4w34si`, docs; Gavin merges): the three lanes and their file
  rule, his yes to servings, 24-hour times and one day label, the TRAIN leftovers row, +LOG in his Layout B, and the
  feature lanes F1 and F2.
- **L13**, [#872](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/872), [GRAYSON-RUN-LEVEL-001](GRAYSON-RUN-LEVEL-001.md) (F1, FEATURE, **Gavin merges**): before his first run, RUN
  asks how long he can run without stopping and starts him at the week that fits, with UNDO; START AT MY LEVEL in the
  plan; STEP BACK a week after two stopped runs in one week. Built while the supersets brief waits for his merge.
- **L2**, [#861](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/861) (F1, PROTECTED, **Gavin merges**): rest's end buzzed and spoken with the phone locked;
  Health Bridge 0.17 for him to install and phone-check. Merged 2026-12-13. His phone check (2026-12-13): shown on the
  home screen with no buzz and no voice. Fix: Bridge 0.17.1 (rest buzzes with the screen on too, as an alarm so silent
  doesn't drop it; TRAIN skips its own buzz while the Bridge holds the rest), F1 PR #878 for his merge. His recheck of
  0.17.1: still no buzz or voice, the watch got the notification. Fix: Bridge 0.17.2 (alarm at the rest's end wakes
  the Bridge; "Rest's up" alert on its own channel, phone and watch), F1 PR stacked on #878, then install and recheck.
- **P-TRAIN-2**, F1: #862, #865 (R7), #866 (EXIT says HIDE, his pick), #868 (FP-T2 to FP-T5, the past-workout form)
  and #870 (FP-T6, UNDO on a logged past workout) merged 2026-12-13. R2 is the TRAIN tab's marker in the bottom bar,
  not a TRAIN line, so it's dropped.
- **Supersets brief**, [GRAYSON-SUPERSETS-001](GRAYSON-SUPERSETS-001.md) (F1, docs), #871 merged 2026-12-13 with his
  pick of a 30 second rest inside a round: KEEP keeps a superset whole (PROTECTED, first), the partner exercise comes
  up by itself (FEATURE), and DO NEXT and DO LAST move an exercise (PROTECTED).
- **Supersets K**, [#875](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/875) (F1, PROTECTED): KEEP FOR NEXT TIME saves each superset group whole,
  where its first done exercise fell, and removing an exercise unpairs the one paired with it.
- **Supersets A** (F1, FEATURE, stacked on K): in a superset, DONE SET brings the next exercise of the round up by
  itself with a 30 second rest; the round's last set starts that exercise's own rest and brings the group's first back.
  The cue line, the Next peek and the rest alert name what really comes next. The lock screen is unchanged.
- **Supersets B** (F1, PROTECTED, stacked on A): DO NEXT and DO LAST in the exercise list move an exercise (its whole
  superset group) in today's workout, with UNDO. A new `WORKOUT_PLAN_CHANGED` change kind, `MOVE`, today's order only;
  KEEP FOR NEXT TIME saves the order done. Next for F1: L13.
- **L14**, [#873](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/873) (F1, PROTECTED): a note on a whole routine, and notes for today only
  on an exercise or the workout (`WORKOUT_NOTE_SET`, with UNDO), in History, the block review's fold and ASK ALFRED.
- **[#694](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/694)**, ASKS-COUNT-001: stale; needs a move to the next Dexie version and a fresh review before it can
  merge. Not on Next up.

## Merged since the last checkpoint

- **Forms pass, YOU layout, demo night**, [#855](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/855), 2026-12-13, merged by Gavin: the forms pass by tab, his YOU
  Layout A, "One night in BEYOND" on Wed Dec 30.
- **TRAIN polish**, [#856](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/856): a Fix label on past sets, the PARTIAL line in plain words, one lock-screen switch,
  "Total lifted".
- **FLAKES-006**, [#852](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/852): test-only flake fixes from the Dec 2026 hunt.
- **TRAIN fixes**, [#851](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/851) and [#854](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/854); **L18b**, [#853](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/853); **Operating plan**, [#848](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/848).

## Next action

1. Claude Code: L18c ([#857](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/857)) for Gavin's merge, then L18d, then Forms fixes, then P-FUEL with his one-tap
   servings, then P-TIME (24-hour times, a typed time box, one day label), then P-LOG-2 (+LOG's MEAL sheet and Delta's
   sheet).
2. The Duet lane: P-TODAY in his Layout A, PROTECTED.
3. The YOU Duet lane: P-YOU in his Layout A with the weigh-in UNDO ([#858](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/858)).
4. P-LOG, +LOG in his Layout B: the first polish Duet lane to finish its tab, once L18d merges.
5. F1: L2 fix merged (#878, #880; Bridge 0.17.2, voice works on his phone). Workout cards brief merged (#881);
   the build, TRAIN › Workouts with "I have" chips, merged in #889 by its builder on Dec 14 under the owner merge delegation (his words "Builders merge", 02:10 CT).
6. F2: L6b (the real stall check), aiming to merge before block 2 starts Mon Jan 4.

## Phone checks waiting (Mon Dec 14)

The five kept checks are listed in the build order's Phone checks section; the rest are retired. A test copy passed
all five on 2026-12-12 (checks 1, 2 and 5 against the code only, not tapped).

## Remaining risks

- Known flakes cost about 31 CI re-runs since Nov 23; FLAKES-006 (the Duet lane) takes the three open ones. When
  MetricPage002 next fails on CI, fix the race its trace names.
- The saved-link forwarding paths must keep working as screens move in Design 1.
- D1b's welcome is timed off the boot sequence's end; a new launch path that shouldn't get it joins App's skip list.
