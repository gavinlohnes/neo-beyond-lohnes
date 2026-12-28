# GRAYSON-CHECKIN-FACTS-001: the check-in's answer as plain facts (backlog D4)

- **Status:** A, built. Decision: [GRAYSON-CHECKIN-FACTS-001](../decisions/GRAYSON-CHECKIN-FACTS-001.md). [As built](screenshots/D4-checkin-facts/).
- **Authorization:** EVOLUTION-BACKLOG row D4 (Gavin, 2026-12-26: "Merge both, all 5 yes"); given to the TRAIN builder by
  Gavin, 2026-12-28 07:51Z: "Give it the check-in". Asked in his main chat to pick A or B, with the goal weight question in
  the same message, he answered "What ever you think is best for me" (08:15Z), so the pick was left to the builders: A.
- **Lane:** PROTECTED (how the recommendation is said).
- **Builder:** Claude Code, the TRAIN builder; PR #1108. **Starting commit:** `4d45104c`.

## Problem
After a check-in, MESSAGES gives facts, then a second card gives a verdict ("Protect recovery. Capacity is
constrained.") that adds nothing. ORIENT says it twice more. His words, 2026-12-26: "It honestly not very helpful yet".

## Preview (360 px, invented history, the app's own styling; mockups, not built screens)
| | |
|---|---|
| Something is off | ![](screenshots/D4-preview/1-something-off.png) |
| An ordinary day | ![](screenshots/D4-preview/2-ordinary-day.png) |
| A hard day | ![](screenshots/D4-preview/3-hard-day.png) |
| ORIENT, same in A and B | ![](screenshots/D4-preview/4-orientation.png) |

- **A (recommended):** the facts live in MESSAGES, where he already looks. A small ONE STEP card shows only when the
  Engine asks for something. An ordinary day adds no card.
- **B:** one YOUR CHECK-IN card holds the facts and the step, and MESSAGES steps aside until it has something new. All
  in one place, but it adds a card on ordinary days.

## Same in both
- **Facts first:** sleep, energy and stress against his own usual range, what's outside it first, then "near your
  usual" for the rest. No grade words. Under 10 days of history it says it's still learning.
- **Small differences count as near:** today "8 min under your usual" reads as a warning.
- **One step, only when the Engine's own rule matches.** The Engine still decides; this changes words, not rules:

  | Engine result | Says now | Would say |
  |---|---|---|
  | RECOVER | Protect recovery | Go lighter today, if you want to |
  | STABILIZE | Stabilize first | Just the basics today, if you want to |
  | POST_SHIFT_TRANSITION | Shift down after work | unchanged |
  | planned work, a task due, nothing needed | as now | unchanged |

- **The step isn't red,** because it's optional. I'LL DO THIS and NOT TODAY record the same decisions as now.
- **Private at a glance:** mood and alcohol urge are never named on TODAY. If one of them is the reason, the card says
  "Because of your check-in" and the reasoning has the detail.
- History keeps the wording each past recommendation was recorded with.

## What changed from the preview
- ORIENT's facts are energy and stress, then Delta's existing sleep sentence, so it can't disagree with the sleep range
  shown just above it.
- Until 10 days of energy and stress are on file, both screens keep the lines they had.
- The cave's TONIGHT, COMMAND, the line under other screens' titles and the note after a check-in use the new names too.

## Build
- Files: `caveTonight.ts`, `wholePicture` rows for stress, `recommendationCopy.ts`, `RecommendationCard.tsx`,
  `ModeHeader.tsx`, `orientation.ts`, `Orientation.tsx`, `deltaVoice.ts`, tests.
- Not touched: `src/engine/**`, stored records, the check-in form, the Close and the weekly review (they reuse the line later).
- Done when: each case above matches the pick on screen at 320, 360 and 412 px; tests hold that the Engine's result and
  recorded decisions are unchanged and that mood and urge never show on TODAY; he keeps, refines or rethinks it after a week.

REUSE: `caveUsual` and MESSAGES' reading lines. OWN: the wording and what counts as near. BUILD FROM SCRATCH: none.
