# GRAYSON-WEEKLY-REVIEW-V2-001 · WEEK IN REVIEW, one screen on YOU (slice A)

**Authority:** Gavin, 2026-12-28, "Build v2" (relayed with his words copied by the server): one YOU screen with the
header and prev/next, a week strip, GOAL, NIGHTS, SLEEP/TRAINING/PROTEIN tiles beside last week, "INSIDE · closed |
MORE THIS WEEK" keeping the current weekly content, DELTA NOTICED (patterns, not causes) with PLAN FOR IT, WEEK AHEAD,
and one red START WEEKLY INTERVIEW · N QUESTIONS. Black base; red only on that button, the active tab and the Delta
mark. Must work at 412/360/320.

**Slice A (this record):** everything above except PLAN FOR IT, read only.
- Header `WEEK IN REVIEW · N NIGHTS, N OFF`, the dates, ‹ › for earlier and later weeks, and one plain line
  ("Slept 7.3 h on average · 3 lifts, 1 run.").
- Seven cells: the day, a shift bar (white on a work night), BUSY when he tagged it in THE NIGHT, a sleep bar with
  hours, a square per lift and a diamond per run. A recorded night opens its day.
- GOAL · his goal weight: the week's average, how many weigh-ins were above the goal, a bar with the goal, last week
  and now, "Down X lb this week · your pace range A–B lb a week" (0.5–1% of the week's average). No "on track".
- NIGHTS: worked, tagged busy, out on time N of M (the nights he marked; an end the schedule wrote by itself is left
  out, as in GRAYSON-NIGHT-NOTICES-001), latest out.
- Tiles: sleep, training (lifts and runs), protein, each with the change on last week.
- INSIDE › and MORE THIS WEEK › open the two closed sections below that hold everything the review held before
  (INSIDE: focus so far, personal understanding, the whole picture; MORE THIS WEEK: the weekly, monthly and detailed
  reviews). A link into INSIDE (a focus or destination from elsewhere) opens it.
- DELTA NOTICED · PATTERNS, NOT CAUSES: GRAYSON-NIGHT-NOTICES-001's sentences.
- WEEK AHEAD: the next seven days from the schedule, WORK / OFF, "N nights · N off".
- START WEEKLY INTERVIEW · 3 QUESTIONS opens the existing weekly interview.

**Gaps named, not invented:** the app keeps one goal weight, not a 165–170 band, so the row measures against that one
number; a low end can be added to the goal setting if Gavin wants the band. The rotation has no Week A/B label yet, so
WEEK AHEAD leaves it out.

**Slice B (built 2027-01-01):** PLAN FOR IT on each notice of the week just closed (grey, `aria-pressed` false until
his tap). His tap carries that notice, word for word, into the 16:30 briefings on TODAY for the WEEK AHEAD dates,
under "YOU PLANNED FOR IT · FROM LAST WEEK'S REVIEW". The button then reads PLANNED · TAKE IT OFF; adding or taking off
has UNDO for 10 s. The "tweak" is the line itself: BEYOND adds no advice or verdict of its own, and nothing else reads
it (not the Engine, recommendations, Delta or the close). Kept on this phone as one week's state
(`beyond.planForIt.v1`, newest 12), like tonight's home pick; it doesn't travel with a backup. No event, no Dexie
change. Earlier weeks show no PLAN FOR IT: only the week just closed plans the week ahead.

**Leverage gate.** REUSE: the weekly dashboard (lived-day rows, headline, weeks back), readTimedRecords (lifts and
runs per lived date, the Daily checks reader), getWeekAhead, getNightFacts, the weekly interview. OWN: the one-screen
composition and the plain lines. BUILD FROM SCRATCH: none. No Dexie change, no Engine change, nothing written.
