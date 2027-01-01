# GRAYSON-HOME-STEPS-001 — steps on a home job that start fresh each time it repeats

- **Authorization:** Gavin, 2026-12-30 13:44Z, in beyond-research, to this week's scout (Theme 6): **"Brief all 4"**.
  Backlog row **H3** in [EVOLUTION-BACKLOG](EVOLUTION-BACKLOG.md). Merging this brief approves the defaults below. Build
  under DEV-FLOW-002's Autonomous evolution amendment, item 3 (a reversible Protected row with an additive field): its
  builder merges after a fresh exact-head PASS and green CI.
- **Lane: PROTECTED.** A new optional stored field on a reminder (`Obligation.steps`), carried into the backup, and the
  next occurrence copying it. No new table, no Dexie version, no Engine change.
- **Starting commit:** `origin/master` `3d94282` or later. Independent of the other three home briefs in code, but it
  edits the same Home form, so it builds after them (one Home PR open at a time).
- **Builder:** Claude Code (row 18 of [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md)). **Reviewer:** a fresh-context
  reviewer. **Active PR:** the branch `claude/upbeat-mendel-b15vl1`, 2027-01-01.

## Objective and benefit
Some jobs are a few steps every time: the furnace filter (switch it off, check the arrow, write the date on the frame),
the CO detectors (test each one, swap the batteries in the hall one), the fall tap shut-off. Today the steps live as one
block of details text, so he can't keep his place, and nothing tells him the list is fresh next time.

After this, a home job can have **steps**. On Home he ticks them as he goes; DONE works whether or not every step is
ticked. When the next one is made, the same steps come back unticked.

**Benchmark:** tasks.org's recurrence page doesn't cover subtasks; Todoist's sub-tasks and Sweepy's room tasks reset on
repeat. Inside BEYOND, ROUTINES-001 already has steps he writes in his own words and ticks, with "nothing counts what you
skip" (`domain/routines.ts`). **What we copy:** ROUTINES' step shape and its rule that an unticked step is just
unticked. **What we add:** the reset on repeat, and one tap to turn the job's details into steps. **What we keep out:**
"2 of 5", progress bars, or any count across repeats.

## Recommended defaults (approved when this brief merges)
1. **Field:** `Obligation.steps?: { id: string; text: string; done?: true }[]`, at most 12 steps of up to 80 characters,
   written only by him. Missing or empty means no steps. Add it to the obligation schemas in
   `persistence/intentValidation.ts` (create, modify and the stored-record schema, which restore also reads and which
   drops unknown keys). Like `leadDays`, malformed steps on a restored row are dropped (`.catch(undefined)`), never the
   whole job; an older backup imports with no steps.
2. **Reset:** `materializeNextOccurrence` copies each step's id and text with no tick. The done job keeps its ticks as
   they were, and nothing reads them back as a score.
3. **Ticking:** on Home, under the job, each step is a tick box (44 px target). A tick saves at once through
   `modifyObligation`; tapping again unticks, which is its own undo. Ticked steps read struck through, nothing more.
4. **Writing them:** **Steps** on the home job form and EDIT, one per line, as ROUTINES does. EDIT's UNDO restores the
   old steps. In the one-per-line box, a line whose text is unchanged keeps its id and tick; a new or reworded line is a
   new, unticked step. A tick changes `updatedAt`, so a pending EDIT UNDO then says "it changed again since" (as it does
   today for any later change); that's expected.
5. **From details, one tap:** when a job's details hold two or more sentences or lines and it has no steps, EDIT offers
   **MAKE THESE STEPS**, which fills the Steps box from them for him to check before SAVE. The details stay as they are.
6. **Presets and season packs:** no steps added for him. Their details can be turned into steps with the tap above.
7. **DONE:** no warning about unticked steps.

## Everything is his to change
Each job's steps, their words and their order (one per line), or none.

## Design principles check
Asks nothing (steps are optional and come back by themselves). Calm (no tally, no "unfinished"). Yours to change (every
step, any time). Every job has one home (the steps live on the job, in MORE · Home).

## Scope
- `domain/intent/types.ts` (`steps`), `persistence/intentValidation.ts`,
  `application/intentCommands.ts` (`createObligation`, `modifyObligation`, `materializeNextOccurrence`),
  `application/homeCommands.ts` (add, edit, undo snapshot, a `tickHomeStep`), `HomePanel.tsx`, `PlaceEdits.tsx`.
- Tests: the next occurrence has the same steps, none ticked; REST UNTIL (REST-001) keeps the steps and their ticks; DONE with unticked steps works and says nothing about
  them; a tick and an untick each save; 12 and 80 limits; EDIT and UNDO round-trip; MAKE THESE STEPS splits sentences
  and lines and changes nothing until SAVE; native backup round-trip keeps steps, and an older backup imports; 360 px
  with axe and no overflow on a job with 12 steps.

## Excluded
Steps on PLANS's tasks, People's dates or TODAY's commitment line (TODAY's composition is separate and Protected).
Delta writing steps. Photos on a step. Any count of steps done, on Home or in history.

## Acceptance
- Phone check: give "Furnace filter" three steps, tick two, tap DONE. The next furnace filter job shows all three
  unticked.

## As built (2027-01-01)
- `domain/intent/homeSteps.ts` holds the shape, limits and line matching; `HomeSteps.tsx` the ticks and the Steps box.
- MAKE THESE STEPS also cuts at a semicolon, because the season packs' details are written that way ("Drain the hoses;
  shut the taps"). Each step starts with a capital and drops its full stop. He checks it before SAVE CHANGES.
- EDIT's form stays open with what he typed when he ticks a step above it, and saving keeps the tick.
- Two steps with one id (only possible in a damaged backup) count as malformed, so the steps are dropped and the job stays.
- A done or removed job's steps can't be changed, like its estimate and Show it early.
- Each tick writes the usual OBLIGATION_MODIFIED record, so the task's HISTORY in MISSIONS & OBLIGATIONS lists it, and
  Delta's record search can count it as a match for the job's words. Routine ticks are skipped there; skipping these waits,
  because #1013 holds `alfredSearch.ts`. No screen shows a count of ticks.
- Damaged stored steps don't stop DONE; the next one comes without them.

## REUSE / OWN / BUILD FROM SCRATCH
- **REUSE:** ROUTINES-001's step shape and wording, `modifyObligation`, the next-occurrence copy (as for `remindAt` and
  `leadDays`), HOME-PEOPLE-EDIT's form and undo.
- **OWN:** the reset on repeat, the tick command and MAKE THESE STEPS.
- **BUILD FROM SCRATCH:** none.

## Risks
- **Silent field loss:** the stored-record reader strips unknown keys; the backup round-trip test guards it.
