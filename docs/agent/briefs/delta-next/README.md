# Delta next (planned 2026-12-28, docs only)

Asked by Gavin, 2026-12-28 06:59Z, main chat, on a Delta plan: **"Do your plan and then make it even more ambitious and
huge"**. His earlier word on 06:57Z: "I think delta would be great to advance and work on as well."

**Queued:** Gavin, 2026-12-28 07:04Z (01:04 CT), main chat: **"Queue the Delta builds"**. That queues the four briefs
below for the Night Loop's builder. The full plan (22 ideas, ranked, with what needs his yes) is his Claude Doc
"Delta: the next stage"; only the four January builds are filed here.

Code checked at master `3574862` (after #1101). Delta is Alfred in code. What exists: one memory store with history and
a source on every line (`application/memory.ts`, ONE-MEMORY-001), THAT'S NOT RIGHT corrections (#1038), the learning
notebook (`application/delta.ts`) and its lifecycle (`application/learningLifecycle.ts`), What Delta reads
(`domain/deltaReads.ts`), Delta's cited answers (`[[key]]` sources, `alfredClient.ts`), and Night Loop piece 1, PLAN
TONIGHT (#1094). What's missing is the loop: saved nights don't teach the next draft, his rules aren't applied, and
there is no one place that shows everything Delta knows.

## Ranked (pick order)

| # | Brief | What changes for him | Size | Lane |
|---|---|---|---|---|
| 1 | DN-1 `DN-1-drafts-from-your-nights.md` | PLAN TONIGHT starts from his own similar nights instead of fixed defaults, and says so | M | PROTECTED (how the plan is drafted) |
| 2 | DN-2 `DN-2-what-delta-knows.md` | One page under YOU lists every memory, kept learning, standing order and correction Delta uses, each editable; Delta's answers name what they used | M | PROTECTED (Delta's context) |
| 3 | DN-3 `DN-3-standing-orders.md` | His own rules, said once, shape every night draft; a rule can end on a date | M | PROTECTED (memory payload, plan drafting) |
| 4 | DN-4 `DN-4-heads-up.md` | The 16:30 briefing carries at most one heads-up about the next 7 days, or nothing | S | PROTECTED (TODAY composition) |

## Order and overlaps

- All four wait for Night Loop pieces 2 and 3 (the 06:00 debrief and Delta notices, build order row 15) to merge,
  because DN-1 reads the debrief's actuals and DN-4 sits in the same TODAY files.
- Then DN-3, DN-1, DN-2, DN-4: DN-1 applies DN-3's orders to its draft, and DN-2 lists DN-3's orders. If DN-3 stalls,
  DN-1 ships without orders and DN-3 adds them.
- One TODAY PR open at a time (DN-1 and DN-4 touch `TonightPlan.tsx`). `application/nightPlan.ts` is the Night Loop's:
  add functions, don't change existing ones without its builder's word (the same rule Sprint rule S3 sets for TRAIN).
- Builder: the Night Loop's builder (Claude Code), or the builder the main chat names. One PR per brief, an independent
  exact-head review, green CI, 360 px screenshots and a phone check of three taps or fewer. Builders merge under
  Gavin's 2026-12-25 "Merge with out me" while it stands.

Kept out (his never list): no scores, streaks or guilt; nothing planned over sleep; nothing done without his tap; no
record about other people; Inside stays out of Delta unless personal is on, never in automatic runs; no new model calls
for these four (they're rules over his records); no Google Calendar writes (1.1, needs his yes).

Repo is public: briefs and tests use made-up data only. His real rules, times and nights stay on his phone.
