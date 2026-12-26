# GRAYSON-SHIFT-PLAN-001 — Delta sees tonight's shift plan, a buzz at the caffeine cutoff, the cap at 4

- **Status:** locked for L4a (Parts A and B). Part C (every alert's name and time, L4b) follows in its own PR.
- **Authorization:** Gavin, 2026-11-29 21:17 CT, on (1) Delta seeing tonight's shift plan and (2) a buzz at the caffeine
  cutoff: **"Add both"**. 21:24 CT: **"Raise cap to 4. I'd also like them to be adjustable and customisable. Like I can
  change the name and times."** Brief: [GRAYSON-SHIFT-PLAN-001](../agent/GRAYSON-SHIFT-PLAN-001.md). Merge: Gavin,
  2026-12-25, "Merge with out me" and "Build and grow Beyond as much as you can and merge everything"; the builder
  merges after an independent exact-head PASS and green CI.

## Part A — Delta reads tonight's shift plan
- One read, "Tonight's shift plan", right after "Today's shift forecast", from `getShiftSleepPlan(now)`: nothing without a
  saved schedule or a shift within 24 h. Its own row in Delta's reads (Shift and schedule, default Always), so he can
  set it to Never.
- One frame line (the shift, the cutoff time with its hours and whose number it is, the nap, sleep and train windows,
  and how Delta uses it: guidance he can change, not medical advice; these times, not generic hours; say which numbers
  are his settings; the cutoff is changed in ROUTE's caffeine card; never say he did or didn't follow a card), then one
  `SHIFT PLAN:` line per card in the card's own words, basis and source label. Derived on read; no new rule or record.

## Part B — a buzz at the caffeine cutoff
- One cutoff rule, `caffeineCutoffAt(shiftEnd, rhythm, hours)`, used by the CAFFEINE card and the alert.
- `CAFFEINE_CUTOFF`: one per work shift in the 28-day plan, at that shift's cutoff. Title "Caffeine cutoff"; text "No more
  caffeine tonight. You usually sleep at 07:10." or "No more caffeine tonight, 6 h before the shift ends at 06:00."
  ("today" for a day shift). Tap opens TODAY. On by default, with its own switch in KEY-MOMENT ALERTS.
- It alone is exempt from quiet on the clock; his quiet hours and its switch still apply.
- The daily cap is 4. Priority: BEFORE_SHIFT, SHIFT_DONE, CAFFEINE_CUTOFF, SHOT_DAY, TASK_DUE, WAKE, WINDOW_OPEN,
  WINDOW_CLOSE (SHOT_DAY, added after the brief was written, stays after the end of the shift; the brief's relative order
  is kept). KEY-MOMENT ALERTS lists the kinds in that order, since it says "the earlier kinds in this list win".
- ROUTE's caffeine card says whether the next buzz reaches the phone: "Buzz: on, next at 00:00 Tue · reaches your phone at
  the next SYNC GARMIN.", or off, in quiet hours, or the day's 4 alerts full.
- "Behind" for the cutoff: the cutoff follows a 28-day mean of his Garmin sleep starts, which drifts by minutes. For the
  phone-plan check, a cutoff counts by its hour and its words without clock times, so drift inside the hour doesn't make
  the plan "behind"; a move to another hour (his cutoff hours, or his sleep really moving) does. The trade: until the next
  hand-off (each SYNC GARMIN hands the plan over), the phone can buzz up to 59 minutes off the cutoff ROUTE shows, and a
  mean that sits right at the top of an hour can still flip "behind" now and then.
- No Health Bridge change: the Bridge shows any kind with its title and text and doesn't enforce the cap.

## Part C — every alert is his to name and time (L4b)
- Each alert in KEY-MOMENT ALERTS has EDIT: a **name** (the notification's title, 1 to 40 characters), a **line** under
  it (up to 120; empty is BEYOND's line, with its times) and a **time**, with RESET for that alert and RESET ALL NAMES AND
  TIMES at the bottom. Switches and quiet hours are kept on a reset.
- Times, in the terms each already had, 5-minute steps: Up for the shift and Before the shift, 0 to 8 h before the shift
  starts (BEYOND's 3 h and 30 min); Shift's done, at the end or up to 60 min after; Caffeine cutoff, at the cutoff or up
  to 60 min before (the cutoff itself stays set by his hours in ROUTE's caffeine card); Task due, the time of day for a
  task with no reminder time (BEYOND's 16:00; a task's own reminder time still wins).
- Where the time is set elsewhere already, the row says so and doesn't duplicate it: the eating window alerts keep their
  lead time selects (L16e, L16f, 0 to 120 min, wider than the brief's 60), and Shot day keeps Shot log's own time.
- A task alert's line stays the task's name (several tasks at one minute share a moment); only its name is his.
- With only his time changed, Before the shift's default name follows it ("Shift in 1 h", "Shift starting" at 0).
- Each row shows its next real time from the same plan the phone gets ("Next: Mon 17:30."), and why it won't come
  (off, quiet hours, during a shift, the day's 4 full), on REMIND-AT-001's model.
- Stored as optional `custom` entries on the key-moment settings, field by field: a missing or malformed field reads as
  BEYOND's default for that alert, and an old row with no `custom` parses unchanged. Backups carry it already. No new
  table, event or Dexie version; no Health Bridge change (it caps title at 60 and text at 160).
- Kept as is: the cap of 4, quiet hours, quiet on the clock (with Part B's caffeine exemption), priority and what a tap
  opens.
