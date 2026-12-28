# GRAYSON build order: done rows and history

Moved here from [GRAYSON-BUILD-ORDER.md](../GRAYSON-BUILD-ORDER.md) on 2026-12-13 under pick 7 of the
[GRAYSON operating plan](../../decisions/GRAYSON-OPERATING-PLAN.md) (Gavin, 2026-12-12: "I also approve of all 16 of
your suggestions"). Every row here is built and merged. The text is unchanged apart from the section notes in
italics; relative links were written from `docs/agent/`, so open them from there.

## Navigation first (Gavin, 2026-12-04: "Move nav to the front")

D1a navigation is complete. [#804](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/804) approved the map, [#805](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/805) installed the five tabs and YOU shell, [#806](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/806) gave buried screens direct paths, and [#807](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/807) retired old entries and preserved saved links. L15b was next in the approved order and is already merged in [#801](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/801). The rest of D1 stays in its existing order under Claude Code, except slice A (the audit and baseline), which Gavin gave to Codex with the L6b gate waived for that slice alone; it is [#809](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/809), finished by Claude Code after Codex ran out of usage.

Every new screen has a home in TODAY, FUEL, +LOG, TRAIN or YOU. Its brief names the tab and the path of at most two taps, as recorded in [NAV-002](../decisions/NAV-002.md).

## First-look fixes (Gavin, 2026-12-07: "Send it")

A tap test of the five tabs found three things a newcomer trips on. Gavin, 20:33 CT, to sending fixes 1 to 3: **"Send it"**; his goal: "I want to be sure anyone could open the operating system and figure out what it does and how to use it." Row D1b goes **after L11 merges and before L12**: L11 > **D1b** > L8 > L12 > L13 > L14 > L1 onward. Like D1a, DESIGN-002's L6b gate and its "no Design PR while a 1.1 PR is open" don't apply to D1b. Fixes 4 to 6 (FUEL's look-alike buttons, jargon, old MORE leftovers): Gavin, 2026-12-08, 18:41 CT, **"Send it"** to recording them as Design 1 findings. They are items in [GRAYSON-DESIGN-002](GRAYSON-DESIGN-002.md)'s slices C, D and E and are built with those slices, in row D1's place; **no new row and no change to the order** (D1b > L8 > L12 as above). Renames wait on his pick.

| # | Piece | Brief | Builder | Waits on | Lane |
|---|---|---|---|---|---|
| D1b | A welcome on first open (once per device, reachable again at YOU → Settings → How this app works); past meals fixed inside FUEL (Food history stays in FUEL, 2 to 3 taps to a past meal's fix sheet); Settings and Backup one tap from the top of YOU (they stay at the bottom) | [GRAYSON-TAP-FIXES-001](GRAYSON-TAP-FIXES-001.md). One PR | Claude Code ("Project GRAYSON TRAIN builder") | L11 merged (one builder at a time); no TODAY card, data, Dexie, Engine or Health Bridge change | PROTECTED |

## Launch 1.1 rows already built

*From the Launch 1.1 table; the open rows stay in the build order.*

| # | Piece | Brief | Builder | Waits on | Lane |
|---|---|---|---|---|---|
| L6a | A calm scale: trend window he sets, "doesn't count" on a weigh-in, a water line, after-sleep and shift tags, a logging check without blame, and the strength guardrail (a main lift falling 2 sessions while losing fast offers a slower pace, his yes first) | [GRAYSON-PLATEAU-001](GRAYSON-PLATEAU-001.md) Part 1 (Gavin, 2026-11-30: "Brief it as L6"; "Yes" to moving it up to right after L0, so it lands near block start Dec 7; "Do both" moved the strength guardrail here from L6b, section 5a) | Delta-track ("Project Grayson codex notes") | L0 merged; no TODAY, TRAIN UI or Health Bridge change | PROTECTED |
| L9 | Fix old records: any past meal, water or protein log can be fixed, moved or removed; a whole workout can be removed or re-timed; a missed workout can be logged after the fact. All with UNDO | [GRAYSON-OLD-RECORDS-001](GRAYSON-OLD-RECORDS-001.md) (Gavin, 2026-11-30 02:09 CT: "Do both"). Three PRs: L9a meals (FEATURE, merged #793), L9b remove and re-time a workout (merged #796), L9c log a past workout. Then L9d, below | L9a Delta-track ("Project Grayson codex notes"); L9b and L9c TRAIN builder ("Project GRAYSON TRAIN builder") | L6a merged; L9b after L9a, L9c after L9b; no TODAY, Dexie or Health Bridge change | L9a FEATURE; L9b, L9c PROTECTED |
| L8 | The block review, finished: two quick taps (a lift that bothered a joint, one he'd rather not do), lifts up, held or down from week 1 to the last full week with a noise band, weight loss a week against his pace, sleep, then at most 3 changes with ACCEPT, EDIT or KEEP AS IS (the pace is one: slower when lifts fell while losing faster than planned, faster when lifts held and protein was met, never above 1% a week or a maintenance week), next block in one tap, every review saved and reopenable, Delta reads it | [GRAYSON-BLOCK-REVIEW-001](GRAYSON-BLOCK-REVIEW-001.md) (Gavin, 2026-12-02 21:41 CT: "Build it before Jan 2"; 21:48 CT, "2 Both ways" for the pace). One PR. **Must merge by Dec 28** for his Jan 2 review | Claude Code ("Project GRAYSON TRAIN builder"), from Dec 8 (Gavin: Codex ran out of usage; Claude Code owns L8 through merge and Codex stays off it). Codex built PR #817 up to `f975f33` | L6a and L9c merged (reads L6a's guardrail and pace; counts sessions through L9's readers); no TODAY, weekly or Health Bridge change | PROTECTED |
| L1 | Delta logs meals from real numbers | [GRAYSON-MEAL-LOOKUP-001](GRAYSON-MEAL-LOOKUP-001.md), slices B and C (slice A is A1 in 1.0) | Delta-track ("Project Grayson codex notes") | X5, L9 (all three PRs) and L8 merged; rebases on L9a's fix sheet | PROTECTED |

## Block review before rough weeks (Gavin, 2026-12-08)

D1b merged in #813. Claude Code is the sole builder until L8 merges (Gavin, Dec 8: Codex ran out of usage and stays off L8). Build L8 ([#817](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/817)) before L12 and merge L8 by Dec 28.
L12 will add the rough-week display and full-week comparison adjustment to the L8 review.
L8 merged (#817). L12 merged (#818): it adds the rough-week line to the block review and keeps rough weeks out of the full-week comparison. Gavin, Dec 9: "Let's just keep adding features for now." L16a (HABIT-EDIT-001) is in review on `claude/grayson-daily-checks-a`. L16a [#819](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/819), L16b [#821](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/821) and L16c [#822](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/822) are open together, stacked (Gavin, Dec 9: "Merge all 3 slices then or tell me how to do it"); Gavin merges them in that order. All three merged (Dec 9). L16d (the fasting plan) merged as [#824](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/824), with its import-cycle fix [#825](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/825). L16e (protect protein and the heads-up) merged as [#826](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/826). L16f (lock screen timer, Health Bridge) merged as [#827](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/827). L16g (one day line and Google Calendar on his yes) merged as [#830](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/830) (Gavin, Dec 10: "start L16g. Let's start a sprint"). L16h ("Log the night" at shift-down) merged as [#831](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/831). L16i (patterns, not streaks), the last L16 slice, is in review as [#832](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/832) on `claude/grayson-daily-checks-i`. **L1** (MEAL-LOOKUP-001 slices B and C): built on Nov 30 as #785, which closed unmerged while L8 and L9 were still open. Gavin, Dec 9: **"Yes"** to the Delta-track session (`ccr-380c4225`) taking it over on its own branch `claude/grayson-meal-lookup-001`, master merged in; merged as [#828](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/828).

## Training block additions already built

*From the Training block additions table; L13 and L14 stay in the build order.*

| # | Piece | Brief | Builder | Waits on | Lane |
|---|---|---|---|---|---|
| L11 | Swap for today only or from now on, chosen at the swap; "also in B?" when the move is in another routine; the end card asks only about changes not yet decided | [GRAYSON-SWAP-SCOPE-001](GRAYSON-SWAP-SCOPE-001.md) (scout idea 2) | TRAIN builder ("Project GRAYSON TRAIN builder") | L9a merged; no TODAY, Engine or Health Bridge change | FEATURE |
| L12 | Plan a rough week: why (sick, sore or hurt, slammed, away, rough), which days, how to keep lifts (rest, short forms, home, around the sore area, always at full weight), how to come back, and whether the block end moves. L6a's guardrail skips those days | [GRAYSON-COMEBACK-001](GRAYSON-COMEBACK-001.md) **Part B** (scout idea 1, added to the L5 brief; Part A stays row L5) | TRAIN builder ("Project GRAYSON TRAIN builder") | L8 merged; no TODAY component or Health Bridge change | PROTECTED |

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

*L17e merged as [#845](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/845) (2026-12-13), so L17 is complete.*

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

## Delta-track queue rows already built

*From the Delta-track table; row 9 (HABIT-EDIT-001) was built as L16a, [#819](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/819).*

| # | Brief | Row | Why here | Lane |
|---|---|---|---|---|
| 1 | [GRAYSON-CARRY-001](GRAYSON-CARRY-001.md) | B6 | Quick: plugs into the close that TODAY-CALM orders. Done (#720 + follow-up). | PROTECTED |
| 2 | [GRAYSON-SHIFTDOWN-TAPS-001](GRAYSON-SHIFTDOWN-TAPS-001.md) | C2.2 | Quick: "First at home" is a TODAY-CALM quiet line. Done (#722). | FEATURE |
| 3 | [GRAYSON-FLIP-PLAN-001](GRAYSON-FLIP-PLAN-001.md) | C2.4 | Sleep-plan cards; its flip days reach the phone through PLAN-FRESH's hand-off. Done (#723, follow-up #725). | PROTECTED |
| 4 | [GRAYSON-HOME-LASTDONE-001](GRAYSON-HOME-LASTDONE-001.md) | C3.1 | Quick: a read of records already kept. Done (#724). | FEATURE |
| 5 | [GRAYSON-RUN-DEBRIEF-001](GRAYSON-RUN-DEBRIEF-001.md) | C2.5 | Quick: a journal entry through existing commands. Done (#726). | FEATURE |
| 9 | [GRAYSON-HABIT-EDIT-001](GRAYSON-HABIT-EDIT-001.md) | E5 | Rename a habit, change its schedule without rewriting old days, bring one back, remove a wrong clean day. After STARTER-HABITS if that's open (same panel). | PROTECTED |

## Claude Code TRAIN basics and FUEL and TRAIN pass (built in Launch 1.0 as T1 to T7)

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

### Claude Code queue rows already built

*From the Claude Code queue; row 20 was folded into WORKOUT-CHANGES-001.*

| # | Brief | Row | Why here | Lane |
|---|---|---|---|---|
| 1 | [GRAYSON-TRAIN-EDIT-001](GRAYSON-TRAIN-EDIT-001.md) | E1 | Already open as #675. Every later set (lock screen, notes) can then be corrected. | PROTECTED |
| 2 | [GRAYSON-TRAIN-RUN-CUES-001](GRAYSON-TRAIN-RUN-CUES-001.md) | B3 | The hardest TRAIN piece: an Android foreground service. First Health Bridge change; PLAN-FRESH-001 rebases on it. | PROTECTED |
| 3 | [GRAYSON-TRAIN-STANDARDS-001](GRAYSON-TRAIN-STANDARDS-001.md) | B4 | One new event for all three standards tests. | PROTECTED |
| 4 | [GRAYSON-TRAIN-LOCKSCREEN-001](GRAYSON-TRAIN-LOCKSCREEN-001.md) | C7.5 | Two-way notification into a logged set; after TRAIN-EDIT so those sets can be fixed. | PROTECTED |
| 6 | [GRAYSON-ONE-MEMORY-001](GRAYSON-ONE-MEMORY-001.md) (**built by the Delta-track session as #704; skip it**) | C6.7 | One memory store with where each memory came from. Corrections (E8, E10) and what Delta may read (C5.5) plug in. | PROTECTED |
| 7 | [GRAYSON-TRAIN-NOTES-001](GRAYSON-TRAIN-NOTES-001.md) | B10 | Quick: after HOWTO. | FEATURE |
| 8 | [GRAYSON-TRAIN-BODYMAP-001](GRAYSON-TRAIN-BODYMAP-001.md) | B7 | Quick: after HOWTO. | FEATURE |
| 9 | [GRAYSON-WHAT-MOVES-001](GRAYSON-WHAT-MOVES-001.md) | C6.3 | DATA, read only. | FEATURE |
| 20 | ~~[GRAYSON-TRAIN-ORDER-001](GRAYSON-TRAIN-ORDER-001.md)~~ | B9 | **Folded into WORKOUT-CHANGES-001 (B2); skip it.** | PROTECTED |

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

## Claude Code's Next up rows built 2026-12-25 to 2026-12-26

*Moved from Next up on 2026-12-26, when beyond-research refilled Claude Code's rows; their old numbers were 5 to 7.*

| # | Row | Builder | Waits on | Lane |
|---|---|---|---|---|
| 5 | **L3a, a photo of a nutrition label fills a food** ([GRAYSON-LABEL-SCAN-001](GRAYSON-LABEL-SCAN-001.md), next in the feature order after row 12): PHOTO OF LABEL beside SCAN BARCODE in the MEAL sheet and on the "not found" line after a barcode miss; the photo, shrunk, goes once to Anthropic with his Alfred key and counts on the spend line; the answer fills the food page for him to check, blanks stay blank, "From the label" on LOG, the sanity line, the first-use line, and the offline, keyless and capped states. The photo is never kept. Slice B, the barcode memory on saved meals, needs a Dexie version: [#957](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/957) merged with schema v33, so slice B takes the next free version after L3a merges | Claude Code ("Project GRAYSON TRAIN builder"; from 2026-12-25, as its Delta-track builder chat isn't running) | L3a merged as [#975](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/975) (2026-12-25, after an independent exact-head PASS and green CI). Slice B, the barcode memory (Dexie v34, an index only), merged as [#1024](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1024), with its review notes in [#1028](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1028) (2026-12-26, each after an independent exact-head PASS and green CI). It changes only the MEAL sheet's parts of `RecordSheets.tsx`, never the `target === "log"` block [#924](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/924) changes; whichever of the two merges second merges master in (rule S5) | PROTECTED (a photo to Anthropic, a model's numbers become his records): its builder merges after an independent exact-head PASS and green CI, on Gavin's 2026-12-25 "Merge with out me" and "Build and grow Beyond as much as you can and merge everything" |
| 6 | **L4a, Delta sees tonight's shift plan, and a buzz at the caffeine cutoff** ([GRAYSON-SHIFT-PLAN-001](GRAYSON-SHIFT-PLAN-001.md) Parts A and B): one "Tonight's shift plan" read in `operatorContext.ts` (cutoff, nap, first sleep, train window), a `CAFFEINE_CUTOFF` key moment in `bridgePlan.ts` with its switch in MORE's key-moment alerts, and the daily cap from 3 to 4 everywhere the app names it (Health Bridge's code comments that say 3 stay as they are, since the Bridge doesn't enforce the cap). Then **L4b** (Part C, every alert's name and time his to change, with RESET) on top of L4a. No Health Bridge change; if one turns out to be needed, it waits for [#911](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/911) (rule S1) | Claude Code (from 2026-12-25) | L4a merged as [#980](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/980) (2026-12-26, after an independent exact-head PASS and green CI). L4b, Part C, merged as [#1017](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1017) (2026-12-26, after an independent exact-head PASS and green CI); its and #1028's review notes are one follow-up PR. Nothing else: it starts from fresh master and shares no file with L3a, so the brief's "after L3 merges" no longer holds (this file wins). It doesn't change `AlfredSheet.tsx`; Delta's sheet is the TODAY lane's | PROTECTED (Delta's context contract, the alert contract and its cap): its builder merges after an independent exact-head PASS and green CI, on Gavin's 2026-12-25 "Merge with out me" and "merge everything" |
| 7 | **P-TIME's last 12-hour times, in files no lane owns** (his A5 pick, 2026-12-13: "Yes to all 3 of those things"): MORE › Work record's times and TODAY's work-due line (`clockTime` in `src/domain/workRecords.ts`, "9:00 AM" today), the header's next calendar event (`src/ui/presence.ts`) and History's moved-workout line (`historyCopy.ts`, `WORKOUT_RETIMED`), all through the shared `clock24`. TRAIN's spots stay F1's and the weekly screens' F2's (rule S6) | Claude Code | P-TIME's last times merged as [#981](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/981) (2026-12-25, after an independent exact-head PASS and green CI; the reviewer ruled the work-due line a format change only). No other open PR changes these files. `historyCopy.ts` is shared, so it changes only that one case | FEATURE (a format change only, his pick): the builder merges after an independent exact-head PASS and green CI. The same `clockTime` feeds TODAY's work-due line, so the PR names that line; if its reviewer counts it as a change to what TODAY shows, the PR waits for Gavin's merge |
