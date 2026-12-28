# DN-3: standing orders, with end dates

- **Authorization:** as Delta next (Gavin, 2026-12-28 06:59Z); queued: Gavin, 2026-12-28 07:04Z, main chat: **"Queue the
  Delta builds"**. This builds GRAYSON-NIGHTPLAN-001 L7b's Part 10 (standing rules) as its own PR, ahead of the rest of
  L7b.
- **Lane:** PROTECTED (two optional fields on the `MEMORY_RECORDED` payload; how the plan is drafted). No new table, no
  Dexie version; every older event still parses.
- **Starting commit:** latest `origin/master` after Night Loop pieces 2 and 3 merge.
- **Builder:** the Night Loop's builder. Branch `claude/dn-3-standing-orders`.
- **Files:** `src/domain/memory.ts`, `src/application/memory.ts` (schema: optional fields only), a new pure module
  `src/application/standingOrders.ts`, `src/application/nightPlan.ts` (new functions; the draft calls them),
  `src/application/alfred/alfredActions.ts` (one proposal kind), `TonightPlan.tsx` (the "per your order" mark), tests.

## Today
- Memory kinds already include `DIRECTION` and `CONSTRAINT`, but nothing applies them to a plan; Delta only reads them
  as context.
- L7b Part 10 (standing rules) is briefed but unbuilt.

## Build
1. A standing order is a `DIRECTION` or `CONSTRAINT` memory with two new optional fields: `until` (a date; the order
   ends after it) and `scope` (`WORK_NIGHTS`, `NIGHTS_OFF`, a shift position, or all). Both editable with CORRECT MEMORY; UNDO as
   for any memory.
2. He adds one by typing it on DN-2's page (or the memory form until DN-2 lands) or by telling Delta, which proposes
   it as a card he confirms (one new proposal kind; nothing saved without his tap).
3. `standingOrders.ts` (pure) reads an order as a time rule when it can: no block of a kind before or after a time, or
   nothing inside a window, on the nights its scope covers. The night draft applies those rules after the defaults or
   DN-1's history, moves the block to the nearest time that fits (never into sleep), and marks it "per your order:
   <his words>". If a block can't fit anywhere tonight, it's left off with one line saying which order did it. A hand edit on
   a block beats an order for that night (Part 10), and the block loses its "per your order" mark.
4. An order it can't read as a time rule is never dropped silently: it goes to Delta as context, and DN-2 shows it as
   "Delta reads this; the draft can't apply it."
5. On the first draft after an order's `until` date, the order leaves the draft and Delta's context, and the draft says
   once: "Your order about <his words> ended Jan 10."

## Excluded
No orders outside the night plan yet (TRAIN, FUEL and alerts read them later), no orders Delta writes on its own, no
change to the sleep lock or the Engine.

## Done when
Tests with made-up orders: "no lifting after 04:00" keeps the workout before 04:00 on work nights only; an order whose
`until` has passed leaves the draft and is announced once; an order the parser can't read is kept as context and shown
as such; old `MEMORY_RECORDED` events without the new fields still parse. 360 px screenshots of a marked block and the
ended line.

REUSE: memory kinds, commands and history, the Delta proposal card, the draft sheet. OWN: the time-rule reader and
the scope. BUILD FROM SCRATCH: `standingOrders.ts`.
