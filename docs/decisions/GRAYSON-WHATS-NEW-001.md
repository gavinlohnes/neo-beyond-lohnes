# GRAYSON-WHATS-NEW-001 — What's new on TODAY (2026-12-28)

**Authority:** Gavin, 2026-12-28, "Add both", answering his relay's offer of a Friction button and a "What's new" card.

## What it is
- After an update, TODAY shows one quiet card, WHAT'S NEW, with what changed in plain words: up to three updates,
  each with its date, then "And N earlier updates." if there are more. It is grey-edged, never red, and has no count
  and nothing to do. **CLOSE** hides it on this phone until the next entry.
- It sits above ORIENT TODAY, and hides during a workout, a reset or SHIFT DOWN.
- A new phone (the welcome not yet seen) starts with nothing to show, and saves that, so its second open stays quiet: the
  welcome comes first. A phone that used BEYOND before this card existed gets the recent updates once (three, then
  "And N earlier updates.").
- Dates are the day it merged in his time (Central).

## The changelog
- `src/domain/whatsNew.ts`, newest first. **Every merge that changes what Gavin sees or does adds one entry** with the
  next id, the merge date and one to three plain lines (each 160 characters or fewer; a test holds this). Builders write
  for him, not for reviewers: no PR numbers, row ids or file names.
- What he closed is per phone (`beyond.whatsNew.seen.v1`, device bookkeeping like the welcome's flag): never an event,
  never in a backup. No Dexie change.
