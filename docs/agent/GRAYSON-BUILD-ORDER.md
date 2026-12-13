# GRAYSON build order — the one queue each builder works from

- **Authorization:** Gavin, 2026-11-24. 07:02 CT: "first the hard pieces that other features plug into." 07:07 CT:
  "Yes. put this order into the briefs and write the TODAY split brief."
- **Rule:** build the hard pieces other features plug into first, then the quick ones that plug into them. Keep **one
  big TODAY change open at a time**, and **one Health Bridge (Android) change open at a time**.
- **This file wins** over any older "Order" line in a brief. Each queued brief's Order line now points here. When a
  brief is built, its row moves to "Done" with the PR number. The research and planning lead keeps this file; Gavin
  changes the order whenever he likes.
- Master at the time of writing: `2d575d0b`. Codex is offline; its TRAIN rows are with Claude Code.

## Navigation first (Gavin, 2026-12-04: "Move nav to the front")

D1a navigation is complete. [#804](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/804) approved the map, [#805](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/805) installed the five tabs and YOU shell, [#806](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/806) gave buried screens direct paths, and [#807](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/807) retired old entries and preserved saved links. L15b was next in the approved order and is already merged in [#801](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/801). The rest of D1 stays in its existing order under Claude Code, except slice A (the audit and baseline), which Gavin gave to Codex with the L6b gate waived for that slice alone; it is [#809](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/809), finished by Claude Code after Codex ran out of usage.

Every new screen has a home in TODAY, FUEL, +LOG, TRAIN or YOU. Its brief names the tab and the path of at most two taps, as recorded in [NAV-002](../decisions/NAV-002.md).

## First-look fixes (Gavin, 2026-12-07: "Send it")

A tap test of the five tabs found three things a newcomer trips on. Gavin, 20:33 CT, to sending fixes 1 to 3: **"Send it"**; his goal: "I want to be sure anyone could open the operating system and figure out what it does and how to use it." Row D1b goes **after L11 merges and before L12**: L11 > **D1b** > L8 > L12 > L13 > L14 > L1 onward. Like D1a, DESIGN-002's L6b gate and its "no Design PR while a 1.1 PR is open" don't apply to D1b. Fixes 4 to 6 (FUEL's look-alike buttons, jargon, old MORE leftovers): Gavin, 2026-12-08, 18:41 CT, **"Send it"** to recording them as Design 1 findings. They are items in [GRAYSON-DESIGN-002](GRAYSON-DESIGN-002.md)'s slices C, D and E and are built with those slices, in row D1's place; **no new row and no change to the order** (D1b > L8 > L12 as above). Renames wait on his pick.

| # | Piece | Brief | Builder | Waits on | Lane |
|---|---|---|---|---|---|
| D1b | A welcome on first open (once per device, reachable again at YOU → Settings → How this app works); past meals fixed inside FUEL (Food history stays in FUEL, 2 to 3 taps to a past meal's fix sheet); Settings and Backup one tap from the top of YOU (they stay at the bottom) | [GRAYSON-TAP-FIXES-001](GRAYSON-TAP-FIXES-001.md). One PR | Claude Code ("Project GRAYSON TRAIN builder") | L11 merged (one builder at a time); no TODAY card, data, Dexie, Engine or Health Bridge change | PROTECTED |

## Launch 1.1, after 1.0 (Gavin, 2026-11-27)

Gavin, 22:17 CT: **"We will just focus on getting to 1.1"**; 22:28 CT, on these briefs: **"You start here and get
ready for a builder to start."** **No 1.1 row starts until 1.0's last row, X6, merges.** Until then the Launch 1.0
section below wins. Builders take turns (Gavin, 18:52 CT: "one at a time"): one row is built at a time, in this order.
A fresh-context reviewer on every PR; Gavin merges every PROTECTED row.

| # | Piece | Brief | Builder | Waits on | Lane |
|---|---|---|---|---|---|
| L6a | A calm scale: trend window he sets, "doesn't count" on a weigh-in, a water line, after-sleep and shift tags, a logging check without blame, and the strength guardrail (a main lift falling 2 sessions while losing fast offers a slower pace, his yes first) | [GRAYSON-PLATEAU-001](GRAYSON-PLATEAU-001.md) Part 1 (Gavin, 2026-11-30: "Brief it as L6"; "Yes" to moving it up to right after L0, so it lands near block start Dec 7; "Do both" moved the strength guardrail here from L6b, section 5a) | Delta-track ("Project Grayson codex notes") | L0 merged; no TODAY, TRAIN UI or Health Bridge change | PROTECTED |
| L9 | Fix old records: any past meal, water or protein log can be fixed, moved or removed; a whole workout can be removed or re-timed; a missed workout can be logged after the fact. All with UNDO | [GRAYSON-OLD-RECORDS-001](GRAYSON-OLD-RECORDS-001.md) (Gavin, 2026-11-30 02:09 CT: "Do both"). Three PRs: L9a meals (FEATURE, merged #793), L9b remove and re-time a workout (merged #796), L9c log a past workout. Then L9d, below | L9a Delta-track ("Project Grayson codex notes"); L9b and L9c TRAIN builder ("Project GRAYSON TRAIN builder") | L6a merged; L9b after L9a, L9c after L9b; no TODAY, Dexie or Health Bridge change | L9a FEATURE; L9b, L9c PROTECTED |
| L8 | The block review, finished: two quick taps (a lift that bothered a joint, one he'd rather not do), lifts up, held or down from week 1 to the last full week with a noise band, weight loss a week against his pace, sleep, then at most 3 changes with ACCEPT, EDIT or KEEP AS IS (the pace is one: slower when lifts fell while losing faster than planned, faster when lifts held and protein was met, never above 1% a week or a maintenance week), next block in one tap, every review saved and reopenable, Delta reads it | [GRAYSON-BLOCK-REVIEW-001](GRAYSON-BLOCK-REVIEW-001.md) (Gavin, 2026-12-02 21:41 CT: "Build it before Jan 2"; 21:48 CT, "2 Both ways" for the pace). One PR. **Must merge by Dec 28** for his Jan 2 review | Claude Code ("Project GRAYSON TRAIN builder"), from Dec 8 (Gavin: Codex ran out of usage; Claude Code owns L8 through merge and Codex stays off it). Codex built PR #817 up to `f975f33` | L6a and L9c merged (reads L6a's guardrail and pace; counts sessions through L9's readers); no TODAY, weekly or Health Bridge change | PROTECTED |
| L1 | Delta logs meals from real numbers | [GRAYSON-MEAL-LOOKUP-001](GRAYSON-MEAL-LOOKUP-001.md), slices B and C (slice A is A1 in 1.0) | Delta-track ("Project Grayson codex notes") | X5, L9 (all three PRs) and L8 merged; rebases on L9a's fix sheet | PROTECTED |
| L2 | Rest alert with the phone locked | [GRAYSON-REST-ALERT-001](GRAYSON-REST-ALERT-001.md) | TRAIN builder ("Project GRAYSON TRAIN builder") | L1 merged; the only Health Bridge change open | PROTECTED |
| L3 | Photo of a nutrition label fills a food | [GRAYSON-LABEL-SCAN-001](GRAYSON-LABEL-SCAN-001.md) | Delta-track ("Project Grayson codex notes") | L2 merged; uses L1's source field; Dexie v30 | PROTECTED |
| L4 | Delta sees tonight's shift plan; buzz at the caffeine cutoff; alert cap 4; every alert's name and time editable | [GRAYSON-SHIFT-PLAN-001](GRAYSON-SHIFT-PLAN-001.md) (Gavin, 2026-11-29: "Add both"; "Raise cap to 4... I can change the name and times"). Two PRs: L4a Parts A and B, L4b Part C. Lift-timed fasting reuses its shift-plan read | Delta-track ("Project Grayson codex notes") | L3 merged; L4b after L4a; no Health Bridge change | PROTECTED |
| L5 | "Back after 4 days": after 3 or more quiet lived days, one TODAY quiet line says pick up from today, with one tap to mark gap days not fully logged so the burn estimate stays honest | [GRAYSON-COMEBACK-001](GRAYSON-COMEBACK-001.md) (Gavin, 2026-11-29: "Move it to 1.1") | Delta-track ("Project Grayson codex notes") | L4b merged; reuses the usual-day median L6a exports; one TODAY PR open at a time; no TRAIN files | PROTECTED |
| L6b | A real stall only after 3 weeks under half pace, then one fix a week in order: data, calories (strength, protein and a resting heart rate above his usual first; resting heart rate may only hold a cut back), steps, sleep | [GRAYSON-PLATEAU-001](GRAYSON-PLATEAU-001.md) Part 2 (Gavin, 2026-11-30: "Brief it as L6"; 2026-12-07: "Yes" to the resting heart rate hold, section 7 step 2c). No maintenance week. Needed by about Dec 28. The block review's `PACE` suggestion (Part 2 section 9) is built in L8 instead; L6b reuses it | Delta-track ("Project Grayson codex notes") | L5 merged; no TODAY, TRAIN UI or Health Bridge change | PROTECTED |
| D1 | Design 1: one design system, tabs TODAY · FUEL · +LOG · TRAIN · YOU (MORE folded into YOU), the red Delta mark on every screen, one-tap repeat logs, TRAIN HUD, night mode on his schedule | [GRAYSON-DESIGN-002](GRAYSON-DESIGN-002.md) (Gavin, 2026-11-30: "All three"; "Make it the Delta mark"; "Fold MORE into YOU"; "Add all five"). Supersedes DESIGN-001. One PR per slice, A to J. Slice D's navigation part is built first as D1a (above) | Claude Code (Gavin names the chat) | **L6b merged** (L7 comes after D1: Gavin, 2026-11-30, "Go with your picks"); no Design PR while a 1.1 PR is open; one Design PR at a time | PROTECTED |
| L10 | CPAP nights from myAir: import his myAir file (re-runnable, UNDO), fix a day sleep split across two myAir dates first, one line under sleep on YOU beside Garmin (no score, streaks or colors), every night's mask time, AHI and leak editable (marked edited, undoable, kept through re-imports; Gavin, 2026-12-01: "Add edits first"), ask once with one tap when Garmin sleep is well over mask time, and a day-off sleep note L7 reads to put the sleep block first | [GRAYSON-CPAP-IMPORT-001](GRAYSON-CPAP-IMPORT-001.md) (Gavin, 2026-12-01: started "Write the CPAP sleep import brief?" from his Tasks page). One PR. No real myAir data or figures in the repo | Gavin names the chat | D1 (every slice) merged; L3's Dexie v30 landed; no TODAY, Engine or Health Bridge change | PROTECTED |
| L7 | Delta plans the night: talk it through, one editable draft card, "Add to my night", a timeline built around the shift with a locked sleep block, then meal windows, workout fit, running late, skip, sleep-safe reminders and standing rules | [GRAYSON-NIGHTPLAN-001](GRAYSON-NIGHTPLAN-001.md) (Gavin, 2026-11-30: "Brief it as L7"; his Moonshot bet 1). Two PRs: L7a Parts 1, 2, 3, 9; L7b the rest. Gavin, 2026-11-30 07:46 CT, "Go with your picks": after Design 1, fasting tie kept, alerts stay at 4 | Delta-track ("Project Grayson codex notes") | D1 (every slice) merged, then L10 (only Part 3 item 4 reads it; L7a ships without it if L10 isn't in); L7b after L7a; one TODAY PR open at a time; no Health Bridge change | PROTECTED |

Also on the 1.1 list, not briefed yet: sets per muscle, the stall with its reason and the shift-shaped session. The
muscle-keeper is now the strength guardrail in L6a (Gavin, 2026-11-30: "Do both"). Recipes and micronutrients come later, not in 1.1. Design 1 (row D1) waits until after 1.1, then L10 (CPAP nights, Gavin 2026-12-01), then L7 (the night plan).

## Block review before rough weeks (Gavin, 2026-12-08)

D1b merged in #813. Claude Code is the sole builder until L8 merges (Gavin, Dec 8: Codex ran out of usage and stays off L8). Build L8 ([#817](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/817)) before L12 and merge L8 by Dec 28.
L12 will add the rough-week display and full-week comparison adjustment to the L8 review.
L8 merged (#817). L12 merged (#818): it adds the rough-week line to the block review and keeps rough weeks out of the full-week comparison. Gavin, Dec 9: "Let's just keep adding features for now." L16a (HABIT-EDIT-001) is in review on `claude/grayson-daily-checks-a`. L16a [#819](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/819), L16b [#821](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/821) and L16c [#822](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/822) are open together, stacked (Gavin, Dec 9: "Merge all 3 slices then or tell me how to do it"); Gavin merges them in that order. All three merged (Dec 9). L16d (the fasting plan) merged as [#824](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/824), with its import-cycle fix [#825](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/825). L16e (protect protein and the heads-up) merged as [#826](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/826). L16f (lock screen timer, Health Bridge) merged as [#827](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/827). L16g (one day line and Google Calendar on his yes) merged as [#830](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/830) (Gavin, Dec 10: "start L16g. Let's start a sprint"). L16h ("Log the night" at shift-down) merged as [#831](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/831). L16i (patterns, not streaks), the last L16 slice, is in review as [#832](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/832) on `claude/grayson-daily-checks-i`. **L1** (MEAL-LOOKUP-001 slices B and C): built on Nov 30 as #785, which closed unmerged while L8 and L9 were still open. Gavin, Dec 9: **"Yes"** to the Delta-track session (`ccr-380c4225`) taking it over on its own branch `claude/grayson-meal-lookup-001`, master merged in; merged as [#828](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/828).

## Training block additions (Gavin, 2026-12-02: "All four")

From the weekly GRAYSON scout's four training and running ideas (Dec 2). Gavin, 21:48 CT, asked which to brief:
**"All four"**. Ideas 1 and 2 matter most during the training block (Dec 7 to Jan 3), so they slot in early; 3 and 4
follow L8. **This section places these four rows in the 1.1 order above**, which stays as written: read it as
L6a > L9a > **L11** > L9b > L9c > **L15** > L8 > **L12** > **L13** > **L14** > L1 onward (L15, the shot log, is
placed in its own section below). One builder at a time, as always. When the table above
is next edited (for example after PR #790 merges), these rows can move into it.

| # | Piece | Brief | Builder | Waits on | Lane |
|---|---|---|---|---|---|
| L11 | Swap for today only or from now on, chosen at the swap; "also in B?" when the move is in another routine; the end card asks only about changes not yet decided | [GRAYSON-SWAP-SCOPE-001](GRAYSON-SWAP-SCOPE-001.md) (scout idea 2) | TRAIN builder ("Project GRAYSON TRAIN builder") | L9a merged; no TODAY, Engine or Health Bridge change | FEATURE |
| L12 | Plan a rough week: why (sick, sore or hurt, slammed, away, rough), which days, how to keep lifts (rest, short forms, home, around the sore area, always at full weight), how to come back, and whether the block end moves. L6a's guardrail skips those days | [GRAYSON-COMEBACK-001](GRAYSON-COMEBACK-001.md) **Part B** (scout idea 1, added to the L5 brief; Part A stays row L5) | TRAIN builder ("Project GRAYSON TRAIN builder") | L8 merged; no TODAY component or Health Bridge change | PROTECTED |
| L13 | Start the 9-week run plan at your level: one question before the first run, a Garmin hint, and STEP BACK a week after two stopped runs | [GRAYSON-RUN-LEVEL-001](GRAYSON-RUN-LEVEL-001.md) (scout idea 3, add-on to B1) | TRAIN builder ("Project GRAYSON TRAIN builder") | L8 merged; no Health Bridge change | FEATURE |
| L14 | A note on a whole routine, and notes for today only on an exercise or the workout, kept in History and readable by Delta and the block review | [GRAYSON-WORKOUT-NOTES-001](GRAYSON-WORKOUT-NOTES-001.md) (scout idea 4, extends B10) | TRAIN builder ("Project GRAYSON TRAIN builder") | L13 merged; no TODAY, Engine or Health Bridge change | PROTECTED |

Ties to rows above: L8 compares the old lift up to a permanent swap (L11) and the replacement from its first session. L12 adds the rough-week display and limits the comparison to full weeks. L14 can add workout notes. Part A of
COMEBACK (L5) says "Rough week done" when a planned rough week covered the gap. L6b doesn't count a rough week as a
stalled week.

## Removed workouts stop counting on TODAY (Gavin, 2026-12-03: "Yes, that all sounds good")

From the L9b PR (#796): two TODAY checks still counted a removed workout. Gavin, 00:57 CT, to "a removed workout
shouldn't count as done or as followed ... a small separate fix after L9c": **"Yes, that all sounds good."** It goes
right after L9c and before L15: L6a > L9a > L11 > L9b > L9c > **L9d** > L15 > L8 > L12 > L13 > L14 > L1 onward.

| # | Piece | Brief | Builder | Waits on | Lane |
|---|---|---|---|---|---|
| L9d | A removed workout no longer marks today's planned work done or an accepted recommendation followed (OPEN WORKOUT ON TRAIN comes back); a moved one counts on its new day; UNDO restores the old counting. No visual change | [GRAYSON-REMOVED-COUNTS-001](GRAYSON-REMOVED-COUNTS-001.md). One PR. Minimum Day's move check is left out | TRAIN builder ("Project GRAYSON TRAIN builder") | L9c merged; no Engine file, TODAY UI, Dexie or Health Bridge change | PROTECTED |

## Shot log (Gavin, 2026-12-02: "Yes, write L15")

From Grok Round 10 (medication companion apps). Gavin, 22:26 CT, shown the six parts and the slot: **"Yes, write L15"**.
It goes after L9b, L9c and L9d and ahead of L8, so the order reads L6a > L9a > L11 > L9b > L9c > L9d > **L15** >
L8 > L12 > L13 > L14 > L1 onward.

| # | Piece | Brief | Builder | Waits on | Lane |
|---|---|---|---|---|---|
| L15 | Shot log: one-tap dose, site and time with the next site suggested and one shot-day alert; side effects 0–10 against days since the shot; an optional food-noise slider; dose changes marked on the weight trend (never a dose suggestion); a shot-day mover that checks the 72-hour gap and moves only on his yes; an editable doctor page. Delta reads it only with his yes | [GRAYSON-SHOT-LOG-001](GRAYSON-SHOT-LOG-001.md). Two PRs: L15a Parts 1 to 3, setup, alert and export; L15b Parts 4 to 6, weekly and Delta. No drug-level chart | The builder free after L9d (default Claude Code "Project GRAYSON TRAIN builder"; Gavin may name another) | L9d merged; L15b after L15a; no TODAY, TRAIN UI, Dexie or Health Bridge change; alert cap stays 3 until L4 | PROTECTED |

## Daily checks and the fasting plan (Gavin, 2026-12-08: "Write it with all 13")

From his screenshot of a lifestyle logging screen and thirteen ideas grown from it. Gavin, 18:57 CT: **"Write it with
all 13"**; it was offered as a build after L8. **L16 comes after L8 and moves no existing row:** read the order as
... > L8 > L12 > **L16** > L13 > L14 > L1 onward. Its slices go one at a time, a to i, by one builder. L16f is a Health
Bridge change, so it waits while any other Health Bridge PR is open; L16h is a TODAY change, so one TODAY PR at a time.

| # | Piece | Brief | Builder | Waits on | Lane |
|---|---|---|---|---|---|
| L16 | Daily checks: his own list with an X and a check, the week row, 1d/7d/4w/12w, exercise pre-filled from records for his tap, fix any past day; a fasting plan around the shift (per-kind windows and lengths, flip day, templates incl. Night shift, never over sleep, lift days, what breaks a fast, pause); a protein-protecting heads-up; lock screen timer and wrist test; one day line with Google Calendar on his yes; "Log the night" at shift-down; patterns, not streaks | [GRAYSON-DAILY-CHECKS-001](GRAYSON-DAILY-CHECKS-001.md). Nine PRs: L16a (HABIT-EDIT-001 as written, skipped if already merged), L16b screen, L16c "Had a drink", L16d fasting plan, L16e heads-up, L16f lock screen (Health Bridge), L16g day line and calendar, L16h shift-down line, L16i patterns | The builder free after L8 (default Claude Code "Project GRAYSON TRAIN builder"; Gavin may name another) | L8 merged; each slice after the one before; no Dexie version, Engine or recommendation-priority change | L16a to L16i PROTECTED |

## Body data for the cut (Gavin, 2026-12-09: "All five")

From the weekly GRAYSON scout's five body-data ideas (Backlog SC-11 to SC-15). Gavin, 07:44 CT: **"All five"**. Lean
mass rests on the tape body-fat idea (SC-1), so its neck site and stored height come with it. **L17 comes after L16 and
moves no existing row:** read the order as ... > L8 > L12 > L16 > **L17** > L13 > L14 > L1 onward. Its slices go one at
a time, a to e, by one builder. No slice touches TODAY or Health Bridge.

| # | Piece | Brief | Builder | Waits on | Lane |
|---|---|---|---|---|---|
| L17 | Body data: weekly loss as a % of body weight beside his pace on YOU / Weight, amber when faster (a); the next steps to his goal, each with its date, step size his (b); trend weight and waist under the two compared photos (c); height once and a neck tape site (d); waist-to-height, a body-fat estimate and a steady lean-mass line (e) | [GRAYSON-BODY-DATA-001](GRAYSON-BODY-DATA-001.md). Five PRs, L17a to L17e: a merged #835 (follow-up #836), b #837, c #838 (follow-up #839), d [#843](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/843) (merged by Gavin), e [#845](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/845) (Builder merges) | Claude Code ("Project GRAYSON TRAIN builder") | L16 merged (all slices) | a, b, c, e FEATURE; d PROTECTED |

## FUEL's meals in order (Gavin, 2026-12-12: "it took me a long time to find where to even go")

From his FUEL screenshot on a work night. Gavin, 20:34 CT: "The 2nd screen shot is the saved meals. It takes up most of
the page on the fuel tab and I think it looks bad and it isn't organised. I also tried to add and edit a meal I had for
breakfast and it took me a long time to find where to even go as well as to edit it. I ended up logging the meal 3 more
times before I figured it out." **L18 comes after L17 and moves no existing row:** read the order as ... > L16 > L17 >
**L18** > L13 > L14 > L1 onward. Its slices go one at a time, a to d, by one builder. Gavin, 21:03 CT: **"Yes to both"**,
so L18b (ask before a second log) and L18d (four FUEL buttons now) are in; L18a follows Design 1 item 14's FUEL order, so Design 1 restyles it later rather than redoing it.

| # | Piece | Brief | Builder | Waits on | Lane |
|---|---|---|---|---|---|
| L18 | FUEL: today's meals open first, one tap to fix (a); saved meals as five short rows with a search, a small Log and "Logged 7:42 PM", the rest behind All saved meals (a); an ask before a second log within the hour with FIX THAT ONE, and KEEP ONE for repeats (b); UNDO on a saved meal's edit and BRING BACK for a put-away meal (c); Design 1's four FUEL buttons now (d) | [GRAYSON-SAVED-MEALS-001](GRAYSON-SAVED-MEALS-001.md). Four PRs, L18a to L18d: a [#847](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/847) merged; b in review (Gavin merges) | Claude Code ("Project GRAYSON TRAIN builder") | L17 merged (all slices); no TODAY, Engine, event, Dexie or Health Bridge change | a FEATURE; b, c, d PROTECTED |

## Launch 1.0 first (Gavin, 2026-11-26)

Gavin, 05:39 CT: **"I like the idea of the smaller launch. I think we shift into that mode."** 05:51 CT, **"Yes"** to
putting it at the top of this file. Launch 1.0 is FUEL and TRAIN finished, plus the lighter-night card: he can run a
full 4-week block on GRAYSON alone, eating to the right target for each kind of day. The plan:
[GRAYSON Launch 1.0](https://claude.ai/artifact/AQxmupxcn7MBbP4uSjqeJ7).

**This section wins over everything below it.** Each session builds only its 1.0 rows, in order, until they're done.
Every other row below waits until after 1.0, including the rest of the Delta-track queue (CARRY onward is built;
BRISK onward waits). New ideas go on the "after 1.0" list, not into briefs. All the usual rules still hold: one TODAY
PR open at a time across both sessions, a fresh-context reviewer on every PR, Gavin merges every PROTECTED row.

| # | Piece | Brief | Builder | Waits on | Lane |
|---|---|---|---|---|---|
| X1 | Browser focus checks wait for focus | [GRAYSON-FLAKES-003](GRAYSON-FLAKES-003.md) | Delta-track | nothing: first | ROUTINE |
| F1 | A calorie target for each kind of day | [GRAYSON-DAY-TARGETS-001](GRAYSON-DAY-TARGETS-001.md) | Delta-track | X1 | PROTECTED |
| F2 | Your meals that fit what's left | [GRAYSON-FITS-NOW-001](GRAYSON-FITS-NOW-001.md) | Delta-track | F1 | FEATURE |
| F3 | Protein heads-up | [GRAYSON-PROTEIN-HEADSUP-001](GRAYSON-PROTEIN-HEADSUP-001.md) | Delta-track | F1 | PROTECTED |
| F4 | Honest burn estimate | [GRAYSON-MISSION-REVIEW-001](GRAYSON-MISSION-REVIEW-001.md), **slice A only** | Delta-track (moved from Claude Code row 14, so Claude Code stays on TRAIN) | F1 | PROTECTED |
| X2 | Lighter last night, in one tap | [GRAYSON-LIGHTER-NIGHT-001](GRAYSON-LIGHTER-NIGHT-001.md) | Delta-track | F2; a TODAY change | PROTECTED |
| X4 | Home workouts in one tap, a home twin, stretch routines that fit the hour | [GRAYSON-HOME-STRETCH-001](GRAYSON-HOME-STRETCH-001.md), three PRs A, B, C | Delta-track | X2; slice C also waits on T1 and T2 (merged) | PROTECTED |
| T1 | One routine editor | [GRAYSON-ROUTINE-EDIT-001](GRAYSON-ROUTINE-EDIT-001.md) | Claude Code | nothing: first | PROTECTED |
| T2 | Add and swap mid-workout | [GRAYSON-WORKOUT-CHANGES-001](GRAYSON-WORKOUT-CHANGES-001.md) | Claude Code | T1 | PROTECTED |
| T3 | Empty workout, START on TODAY | [GRAYSON-ONE-OFF-001](GRAYSON-ONE-OFF-001.md) | Claude Code | T2; a TODAY change | PROTECTED |
| T4 | The week on Week A and Week B | [GRAYSON-WEEK-PLAN-001](GRAYSON-WEEK-PLAN-001.md) | Claude Code | T3 | PROTECTED |
| T5 | 4 to 6 week blocks and the block review | [GRAYSON-BLOCK-CYCLE-001](GRAYSON-BLOCK-CYCLE-001.md) | Claude Code | T4 | PROTECTED |
| T6 | Drop, failure and timed sets | [GRAYSON-SET-TYPES-001](GRAYSON-SET-TYPES-001.md) | Claude Code | T5 | PROTECTED |
| T7 | The open exercise library | [GRAYSON-OPEN-LIBRARY-001](GRAYSON-OPEN-LIBRARY-001.md) | Claude Code | T6 | PROTECTED |
| X3 | TRAIN as the one home for training | [GRAYSON-TRAIN-HOME-001](GRAYSON-TRAIN-HOME-001.md) | Claude Code | T7 | FEATURE (Gavin merges in 1.0) |
| A1 | Branded food search logs per-serving numbers | [GRAYSON-MEAL-LOOKUP-001](GRAYSON-MEAL-LOOKUP-001.md), **slice A only** | Codex ("GRAYSON home lane" chat) | nothing: next, while Claude Code is out | FEATURE (Gavin merges in 1.0) |
| X5 | Garmin runs and workouts come into TRAIN | [GRAYSON-GARMIN-WORKOUTS-001](GRAYSON-GARMIN-WORKOUTS-001.md) | Claude Code | A1 merged (builders take turns); the only Health Bridge change open | PROTECTED |
| X6 | TRAIN redesign: A · B · C and one red START, Gym Mode as the workout, one end card, one library list | [GRAYSON-TRAIN-LAYOUT-001](GRAYSON-TRAIN-LAYOUT-001.md), two PRs (live, then start) | Claude Code ("Project GRAYSON TRAIN builder") | X5 step 2 (#765) merged (builders take turns) | FEATURE (Gavin merges in 1.0) |
| X7 | TRAIN start screen: workout starts red, one Options button, editable routine estimates and plain language | [GRAYSON-TRAIN-LAYOUT-002](GRAYSON-TRAIN-LAYOUT-002.md), one PR | Codex | X6 (#767) merged and Pages deployed with #770 | FEATURE (Gavin merges in 1.0) |
| X8 | Delta resolves dates and keeps the conversation after failed sends | [GRAYSON-DELTA-FIX-001](GRAYSON-DELTA-FIX-001.md), one PR | Codex | X7 (#772) merged | PROTECTED (Gavin merges) |

**Merged so far (2026-11-28):** X1 #733 and #744, F1 #736, F2 #737 and #739, F3 #740, F4 #738, X2 #743, X4 slice A #745 and slice B #749, T1 #730, T2 #735, T3 #734, T4 #742, T5 #746, T6 #748, T7 #750, X3 #751. Open: X4 slice C #752, X3 follow-up #753 (its review found routines unreachable mid-workout).

X6 joined 1.0 on Gavin's words 2026-11-28, 20:58 CT, that TRAIN "feels messy and overly complicated", and 21:01 CT, "Ya, I think you should guide tonights work flow": the TRAIN part of the Nov 27 design talk, pulled ahead of Design 1 so his block starts on it.

**Checkpoint:** 1.0 merged and phone-checked by Fri Dec 4, so the first 4-week block on GRAYSON alone (no Hevy, MuscleWiki or Couch to 5K) starts Mon Dec 7. X4 joined 1.0 on Gavin's **"Yes"**, 14:48 CT. X5 joined 1.0 on Gavin's "I think we do 1 for now", 2026-11-27 21:26 CT; the rest alert and a label photo scan go to 1.1. A1 joined 1.0 on Gavin's **"Yes, add it to 1.0"**, 2026-11-27 22:38 CT: today's USDA search appears to show and log branded foods' per-100 g numbers as one serving.

X4 and the TRAIN builder's T3 to T7 both touch TRAIN screens: X4 keeps its UI in new files and rebases before each PR opens.

F3 and F4 don't share files with F2, so either may go while F2 waits on review. MISSION-REVIEW-001 slice B stays with
Claude Code after 1.0. PR #694 (ASKS-COUNT) stays out of 1.0.

**Launch 1.1:** see the Launch 1.1 section at the top of this file.

**Design 1 (now row D1, [GRAYSON-DESIGN-002](GRAYSON-DESIGN-002.md), after 1.1; the paragraph below is history), after 1.0 (Gavin, 2026-11-27 21:40 CT: "I don't think it necessarily needs to be done for the 1.0
launch... It dosent feel like a professionally designed and tested app // life os."):**
[GRAYSON-DESIGN-001](GRAYSON-DESIGN-001.md). An audit and baseline, one design system (tokens and shared
components), every screen onto it, the five tabs TODAY · FUEL · LOG · TRAIN · YOU, Delta as the one name, a night
mode, then an after pass against before-and-after targets. Not in 1.0 and no builder slot yet: Gavin picks the builder
and the start, one PR open at a time.

## Delta-track Claude Code session `ccr-380c4225` (TODAY, sleep, home; Grok Bot's queue)

Grok Bot ran out of usage on 2026-11-24 at about 8:35 PM CT. Gavin gave its unstarted briefs to the Delta-track session
(2026-11-25, his pick "1"). Its rows 1 to 5 (TODAY-SPLIT-003, TODAY-CALM-001, PLAN-FRESH-001, DICTATE-001,
WORK-RECORD-001) are built and listed under Done. If the session is already partway into C6.6 (the earned challenge
ladder), it finishes that first. Every row gets a fresh-context reviewer; a FEATURE row may self-merge with green CI
and that reviewer's PASS; Gavin merges every PROTECTED row. Still one TODAY PR open at a time across both sessions.

**FUEL first (Gavin, 2026-11-25: "the first 2 area we get to being above amazing is nutrition and Train"):** [GRAYSON-DAY-TARGETS-001](GRAYSON-DAY-TARGETS-001.md), a calorie target for each kind of day, goes next after WINDOW-REVIEW-001 and any row already open, ahead of the unstarted rows below. PROTECTED. Then, from Gavin's "Brief all four" (2026-11-26): [GRAYSON-FITS-NOW-001](GRAYSON-FITS-NOW-001.md), his own saved meals that fit what's left of today (FEATURE), then [GRAYSON-PROTEIN-HEADSUP-001](GRAYSON-PROTEIN-HEADSUP-001.md), one calm line when protein runs well under target on several logged days (PROTECTED).

| # | Brief | Row | Why here | Lane |
|---|---|---|---|---|
| 1 | [GRAYSON-CARRY-001](GRAYSON-CARRY-001.md) | B6 | Quick: plugs into the close that TODAY-CALM orders. Done (#720 + follow-up). | PROTECTED |
| 2 | [GRAYSON-SHIFTDOWN-TAPS-001](GRAYSON-SHIFTDOWN-TAPS-001.md) | C2.2 | Quick: "First at home" is a TODAY-CALM quiet line. Done (#722). | FEATURE |
| 3 | [GRAYSON-FLIP-PLAN-001](GRAYSON-FLIP-PLAN-001.md) | C2.4 | Sleep-plan cards; its flip days reach the phone through PLAN-FRESH's hand-off. Done (#723, follow-up #725). | PROTECTED |
| 4 | [GRAYSON-HOME-LASTDONE-001](GRAYSON-HOME-LASTDONE-001.md) | C3.1 | Quick: a read of records already kept. Done (#724). | FEATURE |
| 5 | [GRAYSON-RUN-DEBRIEF-001](GRAYSON-RUN-DEBRIEF-001.md) | C2.5 | Quick: a journal entry through existing commands. Done (#726). | FEATURE |
| 6 | [GRAYSON-WINDOW-REVIEW-001](GRAYSON-WINDOW-REVIEW-001.md) | C4.8c | The smart eating window. In review (branch `ccr-380c4225-window-review`). | PROTECTED |
| 7 | [GRAYSON-BRISK-001](GRAYSON-BRISK-001.md) | NHS Active 10 | Brisk minutes from Garmin steps. The only open Health Bridge change; slice B after his phone check of slice A. WEEKLY-ACTION's brisk option plugs in. | PROTECTED |
| 8 | [GRAYSON-QUIT-BREATHE-001](GRAYSON-QUIT-BREATHE-001.md) | NHS Quit Smoking | Quick: a breathing guide inside the quit tracker. No shared files with BRISK, so build it while BRISK waits on the phone check. | PROTECTED |
| 9 | [GRAYSON-HABIT-EDIT-001](GRAYSON-HABIT-EDIT-001.md) | E5 | Rename a habit, change its schedule without rewriting old days, bring one back, remove a wrong clean day. After STARTER-HABITS if that's open (same panel). | PROTECTED |
| 10 | [GRAYSON-HOME-PEOPLE-EDIT-001](GRAYSON-HOME-PEOPLE-EDIT-001.md) | E6 | Edit or remove home jobs, people's dates and facts where he sees them, with undo. After HOME-LASTDONE (same panel). | PROTECTED |
| 11 | [GRAYSON-SLEEP-WRONG-001](GRAYSON-SLEEP-WRONG-001.md) | E7 | Set aside a wrong Garmin night, or use his own times for it, everywhere that night is read. After FLIP-PLAN (both touch `shiftSleepPlan.ts`). | PROTECTED |
| 12 | [GRAYSON-COMING-UP-001](GRAYSON-COMING-UP-001.md) | C3.2 | A task, home job or date can show up days before it's due, by its own lead time; the Engine's arbitration is unchanged. C7.3's lead-time alert plugs in. A TODAY change. After HOME-PEOPLE-EDIT (same forms). | PROTECTED |
| 13 | [GRAYSON-ALERT-KINDS-001](GRAYSON-ALERT-KINDS-001.md) | C7.3 | Two new phone alerts: something coming up (on by default) and the caffeine cut-off (off by default), inside the 3-a-day cap. No Health Bridge change. After COMING-UP (it reads the lead time). | PROTECTED |
| 14 | [GRAYSON-ALERT-QUIET-001](GRAYSON-ALERT-QUIET-001.md) | E14 | Quiet hours that follow his sleep after shifts and on days off, and one buzz for alerts that land together. After ALERT-KINDS (same files). | PROTECTED |
| 15 | [GRAYSON-DAY-OFF-SHAPE-001](GRAYSON-DAY-OFF-SHAPE-001.md) | C3.3 | One Shape today? card on a day off: recovery, one house thing, the next workout, an optional person, and the open time left. Nothing written until KEEP THIS. On RUN OVER it carries the recovery contract. A TODAY change. B17 plugs in. | PROTECTED |

## Claude Code (TRAIN, then DATA)

### First: TRAIN basics (Gavin, 2026-11-25: "get the basics pretty close to perfect before we start building all of this ontop of it")

These five go ahead of every unstarted row below, in this order. Each builds on the one before.

| # | Brief | Why here | Lane |
|---|---|---|---|
| B1 | [GRAYSON-ROUTINE-EDIT-001](GRAYSON-ROUTINE-EDIT-001.md) | One routine editor in TRAIN, A, B and C included, with UNDO and RESET TO ORIGINAL; the programme stays in step. The rest save through it. | PROTECTED |
| B2 | [GRAYSON-WORKOUT-CHANGES-001](GRAYSON-WORKOUT-CHANGES-001.md) | ADD EXERCISE and SWAP mid-workout, then one KEEP FOR NEXT TIME. Replaces TRAIN-ORDER-001 (row 20). | PROTECTED |
| B3 | [GRAYSON-ONE-OFF-001](GRAYSON-ONE-OFF-001.md) | Empty workout, SAVE AS ROUTINE, and START on TODAY. A TODAY change: one TODAY PR open at a time across both sessions. | PROTECTED |
| B4 | [GRAYSON-WEEK-PLAN-001](GRAYSON-WEEK-PLAN-001.md) | The week laid on his Week A and Week B, one day or every week. | PROTECTED |
| B5 | [GRAYSON-BLOCK-CYCLE-001](GRAYSON-BLOCK-CYCLE-001.md) | 4 to 6 week blocks, a lighter last week, and the block review he decides by tap. Amends TRAIN Intelligence §7. | PROTECTED |

### Next: FUEL and TRAIN pass (Gavin, 2026-11-26: "Brief all four")

After B1 to B5, ahead of the queue below. They share the set logging screen, so build them in this order.

| # | Brief | Why here | Lane |
|---|---|---|---|
| P1 | [GRAYSON-SET-TYPES-001](GRAYSON-SET-TYPES-001.md) | Drop, failure and timed sets on the existing set event (optional fields only); drop sets stay out of bests and progression. After B2 (same logging screen). | PROTECTED |
| P2 | [GRAYSON-OPEN-LIBRARY-001](GRAYSON-OPEN-LIBRARY-001.md) | About 800 exercises from free-exercise-db (Unlicense), lazy-loaded, his 55 first. **Merging the brief amends the no-bulk-import line** in CAPABILITY_MAP, UX_DECISIONS and the Integrated Health Mission, for this dataset only. After P1 (it reads `measure`). | PROTECTED |

### Then the queue below

| # | Brief | Row | Why here | Lane |
|---|---|---|---|---|
| 1 | [GRAYSON-TRAIN-EDIT-001](GRAYSON-TRAIN-EDIT-001.md) | E1 | Already open as #675. Every later set (lock screen, notes) can then be corrected. | PROTECTED |
| 2 | [GRAYSON-TRAIN-RUN-CUES-001](GRAYSON-TRAIN-RUN-CUES-001.md) | B3 | The hardest TRAIN piece: an Android foreground service. First Health Bridge change; PLAN-FRESH-001 rebases on it. | PROTECTED |
| 3 | [GRAYSON-TRAIN-STANDARDS-001](GRAYSON-TRAIN-STANDARDS-001.md) | B4 | One new event for all three standards tests. | PROTECTED |
| 4 | [GRAYSON-TRAIN-LOCKSCREEN-001](GRAYSON-TRAIN-LOCKSCREEN-001.md) | C7.5 | Two-way notification into a logged set; after TRAIN-EDIT so those sets can be fixed. | PROTECTED |
| 5 | [GRAYSON-YOUR-NUMBERS-001](GRAYSON-YOUR-NUMBERS-001.md) | E9 | One page and one store for the numbers GRAYSON judges him by. E10 and every later rule read their numbers here. Two slices. | PROTECTED |
| 6 | [GRAYSON-ONE-MEMORY-001](GRAYSON-ONE-MEMORY-001.md) (**built by the Delta-track session as #704; skip it**) | C6.7 | One memory store with where each memory came from. Corrections (E8, E10) and what Delta may read (C5.5) plug in. | PROTECTED |
| 7 | [GRAYSON-TRAIN-NOTES-001](GRAYSON-TRAIN-NOTES-001.md) | B10 | Quick: after HOWTO. | FEATURE |
| 8 | [GRAYSON-TRAIN-BODYMAP-001](GRAYSON-TRAIN-BODYMAP-001.md) | B7 | Quick: after HOWTO. | FEATURE |
| 9 | [GRAYSON-WHAT-MOVES-001](GRAYSON-WHAT-MOVES-001.md) | C6.3 | DATA, read only. | FEATURE |
| 10 | [GRAYSON-ASKS-COUNT-001](GRAYSON-ASKS-COUNT-001.md) | B15 | Open as #694. WORK-RECORD-001 (#706) merged first with Dexie v28, so #694 moves to v29 (and `CURRENT_SCHEMA_VERSION` in its migration test) and gets a fresh-context review. | PROTECTED |
| 11 | [GRAYSON-NOT-RIGHT-001](GRAYSON-NOT-RIGHT-001.md) | E8 | "That's not right" on every Why, saved into ONE-MEMORY's store. E10 reads these corrections. ONE-MEMORY merged (#704), so it can start. | PROTECTED |
| 12 | [GRAYSON-DELTA-READS-001](GRAYSON-DELTA-READS-001.md) | C5.5 | What Delta may read, per kind of record, with today's behaviour as the default; then which private kinds stay out of the Drive backup. Two slices. Doesn't need ONE-MEMORY, so build it first if NOT-RIGHT is still waiting. | PROTECTED |
| 13 | [GRAYSON-TEACH-DEFAULTS-001](GRAYSON-TEACH-DEFAULTS-001.md) | E10 | After the same fix three times, Delta offers to change the number behind it, on his tap. Needs YOUR-NUMBERS and NOT-RIGHT. | PROTECTED |
| 14 | [GRAYSON-MISSION-REVIEW-001](GRAYSON-MISSION-REVIEW-001.md) | C4.5 | **Slice A moved to the Delta-track session for Launch 1.0 (F4); slice B stays here, after 1.0.** Two slices: "Not fully logged" days leave the burn estimate, then one monthly Mission panel with at most one change. Slice B after ASKS-COUNT (#694). | PROTECTED |
| 15 | [GRAYSON-EXPORT-ALL-001](GRAYSON-EXPORT-ALL-001.md) | C8.3 | Read-only CSV areas for sleep, check-ins, journal, notes, home, people and work record. Shares no files with the rows above, so build it whenever the next one waits on a merge. | FEATURE |
| 16 | [GRAYSON-WEEKLY-ACTION-001](GRAYSON-WEEKLY-ACTION-001.md) | NHS Weight Loss Plan | One suggested weekly focus tied to his targets, in the Mission review's order. After MISSION-REVIEW-001; changes REVIEW-001's "no recommendation" rule for the focus only. | PROTECTED |
| 17 | [GRAYSON-STARTER-HABITS-001](GRAYSON-STARTER-HABITS-001.md) | NHS Drink Free Days | Quick: one-tap starters in Add a habit, including drink-free days. Shares no files with the rows above. | FEATURE |
| 18 | [GRAYSON-MONTH-PATTERNS-001](GRAYSON-MONTH-PATTERNS-001.md) | C5.4 | Energy, mood and stress by shift-week position, short sleep and training over 28 days; floors of 5 a side; Delta only with personal opt-in. After DELTA-READS. | PROTECTED |
| 19 | [GRAYSON-EDITED-MARK-001](GRAYSON-EDITED-MARK-001.md) | E4 | Quick: one "edited" mark on every fixed value, with what it was a tap away. Display only. | FEATURE |
| 20 | ~~[GRAYSON-TRAIN-ORDER-001](GRAYSON-TRAIN-ORDER-001.md)~~ | B9 | **Folded into WORKOUT-CHANGES-001 (B2); skip it.** | PROTECTED |
| 21 | [GRAYSON-CAFFEINE-LOG-001](GRAYSON-CAFFEINE-LOG-001.md) | C4.3 | One-tap caffeine log, log only (Gavin's "Yes", 2026-11-25). After HABIT-EDIT if open (both add a removal type). | PROTECTED |
| 22 | [GRAYSON-TELL-DELTA-FIX-001](GRAYSON-TELL-DELTA-FIX-001.md) | E11 | Fix sleep, weight, check-ins and sets from the last 7 days by telling Delta, through the existing correction commands, each on a card he confirms. | PROTECTED |
| 23 | [GRAYSON-RESTORE-DRILL-001](GRAYSON-RESTORE-DRILL-001.md) | C8.2 | A full trial restore into a scratch copy that's then deleted; his data is never written. Shares no files with the rows above. | PROTECTED |
| 24 | [GRAYSON-CHECKIN-WORDS-001](GRAYSON-CHECKIN-WORDS-001.md) | C5.1, C5.2 | Optional feeling word and what's behind it, then how Delta should help today. Never read by capacity or the Engine. Two slices. After TELL-DELTA-FIX (both touch check-in corrections and Delta). | PROTECTED |

LOCKSCREEN-001 used to be last in Claude Code's TRAIN queue, after NOTES-001. It now comes before the quick content
briefs. It still needs TRAIN-EDIT-001 first; it and NOTES-001 both touch `TrainScreen.tsx`, so whichever is second
rebases. YOUR-NUMBERS-001 shares `progression.ts`, `coachCards.ts` and `restMemory.ts` with the TRAIN rows; it
rebases on whatever merged first.

## Next to brief

Written: E9 (YOUR-NUMBERS-001), C6.7 (ONE-MEMORY-001), B16 (WORK-RECORD-001) on 2026-11-24; E8 (NOT-RIGHT-001),
C5.5 (DELTA-READS-001), E10 (TEACH-DEFAULTS-001), C4.5 (MISSION-REVIEW-001) and C8.3 (EXPORT-ALL-001) on 2026-11-25.
From Gavin's NHS apps go-ahead (2026-11-25): BRISK-001, WEEKLY-ACTION-001, STARTER-HABITS-001 and QUIT-BREATHE-001.
Then E5 (HABIT-EDIT-001), E6 (HOME-PEOPLE-EDIT-001) and C5.4 (MONTH-PATTERNS-001) on 2026-11-25, and E7
(SLEEP-WRONG-001), E4 (EDITED-MARK-001), B9 (TRAIN-ORDER-001) and C4.3 (CAFFEINE-LOG-001, log only) the same night.
Then C3.2 (COMING-UP-001), E11 (TELL-DELTA-FIX-001) and C8.2 (RESTORE-DRILL-001). Then C7.3 (ALERT-KINDS-001, without "plan to confirm", which has nothing to alert about yet) and E14
(ALERT-QUIET-001). C7.2 was already built as PLAN-FRESH-001 (#698). Then C3.3 (DAY-OFF-SHAPE-001) and C5.1 with C5.2
(CHECKIN-WORDS-001). Then DAY-TARGETS-001 (2026-11-25), and FITS-NOW-001, PROTEIN-HEADSUP-001, SET-TYPES-001 and
OPEN-LIBRARY-001 (2026-11-26). Then, for Launch 1.0, FLAKES-003 and LIGHTER-NIGHT-001 (2026-11-26).

**Reviewers (2026-11-25):** Grok Bot is out of usage and Codex is offline, so every PR from either Claude Code
session gets a fresh-context reviewer, never the session that built it.

## Done

- D1b · [GRAYSON-TAP-FIXES-001](GRAYSON-TAP-FIXES-001.md) · A welcome on first open, past meals fixed inside FUEL, Settings and Backup one tap from the top of YOU.
- L11 · [GRAYSON-SWAP-SCOPE-001](GRAYSON-SWAP-SCOPE-001.md) · Swap for today only or from now on, at the swap ([#812](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/812)).
- D1a · [GRAYSON-NAV-FIRST-001](GRAYSON-NAV-FIRST-001.md) · Five-tab navigation (Gavin, 2026-12-04: "Move nav to the front"), built by Codex: map ([#804](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/804)), slice a ([#805](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/805)), slice b ([#806](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/806)), slice c ([#807](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/807)).
- L0 · [GRAYSON-BACKUP-FIX-001](GRAYSON-BACKUP-FIX-001.md) · Drive backup action and stale-copy warning ([#788](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/788)).
- L15 · [GRAYSON-SHOT-LOG-001](GRAYSON-SHOT-LOG-001.md) · Shot log: L15a ([#800](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/800)) and L15b ([#801](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/801)).

Built and merged on 2026-11-24: TRAIN-RUN-001 (#666), TRAIN-REST-001 (#668), CLOSE-GAPS-001 (#667), LOG-NUDGE-001
(#664), WINDOW-ALERT-001 (#672), CHECKIN-EDIT-001 (#651), FIX-UNDO-001 slice 1 (#653), WEIGHT-TREND-001 (#652), TRAIN-HOWTO-001 (#681), master fix for REST-001's select (#682), TRAIN-EDIT-001 (#675), TRAIN-RUN-CUES-001 (#683),
TODAY-SPLIT-003 slices A to D3 (through #696), TRAIN-STANDARDS-001 (#686), TRAIN-BODYMAP-001 (#691),
TODAY-CALM-001 (#697), PLAN-FRESH-001 (#698), DICTATE-001 (#699), C6.5 override as evidence (#701),
TRAIN-NOTES-001 (#689), WHAT-MOVES-001 (#693), TRAIN-LOCKSCREEN-001 (#688), WORK-RECORD-001 (#706), ONE-MEMORY-001 (#704).
