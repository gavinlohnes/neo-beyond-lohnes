# GRAYSON-DELTA-KNOWS-001: what Delta knows, on one page (DN-2)

- **Status:** locked (Gavin, 2026-12-28 07:04Z, main chat: **"Queue the Delta builds"**, queuing
  `docs/agent/briefs/delta-next/DN-2-what-delta-knows.md`; restarted 2026-12-30 and 2027-01-01 ("Post it and go", with
  DN-2 in the plan he approved).
- **Lane:** PROTECTED (Delta's context and how it's shown). Reads only: no new event, store or Dexie version, no Engine
  change, no new write path.

## Decision
- YOU › MEMORY is WHAT DELTA KNOWS: one page, not a second list. Four groups, in order, each with its count: standing
  orders (a direction or constraint with a time rule, chosen nights or a last day), memories, learnings he kept or
  narrowed that still stand, corrections. Every active memory shows once.
- Everything he stopped, and every learning he dropped, sits in one closed "Dropped" row at the end, with RESTORE &
  CONFIRM (memories) or UNDO (learnings). A focused memory there opens the row.
- Every line keeps the actions its record already has: CORRECT MEMORY, CONFIRM AGAIN, NO LONGER RELEVANT / STOP USING
  for memories and orders; KEEP, NARROW, NOT TRUE, DROP and UNDO for learnings (the existing `LearningAnswer`).
- Each memory line says whether Delta reads it, by the context's own rules (`memoryReach`): personal facts "Delta reads
  this" unless What Delta reads keeps them out; every other memory "only when you turn personal on in Delta"; an ended
  order "no longer". The standing-order line no longer says "Delta reads this" (the DN-3 review's follow-up), so no line
  claims Delta reads what he hasn't shared.
- One line at the top: how many items Delta can use now, how many more with personal on, and a link to What Delta reads.
- Under a Delta answer that cited one of his memories, orders or learnings with `[[key]]`, one quiet line:
  `Used: your order "No lifting after 04:00", 1 memory.` Each name opens its line on this page. The only prompt change
  asks Delta to cite memories, orders and learnings it used, the same way it cites records.

## Brief point read differently
- The brief's point 5 ("items What Delta reads keeps out never appear here unless personal is on") would hide his own
  memories from the only page that edits them. This page lists every memory and says plainly when Delta doesn't read
  it; Delta's context is unchanged. Hiding would remove a capability, which needs his approval.

## Leverage gate
- **REUSE:** `memory.ts` commands and `MemoryPanel`'s rows and editor, the learning lifecycle and `LearningAnswer`, the
  `[[key]]` citations and the sheet's record opener, What Delta reads.
- **OWN:** the grouping, the reach line and the Used line.
- **BUILD FROM SCRATCH:** `application/deltaKnowsQueries.ts` (the read query) only.

## Review of #1118: each line follows its row's own state

Whether Delta reads a memory comes from the row's state on What Delta reads, not only from Never. Personal facts follow
"memories"; every other memory follows "statements": Always reads it in every conversation, Personal only with
personal on, Never not at all. Prep and recovery memories also reach Delta's automatic briefs while "prep_memory" is
Always, and say so ("Delta's automatic briefs read this; in a conversation, only when you turn personal on").
