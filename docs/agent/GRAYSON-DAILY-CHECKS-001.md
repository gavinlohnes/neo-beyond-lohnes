# GRAYSON-DAILY-CHECKS-001 — daily checks and a fasting plan built around the shift

- **Authorization:** Gavin, 2026-12-08 (CT), in the beyond-research channel. He shared a screenshot of another app's
  "Lifestyle Logging" screen (Alcohol, Intermittent Fasting, Light Exercise, Vigorous Exercise, each with an X and a
  check; a 7-day row; 1d, 7d, 4w and 12w views) and wrote, 18:49 CT: **"I really like this screen. I'd like to add
  something like this that adds stuff to the calendar. And if I do select the intermittent fasting I'd like it to start
  a timer for my fasting and eating windows. But I want to be able to set the fasting and eating time frames."** At
  18:51 CT he asked for each idea to be made bigger and better; at 18:56 CT: **"All of those ideas are great. Do you
  have any more to add or expand on?"**; and at 18:57 CT, on thirteen ideas: **"Write it with all 13"**. The research
  lead offered this as a build after L8. His standing rule: **"I should be able to edit and tweak or correct
  everything in this app."** Merging this brief approves the defaults below; each slice is still built, reviewed and
  merged on its own.
- **Lane:** a series of one-PR slices, each with its own lane below. Most are **PROTECTED** (stored settings, a new
  event, TODAY composition, notification delivery, a Health Bridge change, learning wording). Independent exact-head
  review and green CI on every slice; Gavin merges every PROTECTED slice.
- **Starting commit:** `origin/master` `359a402` (after #813). Re-fetch before each slice.
- **Builder:** the builder free when L8 merges (default Claude Code, "Project GRAYSON TRAIN builder"; Gavin may name
  another). One builder for the whole row, one slice open at a time. **Reviewer:** a fresh-context reviewer.
- **Order:** row **L16** in [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md), after L8. It moves no existing row.
- **Active PR:** L16i [#833](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/833) on `claude/project-thread-g3el67` (2026-12-10; L16h merged as #831). Earlier: L16h [#831](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/831) on `claude/grayson-daily-checks-h`; L16g [#830](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/830) on `claude/grayson-daily-checks-g`; L16f [#827](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/827) on `claude/grayson-daily-checks-f`; L16e [#826](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/826) on `claude/grayson-daily-checks-e`; L16d [#824](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/824) on `claude/grayson-daily-checks-d`; L16a [#819](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/819) on `claude/grayson-daily-checks-a` (2026-12-09); L16b [#821](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/821) on `claude/grayson-daily-checks-b`; L16c [#822](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/822) on `claude/grayson-daily-checks-c`. Gavin, 2026-12-09, on L16a to L16c: **"Merge all 3 slices then or tell me how to do it"**, so those three are open together, stacked, and merge in order (#819, #821, #822); from L16d on, one slice is open at a time again. Each slice opens its own branch `claude/grayson-daily-checks-<slice>`.

## Objective and benefit

The screen he liked does one thing well: a short list he answers in a few taps, with the week in view. GRAYSON
already has most of the pieces behind it, spread across four places, and none of them looks like that screen:

- **Habits** (`domain/habits.ts`, `application/habitCommands.ts`, `habitQueries.ts`, `ui/components/HabitsPanel.tsx`,
  at YOU › Plan › Life): his own list, each answered Done, Didn't do it or Not recorded, scheduled any day, work days,
  days off, set weekdays or N times a week, with 28 days of history he can correct. No rename yet
  ([GRAYSON-HABIT-EDIT-001](GRAYSON-HABIT-EDIT-001.md) is briefed, not built).
- **The quit tracker** (`quitCommands.ts`): explicit clean days and urges, never inferred.
- **The Eating Window** (C4.8a #619, C4.8b #623, C4.8c; `application/eatingWindow.ts`, `eatingWindowReview.ts`,
  `EatingWindowCard.tsx`, `EatingWindowSetup.tsx`; home FUEL › Eating window): off until he turns it on after a safety
  check; one opening time per kind of lived day (WORK, RECOVERY, OFF; a flip day counts as OFF); one window length
  (presets 12:12, 14:10, 16:8, 18:6, or 6 to 16 hours); a live timer on TODAY derived from his own marks (END FAST, SKIP
  TODAY, UNDO); "END FAST AT <meal time>?" when he logs a meal while fasting; protein against the open window; a 14 or
  28 day review; and one phone alert when the window opens (`WINDOW_OPEN`, GRAYSON-WINDOW-ALERT-001).
- **Workouts:** TRAIN sessions and Garmin runs and workouts through Health Bridge (X5).

His design for all of this was already written down and approved as design only:
[GRAYSON_BEHAVIOR_FASTING_DESIGN](../GRAYSON_BEHAVIOR_FASTING_DESIGN.md) (Daily Signals and the Eating Window, #601).
That design is the rulebook here: a missing answer is unknown, never "no"; exercise comes from records where they
exist instead of asking twice; no ring, completion percentage, run count or badge; completing a fast is never
"success"; no physiology claimed from elapsed time; alcohol never triggers compensatory fasting.

After this row, **Daily checks** is one screen in his shape: his own list, an X and a check on each, the week across
the top, the same 1d / 7d / 4w / 12w views, the Eating Window as one of the rows with its live timer, a fasting plan
that follows his 1800-0600 shifts and never crosses his sleep, a heads-up before the window opens that protects his
protein, everything on one day line (and on his Google Calendar once he connects it), and patterns that mean something
in place of streaks.

**Benchmark:** the screen he shared (lifestyle logging with 1d/7d/4w/12w), Zero and Simple for fasting templates and
reminders (read for C4.8 and WINDOW-ALERT-001). **What we copy:** the one-tap list, the week row, the four views,
starter templates, a reminder before the window. **What we add:** a plan that knows Week A and Week B, flip days, lift
days and his sleep; protein protection; the shot log and caffeine cut-off on the same day line; patterns from his own
numbers. **What we keep out:** streaks, "0 of 4" rings, fasting zones, badges and anything saved without his tap.

## The thirteen ideas: what exists and what each adds

| # | Idea (his words were "all 13") | Already in GRAYSON | What this row adds | Slice |
|---|---|---|---|---|
| 1 | A check-in that learns: his own list, when each shows, the watch ticks exercise for him to confirm, ask once to drop a check unused for two weeks | Habits with schedules and answers; Garmin and TRAIN workouts | Rename and schedule edits (HABIT-EDIT-001); the Daily checks screen; exercise rows pre-filled from records for one-tap confirm; the two-week question | L16a, L16b |
| 2 | A fasting plan built around the shift: one tap starts the timer, shown on TODAY and the lock screen; separate windows for work nights, days off and flip days; never over sleep; lift days open around the workout; eating early moves the window without guilt | Timer on TODAY; per-kind opening time; END FAST AT a logged meal | Per-kind length; FLIP as its own kind; the sleep guard; a lift-day rule; "move today only"; start from the checks row; the lock screen timer | L16d, L16f |
| 3 | A window that protects muscle: protein still needed before the window opens, meals from his own list that fit, offer to stretch the window or put protein first | Protein against the open window; FITS-NOW (F2); protein heads-up (F3); strength guardrail (L6a) | A pre-window line and the WIDEN TODAY / PROTEIN FIRST offer | L16e |
| 4 | One timeline: shifts, sleep, caffeine cut-off, fasting windows and workouts on one day view, and the same blocks on Google Calendar, asking first | ROUTE (`application/caveRoute.ts`: shift, sleep, wake); calendar export and Google Calendar sync code (GCAL-SYNC-001) that writes shifts and task titles | Window, workout, caffeine and shot points on ROUTE; an off-by-default Google Calendar choice for them that asks before the first write | L16g |
| 5 | Patterns, not streaks: 4 and 12 week views of what moves together, plain words, only when data backs it; feeds the block review | Whole Picture, Try experiments, the window review | "Moved together" lines with counts on the 4w and 12w views, and a fold in L8's block review | L16i |
| 6 | Part of the 0600 shift-down | The shift-down and its "First at home" quiet line (#722) | One "Log the night" line that opens Daily checks for the night | L16h |
| 7 | Fix any past day, with undo | Habit answers on any past lived day; eating marks undo on today | Day picker on Daily checks for any past day; past-day fast start and end fixes, with UNDO | L16b, L16d |
| 8 | Starter templates: 14:10, 16:8, 18:6, and a night shift one | The four presets as window lengths | One-tap templates that fill every day kind's times, including **Night shift**, all editable | L16d |
| 9 | He decides what breaks a fast (black coffee, water, the energy shot allowed) | Designed (§5.4), not built | An editable allowed list; logging an allowed item never offers END FAST | L16d |
| 10 | Heads-up before the window opens, with meals that fit | The `WINDOW_OPEN` alert at the moment it opens | An editable lead time (30 minutes by default) for that same alert, and FITS-NOW meals on the line it opens | L16e |
| 11 | Wrist buzz on the Instinct 3 through Garmin Connect | Health Bridge posts Android notifications | A window-close alert, and a phone test that Garmin Connect mirrors these to the watch. **Untested: needs one phone test** | L16f |
| 12 | Pause without losing the plan | SKIP TODAY | PAUSE for set days or until he resumes, for fasting and checks together, with the plan kept exactly | L16d (fasting), L16b (checks) |
| 13 | Shot days on the timeline, and low protein after a shot pointed out from his own numbers, with no medical claims | The shot log (L15a #800, L15b #801), the `SHOT_DAY` alert | A shot point on ROUTE; one "after a shot" protein pattern on the 12w view | L16g, L16i |

## Slices, in build order

One PR each, one open at a time. Each names its home tab and path (NAV-002: at most two taps from the tab).

### L16a · Edit a habit (PROTECTED)
Build [GRAYSON-HABIT-EDIT-001](GRAYSON-HABIT-EDIT-001.md) **as written** (rename, change schedule without rewriting
old days, bring a put-away habit back, remove a wrong clean day, each with UNDO). It is still unbuilt in the Delta-track
queue; if it has merged by the time L16 starts, skip this slice. Daily checks needs rename and schedule edits so every
check is his to change. Its done criteria and tests are in that brief.

### L16b · The Daily checks screen (PROTECTED: new stored preference and a new screen)
**Home:** YOU › **Daily checks** (one tap from the YOU landing). Also **+LOG › CHECKS** (two taps from the bar) and a
link from FUEL › Eating window. The old YOU › Plan › Life › Habits panel stays for setup and history.

1. **The list is his.** He picks which checks show and their order. A check is one of: any of his habits; the
   **quit tracker** (shown with its own name); the **Eating Window** (when it's on); **Light exercise** and **Vigorous
   exercise**, which start as two ordinary habits he can rename or remove. **ADD A CHECK** creates a habit through
   `createHabit`. The list and order are a presentation preference on the `schedulePatterns` "current" row, like the
   eating window settings: no new table, no Dexie version, round-trips in backup.
2. **When each shows:** the habit's own schedule (any day, work nights, days off, set days, N a week), edited in place
   through L16a. A check that doesn't apply today shows under a collapsed "Not today (2)".
3. **Each row: X and a check.** X writes NOT_DONE, the check writes DONE (`setHabitAnswer`); tapping the lit one again
   clears it to Not recorded. The quit row's X is "No alcohol" through the existing clean-day command (same
   idempotence and undo), its check is "Had a drink" (L16c; until L16c merges the check is hidden and the row says so
   in one line). The Eating Window row shows the timer state and its own buttons (L16d). Every row has an (i) that
   opens a one-line "what this is" he can edit.
4. **Known from records:** when a TRAIN session or a Garmin workout is on the lived day, the exercise row shows "From
   your watch: Run, 32 min" (or "From TRAIN: Workout B") with the check pre-lit but **not saved** until he taps it, or
   CONFIRM ALL at the top. A lifting session or run maps to Vigorous, a walk to Light; the mapping is his to change
   per kind in the check's edit sheet. Nothing is inferred from a planned workout or from steps alone.
5. **The week row:** the 7 lived days ending today (16:30 boundary, never midnight), each a square with a neutral mark:
   recorded yes, recorded no, from records, not today, unknown. No ring, no "0 of 4", no colours as the only signal.
   At the top, one plain line: "2 to answer today", or nothing when none are left.
6. **Views 1d / 7d / 4w / 12w:** 1d is the list. 7d is the week grid per check. 4w and 12w show each check as recorded
   yes / recorded no / unknown counts per week, with no run or streak count. (Patterns arrive in L16i.)
7. **Fix any past day (idea 7):** the arrow beside "Today" steps back a lived day at a time, and tapping a week
   square opens that day. Answers write to that day's record (`setHabitAnswer` with `dayId`), each with UNDO. A day
   with no record is shown and can be answered only where the habits panel already allows it.
8. **The two-week question (idea 1):** when a check applied on 14 lived days in a row and none was answered, one quiet
   line on the screen, once: "You haven't used Stretch in two weeks. Keep it on your checks?" **KEEP** (never asked
   again for that check) or **TAKE OFF** (puts it away through L16a, with UNDO; its history stays). Never a phone alert.
9. **Words:** no "missed", "failed", "streak", "perfect" or "great job". Unknown reads "Not recorded".

**Done when:** he can build, reorder, rename and remove checks; answer today in one tap each; see the week; open any past
day and fix it with undo; exercise from the watch shows pre-lit and saves only on his tap; the two-week line shows once.
**Tests:** unit tests for the list preference parse and backup round trip, the record-to-check mapping (lift, run, walk,
planned only, unreadable), the 14-day rule (answered once, applies on fewer days, KEEP silences it); browser tests for
one-tap answer, clear, past-day fix with undo, CONFIRM ALL, and 320/360/412 px with axe. No streak strings (a copy test).

**L16b build notes (2026-12-09, branch `claude/grayson-daily-checks-b`).** The list lives on the "current" row as
`dailyChecks` (`application/dailyChecks.ts`, parsed by `persistence/dailyChecksValidation.ts`; malformed reads as "not
set up", one unknown key is dropped alone; a schedule save keeps it). It is created by one tap on **SET UP DAILY
CHECKS**, which adds Light exercise and Vigorous exercise as ordinary habits beside his own habits, the quit tracker and
the Eating Window (when on); nothing is created just by opening the screen. Rows: X and check (`setHabitAnswer`, tap
the lit one to clear); the quit row's X is a clean day through `logCleanDay`, cleared through `removeCleanDay`; the
Eating Window row shows today's timer state and opens FUEL › Eating window (its buttons are L16d). Records: a finished
TRAIN lift (Workout A/B/C or the routine's name) and a watch lift are "A lift", runs (TRAIN or watch) "A run", a watch
walk "A walk", a TRAIN stretch session "A stretch session", any other watch workout "Another watch workout". A lift or
run lights Vigorous and a walk lights Light; he changes each under **Edit your checks**. A watch workout already matched
to a TRAIN lift or run shows once, from TRAIN. Pre-lit checks have a dashed outline and the words "Not saved until you
tap ✓"; CONFIRM ALL saves only unanswered ones. The week row shows 7 neutral squares per check (✓ × ○ — ·, each with a
spoken label); a square opens that day. The day arrows step a lived day at a time; a day with no record says it can't
be answered there. 4w/12w are counts per block of 7 lived days. The two-week question asks once per check
(`asked`), KEEP or TAKE OFF (puts the habit away, with UNDO). Every change has one UNDO; a stale UNDO changes nothing.
Paths: YOU top shortcut **Daily checks** (the group is now "YOU shortcuts"), **+LOG › CHECKS**, FUEL › Eating window ›
**DAILY CHECKS**, and search. Unknown: "had a drink" is L16c.

### L16c · Alcohol: "Had a drink" (PROTECTED: new event)
The design's §4.2 record, the smallest form: one new event for a drink recorded on a lived day, with an optional time
and an optional count of standard drinks, correction and UNDO as an additive void (like `EATING_WINDOW_MARK_VOIDED`). It
is never the inverse of a clean day: a day can't hold both, and recording one offers to remove the other with UNDO.
Setup shows the design's §4.4 withdrawal note once, as a routing safeguard; answers are never stored. No Delta
reflection prompt beyond the design's one optional "name what changed, adjust the plan, or leave it here", and never
compensatory fasting.
**Done when:** the quit row's check records a drink, the week shows it, and undo and correction work.
**Tests:** event parse and backup round trip with a pre-L16c backup; unknown never renders as "no alcohol"; clean day
and drink conflict on one day; undo restores the prior state; copy test for banned words.

**L16c build notes (2026-12-09, branch `claude/grayson-daily-checks-c`).** Two events in the existing log, no Dexie
version: `DRINK_LOGGED` (lived day, optional `drinks` in halves from 0.5 to 30, optional `at`) and `DRINK_LOG_VOIDED`,
which joins the shared log removals so History's PUT IT BACK and LOG_VOID_UNDONE work as for a clean day. One record a
day: ADD OR FIX DETAILS removes the old record and adds the new one in one write. The quit row's ✓ ("Had a drink")
records with one tap and clears with a second; its X stays "No alcohol". Over a clean day the ✓ asks "Today is marked No
alcohol. Record a drink instead?" (and the X the reverse); RECORD A DRINK or MARK NO ALCOHOL swaps them in one write and
one UNDO puts the day back. The quit tracker and Delta's clean-day card refuse a clean day over a drink and say where
to change it; putting either back onto a day that holds the other adds nothing. A time is typed as HH:MM and placed in
the lived day (16:30 to 23:59 that date, after midnight the next). The §4.4 note shows once on the quit row with GOT IT
(`drinkNoteSeen` on the list preference; nothing he thinks about it is stored); the standard-drink line sits in the
details form. Week squares read "Had a drink" or "No alcohol"; 4w and 12w count both. Drink events stay out of Delta's
search; there is no reflection prompt in this slice, and nothing links a drink to fasting.

### L16d · The fasting plan (PROTECTED: optional settings fields and one new event)
**Home:** FUEL › Eating window (existing); start and stop also from the Daily checks row and TODAY's card.

1. **One tap starts it (idea 2):** on the Daily checks row and TODAY's card, **START FAST** marks CLOSED now
   (`markEatingWindow`); **END FAST** marks OPENED. The timer is derived from his marks, as today, so it survives reload.
2. **Windows per kind of day:** each kind gets its own opening time **and** its own length: Work night, Recovery,
   Day off, and **Flip day** as a fourth kind (today a flip day reads as OFF). Settings stay on the "current" row as
   optional fields; a saved setting from before reads as today (one length for all, flip as OFF).
3. **Templates (idea 8):** one tap fills every kind: **14:10**, **16:8**, **18:6**, and **Night shift**, which for his
   1800-0600 shift opens the window before the shift and closes it before his first sleep after work (defaults:
   work night opens 16:00, 10 hours; recovery opens 14:00, 10 hours; day off opens 10:00, 10 hours; flip day opens
   12:00, 10 hours). Every field stays his to edit after. A template never turns the window on by itself, and the
   existing safety check is unchanged.
4. **Never over his sleep:** a window may not open or close inside his planned sleep (the first-sleep block from
   `shiftSleepPlan.ts` on a work or recovery day, his usual sleep from ROUTE otherwise). Setup shows the clash in one
   line and offers the nearest time that fits; no timer or alert ever falls inside sleep.
5. **Lift days:** an optional rule, off by default: "On lift days, open N hours (default 2) before the workout and stay
   open at least M hours (default 2) after it". It reads the planned workout time from the week plan and the train
   window, and it shows on the card as "Lift day: opens 15:00". He can turn it off for one day. (L7's nightly plan later
   proposes the same thing per night; this is the standing rule it starts from.)
6. **Eating early, no guilt:** when he logs a meal while fasting, the existing END FAST AT offer stays. **MOVE TODAY**
   shifts only today's window (one new event for a one-day adjustment, with UNDO); the plan isn't touched unless he
   taps SAVE AS MY PLAN. No "broke your fast" wording anywhere.
7. **What breaks a fast (idea 9):** **Practical** (default: water, black coffee, plain tea and diet drinks are allowed),
   **Strict** (only water), or **Custom** (his own list; he can add any saved food, such as his energy shot). Logging
   an allowed item never offers END FAST and never moves the timer; any other caloric item offers END FAST AT as today.
   GRAYSON doesn't decide supplement or medication rules: the setting says "Follow any medication directions first."
8. **Pause (idea 12):** **PAUSE** for today, for N days (1 to 14) or until he resumes. Paused days read "Paused" (not
   applicable) everywhere: no timer, no window alerts, not counted in the window review or patterns. RESUME puts the
   plan back exactly as it was. Pausing the checks list (the same button on Daily checks) hides them from "to answer"
   for those days. When L12's rough week plan exists, planning a rough week offers to pause the window for those days,
   on his yes.
9. **Past days (idea 7):** a past lived day's fast start and end can be added or fixed from the day picker, placed in
   that lived day and never ahead of now, with UNDO (extends `markEatingWindow`'s placement, which allows only today).

**Done when:** he can start and end a fast in one tap from the checks row, set each kind's window and length, pick a
template, see sleep clashes refused with a fix, use the lift-day rule, move today only, set what breaks a fast, pause and
resume, and fix a past day, all with undo.
**Tests:** settings parse with and without new fields (old backups); flip as its own kind; each template's times across
16:30 and midnight; the sleep guard on a work night, a recovery day and a day off; the lift-day rule with no plan, a
moved plan and a one-day off; MOVE TODAY changes one day only; allowed items never offer END FAST; pause excludes days
from the review; DST and midnight; 320/360/412 px with axe.

**Build notes (L16d, 2026-12-09):** no Dexie version, no Engine change. The new settings fields (`opensAt.FLIP`,
`hoursByKind`, `liftDay`, `breaksFast`, `pauses`) are optional on `eatingWindowSettings`; a bad optional field is
dropped alone and an old setting reads as before. The one new event is `EATING_WINDOW_DAY_ADJUSTED` (MOVE TODAY's
opening and length, or the lift rule off for one day), undone through the existing `EATING_WINDOW_MARK_VOIDED`. The
pure rules live in `domain/body/eatingPlan.ts` (kinds, templates, the sleep guard, the lift window, what breaks a fast,
pause spans). The flip day is its own kind for the window only: nutrition targets and the log nudge still read it as a
day off (`dayKindFor` unchanged). **Sleep:** the guard uses his recorded sleep by kind (the median of at least 3 nights,
recovery = a day off after a work night, `application/eatingPlanQueries.ts`); with too few nights there is nothing to
check. It refuses any overlap, not only an opening or closing inside sleep, because a window spanning sleep would put
alerts there. **Lift days:** the workout time comes from TRAIN's week plan (a planned lift, not a rest day) and the
train window before the shift; when either is missing the plan stays and the card says nothing. A lift window that
would cross sleep is not applied, with a line saying so. **MOVE TODAY** moves the opening; on a lift day it keeps the
lift window's length. **Pause:** RESUME ends a pause at yesterday, so days already paused stay paused in the review.
The Daily checks pause was not in L16b, so it is built here: it pauses the checks and, when the window is on, the
window too, with one UNDO. TRAIN's rough week offers to pause the window for its days after it saves, on his yes.

### L16e · Protect protein and the heads-up (PROTECTED: alert timing and nutrition wording)
1. **The heads-up (idea 10):** the existing `WINDOW_OPEN` alert gets an editable lead time: 0 to 120 minutes, **30
   by default** (0 is today's behaviour). Its text: "Window opens at 16:00. 120 g protein to go." Tapping it opens
   FUEL with **meals that fit**: up to three of his own saved meals from FITS-NOW (F2), protein-first order. It stays
   inside the daily alert cap and quiet hours, its name and time are his to edit like every alert (L4's rule), and it
   never fires inside his sleep.
2. **The same line in the app:** in the 60 minutes before the window opens, TODAY's eating window card shows the protein
   still needed and the same three meals.
3. **Protect the floor (idea 3):** when protein left is more than his usual intake for that many hours of window
   (from his own last 28 lived days, or 50 g an hour with fewer than 7 days), the card says it in fact, not blame:
   "120 g protein left and 4 hours of window." with **WIDEN TODAY** (+1 h or +2 h, today only, through L16d's MOVE
   TODAY) and **PROTEIN FIRST** (sorts the meals that fit by protein). When L6a's strength guardrail has an active
   slower-pace offer, the same line shows two hours earlier. Never a suggestion to narrow the window or skip a meal.

**Done when:** the heads-up arrives at his lead time with protein left, opens meals that fit, and the widen offer appears
only when protein can't fit. **Tests:** lead time 0/30/120; cap and quiet-hours interplay; no alert in sleep; the floor
rule with 0, 6 and 28 days of data; widen writes today only; copy test (no "failed", no physiology claims).

**L16e build notes (2026-12-09).** No Dexie version, no Engine change, no new event: WIDEN TODAY writes L16d's
`EATING_WINDOW_DAY_ADJUSTED`. **Lead time:** `windowLeadMinutes` (0 to 120) is an optional field on the existing
key-moment alert settings (the "current" schedule row, carried by native backups); absent reads as 30, and a bad stored
value drops alone (`parseKeyMomentAlerts`). KEY-MOMENT ALERTS offers 0, 15, 30, 45, 60, 90 and 120 minutes under the
Eating window row. **The heads-up** (`bridgePlan.windowMoments`): at the opening less the lead, titled "Eating window
soon", text "Window opens at 14:00. 120 g protein to go.", tap `?go=meal`. Today's protein is the target less what's
logged when the plan is built; a later day's is the whole target; no target (no weigh-in) or a met target leaves the
protein part out. It stays `WINDOW_OPEN`, so its switch, quiet hours, quiet on the clock and the cap (lowest priority)
apply unchanged. Quiet hours drop a heads-up inside them; it isn't moved to the opening. A heads-up that would land in
his recorded sleep comes at the opening instead, worded as before. Lead 0 is the alert at the opening, as before. Like
every plan change it reaches the phone at the next hand-off. **Its name:** no alert's name is editable yet; that is
L4's list, and this alert joins it there. **FUEL:** `?go=meal` shows FITS NOW in full (three meals, each with LOG) under
"Log a saved meal". FITS-NOW no longer hides during a fast inside the lead-in before today's opening (the larger of the
alert's lead and an hour; TODAY passes its own). **TODAY** (`application/proteinFloor.ts`): in the hour before opening
(three hours while `getStrengthGuardrail` has an offer, loaded only when it changes the answer) the card says the
protein to go and lists the meals that fit. **The floor rule:** his usual is the median, over finished lived days of
the last 28 (calendar days, so a clock change doesn't drop one) with protein logged, of that day's protein over its
planned window hours (its own MOVE TODAY / WIDEN length when it had one); skipped and paused days are left out; 50 g an
hour under 7 such days. Before opening the hours are today's whole window; once open, the hours left. When protein left
is more, the card says "200 g protein left and 10 hours of window." (and the opening line then gives only the time),
with WIDEN TODAY +1 H / +2 H where it fits (never past 16 hours or into his recorded sleep) and PROTEIN FIRST. **WIDEN
TODAY** before opening opens earlier by the hours added, never earlier than now, with the rest on the end; once open
(or once the planned opening has passed) only the length grows. UNDO voids it. **PROTEIN FIRST** asks FITS-NOW for
the meals that fit sorted by protein alone (the application layer calls the Engine without a protein target, so it
sorts by raw protein, then restates each row's line with the target); USUAL ORDER goes back. It's for this card only,
not saved. **L16d review follow-ups:** FUEL's Pause shows TODAY / days / UNTIL I RESUME while a pause is set for later
days, with CANCEL THAT PAUSE; the window review's MOVE no longer sends the pauses it loaded with.
**Review fixes (#826 review, FAIL B1):** the heads-up's protein figure is left out of what counts as a plan change
(`planMomentKey`), so a weigh-in or a protein log alone never brings back "Phone alerts are behind your plan"; the phone
shows the figure from the last hand-off. Today's figure counts only today's own record (an earlier day still open after
16:30 isn't today's protein). WIDEN's receipt says the length it makes ("Today's window is 11 hours now."), since
lengths are whole hours. The alert's description follows its lead time. FUEL opened on the meals no longer repeats the
top meal in the one-line summary above the full block.

### L16f · Lock screen timer, window-close alert and wrist test (PROTECTED: Health Bridge, the only Health Bridge PR open)
1. **Lock screen (idea 2):** while a fast or an open window is live, Health Bridge shows one quiet ongoing notification
   with an Android chronometer ("Fasting 11:42" or "Window open, 3:10 left"), reusing the ongoing-notification work
   from TRAIN-LOCKSCREEN-001. It has an END FAST or CLOSE WINDOW action that writes the same mark as the app. A setting
   turns it off. It never buzzes; it only shows.
2. **Window closing:** a new alert kind `WINDOW_CLOSE` ("Window closes in 30 minutes"), off by default, lead time
   editable, inside the cap and quiet hours, never inside sleep.
3. **Wrist buzz (idea 11): untested.** Garmin Connect can mirror phone notifications to the Instinct 3. No code is
   expected. The PR includes a phone-test checklist for Gavin: in Garmin Connect, allow notifications from BEYOND
   Health Bridge; set a test window two minutes ahead; confirm the watch buzzes at WINDOW_OPEN and WINDOW_CLOSE and the
   ongoing timer does **not** buzz the watch. If the ongoing notification buzzes the wrist, mark it silent on Android or
   drop it from mirroring; report what happened in the PR before merge.

**Done when:** the lock screen shows the timer and the action works with the app closed; the close alert respects cap,
quiet hours and sleep; Gavin's phone test result is in the PR. **Tests:** Health Bridge unit tests for the notification
payload and action; bridge plan tests for `WINDOW_CLOSE`; the app reads a mark written from the notification after reload.

**L16f build notes (2026-12-09).** Gavin's go: "start L16f". No Dexie version, no Engine change, no new event: a lock
screen tap is written as the same `EATING_WINDOW_MARKED` TODAY's buttons write. Health Bridge 0.16.0; no new Android
permission and still no Internet permission.
- **Which side shows it.** The brief names Health Bridge and "the ongoing-notification work from TRAIN-LOCKSCREEN-001";
  that slice's notification is BEYOND's own web notification, so what's reused is its rule, not its code: the lock
  screen never writes a record itself; a tap is parked with its time and applied through the existing command when
  BEYOND next runs.
- **BEYOND → phone.** The plan BEYOND already hands over (SYNC GARMIN, SAVE, UPDATE ALERTS) gains `timer` while a fast
  or an open window is live (his marks, as TODAY shows them) and the timer is on: state, since, until, the next three
  planned openings, today's length and the marks of the last two days. TODAY's Eating Window card now hands the plan
  over after each of its taps (END FAST, START FAST, CLOSE WINDOW, SKIP, MOVE, WIDEN, UNDO) when "Update the phone when
  I save here" is on and this phone has handed the Bridge a plan before (so a phone without the Bridge is never sent
  away), so the lock screen follows them. The timer has its own fingerprint, kept apart from the plan's,
  so a mark alone doesn't bring back "Phone alerts are behind your plan". With the closing alert on, a mark that moves
  today's close does change the plan (the alert's time moves), and the line can show then; TODAY's taps hand it over
  in the same tap (#827 review N2).
- **Phone → BEYOND.** END FAST / CLOSE WINDOW is a broadcast, so it works locked, without opening anything; the timer
  follows at once. The tap is kept on the phone (48 hours at most) and added as `?bm=O<ms>.C<ms>` to every BEYOND page
  the Bridge opens (the timer, any alert, the widget, the run notification), through one unexported no-screen
  activity. BEYOND writes each tap once at its own time (a mark of that kind within a minute counts as already there,
  and this phone remembers the taps it handled for two days, so a mark he undid doesn't come back on the next link),
  says "From your lock screen: window closed at 17:05." on TODAY's card, and drops `bm` from the address. A tap from an
  earlier lived day goes on that day's record as fixing a past day does; one in the future, older than two days, or on
  a day with no record isn't saved and the line says so, once. The plan's `marks` include marks he undid and every tap
  this phone handled, so the phone drops a tap once BEYOND has seen it, even an undone one (#827 review B1). Taps are
  read after the 16:30 rollover (N1). Any link to BEYOND can carry `bm`, like `?go=`; what it can do is bounded (eight
  taps, two days, each once, a mark he can UNDO) and TODAY says what was saved (N4). Taps arriving on a link don't
  hand the plan back (that needs a tap in BEYOND), so the phone learns of them at the next hand-off. **Known gap:** opened from the home screen icon instead of the
  Bridge, BEYOND doesn't see a tap until the next Bridge-opened page; the phone keeps it (and keeps showing it) until
  then.
- **The notification.** Channel "Eating window timer", low importance, no sound, no vibration, local only, ongoing,
  public on the lock screen. "Fasting" with a chronometer counting up and "Window opens at 14:00."; "Window open"
  counting down and "Closes at 22:00."; past the planned time it says "was due" without a running clock. A swipe hides
  that fast or window until the next one. An inexact alarm updates the text when the opening or close passes; until it
  fires, Android's countdown can run past zero (#827 review N5, cosmetic).
- **WINDOW_CLOSE.** `windowCloseMinutes` on the alert settings (absent is off; 15 to 120, 30 when turned on), last in
  `KIND_PRIORITY`. Today's close is the one TODAY shows (an early OPENED mark, MOVE TODAY, WIDEN or a lift day move
  it; none once he has closed, skipped or paused today); later days use the plan. Never in his planned sleep; quiet
  hours, on the clock and the cap apply as for every alert. "Window closes in 30 minutes" / "Last bite by 22:00."
- **The switch.** KEY-MOMENT ALERTS · Lock screen timer, on unless he turns it off (`lockScreenTimer: false`).
- **Phone test for Gavin (before merge; report in the PR).** (1) Install Health Bridge 0.16.0 from this PR's CI
  artifact. (2) In Garmin Connect › Notifications, allow BEYOND Health Bridge. (3) In BEYOND › KEY-MOMENT ALERTS, turn
  on Eating window closes; set the plan (or MOVE TODAY) so the window opens about two minutes ahead with the alert
  lead at 0, and tap START FAST so the plan is handed over. (4) Lock the phone: the timer shows "Fasting" and counts;
  the watch must not buzz for it. (5) At the opening the watch buzzes for WINDOW_OPEN. (6) Tap END FAST on the lock
  screen without unlocking: the timer turns to "Window open"; open BEYOND from the timer and TODAY says "From your lock
  screen: fast ended at …". (7) With the close alert at 15 minutes and a short window, the watch buzzes for
  WINDOW_CLOSE. If the timer buzzes the wrist, say so: the fix is to drop it from mirroring.

### L16g · One day line, and Google Calendar on his yes (PROTECTED: calendar privacy boundary)
**Home:** YOU › Cave › ROUTE (existing); Daily checks' 1d view links to it ("See the day line").

1. **One day line (idea 4):** ROUTE gains read-only points: caffeine cut-off (his setting), eating window opens and
   closes (planned, or his actual marks), planned and finished workouts, and **shot day** from the shot log (idea 13,
   "Shot day" only, no dose). Each point says planned or recorded. Nothing is stored; the points are derived on read,
   as ROUTE does today. L7's night timeline later reads this same list, so there is one source for the day's blocks.
2. **Google Calendar (asking first):** the Google Calendar panel (YOU › Weekly check-in › Google Calendar) gets one more
   choice, **off by default**: "Also add eating windows and workouts". Titles stay plain ("Eating window", "Workout B",
   "Run"); no protein, weight, notes, shot or health detail ever goes out. The first time he turns it on, a preview lists
   what the next sync would add and nothing is written until he taps **ADD THESE**; each later sync follows his existing
   sync-on-open or SYNC NOW choice. Shot days are never sent. Turning it off removes those events from the BEYOND
   calendar only. This widens GCAL-SYNC-001's "no health detail" line by two neutral titles, which Gavin approved
   (see "Gavin's picks").
3. **Setup he does once:** Google Calendar sync needs the build's Google sign-in client ID, which isn't set in the
   deployed build today. Until it is, the panel already says the build isn't configured; this slice changes nothing
   there.

**Done when:** ROUTE shows the new points correctly on a work night, a recovery day and a day off; the calendar choice
is off by default, previews before the first write, and sends titles only. **Tests:** ROUTE projection tests across
16:30 and midnight; privacy-limited payload test (no shot, protein, weight or notes); off removes only BEYOND's events.

**L16g build notes (2026-12-10).** Gavin's go: "start L16g. Let's start a sprint". No Dexie version, no Engine change,
no new event, nothing new stored in BEYOND's records. The Google Calendar choice is one more phone-local field on the
existing connection (`dayLine`, absent is off), like `includePlans`.
- **One source for the day's blocks.** `application/dayLine.ts`: `buildDayLine` (pure) and `getDayLine` read the sleep
  plan's caffeine cut-off, TODAY's eating window and his marks, TRAIN's planned lift time (`getLiftWorkoutTime`, the
  week plan plus the training window), finished workouts (`dailyChecks.readTimedRecords`, the same TRAIN, run and watch
  records Daily checks uses) and the shot log (a logged shot, else `plannedShotTimes`). L7 reads this list.
- **ROUTE.** The points sit in `CaveRoute.dayLine`, apart from `waypoints`, so TODAY's next three points and the comms
  callouts are unchanged; on ROUTE they are sorted in among the route's own points, each named "planned" (open square)
  or "recorded" (filled). "next" stays the route's own next point. A window that closes after the day rolls is named on
  its opening ("Closes at 00:00, after the day rolls."). A skipped or paused window leaves one plain note. A planned
  lift goes once a lift is recorded that day; a run doesn't remove it. The shot point is "Shot day" only.
- **Daily checks.** Today's 1d view has SEE THE DAY LINE, which opens YOU › Cave › ROUTE (another day doesn't offer it:
  ROUTE shows only the day under way).
- **Google Calendar.** "Also add eating windows and workouts" is off by default. Ticking it shows what the next sync
  would add (the next 14 lived days' planned windows, TRAIN's planned workouts this week and next as all-day events,
  and finished workouts of the last 7 lived days) and writes nothing; ADD THESE turns it on and syncs; NOT NOW leaves it
  off. It shows the preview each time he turns it on, not only the first. Titles only ("Eating window", "Workout B",
  "Run"); shot days are never read for the calendar. Later syncs follow his sync-on-open or SYNC NOW choice. Turning it
  off removes the day line's events (ids starting `dayline-`) from BEYOND's own calendar at once, or at the next sync
  if Google can't be reached; shifts and task titles stay, and his primary and the family calendar are never touched.
  With it on, a planned window or workout no longer planned is removed at the next sync; a finished workout stays.
- **Planned workout times.** TRAIN's week plan has no time of day, so planned workouts go to the calendar as all-day
  events; on ROUTE a planned lift shows only when the sleep plan gives a training window (as the lift-day rule uses).
- **Tests.** `tests/dayLine.test.ts` (UTC and America/Chicago): work night, recovery day and day off; 16:30 and
  midnight edges; planned vs recorded; shot day; the titles-only payload with the shot log on and a shot logged; off
  removes only `dayline-` events from BEYOND's calendar; stale planned events go, finished ones stay; the family guard.
  `tests/browser/DayLine001.test.tsx`: ROUTE and the calendar preview at 320/360/412 px with axe, Daily checks' link.
  Screenshots: `screenshots/GRAYSON-DAILY-CHECKS-001/l16g-route-360.png`, `l16g-calendar-preview-360.png`.
- **Setup he does once** is unchanged: Google sign-in needs the build's client ID, which the deployed build doesn't set.

### L16h · Log the night at shift-down (PROTECTED: TODAY composition; one TODAY PR open at a time)
After COMPLETE SHIFT DOWN (`ShiftDownBridge.tsx`), the quiet lines gain one: "Log the night: 3 checks." Tapping it opens
Daily checks on the lived day that is ending, so the night's answers land on the right day. It shows only when a check
is unanswered for that day, never adds a red button, and never stacks above TODAY's NEXT (FIELD-AUTHORITY). Its on/off
sits with the other quiet lines in TodayQuietSettings.
**Done when:** after shift-down he can answer the night in a few taps on the right lived day. **Tests:** the line shows
and hides with unanswered checks; answers land on the ending day across 06:00 and the 16:30 boundary; no second red.

**L16h build notes (2026-12-10).** Gavin's go: "start L16g. Let's start a sprint" (the sprint carries on to L16h once
L16g merged). No Dexie version, no Engine change, no new event; the only TODAY PR open.
- **The line.** A new quiet line id, `LOG_NIGHT`, placed by default right after FIRST_AT_HOME (`attentionPolicy.ts`), so
  it goes through the one quiet-line budget and his order, never a new block on TODAY; a saved order gains it at that
  place. Label in MORE › Settings › TODAY: "Log the night (after shift down)", with its own ON/OFF. It is a candidate
  after COMPLETE SHIFT DOWN on his current BEYOND day (the FIRST_AT_HOME rule), outside an operation, while
  `dailyChecks.getNightChecks` counts an unanswered check on that day (the Eating Window row isn't counted: it isn't a
  tap). Text: "Log the night: 3 checks." / "1 check." A muted text link (`ui/screens/today/LogNightLine.tsx`), no red
  button, in the quiet lines under NEXT. It reads again each minute and whenever TODAY comes back into view.
- **The right day.** The day is his BEYOND day's (the one he shifted down on), not the clock's: at 07:00 that is the
  lived day still under way; after 16:30, while that day is still open, it is the one before. The tap opens YOU › Daily
  checks with `focusDay` (App → MoreScreen → DailyChecksScreen), and the fresh read after it goes to that day's 1d view,
  so every answer lands there.
- **L16g follow-ups (review N1 to N3).** ROUTE shows no shot day while the shot log is off (a logged shot included).
  The calendar's today window is the one TODAY shows: MOVE TODAY, WIDEN and an early OPENED mark move it, a skip or
  pause removes it, and it stays after it closes. The sync now removes only events it still manages and no longer
  wants (`dayLine.dayLineManaged`): windows and planned workouts from today's lived day on, and finished workouts inside
  the last 7 lived days (one corrected or removed there goes); older days stay on his calendar.
- **Tests.** `tests/integration/dailyChecks.test.ts` (getNightChecks across 06:00 and 16:30, answers on the ending day);
  `tests/browser/LogNight001.test.tsx` (320/360/412 px with axe: shows after shift down, not before, gone once answered,
  no red, below NEXT, the switch's place and OFF; Daily checks opened at 06:45 and 17:00 answers the night's day);
  `tests/dayLine.test.ts` (shot log off, today's window skip/WIDEN/after close, what the sync manages). Screenshot:
  `screenshots/GRAYSON-DAILY-CHECKS-001/l16h-log-night-360.png`.

### L16i · Patterns, not streaks (PROTECTED: learning wording and the block review fold)
On the **4w** and **12w** views, under the counts, at most three "moved together" lines, each only when there are at
least 8 days on each side to compare (the Whole Picture / Try comparison and its intervals). Plain words with counts,
always "pattern, not proof", for example: "On 12 days with vigorous exercise, your sleep that day ran 25 minutes longer
than on 30 days without (could be chance)." Comparisons pair one check with weight trend, protein, resting heart
rate, sleep or lifts; like lived days are compared with like (work with work).
**After a shot (idea 13):** one line, only when the shot log has 4 or more shots in the 12 weeks: protein on days 1 to 3
after a shot against other days, from his own logs only, with no reason given and no medical or meal-timing claim. If
Delta is to mention it, Delta reads the shot log only with his existing yes (L15b).
**Block review:** L8's review gets a collapsed fold, "What moved together this block", with the same lines. No change to
L8's suggestions.
**Done when:** lines appear only with enough data, read as patterns with counts, and show in the block review fold.
**Tests:** thresholds (7 vs 8 days); like-day pairing; no line with unreadable data; the shot line's 4-shot floor and
no-claim copy; L8 fold renders and is empty-safe.

**L16i build notes (2026-12-10).** Gavin merged L16h (#831): "Merged and approved". No Dexie version, no Engine change,
no new event, nothing saved: every line is read when shown.
- **The lines.** `application/checkPatterns.ts`. Each check on his list (habits and the quit row; the Eating Window
  isn't a tap) against five measures of the same lived day: sleep (the day's one main sleep), protein, resting heart
  rate, weight by the next day (next day's weigh-in mean minus this day's) and lifts (each lift's best estimated max in
  a workout against that lift's median in the span, as %; a lift done once has no usual). A side is his saved answers
  only: ✓ against ×; Not recorded, a paused day and a check pre-lit from records but not saved are on neither side.
  Work days are compared with work days and days off with days off; a day whose kind isn't known is left out. A line
  needs 8 days a side with the measure recorded and, by the Welch 95% interval Try and What moves use, a clear
  direction beyond the measure's "about the same" band (15 min, 10 g, 2 bpm, 0.3 lb, 2%). At most three, the narrowest
  interval for its band first. Words: "On 12 work days with Vigorous exercise, your sleep that day ran 25 minutes
  longer than on 30 work days without (could be chance)."; the quit row reads "when you had a drink" against "with no
  alcohol". Under the lines: "A pattern, not proof: these moved together on your days, which doesn't say one caused
  the other." With none: "Nothing has moved together clearly yet. A pattern needs 8 answered days on each side, work
  days with work days and days off with days off."
- **Where.** Daily checks' 4w (the last 28 finished lived days) and 12w (84), under the counts, read again with each
  answer. The block review gains a collapsed fold, **What moved together this block**, over the block's days to its
  review date, read when he opens it; L8's lines and suggestions are unchanged. Answers come from Daily checks' 84-day
  read, so an older block's fold finds fewer answered days and says so.
- **After a shot.** On 12w and in the fold, only while the shot log is on and holds 4 or more shots in the span:
  protein on days 1 to 3 after a shot's lived day against the other days (shot days on neither side), 8 days a side.
  It shows a clear difference or "about the same", never "can't tell", with no reason, dose, medical or meal-timing
  words. Delta doesn't read it.
- **L16h review follow-ups.** N1: "Log the night" drops its count while TODAY is out of view, so coming back from Daily
  checks never shows the old number. N3: a day line calendar id with out-of-range digits (month 13, Feb 30) no longer
  rolls over into another day; it doesn't parse, so it is managed and goes once unwanted. N2 (a lighter count) and N4
  (a window closed early) stay possible follow-ups.
- **Tests.** `tests/checkPatterns.test.ts` (7 against 8 days, work against days off, unreadable and unanswered days,
  at most three, the quit wording, saved answers only, the shot line's 4-shot floor, shot days on neither side and its
  words, lifts against the usual, and a read from his records); `tests/browser/CheckPatterns001.test.tsx` (4w and 12w
  at 320/360/412 px with axe, no streak words, the note with too few days); `tests/browser/BlockCycle.test.tsx` (the
  fold opens and is empty-safe); `tests/browser/LogNight001.test.tsx` (N1); `tests/dayLine.test.ts` (N3). Screenshot:
  `screenshots/GRAYSON-DAILY-CHECKS-001/l16i-patterns-360.png`.

## Reuse / own / build from scratch
- **REUSE:** habits and their answers and history (`habitCommands.ts`, `habitQueries.ts`, `HabitsPanel.tsx`), the quit
  tracker, the Eating Window and its review and alert (`eatingWindow.ts`, `eatingWindowReview.ts`,
  `EatingWindowCard.tsx`, `keyMomentAlerts.ts`, `bridgePlan.ts`), FITS-NOW, the protein target and strength guardrail,
  the sleep plan and caffeine cut-off (`sleepPlanSettings.ts`, `shiftSleepPlan.ts`), ROUTE (`caveRoute.ts`), Garmin
  workouts (`externalWorkouts.ts`), the shot log, the Google Calendar sync and calendar export, TRAIN-LOCKSCREEN's
  ongoing notification, Whole Picture and Try, and the approved Daily Signals design.
- **OWN:** the Daily checks composition over those facts, the per-kind and flip-day windows, the sleep guard and
  lift-day rule, the allowed-items list, pause, the record-to-check mapping, and the pattern lines.
- **BUILD FROM SCRATCH:** none. Every slice deepens or connects something already in BEYOND.

## Everything is his to change
Which checks show, their names, order and when they show; every answer on any day, with UNDO; each kind's window and
length; templates after they fill; the lift-day rule; what breaks a fast; MOVE TODAY and WIDEN TODAY; pause and resume;
every alert's on/off, name and lead time; the lock screen timer; the calendar choice.

## Locked rules this brief keeps
- No score, ring, streak, run count, badge or guilt wording. Completing a fast is never "success". Unknown is never "no".
- Delta never acts without his yes; nothing is saved from a pre-filled or suggested value until he taps it.
- Never plans over his sleep. His work shift is 1800-0600; night-shift sleep stays.
- Black base; red only on the screen's one main action (on Daily checks, none: the X and check are not red). Warnings
  amber. Every new screen names its home tab.
- Data stays on his phone and in his backups; Google Calendar only on his choice, titles only.
- The shot log is referred to only as "the shot log". No medication is named anywhere in the app copy, tests or docs;
  no medical claim, dose suggestion or meal-timing benefit is stated. The existing Eating Window safety check is unchanged.
- Alcohol never triggers fasting, and no record is inferred from another.

## Gavin's picks (2026-12-08, 19:06 CT: "Go with your picks")
1. **Google Calendar titles:** eating windows and workouts both go to his BEYOND calendar, titles only, when he turns
   the choice on (L16g as written). This approves widening GCAL-SYNC-001's line by those two neutral titles.
2. **Where Daily checks lives:** YOU › Daily checks, with a +LOG › CHECKS shortcut (L16b as written), not a TODAY line.

## Escalate before continuing
Stop and ask if a slice needs a Dexie version, an Engine change, a change to recommendation priority, a second red on
TODAY, a new provider, or a change to the Eating Window safety check; or if FIELD-AUTHORITY or NAV-002 can't be kept.
