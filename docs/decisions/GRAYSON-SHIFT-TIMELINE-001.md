# GRAYSON-SHIFT-TIMELINE-001 — the shift runs itself, and the shift card

**Gavin, 2026-12-28.** He asked: "I always forget to hit clock in and the end of my shift and I'm always late. How would
you improve it? It would be neat if it saved them everyday too. So we can look at it and get another way to review data
and see patterns." Replying to the proposals: "Build the shift timeline". Replying to the mockup
([`docs/agent/mockups/shift-timeline-2026-12-28/`](../agent/mockups/shift-timeline-2026-12-28/README.md), on branch
`claude/shift-timeline-mockup`): "I approve. Make it happen."

**This amends a locked rule.** WORK TRANSITION (SHIFT-CORRECT-001, `UX_DECISIONS.md`) said a shift's start and end are
"never inferred from time, schedule, GPS, inactivity or any hidden signal". Gavin's direct decision overrides the
schedule part of that; the entry there now says so in its own text.

## Slice A (this PR)

- **The shift by schedule.** On a work day his saved rotation records the shift as started at the scheduled start
  and ended at the scheduled end, once each time has passed and nothing was tapped. They are ordinary
  WORK_PERIOD_STARTED/ENDED events with `bySchedule: true`, source SYSTEM, at the scheduled time. Every reader treats
  them as it treats a tapped mark.
- **A tap still wins.** STARTED WORK and WORK ENDED record the real time. FIX (EDIT › on the work mark) corrects a
  schedule mark the same way SHIFT-CORRECT-001 corrects a tapped one. A mark he removed or reopened is never written
  again by the schedule.
- **CHANGE still overrides.** A day set OFF records nothing.
- **STAYING LATE.** From 2 hours before the scheduled end, next to WORK ENDED. It holds the scheduled end until he taps
  WORK ENDED. A forgotten hold lapses 4 hours after the scheduled end, and the end is then recorded at the scheduled time.
- **"Ended at 06:00?"** After the schedule ended a shift, TODAY shows one line with KEEP and FIX. FIX opens the shift
  sheet.
- **No webhooks.** A schedule mark never fires the IFTTT work_started/work_ended webhooks. Those mean "he just tapped
  it", and a mark settled when the app opens hours later would send them late.
- **The shift card.** While the shift runs and nothing is pinned, TODAY's hero shows:
  - a big count to the scheduled end ("10:49 LEFT", or "+0:20 PAST 06:00");
  - one line, "In 18:00 by schedule · out 06:00 · FIX";
  - an 18px bar over the lived day, with the shift outlined, the part already worked filled, NOW, and the check-in,
    meal and water marks, the plan's last caffeine and the planned sleep all on the bar;
  - 18:00 and 06:00 ticks, and a key.
  The red glow behind the card is gone. The separate ON THE CLOCK row steps aside.
- **No new Dexie version.** The marks are events; the STAYING LATE hold and the KEEP are kept on the phone, one lived
  day each, and do not travel in a backup.

## Slice C, part 1: YOU › NIGHTS and the 8-week line

- **YOU › NIGHTS** (a card under Status, beside Work record): every finished work night of the last 8 weeks, newest
  first, by week. Each night: the date and its place in the run ("2nd night"), in and out as marked ("out 06:20
  (+20 min)", or "by schedule" when the schedule wrote it), his CALM / NORMAL / BUSY name, the sleep after, and OPEN
  DAY (the night is fixed on its day; BACK TO NIGHTS returns).
- **One pattern line** on top, from the nights he marked out himself (a schedule-written end says nothing about when
  he got out): "Out on time 6 of 11 nights you marked · usually out 06:00 · 5 of the 5 late ones you called busy."
  It needs 4 marked nights; below that it says how many so far. "On time" is out within 5 minutes of the scheduled end,
  the Night Loop's rule.
- **The weekly review's NIGHTS row** adds the same line, prefixed "Last 8 weeks.", on this week's review only, and a
  NIGHTS › button to the page.
- Reads only: no event, no Dexie version, nothing new stored.
- **Part 2 (next PR):** the real end time moves shift-down and the sleep window.

## Slice C, part 2: the real end time moves the sleep

- **The shift bar** runs to his real WORK ENDED, early or late. A late out used to be capped at the scheduled end, so
  the bar showed him off the clock while he was still at work.
- **THE NIGHT** (the 06:00 debrief), when he marked out more than 5 minutes after the scheduled end:
  - with tonight's plan: "You were out 40 min after the scheduled end." and **MOVE SLEEP TO 07:25**. Only his tap
    moves the plan's sleep block (its length kept), with the plan's own UNDO; a move that would cover a block he
    planned after it is refused. Offered only while the sleep still starts where the scheduled end put it.
  - without a plan: the sleep BEYOND worked out moves by the same minutes and says so ("moved 40 min for your 06:40
    out").
- A schedule-written end never moves anything. Shift-down already follows his WORK ENDED tap (the after-shift phase
  starts on it); no Engine or schedule-phase change.
- The moved sleep block is his (`byHand`, "your move"), so a later save of the plan keeps it. Past 6 hours late no
  MOVE SLEEP is offered; the plan stays his to edit.
- No new event type or Dexie version: MOVE SLEEP is an ordinary night plan CHANGE.

## Next slices (approved, not in this PR)

- B: the 05:45 heads-up (WORK ENDED / STAYING LATE) as a key-moment alert, and the CALM / NORMAL / BUSY night tag.
- C: YOU › NIGHTS, one pattern line in the weekly review, and the real end time moving shift-down and the sleep window.
- Later, not now: Garmin data on saved nights, and comparing two nights.

The never-list holds: no scores, streaks or guilt.
