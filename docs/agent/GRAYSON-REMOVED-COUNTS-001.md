# GRAYSON-REMOVED-COUNTS-001 — a removed workout stops counting on TODAY

- **Authorization:** Gavin, 2026-12-03 00:57 CT, in the planning project's chat. The L9b PR (#796) left two TODAY
  checks counting a removed workout and asked him whether they should stop. The plan answered: "a removed workout
  shouldn't count as done or as followed, since you removed it because it didn't happen", as a small separate fix
  after L9c. He answered:
  > "Yes, that all sounds good."

  His standing rule: **"I should be able to edit and tweak or correct everything in this app."** **Merging this brief
  approves the defaults below**, including the one he hasn't been asked about directly: a **moved** workout counts on
  its new lived day at its new times (section 3), the same way L9b already treats it everywhere else.
- **Lane:** **PROTECTED.** No Engine file changes, but `hasActivePlannedWork` is the sole source of the Engine's
  `hasPlannedWork` input (`commands.ts` `issueRecommendationForCheckIn`), and `getRecommendationHandoff` decides
  whether TODAY offers to hand an accepted recommendation on. That is recommendation authority. **Gavin merges.**
- **Starting commit:** brief written against `06b280c` (master after #796, L9b). Re-fetch `origin/master` and record
  the exact start SHA in the PR.
- **Builder:** the TRAIN builder ("Project GRAYSON TRAIN builder", Claude Code), right after L9c, branch
  `claude/grayson-removed-counts-001`. **Reviewer:** a fresh-context reviewer, never the builder. One builder at a time.
- **Order:** row **L9d** in [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md): after L9c, before L15. It waits on L9c
  because L9c's back-logged workouts write the same `WORKOUT_STARTED` and `WORKOUT_COMPLETED` events, so this fix
  covers a removed back-logged workout too, and the two builds don't edit the same files at once.

## Objective and benefit

He removes a workout because it didn't really happen: a test tap, a double start, a session logged on the wrong day.
Since L9b it's gone from history, PRs, progression, the Day Ledger and Delta's search. Two TODAY checks still read the
raw start and finish events, so today it still counts there:

1. **Planned work stays "done".** He said he'd train today, a removed workout still marks that plan as addressed, so
   the next check-in's recommendation and TRAIN's coach card treat today's plan as finished.
2. **An accepted recommendation stays "followed".** He accepted "train today", the removed workout still counts as
   starting it, so TODAY shows RECORDED instead of OPEN WORKOUT ON TRAIN.

After this, a removed workout counts in neither, and UNDO or PUT IT BACK brings the old counting back exactly. Nothing
he sees is redesigned: the same card and button simply come back when the workout they were waiting on is gone.

## What exists (verified on `06b280c`)

- **The shared check (L9b):** `src/domain/workout/sessionFixes.ts` `projectSessionFixes(events)` gives
  `removedSessionIds` and `moved` (each moved session's effective `beyondDayId`, `startedAt`, `endedAt`); a standing
  removal wins over a move. `effectiveSession` / `effectiveSessions` apply it. The application gateway is
  `src/application/effectiveSessions.ts`: `getSessionFixes()`, `getEffectiveWorkoutSessions()`,
  `getEffectiveSessionsOnDay(beyondDayId)` (includes workouts moved onto that day). It imports only `db` and `domain`,
  so `queries.ts` can import it with no cycle.
- **Check 1:** `src/application/queries.ts` `hasActivePlannedWork(beyondDayId)`. True when the latest
  `PLANNED_WORK_SET` says planned and no `WORKOUT_COMPLETED` or `WORKOUT_ABANDONED` on that day's events is later
  (`byTimeThenSeq`). Callers: `commands.ts` `issueRecommendationForCheckIn` (Engine input `hasPlannedWork`) and
  `coachCards.ts` `getCoachCards` (which template to suggest when nothing is planned in TRAIN).
- **Check 2:** `src/application/queries.ts` `getRecommendationHandoff(recommendation)`. For an ACCEPTED, still-latest
  recommendation it returns `WORKOUT`, `RECOVERY` or `SHIFT_DOWN` unless a matching start (`WORKOUT_STARTED` with
  sessionType STANDARD or REDUCED, or RECOVERY; or `SHIFT_DOWN_STARTED`) on that day is later than `issuedAt`; a
  same-instant tie that `seq` can't order fails closed (no hand-off). Caller: `ui/screens/today/todayRead.ts`, shown by
  `RecommendationCard.tsx` as OPEN WORKOUT ON TRAIN or OPEN RECOVERY ON TRAIN.
- **Both read events by `beyondDayId` only.** Every `WORKOUT_STARTED`, `WORKOUT_COMPLETED` and `WORKOUT_ABANDONED`
  payload carries `sessionId`, so each event can be tied to its session's fix.
- **Only finished workouts** (COMPLETED or PARTIAL) can be removed or moved (`workoutFixCommands.ts` `loadFinished`).
  A live or ABANDONED-status workout never has a fix, so its events always count as today.
- **A recommendation is issued only at check-in** (`submitCheckIn`, or a check-in correction). Removing a workout
  issues nothing: the stored recommendation stays as written; the next check-in reads the corrected planned-work
  state. TODAY's hand-off and TRAIN's coach card read live, so they change at once.

## The change (two functions, one shared rule)

### 1. One small helper beside the gateway
In `src/application/effectiveSessions.ts` (or a pure helper in `domain/workout/sessionFixes.ts` with a thin reader
here), one function both checks use, for example `workoutEventsAsCounted(beyondDayId, dayEvents)`:
- If there are no standing session fixes, return the day's events unchanged (fast path; identical to today).
- Drop every `WORKOUT_STARTED`, `WORKOUT_COMPLETED` and `WORKOUT_ABANDONED` whose `sessionId` is in
  `removedSessionIds`, or is moved **off** this lived day.
- For a session moved **onto** this lived day, add its start and finish at the effective `startedAt` and `endedAt`,
  with its stored `sessionType` and status. Order them by time; they carry no comparable `seq`.
- For a session moved **within** the same lived day, use its effective start and end in place of the stored ones.

Name it as the builder sees fit; the point is one rule, read from `getSessionFixes()`, not a second projection.

### 2. `hasActivePlannedWork`
Reads the counted workout endings instead of the raw ones. A removed workout no longer resolves the declaration; a
moved one resolves it on its new day if its effective end is after the declaration.

### 3. `getRecommendationHandoff`
Reads the counted workout starts instead of the raw ones. A removed workout no longer counts as having started the
accepted recommendation, so the hand-off comes back. `SHIFT_DOWN_STARTED` is untouched.

### Ties and moves
- Stored, unfixed events keep the existing `byTimeThenSeq` comparison exactly.
- A moved workout's effective time has no `seq`. Strictly later counts, strictly earlier doesn't, and an exact
  same-millisecond tie fails closed the way each function does now: for check 1 it **counts as resolving** (no planned
  work pushed back on him by a guess); for check 2 it **counts as started** (no hand-off).

## Edge cases (each one a test)

1. **Removal today.** Declared planned work, finished A, removed A: `hasActivePlannedWork` is true again; the coach
   card suggests a template again; an accepted EXECUTE_PLANNED_WORK shows OPEN WORKOUT ON TRAIN again.
2. **Removal then UNDO, and removal then PUT IT BACK later.** Both return every value to what it was before the
   removal, compared field by field.
3. **Removal on a past day.** The past day's checks change the same way, but nothing stored is rewritten: past
   recommendations, decisions, outcome ratings and the Day Ledger stay as they are. TODAY only shows the live day.
4. **Two workouts, one removed.** The other still resolves planned work and still counts as followed.
5. **A removed RECOVERY session.** An accepted RECOVER recommendation shows OPEN RECOVERY ON TRAIN again.
6. **Moved off today** (Tue's workout was really Wed's): Tue's planned work is no longer resolved by it; Wed's is.
7. **Moved onto today**, finished after the declaration: today's planned work is resolved and the accepted
   recommendation counts as followed. Finished before the declaration: neither.
8. **Moved within the same day**, earlier than the declaration: no longer resolves it.
9. **Moved, then removed:** removed wins. **Removed, then UNDO of the removal, with a standing move:** counts on the
   moved day, as L9b's projection says.
10. **A back-logged workout from L9c, then removed:** stops counting, like any other.
11. **No fixes at all:** both functions return exactly what they return on `06b280c` for the existing
    `plannedWork.test.ts` and `recommendationHandoff.test.ts` cases, unchanged.
12. **A live workout** (cannot be fixed) counts exactly as before.

## Excluded
- Any Engine file (`src/engine/**`), recommendation rule or priority, `evaluate.ts`.
- Re-issuing or rewriting a recommendation when a workout is removed; it changes at the next check-in, as today.
- Any TODAY or TRAIN visual change, new copy, count or badge.
- **Minimum Day** (`getMinimumDayStatus`): a removed RECOVERY session's minutes still tick MOVE and RECOVER/CONNECT.
  Found while writing this brief. Gavin, 2026-12-03 04:28 CT, asked whether to add it: **"Keep it to TODAY"**. Left
  as it is.
- `SHIFT_DOWN_STARTED`, outcome ratings, `getPriorOutcomeMemory`, `wasRecommendationMateriallyRepeated`.
- Any new event, command, Dexie version, table, backup-contract change, Health Bridge change or dependency. If the
  build seems to need one, stop and ask Gavin.

## Files
- **In scope:** `src/application/queries.ts` (the two functions only), `src/application/effectiveSessions.ts` (the
  helper), optionally `src/domain/workout/sessionFixes.ts` (a pure helper), and tests:
  `tests/integration/removedCounts001.test.ts` (new), plus `tests/integration/plannedWork.test.ts` and
  `tests/integration/recommendationHandoff.test.ts` only if a shared fixture needs it.
- **Off limits:** `src/engine/**`, `src/ui/**`, `src/persistence/**`, `src/domain/common/types.ts`,
  `workoutFixCommands.ts`, `commands.ts`, `coachCards.ts`, `android/**`, `package.json`,
  `test-fixtures/protected/**`.

## REUSE / OWN / BUILD FROM SCRATCH
- **REUSE:** L9b's `projectSessionFixes` / `getSessionFixes()` and its "removed wins over moved" rule; the
  `effectiveSessions.ts` gateway; `byTimeThenSeq`; the existing tests' day and recommendation fixtures;
  `workoutFixes001.test.ts`'s finished-workout setup and its UNDO checks.
- **OWN:** applying the projection to two event-based checks, and the tie rule for moved times.
- **BUILD FROM SCRATCH:** none.

## Acceptance
- The 12 edge cases above pass in UTC and America/Chicago.
- Existing `plannedWork.test.ts`, `recommendationHandoff.test.ts`, `todayRead.test.ts`, `workoutFixes001.test.ts`
  and the full Engine suite pass unchanged; `npx tsc -b` and `check:architecture` clean. `npm run verify` proportionate
  under DEV-FLOW-002.
- The PR lists the two functions changed and confirms no `src/engine/**` or `src/ui/**` diff.
- Fresh-context exact-head PASS, green CI. **Gavin merges.**
- **Phone check by Gavin (3 steps):** declare planned work and accept the train recommendation; finish a short
  workout; then in TRAIN → OPTIONS → History, REMOVE WORKOUT. TODAY shows OPEN WORKOUT ON TRAIN again. UNDO: it shows
  RECORDED again.
