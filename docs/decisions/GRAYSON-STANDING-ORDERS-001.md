# GRAYSON-STANDING-ORDERS-001: standing orders, with end dates (DN-3)

- **Status:** locked (Gavin, 2026-12-28 07:04Z, main chat: **"Queue the Delta builds"**, queuing
  `docs/agent/briefs/delta-next/DN-3-standing-orders.md`; restarted 2026-12-30: "then the four Delta builds DN-1 to DN-4").
- **Lane:** PROTECTED. Two optional fields on the `MEMORY_RECORDED` payload (`until`, `scope`) and how tonight's plan is
  drafted. No new table, no Dexie version, no Engine change; every older event still parses.

## Decision
- A standing order is a `DIRECTION` or `CONSTRAINT` memory. `until` (YYYY-MM-DD) is the last lived day it applies;
  `scope` is `WORK_NIGHTS` or `NIGHTS_OFF` (absent means every night). Any other kind refuses them, on save and on read.
  CORRECT MEMORY changes or clears them; every other action carries them forward, as `via` and `about` already are.
- `application/standingOrders.ts` (pure) reads his words as a time rule when they name a kind of block and a clock time:
  "no X after T" (the block ends by T), "no X before T", "nothing/no X between A and B". Kinds: lifting/workout,
  meals/eating, naps, tasks/chores, nothing/anything. A bare hour ("after 4") isn't read: too vague to plan by.
- The night draft applies the orders in force after its defaults: a flexible block that isn't his own edit and breaks
  an order covering tonight moves to the nearest 5-minute start that keeps every such order and overlaps nothing else
  (never his sleep or his shift), and its source reads "per your order: <his words>". With nowhere to go it is left off
  with one line naming the order. A hand edit beats an order and drops the mark. Delta's own night card is his ask for
  that night and is left as he asked.
- Words it can't read stay Delta's context (with the personal opt-in, as before), labelled "the plan draft can't apply
  it"; MEMORY shows "Delta reads this; the draft can't apply it". DN-2's page will list them the same way.
- After `until`, the order leaves the draft and Delta's context. The next draft within a week says once (per device):
  "Your order "<words>" ended Oct 26."
- Delta gets one new confirm card, `standing_order`: it saves a CONSTRAINT only when he taps SAVE.

## Not in this slice
- A shift position as a scope (first night of a run, last night): left for DN-1, which reads his runs of nights.
- Orders outside tonight's plan (TRAIN, FUEL, alerts), and orders Delta writes on its own.

## Leverage gate
- **REUSE:** memory kinds, commands, history and CORRECT MEMORY; the Delta confirm card; the night draft and its sheet.
- **OWN:** the time-rule reader, the scope, and where a moved block lands.
- **BUILD FROM SCRATCH:** `standingOrders.ts`: a few fixed phrasings over his own words, no model call.
