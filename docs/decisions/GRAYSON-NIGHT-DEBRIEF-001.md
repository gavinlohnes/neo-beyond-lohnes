# GRAYSON-NIGHT-DEBRIEF-001 · THE NIGHT, the 06:00 debrief (Night Loop piece 2)

**Authority:** Gavin, 2026-12-28, "Build the Night Loop": piece 2 is the 06:00 debrief. WORK ENDED opens one screen with
the night against the plan, the busy tag (CALM / NORMAL / BUSY), then shift-down and the sleep plan. This is slice B of
GRAYSON-SHIFT-TIMELINE-001 (the night tag), folded into the Night Loop. The 05:45 heads-up alert follows in its own PR.

**What ships**
- WORK ENDED (and KEEP, on a night his schedule ended) opens THE NIGHT on TODAY. After that, one quiet line,
  `THE NIGHT ›` (or `THE NIGHT · BUSY ›` once tagged), reopens it for the rest of the lived day. No red is added to TODAY;
  inside the sheet START SHIFT DOWN is the one primary action, and it is hidden once shift-down has run.
- The shift in plain facts: "In 18:02 · out 06:14, 14 min after 06:00".
- AGAINST YOUR PLAN: each block he added to tonight's plan (not the shift, travel, get ready or sleep), with when it was
  planned and one fact beside it. A meal block shows the meal logged within an hour of it ("Logged 01:50: Chicken bowl")
  or "No meal logged near it"; a workout block shows a session started within two hours of it or "No workout recorded
  near it"; any other block says how long was planned. No plan reads "No plan was added tonight."
- YOUR WORD FOR IT: CALM, NORMAL, BUSY. Nothing is preselected; tapping the pressed one takes it off; UNDO for 10 s.
- NEXT: the sleep from tonight's plan (or his sleep plan), START SHIFT DOWN, SLEEP PLAN ›.

**Never-list check:** no scores, streaks, percentages, "missed" or "failed"; nothing is written except the tag he taps;
every tag change has UNDO; the plan facts are records, not verdicts.

**Data**
- New event `NIGHT_TAG_SET`, day-scoped, source USER: `{ commandId, tag: "CALM" | "NORMAL" | "BUSY" | null,
  undoesEventId? }`. The latest wins; null takes it off; UNDO writes the tag from before. Validated with zod on write and
  read (`src/persistence/nightTagValidation.ts`); a malformed one is skipped. Only an ACTIVE lived day can be tagged.
- **No Dexie change.** It rides in the events table and so in backup and restore like every other event.
- Not an Engine input and not a recommendation input. History shows "Night tagged busy." / "Night tag taken off." /
  "Night tag change undone."

**Leverage gate.** REUSE: the NIGHT_PLAN_SET snapshot/UNDO pattern, LogSheet, the existing shift-down command and sleep
plan route, the night plan's offer bus for "open when shown". OWN: the plan-against-records matching windows and the tag.
BUILD FROM SCRATCH: none.
