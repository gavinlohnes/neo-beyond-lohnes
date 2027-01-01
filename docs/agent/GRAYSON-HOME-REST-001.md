# GRAYSON-HOME-REST-001 — rest a home job until a later date, like gutters until spring

- **Authorization:** Gavin, 2026-12-30 13:44Z, in beyond-research, to this week's scout (Theme 6): **"Brief all 4"**.
  Backlog row **H2** in [EVOLUTION-BACKLOG](EVOLUTION-BACKLOG.md). Merging this brief approves the defaults below.
- **Lane: FEATURE.** A guided use of EDIT's existing command (`editHomeItem` through `modifyObligation`) and its UNDO.
  No new field, no new event, no Dexie version, no Engine change. Merges under the owner merge delegation (fresh
  exact-head PASS, green CI).
- **Starting commit:** `origin/master` `3d94282` or later, and after
  [GRAYSON-HOME-FROM-DONE-001](GRAYSON-HOME-FROM-DONE-001.md) merges. **Entry condition:** `editHomeItem` rebuilds the
  rule from every, unit and next due date, so a rest can only keep a job's settings once `HomeJobEdit` and `repeatRule`
  carry `from` (FROM-DONE-001) and the end (REPEAT-ENDS-001). If REPEAT-ENDS-001 isn't built, REST refuses a job whose
  rule has an end ("This job's end can't be kept here yet. Nothing changed.") rather than dropping it.
- **Builder:** Claude Code (row 18 of [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md)). **Reviewer:** a fresh-context
  reviewer. **Active PR:** the branch `claude/upbeat-mendel-b15vl1`, 2027-01-01.

## What's already built (why the scout said "partly")
He can already push a job out by hand: EDIT changes the next due date (HOME-PEOPLE-EDIT-001), and NEW DATE does it from
the quick actions. Season packs (SEASON-PACKS-001) already give gutters a spring job and a fall job, each once a year,
with `nextSeasonDate` working out the next April 1 or October 1. What's missing is a one-step "not until then" that
lands on the job's own next repeat date, keeps the repeat as it is, and says why the date is far off.

## Objective and benefit
A weekly lawn job in December, a monthly hose check in January. Today he either removes the job and adds it again in
spring (losing its history and settings), or edits the date by hand and works out which repeat date comes after it.

After this, a repeating home job has **REST UNTIL** with chips **SPRING** (next Apr 1), **FALL** (next Oct 1) and
**PICK A DATE**. The job moves to its first repeat date on or after that day, keeping its details, alert time, Show it
early, from-done setting, steps and end. Nothing in between is made, missed or counted. The receipt says "Resting until
Apr 1. Next one Apr 3." with UNDO, and the job then sits on Home at Apr 3 like any other.

**Benchmark:** tasks.org's recurrence page has no pause; Todoist and Sweepy users move the date by hand or delete and
re-add. **What we add:** one step that keeps the job whole and finds its own next date. **What we keep out:** any
"paused" badge or count of skipped dates.

## Recommended defaults (approved when this brief merges)
1. **The new date:** for a due-based job, the first date of its repeat on or after the rest date, read from the rule
   without its `COUNT` (an `UNTIL` still counts, below), so a count never stops a rest from finding its date. For a from-done job
   (FROM-DONE-001), the rest date itself, since it has no fixed dates. If the job's end (REPEAT-ENDS-001) comes before
   that, refuse with "This repeat ends Feb 1, before then. Change its end first." Nothing changes.
2. **No stored rest date.** The due date is the truth: after the receipt, the job reads "Apr 3 · in 94 days" like any
   other job. A "Resting until" label that survives a reload would need a new stored field; that's a later row if he
   asks for it.
3. **Chips:** SPRING and FALL reuse `homeSeasons.ts`'s `nextSeasonDate`. PICK A DATE takes any real date after today.
   Chips show on repeating jobs only.
4. **Counts:** dates rested over don't use up an AFTER N TIMES end.
5. **Undo:** the existing EDIT UNDO line ("Resting until Apr 1. UNDO").
6. **TODAY:** nothing new. A resting job's due date is months out, so it stays off TODAY until its own lead time.

## Everything is his to change
Rest again with another date, UNDO, or EDIT the next due date back.

## Scope
- `application/homeCommands.ts` (a `restHomeItem(id, until)` that works out the date and calls `editHomeItem`'s path),
  `PlaceEdits.tsx` (`HomeJobEdits`: REST UNTIL and its chips), `HomePanel.tsx` (the receipt).
- Tests: weekly, monthly and yearly jobs land on their first repeat date on or after the rest date; a rest date that is
  itself a repeat date is kept; from-done lands on the rest date; details, alert time, Show it early, from-done and end
  survive; an end before the rest is refused with nothing changed; UNDO restores the job exactly; 360 px with axe
  with the chips open.

## Excluded
Rest on PLANS's tasks or People's dates. Resting a job that doesn't repeat (it has NEW DATE already). Delta resting a
job by talk (later, through its `home_item` card). Weather or season detection.

## Acceptance
- Phone check: a weekly "Mow the lawn" job. REST UNTIL › SPRING: the receipt says "Resting until Apr 1" and Home lists
  the job on the first weekly date on or after it. UNDO: it's back on next week's date.

## As built (2027-01-01)
- REST changes only the next due date, through `modifyObligation`, and leaves the rule alone. That keeps every setting,
  an every-two-weeks job stays on its own weeks, and a weekday repeat that EDIT can't rebuild can rest too.
- A day he had planned the job for is cleared with it (or it would still show on that day), and UNDO puts it back.
- A job already due on or after the day he names stays put: "It isn't due before then anyway. Nothing changed." That
  includes one NEW DATE moved off its own repeat dates.
- REST UNTIL shows only on a repeating job with a due date, because a due date can't be taken away again on UNDO.
- REPEAT-ENDS-001 isn't built, so a job whose rule has an end is refused with the entry condition's line,
  even when that end comes before the day he names.

## REUSE / OWN / BUILD FROM SCRATCH
- **REUSE:** HOME-PEOPLE-EDIT's `editHomeItem` and UNDO, SEASON-PACKS' `nextSeasonDate`, rrule's `after`.
- **OWN:** the "first repeat date on or after" rule and the words.
- **BUILD FROM SCRATCH:** none.
