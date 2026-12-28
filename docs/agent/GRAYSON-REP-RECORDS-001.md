# GRAYSON-REP-RECORDS-001: his best weight at each rep count, on a lift's history

- **Authorization:** Gavin, 2026-12-25 07:12Z, main chat, answering the TRAIN audit's two display-only picks (weekly
  sets per muscle, then rep records): **"Build both"**. Feature lanes row 11, item 7 is the audit
  (`/mnt/project-files/grayson/train-audit-2026-12-25.md`, pick 2).
- **Lane:** this brief is docs only. **The build is FEATURE:** it is read only, adds no command, event, table, Dexie
  version or stored preference, and adds no new PR tag or alert. F1 self-merges after green CI and a fresh exact-head
  PASS.
- **Starting commit:** latest `origin/master`. Written against the master after #942. Re-fetch before starting.
- **Builder:** F1. Branch `claude/grayson-rep-records-001`. **Reviewer:** a fresh-context reviewer, exact head.
- **Files:**
  - TRAIN's own: `ui/screens/train/LiftHistory.tsx`, a new query in `application/trainHistoryQueries.ts`, and tests.
  - New CSS at the end of `global.css` under a TRAIN comment, only if needed.
  - Nothing in TODAY, FUEL, YOU, MORE or +LOG.

## 1. What he has today (checked in code)

- RECORDS keeps three kinds of record per lift (`engine/personalRecords.ts`): HEAVIEST, REPS (more reps at the same or
  a heavier weight) and TIME.
- A lift's history (`LiftHistory`, opened from RECORDS or HISTORY in a workout) shows the chart (TOP SET or EST. MAX),
  his best estimated max ever, the recent estimate and the last three sessions.
- On a machine stack he can't see his best at 10 reps when his heaviest ever was at 6.

## 2. Recommended defaults

1. **Where:** under RECENT SESSIONS on a lift's history, a fold reads **"Best at each rep count · N"**. N is how many
   rep counts he has logged from 1 to 15. Closed by default.
2. **One line per rep count he has logged:** each line gives the heaviest weight he lifted for **that many reps or
   more**, and the date of that set. For example: "8 reps: 145 lb (Dec 20)". A set of 145 × 10 also counts at 8 reps,
   because it beats them. Rows are shown only for rep counts he logged exactly, smallest first, from 1 to 15.
3. **Same sets as RECORDS:** counted sets only. That means `countsTowardBest`, not undone, no `substitutedName`, no
   `durationSec`, and reps from 1 to 15, over finished (COMPLETED or PARTIAL) sessions. When two sets tie, the later
   one wins.
4. **Words, not a table:** each row is one sentence, so it reads on a phone and to a screen reader.
5. **Nothing else moves:** RECORDS' cards, the record rules, the PR tag and the chart stay as they are. Timed lifts
   have no fold.

## 3. Acceptance

- Unit tests:
  - "that many reps or more", so 145 × 10 fills 8 when 8 was logged lower;
  - rows only for logged rep counts from 1 to 15, and a 20-rep set adds no row;
  - warm-up, drop, skipped, substitute, undone and unfinished sets are left out;
  - the later set wins a tie.
- A browser test at 360 px:
  - RECORDS › a lift shows the fold with its count; opened, the rows read correctly;
  - nothing is clipped, and axe is clean.
- 360 px screenshot with synthetic data.
- Phone check, three taps: TRAIN › RECORDS › a lift card › "Best at each rep count".

## 4. Out of scope

New record kinds or PR tags, volume records, and the rep-count table in RECORDS' list itself.

## 5. Leverage gate

**REUSE:** `LiftHistory`, the counted-set rule and `getEffectiveWorkoutSessions`.
**NEW:** one query and one fold. Active PR: pending.
