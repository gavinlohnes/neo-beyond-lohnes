# GRAYSON-BLOCK-REVIEW-001 — the block review, finished: what happened, at most 3 changes, Accept / Edit / Keep

- **Authorization:** Gavin, 2026-12-02 21:41 CT, in the planning project's chat. Asked whether to build the block
  review screen (row L8) before his Jan 2 review or later, he answered **"Build it before Jan 2"**. The shape comes from
  earlier talks in that chat (Nov 30, Round 9 research): one screen, at most 3 suggestions, each with Accept, Edit or
  Keep; no maintenance-calorie option (he turned down a maintenance week, PLATEAU-001). His pace pick, 2026-11-29:
  **"Let Delta set it"**, 0.5–1% of body weight a week, adjusted at each block review. His standing rules: **"I should
  be able to edit and tweak or correct everything in this app"**; Delta never acts without his yes; always says why; no
  scores, streaks or guilt. **Merging this brief approves the scope and the defaults below**, each marked as his to
  change.
- **Order follow-up:** Gavin, 2026-12-08, moved L8 ahead of L12 and assigned Codex sole ownership until merge; later that day Codex ran out of usage and Gavin moved L8 to Claude Code through merge (see Builder). L12 adds the rough-week display. L11 permanent swaps end the old lift comparison at the swap and start the replacement comparison with its first session.
- **Lane: PROTECTED.** Programme dosage, the weight-loss pace, a new event type and a payload validator. No Dexie
  version, no new table, no Engine progression change, no TODAY change, no Health Bridge change, no new dependency or
  provider. One PR, green CI, a fresh-context reviewer's exact-head PASS, and **Gavin merges**.
- **Starting commit:** written against `79b99b8` (master after #789). Starts only after L6a and L9c have merged.
  Implementation started from fresh origin/master at `d247975c7c3fdb4ecc5b97b6dc44f98871d673dd`.
- **Builder:** Claude Code ("Project GRAYSON TRAIN builder") from 2026-12-08, through merge (Gavin: Codex ran out of
  usage and stays off L8). Codex "Audit GRAYSON Launch 1.0 Status" built it up to `f975f33`. One builder at a time. Branch `codex/grayson-block-review-001`, [PR #817](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/817). **Reviewer:** a fresh-context reviewer,
  never the builder.
- **Order:** row **L8** in [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md): after L9c, ahead of L1. See "Why this slot".
- **Must merge by:** Mon Dec 28, so he can phone-check it before his review on Sat Jan 2 (block Mon Dec 7 to Sun Jan 3).

## Objective and benefit

The block review already exists (T5, [GRAYSON-BLOCK-CYCLE-001](GRAYSON-BLOCK-CYCLE-001.md), #746): on the block's
last day Delta offers it, TRAIN shows five number lines and up to three changes, each **ACCEPT** or **SKIP**. It has
four gaps that matter for his first review on Jan 2:

1. **It ignores the cut.** It shows weight start to end but never sets it against his lifts or his pace, so the one
   decision Delta was given at block review (his pace) has no place on the screen.
2. **It reads lifts wrong at the end.** The "end" window is the block's last 7 days, which is the lighter last week
   when that ran, and a small move reads as up or down when it is noise.
3. **He can't shape a suggestion.** It's take it or skip it. A swap can't go to a different move; a weight drop can't be
   5% instead of 10%.
4. **Nothing is kept.** SKIP and the review vanish when the screen closes. Delta can't see what he decided, and he
   can't reopen it.

After this, the review is one screen he finishes in under 5 minutes:

- **Two quick taps first** (each skippable): any lift that bothered a joint, and any lift he didn't like.
- **What happened:** his sessions, each main lift **up, held or down** (with a noise band), weight loss **per week
  against his pace**, sleep, stalls and focus, each with its numbers.
- **What I'd change:** at most 3 suggestions, each with a one-line reason and **ACCEPT**, **EDIT** or **KEEP AS IS**.
  The pace is one of them: slower when his lifts fell while he lost faster than planned, faster when his lifts held,
  protein was met and he was on pace (never above 1% a week).
- **Next block:** length, lighter last week, focus and start date, prefilled, changed in one tap.
- **Saved:** every answer and decision is kept as he taps, reopens from TRAIN as a past review, and Delta reads it.

## What already exists (checked on `79b99b8`)

- `src/engine/blockReview.ts` (pure): `buildBlockReview` → at most 5 lines and 3 suggestions, kinds `SWAP`, `DROP`,
  `FEWER_DAYS`, `KEEP`, `ADD_SET`, ranked stalls, sessions, keep, focus. `estimatedOneRepMax` is Epley, sets of 1–12
  reps, as `plates.ts` and `strengthReview.ts`.
- `src/application/trainingBlock.ts`: `getBlockReview` gathers sessions, planned days, main lifts (each routine's first
  exercise; best e1RM in the block's first 7 days vs its last 7), stalls (`deloadStall`, light-week sessions left out),
  trend weight (weekly averages, only with weigh-ins in both weeks) and focus sets; `acceptBlockSuggestion` and
  `undoBlockSuggestion` save through ROUTINE-EDIT, WEEK-PLAN or the block with UNDO; `nextBlock`.
- `src/ui/screens/train/BlockCycle.tsx`: TRAIN Progress's block, `BlockReviewScreen` with ACCEPT and SKIP (SKIP is
  screen state only), Block settings with reset.
- `src/application/coachCards.ts`: the last-day Delta card "Your block ends today. Review it?".
- `src/domain/workout/trainingBlock.ts`: `TrainingBlock`, `BlockSettings`, `DEFAULT_BLOCK_SETTINGS`;
  `persistence/trainingBlockValidation.ts` validates `TRAINING_BLOCK_SET`.
- `src/application/workoutChanges.ts`: `getSameMuscleMove` (one move) and `getSwapSuggestions` (a ranked list).
- **From L6a (must be merged first):** `engine/strengthGuardrail.ts` (the pace step and floor, sessions that don't
  count), `application/strengthGuardrailQueries.ts`, and the guardrail's settings in the `plateau` object on
  `NutritionTargets` (On/Off, step 0.25, floor 0.5%). The pace is `weightChangeTargetPercentPerWeek`, saved through
  `saveNutritionTargets` with UNDO.
- **From L9b and L9c (must be merged first):** removed and re-timed workouts and back-logged workouts, read through the
  session readers (including `trainingBlockState.ts`), so the review counts the sessions he actually did.

## What he sees

### 1. Two quick taps (before the suggestions)
- **"Any lift bother a joint?"** **NONE** (one tap), or **PICK LIFTS**: the exercises he trained this block, tick any.
- **"Any lift you'd rather not do?"** Same two buttons.
- **SKIP QUESTIONS** answers both with none. Each question has its own On/Off in Block settings (default On).
- Food logging and sleep are not asked: GRAYSON already has them (L6a's logging check; Garmin sleep). Asking less is
  the point.
- His answer wins over the numbers: a lift he marks for a joint is never suggested "keep" because its e1RM rose.

### 2. What happened (one card, at most 6 lines, each with its numbers)
1. **Sessions:** "15 of 16 planned (94%)." As today.
2. **Main lifts:** each main lift's estimated max, week 1 vs **the last full week** (the week before the lighter last
   week when that ran, else the last week), with **up**, **held** or **down**. Inside the noise band (**±2.5%**, his
   setting, 1–5%) it reads "held". Labelled "estimated". Example: "Bench 228 → 231 lb (held). Squat 270 → 284 lb (up)."
3. **Weight and pace:** trend weight start to end and the loss **per week as % of body weight, against his pace**:
   "Trend 214.2 → 207.9 lb, about 0.74% a week (your pace 0.75%)." Shown only with weigh-ins in week 1 and the last
   week, as today. When L6a's logging check failed in 2 or more of the block's weeks, it adds "Food was partly logged
   in 2 weeks."
4. **Sleep** (only when Garmin sleep covers at least half the block's days): "Sleep averaged 6.8 h a day (Garmin).
   2 of 4 weeks under 6.5 h." The 6.5 h line is his setting (5–8 h).
5. **Stalls:** as today ("none" or the lifts with 4 sessions without a record).
6. **Focus:** as today, only with a focus set.

Then at most one closing line, from the facts, never a grade:
- Every main lift rose and sessions were on plan (today's `KEEP` rule): **"Nothing needs changing. Your routines carry
  into the next block."** This replaces the `KEEP` suggestion, so it no longer takes a slot.
- Otherwise, no main lift down while losing at or under pace: **"Strength held while you lost weight. That's what a cut
  is for."**
- Otherwise no closing line.

### 3. What I'd change (at most 3, ranked, each with a one-line reason)

| Rank | Kind | When | Suggestion | Edit |
|---|---|---|---|---|
| 1 | `JOINT` | He marked a lift for a joint | Swap it for a same-muscle move (or, with none, start it 10% lighter). Why: "You said it bothered a joint." | Pick from up to 3 same-muscle moves, or a lighter %, or keep it |
| 2 | `PACE` | At least **2** main lifts **down** (or every main lift down when fewer than 2 have data) **and** the block lost faster than his pace | Slow the pace by L6a's step (0.25 points), never below L6a's floor (0.5%). Why: "Bench and squat fell while you lost 1.1% a week, faster than your 0.75%. Slowing keeps the muscle." | The pace, 0.5–1.0%, prefilled |
| 2 | `PACE` (faster) | No main lift **down**, protein met its target on at least 5 of 7 logged days across the block (F3's reads), the block lost between half his pace and his pace, the pace is under 1.0%, **and** L6a's strength guardrail didn't fire in the block's last 2 weeks | Speed up by L6a's step (0.25 points), **never above 1.0%**. Why: "Lifts held and protein was on target while you lost 0.6% a week. You can go to 0.75% if you want." | The pace, 0.5–1.0%, prefilled |
| 3 | `SWAP` / `DROP` | A stall (today's rule) | As today | Pick from up to 3 moves; or the drop, 5–20% |
| 4 | `FEWER_DAYS` | Sessions under 75% (today's rule and evidence floor) | As today | Pick which day becomes rest |
| 5 | `DISLIKE` | He marked a lift he'd rather not do, and a same-muscle move exists | Swap it. Why: "You said you'd rather not do it." | Pick from up to 3 moves, or keep it |
| 6 | `ADD_SET` | A focus area under its range (today's rule) | As today | Sets to add, 1–3 |

- **ACCEPT** (red, the one main action on each row) saves through the existing paths with UNDO: routines through
  ROUTINE-EDIT, days through WEEK-PLAN, a lighter start through the block, the pace through `saveNutritionTargets`.
- **EDIT** opens the row's one choice inline (the table's last column), prefilled with the suggestion; **SAVE** applies
  it the same way, with UNDO.
- **KEEP AS IS** writes nothing to routines, the plan or targets. It is saved as his answer, and Delta doesn't re-suggest
  that change in chat during the next block.
- No answer changes nothing.
- **PACE** follows L6a's guardrail settings: when the guardrail is Off, no `PACE` suggestion. No pace set: compare
  against 1.0% and offer "Set your pace to 0.75%" (L6a's rule). The slower and faster rows can't both fire; at most one
  `PACE` row shows. It never suggests a pace above 1.0%, a calorie cut beyond what the pace sets, a maintenance week or
  a refeed. Calories follow the pace through the existing weekly
  proposal.
- **Evidence floor:** no suggestion rests on one session. `PACE` needs weigh-ins in week 1 and the last week and at
  least 3 finished weeks. A lift's "down" needs a best set in both windows.
- **Thresholds** ("2 lifts", the noise band, 75%, 10%) are in Block settings with reset; the pace step and floor stay
  in TARGETS with L6a's guardrail, read from there, not copied.

### 4. Next block (bottom of the same screen)
- Prefilled from this block: **length** (4–6), **lighter last week** (On/Off), **focus** (0–3), and **start**: **next
  Monday** or **a week later**.
- Under "a week later": "A full week off cost strength in the one trial that tested it (Coleman 2024). A lighter week
  keeps the weights." Under lighter last week Off: nothing; it's his call.
- **START NEXT BLOCK** is today's NEXT BLOCK with these four values, one event with UNDO.

### 5. Kept, and reopened
- Every answer and decision is saved the moment he taps it, so closing halfway keeps what he did.
- TRAIN Progress gets **PAST REVIEWS** (newest first, one line each: "Dec 7 – Jan 3 · 2 accepted, 1 kept"). A past
  review opens read-only with his answers, the lines and each decision; he can add or change **one note** ("For next
  block: …") and remove the review (UNDO).
- Until the next block starts, he can change any decision: ACCEPT then UNDO, or KEEP then ACCEPT. After that, changes go
  through the normal routine, plan or target editors.

### 6. Delta
- The last-day card stays, its copy updated: "The review shows what happened, your pace, and up to three changes you
  accept, edit or keep."
- Delta's weekly review (`alfred/alfredReview.ts` `reviewContext`) gets one fact line from the latest saved review:
  the decisions and his note. Delta may explain them, never re-suggest a kept change, a pace above 1.0% or a
  maintenance week, and never applies anything.

## Gavin's choice: the pace goes both ways

Asked with this brief whether the review should ever suggest a faster pace, Gavin answered **"2 Both ways"**
(2026-12-02 21:48 CT), the option worded "Both ways, never above 1% a week". So `PACE` offers slower or faster (table
above). A faster pace needs held lifts, protein on target and an on-pace block, is blocked whenever L6a's strength
guardrail fired late in the block, never goes above 1.0%, and always waits for his ACCEPT or EDIT.

## Why this slot (after L9c, ahead of L1)

- **It needs L6a.** The `PACE` suggestion reads L6a's guardrail settings, step and floor; building it before L6a means
  copying that rule.
- **It should follow L9.** L9b changes how every reader counts removed and re-timed workouts (including
  `trainingBlockState.ts`), and L9c adds workouts logged after the fact. The review counts sessions and best sets, so
  on top of L9 it counts what he really did, and none of its files are reworked twice. L9b, L9c and L8 all touch TRAIN,
  so running them one after another keeps two builders off the same files.
- **It must beat Jan 2.** Ahead of L1–L5 (six PRs) it lands around mid-December, with time for review, his merge and a
  phone check. **Fallback:** if L9c hasn't merged by Fri Dec 18, L8 goes next (after whatever PR is open then), so it
  still merges by Dec 28.
- **L6b changes:** PLATEAU-001 section 9's "block review gets a `PACE` suggestion" is built here instead. L6b reuses
  it and doesn't touch `engine/blockReview.ts` or `application/trainingBlock.ts`. Merging this brief records that
  amendment; the L6b row in the build order says so.

## Scope

- `src/domain/workout/trainingBlock.ts`: `BlockSettings` gains `noiseBandPercent` (2.5), `liftsDownForPace` (2),
  `shortSleepHours` (6.5), `askJoint` and `askDislike` (true); `TrainingBlock` gains the next-block start choice only
  through `nextBlock`'s input. Older settings read with these defaults.
- `src/domain/common/types.ts`: `BLOCK_REVIEW_SAVED` event `{commandId, blockStartDate, through, answers: {joint:
  exerciseId[], dislike: exerciseId[]}, decisions: {suggestionId, kind, text, why, decision: "ACCEPTED" | "EDITED" |
  "KEPT", applied?: {eventId | weekChanges | targetsEventId}}[], note?: string, removed?: boolean, undoesEventId?}`.
  Latest per `blockStartDate` wins. No Dexie version (the event log).
- `src/persistence/trainingBlockValidation.ts`: validate the new payload and the new settings keys; older backups and
  events import unchanged. Read `.claude/rules/persistence.md` first.
- `src/engine/blockReview.ts` (pure): the windows (last full week), the noise band and up/held/down, per-week loss and
  pace, the sleep line, the closing lines, `JOINT`, `PACE`, `DISLIKE`, edit choices on each suggestion, the new
  ranking, `KEEP` moved to a line. Inputs gain answers, pace, guardrail settings (from L6a), sleep days, logging-check
  weeks. Still applies nothing.
- `src/application/trainingBlock.ts` (+ a new `application/blockReviewHistory.ts` if cleaner): gather the new inputs,
  save `BLOCK_REVIEW_SAVED` on each tap, accept and edit for the new kinds (the pace through
  `saveNutritionTargets`), list and open past reviews, `nextBlock` with the start choice.
- `src/ui/screens/train/BlockCycle.tsx` (split the review into `BlockReview.tsx` if it grows) + CSS: the questions, the
  card, the rows with ACCEPT / EDIT / KEEP AS IS, next block, PAST REVIEWS, the new settings.
- `src/application/coachCards.ts`: the card's copy only. `src/application/alfred/alfredReview.ts`: the fact line.
- `src/ui/screens/history/historyCopy.ts`: History lines for the new event.
- Docs: `docs/decisions/GRAYSON-BLOCK-CYCLE.md` gets a dated amendment section; `docs/agent/CURRENT_CHECKPOINT.md`;
  the build-order row moves to Done with the PR number.

## Excluded

A maintenance week, refeed, diet break or any calorie cut from the review; a pace above 1.0% a week; editable
progression rules as sentences (Round 1 proposal, separate); an AMRAP or max-test day; charts beyond the numbers;
comparing him to other people; running blocks; TODAY lines or phone alerts; Garmin HRV or Body Battery (they don't
reach Health Connect); Design 1's look (D1 restyles this screen later; use today's TRAIN styles).

## Files

- **In scope:** the files under Scope, their CSS and tests, `docs/decisions/GRAYSON-BLOCK-CYCLE.md`,
  `docs/agent/screenshots/GRAYSON-BLOCK-REVIEW-001/`.
- **Off limits:** `src/persistence/db.ts`, `engine/progression.ts`, `engine/stall.ts`'s rules,
  `engine/strengthGuardrail.ts` and `targetProposal.ts` maths (read, don't change), `src/ui/screens/today/**`,
  `src/ui/screens/weekly/**`, `NutritionTargetsSettings.tsx`, `android/**`, `package.json`,
  `test-fixtures/protected/**`.

## REUSE / OWN / BUILD FROM SCRATCH

- **REUSE:** T5's review engine, queries, accept and undo paths and settings sheet; `getSwapSuggestions` for the swap
  choices; L6a's guardrail rule, step, floor and settings; `saveNutritionTargets` with UNDO; the event log and History
  copy pattern; the coach-card path. Patterns from Carbon's check-in (a summary he reviews, a kept history), RP's
  progress / practice / replace and its overridable flags, JuggernautAI's end-of-block check-in, Strong and Hevy's
  e1RM trend (Grok Round 9, `grayson/research/ROUND-9-BLOCK-REVIEW-grok.md`).
- **OWN:** the questions, the noise band, the pace rule against his lifts, the ranking, the copy and the defaults.
- **BUILD FROM SCRATCH:** none; no library.

## Defaults and where they come from

| Default | Value | Source |
|---|---|---|
| Suggestions | at most 3 | Gavin (Nov 30) |
| Pace bounds | 0.5–1.0% a week | Helms et al. 2014; Gavin, "Let Delta set it" |
| Pace step and floor | 0.25 points, 0.5% | L6a (his settings in TARGETS) |
| Faster pace gate | protein 5 of 7 logged days; loss between half pace and pace | **mine, no source**; Gavin, "2 Both ways" |
| Noise band | ±2.5% | **mine, no source** (Round 9) |
| Lifts down for PACE | 2 | Round 9 (**mine**) |
| Short sleep | 6.5 h | PLATEAU-001's floor (Nedeltcheva 2010; Tasali 2022) |
| End window | last full week | RP: leave out the deload |
| e1RM | Epley, 1–12 reps | as TRAIN today (`plates.ts`); Brzycki agrees within a few % in this range |
| Week off note | Coleman et al. 2024 | Round 9 |

## Tests

- Windows: with a lighter last week the end window is the week before; without one, the last week.
- Noise band: +2.4% reads held, +2.6% up, −2.6% down; his band edited and reset.
- Pace: 2 lifts down and loss faster than pace gives `PACE` at pace − 0.25, never below the floor; 1 lift down, or loss
  at pace, gives none; guardrail Off gives none; no pace gives "Set your pace to 0.75%"; under 3 weeks or a missing
  weigh-in week gives none. Faster: lifts held, protein on 5 of 7 days and loss between half pace and pace gives pace
  + 0.25, never above 1.0%; a lift down, protein short, loss under half pace or over pace, the pace already 1.0%, or
  the guardrail firing in the last 2 weeks gives none; slower and faster never show together.
- Ranking: `JOINT` > `PACE` > stall > fewer days > `DISLIKE` > add set; at most 3; `KEEP` shows as the closing line,
  never as a row.
- Answers: a joint lift whose e1RM rose still gets `JOINT`; SKIP QUESTIONS gives no answer-based rows; each question
  Off hides it.
- ACCEPT, EDIT and KEEP AS IS: each kind saves through its path with UNDO; EDIT's value is the one saved; KEEP writes
  only the review event; no answer writes nothing.
- Saved: each tap saves; reopening shows the same decisions; changing a decision before the next block; the note;
  remove with UNDO; past reviews list; the Delta fact line.
- Next block: start next Monday or a week later; length, light week and focus carried and changed.
- Backup: native round-trip with a saved review; an older backup and older `TRAINING_BLOCK_SET` settings import.
- 320 px and axe on the review, the edit rows and past reviews.

## Acceptance (phone check)

1. On a test block's last day, Delta's card opens the review. Tap NONE twice.
2. "What happened" shows sessions, each main lift up, held or down from week 1 to the last full week, weight with
   "% a week (your pace …)", sleep and stalls, each with numbers.
3. With two main lifts down and fast loss, the first row is the pace. EDIT it to 0.6%, SAVE; TARGETS shows 0.6%; UNDO
   puts it back.
4. KEEP AS IS a swap; close the screen; reopen from PAST REVIEWS: the same answers and decisions, and a note can be added.
5. START NEXT BLOCK with "a week later": TRAIN shows the new start date.

## Stop and ask Gavin if

- A suggestion would need a calorie change other than the pace.
- L6a's guardrail settings aren't on master in the shape this brief reads.
- L8 can't merge by Dec 28 in its slot.

## Risks

- **Too many taps:** two questions with one-tap NONE, three rows; target 6 taps, under 5 minutes.
- **The pace is a health number:** bounded 0.5–1.0%, faster only with held lifts and protein met, his yes on every change, UNDO.
- **L6b overlap:** L6b no longer builds the block review's `PACE`; its row says so.
