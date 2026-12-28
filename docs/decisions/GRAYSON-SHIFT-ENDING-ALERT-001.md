# GRAYSON-SHIFT-ENDING-ALERT-001 · Shift ending, the heads-up before the end (Night Loop piece 2b)

**Authority:** Gavin, 2026-12-28, "Build the Night Loop": "a 05:45 heads-up (WORK ENDED / STAYING LATE) as a
key-moment alert" (slice B of GRAYSON-SHIFT-TIMELINE-001).

**What ships**
- A new key-moment kind, `SHIFT_ENDING`: "Shift ends in 15 minutes" / "At 06:00. Tap for WORK ENDED, or STAYING LATE
  if you're held over." The tap opens TODAY, where WORK ENDED and STAYING LATE already sit from two hours before the end.
- **Off until he turns it on**, like the window closing: `shiftEndingMinutes` (5 to 60, default 15 when he taps ON) on the
  key-moment settings. Absent is off. His own name and line work as for every alert (EDIT).
- It may sound during the shift, like the caffeine cutoff (it only makes sense on the clock, and he turned it on). Quiet
  hours still apply.

**Why off by default.** The phone takes at most 4 alerts a lived day (Gavin, 2026-11-29, "Raise cap to 4"), and a work
night already holds four: Before the shift, the caffeine cutoff, Shift's done and Up for the shift. Turning a fifth on
by itself would silently drop one of those. It ranks after his task and shot reminders and just above Up for the shift
(the cutoff still ranks right after Shift's done): turning it on never pushes out a task or a shot. On a work night
holding only the shift alerts, Up for the shift waits; with a task or shot that night, the heads-up waits. The settings
row says so.

**Data.** No Dexie change: one optional field on the key-moment settings that already live on the schedulePatterns
"current" row (backed up with it). Validated on read and write; a bad value reads as off. No Health Bridge change: the
bridge treats an alert's kind as text.

**Leverage gate.** REUSE: WINDOW_CLOSE's off-until-picked pattern and settings row; the caffeine cutoff's on-the-clock
exemption; the existing alert contract, cap and EDIT. OWN: the moment's time and words. BUILD FROM SCRATCH: none.
