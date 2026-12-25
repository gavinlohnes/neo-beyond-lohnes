# GRAYSON-LIFT-PROGRESS-001: a lift's progress chart shows his estimated max too, with dates

- **Authorization:** Gavin, 2026-12-14, main chat: **"Let's focus strictly on improving, expanding and deepening the Train
  // work out capabilities."** Feature lanes row 11, item 3: **"PRs and a history chart"**. On 2026-12-24 at 20:56 CT
  he wrote **"Give TRAIN to F1"**.
- **Lane:** this brief is docs only. **The build is FEATURE:** it is read only, and it adds no command, event, table,
  Dexie version or stored preference. F1 self-merges it after green CI and a fresh exact-head PASS.
- **Starting commit:** latest `origin/master`. Written against `edeb16c` (after #935). Re-fetch before starting.
- **Builder:** F1, the TRAIN feature lane. Branch `claude/grayson-lift-progress-001`. **Reviewer:** a fresh-context
  reviewer, exact head, posted on the PR.
- **Files:** TRAIN's own per rule S3, plus the end of one shared stylesheet:
  - `ui/screens/train/StrengthCurve.tsx`, `ui/screens/train/LiftHistory.tsx` and `ui/screens/train/plates.ts`.
  - A new query in TRAIN's `application/trainHistoryQueries.ts`, over the same finished (COMPLETED or PARTIAL) sessions
    as `getStrengthCurve`, so its points line up with the PR marks and the recent estimate can never exceed the best.
  - New rules at the end of the shared `global.css`, under a TRAIN comment, per the shared-stylesheet rule.
  - Tests.
  - `application/viewQueries.ts` is not edited, because it isn't in TRAIN's files list and WEEKLY's `HeatGrid.tsx` reads it.
  - The estimated max reuses `estimatedOneRepMax` from `engine/blockReview.ts` (Epley, 1 to 12 reps, rounded),
    imported and not edited. It matches the block review and TRAIN's own copy in `plates.ts`, which LiftHistory uses.
    REVIEW's strength answers use another formula (`engine/strengthReview.ts`) and show only a percent change, so they
    aren't compared.
  - Nothing in TODAY, FUEL, YOU, MORE or +LOG.
- **Order in row 11:** item 2's build waits only on Gavin's yes to its engine exception (pick 3). This item shares no
  file with item 2, which edits `engine/progression.ts`, `application/trainQueries.ts`, the ⋯ sheet (`TrainScreen.tsx`,
  `GymMode.tsx`), F2's `engine/strengthGuardrail.ts` and `application/strengthGuardrailQueries.ts`, a new preference
  module in `application/`, `persistence/settingsTransfer.ts` and `docs/UX_DECISIONS.md`; so F1 builds it while item 2
  waits, and stops it if Gavin says item 2 goes first.

## 1. What he has today (checked in code at `edeb16c`)

- TRAIN › RECORDS lists one card per lift. A tap on a card opens `LiftHistory`, as does HISTORY on the current exercise
  during a workout. Both show the lift's chart (`StrengthCurve`), with his last three sessions under it.
- The chart has one line, the top weight in each finished session, with PR sessions marked. It is labelled only with
  its highest and lowest weight. No dates are shown and there is no estimated max. A heavier set for fewer reps and a
  lighter set for more reps look like a drop.
- LiftHistory shows "Estimated 1-rep max from recent sessions", from the last three sessions only and counting drop
  sets (`isWorkingSet`). That isn't his best ever.

## 2. Recommended defaults

1. **Two views on one chart:** chips **TOP SET** (today's line, the default) and **EST. MAX**. EST. MAX plots each
   session's best estimated max from counted sets of 1 to 12 reps. Those are the same sets RECORDS counts: no warm-up,
   drop, skipped, substituted or undone sets. A session with no set in that range has no point. PR marks stay on both
   views.
2. **Dates:** the first and last session's dates sit in a row under the chart, outside the SVG, for example "Oct 6" at
   the left and "Dec 20" at the right. The weight labels stay where they are inside the chart.
3. **His best:** one line under the summary reads "Best estimated max ever: 230 lb (185 × 8, Dec 20)". It is all-time,
   from counted sets, with the latest session winning a tie. It shows on both views, and is hidden when the lift has no
   estimated-max point.
   - **Next to LiftHistory's recent line:** that line stays and keeps its words ("from recent sessions"). Only its
     estimate moves to the counted-set rule: `getLiftRecentSessions` carries each set's `setKind`, and `bestEstimate` in
     `plates.ts` skips drop sets. The RECENT SESSIONS list and its three-session window don't change, so a drop set
     still shows there. The two lines then differ only by time span.
   - **Counted sets** means `countsTowardBest(set)`, not undone, no `substitutedName`, `reps` from 1 to 12, and no
     `durationSec`.
4. **Words for screen readers:** the summary sentence follows the view, for example "Estimated max 205 lb (Oct 6) →
   230 lb (Dec 20) over 9 sessions · 3 PR sessions".
5. **Nothing else moves:** the RECORDS cards, the record rules, LiftHistory's recent sets and the finish summary stay
   as they are. The view isn't remembered, so each chart opens on TOP SET.
6. **Timed lifts** (planks): their sets are logged with `reps: 0`, so they have no chart today and still have none. The
   EST. MAX chip shows only when at least two sessions have an estimated-max point.

## 3. Acceptance

- Unit tests cover:
  - the estimated-max points use counted sets only, so a drop set or a 15-rep set adds nothing;
  - the best line;
  - a session with only 13+ reps has no EST. MAX point;
  - LiftHistory's recent estimate no longer counts a drop set, while that drop set still shows in RECENT SESSIONS.
- A browser test at 360 px covers:
  - RECORDS › a card › EST. MAX shows the chart, both dates, the best line and the view's summary;
  - when the all-time best and the recent estimate differ, both lines read correctly;
  - TOP SET is unchanged;
  - nothing is clipped;
  - axe is clean.
- 360 px screenshots of both views.
- Phone check, three taps: TRAIN › RECORDS › a lift card › EST. MAX.

## 4. Out of scope

Time ranges, tapping a point for its session, volume and best-at-N-reps tables, and the plate and warm-up helper
(item 4) are left out. Each can follow in its own brief.

## 5. Leverage gate

**REUSE:** `StrengthCurve`, the counted-set rule (`countsTowardBest`), `estimatedOneRepMax` and the PR marks.
**NEW:** one query and two chips. Active PR: pending.
