# GRAYSON-TRAIN-LAYOUT-001 — TRAIN that looks and works like a professionally designed app

- **Authorization:** Gavin, 2026-11-28, 20:58 CT: TRAIN "feels messy and overly complicated. Not like a professionally
  designed experience." Asked whether to pull the TRAIN piece of the Nov 27 design talk ahead of 1.1, he answered at
  21:01 CT: **"Ya, I think you should guide tonights work flow."** The layout below is the TRAIN part of the design he
  already chose in the Nov 27 design talk (Rounds 1 to 5). **Merging this brief approves the defaults below.** His
  standing rule: **"I should be able to edit and tweak or correct everything in this app."**
- **Lane: FEATURE** (presentation and navigation inside TRAIN only). No stored data, event, table, Dexie version,
  Engine, recommendation, Garmin or Health Bridge change; the four tabs and their labels stay exactly as they are
  (NAV-001 untouched); no new colour token (BRAND-MARK-003 untouched). As in Launch 1.0, Gavin merges, after green CI
  and a fresh-context reviewer's exact-head PASS posted on the PR. **If `npm run check:risk -- <start-sha>` flags a
  Protected path, or the build seems to need a new token, a new event or a stored setting, stop and ask Gavin.**
- **Starting commit:** latest `origin/master` **after X5 step 2 (#765) merges**. #765 changes `RunningSession.tsx`,
  `TrainProgress.tsx`, `TrainingHistory.tsx` and adds `GarminWorkouts.tsx`, all files this build moves. Re-fetch before
  starting. Brief written against `4eca6888`.
- **Builder:** Claude Code, TRAIN lane (the **"Project GRAYSON TRAIN builder"** chat). Branches
  `claude/grayson-train-layout-001-live` then `claude/grayson-train-layout-001-start`. **Reviewer:** a fresh-context
  reviewer (not the builder). **Builders take turns** (Gavin, Nov 27: "one at a time"): start only when Codex's X5 step 2
  PR is merged and no other builder is building.
- **Order:** row X6 in the Launch 1.0 table of [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md), after X5. Target: merged and
  phone-checked by Fri Dec 4, so his block starts Mon Dec 7 on the new TRAIN.

## Objective and benefit
TRAIN grew one good feature at a time (T1 to T7, X3, X4, runs, standards, blocks) and each one added a button to the
same page. The result is three long scrolls where the thing he came to do competes with everything else. After this,
TRAIN has three clean moments: **before** (pick A, B or C and press one red START), **during** (one exercise, full
screen, one red DONE SET), and **after** (one end card). Everything else he relies on is still there, one tap away, in
one consistent list.

## What clutters it today (master `4eca6888`, `TrainScreen.tsx` 2,587 lines; tour screenshots 03, 04, 09)
**Before a workout, top to bottom:** header; command bar (TRAIN // STRENGTH, date, day context, the purpose line
"Prepare your workout. You choose the session.", eating-window line); a four-button switcher WORKOUT · HISTORY ·
RECORDS · PROGRESS; check-in gate with QUICK CHECK-IN; the workout card (label, rest-day line, block line, light-week
line with NORMAL THIS WEEK, title, counts, WORKOUT B + CHANGE with template and variant chips, red START WORKOUT, the
sequence-review line, HOME choice, stretch routines, the exercise preview list, a 2×3 grid EDIT · ROUTINES · THIS WEEK ·
LIBRARY · EMPTY WORKOUT, PREVIEW CALIBRATION, DRAFT MY 3-DAY PLAN, "Why this suggestion"); three number panels (LAST
SESSION, THIS WEEK with sparkline, NEWEST RECORD); MY PROGRAMME (A → B → C, ACTIVATE, EDIT PROGRAMME and more);
TRAINING SUMMARY; PLANNED WORK; RUNNING (a second red, START RUN, and PLAN). About 30 controls and **up to three red
buttons** (START WORKOUT, START RUN, and ACTIVATE or USE THESE), against FIELD-AUTHORITY-001's one red.

**During a workout** (tour 04, about 2,600 px at 360 px): the same switcher; MY PROGRAMME again; TRAIN // LIVE bar with
GYM MODE; EXERCISES DONE and SETS LOGGED tiles; "Current exercise"; the exercise card (name, note, HOW TO, sets × reps,
LAST TIME, BEST, HISTORY, Delta's USE / KEEP / WHY, last set + UNDO, PR line, a "same as last time" box, WEIGHT − / +,
REPS − / +, red LOG, SKIP, SET DETAILS with two dropdowns, PAIN OR SOMETHING WRONG, "Progression and substitution");
RESTING with −15, +15, SKIP REST; the exercise chips; ADD EXERCISE; FINISH with COMPLETE, PARTIAL, STOP and the
lock-screen switch. The one-exercise full-screen view he picked in Round 3 **already exists as GYM MODE**
(`GymMode.tsx`), but it is opt-in, behind a button.

**After a workout:** WORKOUT COMPLETE, body areas, three readouts, volume, recap, PR list, WHAT DELTA NOTICED (a list),
Next up, "Next time" changes, KEEP CHANGES, SAVE AS ROUTINE, four feel tags, ASK ALFRED and DONE: about 12 blocks.

**Library** (tour 09, about 7,000 px at 332 px): an explainer paragraph, BY MUSCLE, MY EXERCISES, ADD EXERCISE, a
search, then three separate lists (my exercises, SEARCH REFERENCE LIST, OPEN EXERCISE SET), each row carrying two or
three buttons (NOTE, HOW TO, ADD or EDIT, HIDE).

## Recommended defaults (approved when Gavin merges this brief)

### 1. Before a workout: one decision, one red
First screen at 360 × 740, nothing else above the fold:
1. Header, then **one line**: date and day context (as now). The purpose line goes (the visually hidden YOUR TRAINING.
   heading stays). The eating-window line stays only while a window is active.
2. **A · B · C** as one segmented control, the next one in his sequence selected. Tapping another picks it (no CHANGE
   step). With no sequence set, it shows his routines in their saved order.
3. **Block line:** "Block week 2 of 4" (and "Light week: same weights, fewer sets. NORMAL THIS WEEK" when it's light).
4. The routine title and "6 exercises · 18 sets ›"; a tap unfolds the exercise list in place (REAL-DATA-001: looking
   never starts a session).
5. **Red START** (one tap). If the week says Rest, the same quiet line as today, START still works.
6. **"Or start:"** one row of small neutral buttons: **HOME · RUN · STRETCH · EMPTY**. Each starts in one tap, as HOME
   and START RUN do today, and none is red. HOME starts the home twin of the picked routine (X4's start path); RUN
   starts the next planned run (`RunningPanel`'s start path); STRETCH starts the routine that fits the hour, with the
   other stretch routines one tap deeper; EMPTY is today's EMPTY WORKOUT.
7. The check-in gate stays one quiet line with a neutral QUICK CHECK-IN, under START.

Below a hairline, **one list in one style** (label left, a short live detail on the right, chevron, 48 px rows), grouped
under three small labels. This replaces the switcher, the 2×3 grid, the number panels and the loose buttons:
- **PLAN:** Routines (edit, reorder, archive, reset; MY PROGRAMME's A → B → C, activation and day slots move inside it) ·
  This week · Variant and why (STANDARD / REDUCED / RECOVERY and "Why this suggestion") · Planned work · Draft my
  3-day plan · Preview calibration
- **LOOK BACK:** History (detail: last session, e.g. "B · Thu") · Records (detail: newest record) · Progress (detail:
  sets this week; blocks, standards and Garmin runs live inside, as #765 puts them)
- **LEARN:** Library

Everything in the list is two taps from anywhere (TRAIN, then the row), so NAV-001's "find anything in two taps" holds.
The TRAINING SUMMARY panel folds into History.

### 2. During a workout: Gym Mode is the workout
The live workout **opens as today's Gym Mode layout** (`GymMode.tsx`, built on, not rewritten), full screen, screen
kept awake as Gym Mode does now. The GYM MODE button and the long live page go; every control they had is below or one
tap away.
- **Top:** routine and "Exercise 2 of 6", a thin progress line, an exit to TRAIN's list (nothing lost, as Gym Mode's EXIT).
- **The exercise:** name; "Set 2 of 3 · 8–12 reps"; **"Last time 135 × 10"** in one line (BEST moves to the exercise sheet).
- **Delta's line**, only when it has one, as one sentence with **USE 140 / KEEP 135** (WHY in the sheet).
- **The set:** weight and reps as two big JetBrains Mono numbers with − / + on each side, **prefilled** from the existing
  suggestion (`suggestedDisplay`: last time and Delta's progression). Tap a number to type.
- **Red DONE SET** (one tap). On success: the existing `feedback("LIGHT")` buzz and `commit-pulse` flash. No sound.
- **Logged sets** of this exercise as small rows under the button ("1 · 135 × 14 ✓"); tap one to fix it (today's
  `SetFixSheet`), so fixing is one tap and routine logs stay quiet (Nov 24 rule: undo shows only after a fix or a removal).
- **Rest ring** after each set: a circle that empties, the time in the middle, −15 · +15 · SKIP under it, REST COMPLETE
  as today. The lock-screen switch sits under the ring.
- **Next peek** at the bottom: "Next: Seated row · 3 × 10". Swiping up on it, or tapping it, opens the **exercise list**:
  every exercise with sets done, tap to jump, ADD EXERCISE, and **FINISH** (COMPLETE and PARTIAL as hold buttons, STOP,
  the PARTIAL rotation note). The list must also open by a visible button for screen readers and one-handed use.
- **Exercise sheet** (one "⋯" tap): HOW TO, NOTE, HISTORY, BEST, SWAP, substitution and FIND BY MUSCLE, set type and
  "reps left" (SET DETAILS), SKIP SET, ADD DROP, warm-ups and plates (Gym Mode's own), WHY for Delta's line.
- **PAIN OR SOMETHING WRONG** stays visible as a quiet amber text button at the bottom of the screen (one tap, `--warning`).
- When the last set is logged, red moves from DONE SET to **COMPLETE** (hold), so there's still only one red.
- Recovery sessions and the stretch player keep their own views.

### 3. After: one end card
1. **"Workout B done · 52 min"** (or "saved, partial", neutral wording as now).
2. **What went up:** new records and next-time increases merged into one short list ("Lat pulldown: 140 next time",
   "Record: 135 × 14"). Nothing went up: "Same as last time. That counts." with no fake praise.
   First saved session of that routine and variant (nothing to compare with): "Nothing earlier to compare with yet. Next
   time compares with this one." (polish audit R3, 2026-12-13).
3. **One Delta line:** the first of WHAT DELTA NOTICED; the rest behind "More from Delta ›".
4. **Garmin:** when X5 has already matched a Garmin workout to this session, average heart rate and calories in one line,
   marked GARMIN. When it hasn't arrived yet, nothing (no placeholder); it shows on the workout in History once it does.
5. The questions that need him stay: KEEP CHANGES (only when something changed) and SAVE AS ROUTINE (one-offs only).
6. One quiet row of feel tags, then DONE (neutral) and ASK ALFRED. Sets, exercises, volume and the recap move behind
   "Details ›". No streaks, badges or confetti.

### 4. Library: one search, one row style
Search box first, BY MUSCLE chips under it, the explainer folded behind "?". **One result list** across his exercises,
the reference list and the open set, each row showing name and muscles with a small source tag (MINE, LIBRARY, OPEN).
Tapping a row opens one exercise sheet: HOW TO, NOTE, ADD TO ROUTINE, EDIT, HIDE. ADD EXERCISE and "Show hidden" stay.
The MORE entry opens the same screen.

### 5. The look (TRAIN only, from Rounds 1 and 4)
Black base; red only for the one main action on screen and the active tab; warnings amber (`--warning`); HUD treatment
(brackets, cut corners via `--chamfer`, mono numbers) in the live view, calmer before and after. Chakra Petch for text,
JetBrains Mono for numbers; TRAIN body text at least 16 px; live numbers at least 48 px. **Existing tokens only.** Every
tap target at least 48 × 48 px. Styles go in TRAIN's own CSS, not the global layers (Design 1 does those after 1.1).

## Everything is his to change
Nothing he has saved changes. His routines, sequence, block, notes, sets and settings are read and written exactly as
now; only where they appear moves. Each default above is a layout choice he can ask to change in one line. The
prefilled numbers are always his to overwrite before DONE SET, and every logged set stays fixable.

## Taps (checked in the PR against code paths, then on the phone)
| Job | Today | After |
|---|---:|---:|
| Start the next workout | 1 to 2 | 1 |
| Start a different routine | 3 (CHANGE, chip, START) | 2 |
| Log a set | 1 (long page) | 1 |
| Fix a logged set | 1 (FIX on the row) | 1 (tap the row) |
| Start a home workout or a run | 1 (scroll first) | 1 |
| Open records or history | 2 | 2 |
| Finish | scroll + hold | 2 (swipe up, hold) |

## Design principles check (Vision, Nov 24)
**Simple first:** one decision per moment. **Calm:** fewer blocks, one red. **Honest:** Delta's line and the prefill are
suggestions he can overwrite; Garmin numbers are marked GARMIN. **No streaks or scores.**

## Scope
- PR 1, `-live` (the gym floor first, the biggest change): `TrainScreen.tsx` live branch, `GymMode.tsx`, a small
  `RestRing.tsx`, the end card in `TrainScreen.tsx`, `trainLive.css`. Tests: DONE SET logs through `handleLogSet` in one
  tap; prefilled values match `suggestedDisplay`; a logged set row opens `SetFixSheet`; the list opens by swipe and by
  button and jumps; COMPLETE, PARTIAL and STOP still save as before; PAIN still stops; one `.btn-primary` on screen at a
  time; end card shows Garmin only when matched.
- PR 2, `-start`: the before-workout screen, the list, `TrainingProgrammePanel.tsx` moved inside Routines,
  `RunningSession.tsx` card replaced by the RUN start and its row, `ExerciseLibraryScreen.tsx` single list and sheet.
  Tests: A · B · C picks and START starts that routine in one tap; HOME, RUN, STRETCH, EMPTY each start in one tap with
  no red; every list row opens its view; existing TRAIN, Library, Running, Programme and MORE tests updated to the new
  paths, **none deleted**; NAV-001 path tests still pass.
- Both PRs: 320, 360 and 412 px screenshots committed under `docs/agent/screenshots/GRAYSON-TRAIN-LAYOUT-001/`; axe on
  each screen; `npm run check` green.

## Excluded
Tab names and the bottom bar (Design 1, after 1.1). Opening the app straight into TRAIN mid-workout (Design 1). Night
mode. New colours or tokens. Renaming Alfred. Any change to how sets, routines, blocks or runs are stored or suggested.
The rest alert with the phone locked (L2). TODAY, DATA and MORE, except MORE's library link landing on the new library.

## Stop and ask Gavin if
A control he uses can't fit the layout without a second red; something would need deleting rather than moving; the
risk check flags a Protected path; or the swipe-up list fights the browser's own pull gestures on his phone.

## Acceptance
- **Phone check (his phone, test data or a real workout, screenshots at 360 px):**
  1. TRAIN opens on A · B · C, the block week and one red START, with nothing else above the fold.
  2. Tap B, then START: the workout opens full screen on the first exercise with numbers already filled.
  3. DONE SET in one tap: it buzzes and flashes, the rest ring starts, the set shows as a row.
  4. Tap that row and fix the reps; the fix sticks.
  5. Swipe up: every exercise is there, jump to the last one, then hold COMPLETE.
  6. The end card shows time, what went up and one Delta line, and DONE returns to TRAIN.
  7. From TRAIN's list: open Routines, This week, History, Records, Progress and Library, and come back from each.
  8. HOME and RUN each start in one tap; nothing on the start screen is red except START.
- Screenshots for each step at 360 px in the PR, and the tap table above confirmed.

## Decision record
- Gym Mode becomes the workout because it is already the screen he chose in Round 3, so the logging path is reused.
- The switcher and the 2×3 grid become one grouped list because ten same-weight buttons read as clutter; the list keeps
  every view two taps away.
- Other starts stay one tap but lose red, keeping X4's one-tap home start and FIELD-AUTHORITY-001's one red.
- Amends TRAIN-HOME-001 (the command bar shrinks to one line) and GYM-001 (Gym Mode no longer opt-in). Neither is a
  Protected lock.
