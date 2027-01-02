# GRAYSON-TALK-NIGHT-001 — Talk to Delta, week 2: talk the night through at 16:30

- **Authorization:** Gavin, 2027-01-02 (see [GRAYSON-TALK-DELTA-001](GRAYSON-TALK-DELTA-001.md)); Block 2 plan row T2;
  his day-plan words that became L7: "give all of the information to beyond and have it log it properly and
  correctly, talk through the day and create a plan that is editable. After we have a good plan and I approve it I'd
  want it to set up a time line for my day." Block 2's B5 (shift-clock math) folds in here.
- **Lane: PROTECTED** (a new entry into the night plan). It reuses the approved `night_plan` card and the sleep lock;
  nothing saves without his tap. The builder merges after an independent exact-head PASS and green CI.
- **Starting commit:** `origin/master` after TALK-DELTA-001 part A and [GRAYSON-DELTA-COMPANION-001](GRAYSON-DELTA-COMPANION-001.md)
  merge, and after Lane A's A3 (night alerts from the approved plan) has merged or has left `TonightPlan.tsx` alone.
  **Builder:** Claude Code, "Project GRAYSON TRAIN builder". Branch `claude/grayson-talk-night-001`.

## Objective and benefit

PLAN TONIGHT › builds a draft from his data, and "plan my night" in Delta returns one night plan card (#1102). The two
don't meet: to talk a plan through he has to open Delta, say the right words and then find the card.

After this, PLAN TONIGHT has **TALK IT THROUGH**. Delta opens with tonight's shape in one or two lines (shift start
and end, his sleep window, the draft's anchors, his standing orders), he talks or types, and the talk ends in one night
plan card plus a card for anything to log. He approves it once; approving hands it to the night alerts.

## Rules

1. **TALK IT THROUGH** sits next to the existing open button in `TonightPlan.tsx` and opens Delta's sheet with a
   starter the sheet sends for him ("Let's plan tonight."), in the talk model. TONIGHT's own draft is passed in the
   records as the starting draft, so Delta edits it rather than inventing one.
2. **One plan card at the end.** Delta proposes the `night_plan` card when he says it's right or asks for it, not after
   every message; until then it answers in words. Changing his mind after the card shows means a new card (the stale
   check already covers a shift or sleep change).
3. **Sleep lock holds.** The command already refuses blocks inside his sleep window; Delta says why in one line and
   offers the nearest open time.
4. **Time answers from the clock, not from the model.** A read tool `time_left` (pure, from the shift clock and the
   plan) answers "how long before I leave", "how much of that is planned": "2 h 10 m before you leave, 40 m of it
   planned." Delta quotes it; it never does the arithmetic itself.
5. **Logs on the way** (food, water, a task) stay their own cards, as today.
6. **Exclusions:** no change to the plan's stored shape, the alerts' cap of four a day, or the 06:00 debrief.

## Acceptance evidence

Unit tests for `time_left`; a browser test from PLAN TONIGHT › TALK IT THROUGH through a mocked talk to one plan card,
ADD TO MY NIGHT and UNDO; a test that a block over the sleep window is refused with the reason; 360 px screenshots.
Gavin's phone check: plan one night by talking, then keep, refine or rethink.

## REUSE / OWN / BUILD FROM SCRATCH

- **REUSE:** `TonightPlan.tsx`, the `night_plan` tool and card (#1102), the sleep lock, the shift clock.
- **OWN:** the entry button, the starter, `time_left`.
- **BUILD FROM SCRATCH:** none.
