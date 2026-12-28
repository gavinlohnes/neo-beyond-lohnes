# GRAYSON-POLISH-001 — one polish pass per tab, Dec 14 to Jan 1

- **Authorization:** Gavin, 2026-12-12, 22:27 CT, in his main chat: **"I also approve of all 16 of your
  suggestions"**, picks 8 and 15 of the [GRAYSON operating plan](../decisions/GRAYSON-OPERATING-PLAN.md): the FUEL
  fix, then one polish PR per tab; a Claude Duet thread builds polish fixes on a tab Claude Code isn't touching.
- **Source:** the polish audit of 2026-12-13 ("GRAYSON polish audit, Dec 2026", a Claude Duet thread): the live app
  of Dec 12, 9:04 PM CT, walked at phone width with blank data. 49 fixes; IDs below are the audit's. Its test browser
  couldn't type into forms, so meal edit, weight entry and the shot log weren't tried by hand: each pass walks those
  itself.
- **Forms pass:** the same audit's "Forms pass (Dec 13)" section: 36 fixes found in the code and tests on master
  `7fc47a8`, with no screenshots, so each one gets a phone check. Its IDs carry **FP-** here (FP-M3 is its M3), since
  its W, T and S numbers repeat the audit's first IDs. With them, three gaps from the demo script "One night in BEYOND"
  (G1 to G3; G3 is settled). Checked against master `f075767` on 2026-12-13.
- **Order:** rows P-FUEL, P-TRAIN, P-YOU, P-TODAY, P-LOG, P-SHARED, P-TRAIN-2, P-TIME and P-LOG-2 in [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md), one PR
  each. **Builder:** P-TRAIN (done) and P-TODAY are the Duet lane's (Gavin, 2026-12-13: "Start TODAY build"); P-YOU
  is the YOU Duet lane's (Gavin, 2026-12-13: "852 is merged. Start the YOU builder now."); P-LOG goes to the first free Duet lane; P-TRAIN-2 is F1's, the TRAIN feature
  lane (Gavin, 2026-12-13: "Yes, set it up"); P-FUEL, P-TIME and P-LOG-2 are Claude Code's ("Project GRAYSON TRAIN builder").
- **Starting commit:** `cd2616f` (master, 2026-12-13). Each pass starts from fresh master.
- **Layout (YOU):** Gavin, 2026-12-13, in his main chat, shown the mockup page "BEYOND YOU mockups" (three layouts,
  sample numbers): **"We will go with option 1. For YOU"**, Layout A, trim the scroll. The P-YOU section gives it.
- **Three picks (2026-12-13):** Gavin, in his main chat, asked about meal servings, 24-hour times and one day label:
  **"Yes to all 3 of those things"**. Servings go in P-FUEL; times and days are the P-TIME row below.
- **Layout (TODAY and FUEL):** Gavin, 2026-12-12, 22:41 CT, in his main chat: **"1 A and A"**, Layout A on both
  screens of the mockup page "BEYOND TODAY and FUEL mockups" (Claude Duet, sample numbers). The P-TODAY and P-FUEL
  sections below give each order; a pass that can't reach part of it with existing screens and data says so in its PR.

## What a pass is

Walk the tab at phone width (360 px) as if it's 2:30 AM on shift, then fix taps, words, empty screens and look-alike
buttons. Goal: every common job on the tab in two taps or fewer. **No new screens, no new data, no new events, no
Dexie version, no Engine change.** Anything bigger goes back to beyond-research as its own row.

- **Lane:** FEATURE, so the Builder merges after an independent exact-head PASS and green CI. P-TODAY is PROTECTED
  (it changes what TODAY shows) and waits for Gavin's merge. A fix that turns out to cross a Protected line is left out
  and named in the PR.
- **Names need his pick.** A fix that renames a screen, view or feature needs Gavin's pick first ("No rename ships
  without his pick", [GRAYSON-DESIGN-002](GRAYSON-DESIGN-002.md)). The renames he already picked in
  [GRAYSON-PLAIN-WORDS](../decisions/GRAYSON-PLAIN-WORDS.md), and Alfred becoming Delta, ship with Design 1 slice E,
  not here. Rewording a sentence or a button's verb is fine. BEYOND stays the app's name everywhere (his call, 2026-12-12, [GRAYSON-PLAIN-WORDS](../decisions/GRAYSON-PLAIN-WORDS.md)), so no fix renames it.
- **Reuse:** the existing foundation components and the black outline secondary button; one red per screen
  (Design 1 rule 1). No new component library.

## FUEL (P-FUEL, Claude Code, after L18d)

L18a to L18d cover F1 to F5 and +LOG's L4; the pass checks they hold on the phone, then sets FUEL in **Layout A**
(his pick above), one scroll in the L18 order:

> **Amended 2026-12-25 (Gavin, Dec 28 dry-run sweep):** "Your saved meals" with its Log buttons sits right under the
> totals card, above water and the eating window, so a saved meal logs without a scroll at 360 px
> ([#936](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/936)). Read the list below with that one move.

1. The day strip, then the totals card (food and protein against target, with "Change targets in YOU").
2. Water and the eating window side by side right under the totals: water with its one-tap add, the window with time
   left and its open and close times.
3. The one red button, "Tell Delta what you ate".
4. Today's meals, newest first, with a visible Fix label on each row (A2) and L18's KEEP ONE line above repeats.
5. Saved meals: a search and five short rows with a small Log and "Logged" time, L18's ask before a second log within
   the hour, then All saved meals.
6. Design 1's four buttons (Scan barcode, Search foods, My meals, Food history), then Plan my meals and Meal tools as
   plain rows.

Layout B (a Today/Saved switch with the red button pinned) wasn't picked. The fixes:

| ID | Fix | Size |
|---|---|---|
| F6 | Plan my meals appears once, not as a title and a button with the same name | S |
| F7 | Food history opens as its own view with Back, not in the middle of FUEL | M |
| F8 | Eating window off reads as one line with "Turn on"; its form comes after; Daily checks moves out of it | M |
| F9 | The hydration chart labels the start and end of his day plainly, not "16:30 NOW 16:30" | S |
| A2 | A small Fix label on every logged meal and water row | S |
| A6 | No beige filled button (Add a meal to this day): the outline secondary style | S |
| F10 | Saved-meal rows stay two lines at 360 px, not three (the #847 review) | S |
| A8 | Water's "added" line with Undo: check on the phone that it leaves; one undo time | S |
| FP-M1 | His pick: one-tap ½, 1, 1½ and 2 servings in a logged meal's fix sheet (½ is "Ate half", 2 is "Double"), scaling calories, protein, carbs and fat together, with UNDO; fixing a meal drops from 4 taps and typing to 2 (demo gap G2) | M |
| FP-M10 | SAVE FOR NEXT TIME in a logged one-off meal's fix sheet (quick add, search, voice) | M |
| FP-M12 | One way to put a saved meal away: a hold, with L18c's UNDO and BRING BACK, also in More meal tools; one word for it, not ARCHIVE, preset and REMOVE | S |
| FP-M4 | FUEL's number boxes select their text on tap and open the decimal pad; SAVE AMOUNT is the fix sheet's main button | S |
| FP-T8 | SAVE TIME on a logged item gets UNDO, like every other fix (the shared fix sheet, so every tab gets it) | S |

FP-M3, FP-M5 and FP-W1 come first, in the Forms fixes row below. FP-M2 (swap a logged meal for another, keeping its
time) is a new capability, so it's a row after Jan 3, not this pass.

## TRAIN (P-TRAIN, the Duet lane; done, the rest in P-TRAIN-2)

It may change only `src/ui/screens/train/**`, tests that cover only TRAIN, its screenshots in
`docs/agent/screenshots/GRAYSON-POLISH-001/train/` and these lines. A fix that needs another file goes back on Next up
for Claude Code.

| ID | Fix | Size |
|---|---|---|
| R1 | Remove the Options shortcuts that repeat the START buttons (Home workouts, Stretch routines, Running plan); Records and Progress stay one tap from TRAIN ([NAV-002](../decisions/NAV-002.md)) | S |
| R2 | Remove the stray red line over Progress | S |
| R3 | End card: a first-workout line instead of "Same as last time" on the first ever, the time the timer ran, "Next up: Workout A". The first-workout line and "Next up" are in [#849](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/849) (merged 2026-12-13); the timer's time is left | S |
| R4 | End card chips in plain words (Felt strong), no hashtags | S |
| R5 | Finish drawer: no empty heading, one lock-screen toggle, "Finish early (you stay on this workout next time)" | S |
| R6 | Exit, which only hides the workout, says Hide (Gavin, 2026-12-13: "Rename to HIDE"; F1 builds it, [GRAYSON-PLAIN-WORDS](../decisions/GRAYSON-PLAIN-WORDS.md)) | S |
| R7 | The set row shows lb, the rest timer stays in view, the rest ring isn't red; the first weight starts at the bar, or his last weight if TRAIN already offers it, with no progression change | M |
| R8 | History hides Back to workout when none is running and says "Total lifted 10 lb" | S |
| A2 | A small Fix label on every past set | S |
| R9 | History dates a workout by its work night, not its start's calendar day (a work night Sun Dec 13 showed as Sat Dec 12; `TrainingHistory.tsx` formats `startedAt`) | S |
| R10 | A bodyweight exercise added to a past workout saves without a typed weight (the added row starts blank and is refused; `PastWorkoutSheet.tsx`) | S |

| FP-T2 | LOG A PAST WORKOUT starts on his next routine and his usual training hour, not routine A at 18:00 (F1: the next TRAIN offers; the half hour he starts at most often in his last 20 workouts, plus his middle length) | M |
| FP-T3 | An end time before the start shows the workout's length and asks past 4 hours, so 17:00 for 19:00 isn't a 23-hour workout (F1: a Length line, SAVE ANYWAY or CHANGE TIMES) | S |
| FP-T4 | The past-workout form's SAVE is pinned; last time's numbers show as grey hints, not typed values (F1: a box left blank saves its hint) | M |
| FP-T5 | The past-workout draft survives a reload; CANCEL asks before throwing it away (F1: THROW AWAY or KEEP EDITING, only once he's changed something) | S |
| FP-T7 | REMOVE SET in the set fix sheet is a hold, like REMOVE WORKOUT (with A2) | S |

Once P-TIME lands its shared time and day helpers, TRAIN's own 12-hour text (the workout fix sheet and two error
messages) and History's lived-day label switch to them, in whichever TRAIN PR comes next.

R9 and R10 came from phone-check prep on 2026-12-12 and merged as [#851](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/851)
and [#854](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/854). The first P-TRAIN PR is
[#856](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/856) (A2's Fix label on past sets, R5's PARTIAL line and
one lock-screen switch, R8's "Total lifted" wording), merged 2026-12-13. The Duet lane then moved to TODAY, so every
TRAIN row not yet built is in the TRAIN leftovers section below, now F1's.

## TRAIN leftovers (P-TRAIN-2, F1, the TRAIN feature lane, after L2's PR opens)

Moved from Claude Code to F1 on 2026-12-13 (Gavin: "Yes, set it up"), so all of TRAIN has one builder. The column
below says why each row left the first Duet pass.

The Duet lane left the first five from #856 because they change shared components, app-wide tests or code outside
`src/ui/screens/train/**`. It then moved to TODAY, so R7, FP-T2 to FP-T5 and FP-T7 from the TRAIN list above come here
too:

| ID | Fix | Why it's Claude Code's | Size |
|---|---|---|---|
| R1 | Remove the Options shortcuts that repeat START (Home workouts, Stretch routines, Running plan) | `Audit.test.tsx` and `GraysonNavSliceB.test.tsx` open Home workouts from them | S |
| R2 | The stray red line over Progress | Not found in the code; find it on a 360 px screenshot first, and drop the row if it isn't there | S |
| R4 | End card chips in plain words, no hashtags | The `#` comes from the shared `src/ui/components/QuickTags.tsx` | S |
| R8 | Hide BACK TO WORKOUT when no workout is running; the drop-set help line says "total lifted", not volume | Five app-wide tests press BACK TO WORKOUT | S |
| R3 | The end card shows the time the timer ran, not "time not recorded" | See below | S |
| FP-T6 | UNDO on a logged past workout removes it cleanly and puts the programme step back. F1: a test showed his next already went back (a log that moved it loses its workout; KEEP's revision already names the member that was next), so the fix is the "cleanly": `undoLoggedPastWorkout` writes the removal with the log as its cause, and Removed workouts doesn't offer it back. REMOVE WORKOUT is unchanged | `src/application/**` | M |

**R3's rule.** The end card and History show a workout's minutes only when they're at least its number of working
sets; under that they read "time not recorded". The rule is `plausibleWorkoutMinutes` in
`src/domain/workout/workoutTime.ts` ("Display only": it was written so a workout entered fast with real sets doesn't
show a made-up length), called from `trainQueries.ts`, `trainHistoryQueries.ts` and `workoutFixCommands.ts`. A short
live workout trips it. Changing the rule in `src/domain` is **PROTECTED** (`check:risk` flags any domain change), so
it needs his OK and his merge. A fix that leaves the rule alone and skips the check only for a workout the live timer
timed (in `src/application/**`) is FEATURE. The PR says which.

**Waiting on his call: R6, EXIT says HIDE.** It's a rename, and [GRAYSON-PLAIN-WORDS](../decisions/GRAYSON-PLAIN-WORDS.md)
holds renames to his picks; none of his picks names EXIT. About 20 test files press EXIT by name, so it's F1's
if he says yes.

**R7 (F1, 2026-12-13).** The logged set rows, the warm-up rows and "Last time" read "135 lb × 10", as the weight box and
the drop rows already did. A barbell lift's first-ever set starts at the bar (45 lb, the same bar the plate math uses);
any other first-ever set still starts empty, and every later set still starts from the set before it or last time, so
no progression changes. The rest ring fills in grey, not red, and scrolls just into view when a rest starts or is moved
with ±, so it no longer starts half under the Next bar.

**R2 is dropped.** The audit's 360 px shot (`06-train-start.png`) shows the red line sitting on the bottom bar's top edge,
right over TRAIN: it's the bar's mark for the open tab, and Progress only sits under it when the page scrolls. It isn't
a TRAIN file, and it isn't stray.

## YOU (P-YOU, the YOU Duet lane, in progress)

FUEL and YOU share `src/ui/screens/body/BodyScreen.tsx` (YOU is its `overviewOnly` page), so this pass runs beside
Claude Code's FUEL rows under the file rule in [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md), How builders work: YOU
changes only the YOU page, the weigh-in and sleep sheets and YOU's own files, and whoever merges second merges master
in. The first PR is Layout A with Y3, Y10, FP-W1 to FP-W4; the weight-screen and shot-log rows can follow in a second
YOU PR.

**His Layout A, trim the scroll.** One page in today's order, with the repeats taken out and nothing he uses removed,
about three screens long. The header reads "BEYOND // YOU".

1. A night strip under the header: the night label and clock time ("Work night Sun, Dec 13 · Shift 18:00").
2. The top row stays: Settings, Backup, Daily checks. These are the only Settings and Backup buttons; they jump to the
   Settings and Backup & recovery disclosures at the bottom, opened.
3. The weight card at the top, open: last weight, the change over 2 weeks, the trend line, goal weight and goal date,
   and the last weigh-in labelled by night. "Trend ›" opens the weight screen, titled WEIGHT.
4. **LOG WEIGH-IN**, YOU's one red main action. Its sheet has one title and one close (×), starts at the last
   weigh-in, has −1, −0.1, +0.1 and +1 buttons, and saves with a white LOG and an UNDO.
5. Sleep, Steps and Resting HR as one row of three matching tiles, with › in the same corner on each. Logging sleep
   moves inside the Sleep screen, so the tile's + goes.
6. Lifestyle in one line: the habit pills, Habits › and Quit tracker ›.
7. The 11 view links stay, under three headings: PROGRESS (Weight, Photos, Measurements, Health progress, with the
   Health metrics disclosure folded into Health progress), RECORDS (Health history, Whole picture, Training records,
   Shot log), CHECK-INS AND PLANS (Weekly check-in, Life, Your rotation).
8. The Cave as one row of six chips: Tonight, Route, Brief, Vitals, File, Month. NUMBERS is the page itself, so the
   Cave's second LOG goes.
9. "On record · <night>": the day's records with clock times, then "Not fully logged" as a styled switch (Y10).
10. The status card: Backup (amber when overdue), Garmin, Work schedule, Work record.
11. The Systems list: On shift, Review, Plan, Notes, Systems; Settings and Backup & recovery below it.
12. One search, the header magnifier. "Find anything" and the "Find a screen or action" box go.

Red on YOU is only the Delta mark, the active tab and LOG WEIGH-IN, which fits Design 1's rule (red only on the one
main action). Two things to watch in the PR: no other YOU button may stay red, and the FITS NOW and saved-meal LOG
buttons that YOU shows through the shared sheets stay white. Sleep logging one tap deeper (item 5) and the search
boxes going (item 12) move a way in without removing it; the PR's phone check covers both. If `check:risk` calls the
pass PROTECTED (YOU's layout), his pick is the approval and he merges it.

| ID | Fix | In Layout A | Size |
|---|---|---|---|
| Y1 | One Settings row, one Backup and one search; area buttons don't repeat the groups under them | items 2, 7, 12 | M |
| Y2 | Back up my data styled as a secondary button | item 2 | S |
| Y3 | The weight screen titled WEIGHT, not PROGRESS (a heading, not a renamed view) | item 3 | S |
| Y6 | The Cave's sub-tabs as one row of chips | item 8 | S |
| Y7 | Health card icons in line | item 5 | S |
| Y8 | Bodyweight sheet: one title, one close, last weight filled in with 0.1 steps | item 4 | S |
| Y9 | Weight view in plain words: "Last 4 weeks", "days with meals logged" | item 3 | S |
| Y10 | "Not fully logged" is a styled switch, not the browser's white checkbox (`NotFullyLoggedRow.tsx`, also on Health history) | item 9 | S |
| FP-W1 | UNDO on the weigh-in banner, as water has (BodyScreen already has the void; no button calls it) | item 4 | S |
| FP-W2 | SAME AS LAST gets UNDO, or goes once the sheet starts at the last weigh-in | item 4 | S |
| FP-W3 | The weight field stays open after the first weigh-in of the day, not behind SHOW MANUAL ENTRY | item 4 | S |
| FP-W4 | Weight boxes open the decimal pad with 0.1 steps, so 182.4 is taken | item 4 | S |
| FP-W6 | DOESN'T COUNT on each weigh-in row, not behind SHOW TODAY'S ENTRIES and CORRECT | (weight screen) | M |
| FP-W7 | Each weigh-in row shows its time and has FIX, with its UNDO by the row (built in #885 with the weigh-in sheet's own fix) | (weight screen) | M |
| FP-W5 | Back-date a weigh-in and show its day, with P-TIME's day label (so after P-TIME) | item 4 | M |
| FP-S1 | The shot log asks "you logged one at 19:10, log another?" as L18b asks for meals | (shot log) | M |
| FP-S2 | Shot rows show a Fix label (with A2); REMOVE SHOT is a hold, like weight | (shot log) | S |
| FP-S3 | The 0 to 10 rating as two rows of bigger buttons, not 28 px buttons at 360 px | (shot log) | S |
| FP-S4 | Shot settings save as he goes, or ask before CLOSE drops changes | (shot log) | S |
| FP-S5 | "Name on screen" has autofill off | (shot log) | S |

If Layout A and the weight and shot rows don't fit one sitting, the weight and shot rows go in a second YOU PR right
after it.

FP-S1 copies L18b's ask, which was PROTECTED, so the PR that carries it waits for Gavin's merge. FP-T6 is in
TRAIN leftovers, Claude Code's.

Not in Layout A, so later: Y4 (Targets near the top of Settings) goes to the TODAY lane's MORE Settings PR
(sprint rule S4 in [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md), 2026-12-14), and Y5 (eleven overlapping
views into three or four) moves screens, so it stays with Design 1 item 15. Layout A keeps all 11 views.

## TODAY (P-TODAY, the Duet lane, in progress; PROTECTED)

TODAY takes **Layout A** (his pick above), Design 1's order, and stays PROTECTED: it changes what TODAY shows, so it
gets an independent exact-head review and Gavin merges it. The Duet lane builds it (Gavin, 2026-12-13: "Start TODAY
build"), in `src/ui/screens/today/**` and TODAY's tests, under the file rule in
[GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md), How builders work. FLAKES-006 merged (#852), so this pass owns
`tests/browser/helpers/todaySettled.ts` and updates it for the new order. D1 changes the shared `AlfredSheet.tsx`, so
it moves to P-SHARED (sprint rule S7 in [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md)).

1. With a saved schedule, the day is already set and TODAY shows no "What kind of day?" question, as the app does
   today (source label "Saved schedule"). When nothing sets the day, the question stays: a prediction is not fact
   ([LIVED_DAY_ORIENTATION_DESIGN](../LIVED_DAY_ORIENTATION_DESIGN.md), "Unknown context"). No change here.
2. The shift strip: day, shift times and time until it starts (T2).
3. Delta's one line about the night.
4. One red action, the next thing to log (Log meal, opening the likely saved meals from L18, with Tell Delta and
   Search all foods under them) (A7).
5. Four numbers: sleep, food, protein, water (water with its one-tap add).
6. What's next tonight: the next few items he already has (shift, meal, last caffeine, eating window, sleep), with
   sleep shown as locked. The full editable night plan and its Edit plan button are row L7, not this pass.

Layout B (tonight's timeline as the hero) wasn't picked. The fixes:

| ID | Fix | Size |
|---|---|---|
| T2 | One true line about the shift; with no saved schedule, "Set your shifts" | S |
| T3 | The week strip hides until there is data | S |
| T4 | Check-in asked once, not in three places | S |
| T5 | Empty cards hide (Tonight's energy, a next-action card with no action) | S |
| T6 | On shift: the hero, quick logs and next action, the rest behind More today | M |
| A7 | One red button on first open | S |
| FP-M11 | QUICK LOG keeps its order after a log and asks "log it again?" as FUEL does since L18b (#853 covered FUEL only) | M |
| FP-T9 | The fast timer reads "16 h 05 m", not "16:05" | S |
| FP-T10 | The eating window card shows "Started 21:30 · change", with an EARLIER choice on START FAST and END FAST | M |
| FP-T11 | One name for the fast button in both states; END FAST is the main button, apart from MOVE TODAY and SKIP TODAY | S |

T1 (COMMS, Work run, Recover, Situation) waits for his picks and Design 1 slice E. D2 is Alfred becoming Delta,
slice E.

**W1 (skip "What kind of day?") is dropped.** With a saved schedule the app already skips it, and skipping it without
one would treat a prediction as fact.

## +LOG (P-LOG, his Layout B; a Duet lane, after L18d)

Gavin, 2026-12-13, in his main chat, shown the mockup page of three +LOG layouts: **"+LOG layout B"**, the grid and
the hold row. One PR, size M. Covers L1, A1 and A2 on +LOG, and Design 1 items 13, 25 and 28.

**Tap +LOG** opens the LOG sheet. Red only on the Delta mark, the active tab and Tell Delta.

1. Header "/// LOG" with one close (×), and a night line under it: "Work night Sun, Dec 13 · 04:22 · on shift"
   (24-hour, labelled by his night, the rule TRAIN History uses since #854).
2. One red main action, **Tell Delta**, in place of SAY IT TO ALFRED; it opens Delta's sheet as it is today.
3. A 3 by 3 grid of icon tiles, ordered by use (L1): Meal, Water, Weigh-in; Workout (small "opens TRAIN"), Sleep,
   Note; Craving, Shot, Daily checks. Shot keeps its slot and greys out with "Turn on in YOU" when the shot log is
   off, so the grid never reorders. Each tile opens the sheet it opens today; Meal opens the MEAL sheet unchanged,
   Weigh-in opens YOU's weigh-in sheet. **Protein:** L18d adds PROTEIN to +LOG's list (his pick of 2026-12-12), and
   the grid has no slot for it. The builder's default: Protein takes Workout's tile, and Workout becomes a quiet link
   under the grid ("Log a workout in TRAIN ›"), since TRAIN's tab already starts workouts and Set ✓ is on the hold
   row. He can swap it in a word.
4. JUST LOGGED: the last three entries of this night, newest first, each with clock time, name, amount and a visible
   Fix label (A2); a tap opens the existing `LogEntrySheet` (unchanged). A quiet link "All of this night on TODAY ›".
   No "log again" button on these rows.
5. A foot line, once: "Hold +LOG on any tab for quick buttons."

**Press and hold +LOG** (about 450 ms, Design 1 item 13) opens a quick row above the bar, on any tab:

6. Water +N oz (N is his last amount; Design 1 item 25's default until he logs one) logs in one tap. Weigh-in opens
   the weigh-in sheet. Delta opens Delta. Set ✓ shows only while a workout is live and logs the set matching last
   time (Design 1 item 26).
7. Every quick log shows "Water 16 oz · 04:22 · Work night Sun, Dec 13" with UNDO for 5 s (Design 1 item 28), the
   buzz and flash, never a confirm. UNDO removes exactly that entry.
8. A hold never also fires the tap; releasing outside the bar cancels; the scrim or Escape closes the row.

Taps: water from any tab 3 to 2, with UNDO; fixing what he just logged about 4 to 2; the sheet fits one screen.

**Names on the grid.** URGE becomes **Craving**: his pick of 2026-12-08 ([GRAYSON-PLAIN-WORDS](../decisions/GRAYSON-PLAIN-WORDS.md)),
which also renames the quit tracker's entry, and which that record ships with Design 1's slices D and E, so P-LOG
shows Craving only if he says to ship it now (then the quit tracker changes in the same PR). BODYWEIGHT to
**Weigh-in** and CHECKS to **Daily checks** are on the mockup but in none of his rename picks, so they **wait on his
call**; both match names already on screen (YOU's Daily checks button, his YOU Layout A's LOG WEIGH-IN). Until he
answers, the grid keeps today's words for all three. WORKOUT SET → TRAIN becoming "Workout" is a shorter label for
the same button, not a rename.

**Files.** `RecordSheets.tsx`, the `target === "log"` block only, with `logSheet.css`; a new small `QuickLogRow`
part; and the +LOG button's hold in `src/app/App.tsx`, its nav block only. Never the MEAL sheet, WHEN chips, FITS
NOW or saved meals (Claude Code's: #857, L18d, Forms fixes), TODAY's WATER and MEAL shortcuts or QUICK LOG (the
TODAY lane), or the weigh-in sheet (the YOU lane). Tests: a tap opens the sheet and a hold opens the row, not the
sheet; a water quick log and UNDO leave no entry; Set ✓ only with a live workout; Shot greyed when off; Just logged
rows open `LogEntrySheet`; one red button on the sheet.

**Builder and start.** L18c ([#857](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/857)) changes
`RecordSheets.tsx` right beside the log block, and L18d adds PROTEIN to that block, so P-LOG starts **after L18d
merges**. The lane: whichever Duet lane finishes its tab first (TODAY's or YOU's PR merged), since Claude Code's queue
(Forms fixes, P-FUEL, P-TRAIN-2, P-TIME) runs past the Dec 28 dry run; if neither is free when L18d merges, Claude Code
takes it after Forms fixes. That lane may touch `App.tsx`'s nav block for the hold, and nothing else in `App.tsx`.

Not in Layout B: the shared WHEN strip, dated day chips (FP-M6) and the 24-hour time box (FP-T1) on +LOG are P-TIME's;
Layout C wasn't picked.

## +LOG's MEAL sheet (P-LOG-2, Claude Code, after P-TIME)

The MEAL sheet is Claude Code's (#857, L18d, Forms fixes), so its rows stay off P-LOG. D1, Delta's sheet, moved to
P-SHARED on 2026-12-14 (Shared files, below), so it lands before the Dec 28 dry run.

| ID | Fix | Size |
|---|---|---|
| L2 | The new meal form's Log pinned to the bottom of the sheet as its red main action | S |
| L3 | "Save for next time" ticked by default, unless L18 already did it | S |
| L5 | The Talk button in line with search | S |
| FP-M7 | The meal receipt says when and which day ("Logged 19:42, Sat Dec 12"), as water's does | S |
| FP-M8 | On a past day, saved-meal LOG stays grey until a time is picked; the error shows by the button | M |
| FP-M9 | The MEAL sheet: one NOW chip with EARLIER behind it, so LIKELY NOW sits higher (with L2) | M |
| FP-M13 | NEW MEAL, QUICK ADD and EDIT SAVED MEAL number boxes open the decimal pad and select on tap (FP-M4) | S |

## Forms fixes before the dry run (Claude Code, after L18d)

Three bugs that store the wrong thing or block the Dec 28 dry run, in one small PR ahead of P-FUEL. FEATURE: each uses
a path the app already has. FP-W1 (UNDO on a weigh-in) moved to P-YOU on 2026-12-13.

| ID | Fix | Where | Size |
|---|---|---|---|
| FP-M3 | Clearing a meal's amount box and saving is an error, not 0 calories (`Number("")` is 0) | `LogEntrySheet.tsx` | S |
| FP-M5 | FITS NOW's LOG uses the WHEN chip above it; today it always logs at now | `RecordSheets.tsx` | S |
| G1 | START FAST and END FAST in YOU › Daily checks send the timer to the phone, as TODAY's card does (it calls `handPlanToPhone`; Daily checks doesn't) | `DailyChecksScreen.tsx` | S |

They wait for L18d because L18c also changes `RecordSheets.tsx` and L18d changes FUEL's part of `BodyScreen.tsx`.

## Times and days (P-TIME, Claude Code, after P-FUEL)

His pick of 2026-12-13 ("Yes to all 3 of those things"). Two PRs, one tool each, so every tab shows one clock and one
day:

| ID | Fix | Size |
|---|---|---|
| A5 | 24-hour times everywhere (18:00, not 6:00 PM): one shared formatter beside `src/ui/formatDate.ts`, then every 12-hour string outside TRAIN switches to it (FUEL's meal rows included) | M |
| FP-T1 | One shared 24-hour time box in `src/ui/components/` where he types four digits (0130), in place of the phone's AM/PM wheel, used by every time field outside TRAIN | M |
| A3 | One day label everywhere on night shift (TODAY says Sun 13, FUEL says Sat 12 today): a shared lived-day label, copied from TRAIN's `describeLivedDay` in `trainCopy.ts` into a shared file (TRAIN's builder then points `trainCopy.ts` at it; YOU and TODAY switch their imports, rule S6), used on TODAY, FUEL, +LOG and YOU | M |
| FP-M6 | The TODAY and YESTERDAY chips in the log sheets show the date under the word, with A3's label | S |

A3 changes only which label a day shows. If a record would have to move to another day to match, that's the lived-day
model itself (PROTECTED): stop and ask him. **How it runs (sprint rule S6, 2026-12-14):** P-TIME opens after P-FUEL.
Its first PR adds A5's formatter, FP-T1's time box and a decimal number box as new shared files and switches only
Claude Code's files and files no lane owns (MORE's backup screens' 24-hour times included); its second PR adds A3's
day label and FP-M6 the same way. After each merges, the TODAY lane, the YOU lane, TRAIN's builder and F2 each switch
their own tab in their next PR. It changes no file another lane owns.

## Shared files (P-SHARED, the first Duet polish lane free, from 2026-12-14)

The TODAY lane's count of 2026-12-14 found eight audit rows in files no tab owns. Where each went (sprint rule S7 in
[GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md)): A3, A5's backup times and the time and number boxes are P-TIME's; the
Fix label (A2) goes on each tab's own rows in that tab's lane, matching TRAIN's from #856; the Delta mark on the ask
button (A9) and "Delta, never Alfred" (A1, D2) stay with Design 1's slices B and E, unless Gavin brings the Alfred
words in P-SHARED's own files forward. P-SHARED is one small FEATURE PR:

| ID | Fix | Files | Size |
|---|---|---|---|
| D1 | Delta's sheet: dark option cards with spacing (moved from P-LOG-2). P-LOG's Tell Delta opens this sheet but doesn't restyle it | `src/ui/components/AlfredSheet.tsx` | S |
| A7 | One red button on first open: the welcome sheet's Got it in the outline style, so TODAY's START DAY is the one red (the builder's default) | `src/ui/components/WelcomeSheet.tsx`, `welcomeSheet.css` | S |

## Not in any pass

- **G3, the block review's day, is settled.** REVIEW THE BLOCK first shows on a block's last day, Sun Jan 3 for the
  block that started Mon Dec 7. His Dec 13 pick moved the demo night to Wed Dec 30 and keeps the review on Jan 3, when
  the button opens, so there's no gap and no row.
- **A4, one header pattern.** Design 1. (A1, the app's name, is decided: BEYOND stays, his call of 2026-12-12.)
- **A9, the Delta mark on the ask button.** Design 1 slice B (no Delta mark in the code yet).
- **FP-M2, swap a logged meal for another keeping its time:** a new capability, a row after Jan 3.

## Acceptance

- Each PR lists the audit IDs it fixed and any it left out, with why.
- Before and after screenshots at 360 px of every screen it changed, in `docs/agent/screenshots/GRAYSON-POLISH-001/<tab>/`.
- Tap counts before and after for the tab's common jobs.
- A "Phone check" of three taps or fewer for Gavin's friction night.
- Focused browser tests for each changed control; CI green on the exact head; an independent exact-head PASS.

## Leverage gate

- **REUSE:** the existing foundation components, the outline secondary button and the TRAIN, FUEL and YOU screens as
  they are; the audit's screenshots and findings.
- **OWN:** only the wording, order and visibility of controls on each tab.
- **BUILD FROM SCRATCH:** none.
