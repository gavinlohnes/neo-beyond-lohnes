# DN-2: what Delta knows, on one page

- **Authorization:** as Delta next (Gavin, 2026-12-28 06:59Z); queued: Gavin, 2026-12-28 07:04Z, main chat: **"Queue the
  Delta builds"**. His standing rule: "I should be able to edit and tweak or correct everything in this app."
- **Lane:** PROTECTED (Delta's context and how it's shown). No new store, no Dexie version.
- **Starting commit:** latest `origin/master` after DN-3 merges (it lists DN-3's orders; without DN-3, build the other
  three groups and leave a fourth group for DN-3 to fill).
- **Builder:** the Night Loop's builder. Branch `claude/dn-2-what-delta-knows`.
- **Files:** a new section component `src/ui/screens/more/WhatDeltaKnows.tsx` that YOU › MEMORY (`MoreScreen.tsx`) shows
  in place of its memory list, no new screen or tab (NAV-001), a read
  query `src/application/deltaKnowsQueries.ts`, `src/ui/components/AlfredSheet.tsx` (the Used line), tests. Check the
  P-SHARED lane's open PRs on `AlfredSheet.tsx` first (rule S7).

## Today
- Memories live in one store with history and a source on every line (`application/memory.ts`), shown in
  `MemoryPanel` inside YOU › MEMORY (`MoreScreen.tsx`), LIFE, Personal understanding, work preparation and TRAIN recovery.
- Learnings and his answers to them live in `delta.ts` and `learningLifecycle.ts`, shown in Delta's notebook.
- Corrections from THAT'S NOT RIGHT are `CORRECTION` memory facts (#1038).
- Delta cites the records it used as `[[key]]` sources, drawn as chips in `AlfredSheet.tsx`.
- No page shows all of it together, and an answer doesn't say plainly which memories it leaned on.

## Build
1. YOU › MEMORY grows into WHAT DELTA KNOWS (one page, not a second list beside it): four groups, in this order: standing orders (DN-3), memories (with their source line,
   "You told Delta, Nov 3"), learnings he kept or narrowed (with their count), corrections. Dropped and retired items
   don't show; a closed "Dropped" row at the end opens them, each with RESTORE.
2. Every line has the actions its record already supports, through the commands that already exist: CORRECT MEMORY and
   no-longer-relevant for memories and orders (RESTORE & CONFIRM to bring one back), the lifecycle's NARROW, NOT TRUE, DROP and
   UNDO for learnings. No new write path.
3. One line at the top: how many items Delta can use, and that What Delta reads controls the rest (link).
4. Under a Delta answer whose cited sources include a memory, an order or a learning, one quiet line: "Used: your
   order about late lifting, 1 memory." Tapping a name opens its line on this page. Built from the `[[key]]` sources
   already cited, no new model call and no prompt change beyond asking it to cite memories it used.
5. Inside items and anything What Delta reads keeps out never appear here unless personal is on, the same rule as
   Delta's context.

## Excluded
No new kind of memory, no automatic remembering, no score of how much Delta knows, no export (the backup already
carries all of it).

## Done when
Tests with made-up records: every memory, kept learning and correction visible elsewhere appears here once; a correction and
RESTORE & CONFIRM round-trip; a dropped learning moves to Dropped and its UNDO brings it back; an answer citing a memory shows the
Used line and one citing none shows nothing. 360 px screenshots of the page and the Used line.

REUSE: `memory.ts` commands, the lifecycle commands, `MemoryPanel`'s rows, the `[[key]]` citation chips, What Delta
reads. OWN: the page's grouping and the Used line. BUILD FROM SCRATCH: the read query only.
