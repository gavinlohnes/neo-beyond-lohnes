# GRAYSON-WEEKLY-SETS-001: working sets per muscle, this week and last, on TRAIN's "Last trained" panel

- **Authorization:** Gavin, 2026-12-14, main chat: **"Let's focus strictly on improving, expanding and deepening the Train
  // work out capabilities."** Feature lanes row 11 lists seven items; item 7 is **"an audit against Hevy, Strong and
  Fitbod."** This build is the audit's first recommendation (`/mnt/project-files/grayson/train-audit-2026-12-25.md`),
  which is the builder's research and not one of his seven items. **So the build waits for Gavin's pick** (he was
  asked on 2026-12-25 which of the audit's five comes first). Merging this brief approves nothing.
- **Lane:** this brief is docs only. **The build is FEATURE once Gavin picks it:** it is read only and changes no command, event, table,
  Dexie version or stored preference. It shows no target, score or colour, so it stays "true and calm"
  (APPS-PICKS-003 rule 3). After his pick, F1 self-merges it after green CI and a fresh exact-head PASS.
- **Starting commit:** latest `origin/master`. Written against `84bc7c3`. Re-fetch before starting.
- **Builder:** F1. Branch `claude/grayson-weekly-sets-001`. **Reviewer:** a fresh-context reviewer, exact head.
- **Files:** TRAIN's own:
  - `application/trainHomeQueries.ts` (beside `lastTrained`);
  - `application/trainHome.ts`, to export its `mondayOf` and `weekKey` week helpers unchanged;
  - `ui/screens/train/MuscleHistory.tsx` and `MuscleHistory.css`;
  - tests.

  `exerciseByMuscle.ts` (`groupForExercise`) is read, not
  edited. Nothing in TODAY, FUEL, YOU, MORE or +LOG.

## 1. What he has today (checked in code at `84bc7c3`)

- TRAIN's home, before a workout, shows **Last trained**, one cell per muscle group: Chest, Back, Shoulders, Arms, Core,
  Legs, Glutes and Full Body. Each cell gives days since that muscle's last working set (`lastTrained`), from each
  exercise's group (`groupForExercise`: his own exercise, the open library, then the library, with template ids
  mapped).
- TRAIN's week bar counts sessions and working sets for the whole week (`trainingWeeks`: Monday to Sunday by lived
  day, finished sessions only). Nothing shows sets per muscle, so during the cut he can't see whether a muscle's volume
  is holding.

## 2. Recommended defaults

1. **One more line in each cell:** under "3 days ago", each group reads its working sets this week and last week, for
   example **"9 sets · last week 12"**. A week with none reads in words, for example "9 sets · none last week" or "No
   sets yet · last week 12", never a bare 0. A group with none in either week reads "No sets this week or last" and
   keeps its "No log" or days line.
2. **Same counting as today's panel and week bar:**
   - Weeks run Monday to Sunday by lived day, so a 01:00 set after a Sunday night counts for Sunday (`trainHome.ts`).
   - Only finished (COMPLETED or PARTIAL) sessions count, and none that starts after now (the `start <= now` guard in
     `lastTrained`).
   - Each set counts in the week of its workout's start, as `trainingWeeks` does, not by the set's own time.
   - A working set is `isWorkingSet`: warm-ups and skipped sets are left out, while drop, failure and timed sets count.
   - Free-text substitutes are left out.
   - Each set counts once, for its exercise's group.
   - So the groups' totals never exceed the week bar's sets.
3. **The panel's footnote** grows by one clause: "Sets: working sets this week (Monday to Sunday) and last week."
4. **No targets, colours or arrows:** the numbers stand alone. A higher or lower number isn't graded.
5. **The 8 groups stay:** finer muscles (biceps versus triceps) need the open library's primary muscles mapped for
   every library exercise. That can follow in its own brief.

## 3. Acceptance

- Unit tests for the new count:
  - this week versus last week, with a 01:00 Monday set after a Sunday night counting for Sunday;
  - warm-up, skipped and substitute sets are left out, while drop and timed sets count;
  - an unfinished session is left out;
  - template ids count for their library group;
  - with no substitutes and every exercise in a group, the groups' totals equal the week bar's sets.
- A browser test at 360 px for TRAIN home before a workout:
  - the cells show the days line and the sets line;
  - a group with no sets reads the no-sets line;
  - nothing is clipped, and axe is clean.
- 360 px screenshots of the panel, with synthetic data.
- Phone check, one tap: TRAIN, then scroll to **Last trained**.

## 4. Out of scope

Finer muscles, weekly targets, a chart over weeks, and the block review's muscle split.

## 5. Leverage gate

**REUSE:** the "Last trained" panel, `groupForExercise`, the week rule in `trainHome.ts` and `getHistoryWithSets`.
**NEW:** one count beside `lastTrained` and one line per cell. Active PR: pending.
