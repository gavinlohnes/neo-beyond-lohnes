# Current checkpoint · now

One page, kept current (pick 7 of the [GRAYSON operating plan](../decisions/GRAYSON-OPERATING-PLAN.md)). History to
2026-12-13 is in [the checkpoint history](archive/CHECKPOINT-HISTORY-to-2026-12-13.md); built rows are in
[the build order's done archive](archive/GRAYSON-BUILD-ORDER-DONE.md). Replace lines here; don't add a log.

- **Updated:** 2026-12-23, from master `710d57c` (#879, #881, #882, #884 to #893 and #895 merged on 2026-12-14; none
  since). Builders restart tonight (Gavin's pick, 2026-12-22: "Refresh plan, restart all").
- **Objective:** the polish block, Dec 14 to Jan 1 (L18, then one polish pass per tab), toward "One night in BEYOND" on
  his Wed Dec 30 work night (dry run Dec 28) and the block 1 review on Jan 3. The work order is **Next up** at the top of [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md).
- **Builders (sprint mode, Gavin 2026-12-13 23:37 CT: "Well let's enter sprint mode and get after it"):** Claude Code
  ("Project GRAYSON TRAIN builder") has FUEL: P-FUEL, then P-TIME and P-LOG-2. F1 has TRAIN again
  (Gavin, 2026-12-24 20:55 CT: "We will just use Claude code" and "Give TRAIN to F1"; Codex is off): its TRAIN list from
  item 2 (Feature lanes row 11), beside the watch-app test, whose build waits for his computer; F2 has
  RESTORE-DRILL-001 (#1031) and NOT-RIGHT-001 (#1038) ready and held to Dec 29. The TODAY and YOU Duet lanes finish their tabs, then take P-LOG and P-SHARED. Where lanes
  meet is in the build order's **Sprint rules** (S1 to S8).
- **Merging:** non-Protected PRs merge under DEV-FLOW-002's delegation (independent exact-head PASS, green CI); Gavin,
  2026-12-12: "You may merge everything you can from now on." Docs PRs that only record his pick merge after green CI.
  Other docs-only PRs (briefs, build order, plans) merge after an independent exact-head PASS and green CI (Gavin,
  2026-12-23: "Do all of it"; limits in DEV-FLOW-002). Protected work waits for his merge, sent to him as one ordered
  list at 4:00 AM and 5:30 AM CT.

## Open PRs

- **Sprint lanes**, [#883](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/883) (beyond-research, docs, **Gavin merges**): Next up for tonight's lanes, the Sprint
  rules S1 to S8, and the F1, F2 and P-SHARED lane lines. Refreshed on 2026-12-23 from master `710d57c`.
- **P-LOG**, [#924](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/924) (Claude Code, FEATURE): **merged 2026-12-26** after the dry run, with an
  exact-head PASS and green CI. +LOG's sheet in his Layout B (night line, SAY IT TO DELTA, the 3 by 3 grid with Shot greyed while off,
  JUST LOGGED with Fix) and the +LOG hold row (Water at his last amount, Weigh-in, Delta; 5 s UNDO). Set ✓ waits on a TRAIN query.
- **Last trained, by muscle**, [#894](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/894) (Codex, FEATURE): TRAIN's home shows when he last trained each of the
  eight muscle groups. Merged 2026-12-23.
- **Watch-test brief**, [#898](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/898) (F1, docs, PROTECTED, **Gavin merges**): GRAYSON-WATCH-TEST-001, the one-night
  watch test.
- **YOU follow-ups**, [#900](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/900) (the YOU lane): WHEN starts at NOW each time, shot fixes keep focus, LOG ANOTHER keeps
  its ask.
- **DELTA-READS-001 addendum**, [#897](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/897) (docs, PROTECTED, **Gavin merges**): a sensitive flag for record kinds,
  built with slice A from Jan 4.
- **[#694](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/694)**, ASKS-COUNT-001: stale; needs a move to the next Dexie version and a fresh review before it can
  merge. Not on Next up.

## Merged since the last checkpoint

- **FUEL:** L18d [#879](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/879) (four buttons on FUEL's first row); Forms fixes [#895](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/895) (FP-M3, FP-M5, G1);
  P-FUEL slice 1 [#896](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/896) (the fix sheet's servings), slice 2 [#903](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/903) (Layout A's order, Fix labels)
  slice 3 [#905](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/905) (the window's one line, Food history's own view, Plan my meals row)
  slice 4 [#910](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/910) (water and the window side by side, SAVE FOR NEXT TIME, PUT AWAY as a hold)
  and slice 5 [#915](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/915) (the carried review notes, the water sheet from 16:30), the last: P-FUEL is done.
  P-TIME's first PR [#916](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/916) (one 24-hour clock, the typed time box, the decimal box; merged by its builder after an exact-head PASS).
  P-TIME's second PR [#917](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/917) (one day label on night shift, dated TODAY and YESTERDAY chips): P-TIME is done but A5's backup times, which wait for #913.
- **TRAIN (F1):** workout cards, brief [#881](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/881) and build [#889](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/889) with "I have 25 minutes".
- **F2:** brisk minutes, slice A [#882](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/882) and slice B [#886](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/886); NOT RIGHT? on the sleep page [#899](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/899) and its follow-up [#904](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/904); brisk follow-ups [#902](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/902), [#923](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/923); the wellbeing export guard [#913](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/913) and [#960](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/960); flaky tests [#963](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/963); run cue copy [#965](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/965); his brisk goal and pace on YOU › Steps [#971](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/971); Week Ahead's Coming up list (COMING-UP-001's part) [#1058](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1058), 2026-12-26.
- **TODAY lane:** plain words on shift [#884](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/884); MORE's Settings with Targets first [#888](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/888) (Y2, Y4, S4, S5).
- **YOU lane:** weight screen [#885](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/885), shot log [#887](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/887) and [#892](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/892), one search [#890](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/890), the weigh-in's WHEN row [#893](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/893).
- **Earlier, to `a3b2f25`:** L18c #857; F1's L2 with fixes #878 and #880, P-TRAIN-2, supersets, L13 and L14; F2's L6b
  and a wrong Garmin night; TODAY #860, #864, #869, #874; YOU #858. The build order's Feature lanes and Polish block
  rows link each one.

## Next action

1. Claude Code: P-LOG-2 (#918), A5's backup times (#962) and FUEL's failed-Log line (#961, #966) merged. Now Next up
   rows 5 to 7 (Gavin, 2026-12-25: "Build and grow Beyond as much as you can and merge everything"): L3a, the label
   photo, merged as [#975](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/975); the last 12-hour times merged as
   [#981](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/981); L4a, Delta's shift plan and the caffeine cutoff buzz, merged as
   [#980](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/980); L4b, every alert's name, line and time, merged as
   [#1017](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1017); L3's slice B, the barcode memory (Dexie v34), merged as
   [#1024](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1024) and [#1028](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1028). P-LOG [#924](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/924) merged 2026-12-26 after the dry run.
   Also on 2026-12-26: R4's chip ([#1071](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1071)), Your numbers parts 2 and 3
   ([#1076](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1076), [#1081](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1081))
   and a Gate A contrast-test flake fix ([#1079](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1079)). On 2026-12-27, after Gavin
   named the screens: D2 merged as [#1085](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1085) (a dosed task reads "Shot due" on
   TODAY and ORIENT) with follow-ups in [#1088](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1088) (the close card, a wider dose
   check, and D1's test that MESSAGES, the check-in card and ORIENT read one check-in; the trace found no bug); U10
   ([#1086](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1086)) and a FUEL flake fix ([#1087](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1087)) merged too.
   Still waiting: D4 and row 13 on #1043 and #1047 (merge Dec 31+) and #1013; the backlog's other ready rows open after Dec 29.
   A task titled with a medication name and no dose still shows; a "keep private" switch on tasks would cover it (Gavin's pick). Your numbers' `trainPrepMinutes` waits on F1's `TrainWindowLine.tsx`, `weeklyCalorieStep` on F2.
1a. Claude Code, queued: Next up row 18, Home repeats (four briefs from the 2026-12-30 scout, Gavin's "Brief all 4";
   backlog H1 to H4): repeat from when done first (repeat ends with it on Gavin's yes, H4 is P3), then rest until, then job steps. Briefs in
   [#1112](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1112).
2. F1: the TRAIN list (Feature lanes row 11). Done: the dry-run sweep fixes [#927](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/927), the rest alert test steadied [#933](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/933), and item 3, a lift's chart with EST. MAX, dates and his best estimated max ever (brief [#938](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/938), build [#939](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/939), screenshots in `screenshots/LIFT-PROGRESS-2026-12-25/`). Item 2, the progression rule (brief [#932](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/932)), is merged: [#948](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/948), PROTECTED, merged by F1 under Gavin's 2026-12-25 10:38Z "Merge with out me" (fresh exact-head PASS, green CI); review nits [#949](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/949). Item 4 (plates and warm-ups) is skipped for now: it is barbell only and his gym is machines. From the TRAIN audit (item 7), Gavin picked weekly sets per muscle and rep records ("Build both", 2026-12-25 07:12Z): both merged, [#943](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/943) and [#946](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/946) (briefs #942, #944; screenshots in `screenshots/WEEKLY-SETS-2026-12-25/` and `screenshots/REP-RECORDS-2026-12-25/`). Item 5, swap an exercise: SWAP leaves out equipment his gym doesn't have (brief [#950](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/950), build [#955](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/955), FEATURE, a view setting on this phone; screenshot in `screenshots/GYM-EQUIPMENT-2026-12-25/`). Item 6, his own photo on an exercise: merged, [#957](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/957) (PROTECTED, schema v33, YOUR PHOTO in HOW TO; F1 merged it under "Merge with out me"; screenshot in `screenshots/EXERCISE-PHOTO-2026-12-25/`). The audit's item 4, assisted chin-ups and dips, is a draft brief ([#958](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/958)): review found it reaches other lanes' record readers, so it waits for Gavin's call. Row 11's items are done apart from item 4, plates and warm-ups, skipped as above. From Gavin's 2026-12-25 20:41Z "Build and grow Beyond as much as you can and merge everything", F1 added the audit's limits list as SWAP's "Go easy on" line (a view setting on this phone; moves that ask a lot of a marked joint come last, marked, and nothing is hidden): [#973](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/973), [#977](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/977), [#985](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/985) (also SEARCH, ADD EXERCISE and the HOME twin) and [#989](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/989); the picker also says "Not at your gym" ([#1001](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1001)); photo follow-ups [#974](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/974). Screenshots in `screenshots/EASY-ON-2026-12-25/`. The assisted brief (#958) stays a draft (skipped for now). The block review's muscle split is in `src/engine/**`, outside F1's files, so it waits for Gavin's word. On 2026-12-26 the audit's finer groups landed: TRAIN's weekly sets split Arms and Legs by part this week ("Biceps 3 · Triceps 4"), [#1046](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1046), merged by F1 under "Merge with out me" (PROTECTED by the risk check for a new domain file; green CI, fresh exact-head PASS); screenshot in `screenshots/FINE-PARTS-2026-12-26/`. The audit's other open items need the engine or a pick: [GRAYSON-TRAIN-AFTER-DEC29](GRAYSON-TRAIN-AFTER-DEC29.md) ([#1049](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1049)) briefs them for after Dec 29.
3. F1: the watch-app test: #907 (watch app) and #911 (Health Bridge 0.19.0) wait for Gavin's merge; then he builds the app on his computer.
4. The TODAY and YOU Duet lanes: any fixes left on their own tabs, then P-LOG and P-SHARED (rule S7).
5. F2: two ready PRs held unmerged until after the Dec 28 dry run, merged on the coordinator's word from Dec 29:
   RESTORE-DRILL-001 [#1031](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1031) and NOT-RIGHT-001
   [#1038](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1038), each with two exact-head PASSes and green CI. F2 has no
   other unbuilt row; YOUR-NUMBERS's weekly calorie step in `targetProposal.ts` waits for F2's yes or moves to F2 (Next up row 12, after Dec 29).
6. F3, the third Duet feature lane (from 2026-12-26): approved rows no other lane owns, one small PR at a time.
   Merged: [GRAYSON-STARTER-HABITS-001](GRAYSON-STARTER-HABITS-001.md), one-tap habit starters
   ([#991](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/991)), and [GRAYSON-HOME-PEOPLE-EDIT-001](GRAYSON-HOME-PEOPLE-EDIT-001.md), EDIT and REMOVE with
   UNDO on Home and People ([#1019](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1019), PROTECTED, merged under "Merge with out me"). On hold:
   [GRAYSON-QUIT-BREATHE-001](GRAYSON-QUIT-BREATHE-001.md), draft [#1013](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1013) (habits and quitting wait for the mental health side).
   No approved row is left that F3 can take without another lane's files or a pick of Gavin's.

## Phone checks waiting (Mon Dec 14)

The five kept checks are listed in the build order's Phone checks section; the rest are retired. A test copy passed
all five on 2026-12-12 (checks 1, 2 and 5 against the code only, not tapped).

## Remaining risks

- Known flakes cost about 31 CI re-runs since Nov 23; FLAKES-006 (the Duet lane) takes the three open ones. When
  MetricPage002 next fails on CI, fix the race its trace names.
- The saved-link forwarding paths must keep working as screens move in Design 1.
- D1b's welcome is timed off the boot sequence's end; a new launch path that shouldn't get it joins App's skip list.
