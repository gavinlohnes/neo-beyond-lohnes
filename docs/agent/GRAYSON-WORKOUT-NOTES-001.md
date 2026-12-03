# GRAYSON-WORKOUT-NOTES-001 — a note on a whole routine, and notes for today only

- **Authorization:** Gavin, 2026-12-02 21:48 CT, asked which of the weekly scout's four training ideas to brief:
  **"All four"**. This is idea 4, "Notes on a whole routine, or for today only (Hevy)", partly built in Backlog B10
  (TRAIN-NOTES-001, #689: one pinned note per exercise). His standing rule: **"I should be able to edit and tweak or
  correct everything in this app."** Merging this brief approves the defaults below.
- **Lane: PROTECTED** (today-only notes are part of the workout record: a new event, carried by the backup). No new
  table and no Dexie version. The routine note is a preference like exercise notes. No Engine, TODAY or Health Bridge
  change. Independent exact-head review, green CI; Gavin merges.
- **Starting commit:** `origin/master` `79b99b84` or later. Re-fetch before starting.
- **Builder:** Claude Code, "Project GRAYSON TRAIN builder". Branch `claude/grayson-workout-notes-001`.
  **Reviewer:** a fresh-context reviewer.
- **Order:** **L14** in [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md) ("Training block additions"), after L13.

## Objective and benefit
Today he can pin one note to an exercise ("Seat 4, handles at chest height"), shown every time it comes up. Two kinds
of note are missing:
1. **A note on a whole routine,** shown when he opens it: "Do B on days off, it's the long one." or "Superset the
   curls and pushdowns."
2. **A note for today only,** on one exercise or on the workout: "Left shoulder tight, went lighter." It belongs to
   that workout's record, so History shows it later and the block review and Delta can read it. Today the only place
   for that is the end card's feeling tags on today's note.

**Benchmark (Hevy, read by the weekly scout 2026-12-02,
[Hevy community update, July](https://www.hevyapp.com/community-updates/july-26/)):** routine notes and per-workout
notes. **What we copy:** both kinds. **What we add:** today's notes in History and readable by Delta and the block
review. **What we keep out:** sharing, and any prompt to write a note.

## Reuse / own / build from scratch
- **REUSE:** `exerciseNotesStore.ts` and `ExerciseNoteLine.tsx` (the 140-character rule, validation, the NOTE control
  and the muted line); `TRAVELLING_SETTINGS` in `persistence/settingsTransfer.ts`; the end card in `TrainScreen.tsx`;
  History rows and their correction sheets with UNDO; the routine editor (ROUTINE-EDIT-001).
- **OWN:** the routine note key, the today-only note event, and where each shows.
- **BUILD FROM SCRATCH:** the `WORKOUT_NOTE_SET` event only.

## Recommended defaults (approved when Gavin merges this brief)
1. **Routine note:** one per routine (A, B, C, custom, home twins), up to 140 characters, set from the routine editor
   or a NOTE control on the start screen's routine line. Shows as one muted line under the routine's name on the start
   screen and at the top of the live workout. Stored like exercise notes, key `beyond.routineNotes.v1`, validated on
   read, travelling with his settings as "Routine notes". Nothing shows when empty.
2. **Today's notes:** in the live workout, the NOTE control on an exercise opens two tabs, **EVERY TIME** (the existing
   pinned note) and **JUST TODAY** (new). The end card gets one **ADD A NOTE** line for the workout itself. Up to 140
   characters each.
3. **Stored:** `WORKOUT_NOTE_SET` { session id, exercise id or none for the whole workout, text }, the latest one per
   target wins and empty text clears it. Voidable like other TRAIN events; the backup carries it.
4. **Where today's notes show:** under the exercise in the live workout ("Today: went lighter, shoulder"), in History
   under that workout and exercise, and editable there with UNDO.
5. **Who reads them:** Delta can read today's notes when he asks about a workout. L8's block review lists the block's
   workout notes on request (a "Your notes this block" fold), never as a finding. If L8 has merged first, add the fold;
   otherwise leave it for L8's builder in the PR.
6. **Never** a prompt to add a note, and nothing counts how many notes he writes.

## Everything is his to change
Every note, from where it shows: routine notes from the start screen or editor, today's notes in the workout or in
History, each with clear and UNDO.

## Design principles check (Vision, Nov 24)
- **Asks nothing:** notes are there when he wants them. **Yours to change:** every note editable where it shows.
- **One home per job:** a pinned note and today's note sit under the same NOTE control.

## Scope
- `ui/screens/train/routineNotesStore.ts` (new, mirrors `exerciseNotesStore.ts`); `persistence/settingsTransfer.ts`.
- `domain/workout/workoutNotes.ts`, `application/workoutNoteCommands.ts` and queries (new); persistence validation for
  the event; History rows; the NOTE control and end card; Delta's workout read.
- Tests: a routine note shows on the start screen and live workout and nowhere when empty; it travels with settings;
  bad storage reads as no note; JUST TODAY saves to this workout only and doesn't change the pinned note; the workout
  note from the end card; latest wins, empty clears, UNDO restores; History shows and edits both; the backup
  round-trips the event; Delta reads today's notes for that workout; 320 px and axe on the NOTE sheet, the end card
  and a History row with notes.

## Excluded
Photos or voice notes. Notes on runs (later, if he asks). Sharing. Delta writing notes. TODAY changes.

## Acceptance
- Phone check: on Workout B's start screen add the note "Days off only". Start B, on the bench tap NOTE · JUST TODAY,
  write "Shoulder tight, went lighter". Finish and add a workout note. Open History: both notes show under that
  workout, and the bench's pinned note is unchanged.

## Decision record
- Today's notes are history, not a preference, so they live in the workout record and the backup.
- Both notes share one NOTE control, so there's still one place to look.

## Risks
- **Two kinds of exercise note confused:** the sheet labels them EVERY TIME and JUST TODAY, and the lines read "Your
  note" and "Today"; tested.
