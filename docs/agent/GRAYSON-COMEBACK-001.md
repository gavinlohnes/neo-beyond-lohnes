# GRAYSON-COMEBACK-001 — "Back after 4 days": pick up from today, with no red zeros and an honest burn estimate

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
- **Keep clear of TRAIN:** Codex owns TRAIN. Touch nothing under `src/ui/screens/train/`, `src/domain/workout/`,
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
