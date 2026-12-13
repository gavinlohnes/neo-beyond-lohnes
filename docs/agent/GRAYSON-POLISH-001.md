# GRAYSON-POLISH-001 — one polish pass per tab, Dec 14 to Jan 1

- **Authorization:** Gavin, 2026-12-12, 22:27 CT, in his main chat: **"I also approve of all 16 of your
  suggestions"**, picks 8 and 15 of the [GRAYSON operating plan](../decisions/GRAYSON-OPERATING-PLAN.md): the FUEL
  fix, then one polish PR per tab; a Claude Duet thread builds polish fixes on a tab Claude Code isn't touching.
- **Source:** the polish audit of 2026-12-13 ("GRAYSON polish audit, Dec 2026", a Claude Duet thread): the live app
  of Dec 12, 9:04 PM CT, walked at phone width with blank data. 49 fixes; IDs below are the audit's. Its test browser
  couldn't type into forms, so meal edit, weight entry and the shot log weren't tried by hand: each pass walks those
  itself.
- **Order:** rows P-FUEL, P-TRAIN, P-YOU, P-TODAY and P-LOG in [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md), one PR
  each. **Builder:** P-TRAIN is the Duet lane's; the other four are Claude Code's ("Project GRAYSON TRAIN builder").
- **Starting commit:** `cd2616f` (master, 2026-12-13). Each pass starts from fresh master.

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
  not here. Rewording a sentence or a button's verb is fine. The app header keeps BEYOND (his call, 2026-12-12).
- **Reuse:** the existing foundation components and the black outline secondary button; one red per screen
  (Design 1 rule 1). No new component library.

## FUEL (P-FUEL, Claude Code, after L18d)

L18a to L18d cover F1 to F5 and +LOG's L4; the pass checks they hold on the phone, then:

| ID | Fix | Size |
|---|---|---|
| F6 | Plan my meals appears once, not as a title and a button with the same name | S |
| F7 | Food history opens as its own view with Back, not in the middle of FUEL | M |
| F8 | Eating window off reads as one line with "Turn on"; its form comes after; Daily checks moves out of it | M |
| F9 | The hydration chart labels the start and end of his day plainly, not "16:30 NOW 16:30" | S |
| A2 | A small Fix label on every logged meal and water row | S |
| A6 | No beige filled button (Add a meal to this day): the outline secondary style | S |
| A8 | Water's "added" line with Undo: check on the phone that it leaves; one undo time | S |

## TRAIN (P-TRAIN, the Duet lane)

It may change only `src/ui/screens/train/**`, tests that cover only TRAIN, its screenshots in
`docs/agent/screenshots/GRAYSON-POLISH-001/train/` and these lines. A fix that needs another file goes back on Next up
for Claude Code.

| ID | Fix | Size |
|---|---|---|
| R1 | Remove the Options shortcuts that repeat the START buttons (Home workouts, Stretch routines, Running plan); Records and Progress stay one tap from TRAIN ([NAV-002](../decisions/NAV-002.md)) | S |
| R2 | Remove the stray red line over Progress | S |
| R3 | End card: a first-workout line instead of "Same as last time" on the first ever, the time the timer ran, "Next up: Workout A" | S |
| R4 | End card chips in plain words (Felt strong), no hashtags | S |
| R5 | Finish drawer: no empty heading, one lock-screen toggle, "Finish early (you stay on this workout next time)" | S |
| R6 | Exit, which only hides the workout, says Hide | S |
| R7 | The set row shows lb, the rest timer stays in view, the rest ring isn't red; the first weight starts at the bar, or his last weight if TRAIN already offers it, with no progression change | M |
| R8 | History hides Back to workout when none is running and says "Total lifted 10 lb" | S |
| A2 | A small Fix label on every past set | S |

## YOU (P-YOU, Claude Code, after P-FUEL)

FUEL and YOU share `src/ui/screens/body/BodyScreen.tsx`, so this pass follows P-FUEL.

| ID | Fix | Size |
|---|---|---|
| Y1 | One Settings row, one Backup and one search; area buttons don't repeat the groups under them | M |
| Y2 | Back up my data styled as a secondary button | S |
| Y3 | The weight screen titled WEIGHT, not PROGRESS (a heading, not a renamed view) | S |
| Y4 | Targets near the top of Settings (it stays in YOU › Settings, his option A) | S |
| Y7 | Health card icons in line | S |
| Y8 | Bodyweight sheet: one title, one close, last weight filled in with 0.1 steps | S |
| Y9 | Weight view in plain words: "Last 4 weeks", "days with meals logged" | S |

Y5 (eleven overlapping views into three or four) and Y6 (the cave's sub-tabs) move screens, so they stay with
Design 1 item 15.

## TODAY (P-TODAY, Claude Code, after P-YOU; PROTECTED)

| ID | Fix | Size |
|---|---|---|
| T2 | One true line about the shift; with no saved schedule, "Set your shifts" | S |
| T3 | The week strip hides until there is data | S |
| T4 | Check-in asked once, not in three places | S |
| T5 | Empty cards hide (Tonight's energy, a next-action card with no action) | S |
| T6 | On shift: the hero, quick logs and next action, the rest behind More today | M |
| A7 | One red button on first open | S |
| D1 | Delta's sheet: dark option cards with spacing | S |

T1 (COMMS, Work run, Recover, Situation) waits for his picks and Design 1 slice E. D2 is Alfred becoming Delta,
slice E.

## +LOG (P-LOG, Claude Code, after P-TODAY)

| ID | Fix | Size |
|---|---|---|
| L1 | Rows ordered by use (Meal, Water, Weight, Workout first); the shot row shows once turned on | S |
| L2 | The new meal form's Log pinned to the bottom of the sheet as its red main action | S |
| L3 | "Save for next time" ticked by default, unless L18 already did it | S |
| L5 | The Talk button in line with search | S |

## Not in any pass: Gavin's call first

- **W1, skip "What kind of day?" when the schedule knows the day** (audit rank 5, 3 taps before TODAY). It changes when
  GRAYSON asks him to confirm the day ("BEYOND doesn't guess"), so it's Protected, and it touches `src/app/App.tsx`,
  which L18a's PR also changes. Moving the voice picker to Settings comes with it.
- **A3, one day label everywhere on night shift** (TODAY says Sun 13, FUEL says Sat 12). It's the lived-day model.
- **A5, 24-hour times everywhere.** His pick.
- **A1 and A4, the app's name and one header pattern.** The header keeps BEYOND (his call, 2026-12-12); the rest of
  Design 1's 20b pick is his to revisit.
- **A9, the Delta mark on the ask button.** Design 1 slice B.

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
