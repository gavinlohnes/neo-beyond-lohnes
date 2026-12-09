# GRAYSON-COMEBACK-001 — "Back after 4 days": pick up from today, with no red zeros and an honest burn estimate; and plan a rough week

**Two parts, two rows.** Part A (this section through "Risks") is row **L5**, unchanged. **Part B, "Plan a rough
week"** (at the end of this file), was added on 2026-12-02 and is row **L12**, built earlier, during the training block.
Each part is its own PR.

- **Authorization:** Gavin, 2026-11-29 21:57 CT, answering "since the comeback gap lands inside your block, I'd move
  bet 3 into 1.1 instead of waiting for Design 1. Want that?": **"Move it to 1.1"**. Bet 3 of the GRAYSON Moonshot plan;
  it came from the Round 5 research triage (`ROUND-5-MOONSHOT-triage.md` in the project's research folder, rows A7 and 3:
  Grok's "zero-guilt return path", the one gap in its five build-first ideas). His standing rule: **"I should be able to
  edit and tweak or correct everything in this app."** Merging this brief approves the defaults below.
- **Lane: PROTECTED** (a TODAY change, and a new field in the TODAY quiet-line settings that the backup carries). No new
  table, no Dexie version, no new event type, no Engine change: it writes only the existing `FOOD_DAY_PARTIAL_SET`
  through the existing commands. Independent exact-head review, green CI; Gavin merges.
- **Starting commit:** `origin/master` `66056a3` or later. Re-fetch before starting.
- **Builder:** Claude Code, Delta-track chat ("Project Grayson codex notes"). Branch `claude/grayson-comeback-001`.
  **Reviewer:** a fresh-context reviewer.
- **Order:** **L5** in [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md), after L4b merges. One TODAY PR open at a time.
- **Keep clear of TRAIN (Part A only):** Part A keeps clear of TRAIN. Part B is a TRAIN change built by the TRAIN
  builder; see its own header. For Part A: touch nothing under `src/ui/screens/train/`, `src/domain/workout/`,
  `src/application/trainQueries.ts` or `src/application/trainHistoryQueries.ts`.

## Objective and benefit
People quit when coming back feels like starting over (Round 5, Part A). GRAYSON already avoids most of that: no
streaks, a day with nothing logged is missing and never zero in the burn estimate (`engine/expenditure.ts`), and TRAIN
eases his weights back about 10% after a layoff (`engine/progression.ts` RE_ENTRY). Two things are still missing:

1. Nothing on TODAY says "you've been away, carry on from here". After a bad run of nights, a sick week or a trip, TODAY
   just picks up as if nothing happened, and the first thing he sees can be a thin day's numbers.
2. A day in the gap with only a snack or two logged still counts as a full day of eating in the 28-day burn estimate,
   unless he finds the monthly review's "days that look short" row (`ShortDaysRow.tsx`) and marks it. That pulls the
   burn estimate, and so the weekly calorie proposal, low.

After this, the first time he opens TODAY after three or more quiet lived days, one quiet line says
**"Back after 4 days. Pick up from today."** If any of those days have a little logged, the same line offers one tap
to mark them not fully logged, with UNDO. Then it's gone for that return.

**Benchmark:** MacroFactor's long-time users praise "no guilt on imperfect days" (Round 5, Part B). What we copy: a
return costs nothing and the numbers stay honest. What we don't: any count of what wasn't done.

## Recommended defaults (approved when Gavin merges this brief)
1. **A quiet lived day** (16:30 to 16:30, DST-safe, as every lived-day count in the app) is one that has either no day
   record at all, or a day record with no workout and logged calories under half his usual day. His usual day is the
   median logged calories of his finished days with food logged in the 28 lived days before the gap, the same rule as
   the monthly review's short days (`shortFoodDays`, `SHORT_DAY_SHARE` in `engine/monthlyReview.ts`): reuse it, don't
   copy it. With fewer than 7 such days, only days with nothing logged count as quiet.
2. **A return** is today's lived day when the run of quiet lived days just before it is at least **3** (his to change,
   2 to 7) and he logged something on a day before that run. A brand-new install, or no earlier logged day, shows
   nothing.
3. **The line:** a new quiet line, `COMEBACK`, first in the default order, inside the existing quiet-line budget
   (`attentionPolicy.ts` `deriveQuietLines`). Words:
   - Headline: "Back after N days. Pick up from today."
   - When some quiet days have a little logged and he hasn't answered them before (`getAnsweredDayIds`): "2 of those
     days have a little logged. Mark them not fully logged, so the burn estimate leaves them out?" Buttons **MARK THEM**
     and **KEEP THEM**.
   - Otherwise: "Days with nothing logged already stay out of the burn estimate." Button **GOT IT**.
   - After MARK THEM: "2 days marked not fully logged. The burn estimate leaves them out." with **UNDO**, as
     `ShortDaysRow` does.
4. **MARK THEM** writes his answer for every offered day in one write through `answerShortDays` (`foodDayMark.ts`),
   so the monthly review doesn't ask about them again. KEEP THEM records "kept as logged" the same way. UNDO unmarks
   what MARK THEM marked.
5. **Once per return:** any answer, GOT IT, or the lived day ending hides the line for that return. It's kept on this
   phone with the other quiet-line state, keyed to the first day of the gap, so a new gap later shows a new line.
6. **Never:** "missed", "streak", "behind", "get back on track", an exclamation mark, red, or a count of meals,
   workouts or check-ins that weren't logged. No phone alert: it shows only when he opens TODAY.

## Everything is his to change
In MORE · Settings · TODAY (`TodayQuietSettings.tsx`): the line's switch and place in the order like every quiet line,
plus **"Back after"** with choices 2, 3, 4, 5 or 7 days (default 3). Saved at once, carried by the backup with the
other TODAY quiet-line settings. Any day it marks he can unmark later on that day's food page (`NotFullyLoggedRow.tsx`)
or in the monthly review.

## Design principles check (Vision, Nov 24)
- **Calm, not nagging:** one quiet line, inside the budget, once per return, no alert, no guilt.
- **Fix, don't ask:** one tap with UNDO. **Always says why:** the line says what the marking does to the burn estimate.
- **Yours to change:** switch, order and threshold in settings; every mark undoable.

## Scope
- `src/engine/comeback.ts` (new, pure): the quiet-day rule and the return, from day summaries, answered days and now.
- `src/engine/monthlyReview.ts`: export the usual-day median so both use one rule (no behaviour change there). If L6a (GRAYSON-PLATEAU-001) has
  already exported it, reuse that export.
- `src/application/comebackQueries.ts` (new): reads `getDaySummaries` and `getAnsweredDayIds`.
- `src/ui/screens/today/ComebackLine.tsx` (new) + css; `TodayScreen.tsx` wiring; `attentionPolicy.ts` (`COMEBACK`
  id, first in `QUIET_LINE_DEFAULT_ORDER`); `todayQuietStore.ts` (the days setting and per-return state);
  `TodayQuietSettings.tsx` (label and the days choice).
- Tests: 3 quiet days shows "Back after 3 days"; 2 shows nothing at the default; his setting of 2 and of 7; a day with a
  workout ends the run; a day at or above half his usual ends it; fewer than 7 usual days counts only empty days and
  offers nothing; already-answered days aren't offered; MARK THEM writes one mark per offered day atomically and UNDO
  unmarks them; KEEP THEM records the answers; the line stays gone for that return and comes back for a new one; lived
  days counted across a DST change; no install history shows nothing; the copy holds none of the words under "Never";
  the quiet-line budget and his saved order still hold (`normalizeQuietOrder` places the new id first); the backup
  round-trips the days setting; 320 px and axe on TODAY with the line showing in both forms.

## Excluded
Anything in TRAIN (it already eases back after a layoff). A phone alert. Delta writing a welcome message. Marking days
without his tap. Changing the burn estimate's rules. Filling in what he ate during the gap.

## Acceptance
- A browser test with seeded data shows the line in both forms at 360 px.
- Phone check: in MORE · Settings · TODAY, set "Back after" to 2, then after the next two lived days with nothing
  logged, open TODAY: the line says "Back after 2 days. Pick up from today." Set it back to 3.

## Decision record
- A quiet line, not a card: it's information, and it has to fit the calm-TODAY budget.
- Reuse the monthly review's short-day rule, so "a little logged" means the same thing everywhere.
- Days with nothing logged need no mark: the burn estimate already leaves them out.

## Stop and ask Gavin if
- The quiet-line budget would hide the line behind "N MORE" on most returns at his current settings.
- Marking days from TODAY can't reuse `answerShortDays` without changing the monthly review.

## Risks
- **A false "away":** a day off where he truly ate little and logged it all could read as quiet. The line only offers;
  KEEP THEM records that the day was fully logged, and it isn't offered again.
- **TODAY churn:** one TODAY PR open at a time; the line lives inside the existing quiet-line system.

---

# Part B — plan a rough week (row L12)

- **Authorization:** Gavin, 2026-12-02 21:48 CT, asked which of the weekly scout's four training ideas to brief:
  **"All four"**. This is idea 1, "Plan a rough week (Runna): pick the reason, the days and how you come back, and keep
  your lifts through it", which the scout found partly planned here. His standing rules: **"I should be able to edit
  and tweak or correct everything in this app"**; no scores, streaks or guilt; Delta never acts without his yes.
  Merging this amendment approves the defaults below. Part A's defaults are unchanged.
- **Lane: PROTECTED** (a new event pair, what TRAIN plans for the days it covers, and L6a's strength guardrail
  skipping those days). No new table and no Dexie version: the events go in the existing event log and the backup
  carries them. No TODAY component change. Independent exact-head review, green CI; Gavin merges.
- **Starting commit:** `origin/master` with L6a (GRAYSON-PLATEAU-001 Part 1) and L9c merged. Re-fetch before starting.
- **Builder:** Claude Code, "Project GRAYSON TRAIN builder". Branch `claude/grayson-rough-week-001`.
  **Reviewer:** a fresh-context reviewer.
- **Order:** **L12** in [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md) ("Training block additions"), after L9c and
  before L8. L8 keeps its Dec 28 deadline: if L12 hasn't started by Dec 18, L8 goes first.

## Objective and benefit
His block runs Dec 7 to Jan 3 across a Christmas shift week. A cold, a sore shoulder, a run of overtime or a trip will
land in it. Today TRAIN just keeps offering the full workout, and the only easing is the automatic one after 14 days
away (`engine/progression.ts` `RE_ENTRY_DAYS`). Part A only helps afterwards, on TODAY.

After this, **ROUGH WEEK** in TRAIN's Options takes four taps: why, which days, how to keep his lifts, and how to come
back. TRAIN then plans those days to match (short forms, home forms, rest, or the sore area left out), says so in one
line, and picks up on the day he chose. Nothing about it is a failure: it's a plan.

**Evidence for "keep your lifts":** a narrative review found strength and muscle size can be kept for up to 32 weeks
with as little as one session a week and one set per exercise, as long as the load stays heavy: "exercise intensity
seems to be the key variable for maintaining physical performance over time" (Spiering, Mujika, Sharp and Foulis,
*J Strength Cond Res* 2021; [PubMed 33629972](https://pubmed.ncbi.nlm.nih.gov/33629972), abstract read 2026-12-03).
So a rough week cuts sets and sessions, never the weight on the sets he does.

**Benchmark (Runna's "not feeling 100%" tool, read by the weekly scout 2026-12-02,
[Tom's Guide](https://www.tomsguide.com/wellness/fitness/im-deep-into-marathon-training-fighting-the-flu-and-runnas-new-not-feeling-100-percent-tool-couldnt-be-more-timely)):**
tell the app why, and the plan adjusts around it. **What we copy:** reason, days, an adjusted plan. **What we add:**
lifts kept through it, his shift rota, his home forms, and how he comes back. **What we keep out:** Runna's adherence
rating and any count of what he didn't do.

## Reuse / own / build from scratch
- **REUSE:** REDUCED short forms (`domain/workout/types.ts`, `getReducedExercises`); home twins and home forms
  (HOME-STRETCH-001, `homeTwinSourceTemplateId`); the body map's muscle groups (TRAIN-BODYMAP-001) and
  `exerciseLibrary.ts` `muscleGroup`; RE_ENTRY's load easing (`engine/progression.ts`); the block (`trainingBlock.ts`,
  BLOCK-CYCLE-001); the X7 Options button; Delta's proposal cards (ALFRED-ACT) for the optional offer.
- **OWN:** the rough-week record, what it does to each covered day's plan, and the come-back choice.
- **BUILD FROM SCRATCH:** only the four-step sheet and the event pair; nothing existing records a planned disruption.

## Recommended defaults (approved when Gavin merges this amendment)
1. **Where:** **ROUGH WEEK** in TRAIN's Options on the start screen. One sheet, four rows, each one tap, with sensible
   picks already set so he can just tap **SAVE**.
2. **Why:** **SICK** · **SORE OR HURT** · **SLAMMED** (overtime, extra shifts) · **AWAY** · **JUST ROUGH**. For SORE OR
   HURT, one more tap picks the area on the body map (one or more muscle groups).
3. **Which days:** starts today. Chips **3 DAYS** · **5 DAYS** · **A WEEK** · **PICK DATES** (up to 14 days, lived
   days 16:30 to 16:30). Defaults by reason: sick 5, sore 7, slammed 7, away by dates, rough 5.
4. **Keep my lifts** (default per reason, his to change on the sheet):
   - **REST:** no workouts planned; TRAIN shows the rough week and when it ends. Default for SICK.
   - **SHORT:** REDUCED forms (the routine's first two exercises at full weight), up to 2 sessions in the period.
     Default for SLAMMED and JUST ROUGH.
   - **HOME:** home twins and home forms. Default for AWAY.
   - **AROUND IT:** full workouts with exercises for the sore area left out, the rest at full weight. Default for SORE
     OR HURT.
   Each planned workout keeps its normal weights. The line under it says why: "Short form: two main lifts, same weight.
   That's enough to keep strength for a week."
5. **How I come back** (the first session after the end date):
   - **PICK UP WHERE I WAS** (default for SLAMMED, AWAY, JUST ROUGH).
   - **EASE BACK:** the first session back uses RE_ENTRY's lighter loads even under 14 days (default for SICK; for
     SORE OR HURT, only the sore area's exercises ease back).
   - **REPEAT LAST WEEK:** the last full week's plan again, then on.
6. **The block:** a row **PUSH THE BLOCK END BACK** (off by default) moves the block's end and review date by the
   rough week's length. Off means the block ends as planned, and the block review shows those days as a rough week.
7. **While it runs:** TRAIN's start screen shows one plain line, "Rough week (sick) until Thu. Rest, then ease back.",
   with **CHANGE** and **END IT NOW**. TODAY's existing workout line follows what TRAIN plans, with no new TODAY
   component. If that needs a TODAY or Engine change, stop and ask.
8. **What other features do with it:**
   - L6a's strength guardrail ignores sessions inside a rough week (a lift dipping while sick isn't a cut signal).
   - L8's block review shows the days as a rough week and compares lifts from full weeks only (it already reads to the
     last full week).
   - Part A (L5), when it's built, reads it: a gap covered by a rough week says "Rough week done. Pick up from today."
     and still offers MARK THEM for days with a little logged.
   - L6b, when built, doesn't count a rough week as a stalled week.
   - Delta reads it (so it doesn't push training) and, when he tells Delta he's sick, sore or slammed, may offer the
     same sheet as a card already filled in from what he said. Nothing is saved until he taps SAVE.
9. **Never:** "missed", "behind", "streak", "back on track", red, an exclamation mark, or a count of skipped workouts.
   Calories and FUEL targets don't change. No phone alert.

## Everything is his to change
Every row on the sheet; **CHANGE** and **END IT NOW** while it runs; **UNDO** after SAVE, after a change and after END
IT NOW; a past rough week can be edited or removed from TRAIN history with UNDO. Events: `ROUGH_WEEK_SET` (the whole
plan, each save a full snapshot) and `ROUGH_WEEK_ENDED`, voidable like other TRAIN events, carried by the backup.

## Design principles check (Vision, Nov 24)
- **One tap for the usual:** sensible picks per reason, so SAVE is often the only tap after WHY.
- **Calm, not nagging:** one line while it runs, no alert, no guilt. **Always says why:** the line names the reason
  and what keeps his lifts. **Never acts without his yes:** Delta only offers the sheet.

## Scope
- `domain/workout/roughWeek.ts` (new, pure): the record, which days it covers, and what each covered day plans.
- `application/roughWeekCommands.ts`, `roughWeekQueries.ts` (new); the plan read in `trainQueries.ts` and the start
  screen; the guardrail skip in L6a's code; persistence validation and the backup for the two events; History.
- UI: the sheet and the start-screen line in `src/ui/screens/train/` (+ css); the Options entry.
- Delta: the optional card through the existing proposal path, behind his SAVE.
- Tests: each reason's defaults; each keep-my-lifts choice plans the right forms at full weight; AROUND IT leaves out
  the sore area's exercises only; the days cover lived days across a DST change; EASE BACK applies RE_ENTRY loads under
  14 days and only to the sore area for SORE; REPEAT LAST WEEK; PUSH THE BLOCK END BACK moves end and review and UNDO
  puts them back; END IT NOW and UNDO; the guardrail skips covered sessions; the backup round-trips both events; a
  Delta card saves nothing without SAVE; copy holds none of the words under "Never"; 320 px and axe on the sheet and
  the start screen with the line showing.

## Excluded
Calorie or FUEL changes. Medical advice about when to train while sick (the sheet only plans what he picks). Running
plan changes (it waits; the run plan picks up where he left it). Part A's TODAY line. A phone alert.

## Acceptance
- Phone check: TRAIN · Options · ROUGH WEEK. Pick SLAMMED, A WEEK, keep SHORT, PICK UP WHERE I WAS, SAVE. The start
  screen says "Rough week (slammed) until ..." and the next workout is the short form at your normal weights. END IT
  NOW, then UNDO.

## Decision record
- Cut sets and sessions, never the load, because heavy sets are what keep strength (Spiering et al., 2021).
- The block end stays put unless he moves it, so his Jan 2 review date doesn't drift on its own.
- Part B joins this brief because it's the same idea from the other side: plan the gap ahead, then come back calmly.

## Stop and ask Gavin if
- Planning the covered days needs an Engine or TODAY component change.
- A rough week would overlap a standards test date he has set.

## Risks
- **Plans that don't fit his rota:** covered days use the same work/off rotation as the rest of TRAIN; tested.
- **A rough week forgotten on:** it ends on its own at the end date; nothing carries past it.

## Build notes (Claude Code, 2026-12-09)
- **TODAY (Gavin, 2026-12-09):** asked whether TODAY's existing workout row may follow the rough week, he answered
  **"Yes, small change (Recommended)"**. TODAY's row now reads "Rough week: rest today" on a rest day and shows the short
  or home form otherwise, the same way the lighter-last-night change does. No new TODAY component, no Engine rule change
  (`engine/blockReview.ts` gains the "ROUGH" line kind as a type only).
- **TODAY's day-off row:** on a rough week's rest day, the existing day-off row says "Rough week: rest today. A stays
  next." with START EMPTY, instead of asking whether to train.
- **Standards tests:** a standards test is recorded when he does it and has no planned date, so a rough week can't
  overlap one. Nothing to ask.
- **REPEAT LAST WEEK:** from the come-back day, workouts follow the routine order of the 7 days before the rough week began.
- **EASE BACK:** the first session after the week uses the existing re-entry step (about 90% of the last weight); the
  suggestion says "Easing back after your rough week", not "14 days away". After SORE OR HURT only the sore area eases.
- **Older builds:** a block's new `pushed` field is optional; an older build reading a newer backup drops it and the block
  end is where it was before the push.
