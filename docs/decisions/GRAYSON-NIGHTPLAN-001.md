# GRAYSON-NIGHTPLAN-001 — Delta plans the night (L7), as built

Locked decision record for the brief [docs/agent/GRAYSON-NIGHTPLAN-001.md](../agent/GRAYSON-NIGHTPLAN-001.md).

## Authorization
- Gavin, 2026-11-30 01:28 CT: **"Brief it as L7"**, on his Moonshot bet 1 (2026-11-29): "talk through the day and create
  a plan that is editable. After we have a good plan and I approve it I'd want it to set up a time line for my day."
- Gavin, 2026-11-30 07:46 CT, on the three picks: **"Go with your picks"**. The picks were: hold L7 until after Design 1,
  keep the fasting tie, and keep alerts at 4.
- Gavin, 2026-12-28, in his main chat, relayed with his words copied by the server: **"Build the Night Loop"**. This
  was on a proposal that puts the 16:30 briefing (this row) first, then a 06:00 debrief, then Delta notices. It
  supersedes pick 1's hold: L7 is built now, on the current design, ahead of Design 1. Picks 2 and 3 stand.

## What L7a builds (Night Loop piece 1, the 16:30 briefing)
- **PLAN TONIGHT ›** is one quiet line on TODAY, below NEXT. Tapping it opens a draft that the app builds from his own
  data:
  - the shift: his hours and exceptions, through `livedDayShiftWindow`;
  - travel to work, 30 min (default, his to change);
  - get ready, 20 min (default, his to change);
  - the locked sleep block, from his usual post-shift sleep (Garmin rhythm or past runs). With neither, it starts
    45 min after the shift and lasts 7 h, labelled "default, change it";
  - a pre-shift meal of 30 min, 70 min before leaving (16:00 for an 18:00 shift), or the next free time if that has
    passed;
  - tonight's planned workout, at its usual length, in the train window or before the meal.

  The caffeine cutoff shows as a line, not a block. Drafting stores nothing.
- **Editing the draft:**
  - Any flexible block's time, length or name can be changed; blocks can be added or removed.
  - The sleep block's start and length can be changed, as can the travel and get-ready lengths.
  - The shift itself comes only from the schedule.
- **Saving:**
  - **ADD TO MY NIGHT** (the sheet's one filled action) stores it. UNDO is offered for 10 s, then EDIT TONIGHT › and
    CLEAR TONIGHT'S PLAN (with a confirm).
  - When the plan is saved, the stored shift, travel and get ready are always placed by the app.
- **The sleep lock** is enforced in `commitNightPlan`, not only on the card. Nothing can be stored inside the sleep
  block, whatever the caller.
- **A stale draft can't be added.** If the lived day ended, or the shift or the app's sleep anchor changed since the
  draft was made, the plan is refused with "Tonight changed".
- **The room line (Part 9).** Flexible blocks before leaving are each padded 20% and given 10 min buffers, then
  compared with the time left. If they don't fit, one amber line says "This is about N minutes more than tonight has
  before you leave". There is no score, no red, and it never blocks the save.
- **Once saved, TODAY shows TONIGHT:** the next block named, then the remaining blocks in time order. The line shows until the shift is over; after it, SHIFT DOWN and sleep own the screen.

## Storage
The plan is stored as events, not a table: `NIGHT_PLAN_SET` holds each save as a whole snapshot (the latest wins). A
clear stores `plan: null`, and UNDO writes the snapshot from before. There is no new Dexie version, and the existing
backup carries it as it carries every event. This departs from the brief's "a table at the next free Dexie version":
events meet the same need (honest history, undo, backup round trip) with no schema change.

## TIMEBOX-001 amendment (approved with the brief)
TIMEBOX-001 items 1 and 2 are amended **for tonight's plan only**. BEYOND may lay out blocks he approved, show Part 9's
room line, and propose (never make) moves. Tasks, the Week planner and the day total stay as TIMEBOX-001 says. Item 3
(Delta stays out of estimates) is unchanged.

## Unchanged
The plan is advisory. It is never an Engine input, Recommendation, Mission or Obligation. It doesn't change
`evaluate()`, capacity, shift protection, the lived-day model or any record.

## Later
- **L7a part 2:** Delta's `night_plan` proposal from talk ("lift at 3:30, eat at 4:30"), re-proposing the same card,
  and the blocks as marks on the lived-day bar.
- **L7b:** meal windows and the fasting tie, the workout fit, running late, skip and carry, block reminders, and
  standing rules.
