# GRAYSON build order — the one queue each builder works from

- **Authorization:** Gavin, 2026-11-24. 07:02 CT: "first the hard pieces that other features plug into." 07:07 CT:
  "Yes. put this order into the briefs and write the TODAY split brief."
- **Operating plan:** Gavin, 2026-12-12, 22:27 CT, in his main chat, on the 16 picks of the GRAYSON operating plan:
  **"I also approve of all 16 of your suggestions."** Recorded in
  [GRAYSON-OPERATING-PLAN](../decisions/GRAYSON-OPERATING-PLAN.md). Picks 4 and 7 to 16 shape this file.
- **Rule:** build the hard pieces other features plug into first, then the quick ones that plug into them. Keep **one
  big TODAY change open at a time**, and **one Health Bridge (Android) change open at a time**.
- **This file wins** over any older "Order" line in a brief. Each queued brief's Order line now points here. When a
  row is built, it moves to [the done archive](archive/GRAYSON-BUILD-ORDER-DONE.md) with its PR numbers (pick 7).
  beyond-research, Gavin's planning chat, is the only planning home and keeps this file (pick 1); Gavin changes the
  order whenever he likes.

## Next up

Every builder starts here. A few rows, in order, each with its builder (pick 4), one or two for each lane. A builder takes the first row
with its name that isn't waiting; Gavin's picks change this list, never the standing line below. beyond-research
refills it as rows merge, so it never runs dry.

| # | Row | Builder | Waits on | Lane |
|---|---|---|---|---|
| T1a | **Talk to Delta, week 1, part A** ([GRAYSON-TALK-DELTA-001](GRAYSON-TALK-DELTA-001.md); Gavin, 2027-01-02: "Let's get it up and running properly today"): talks on Sonnet 5.6 (Haiku one tap away), the $20 cap on by default with Haiku from $17, "$x of $20 this month", the Console-limit message, and an append-only talk so a records refresh can't break Sonnet mid-conversation. **Talk to Delta rows come first** | Claude Code, "Project GRAYSON TRAIN builder" | its open #1130 merges or closes (both add a line to `settingsTransfer.ts`, rule S5) | PROTECTED: its builder merges after an independent exact-head PASS and green CI |
| T1b | **Talk to Delta, week 1, part B** (same brief): a Content-Security-Policy so page script can send the key only to Anthropic (backlog R9), and tests that the key never reaches a backup, an export or a log | Claude Code, "BEYOND TRAIN deep pass builder" | its open #1132 merges or closes; shares no file with T1a | PROTECTED: as T1a |
| T1c | **Delta as a companion** ([GRAYSON-DELTA-COMPANION-001](GRAYSON-DELTA-COMPANION-001.md)): Delta's own voice in every talk, Deputy mode on shift and Gavin mode at home, when it jokes, tonight's talk kept until the day rolls over or NEW TALK, talks default to the DELTA voice (the on-screen default stays MENTOR until his pick) | Claude Code, "Project GRAYSON TRAIN builder" | T1a merged (same files) | PROTECTED: as T1a |
| T2 | **Talk the night through** ([GRAYSON-TALK-NIGHT-001](GRAYSON-TALK-NIGHT-001.md)): TALK IT THROUGH on PLAN TONIGHT, one plan card at the end, `time_left` from the shift clock | Claude Code, "Project GRAYSON TRAIN builder" | T1c merged; Lane A's A3 done with `TonightPlan.tsx` | PROTECTED: as T1a |
| T3 | **Hands-free talk and TELL DELTA at 06:00** ([GRAYSON-TALK-HANDSFREE-001](GRAYSON-TALK-HANDSFREE-001.md)), two PRs | Claude Code, "Project GRAYSON TRAIN builder" | T2 merged | PROTECTED: as T1a |
| 1 | **TRAIN list** from item 2, the progression rule (Feature lanes row 11), after TRAIN's dry-run sweep fixes ([#927](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/927)); item 1, last trained by muscle, merged as [#894](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/894) | F1, the TRAIN feature lane (Gavin, 2026-12-24 20:56 CT: "Give TRAIN to F1"; Codex is off) | nothing | FEATURE; a row that changes a command, an event or stored data is PROTECTED |
| 2 | **The watch-app test**: a one-night Connect IQ proof, a tiny app on his watch that shows the current set and buzzes at rest's end, to decide whether the wrist is worth a new toolchain (Feature lanes row 12) | F1, the feature lane (TRAIN's files are F1's again from 2026-12-25, rule S3) | its brief, GRAYSON-WATCH-TEST-001, [#898](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/898), is merged; the watch app and his build steps are [#907](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/907) and Health Bridge 0.19.0 is [#911](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/911), both for Gavin's merge ([HARVEST-003](harvest/HARVEST-003.md) makes a new toolchain its own decision) | brief: Gavin merges; the test: PROTECTED (a new toolchain) |
| 3 | **TODAY's and YOU's last fixes**, each lane by its own count: for YOU, #858's known gaps (the night strip with no clock time when no shift is saved, the "· 16 days" change, the cave chips at 320 px); FP-W5 waits for P-TIME. YOU's follow-ups PR, [#900](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/900), merged 2026-12-23. Then **P-LOG** (+LOG in his Layout B) and **P-SHARED** (rule S7) | The TODAY and YOU Duet lanes | nothing: TODAY's [#884](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/884) and [#888](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/888) and YOU's [#885](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/885), [#887](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/887), [#890](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/890), [#892](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/892) and [#893](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/893) merged, and L18d merged, so the first lane to finish takes P-LOG | TODAY: PROTECTED (what TODAY shows); YOU, P-LOG and P-SHARED: FEATURE |
| 4 | **A wrong Garmin night on the sleep page**: NOT RIGHT? on a night in YOU's sleep sheet, the piece [#867](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/867) left for later ([GRAYSON-SLEEP-WRONG-001](GRAYSON-SLEEP-WRONG-001.md)); then **brisk minutes' follow-ups** from [#886](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/886)'s review: read brisk minutes only where YOU shows them and only today's hours, and check "Brisk 12 min" at 320 px, where it may wrap and grow all three tiles. Its next feature row is Gavin's pick, and so is where the goal and cadence rows go (rule S2) | F2, the second feature lane | NOT RIGHT? merged as [#899](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/899) on 2026-12-23; no open YOU PR changes `SleepMetricSheet.tsx`. Brisk slices A ([#882](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/882), his phone check passed) and B ([#886](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/886)) merged | NOT RIGHT?: PROTECTED; the follow-ups: FEATURE |
| 5 | **#1034's three review notes, one small follow-up**: in `bridgePlan.ts`, move `withHisWords`'s doc comment back above it and make its last sentence say an empty line falls back to BEYOND's words; in MORE › Alerts, say under the eating-window-open editor that a heads-up that would land in his sleep comes at the opening as "Eating window open"; and one test that builds a plan (lead 60, close 45) and checks `defaultTitleOf` against the titles `buildBridgePlan` gives, so the two can't drift | Claude Code | built on `claude/r5-1034-notes` (2026-12-26), merging after an independent exact-head PASS and green CI. [#1034](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1034) merged 2026-12-26 and no open PR changes `bridgePlan.ts`, `KeyMomentAlertEdit.tsx` or `KeyMomentAlerts.tsx`. No Health Bridge change, and no change to what any alert says or when it fires | FEATURE: the builder merges after an independent exact-head PASS and green CI |
| 6 | **Your numbers, part 1** ([GRAYSON-YOUR-NUMBERS-001](GRAYSON-YOUR-NUMBERS-001.md), sliced three ways here; this file wins): the registry (`domain/yourNumbers.ts`), the store and its validation (`beyond.yourNumbers.v1`, one new key at the end of `TRAVELLING_SETTINGS`), the reader, and the page, MORE › Settings › Your numbers, with its RESET, RESET ALL and "Changed … from …" lines. Its first editable group is Delta's two learning numbers (check-ins and workouts before Delta suggests anything, `application/delta.ts`), plus the brief's "Already editable elsewhere" links and its "Shown, not editable yet" rows. The Sleep, Training, Shift and timing, and Food groups come in parts 2 and 3 (row 12) | Claude Code | merged in [#1065](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1065) (2026-12-26) after an independent exact-head PASS and green CI. Before it: no open PR changes `delta.ts` or `MoreScreen.tsx`; [#1045](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1045), [#1038](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1038) and [#1013](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1013) also add a key to `settingsTransfer.ts`, so it adds one new line only and whichever merges second merges master in (rule S5). No Engine change, nothing on TODAY, FUEL, +LOG or TRAIN | PROTECTED (Delta's thresholds; a setting in the backup): its builder merges after an independent exact-head PASS and green CI, on Gavin's 2026-12-25 "Merge with out me" |
| 7 | **One suggested weekly focus for his goal** ([GRAYSON-WEEKLY-ACTION-001](GRAYSON-WEEKLY-ACTION-001.md)): the weekly review's focus options tied to his own targets (sessions from his plan, protein target days, weigh-ins, brisk days with his own daily goal), a number he sets on each, at most one marked "Suggested for your goal" with its why, USE THIS, never preselected, the receipt's honest line, and "This week's focus: … so far" at the top of REVIEW. MISSION-REVIEW-001's monthly panel (slice B) isn't built, so its "same as the Mission change" rule has nothing to match yet: the builder leaves a test that says so and skips it | Claude Code | built on `claude/weekly-action-001` (2026-12-26), merging after an independent exact-head PASS and green CI. Before it: brisk minutes merged ([#882](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/882), [#886](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/886)) and its goal lives on YOU › Steps ([#971](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/971)). No open PR changes `engine/weeklyReview.ts`, `domain/review/types.ts`, `weeklyReviewQueries.ts`, `WeeklyReviewPanel.tsx` or `WeeklyDashboard.tsx`, and the block review reads none of them. It changes no file in `src/ui/screens/weekly/**` (F2's and the Inside lanes') | PROTECTED (`engine/weeklyReview.ts` and the saved review's payload): its builder merges after an independent exact-head PASS and green CI, on Gavin's "Merge with out me" |
| 8 | **D2: a neutral line on TODAY's NEXT card** ([EVOLUTION-BACKLOG](EVOLUTION-BACKLOG.md) row D2): the card names a private health item on the glance screen; it says "Shot due" (or the existing "Shot day" label alone) and the detail is one tap away. Copy only; nothing about the record changes. A test that the card never shows the item's name | Claude Code (order: EVOLUTION-BACKLOG, Gavin 2026-12-26 "Merge both, all 5 yes" and the charter rules 13-18; after [#924](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/924) merges) | **done: [#1085](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1085), merged 2026-12-27** after Gavin named the screens (2026-12-27, "Send the screen details": TODAY's NEXT card and ORIENT's DUE TODAY card). A task whose title carries a dose reads "Shot due" there, and on TODAY's collapsed COMMITMENT row; the title shows once he opens it. The Close card's "Didn't get to" row and a wider dose check followed in the D2 follow-up PR | PROTECTED (what TODAY shows), P0 privacy: its builder merges after an independent exact-head PASS and green CI (pick B1) |
| 9 | **D1: one check-in, one number** (row D1): MESSAGES showed energy 3 while the check-in card showed 4 for the same check-in. Trace which record each reads, make both read the same one, and add a test that they always agree. A write bug, if the trace finds one, becomes its own row | Claude Code (order: EVOLUTION-BACKLOG, Gavin 2026-12-26 "Merge both, all 5 yes" and the charter rules 13-18; after [#924](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/924) merges) | **traced 2026-12-27, no bug found**: MESSAGES (`caveTonight.ts`), the check-in card (`todayRead.ts`) and ORIENT (`orientation.ts`) all read `getLatestCheckIn(activeDay.id)`, which leaves out rows a fix replaced; a fix issues a new recommendation, which re-reads MESSAGES. The two screenshots were 5 minutes apart (03:57 and 04:02). `tests/integration/checkInOneNumber.test.ts` (the D2 follow-up PR) pins all three to one number after a check-in, a fix, an undo and a second check-in | PROTECTED if it changes a read of stored data, else FEATURE; P0 data integrity (pick B1) |
| 10 | **R4: the shift-down chip's name** (row R4): `DEFAULT_BRIDGE` in `shiftDownBridgeStore.ts` ships a real name in its first chip; make it "Partner" and update `tests/shiftDownBridgeStore.test.ts` and `tests/browser/ShiftDownBridge.test.tsx`. A saved chip list stays as he saved it | Claude Code (order: EVOLUTION-BACKLOG, Gavin 2026-12-26 "Merge both, all 5 yes" and the charter rules 13-18; after [#924](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/924) merges) | **done: [#1071](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1071), merged 2026-12-26; the first default chip now says "Family"** (row 9; the dry run is done, Gavin ran it 2026-12-26) | FEATURE: the builder merges after an independent exact-head PASS and green CI |
| 11 | **D4: the check-in's answer, a preview** (row D4; [GRAYSON-CHECKIN-FACTS-001](GRAYSON-CHECKIN-FACTS-001.md): A picked and built, #1108): one line of plain facts against his usual ("Stress 1, lower than usual. Energy near your usual.") in place of the verdict cards, folding Delta, the recommendation and MESSAGES into one, and one optional step only when something is clearly off. Preview only (360 px mockup or screenshots) for Gavin's direction; the Engine stays the single recommendation authority. The check-in first; the Close and the weekly review reuse its line later | Claude Code (order: EVOLUTION-BACKLOG, Gavin 2026-12-26 "Merge both, all 5 yes" and the charter rules 13-18; after [#924](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/924) merges) | row 10; [#1043](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1043) and #1047 (`recommendationCopy.ts`, `capacityCopy.ts`, the check-in files, merge Dec 31+) merged before any build | the preview: docs; the build: PROTECTED (how the recommendation is said), his look at the preview first |
| 12 | **Your numbers, parts 2 and 3**: part 2 is the brief's slice A, Sleep and Training (`sleepStreak.ts`, `findings.ts`, `stall.ts`, `progression.ts`, `coachCards.ts`, `restMemory.ts`, `systemStatus.ts`); part 3 is slice B, Shift and timing and Food (`shiftChange.ts`, `logTimes.ts`, `alertness.ts`, `shiftSleepPlan.ts`) and the learning out-of-date days. Each is one PR, with each Engine function taking the number as a parameter whose default is today's constant | Claude Code | part 2 (Sleep and Training) **merged** as [#1076](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1076) on 2026-12-26; part 3 (Shift and timing, and learning's out-of-date weeks) **merged** as [#1081](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1081) on 2026-12-26. **Row done**, apart from the two numbers below. Gavin ran the Dec 28 dry run early and approved row 8 on 2026-12-26. Every reader takes its number as a parameter defaulting to today's constant; red and amber sleep are kept in order. Two part-3 numbers wait on other lanes' files: TRAIN's "done 2 h before your shift" line (`trainPrepMinutes`, F1's `TrainWindowLine.tsx`) and the weekly calorie step (F2's `targetProposal.ts`) | PROTECTED (Engine thresholds): its builder merges after an independent exact-head PASS and green CI, while Gavin's "Merge with out me" stands |
| 13 | **Fix sleep, weight, check-ins and sets by telling Delta** ([GRAYSON-TELL-DELTA-FIX-001](GRAYSON-TELL-DELTA-FIX-001.md)), then **the one-tap caffeine log** ([GRAYSON-CAFFEINE-LOG-001](GRAYSON-CAFFEINE-LOG-001.md), log only). After both, **Delta offers to change a number after the same fix three times** ([GRAYSON-TEACH-DEFAULTS-001](GRAYSON-TEACH-DEFAULTS-001.md)) | Claude Code | each waits on files other lanes hold now. TELL-DELTA-FIX: [#1047](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1047) (`alfredTools.ts`, `alfredActions.ts`, `checkInCorrectionCommands.ts`) merges first. CAFFEINE-LOG: [#924](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/924) (`RecordSheets.tsx`), #1047 (`commands.ts`, `types.ts`, `historyCopy.ts`) and [#1013](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1013) (`logVoids.ts`) merge or close first. TEACH-DEFAULTS: all three Your numbers parts and NOT-RIGHT-001 ([#1038](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1038), held to after Dec 28) merged | PROTECTED (each): its builder merges after an independent exact-head PASS and green CI, while Gavin's "Merge with out me" stands |
| 14 | **The shift timeline** ([GRAYSON-SHIFT-TIMELINE-001](../decisions/GRAYSON-SHIFT-TIMELINE-001.md), Gavin's pick 2026-12-28: "Build the shift timeline"; on the mockup, "I approve. Make it happen."). Slice A: the shift starts and ends by schedule when nothing is tapped, STAYING LATE, "Ended at 06:00?" KEEP/FIX, and the new shift card (merged, [#1092](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1092)). Slices B and C fold into the Night Loop (row 15): B's alert and tag go with the 06:00 debrief, and C's weekly line with Delta notices. Slice B: the 05:45 key-moment alert and the CALM / NORMAL / BUSY night tag. Slice C: YOU › NIGHTS, one pattern line in the weekly review, and the real end time moving shift-down and the sleep window. Later, not now: Garmin data on saved nights, comparing two nights. | Claude Code | — | PROTECTED |
| 15 | **The Night Loop** (Gavin, 2026-12-28: "Build the Night Loop"; it supersedes L7's hold until Design 1). Piece 1, the 16:30 briefing: [GRAYSON-NIGHTPLAN-001](../decisions/GRAYSON-NIGHTPLAN-001.md) L7a, with PLAN TONIGHT ›, the draft built from his data, ADD TO MY NIGHT and UNDO, the sleep lock in the command, and the room line (merged, [#1094](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1094)). Then Delta's night_plan proposal from talk (merged, [#1102](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1102)). Piece 2: the 06:00 debrief THE NIGHT, with the night against the plan, the CALM / NORMAL / BUSY tag, then shift-down and sleep (merged, [#1105](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1105)), and row 14's Shift ending alert, off by default (merged, [#1107](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1107)). Piece 3: Delta notices in the weekly review, facts, no scores ([GRAYSON-NIGHT-NOTICES-001](../decisions/GRAYSON-NIGHT-NOTICES-001.md), [#1109](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1109)). Demo Wed Dec 30: anything not solid by Tue Dec 29 stays unmerged until after it. | Claude Code | — | PROTECTED |
| 16 | **The TRAIN deep pass** ([briefs](briefs/train-deep-pass/README.md); Gavin, 2026-12-28): TDP-1, the 1.5-mile run phase, merged as [#1097](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1097); TDP-2, lifts and runs on one training week, merged as [#1100](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1100); TDP-3, cardio for the cut, merged as [#1101](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1101); TDP-4, exercise pictures, merged as [#1104](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1104). Small cardio fixes from #1101's review: [#1106](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1106) | Claude Code, the TRAIN builder | nothing | PROTECTED (stored plans) |
| 17 | **Delta next** ([briefs](briefs/delta-next/README.md); Gavin, 2026-12-28 07:04Z: "Queue the Delta builds"): DN-3 standing orders with end dates, DN-1 drafts from his own nights, DN-2 what Delta knows on one page with a Used line, DN-4 one heads-up in the 16:30 briefing, in that order | Claude Code, the Night Loop's builder | row 15's pieces 2 and 3 (the 06:00 debrief and Delta notices) merged; one TODAY PR at a time | PROTECTED |
| 18 | **Home repeats** (backlog H1 to H4; Gavin, 2026-12-30 13:44Z, to the weekly scout: "Brief all 4"), in this order, one Home PR open at a time: [GRAYSON-HOME-FROM-DONE-001](GRAYSON-HOME-FROM-DONE-001.md), a job's next date counts from when he did it (merged, [#1126](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1126); REST merged too, [#1127](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1127)), and [GRAYSON-HOME-REPEAT-ENDS-001](GRAYSON-HOME-REPEAT-ENDS-001.md), a repeat ends on a date or after N times (backlog H4 is P3; Gavin's yes, 2027-01-01 13:44Z: "Build it"; builds after STEPS, [#1132](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1132)); then [GRAYSON-HOME-REST-001](GRAYSON-HOME-REST-001.md), REST UNTIL spring, fall or a date; then [GRAYSON-HOME-STEPS-001](GRAYSON-HOME-STEPS-001.md), steps that start fresh each repeat | Claude Code | rows 14 to 17 come first; REPEAT-ENDS waits on STEPS (#1132) merging; no open PR changes `homeCommands.ts`, `HomePanel.tsx`, `PlaceEdits.tsx` or `materializeNextOccurrence` (none on 2026-12-30) | FROM-DONE, REPEAT-ENDS and STEPS: PROTECTED (additive field or next-occurrence rule), merged by the builder after a fresh exact-head PASS and green CI (DEV-FLOW-002 Autonomous evolution, item 3); REST: FEATURE |

## Standing builder line

Gavin's main chat sends this same line to Claude Code's "Project GRAYSON TRAIN builder" chat when he says "go" (picks
4 and 5). It never changes; Next up does.

```
Standing line: fetch fresh origin/master and read Next up at the top of docs/agent/GRAYSON-BUILD-ORDER.md. Take the first row whose builder is Claude Code and that isn't waiting, and build it under docs/agent/DEV-FLOW-002.md in a slice you can finish this sitting. Merge it yourself when the rules allow; otherwise leave it ready for Gavin's merge. Update that row and docs/agent/CURRENT_CHECKPOINT.md, then take the next Claude Code row. Stop and say why when no Claude Code row is ready, a row needs Gavin's pick, or your usage is running low.
```

### Feature lane lines (Gavin, 2026-12-13: "Yes, set it up"; sprint rows, 2026-12-14; refreshed 2026-12-22)

Gavin's main chat starts each feature lane as a Claude Duet thread with its line, and adds his work nights and nights
off for the weeks ahead (they stay out of this public file). F1's TRAIN rows and F2's three rows are merged; TRAIN
was Codex's from 2026-12-14 and is F1's again from 2026-12-25 (Feature lanes row 11), so these lines carry each lane's next rows. P-SHARED's line is for
whichever Duet polish lane takes it (rule S7). Codex's TRAIN line went from Gavin's main chat to "GRAYSON TRAIN Codex" (Codex is off from 2026-12-25);
its list is Feature lanes row 11.

```
F1 lane line: you are BEYOND's first feature builder (F1). Fetch fresh origin/master and read docs/agent/GRAYSON-BUILD-ORDER.md: Next up, How builders work (F1's files), Sprint rules and Feature lanes rows 11 and 12. TRAIN's files are F1's again from 2026-12-25 (Gavin: "We will just use Claude code. I will only be using you for now", then "Give TRAIN to F1"; rule S3). Build Codex's TRAIN list (row 11) from item 2, one small PR each under docs/agent/DEV-FLOW-002.md; item 2's brief is GRAYSON-PROGRESSION-RULE-001, whose build has Gavin's yes (2026-12-25). The watch-app test (row 12) waits for Gavin's merge of #907 and #911 and his computer build. Open no Health Bridge PR while another is open (rule S1). Every PR gets an independent exact-head review, 360 px screenshots of every screen it changes and a phone check of three taps or fewer. Self-merge FEATURE and ROUTINE PRs after green CI and a fresh exact-head PASS; anything PROTECTED under docs/agent/DEV-FLOW-002.md (for example a change to a command, an event or stored data) goes on Gavin's merge list, except while his 2026-12-25 10:38Z word stands ("Merge with out me. The goal is progressing and using all of our usage up since reset is today. I want all of it used up while making a ton of progress and improvements"): then F1 merges PROTECTED TRAIN PRs too, after green CI and a fresh exact-head PASS, and still needs his pick before building an item that isn't on row 11. Line PROTECTED PRs up for his merge sittings on work nights otherwise. Update your row and docs/agent/CURRENT_CHECKPOINT.md. Stop and say why when a row needs his pick, a file belongs to another lane, or your usage runs low.
```

```
F2 lane line: you are BEYOND's second feature builder (F2). Fetch fresh origin/master and read docs/agent/GRAYSON-BUILD-ORDER.md: Next up, How builders work (F2's files) and Sprint rules. Brisk minutes slices A (#882) and B (#886) are merged. Finish SLEEP-WRONG-001's NOT RIGHT? on the sleep page (#899) for Gavin's merge, then build the two follow-ups #886's review left, under docs/agent/DEV-FLOW-002.md as one small FEATURE PR in F2's files: read brisk minutes only where YOU shows them and only today's hours, and check "Brisk 12 min" at 320 px, where it may wrap and grow all three tiles. A change in BodyDashboard.tsx's Steps lines waits until no YOU PR that changes that file is open (rule S2). Then stop and ask for your next row; where the goal and cadence rows go is Gavin's pick (rule S2). Change only F2's files. Every PR gets an independent exact-head review, 360 px screenshots of every screen it changes and a phone check of three taps or fewer before it reaches Gavin. Line PRs up for his two merge sittings on work nights; on his nights off, open PRs only. Update your row and docs/agent/CURRENT_CHECKPOINT.md. Stop and say why when a row needs his pick, a file belongs to another lane, or your usage runs low.
```

```
P-SHARED lane line: you are the Duet polish lane taking P-SHARED, the fixes in files no tab owns. Fetch fresh origin/master and read docs/agent/GRAYSON-BUILD-ORDER.md: Next up and Sprint rules (rule S7 lists the fixes and the files) and docs/agent/GRAYSON-POLISH-001.md, Shared files. Start only after your own tab's last PR has merged. Build it under docs/agent/DEV-FLOW-002.md as one small FEATURE PR: Delta's sheet as dark option cards with spacing (D1) and one red button on first open (A7), and anything else rule S7 lists by then. Change only the files rule S7 names; the YOU lane's one-search PR (#890) has merged, so OperatorHeader.tsx is open to you where S7 allows. The PR gets an independent exact-head review, 360 px screenshots of every screen it changes and a phone check of three taps or fewer before it reaches Gavin. Line it up for his merge sittings on work nights; on his nights off, open it only. Update the P-SHARED row and docs/agent/CURRENT_CHECKPOINT.md. Stop and say why when a fix needs his pick or a file belongs to another lane.
```

## How builders work (operating plan, 2026-12-12)

- **One builder per tab (pick 15), five lanes from 2026-12-13, sprint mode from 2026-12-14.** Claude Code is the
  standing builder, on FUEL (L18c, L18d and Forms fixes merged; P-FUEL now), then P-TIME and P-LOG-2. TRAIN was
  Codex's from 2026-12-14 and is F1's again from 2026-12-25 (Feature lanes row 11). P-LOG (+LOG, his Layout B) and P-SHARED (the shared-file fixes) go to the first polish Duet
  lanes to finish their tabs, as [Sprint rules](#sprint-rules-where-lanes-meet-2026-12-14) S7 says. Four Claude Duet threads, started from Gavin's main
  chat, each build on their own branch, under DEV-FLOW-002 like any Builder: two polish lanes (TODAY and YOU) and two
  feature lanes (F1 and F2):
  - **The Duet lane: TODAY** (Gavin, 2026-12-13, in his main chat: **"Start TODAY build"**). Its TRAIN PRs all
    merged: [#849](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/849),
    [#851](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/851),
    [#852](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/852) (FLAKES-006),
    [#854](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/854) and
    [#856](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/856). It may change `src/ui/screens/today/**`,
    `tests/browser/helpers/todaySettled.ts`, tests that cover only TODAY,
    `docs/agent/screenshots/GRAYSON-POLISH-001/today/` and the P-TODAY lines of its brief. It may import
    `src/application/**` and `src/ui/components/**` (FP-M11 reuses L18b's `MealRepeat.tsx` and `mealRepeat.ts`, and
    FP-T10 the existing `markEatingWindow(boundary, at)`) but never edits them (L18c, [#857](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/857), is changing
    `MealRepeat.tsx`); a fix that needs one goes back on Next up for Claude Code. It never touches `src/app/App.tsx`,
    `src/ui/screens/body/**`, `src/ui/screens/train/**`, `src/engine/**`, `src/persistence/**` or Health Bridge.
    D1 (Delta's sheet, `AlfredSheet.tsx`) is P-SHARED's now (S7). `src/ui/screens/today/SleepMetricSheet.tsx` is YOU's
    sleep sheet; [#858](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/858) merged, so the TODAY lane asks before
    changing it. P-TODAY is PROTECTED: independent exact-head review and Gavin's merge. **From 2026-12-14** (P-TODAY 1
    to 3 and the flip line merged: #860, #864, #869, #874): its last TODAY fixes, then MORE's Settings fixes in the
    Settings block of `src/ui/screens/more/MoreScreen.tsx` only, after the YOU lane's one-search PR merges (S4). Both
    merged ([#884](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/884), [#888](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/888)); next, any TODAY fixes left, then P-LOG or P-SHARED (S7).
  - **The YOU Duet lane: YOU** (Gavin, 2026-12-13, in his main chat: **"852 is merged. Start the YOU builder now."**).
    It builds P-YOU, for Gavin's merge, while Claude Code builds L18c, L18d, Forms fixes and P-FUEL. Its first PR,
    [#858](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/858), merged 2026-12-13, and [#885](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/885), [#887](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/887), [#890](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/890), [#892](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/892) and [#893](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/893) on
    2026-12-14; next, its last YOU fixes (Next up row 3), then P-LOG or P-SHARED (S7). `src/ui/screens/more/ShotLogSettings.tsx` is YOU's from 2026-12-14.
  - **F1, the TRAIN feature lane** (Gavin, 2026-12-13, in his main chat: **"We can actually start feature
    implementation now."**, then **"Yes, set it up"**). Rows: L2, P-TRAIN-2, the supersets brief, supersets and moving
    an exercise mid-workout, L13, L14 and the workout cards ([#889](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/889)), all merged by 2026-12-14. From 2026-12-14 to
    2026-12-24 TRAIN's files were Codex's (Feature lanes row 11); from 2026-12-25 they are F1's again (Gavin: "Give
    TRAIN to F1"; rule S3), and F1 builds row 11 from item 2 beside the watch-app test (row 12). TRAIN's files: `src/ui/screens/train/**`, `src/domain/workout/**`, the
    workout, running, stretch and run-cue files in `src/application/` (`runCueBridge.ts`, `stretchSession.ts`,
    `trainQueries.ts`, `trainHistoryQueries.ts`, `workoutFixCommands.ts`, `runningQueries.ts` and new workout-note
    files), `src/ui/components/QuickTags.tsx` (R4), `src/persistence/settingsTransfer.ts` (L14's routine notes) and
    `android/health-bridge/**` until L2 merged (F2's from 2026-12-14, S1). It never touches `src/app/App.tsx`, TODAY, FUEL, YOU, `BodyScreen.tsx`
    or `src/engine/**`.
  - **F2, the second feature lane** (same words). Rows: L6b ([#863](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/863), merged), a wrong Garmin night (SLEEP-WRONG-001,
    [#867](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/867), merged), brisk minutes (BRISK-001, slices A [#882](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/882) and B [#886](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/886) merged 2026-12-14). It owns `src/engine/plateau.ts` (new), `src/engine/strengthGuardrail.ts`, `src/application/plateauQueries.ts`
    (new), `strengthGuardrailQueries.ts`, `targetProposal.ts`, `weeklyQueries.ts`, `src/ui/screens/weekly/**`,
    `src/ui/screens/more/NutritionTargetsSettings.tsx`, the sleep import files (`domain/health/sleepImport.ts`,
    `externalSleepQueries.ts`, `externalSleepCommands.ts`, `garminSleep.ts`, `wholePictureQueries.ts`),
    `domain/health/activityImport.ts`, `measuredQueries.ts`, `src/ui/screens/health/ImportedSleepEvidence.tsx` and
    `src/ui/screens/review/WeekInNumbers.tsx`. Three of its pieces sit in other lanes' files, so they wait:
    SLEEP-WRONG's change to `src/ui/screens/today/SleepMetricSheet.tsx` (YOU's sleep sheet) waits for every YOU PR that
    changes it to merge, and builds the application side first (done, #867); BRISK's Steps lines in
    `BodyDashboard.tsx`'s health block follow S2; BRISK's slice A is a Health Bridge change (S1). It never touches `App.tsx`,
    TODAY's other files, TRAIN, FUEL or `BodyScreen.tsx`.
  - **Health Bridge, one PR at a time.** L2 (F1) merged with its fixes (Bridge 0.17.2), then BRISK's slice A (F2,
    [#882](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/882), Bridge 0.18.0), and his phone check of 0.18.0 passed. No Bridge PR is open, so the next lane to need
    `android/health-bridge/**` holds it until its PR merges and his phone check passes (S1).
  - **Shared by the feature lanes, Codex and Claude Code:** `src/domain/common/types.ts` (event types), the persistence
    validation files, `src/ui/screens/history/historyCopy.ts` and Delta's context files in `src/application/alfred/`.
    Add new entries only (a new event type at the end of its list, a new case, a new line); change an existing one only
    after the other lanes' open PRs merge. No lane adds a Dexie version or changes `src/persistence/db.ts` without
    Gavin's pick.
- **The file rule for three lanes.** TODAY's files are its own, so the TODAY lane meets the others only in shared
  stylesheets and tests (below). FUEL and YOU both live in `src/ui/screens/body/BodyScreen.tsx`, but in separate
  parts of it, so both run now under this rule:
  - **YOU's parts of `BodyScreen.tsx`:** the YOU page (the `overviewOnly` return, from `const weighIns` to its closing
    `</div>;`), the weigh-in sheet (`weightSheetContent`), the sleep sheet (`sleepSheetContent`), and existing lines
    that serve only weight, sleep or the YOU page. New YOU state and handlers go in one new block just above
    `const weighIns`.
  - **FUEL's parts, Claude Code's:** `mealSheetContent`, `waterSheetContent`, the protein sheet, the `fuelOnly`
    return, and the meal, water, protein and saved-meal state and handlers. L18c's put-away and UNDO live here.
  - **Shared, so neither edits them while the other's PR is open:** the component's props list, the `dashboard`
    helper, `handleUndoLog`, `refresh` and other handlers both use. A PR that needs one waits for the other's open PR
    to merge, then makes the change. FP-W1 needs none: its UNDO button calls the existing `handleUndoLog("BODYWEIGHT")`.
  - **Other files.** YOU's: `BodyDashboard.tsx`'s health block only (FUEL's water and nutrition blocks are Claude
    Code's), `DataHome.tsx`, `CaveVitals.tsx`, `NotFullyLoggedRow.tsx` and `notFullyLogged.css` (also shown in FUEL's
    Food history, so Claude Code leaves them alone until P-YOU merges), `WeightTrend.tsx`, `BodyProgress`, the sleep
    metric sheet, `ShotLog.tsx`, `ShotMover.tsx`, `src/ui/youAreas.ts`, and for the one-search item `SystemsHome.tsx`
    and `MoreScreen.tsx`'s search box only. Claude Code's: `LogEntrySheet.tsx`, `RecordSheets.tsx`, `FoodHistory.tsx`,
    `DailyChecksScreen.tsx`, `EatingWindowSetup.tsx` and `fuelMeals.css`. The YOU lane never touches
    `src/app/App.tsx`, `src/application/**`, `src/engine/**`, `src/persistence/**`, TODAY, TRAIN or Health Bridge.
  - **Stylesheets all three use** (`global.css`, `suitPolish.css`, `bodyDashboard.css`): add new rules at the end
    under a comment naming the tab; change an existing shared rule only after the other lanes' open PRs merge.
  - **TRAIN's files** (F1's list above) are F1's from 2026-12-25; no other lane edits them. P-TIME changes no
    TRAIN file: TRAIN's builder switches TRAIN's text to P-TIME's shared helpers in its next PR after P-TIME merges.
  - **+LOG (P-LOG, his Layout B):** the lane that takes it changes only `RecordSheets.tsx`'s `target === "log"` block,
    `logSheet.css`, a new `QuickLogRow` and the +LOG button's hold in `App.tsx`'s nav block, after L18d merges. The
    MEAL sheet and the rest of `RecordSheets.tsx` stay Claude Code's.
  - **Tests:** each lane puts new tests in new files named for its tab; in a shared test file (`BodyScreen.test.tsx`,
    `BodyDash001`, `RedesignBody`, `BodyPrimaryNavigation`, and app-wide ones like `Audit.test.tsx`) each changes only
    its own tab's cases. A TODAY change that breaks another tab's test fixes that test's TODAY step only.
  - **Whoever merges second** merges fresh master into its branch (no rebase or force-push), keeps the first PR's lines,
    reruns the full suite and retakes its 360 px screenshots before it is merged. It also re-taps L18d's "Change
    targets in YOU", which must still land on Targets in YOU › Settings.
  - YOU rows that need a Claude Code file wait for a later YOU PR after that file's row merges. FP-W7 needed none: #885
    builds it with the weigh-in sheet's own fix and opens no `LogEntrySheet.tsx`. FP-T6 goes with P-TRAIN-2 to F1.
- **Codex is off from 2026-12-25** (Gavin, 2026-12-24: "We will just use Claude code. I will only be using you for
  now"); builders are Claude Duet threads and Claude Code only. Until then Codex was backup only (pick 3), and from
  2026-12-14 to 2026-12-24 "GRAYSON TRAIN Codex" built Feature lanes row 11 in TRAIN's files, which are F1's again.
- **One-sitting slices (pick 13).** Claude Code takes slices it can finish in one sitting, started when Gavin wakes on
  a work night so the PR is ready the next evening. When usage runs out it waits for the reset.
- **Pick-record PRs merge themselves (pick 6).** A docs-only PR that only writes down Gavin's own pick merges after
  green CI, under DEV-FLOW-002's "Pick-record PRs" amendment of 2026-12-12 ([DEV-FLOW-002](DEV-FLOW-002.md)).
  New briefs and new scope still go to him.
- **Every PR ends with a phone check (pick 12):** a "Phone check" of three taps or fewer, and test-browser screenshots
  at phone width of every screen it changes. Gavin checks them in a batch on friction night; non-Protected PRs don't
  wait on his check.
- **Work-night rhythm (Gavin, 2026-12-13: "Yes, set it up").** Every PR from every lane reaches him already reviewed
  (an independent exact-head review), with its phone-width screenshots and its phone check of three taps or fewer.
  On his work nights he merges and phone-checks in two short sittings, early and late in the shift, so builders line
  their PRs up for those. On his nights off builders keep working but only open PRs, so a stack is ready for his next
  shift and nothing asks for him while he sleeps. Non-Protected PRs still merge under DEV-FLOW-002's delegation.
- **Every new screen has a home** in TODAY, FUEL, +LOG, TRAIN or YOU. Its brief names the tab and the path of at most
  two taps, as recorded in [NAV-002](../decisions/NAV-002.md).

## Sprint rules: where lanes meet (2026-12-14)

Gavin, 2026-12-13, 23:37 CT, in his main chat: **"Well let's enter sprint mode and get after it"**. Six lanes run at
once: Claude Code on FUEL, the TODAY and YOU Duet polish lanes, F1 and F2, and P-LOG or P-SHARED for whichever polish
lane finishes first. From 2026-12-14 to 2026-12-24 Codex built TRAIN beside them (Feature lanes row 11); from 2026-12-22 F1
builds the watch-app test, and from 2026-12-25 TRAIN too. Each rule below names a real file both sides would touch and which lane goes first. These add to
How builders work; every rule there still holds (one Health Bridge PR open at a time, Codex and Claude Code never on
the same files, Gavin merges every PROTECTED row, whoever merges second merges master in).

- **S1. Health Bridge: one Bridge PR, one build waiting on him.** Done for slice A: it merged ([#882](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/882), 0.18.0,
  versionCode 23) after his recheck of 0.17.2, and his phone check of 0.18.0 passed. From 2026-12-22 no Bridge PR is
  open. The next lane to open one (the watch-app test, if its brief needs the Bridge) holds `android/health-bridge/**`
  until that PR merges and his phone check passes, bumps the version from 0.18.0, and asks him to install only one
  build at a time. A rest-alert fix that Gavin calls urgent goes first; the other PR then merges master in after it.
- **S2. BRISK slice B and the YOU lane.** Done: slice B ([#886](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/886)) merged on 2026-12-14 after YOU's [#885](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/885) and
  [#887](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/887). F2 still owns the Steps lines of `BodyDashboard.tsx`'s health block (`stepsSoFar`, the `<Tile id="steps"`
  block and the steps detail it opens); a PR from either lane that changes them waits until no PR of the other lane that
  changes `BodyDashboard.tsx` is open, and if both are ready at once, YOU's goes first. "MORE · Your numbers" doesn't
  exist (YOUR-NUMBERS-001, row E9, is parked). Where the goal and cadence rows go was Gavin's pick: done, on YOU ›
  Steps under the brisk chart ([#971](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/971), 2026-12-25; `docs/decisions/BRISK-SETTINGS.md`).
- **S3. TRAIN's builder and the lanes that read TRAIN: TRAIN's queries stay as other lanes read them.** TRAIN's files
  were Codex's from 2026-12-14 to 2026-12-24 and are F1's again from 2026-12-25 (Gavin: "Give TRAIN to F1"); F1 builds
  Feature lanes row 11 in them. `src/application/trainQueries.ts` is TRAIN's builder's, and other lanes' files import it: TODAY's `todayActions.ts`, `todayRead.ts` and `TodayScreen.tsx`, F2's
  `weeklyQueries.ts` and `wholePictureQueries.ts`, and the shared `alfred/alfredTools.ts`. TRAIN's builder adds new functions or new
  files (as the workout cards did, `WorkoutCards.tsx` and `src/domain/workout/workoutCards.ts`), and never
  changes the name, arguments or meaning of an export another lane's file imports; if it must, it stops and asks, and
  an open PR of the lane that imports it merges first. TODAY's START into TRAIN's live
  workout stays as it is. TRAIN's builder doesn't edit `src/ui/screens/more/ExerciseLibraryScreen.tsx` (MORE shows it too). A TODAY
  test that a TRAIN PR breaks, TRAIN's builder fixes on its TRAIN step only. The TODAY lane's count of done and left is docs only and
  touches no TRAIN file.
- **S4. MORE's `MoreScreen.tsx` and `SystemsHome.tsx`.** Done: YOU's one-search PR ([#890](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/890)) removed the "Find a
  screen or action" box and left a command-search test helper, then TODAY's Settings PR ([#888](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/888)) moved Targets to
  the top of Settings (Y4). New tests use that helper; the TODAY lane changes only the Settings block of
  `MoreScreen.tsx`.
- **S5. YOU's PRs and Claude Code's FUEL rows: each stays in its own parts.** L18d
  ([#879](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/879)) and Forms fixes (merged) and P-FUEL change FUEL's parts of
  `BodyScreen.tsx`, `BodyDashboard.tsx`'s water card (#879), `RecordSheets.tsx`, `LogEntrySheet.tsx` and
  `DailyChecksScreen.tsx`. YOU's PRs stay in YOU's files: the weight screen (YOU's existing parts of `BodyScreen.tsx`, such as
  `weightSheetContent`, plus `BodyProgress`, `WeightTrend.tsx` and `InsightsExplorer.tsx`), `ShotLog.tsx`,
  `ShotMover.tsx`, and `src/ui/screens/more/ShotLogSettings.tsx` (YOU's from today, for FP-S4 and FP-S5). They open
  nothing in `RecordSheets.tsx` or `LogEntrySheet.tsx`: FP-W7 (FIX on a weigh-in row) uses the weigh-in sheet's own
  fix in #885. FP-S1's "log another?" reuses L18b's `MealRepeat.tsx` by import only; if it needs a
  change in `src/application/`, that piece goes to Claude Code after P-FUEL. If the YOU PR needs one of
  `BodyScreen.tsx`'s shared parts (props, `dashboard`, `handleUndoLog`, `refresh`), it waits for any open P-FUEL PR
  that changes `BodyScreen.tsx` to merge.
- **S6. P-TIME's shared helpers: Claude Code adds them, each lane switches its own tab.** The old gate, "no P-YOU or
  P-TODAY PR open", may never come now that both lanes keep going, so P-TIME works like this. Its first PR adds new
  files only for the shared pieces (the 24-hour formatter beside `src/ui/formatDate.ts`, the typed 24-hour time box
  and a decimal number box in `src/ui/components/`) and switches Claude Code's own files and files no lane owns: FUEL,
  +LOG's MEAL sheet, `RecordSheets.tsx`, `LogEntrySheet.tsx`, `EstimateFields.tsx`, and MORE's backup and other
  screens (A5's 24-hour backup times). Its second PR adds the shared lived-day label (A3) and FP-M6 the same way:
  `describeLivedDay` lives in TRAIN's `src/ui/screens/train/trainCopy.ts`, so P-TIME copies it into the new shared file and
  leaves `trainCopy.ts` alone. After each merges, each lane switches its own tab in its next PR: TRAIN's builder points `trainCopy.ts`
  at the shared label, the YOU lane switches `youCopy.ts` (with FP-W5), the TODAY lane switches `TodayScreen.tsx`
  (both import the label from `trainCopy.ts` today), and F2 its weekly screens, so two copies don't drift apart. P-TIME still starts after P-FUEL
  and changes no file another lane owns. If a record would have to move to another day, that's PROTECTED: stop and
  ask Gavin.
- **S7. P-SHARED, the fixes in files no tab owns.** Of the eight audit rows the TODAY lane found in shared files:
  - **Folded into P-TIME (S6):** one day label (A3), 24-hour backup times (A5), and the time and number boxes (FP-T1,
    with the decimal box that FP-M4, FP-W4 and FP-M13 then use on their own tabs).
  - **Each tab on its own rows:** the Fix label on logged rows (A2), matching TRAIN's from
    [#856](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/856) (the word Fix, small, at the row's right), with
    any new style at the end of the shared stylesheet under its tab's comment: FUEL in P-FUEL, YOU with FP-S2 and
    FP-W7, +LOG in P-LOG's Just logged, TODAY in the TODAY lane's next PR. TRAIN has it.
  - **P-SHARED, one small PR:** Delta's sheet as dark option cards with spacing (D1, moved here from P-LOG-2 so it
    lands before the Dec 28 dry run) and one red button on first open (A7: one red while the welcome sheet shows over TODAY;
    the builder's default is the sheet's Got it in the outline style, so TODAY's START DAY stays the one red). Files: `src/ui/components/AlfredSheet.tsx`,
    `src/ui/components/WelcomeSheet.tsx` and `welcomeSheet.css`, and their tests. P-LOG's Tell Delta opens Delta's
    sheet but doesn't restyle it, so the two can run in different lanes at once.
  - **Stay with Design 1:** the Delta mark on the ask button (A9) needs the mark itself, which Design 1 slice B makes
    (there's no Delta mark in the code yet), and "Delta, never Alfred" everywhere (A1, D2) ships with slice E, as
    [GRAYSON-POLISH-001](GRAYSON-POLISH-001.md) records. If Gavin says to bring the two Alfred words in P-SHARED's
    own files forward (the sheet's title, the welcome sheet's "Ask Alfred" line and the ask button's "Ask Alfred"
    label in `OperatorHeader.tsx`), P-SHARED
    takes them in `OperatorHeader.tsx` too (the YOU lane's one-search PR, #890, has merged).
  - **When:** L18d has merged ([#879](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/879)), so the first Duet polish lane to finish its tab takes P-LOG, after its
    own tab's last PR merges; the second lane free takes P-SHARED.
- **S8. The shared docs.** Every lane edits only its own Next up row and its own lines in
  `docs/agent/CURRENT_CHECKPOINT.md`, and leaves this file's rules to beyond-research. Whoever merges second keeps
  both sets of lines.

## Polish block, Dec 14 to Jan 1 (picks 8 and 9)

Gavin's last stretch of block 1 polishes what he touches every night. In this order: L18a to L18d (the breakfast
problem), then one polish PR per tab. Feature rows run beside it from 2026-12-13 in the feature lanes F1 and F2
(Gavin: "We can actually start feature implementation now."), which replaces pick 8's "no new feature rows until
Jan 3". A polish
pass walks its tab at phone width as if it's 2:30 AM on shift and fixes taps, words, empty screens and look-alike
buttons, aiming at every common job in two taps or fewer; no new screens or data. Each pass's list is in
[GRAYSON-POLISH-001](GRAYSON-POLISH-001.md), from the Dec 13 polish audit.

| # | Piece | Brief | Builder | Waits on | Lane |
|---|---|---|---|---|---|
| L18 | FUEL's meals in order, four PRs (the row below) | [GRAYSON-SAVED-MEALS-001](GRAYSON-SAVED-MEALS-001.md) | Claude Code ("Project GRAYSON TRAIN builder") | done: a to d merged, L18d [#879](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/879) on 2026-12-14 | a FEATURE; b, c, d PROTECTED |
| P-FUEL | FUEL polish pass in his Layout A, with his one-tap servings (FP-M1) | [GRAYSON-POLISH-001](GRAYSON-POLISH-001.md), FUEL | Claude Code | Done: slices 1 to 5 ([#896](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/896), [#903](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/903), [#905](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/905), [#910](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/910), [#915](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/915)) merged | FEATURE |
| P-TRAIN-2 | The rest of TRAIN: the Duet lane's leftovers (R1, R2, R4, R8, R3's timer time), FP-T6, and the TRAIN rows it didn't reach (R7, FP-T2 to FP-T5, FP-T7); R6 waits on his call | [GRAYSON-POLISH-001](GRAYSON-POLISH-001.md), TRAIN leftovers | F1, the TRAIN feature lane (moved from Claude Code, 2026-12-13) | done: [#862](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/862), [#865](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/865), [#866](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/866), [#868](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/868) and [#870](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/870), all merged 2026-12-13; R2 dropped (it's the tab's marker in the bottom bar) | FEATURE |
| P-TIME | 24-hour times with a typed time box, and one day label on night shift (his picks, 2026-12-13), two PRs | [GRAYSON-POLISH-001](GRAYSON-POLISH-001.md), Times and days | Claude Code | Both PRs merged, [#916](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/916) and [#917](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/917); A5's backup times merged as [#962](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/962) on 2026-12-25; the last 12-hour times in files no lane owns merged as [#981](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/981). It adds the shared helpers as new files and switches only Claude Code's files and files no lane owns; each lane switches its own tab after (Sprint rule S6). It changes no TRAIN file | FEATURE (PROTECTED only if a record's day would move) |
| P-TRAIN | TRAIN polish pass | [GRAYSON-POLISH-001](GRAYSON-POLISH-001.md), TRAIN | The Duet lane | done: [#849](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/849), [#851](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/851), [#854](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/854), [#856](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/856), all merged; the rest moved to P-TRAIN-2 | FEATURE |
| P-YOU | YOU polish pass in his Layout A (trim the scroll), with FP-W1 | [GRAYSON-POLISH-001](GRAYSON-POLISH-001.md), YOU | The YOU Duet lane | [#858](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/858) merged 2026-12-13; [#885](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/885), [#887](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/887), [#890](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/890), [#892](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/892) and [#893](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/893) merged 2026-12-14; its last fixes are Next up row 3 | FEATURE (his pick approves it if `check:risk` says PROTECTED); Gavin merges |
| P-TODAY | TODAY polish pass in his Layout A, with FP-M11 | [GRAYSON-POLISH-001](GRAYSON-POLISH-001.md), TODAY | The TODAY Duet lane | [#860](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/860), [#864](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/864), [#869](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/869), [#874](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/874), then [#884](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/884) and MORE's Settings [#888](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/888) merged; any fixes left are Next up row 3 | PROTECTED (what TODAY shows); Gavin merges |
| P-LOG | +LOG in his Layout B: the grid, Just logged and the hold row | [GRAYSON-POLISH-001](GRAYSON-POLISH-001.md), +LOG | Claude Code (Gavin's main chat, 2026-12-25) | [#924](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/924), held for the Dec 28 dry run, which Gavin ran early on 2026-12-26; merging after an independent exact-head PASS and green CI, with the red button saying SAY IT TO DELTA as master's does | FEATURE |
| P-SHARED | The fixes in files no tab owns: Delta's sheet as dark cards (D1) and one red on first open (A7); the other six shared rows are placed in Sprint rule S7 | [GRAYSON-POLISH-001](GRAYSON-POLISH-001.md), Shared files | The TODAY Duet lane (from 2026-12-25) | [#922](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/922): D1 and A7; the builder merges after green CI and an independent PASS | FEATURE |
| P-LOG-2 | +LOG's MEAL sheet rows (D1, Delta's sheet, moved to P-SHARED on 2026-12-14) | [GRAYSON-POLISH-001](GRAYSON-POLISH-001.md), +LOG's MEAL sheet | Claude Code | done: [#918](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/918) merged 2026-12-23 | FEATURE |

**Test files between builders.** FLAKES-006 merged ([#852](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/852)),
so the TODAY Duet lane now owns `tests/browser/helpers/todaySettled.ts`: Layout A and T5 change what it waits on, and
it updates the helper in its P-TODAY PR. Of the files that call `todaySettled`, the FUEL ones (`WaterTarget`,
`FoodSources001`) are the likeliest to meet an L18 slice or P-FUEL; whichever builder opens its PR second leaves such
a file for the other or waits for the first PR to merge.

The plan's own order was FUEL, YOU, TODAY, TRAIN, +LOG. TRAIN moved to the Duet lane (pick 15) because it shares no
files with L18 or the other passes; Claude Code's order is unchanged.

**From Jan 3 (pick 9):** one fix for every two features, counted here. A fix is a polish pass, a friction fix or a
review follow-up. Three friction notes on one tab move that tab's polish row onto Next up.

- **Count since Jan 3:** features 0, fixes 0.

## Milestone: "One night in BEYOND", Wed Dec 30, and the block review, Jan 3 (pick 16)

Gavin, 2026-12-13, in his main chat: **"Wed Dec 30"**. The live demo is his Wed Dec 30 work night (Jan 1 to 3 are
nights off); the block 1 review stays on Jan 3, when its button opens; the dry run stays on Dec 28 in a test copy.
The name uses BEYOND, by his naming call.

A full work night walked on his phone without hunting, then the block 1 review on clean data:

1. **1630:** open TODAY and see sleep, the shift and tonight's plan without tapping.
2. **Dinner:** log a saved meal in 2 taps, then fix it in 2 taps.
3. **Fast:** start it and see the lock-screen timer.
4. **Gym:** start and finish a workout in TRAIN as easily as in Garmin Connect.
5. **Jan 3 review:** block 1 on clean data, with weekly pace against his 0.5 to 1%, main lifts up, held or down, and
   at most 3 changes to accept.

Each step works first time on his phone, and someone new could follow it (his tap-test goal). A Duet thread dry-runs
the whole night on Dec 28 in a test copy, so Dec 30 is a demo, not a debug.

## Friction list (pick 10)

On his first night off each week Gavin uses GRAYSON for 20 to 30 minutes, and any time something bugs him he texts
his main chat a line starting "Friction:". beyond-research files each note here under its tab. Three notes on one tab
put that tab's polish row on Next up.

| Tab | Notes (date, his words in short) | Count |
|---|---|---|
| TODAY | none yet | 0 |
| FUEL | none yet | 0 |
| +LOG | none yet | 0 |
| TRAIN | none yet | 0 |
| YOU | none yet | 0 |

## Phone checks (picks 11 and 12)

Cleared in one sitting on Mon Dec 14, his friction night. These five stay, because the block review reads their data (a test copy passed all five on 2026-12-12; checks 1, 2 and 5 were
checked against the code there, not tapped, so his taps still count):

1. YOU › Weight: the weight window, "Doesn't count", undo.
2. FUEL: edit a meal on a past day, undo.
3. TRAIN › History: log a past workout, add an exercise, undo.
4. Remove a planned workout, and TODAY stops counting it.
5. Daily checks: start and end a fast, see the lock-screen timer.

Retired or folded into friction night: the Weekly check-in line, the Targets guardrail change and reset, the Delta fix,
and the new body data screens. The Garmin run test happens on his next real run. From now on every PR brings its own
check (pick 12, above).

## Feature lanes, from 2026-12-13 (Gavin: "Yes, set it up")

Gavin, 2026-12-13, in his main chat, after the feature order for Jan 3 was posted: **"We can actually start feature
implementation now. I want to use this time wisely"**; then, on the plan of two Claude Duet feature lanes beside
Claude Code's FUEL rows and the two polish lanes, merging in two sittings on work nights: **"Yes, set it up"**.
Feature work starts now instead of Jan 3, in this order:

| # | Row | Lane | Waits on | Lane rule |
|---|---|---|---|---|
| 1 | **L2**, rest alert with the phone locked ([GRAYSON-REST-ALERT-001](GRAYSON-REST-ALERT-001.md)) | F1 | done: [#861](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/861), fixes [#878](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/878) and [#880](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/880) (Bridge 0.17.2) merged | PROTECTED (Health Bridge) |
| 2 | **L6b**, a real stall and one fix a week ([GRAYSON-PLATEAU-001](GRAYSON-PLATEAU-001.md) Part 2); aim to merge before block 2 starts Mon Jan 4 | F2 | done: [#863](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/863) merged | PROTECTED |
| 3 | **A wrong Garmin night**: set it aside or use his own times ([GRAYSON-SLEEP-WRONG-001](GRAYSON-SLEEP-WRONG-001.md)) | F2, after L6b | [#867](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/867) merged (the application side); the sleep sheet's NOT RIGHT? [#899](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/899) merged 2026-12-23, with its follow-up [#904](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/904) | PROTECTED |
| 4 | **Supersets**: the partner exercise comes up by itself, and an exercise can move mid-workout ([GRAYSON-SUPERSETS-001](GRAYSON-SUPERSETS-001.md), merged 2026-12-13 with a 30 second rest inside a round; K is [#875](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/875), A [#876](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/876), B next to them) | F1, after L2 and P-TRAIN-2 | done: K, A and B ([#877](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/877)) merged 2026-12-14 | K (KEEP keeps a superset whole): PROTECTED, first; A (comes up by itself): FEATURE; B (DO NEXT, DO LAST): PROTECTED, a new MOVE change kind |
| 5 | **Brisk minutes** from his Garmin steps ([GRAYSON-BRISK-001](GRAYSON-BRISK-001.md)), two PRs | F2 | done: slice A [#882](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/882) (Bridge 0.18.0; his phone check passed) and slice B [#886](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/886) merged 2026-12-14; follow-ups [#902](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/902) and [#923](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/923); his goal and pace on YOU › Steps [#971](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/971), 2026-12-25 | PROTECTED (Health Bridge) |
| 6 | **L13**, start the run plan at your level ([GRAYSON-RUN-LEVEL-001](GRAYSON-RUN-LEVEL-001.md)) | F1, after supersets | done: [#872](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/872) merged | FEATURE |
| 7 | **L14**, workout notes ([GRAYSON-WORKOUT-NOTES-001](GRAYSON-WORKOUT-NOTES-001.md)) | F1, after L13 | done: [#873](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/873) merged | PROTECTED |
| 8 | **Same weight for every set left** (the TRAIN one-app research's gap rank 6, from Round 1's "change all remaining sets in one tap") | F1 (sprint, 2026-12-14) | closed with no build, 2026-12-14: F1 checked master, and each next set already starts at the weight and reps just logged (`suggestedInputFor` in `src/ui/screens/train/TrainScreen.tsx`), so changing the weight once carries to the sets after it | none |
| 9 | **Workout cards, the brief**: every workout he already has (A, B, C, the HOME forms, stretch routines, runs, saved customs) as a card with about how long it takes, what it works and when he last did it, START on the card, and time chips (Any, 15, 25, 40, 60 min) so a 25-minute workout is three taps away. From the TRAIN one-app research (gap rank 3, in its top 3 for the Jan 2-3 review); Garmin Connect's workout library is the benchmark. TRAIN files only (rule S3) | F1 | done: [#881](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/881) ([GRAYSON-WORKOUT-CARDS-001](GRAYSON-WORKOUT-CARDS-001.md)) merged 2026-12-14 | docs; Gavin merges |
| 10 | **Workout cards, the build** | F1 | done: [#889](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/889) merged 2026-12-14, with the "I have" time chips | FEATURE (no event, table, Dexie, Engine or navigation change, as the brief says) |
| 11 | **Codex's TRAIN list** (Gavin, 2026-12-14, in his main chat: **"Let's focus strictly on improving, expanding and deepening the Train // work out capabilities. I'll start a new Codex tab and just let it lose."**): 1. when he last trained each muscle; 2. edit the progression rule; 3. PRs and a history chart; 4. a plate and warm-up helper; 5. swap an exercise; 6. his own photo on an exercise; 7. an audit against Hevy, Strong and Fitbod. Items 2 and 6 are Round 1's TRAIN ideas for the Jan 2-3 review | F1 from 2026-12-25 (Codex, "GRAYSON TRAIN Codex", 2026-12-14 to 2026-12-24), in TRAIN's files (rule S3) | item 1 is [#894](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/894), merged; item 2's brief, GRAYSON-PROGRESSION-RULE-001, is merged; item 3, GRAYSON-LIFT-PROGRESS-001, is merged ([#939](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/939)); item 2's build is merged ([#948](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/948)); item 5 gained "not at my gym" equipment in SWAP ([#955](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/955)); item 6, his own photo, is merged ([#957](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/957), schema v33); the audit's assisted chin-ups and dips is a draft brief (#958), skipped for now; the audit's limits list is merged as SWAP's "Go easy on" line ([#973](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/973), [#985](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/985)); the block review's muscle split is briefed for after Dec 29, before the Jan 3 block review ([GRAYSON-BLOCK-SPLIT-001](GRAYSON-BLOCK-SPLIT-001.md), PROTECTED: `src/engine/**`; no engine change before the Dec 28 dry run); item 7's audit led to his pick "Build both": weekly sets per muscle ([#943](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/943)) and rep records ([#946](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/946)), both merged; the audit's finer groups (Arms and Legs by part) are merged ([#1046](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1046)); the rest of the audit needs the engine or a pick and is briefed for after Dec 29 ([GRAYSON-TRAIN-AFTER-DEC29](GRAYSON-TRAIN-AFTER-DEC29.md)); each later item is its own PR under DEV-FLOW-002, in this order | FEATURE; an item that changes a command, an event or stored data is PROTECTED |
| 12 | **The watch-app test**: a one-night Connect IQ proof, deciding only whether the wrist is worth a new toolchain. A tiny app sideloaded to his watch shows the current set and buzzes at rest's end (the TRAIN one-app research, gap rank 2) | F1 (from 2026-12-22) | its brief, [#898](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/898), merged; the watch app and his build steps, [#907](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/907), and Health Bridge 0.19.0, [#911](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/911), for Gavin's merge; a new toolchain is its own decision ([HARVEST-003](harvest/HARVEST-003.md)). A Health Bridge change in it follows rule S1 | brief: Gavin merges; the test: PROTECTED (a new toolchain) |

The fixes between features stay where they are: 24-hour times and one day label are P-TIME (Claude Code), and the tab
with the most friction notes gets its row on Next up (pick 9). After row 12 (sprint rows 8 to 10 added 2026-12-14,
Gavin: "Well let's enter sprint mode and get after it"; rows 11 and 12 on 2026-12-22): **L3 > L4 > L5 > D1 > L10 >
L7**. From 2026-12-25 L3 and L4 go to Claude Code's "Project GRAYSON TRAIN builder" (Next up rows 5 and 6 until 2026-12-26, now in the done archive), as the Delta-track builder chat isn't running. Their rows are below. Done rows (L6a, L8, L9, L11, L12, L15, L16, L17, D1a, D1b and Launch 1.0)
are in [the done archive](archive/GRAYSON-BUILD-ORDER-DONE.md).

## FUEL's meals in order (Gavin, 2026-12-12: "it took me a long time to find where to even go")

From his FUEL screenshot on a work night. Gavin, 20:34 CT: "The 2nd screen shot is the saved meals. It takes up most of
the page on the fuel tab and I think it looks bad and it isn't organised. I also tried to add and edit a meal I had for
breakfast and it took me a long time to find where to even go as well as to edit it. I ended up logging the meal 3 more
times before I figured it out." **L18 comes after L17 and moves no existing row:** read the order as ... > L16 > L17 >
**L18** > L13 > L14 > L1 onward. Its slices go one at a time, a to d, by one builder. Gavin, 21:03 CT: **"Yes to both"**,
so L18b (ask before a second log) and L18d (four FUEL buttons now) are in; L18a follows Design 1 item 14's FUEL order, so Design 1 restyles it later rather than redoing it.

| # | Piece | Brief | Builder | Waits on | Lane |
|---|---|---|---|---|---|
| L18 | FUEL: today's meals open first, one tap to fix (a); saved meals as five short rows with a search, a small Log and "Logged 7:42 PM", the rest behind All saved meals (a); an ask before a second log within the hour with FIX THAT ONE, and KEEP ONE for repeats (b); UNDO on a saved meal's edit and BRING BACK for a put-away meal (c); Design 1's four FUEL buttons now (d) | [GRAYSON-SAVED-MEALS-001](GRAYSON-SAVED-MEALS-001.md). Four PRs, L18a to L18d: a [#847](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/847) (merged 2026-12-13); b [#853](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/853) open for Gavin's merge | Claude Code ("Project GRAYSON TRAIN builder") | L17 merged (all slices); no TODAY, Engine, event, Dexie or Health Bridge change | a FEATURE; b, c, d PROTECTED |

## Training block additions (Gavin, 2026-12-02: "All four")

From the weekly GRAYSON scout's four training and running ideas (Dec 2). Gavin, 21:48 CT, asked which to brief:
**"All four"**. Ideas 1 and 2 matter most during the training block (Dec 7 to Jan 3), so they slot in early; 3 and 4
follow L8. **This section places these four rows in the 1.1 order above**, which stays as written: read it as
L6a > L9a > **L11** > L9b > L9c > **L15** > L8 > **L12** > **L13** > **L14** > L1 onward (L15, the shot log, is
placed in its own section below). One builder at a time, as always. When the table above
is next edited (for example after PR #790 merges), these rows can move into it.

| # | Piece | Brief | Builder | Waits on | Lane |
|---|---|---|---|---|---|
| L13 | Start the 9-week run plan at your level: one question before the first run, a Garmin hint, and STEP BACK a week after two stopped runs | [GRAYSON-RUN-LEVEL-001](GRAYSON-RUN-LEVEL-001.md) (scout idea 3, add-on to B1) | F1, the TRAIN feature lane (2026-12-13) | L8 merged; no Health Bridge change | FEATURE |
| L14 | A note on a whole routine, and notes for today only on an exercise or the workout, kept in History and readable by Delta and the block review | [GRAYSON-WORKOUT-NOTES-001](GRAYSON-WORKOUT-NOTES-001.md) (scout idea 4, extends B10) | F1, the TRAIN feature lane (2026-12-13) | L13 merged; no TODAY, Engine or Health Bridge change | PROTECTED |

Ties to rows above: L8 compares the old lift up to a permanent swap (L11) and the replacement from its first session. L12 adds the rough-week display and limits the comparison to full weeks. L14 can add workout notes. Part A of
COMEBACK (L5) says "Rough week done" when a planned rough week covered the gap. L6b doesn't count a rough week as a
stalled week.

## Launch 1.1, after 1.0 (Gavin, 2026-11-27)

Gavin, 22:17 CT: **"We will just focus on getting to 1.1"**; 22:28 CT, on these briefs: **"You start here and get
ready for a builder to start."** **No 1.1 row starts until 1.0's last row, X6, merges.** (1.0 is done; its
section is in the done archive.) Builders take turns (Gavin, 18:52 CT: "one at a time"): one row is built at a time, in this order. From 2026-12-13 the
feature lanes above build L2, L6b, L13 and L14 beside each other (Gavin: "Yes, set it up"); one builder per row still holds.
A fresh-context reviewer on every PR; Gavin merges every PROTECTED row.

| # | Piece | Brief | Builder | Waits on | Lane |
|---|---|---|---|---|---|
| L2 | Rest alert with the phone locked | [GRAYSON-REST-ALERT-001](GRAYSON-REST-ALERT-001.md) | F1, the TRAIN feature lane (2026-12-13) | L1 merged; the only Health Bridge change open | PROTECTED |
| L3 | Photo of a nutrition label fills a food | [GRAYSON-LABEL-SCAN-001](GRAYSON-LABEL-SCAN-001.md) | Claude Code (from 2026-12-25; built, see the done archive) | L2 merged; uses L1's source field; slice A needs no Dexie version, and slice B's barcode index takes the next free one (#957 took v33) | PROTECTED |
| L4 | Delta sees tonight's shift plan; buzz at the caffeine cutoff; alert cap 4; every alert's name and time editable | [GRAYSON-SHIFT-PLAN-001](GRAYSON-SHIFT-PLAN-001.md) (Gavin, 2026-11-29: "Add both"; "Raise cap to 4... I can change the name and times"). Two PRs: L4a Parts A and B, L4b Part C. Lift-timed fasting reuses its shift-plan read | Claude Code (from 2026-12-25; built, see the done archive) | L4b after L4a; no Health Bridge change; it shares no file with L3, so it doesn't wait for L3 | PROTECTED |
| L5 | "Back after 4 days": after 3 or more quiet lived days, one TODAY quiet line says pick up from today, with one tap to mark gap days not fully logged so the burn estimate stays honest | [GRAYSON-COMEBACK-001](GRAYSON-COMEBACK-001.md) (Gavin, 2026-11-29: "Move it to 1.1") | Delta-track ("Project Grayson codex notes") | L4b merged; reuses the usual-day median L6a exports; one TODAY PR open at a time; no TRAIN files | PROTECTED |
| L6b | A real stall only after 3 weeks under half pace, then one fix a week in order: data, calories (strength, protein and a resting heart rate above his usual first; resting heart rate may only hold a cut back), steps, sleep | [GRAYSON-PLATEAU-001](GRAYSON-PLATEAU-001.md) Part 2 (Gavin, 2026-11-30: "Brief it as L6"; 2026-12-07: "Yes" to the resting heart rate hold, section 7 step 2c). No maintenance week. Needed by about Dec 28. The block review's `PACE` suggestion (Part 2 section 9) is built in L8 instead; L6b reuses it | F2, the second feature lane (2026-12-13) | nothing: its only tie to L5 is the usual-day median, already exported (`usualDayMedian`, `monthlyReview.ts`); no TODAY, TRAIN UI or Health Bridge change | PROTECTED |
| D1 | Design 1: one design system, tabs TODAY · FUEL · +LOG · TRAIN · YOU (MORE folded into YOU), the red Delta mark on every screen, one-tap repeat logs, TRAIN HUD, night mode on his schedule | [GRAYSON-DESIGN-002](GRAYSON-DESIGN-002.md) (Gavin, 2026-11-30: "All three"; "Make it the Delta mark"; "Fold MORE into YOU"; "Add all five"). Supersedes DESIGN-001. One PR per slice, A to J. Slice D's navigation part is built first as D1a (above) | Claude Code (Gavin names the chat) | **L6b merged** (L7 comes after D1: Gavin, 2026-11-30, "Go with your picks"); no Design PR while a 1.1 PR is open; one Design PR at a time | PROTECTED |
| L10 | CPAP nights from myAir: import his myAir file (re-runnable, UNDO), fix a day sleep split across two myAir dates first, one line under sleep on YOU beside Garmin (no score, streaks or colors), every night's mask time, AHI and leak editable (marked edited, undoable, kept through re-imports; Gavin, 2026-12-01: "Add edits first"), ask once with one tap when Garmin sleep is well over mask time, and a day-off sleep note L7 reads to put the sleep block first | [GRAYSON-CPAP-IMPORT-001](GRAYSON-CPAP-IMPORT-001.md) (Gavin, 2026-12-01: started "Write the CPAP sleep import brief?" from his Tasks page). One PR. No real myAir data or figures in the repo | Gavin names the chat | D1 (every slice) merged; L3's Dexie v30 landed; no TODAY, Engine or Health Bridge change | PROTECTED |
| L7 | Delta plans the night: talk it through, one editable draft card, "Add to my night", a timeline built around the shift with a locked sleep block, then meal windows, workout fit, running late, skip, sleep-safe reminders and standing rules | [GRAYSON-NIGHTPLAN-001](GRAYSON-NIGHTPLAN-001.md) (Gavin, 2026-11-30: "Brief it as L7"; his Moonshot bet 1). Two PRs: L7a Parts 1, 2, 3, 9; L7b the rest. Gavin, 2026-11-30 07:46 CT, "Go with your picks": after Design 1, fasting tie kept, alerts stay at 4 | Delta-track ("Project Grayson codex notes") | D1 (every slice) merged, then L10 (only Part 3 item 4 reads it; L7a ships without it if L10 isn't in); L7b after L7a; one TODAY PR open at a time; no Health Bridge change | PROTECTED |

Also on the 1.1 list, not briefed yet: sets per muscle, the stall with its reason and the shift-shaped session. The
muscle-keeper is now the strength guardrail in L6a (Gavin, 2026-11-30: "Do both"). Recipes and micronutrients come later, not in 1.1. Design 1 (row D1) waits until after 1.1, then L10 (CPAP nights, Gavin 2026-12-01), then L7 (the night plan).

## Parked queues (after the 1.1 rows)

The two older queues below wait until the feature order above is done; nothing in them is on Next up. Built rows
moved to the done archive on 2026-12-13 (pick 7); the rest keep their numbers and order.

### Delta-track Claude Code session `ccr-380c4225` (TODAY, sleep, home; Grok Bot's queue)

Grok Bot ran out of usage on 2026-11-24 at about 8:35 PM CT. Gavin gave its unstarted briefs to the Delta-track session
(2026-11-25, his pick "1"). Its rows 1 to 5 (TODAY-SPLIT-003, TODAY-CALM-001, PLAN-FRESH-001, DICTATE-001,
WORK-RECORD-001) are built and listed under Done. If the session is already partway into C6.6 (the earned challenge
ladder), it finishes that first. Every row gets a fresh-context reviewer; a FEATURE row may self-merge with green CI
and that reviewer's PASS; Gavin merges every PROTECTED row. Still one TODAY PR open at a time across both sessions.

**FUEL first (Gavin, 2026-11-25: "the first 2 area we get to being above amazing is nutrition and Train"):** [GRAYSON-DAY-TARGETS-001](GRAYSON-DAY-TARGETS-001.md), a calorie target for each kind of day, goes next after WINDOW-REVIEW-001 and any row already open, ahead of the unstarted rows below. PROTECTED. Then, from Gavin's "Brief all four" (2026-11-26): [GRAYSON-FITS-NOW-001](GRAYSON-FITS-NOW-001.md), his own saved meals that fit what's left of today (FEATURE), then [GRAYSON-PROTEIN-HEADSUP-001](GRAYSON-PROTEIN-HEADSUP-001.md), one calm line when protein runs well under target on several logged days (PROTECTED).

| # | Brief | Row | Why here | Lane |
|---|---|---|---|---|
| 6 | [GRAYSON-WINDOW-REVIEW-001](GRAYSON-WINDOW-REVIEW-001.md) | C4.8c | The smart eating window. In review (branch `ccr-380c4225-window-review`). | PROTECTED |
| 7 | [GRAYSON-BRISK-001](GRAYSON-BRISK-001.md) | NHS Active 10 | **Moved to F2 (Feature lanes, row 5), 2026-12-13.** Brisk minutes from Garmin steps. The only open Health Bridge change; slice B after his phone check of slice A. WEEKLY-ACTION's brisk option plugs in. | PROTECTED |
| 8 | [GRAYSON-QUIT-BREATHE-001](GRAYSON-QUIT-BREATHE-001.md) | NHS Quit Smoking | **Builder: F3, the third Duet feature lane (2026-12-26; the Delta-track session isn't running); no other lane takes this row. On hold as draft [#1013](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1013): the habit and quit side waits until the mental health side is where Gavin wants it.** Quick: a breathing guide inside the quit tracker. No shared files with BRISK, so build it while BRISK waits on the phone check. | PROTECTED |
| 10 | [GRAYSON-HOME-PEOPLE-EDIT-001](GRAYSON-HOME-PEOPLE-EDIT-001.md) | E6 | **Built by F3: [#1019](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1019), merged 2026-12-26.** Edit or remove home jobs, people's dates and facts where he sees them, with undo. After HOME-LASTDONE (same panel). | PROTECTED |
| 11 | [GRAYSON-SLEEP-WRONG-001](GRAYSON-SLEEP-WRONG-001.md) | E7 | **Moved to F2 (Feature lanes, row 3), 2026-12-13.** Set aside a wrong Garmin night, or use his own times for it, everywhere that night is read. After FLIP-PLAN (both touch `shiftSleepPlan.ts`). | PROTECTED |
| 12 | [GRAYSON-COMING-UP-001](GRAYSON-COMING-UP-001.md) | C3.2 | **Builder: the TODAY Duet lane (2026-12-26; the Delta-track session isn't running, and F3 found the row needs TODAY's files). It takes the brief's whole scope, including the `leadDays` entry in the persistence validation file and the one-line DUE_SOON rule in `engine/obligationRelevance.ts`; no Dexie version. No other lane takes this row. Part 1 (lead time, the rule, home and people forms, TODAY's words): [#1036](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1036). Part 2 (task forms, PLANS's Coming up group with gift ideas, People starting value): [#1045](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1045). Week Ahead's Coming up list, in F2's `src/ui/screens/weekly/**`, is F2's: [#1058](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1058) (items showing early that are due after the week).** A task, home job or date can show up days before it's due, by its own lead time; the Engine's arbitration is unchanged. C7.3's lead-time alert plugs in. A TODAY change. After HOME-PEOPLE-EDIT (same forms). | PROTECTED |
| 13 | [GRAYSON-ALERT-KINDS-001](GRAYSON-ALERT-KINDS-001.md) | C7.3 | **Builder: the TODAY Duet lane (2026-12-26; the Delta-track session isn't running; COMING-UP-001 is merged, #1036 and #1045). Done: Coming up, [#1056](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1056) merged 2026-12-26 after the dry run ran early; the caffeine cut-off was already built by SHIFT-PLAN-001.** Two new phone alerts: something coming up (on by default) and the caffeine cut-off (off by default), inside the 3-a-day cap. No Health Bridge change. After COMING-UP (it reads the lead time). | PROTECTED |
| 14 | [GRAYSON-ALERT-QUIET-001](GRAYSON-ALERT-QUIET-001.md) | E14 | **Builder: the TODAY Duet lane (2026-12-26; the Delta-track session isn't running; ALERT-KINDS is merged). No other lane takes this row. Follow my sleep in [#1075](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1075); one buzz at a time is split out (it needs the sent plan to remember folded alerts, or a Health Bridge change), see the spec's As built.** Quiet hours that follow his sleep after shifts and on days off, and one buzz for alerts that land together. After ALERT-KINDS (same files). | PROTECTED |
| 15 | [GRAYSON-DAY-OFF-SHAPE-001](GRAYSON-DAY-OFF-SHAPE-001.md) | C3.3 | **Builder: the TODAY Duet lane (2026-12-26; the Delta-track session isn't running), after ALERT-QUIET. No other lane takes this row. Done: [#1078](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1078) merged 2026-12-26.** One Shape today? card on a day off: recovery, one house thing, the next workout, an optional person, and the open time left. Nothing written until KEEP THIS. On RUN OVER it carries the recovery contract. A TODAY change. B17 plugs in. | PROTECTED |
| 16 | [GRAYSON-ALERT-ONE-BUZZ-001](GRAYSON-ALERT-ONE-BUZZ-001.md) | E14 | Split out of ALERT-QUIET-001 (#1075): alerts within 15 minutes come as one buzz, built with fixed runs and a sent-run memory so a rebuild can never lose or repeat an alert. Open; claim it here first. | PROTECTED |

### Claude Code (TRAIN, then DATA)

### Then the queue below

| # | Brief | Row | Why here | Lane |
|---|---|---|---|---|
| 5 | [GRAYSON-YOUR-NUMBERS-001](GRAYSON-YOUR-NUMBERS-001.md) | E9 | One page and one store for the numbers GRAYSON judges him by. E10 and every later rule read their numbers here. Two slices. | PROTECTED |
| 10 | [GRAYSON-ASKS-COUNT-001](GRAYSON-ASKS-COUNT-001.md) | B15 | Open as #694. WORK-RECORD-001 (#706) merged first with Dexie v28, so #694 moves to v29 (and `CURRENT_SCHEMA_VERSION` in its migration test) and gets a fresh-context review. | PROTECTED |
| 11 | [GRAYSON-NOT-RIGHT-001](GRAYSON-NOT-RIGHT-001.md) | E8 | **Builder: F2 (2026-12-26, coordinator, on the picks Gavin handed it on Dec 25); Claude Code skips this row.** Built as one ready PR that waits, unmerged, until after the Dec 28 dry run, since it changes how Delta behaves. "That's not right" on every Why, saved into ONE-MEMORY's store. E10 reads these corrections. ONE-MEMORY merged (#704), so it can start. | PROTECTED |
| 12 | [GRAYSON-DELTA-READS-001](GRAYSON-DELTA-READS-001.md) | C5.5 | What Delta may read, per kind of record, with today's behaviour as the default; then which private kinds stay out of the Drive backup. Two slices. Doesn't need ONE-MEMORY, so build it first if NOT-RIGHT is still waiting. | PROTECTED |
| 13 | [GRAYSON-TEACH-DEFAULTS-001](GRAYSON-TEACH-DEFAULTS-001.md) | E10 | After the same fix three times, Delta offers to change the number behind it, on his tap. Needs YOUR-NUMBERS and NOT-RIGHT (both merged). **Part 1 in progress** (2027-01-01, Claude Code): AFTER SHIFT, full workout and rest; part 2 adds `WhyTrace.numbers`, "Doesn't fit me" and the weekly learning item. | PROTECTED |
| 14 | [GRAYSON-MISSION-REVIEW-001](GRAYSON-MISSION-REVIEW-001.md) | C4.5 | **Slice A moved to the Delta-track session for Launch 1.0 (F4); slice B stays here, after 1.0.** Two slices: "Not fully logged" days leave the burn estimate, then one monthly Mission panel with at most one change. Slice B after ASKS-COUNT (#694). | PROTECTED |
| 15 | [GRAYSON-EXPORT-ALL-001](GRAYSON-EXPORT-ALL-001.md) | C8.3 | **Builder: F2 (2026-12-25, coordinator, on the picks Gavin handed it that day); Claude Code skips this row. Done: [#992](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/992) merged.** Read-only CSV areas for sleep, check-ins, journal, notes, home, people and work record. Shares no files with the rows above, so build it whenever the next one waits on a merge. | FEATURE |
| 16 | [GRAYSON-WEEKLY-ACTION-001](GRAYSON-WEEKLY-ACTION-001.md) | NHS Weight Loss Plan | One suggested weekly focus tied to his targets, in the Mission review's order. After MISSION-REVIEW-001; changes REVIEW-001's "no recommendation" rule for the focus only. | PROTECTED |
| 17 | [GRAYSON-STARTER-HABITS-001](GRAYSON-STARTER-HABITS-001.md) | NHS Drink Free Days | **Built by F3: [#991](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/991), merged 2026-12-26.** Quick: one-tap starters in Add a habit, including drink-free days. Shares no files with the rows above. | FEATURE |
| 18 | [GRAYSON-MONTH-PATTERNS-001](GRAYSON-MONTH-PATTERNS-001.md) | C5.4 | Energy, mood and stress by shift-week position, short sleep and training over 28 days; floors of 5 a side; Delta only with personal opt-in. After DELTA-READS. | PROTECTED |
| 19 | [GRAYSON-EDITED-MARK-001](GRAYSON-EDITED-MARK-001.md) | E4 | **Builder: F2 (2026-12-26, coordinator); Claude Code skips this row. Done: History [#1008](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1008), BODY [#1015](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1015) and TRAIN's history by F1 [#1020](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1020), all merged.** Slice 1, History, is built first; BODY's lists wait until no open PR changes `BodyScreen.tsx`, and TRAIN's history is F1's to switch. Quick: one "edited" mark on every fixed value, with what it was a tap away. Display only. | FEATURE |
| 21 | [GRAYSON-CAFFEINE-LOG-001](GRAYSON-CAFFEINE-LOG-001.md) | C4.3 | One-tap caffeine log, log only (Gavin's "Yes", 2026-11-25). After HABIT-EDIT if open (both add a removal type). | PROTECTED |
| 22 | [GRAYSON-TELL-DELTA-FIX-001](GRAYSON-TELL-DELTA-FIX-001.md) | E11 | Fix sleep, weight, check-ins and sets from the last 7 days by telling Delta, through the existing correction commands, each on a card he confirms. | PROTECTED |
| 23 | [GRAYSON-RESTORE-DRILL-001](GRAYSON-RESTORE-DRILL-001.md) | C8.2 | **Builder: F2 (2026-12-26, coordinator, on the picks Gavin handed it on Dec 25); Claude Code skips this row.** Built as one ready PR that waits, unmerged, until after the Dec 28 dry run, so backup code doesn't change before he rehearses. A full trial restore into a scratch copy that's then deleted; his data is never written. Shares no files with the rows above. | PROTECTED |
| 24 | [GRAYSON-CHECKIN-WORDS-001](GRAYSON-CHECKIN-WORDS-001.md) | C5.1, C5.2 | Optional feeling word and what's behind it, then how Delta should help today. Never read by capacity or the Engine. Two slices. After TELL-DELTA-FIX (both touch check-in corrections and Delta). | PROTECTED |

LOCKSCREEN-001 used to be last in Claude Code's TRAIN queue, after NOTES-001. It now comes before the quick content
briefs. It still needs TRAIN-EDIT-001 first; it and NOTES-001 both touch `TrainScreen.tsx`, so whichever is second
rebases. YOUR-NUMBERS-001 shares `progression.ts`, `coachCards.ts` and `restMemory.ts` with the TRAIN rows; it
rebases on whatever merged first.
