# GRAYSON-HEADS-UP-001: one heads-up at 16:30 (DN-4)

- **Status:** locked (Gavin, 2026-12-28 07:04Z, main chat: **"Queue the Delta builds"**, queuing
  `docs/agent/briefs/delta-next/DN-4-heads-up.md`; restarted 2026-12-30 and 2027-01-01, "Post it and go").
- **Lane:** PROTECTED (TODAY composition). Reads only: no event, store, Dexie version, alert, Engine input or model call.

## Decision
- Above tonight's plan on TODAY, at most one line of facts: the nearest of three cases in the next 7 days, from records.
  - **Short sleep into a run:** his last two main sleeps both under his usual for that kind of day, and a run of 3 or
    more work nights starting within 2 days. "Two short sleeps before Sunday's 3-night run."
  - **Due on a work night:** a dated task due (at its reminder time, else midday) inside a shift or the sleep after it.
  - **A workout with no room:** a planned workout on a work day whose longest free stretch, outside shift, get ready,
    travel and sleep, is shorter than the workout.
- Tapping the line shows the records behind it. GOT IT closes that item on this phone (a device preference, like the
  LOG hold hint); a new item still shows. Amber edge only, no red, no advice, no count of misses.
- Thresholds are named constants marked "his to change" (`HEADS_UP_RUN_WITHIN_DAYS`, `HEADS_UP_RUN_NIGHTS`,
  `HEADS_UP_DAYS`), for a later Your numbers row. "His usual" is the learned sleep target for that kind of day; while
  it is still learning, the sleep case stays silent. Travel and get ready use the night plan's defaults.

## Leverage gate
- **REUSE:** the Week Ahead forecast and schedule shift window, the learned sleep targets (`deriveSleepDebt`), the shift
  sleep plan's usual sleep, open tasks, WEEK PLAN and session-length estimates, the briefing's placement.
- **OWN:** the three rules and their wording.
- **BUILD FROM SCRATCH:** `application/headsUp.ts` (pure) and its read, `application/headsUpQueries.ts`.
