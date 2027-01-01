# GRAYSON-HOME-FROM-DONE-001 — a home job can repeat from when he did it

- **Authorization:** Gavin, 2026-12-30 13:44Z, in beyond-research, to this week's scout (Theme 6, home, chores and
  plans): **"Brief all 4"**. Backlog row **H1** in [EVOLUTION-BACKLOG](EVOLUTION-BACKLOG.md). Merging this brief
  approves the defaults below. Build under DEV-FLOW-002's Autonomous evolution amendment, item 3 (a reversible
  Protected row with an additive field): its builder merges after a fresh exact-head PASS and green CI.
- **Lane: PROTECTED.** A new optional stored field on a repeat (`RecurrenceRule.from`) and a change to what
  `satisfyObligation` makes next (`materializeNextOccurrence` in `application/intentCommands.ts`). No new table, no Dexie
  version, no Engine change.
- **Starting commit:** `origin/master` `3d94282` or later. Re-fetch before starting.
- **Builder:** Claude Code (row 18 of [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md) Next up). **Reviewer:** a
  fresh-context reviewer. **Active PR:** the branch `claude/upbeat-mendel-b15vl1`, started from
  `71715956` on 2027-01-01.
- **Order:** first of the four home briefs. [GRAYSON-HOME-REPEAT-ENDS-001](GRAYSON-HOME-REPEAT-ENDS-001.md) builds on it
  (same function, same form row); the two may ship as one PR.

## Objective and benefit
Today every repeat counts from its due date (`materializeNextOccurrence` asks the rule for the next date after
`dueAt`; HOME-LASTDONE-001 left "a next window from the done date" out on purpose). That's right for the trash night and
wrong for a chore that just needs doing every so often. Change the furnace filter two weeks late and BEYOND still asks
for the next one on the old date, six weeks later instead of three months. A late chore piles up on him.

After this, a home job can say **Next one counts from: WHEN I DO IT**. Mark it done and the next date is the repeat's
length from that day. The DONE confirm says it before he taps: "Next one: Apr 14, 3 months from today."

**Benchmark (read 2026-12-30):** tasks.org can "calculate the next due date based on either the original due date, or
the date when you completed the task", with the example "your next hair cut will always be four weeks after your
previous hair cut" ([tasks.org, Recurrence](https://tasks.org/docs/recurrence)). Todoist's `every!` is the same idea.
**What we copy:** the choice, per job. **What we add:** the date is his lived day, and the confirm says the next date
before he commits. **What we keep out:** any "late" or "overdue" word about it.

## Recommended defaults (approved when this brief merges)
1. **Field:** `RecurrenceRule.from?: "DONE"`. Missing means today's behavior (from the due date). Only he sets it.
   Add it to `recurrenceRuleSchema` in `persistence/intentValidation.ts`: that `z.object` drops unknown keys, so without
   it the field would vanish on save and on restore
   (restore reads the same stored-record schema). In the stored-record schema use
   `from: z.literal("DONE").optional().catch(undefined)`, as `leadDays` does, so a malformed value is dropped, never
   the whole job.
2. **The next date:** with `from: "DONE"`, the next due date is the day he marked it done plus the repeat's length
   (`INTERVAL` weeks, months or years). Months and years land on the same day number, or on the month's last day when
   that month is shorter (done Jan 31, every month: Feb 28 or 29; done Feb 29, every year: Feb 28). The next occurrence
   carries the same rule re-anchored on that next due date (a new `DTSTART`; `FREQ`, `INTERVAL` and any `UNTIL` or `COUNT` kept, with `COUNT` lowered as
   REPEAT-ENDS-001 says), so the rule
   string stays standard and, with REPEAT-ENDS-001's count, nothing is used up by the anchor. Done early counts from that
   day too, so the next one comes sooner, which is what the setting means.
3. **Which day is "the day he did it":** his lived day (16:30 to 16:30, `engine/dayRollover`'s
   `mostRecentBoundaryAtOrBefore`, the rule P-TIME A3 set for every day label). DONE at 03:00 after a work night counts
   from that night's date, not the next calendar date. **A change:** Home's "Last done" line (`homeHistory`) uses the
   calendar date of `resolvedAt` today (`formatLocalDate`); it moves to the same lived day, so the date he sees and the
   date the math uses agree. Past dones before 16:30 may read one day earlier than they did.
4. **Where he sets it:** a **Next one counts from** pair on the home job form and its EDIT (MORE · Home): **DUE DATE**
   (selected for every job he already has and for new ones) and **WHEN I DO IT**. Season packs and presets start on
   DUE DATE. WHEN I DO IT shows only on jobs whose rule `repeatOf` can read (plain every N weeks, months or years), so
   nothing re-anchors a weekday or counted rule before REPEAT-ENDS-001 handles counts.
5. **Words:** the job line reads "every 3 months, from when you do it". The DONE confirm (`CommitmentQuickActions`,
   wherever it opens on a from-done job: Home, TODAY, MISSIONS & OBLIGATIONS) adds "Next one: Apr 14, 3 months from
   today." Home's footer stops saying every next one is made from its due date, and says it per job instead.
6. **Undo:** EDIT's UNDO puts the old setting back. Today `HomeJobUndo.before` keeps only the `rrule` string, so the
   snapshot gains `from`.

## Everything is his to change
Each job's DUE DATE or WHEN I DO IT, any time, in EDIT.

## Design principles check
Asks nothing new (set once, every repeat keeps it). Says why (the confirm names the next date and what it counts from).
Calm (no late or overdue wording, no count). Every job has one home (Home's own form).

## Scope
- `domain/intent/types.ts` (`RecurrenceRule.from`), `persistence/intentValidation.ts`, `application/intentCommands.ts`
  (`materializeNextOccurrence`), `application/homeCommands.ts` (`repeatRule`, `repeatOf`, `addHomeItem`, `editHomeItem`,
  the undo snapshot, `homeHistory`'s date), `HomePanel.tsx`, `PlaceEdits.tsx` (`HomeJobEdits`),
  `CommitmentQuickActions.tsx` (the confirm line only).
- Tests: due-based repeats make exactly the dates they make today (regression); from-done after a late, an on-time and
  an early done; done at 03:00 counts from the night's date; a monthly job done on Jan 31 is next due on the last day
  of February; a yearly job done on Feb 29; the next occurrence keeps
  `from`, `remindAt`, `leadDays` and the details; EDIT and UNDO round-trip the setting; native backup round-trip keeps
  `from`, and an older backup imports unchanged; 360 px with axe on the form and the confirm.

## Excluded
From-done on PLANS's task form and People's dates (Home only for now; the field is generic, so it can follow). Delta's
`home_item` card setting it. Any change to TODAY's composition. Back-dating a done (E6). Undoing a DONE.

## Acceptance
- Phone check: a home job every 3 months due Jan 10, set to WHEN I DO IT. Tap DONE on Jan 24 at 18:00 (after the
  16:30 day line, so his day is Jan 24): the confirm says "Next one: Apr 24, 3 months from today"; Home then shows Apr
  24 and "Last done Jan 24". A tap at 10:00 on Jan 24 belongs to the Jan 23 day and gives Apr 23. A job left on DUE DATE still goes
  to Apr 10.

## REUSE / OWN / BUILD FROM SCRATCH
- **REUSE:** rrule's own anchored rule (a new `DTSTART`), the existing next-occurrence path, HOME-PEOPLE-EDIT's form and
  undo, P-TIME's lived-day boundary, tasks.org's due-or-done choice.
- **OWN:** the `from` flag and the re-anchoring in `materializeNextOccurrence`.
- **BUILD FROM SCRATCH:** none.

## Stop and ask Gavin if
- Any reader other than Home, TODAY's quick actions and MISSIONS & OBLIGATIONS shows a from-done job's next date in a
  way that would now read wrong.

## As built (2027-01-01)
- The date math is `application/homeRepeat.ts`, with the repeat helpers Home already had moved beside it. No Engine change.
- **PLANS too:** MISSIONS & OBLIGATIONS says "from when you do it", names the next date in its own confirm, and keeps the
  setting when he changes the job's date or repeat there. Without that, a date change there would have dropped it. A
  repeat it doesn't fit (daily, certain weekdays) goes back to the due date.
- TODAY's commitments card names the next date in its confirm too, and Delta is told the job counts from the day he does
  it. The close card's "Mark it done?" doesn't name it yet: #1041 has that file open.
- **Before 16:30** the confirm names the day it counts from: "Next one: Apr 23, 3 months from Jan 23, your day until
  16:30."
- A rule with a count, an end date or weekdays keeps counting from its due date until REPEAT-ENDS-001 handles it.
- Every home job's line now says its repeat ("every 3 months").

## Risks
- **Silent field loss:** the validation schema strips unknown keys; the backup round-trip test guards it.
