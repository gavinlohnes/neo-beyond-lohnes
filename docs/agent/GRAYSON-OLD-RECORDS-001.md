# GRAYSON-OLD-RECORDS-001 — fix any past meal, and remove, re-time or back-log a whole workout

- **Authorization:** Gavin, 2026-11-30 02:09 CT, in the planning project's chat. The TRAIN and FUEL review found that
  meals from before yesterday can't be fixed, and that a whole workout can't be deleted, re-timed or logged after the
  fact. The plan proposed briefing the old-records fix as a new row, "because you said you should be able to correct
  everything". He answered:
  > "Do both"

  His standing rule: **"I should be able to edit and tweak or correct everything in this app."** **Merging this brief
  approves the defaults below.** This brief is the "E1b" second part that
  [GRAYSON-TRAIN-EDIT-001](GRAYSON-TRAIN-EDIT-001.md) set aside (whole-session removal, length and day move), plus the
  same reach for meals.
- **Lane:** three PRs ([DEV-FLOW-002](DEV-FLOW-002.md)).
  - **L9a, meals: FEATURE.** UI reach only: every fix it needs (`LOG_RETIMED`, the meal, water and protein
    correction chains, the `*_VOIDED` facts, `FOOD_DAY_PARTIAL_SET`) already works on any lived day. No new event,
    command, Engine or Dexie change. Builder may merge under the owner merge delegation (fresh-context exact-head PASS,
    green CI).
  - **L9b, remove and re-time a workout: PROTECTED.** New event types, one Engine edit (`dayLedger.ts`), and a change
    to what every workout reader sees. **Gavin merges.**
  - **L9c, log a workout after the fact and add an exercise to a past one: PROTECTED.** A new command that writes
    sessions and sets with past times. **Gavin merges.**
  - None of the three: a Dexie version, a new table, a backup-contract change (events and rows already travel with
    the backup), a Health Bridge change, or a new dependency. If a build seems to need one, stop and ask Gavin.
- **Starting commit:** brief written against `ad0f19d` (master after #784). Re-fetch `origin/master` before each PR and
  record the exact start SHA.
- **Builder:** L9a Delta-track ("Project Grayson codex notes"), like the other meal rows, branch
  `claude/grayson-old-records-001a`. L9b and L9c the TRAIN builder ("Project GRAYSON TRAIN builder"), branches
  `claude/grayson-old-records-001b` and `-001c`.
  **Reviewer:** a fresh-context reviewer, never the builder. One builder at a time (Gavin, Nov 27: "one at a time").
- **Order:** row **L9** in [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md), right after L6a and before L1. L9b after
  L9a; L9c after L9b. L1 (MEAL-LOOKUP slices B and C, held as #785) touches the same fix sheet for its rename, so it
  rebases on L9a.

## Objective and benefit

During the Dec 7 block he logs on nights, half-asleep, and only notices mistakes days later. After this:

1. **Any past meal, water or protein log can be fixed, moved or removed**, from DATA, on any lived day he has, with
   the same sheet and UNDO he uses for today.
2. **A meal can be added to any past lived day**, not only the last 7.
3. **A whole workout can be removed** (a test tap, a double start), **or its start, end and lived day changed**, with
   UNDO.
4. **A workout he did but didn't log can be logged after the fact**, from a routine or empty, and an exercise can be
   added to a past workout.
5. Every number downstream follows on its own: today's and past totals, the weight-trend burn estimate, the weekly
   calorie proposal, protein heads-up, PRs, progression, lift history, block review, sets per muscle. Nothing he
   didn't touch changes.

**Benchmark:** Hevy lets you edit a past workout's date, time and duration, delete it, and log a past workout;
MacroFactor lets you edit any day of the food log. We copy the reach, not their screens.

## What already exists (verified on `ad0f19d`)

- **Meals:** `application/logEntries.ts` (TIMELINE-EDIT-001) moves, corrects and removes any meal, water or protein
  entry of a lived day through `retimeLog`, `correctMealLog`, `correctWater`, `correctProtein` and the `*_VOIDED`
  facts. Each takes a `beyondDayId`; none checks the day is today. `ui/components/LogEntrySheet.tsx` is the sheet.
  **What blocks it today is only where the sheet can be opened:** today's food list in the MEAL sheet
  (`RecordSheets.tsx` `FoodDiaryHeader`) and DATA's current day. `ui/screens/body/HealthDayBrowser.tsx` already
  reaches any past day (7 day chips plus "Choose another day"), but shows it as "Past day · read-only": its
  "Recorded entries" list offers only INSPECT SOURCE. The MEAL sheet's DAY choice reaches back only 7 lived days.
- **Totals are derived on read.** No closed day stores totals, so a fix to an old meal flows to every reader. A saved
  weekly calorie proposal is a record of what was offered and stays as it was; the next one reads the fixed days.
  Delta's past weekly reviews are written text and stay as written.
- **Workouts:** `workoutSessions` rows hold `beyondDayId`, `startedAt`, `endedAt`, `status`, `sessionType`, and
  optional `programmeContext`. Set fixes are append-only events projected on read (`domain/workout/setFixes.ts`
  `projectSetFixes`, `trainFixCommands.ts`, `getUndoneSetIds()` in `trainQueries.ts`). `SET_ADDED` adds a set only to
  an exercise already in a finished session. **36 files** read `db.workoutSessions` directly (for example
  `trainHistoryQueries.ts`, `personalRecordQueries.ts`, `strengthReviewQueries.ts`, `trainingBlockState.ts`,
  `trainingProgrammeQueries.ts`, `dayLedgerQueries.ts`, `weeklyQueries.ts`, `garminTrainingQueries.ts`,
  `alfred/alfredSearch.ts`), so there is no single place a removal could take effect today.
- **A/B/C place is derived from history** (`trainingProgrammeQueries.ts` `deriveSequenceState`,
  `getSequenceNextTemplateId`). A removed, moved or back-logged workout would move it unless handled.
- **Garmin:** `externalWorkouts` are matched to GRAYSON sessions on read by time (`domain/health/workoutImport.ts`
  `matchGarminWorkouts`). Garmin records are never edited by GRAYSON except through his own `editExternalWorkout`.

## L9a — meals from any past day (FEATURE)

- **DATA → day browser:** keep the 7 day chips and "Choose another day" as they are. Replace "Past day · read-only"
  with a line that says past entries can be fixed.
- On any past day, each meal, water and protein row in "Recorded entries" gets **FIX** beside INSPECT SOURCE, which
  opens `LogEntrySheet` for that row's own `beyondDayId`: change
  the time (inside its lived day, as today), correct the amounts, remove, each with UNDO. A day marked "Not fully
  logged" shows its mark and keeps its one-tap toggle.
- **ADD A MEAL TO THIS DAY** opens the MEAL sheet with that lived day already chosen. The MEAL sheet's DAY choice
  accepts a day handed to it this way, outside its usual 7, with the same "earlier day has no now" rule.
- A small "edited" line on a fixed row, if GRAYSON-EDITED-MARK-001 has merged by then; otherwise none.
- **Off limits:** `nutritionCommands.ts`, `commands.ts`, `logEntries.ts` behaviour (UI calls only), the Engine,
  `persistence/**`, TRAIN files, `alfred/**` (Delta's `fix_entry` keeps its current and previous day).

## L9b — remove a workout, or change its time, length or day (PROTECTED)

### Model (append-only; no stored row is edited or deleted)
- **New events** in `src/domain/common/types.ts`, `USER`-sourced:
  - `WORKOUT_REMOVED` `{ commandId, sessionId }`, logged under the session's own `beyondDayId`.
  - `WORKOUT_RETIMED` `{ commandId, sessionId, before: { beyondDayId, startedAt, endedAt }, after: { beyondDayId,
    startedAt, endedAt } }`, logged under the **after** lived day. The sets' times shift by the same offset on read,
    keeping their order and spacing; a shorter length that would put sets outside the new window is refused with a
    plain reason.
  - `WORKOUT_FIX_UNDONE` `{ commandId, fixEventId }`. Only the newest fix on a session can be undone, as set fixes.
- **One pure projection** `projectSessionFixes(events)` in `src/domain/workout/sessionFixes.ts` (new): removed session
  ids, and each moved session's effective `beyondDayId`, `startedAt`, `endedAt`, with its fix history.
- **One gateway:** `getEffectiveWorkoutSessions()` (and a by-id read) in `trainQueries.ts` applies it. **The builder
  routes every one of the 36 readers through it**, or states in the PR, per file, why that reader must see raw rows
  (expected: `recordIntegrityQueries.ts`, `persistence/compat/legacyBackup.ts`, backup export). Sets of a removed
  session drop with it wherever sets are read (extend `getUndoneSetIds()`'s result, so its callers need no change).
- **The one Engine edit:** `src/engine/dayLedger.ts` counts a removed session's sets out and a moved session on its
  new day, and adds the three events to `CORRECTION_TYPES`. Nothing else under `src/engine/` changes.
- **Only finished workouts** (COMPLETED or PARTIAL) can be removed or moved. A live workout keeps STOP WORKOUT.

### A, B, C stays where he is
- Before he confirms, the sheet reads `getSequenceNextTemplateId` before and after the change. If the next workout
  would move, it says so: "Next is B. Removing this would make it A." with **KEEP B NEXT** (default) or **MAKE IT A**.
  KEEP writes a new programme revision whose `startTemplateId` is the current next member, the way
  GRAYSON-ROUTINE-EDIT-001 keeps his place; UNDO takes back both.
- Block weeks, light weeks and the block review read the effective sessions; nothing else is rewritten.

### Garmin
- Garmin records are never changed or deleted by this. Matching stays derived on read, now against effective
  sessions: a removed workout's Garmin match is simply unmatched (the Garmin workout shows on its own, as an unmatched
  one does today); a moved one keeps its match only if the times still overlap.

### Where he does it
- **TRAIN → OPTIONS → History**, on a finished workout: **EDIT WORKOUT** (start, end, day, with the lived day shown as
  he knows it, "work night Tue") and **REMOVE WORKOUT** (press and hold, then UNDO for 8 seconds, as set fixes). The
  history row shows "moved" or stays gone; HISTORY's event log names both.

## L9c — log a workout after the fact; add an exercise to a past one (PROTECTED)

- **TRAIN → OPTIONS → History → LOG A PAST WORKOUT:** pick a routine (its exercises prefilled with last time's
  numbers) or EMPTY, a lived day he has, a start and an end. He enters sets the way he fixes a set today
  (`SetFixSheet` values), adds or removes exercises, then **SAVE**. Nothing is written until SAVE.
- **New command** `logPastWorkout` in `trainCommands.ts`, inside `writeAtomically(WORKOUT_WRITE_TABLES, …)`: one
  `workoutSessions` row (status `COMPLETED`, `sessionType` `STANDARD`, the chosen times and lived day), and the same
  `WORKOUT_STARTED`, `SET_LOGGED` and `WORKOUT_COMPLETED` events a live workout writes, with `occurredAt` at the past
  times (the existing `logEvent` override), plus one `WORKOUT_BACKLOGGED` `{ commandId, sessionId }` fact so HISTORY
  and the integrity checks can tell it was logged later. It counts in history, PRs, progression, lift history, sets
  per muscle and the block review like any workout.
- **Refused, with a plain reason:** a time in the future; a window that overlaps another workout of his; a lived day
  that doesn't exist.
- **A, B, C:** the same before-and-after check as L9b, with **KEEP B NEXT** as the default.
- **Add an exercise to a past workout:** in a past workout's detail, **ADD EXERCISE** picks from the library and adds
  sets through `SET_ADDED`, extended to an exercise not yet in that session (its `setNumber` starts at 1). UNDO as
  set fixes.
- **Garmin:** a back-logged workout that overlaps a Garmin workout matches it on read, like any session.

## Words and look
- Calm, no counts or badges about fixes. Red only on SAVE and the one main action of each sheet. REMOVE is press and
  hold, never red text. Says why in one sentence when it refuses.

## Excluded
Renaming a logged meal (L1 slice C); editing fibre and sodium on a logged meal; bringing back an archived saved meal;
moving a meal to a different lived day; Delta fixing old records by chat (E11, GRAYSON-TELL-DELTA-FIX-001); changing
which exercise a logged set belongs to; editing a session's form, variant or status; changing or deleting Garmin
records; any TODAY line; Health Bridge; Dexie version or new table.

## Files
- **L9a in scope:** `ui/screens/body/HealthDayBrowser.tsx`, `DailyHealthRecord.tsx`, `ui/components/LogEntrySheet.tsx`
  (open from a past day), `ui/components/RecordSheets.tsx` (a handed-in day), their CSS and tests.
- **L9b in scope:** `domain/common/types.ts`, `domain/workout/sessionFixes.ts` (new), `application/trainFixCommands.ts`
  (or a new `workoutFixCommands.ts`), `trainQueries.ts`, the 36 readers' session reads, `engine/dayLedger.ts` (the
  one edit), `ui/screens/train/TrainingHistory.tsx` and a new sheet, `ui/screens/history/historyCopy.ts`.
- **L9c in scope:** `application/trainCommands.ts` (`logPastWorkout`), `trainFixCommands.ts` (`SET_ADDED` reach),
  `domain/common/types.ts`, `ui/screens/train/` (the past-workout sheet), `historyCopy.ts`,
  `workoutIntegrityQueries.ts` (count back-logged rows as recorded).
- **Off limits (all three):** `src/persistence/db.ts`, `android/**`, `package.json`, `test-fixtures/protected/**`,
  `engine/progression.ts`, `engine/expenditure.ts`'s maths, `src/ui/screens/today/**`.

## REUSE / OWN / BUILD FROM SCRATCH
- **REUSE:** `logEntries.ts` and `LogEntrySheet` for meals; the MEAL sheet's DAY choice; the set-fix pattern
  (`projectSetFixes`, `getUndoneSetIds()`, 8-second UNDO, newest-fix-only undo) for sessions; `writeAtomically`;
  `logEvent`'s `occurredAt` override; `getSequenceNextTemplateId` and ROUTINE-EDIT's revision to keep his A/B/C place;
  `matchGarminWorkouts` unchanged. Patterns from Hevy (edit, delete and log past workouts) and MacroFactor (any day of
  the food log).
- **OWN:** the session projection and gateway, the A/B/C keep rule, the refusals and copy.
- **BUILD FROM SCRATCH:** none; no library.

## Acceptance

**L9a:**
- A meal 10 days back opens from "Choose another day"; a correction changes that day's calories and the burn estimate's
  intake for that day; UNDO restores it; a removed meal leaves the day's totals; ADD A MEAL TO THIS DAY logs to that
  lived day; today's sheet behaves exactly as before; a backup round-trip keeps every fix. Screenshots at 360 px.

**L9b:**
- A removed workout leaves history, PRs (a PR set in it falls back to the previous best), progression's last session,
  lift history, sets per muscle, block review, Day Ledger counts and Delta's search; UNDO brings all of it back.
- A workout moved from Tue to Wed shows on Wed everywhere, its sets keep their spacing, and a shorter end that would
  cut off a set is refused.
- A/B/C: removing the newest B offers KEEP B NEXT (default) and MAKE IT A; KEEP leaves TRAIN home's next at B.
- Garmin: a removed workout's matched Garmin run shows as unmatched and is unchanged in `externalWorkouts`; a move
  that still overlaps keeps the match.
- The PR lists every reader routed through the gateway and every reader left raw, with why. Integrity checks raise
  no warning for a removed or moved session. `npm run verify` proportionate under DEV-FLOW-002. Phone check by Gavin.

**L9c:**
- A back-logged A on a past day shows in history with its sets, counts toward PRs and progression, and is named
  "logged later" in HISTORY; a future time, an overlap and a missing day are each refused; an exercise added to a
  past workout shows with its sets and UNDO removes it; A/B/C offers KEEP next as default; a Garmin workout at the
  same time matches it. Phone check by Gavin.
