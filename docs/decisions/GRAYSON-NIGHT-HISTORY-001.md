# GRAYSON-NIGHT-HISTORY-001: tonight's draft from your nights like tonight (DN-1)

- **Status:** locked (Gavin, 2026-12-28 07:04Z, main chat: **"Queue the Delta builds"**, queuing
  `docs/agent/briefs/delta-next/DN-1-drafts-from-your-nights.md`; restarted 2026-12-30: "then the four Delta builds DN-1 to DN-4").
- **Lane:** PROTECTED (how tonight's plan is drafted). Reads only: no new event, table or Dexie version, no Engine
  change. The plan stays advisory and is stored only when he taps ADD TO MY NIGHT.

## Decision
- A like night is a past lived day of the same kind (work or off) at the same place in its run: first, second, or
  third and later, placed by ROTATION-002's `runPositions` over the last 56 finished days. Newest first, at most 8.
- With 3 or more like nights that have a saved plan (`NIGHT_PLAN_SET`, latest wins), each flexible kind (meal, workout,
  nap, task) planned on at least half of them is drafted at the median offset from the shift's start (from tonight's
  sleep on a night off), rounded to 5 minutes, at the median length, with the name he used most (a tie goes to the
  newest). Travel and get ready take their median lengths. Each such block's source reads "your last 4 second nights".
- What he recorded beats what he planned: a meal logged within 60 minutes of a planned meal, or a workout started within
  120 minutes of a planned workout (the 06:00 debrief's windows, now shared in `domain/nightPlan.ts`), moves that block
  to when it happened; a finished workout gives its real length.
- A workout is drafted only when TRAIN plans one tonight, under TRAIN's name; history gives only its time and length.
- A history block that would sit on another block or past the lived day is left off; the next free time after now is
  used when its median has passed.
- Fewer than 3: today's defaults, unchanged.
- One quiet line on the card: "Drafted from your last 4 second nights." or "Defaults: 2 of 3 second nights saved so
  far." Tapping it lists the nights used (date and place), nothing more.
- On save, travel and get ready that still carry the history source keep their lengths (they are not hand edits).
- DN-3's standing orders apply after this, and a hand edit beats both.

## Leverage gate
- **REUSE:** `runPositions` (ROTATION-002), `NIGHT_PLAN_SET` snapshots and `getNightPlan`, the debrief's record windows,
  `getFoodDiary` and `getEffectiveSessionsOnDay`, the plan sheet and its source lines.
- **OWN:** matching like nights and the medians (`application/nightHistory.ts`, pure).
- **BUILD FROM SCRATCH:** `nightHistory.ts` only; nothing existing reads past night plans.
