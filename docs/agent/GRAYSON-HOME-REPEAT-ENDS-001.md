# GRAYSON-HOME-REPEAT-ENDS-001 — a home job's repeat can end on a date or after a set number of times

- **Authorization:** Gavin, 2026-12-30 13:44Z, in beyond-research, to this week's scout (Theme 6): **"Brief all 4"**.
  Backlog row **H4** in [EVOLUTION-BACKLOG](EVOLUTION-BACKLOG.md), **P3** (score 57). Merging this brief approves the
  defaults below. **Build approved:** Gavin, 2027-01-01 13:44Z, in beyond-research, to "Should Claude Code build repeat
  ends along with repeat from when done?": **"Build it"**. (DEV-FLOW-002's Autonomous evolution amendment lets a builder
  take only P0 to P2 rows alone; this P3 row needed his yes.) Its builder merges after a fresh exact-head PASS and green
  CI.
- **Lane: PROTECTED.** A change to how the next occurrence's rule is written when a repeat has a count
  (`materializeNextOccurrence`). No new field, no new table, no Dexie version, no Engine change.
- **Starting commit:** `origin/master` `3d94282` or later. FROM-DONE-001 ([#1126](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1126))
  and REST-001 ([#1127](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1127)) are merged; build after STEPS-001
  ([#1132](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1132)) merges, since both change the Home form and
  `materializeNextOccurrence` (one Home PR open at a time). Where REST or FROM-DONE already refuse a job with an end,
  this PR lifts that refusal.
- **Builder:** Claude Code (row 18 of [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md)). **Reviewer:** a fresh-context
  reviewer. **Active PR:** pending.

## What's already built
More than the scout thought. A repeat is a standard RFC 5545 rule, which can carry an end date (`UNTIL`) or a count
(`COUNT`), and `materializeNextOccurrence` already makes nothing once a rule "has run its course". Delta can already
store such a rule. What's missing is a way for him to set or see it: the Home form only writes "every N weeks, months or
years", and EDIT can't rebuild a rule with an end (`repeatOf` returns null, so the job says it "can't be edited here").

## Objective and benefit
Some jobs stop: the new water heater's monthly check for the first six months, weekly watering of a new tree until
fall, the last three payments on a service. Today he has to remember to remove them, or they keep coming back.

After this, a home job can say **Ends: NEVER, ON A DATE or AFTER [N] TIMES**. The job line says what's left ("every
month, 3 more times" or "every week until Jun 1"). The last one says "Last one in this repeat", and the DONE confirm
says "That's the last one. The repeat ends here." Then it leaves Home's list; its history stays.

**Benchmark (read 2026-12-30):** tasks.org offers Never ("The task will repeat indefinitely"), on a date ("The task will
not repeat after the given date") and after a count ("The task will end after it is completed X times")
([tasks.org, Recurrence](https://tasks.org/docs/recurrence)). **What we copy:** the three choices. **What we add:** the
line says what's left. **What we keep out:** any "completed 3 of 6" tally.

## Recommended defaults (approved when this brief merges)
1. **Stored as the rule's own parts:** `UNTIL` for a date, `COUNT` for a number. No new field.
2. **One measure of what's left, `left(job)`, this one included.** Due-based: 1 + the rule's occurrences strictly after
   the job's `dueAt`. From-done: the rule's `COUNT`. The job line, "Last one in this repeat", the DONE confirm, the AFTER
   N value EDIT opens with and EDIT's new count all read `left(job)`, so a job NEW DATE moved, or a rule Delta stored
   with an earlier `DTSTART`, never says "last one" when another is coming. Each re-anchored rule starts on its job's
   own date. Rules without `COUNT` are copied as they are today.
   - **Due-based next one:** `left` = the old rule's occurrences strictly after this job's due date. None: no next one.
     Otherwise the next job is due on the first of them, with its rule anchored there and `COUNT = left`. This makes
     exactly today's dates, also when NEW DATE moved this job off its rule (NEW DATE changes `dueAt` only).
   - **From-done next one:** `left` = this rule's `COUNT − 1`. Zero: no next one. Otherwise the next job is due on
     FROM-DONE-001's date, with its rule anchored there and `COUNT = left`.
   - **EDIT and REST move the job itself, so the count doesn't change:** the moved job is still "this one". The new
     rule is anchored on the new date with `COUNT = left(job)`, measured with the job's setting before the edit (so
     switching a Delta-stored count to WHEN I DO IT keeps the times actually left). If he types a new AFTER N, that
     number is used instead. Dates he rests over are never used up (REST-001).
   - **NEW DATE moved earlier** (it changes `dueAt` only) can bring a rule date back: a four-time weekly job whose second
     one moves from Jan 8 to Jan 5 then makes five jobs. That's today's behavior too, and this brief keeps it; a test
     pins it so a later change is deliberate.
3. **An end date never moves.** `UNTIL` stays the date he picked. A from-done next date past it means the repeat has
   ended.
4. **Where he sets it:** **Ends** on the home job form and EDIT: **NEVER** (selected by default and for every job he
   has), **ON** a date, **AFTER** 1 to 99 times. `repeatRule` takes the end; `repeatOf` reads it back, so a job with an
   end stays editable and EDIT keeps the end unless he changes it.
5. **Words:** "every month, 3 more times", "every week until Jun 1", "Last one in this repeat". An end date before the
   next due date is refused with "That end is before the next one. Pick a later end or NEVER." Nothing changes.
6. **Undo:** EDIT's UNDO puts the old rule back, end included.

## Everything is his to change
Each job's end, any time, in EDIT, including back to NEVER.

## Scope
- `application/intentCommands.ts` (`materializeNextOccurrence`, the count rule), `application/homeCommands.ts`
  (`repeatRule`, `repeatOf`, `validate`, add, edit, undo), `HomePanel.tsx`, `PlaceEdits.tsx`, `CommitmentQuickActions.tsx`
  (the last-one line only).
- Tests: a due-based repeat with `COUNT` 4 makes exactly the original four dates; the same with the second job moved
  three days by NEW DATE still makes four jobs, and moved three days earlier makes five (today's behavior); the last of four moved two days earlier doesn't say
  "last one" while a rule date is still ahead; EDIT on the
  second of four, and REST across two dates, still make four in all; with from-done, four dones make four jobs and no fifth; EDIT on the second of four keeps three left, this one included; `UNTIL` stops on its date; a rule without an end is
  untouched; an end before the next due date is refused; repeats Delta already stored with a count or end still stop
  where they did; 360 px with axe on the form.

## Excluded
Ends on PLANS's task form and People's dates (PLANS's picker still reads such rules as not editable, as it does today).
Delta setting an end on a home job. Any summary of how many times a job was done beyond Home's existing history.

## Acceptance
- Phone check: a new home job every week, AFTER 3 times. Home says "every week, 3 more times". DONE three times: the
  third confirm says it's the last one, and the job leaves the list with its three dates in history.

## REUSE / OWN / BUILD FROM SCRATCH
- **REUSE:** RFC 5545 `UNTIL` and `COUNT` through rrule, the existing "run its course" stop, HOME-PEOPLE-EDIT's form and
  undo, tasks.org's three end choices.
- **OWN:** "times left" when a counted rule is re-anchored, and the words.
- **BUILD FROM SCRATCH:** none.

## Stop and ask Gavin if
- His data holds a counted repeat whose dates the new count rule would change (the regression test should prove none).
