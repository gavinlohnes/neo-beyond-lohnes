# GRAYSON-LIFT-PROGRESS-001: a lift's progress chart shows his estimated max too, with dates

- **Authorization:** Gavin, 2026-12-14, main chat: **"Let's focus strictly on improving, expanding and deepening the Train
  // work out capabilities."** Feature lanes row 11, item 3: **"PRs and a history chart"**. On 2026-12-24 at 20:56 CT
  he wrote **"Give TRAIN to F1"**.
- **Lane:** this brief is docs only. **The build is FEATURE:** it is read only, and it adds no command, event, table,
  Dexie version or stored preference. F1 self-merges it after green CI and a fresh exact-head PASS.
- **Starting commit:** latest `origin/master`. Written against `edeb16c` (after #935). Re-fetch before starting.
- **Builder:** F1, the TRAIN feature lane. Branch `claude/grayson-lift-progress-001`. **Reviewer:** a fresh-context
  reviewer, exact head, posted on the PR.
- **Files:**
  - TRAIN's own: `ui/screens/train/StrengthCurve.tsx` and its CSS.
  - A new `application/liftProgressQueries.ts`.
  - Tests.
  - `application/viewQueries.ts` is not edited, because REVIEW and WEEKLY read it.
  - The estimated max reuses `estimatedOneRepMax` from `engine/blockReview.ts` (Epley, 1 to 12 reps), imported and
    not edited. This is the same number the block review and REVIEW's strength answers show.
  - Nothing in TODAY, FUEL, YOU, MORE or +LOG.

## 1. What he has today (checked in code at `edeb16c`)

- TRAIN › RECORDS lists one card per lift, and a tap on a card opens that lift's chart. HISTORY on the current exercise
  during a workout opens the same chart (`StrengthCurve`), with his last three sessions under it.
- The chart has one line, the top weight in each finished session, with PR sessions marked. It is labelled only with
  its highest and lowest weight. No dates are shown and there is no estimated max. A heavier set for fewer reps and a
  lighter set for more reps look like a drop.
- LiftHistory shows an estimated max from the last three sessions only, not his best ever.

## 2. Recommended defaults

1. **Two views on one chart:** chips **TOP SET** (today's line, the default) and **EST. MAX**. EST. MAX plots each
   session's best estimated max from counted sets of 1 to 12 reps. Those are the same sets RECORDS counts: no warm-up,
   drop, skipped, substituted or undone sets. A session with no set in that range has no point. PR marks stay on both
   views.
2. **Dates:** the first and last session's dates sit under the chart's two ends, for example "Oct 6" and "Dec 20".
3. **His best:** one line under the summary reads "Best estimated max: 230 lb (185 × 8, Dec 20)". It is all-time, from
   counted sets, with the latest session winning a tie. It shows on both views.
4. **Words for screen readers:** the summary sentence follows the view, for example "Estimated max 205 lb (Oct 6) →
   230 lb (Dec 20) over 9 sessions · 3 PR sessions".
5. **Nothing else moves:** the RECORDS cards, the record rules, LiftHistory's recent sets and the finish summary stay
   as they are. The view isn't remembered, so each chart opens on TOP SET.
6. **Timed lifts** (planks) keep today's chart with no EST. MAX chip.

## 3. Acceptance

- Unit tests cover:
  - the estimated-max points use counted sets only, so a drop set or a 15-rep set adds nothing;
  - the best line;
  - a session with only 13+ reps has no EST. MAX point.
- A browser test at 360 px covers:
  - RECORDS › a card › EST. MAX shows the chart, both dates, the best line and the view's summary;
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
**NEW:** one query file and two chips. Active PR: pending.
