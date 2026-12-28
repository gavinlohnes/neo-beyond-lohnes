# TRAIN deep pass (planned 2026-12-28, docs only)

Asked by Gavin, 2026-12-28 04:47Z, main chat, approving "a TRAIN deep pass". His earlier words: TRAIN should "do more
than just those 3 apps. This is my all in one app" (2026-11-25) and "Grayson will be the only app I need to use for my
work outs" (2026-12-07).

Code checked at master `a3d2f1f` (after #1092). Filed in the repo at `00f4165`. The Dec 25 audit (`grayson/train-audit-2026-12-25.md`) is almost fully
built: weekly sets per muscle (#943, #1046), rep records (#946), gym equipment (#955, #1001), "Go easy on" (#973-#989),
progression rule (#948), own photo (#957), lift chart (#939), last trained (#894), rest alert locked (L2), workout
cards (#889), supersets (#877). Lifting on the phone is at or past Hevy/Strong. What's thin is everything around the
lifting: running stops at week 9, the week holds lifts only, cardio for the cut isn't planned, and moves have no pictures.

**All four approved:** Gavin, 2026-12-28 05:02Z (23:02 CT Dec 27), main chat: **"Queue all four"**.

## Ranked (pick order)

| # | Brief | What changes for him | Size | Lane |
|---|---|---|---|---|
| 1 | TDP-1 `TDP-1-run-phase-two.md` | After week 9 the run plan keeps going: an 8-week phase aimed at his own 1.5-mile target, with intervals and pace from his Garmin runs | M | PROTECTED (stored plan, standards link) |
| 2 | TDP-2 `TDP-2-one-training-week.md` | WEEK PLAN shows runs and cardio beside lifts on his Week A/B, so he sees and moves the whole training week in one place | M | PROTECTED (stored week plan) |
| 3 | TDP-3 `TDP-3-cardio-for-the-cut.md` | Planned cardio sessions (incline walk, bike, stair, rower) as workout cards with the run cues, for the cut | M | FEATURE if it reuses the run session store as is; PROTECTED if a new session kind is stored |
| 4 | TDP-4 `TDP-4-exercise-pictures.md` | Every library move shows two pictures of the movement in HOW TO, SWAP and ADD EXERCISE | M | PROTECTED; lifts HOWTO-001's "No images" for the library (approved) |
| - | Already briefed, build first (cheap, ready): volume records (`docs/agent/GRAYSON-TRAIN-AFTER-DEC29.md` item 1, S) and the block review's muscle split (`GRAYSON-BLOCK-SPLIT-001`, S), both `src/engine/**`, both before the Jan 3 block review | | S each | PROTECTED |

Runner-up, not briefed again: assisted chin-ups and dips (draft #958, cross-lane, skipped). Worth reopening only if his
gym's assisted machine is in his routines.

Kept out (locked): no Strong/Hevy import, no heavy check sets, no scores/streaks/guilt, no training widget, start
buttons red, everything editable with UNDO.

## Order and overlaps

- First: volume records, then block split (before the Jan 3 block review). Then TDP-1, TDP-2, TDP-3 in that order (TDP-2 reads TDP-1's
  runs; TDP-3 reuses both). TDP-4 can run beside TDP-1 (different files).
- Builder: TRAIN's builder (F1, or the Claude Code builder the main chat names). One builder per brief. One PR per brief, independent exact-head review, 360 px
  screenshots, a phone check of three taps or fewer.
- Health Bridge: none of these needs a Bridge change (the run cue payload already carries each cue's own words). If a
  builder finds one is needed, rule S1 holds: F2's fast-timer Bridge PR goes first.
- The held INSIDE and habit PRs (#1043, #1047, #1013) touch no TRAIN file. The Night Loop (Claude Code, TODAY) reads
  `trainQueries.ts` and `TrainWindowLine.tsx`: add new functions only, never change existing ones (rule S3).
- Repo is public: briefs hold no personal numbers. His real target times stay on his phone.
