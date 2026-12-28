# GRAYSON-NIGHTPLAN-DELTA-001 — Delta plans the night (Night Loop piece 1b, 2026-12-28)

**Authority:** Gavin, 2026-12-28, "Build the Night Loop" (relayed): piece 1 is the 16:30 briefing. This adds the
talk-it-through half of `docs/agent/GRAYSON-NIGHTPLAN-001.md` Part 1 (items 1, 2, 3 and 6) to the plan sheet that merged
in #1094.

## What it does
- **PLAN MY NIGHT** in Delta's sheet fills "Plan my night. Tonight I want to " for him to finish, by voice or typing.
- Delta answers with **one `night_plan` card** (`autonomy: "confirm"`, label OPEN): only what he said he wants (meal,
  workout, nap, task, other), each with a start and a length.
- Before the card shows, BEYOND builds the whole night (`proposeNightPlan`). His shift, travel, get ready and sleep
  always come from BEYOND's own data, never from Delta's words: the tool can't even name those kinds, and parse drops
  them. A block he already set by hand stays, and a Delta block of the same name doesn't replace it.
- A block inside his sleep, or a time that isn't a clock time, goes back to Delta as words instead of a card, with his
  sleep and shift times, so Delta proposes again. Nothing is ever planned over sleep.
- **OPEN** goes to TODAY and opens TONIGHT'S PLAN with the card's blocks ("From what you told Delta, with your shift and
  sleep around it."). He changes anything there. **ADD TO MY NIGHT** is still the only write, with UNDO for 10 s.
- A card made before his shift or sleep changed keeps its old context key, so ADD TO MY NIGHT says tonight changed.
- **On the lived-day bar:** once added, his own blocks still ahead are drawn as grey outlined marks (`TONIGHT_PLAN`),
  listed as "(tonight's plan)" in THE NIGHT SO FAR. The shift and sleep are already on the bar. No red.

## Not in this piece
Re-proposals that keep his hand edits on the card itself beyond the same-name rule, the eating window tie (Part 3), and
anything after the shift (piece 2: the 06:00 debrief).

No Dexie change; no new event (it writes the `NIGHT_PLAN_SET` from #1094).
