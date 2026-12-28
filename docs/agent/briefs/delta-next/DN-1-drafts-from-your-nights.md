# DN-1: drafts from your own nights

- **Authorization:** as Delta next (Gavin, 2026-12-28 06:59Z); queued: Gavin, 2026-12-28 07:04Z, main chat: **"Queue the
  Delta builds"**.
- **Lane:** PROTECTED (how tonight's plan is drafted). No Dexie version, no Engine input.
- **Starting commit:** latest `origin/master` after the 06:00 debrief (Night Loop piece 2) merges.
- **Builder:** the Night Loop's builder. Branch `claude/dn-1-drafts-from-nights`.
- **Files:** `src/application/nightPlan.ts` (new functions; `draftNightPlan` may call them), a new pure module
  `src/application/nightHistory.ts`, `src/ui/screens/today/TonightPlan.tsx` (one source line), tests.

## Today
- `draftNightPlan` builds the draft from `NIGHT_PLAN_DEFAULTS` (travel, get ready, the pre-shift meal, workout length)
  and the sleep anchor from his rhythm or past nights. `fixedBlocks` already keeps his own travel, get-ready and sleep
  lengths when he set them on tonight's plan. Saved plans are `NIGHT_PLAN_SET` snapshots (latest wins per lived day).
- Nothing reads past nights' plans, so every night starts from the same defaults.

## Build
1. `nightHistory.ts` (pure): from past `NIGHT_PLAN_SET` snapshots and the debrief's actuals where they exist (actual
   wins over planned), find nights like tonight: same kind (work or off) and same shift position (ROTATION-002 phase 2's
   `runPositions`: first, second, third or later night of a run), newest first, at most the last 8.
2. With 3 or more matching nights, draft each flexible block kind he used on at least half of them (meal, workout, nap,
   task) at the median start offset from the shift (or from waking, on a night off) and the median length, with the
   name he used most. Travel and get ready use their medians too. Today `fixedBlocks` (used again by `commitNightPlan`) keeps a fixed
   block's length only when it is marked `byHand`, so a drafted median would be reset to the default on save: extend
   `fixedBlocks` to accept the history lengths (with their source) rather than marking them as hand edits. Fewer than 3:
   today's defaults, unchanged.
3. Everything the existing draft guarantees still holds: the sleep lock in `commitNightPlan`, the room line, the
   stale-draft refusal, every block editable, nothing stored before ADD TO MY NIGHT.
4. One quiet source line on the draft: "Drafted from your last 4 second nights." or "Defaults: 2 of 3 nights saved so
   far." Tapping it lists the nights used (date and shift position only).
5. If DN-3 has merged, standing orders apply after this step (DN-3 owns that).

## Excluded
No forecast of how the night will go (idea 9, later), no Delta wording or model call, no change to the Engine, the
recommendation or the sleep anchor's source.

## Done when
Unit tests with made-up nights: 4 matching second nights draft their medians and say so; 2 matching nights draft
today's defaults and say how many are saved; a debrief actual beats its planned time; a night off never borrows a work
night. 360 px screenshots of the draft with each source line.

REUSE: `runPositions`, `NIGHT_PLAN_SET`, the debrief's records, the draft sheet. OWN: the matching rule and medians.
BUILD FROM SCRATCH: `nightHistory.ts` only.
