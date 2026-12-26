# EVOLUTION-BACKLOG — the one scored list, the horizons and the paper fit

Rules: [EVOLUTION-CHARTER](EVOLUTION-CHARTER.md). Scores rate **proposals**, never Gavin. Score = the framework's
weighted sum of seven 0–10 marks, in this order: life 25%, load 20%, values 15%, lasting 15%, frequency 10%, fit
10%, simplicity 5%. P0 is by kind (security, privacy, data integrity, broken essential function), whatever the score.
Benefits are hypotheses until Gavin's keep / refine / rethink word or a practical test shows them.

- **Kept by:** beyond-research (Gavin's planning home), with any session adding or re-scoring rows. Next up in
  [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md) is the short queue builders take from this list.
- **First evaluation:** 2026-12-26, master `3fa0e00`: code audits of reliability, privacy, UX at 360 px,
  accessibility, tests, CI and tech debt, reusing the Dec 25 dry-run sweep and TRAIN audit.
- **Re-score:** at each block review (next: Jan 3).

## What the evaluation found, in one screen

- **Strong foundation.** 115k lines of app code in clean layers (pure Engine, one application gateway, Dexie with 34
  additive versions), restore that previews and runs all-or-nothing, encrypted Drive backups, a careful service-worker
  update, no XSS surface, axe in 300+ browser tests and copy that avoids streaks and "should".
- **Reliability gap.** Most deploys never finish (a new merge cancels the running deploy, and a flaky test fails the
  rest), so his phone often runs older code than master. Deploys aren't tagged, so rollback is a slow revert.
- **Privacy gaps.** Delta's record search reads two kinds of private notes no setting covers; storage isn't marked
  persistent; some personal content sits in this public repository (R4, details kept private).
- **Too much at once.** TODAY shows three "what next" blocks and about 31 controls; YOU's landing about 40. Twelve
  places look back (week, month, year, block, mirror and more), six are habit-like, about twelve hold notes, five are
  history. Inside has no single home and its safety line is at the very bottom.
- **A few verdicts remain.** "BEHIND PACE" in amber, "Overdue", "N of M this week", "Not checked in".
- **Process weight.** About 340 briefs in `docs/agent/` (about 50 live), three planning sources that disagree on where
  to start, and a checkpoint whose header is three days old. Agents read about 180 KB before starting.

## Summary, in order

| ID | Row | Score | Class | Effort | Confidence | Status |
| --- | --- | --- | --- | --- | --- | --- |
| R1 | Deploys finish; each one tagged; deploy any commit | 73.5 | P0 (broken delivery) | S | High | In progress (RELIABILITY-001) |
| R2 | Sealed letters never in Delta's search; handoff notes follow his Notes setting | 75 | P0 (privacy) | S | High | In progress (RELIABILITY-001) |
| R3 | Ask the browser to keep BEYOND's storage at every start | 83.5 | P0 (data integrity) | S | High | In progress (RELIABILITY-001) |
| R4 | Personal content out of the public repository | 69.5 | P0 (privacy) | M | High | Waits for pick B2 |
| R5 | Check-ins, quit tracker and handoff notes reach Delta only with personal on | 76.5 | P0 (privacy) | S | Med | Waits for pick B3 |
| R6 | Inside's own "last backed up" clock | 71.5 | P1 (data integrity) | S | Med | Ready after #1031 merges (F2) |
| R7 | Restore waits until the safety copy is saved | 68 | P1 (data integrity) | S | High | Ready after #1031 merges (F2) |
| R8 | A plain screen when his data can't open (older code over newer data) | 70.5 | P1 (data integrity) | M | Med | Ready after Dec 29 |
| R9 | Content-Security-Policy and BEYOND's own origin | 62.5 | P1 (security) | M | Med | Ready after Dec 29 |
| R10 | New flaky tests recorded and fixed | 60.5 | P2 | S | High | Ready (any lane, tests only) |
| N5 | The night plan at 16:30 (L7: talk the night through, approve, timeline) | 88 | P1 | L | Med | On the Launch 1.0 plan; Jan 2-3 review |
| U3 | Inside as the one wellbeing home; safety line at the top | 85 | P1 | M | Med | After Inside merges (Dec 29, Dec 31) |
| U2 | TODAY shows one "next" block | 84.5 | P1 | M | Med | Preview, then after Dec 29 (PROTECTED) |
| N1 | BEYOND counts its own asks (revive ASKS-COUNT-001) | 84 | P1 | M | Med | Ready after Dec 29 (additive table) |
| N2 | Quiet weeks: BEYOND asks less when life is heavy | 84 | P1 | M | Low | Experiment X1 first |
| U1 | One "Look back" home: Week, Month, Year, Block | 83.5 | P1 | L | Med | Preview; needs his yes (navigation) |
| U4 | Facts without verdicts: drop "BEHIND PACE", "Overdue", "N of M" styling | 82.5 | P1 | S | High | Ready after Dec 29 |
| U6 | Fold the six habit-like surfaces into one before any habit tracker | 80.5 | P1 | L | Med | After Inside settles |
| U5 | YOU's landing down to about 12 controls | 79 | P2 | M | Med | Preview; needs his yes (navigation) |
| N3 | "Week on paper": the week's fixed facts laid out for the Weeksheet | 77.5 | P2 | S | Med | Ready after Dec 29 |
| N4 | Paper counts: "Wrote it on paper" closes a reflection prompt | 76 | P2 | S | Med | After Inside merges |
| U7 | One notes inbox with type filters | 73 | P2 | L | Low | Design only |
| U9 | Readable text and tested contrast | 73 | P2 | M | Med | After Dec 29 |
| T4 | Load the language library only when needed (faster TODAY start) | 66 | P2 | S | Med | After Dec 29 (Engine file) |
| U8 | Every preference listed in Settings, linked from where it's used | 66 | P2 | M | Med | After U5 |
| T2 | Archive old briefs; one start pointer; current checkpoint | 64 | P2 | M | High | Start pointer done in EVOLUTION-001 |
| T5 | Health Bridge plan links need a per-install secret | 58 | P3 | M | Med | After #907/#911 (one Bridge PR at a time) |
| T1 | Split `domain/common/types.ts` behind a re-export | 53.5 | P3 | M | High | Later |
| T3 | Retire the legacy Factory tooling and its dead workflow | 45 | P3 | S | High | Needs his yes (CI change) |

## Rows

Each row: problem · solution · benefit · implementation (effort, risk, dependencies, reversibility) · validation.
New capabilities also answer the admission test (Q1–Q7).

**R1 · Deploys finish; tagged; any commit.** Problem: of the last 50 deploy runs, 42 were cancelled and 2 failed, so
merged fixes often never reach his phone. Solution: let a running deploy finish (`cancel-in-progress: false`; one
waiting run still keeps the newest commit), tag each successful deploy, and let the manual deploy take a commit.
Benefit: what's merged is what he has; a bad release can be rolled back by deploying the last good tag.
Implementation: workflow only; no app change; reversible in one line. Validation: the next five merges each deploy.

**R2 · Delta's search.** Problem: `alfredSearch.ts` searched sealed time-capsule letters (before their opening date)
and shift handoff notes, which no "What Delta reads" row covers. Solution: time-capsule events never in search;
handoff events owned by the Notes row, so his setting governs them. Benefit: a sealed letter stays sealed; work notes
follow his choice. Implementation: two lines and a test; tighter, so no new data leaves. Validation: the test.

**R3 · Persistent storage.** Problem: `navigator.storage.persist()` was asked only when a progress photo was added,
so the browser may clear everything under storage pressure. Solution: ask at every start (silent on installed Chrome).
Benefit: his records are much less likely to be evicted. Implementation: one boot call; no screen change.
Validation: a unit test; Diagnostics can show it later.

**R4 · Personal content in the public repository.** Problem and detail in a private note (this repo is public).
Solution: pick B2. Implementation: touches protected fixtures and on-device defaults; needs his yes.

**R5 · What Delta sends without "personal".** Problem: check-in numbers, quit-tracker urges and handoff notes go to
Delta in ordinary chats and automatic runs by default. Solution: pick B3 (recommended: personal-only). Benefit: the
most sensitive records leave his phone only when he includes personal. Implementation: registry defaults; S.

**R6 · Inside's backup clock.** Problem: a plain export leaves Inside out but resets the "last backup" clock.
Solution: a separate clock for Inside, and a calm line when it has never been backed up. Owner: F2 (export files),
after #1031. Validation: test that a plain export leaves Inside's clock alone.

**R7 · Restore safety copy.** Problem: restore goes ahead even if the safety download was blocked. Solution: keep the
link alive a moment and ask "I have the copy" before replacing. Owner: F2, after #1031 (restore drill).

**R8 · Data that won't open.** Problem: older code over a newer database fails to open with no message. Solution: a
plain screen that says what happened and offers RELOAD for the newest version. Validation: a browser test that opens
a v34 database with v33 code.

**R9 · Security headers and origin.** Problem: no Content-Security-Policy; the Claude key sits in local storage on a
shared `github.io` origin. Solution: a CSP listing only the hosts BEYOND calls; move to its own origin if he ever adds
another Pages site. Risk: a missed host breaks a feature, so after Dec 29 with a host list from the code.

**R10 · Flakes.** New: TapFixes001's welcome check and YouTimeBox's unawaited write (`DatabaseClosedError`),
BodyDash001's DATA test, TrainOneHanded's 160% case; three tests still tap CHECK IN without `todaySettled()`.

**N5 · The night plan at 16:30.** Already on the destination (row L7, his words: talk through the day, an editable plan,
then a timeline once he approves). Highest-value new capability; scheduled for the Jan 2-3 review, not restarted here.

**U3 · Inside, one home.** Problem: Inside's rows live in the check-in and the Close, its tools are spread across
TODAY's tools and the Close, it's filed under Notes in one place and Check-ins in another, and the safety line is
last. Solution: Inside holds its rows, tools (with links to SHIFT DOWN and RESET), words and session notes; the
check-in and the Close link to it; the safety line sits near the top. Owner: the Inside lanes, after their held PRs.

**U2 · One "next" on TODAY.** Problem: PREP, ORIENT TODAY and "What's next tonight" compete. Solution: one block with
up to three actions; the eating window, Lighter night and week strip in one closed "Tonight" fold. PROTECTED (what
TODAY shows): preview first, after Dec 29.

**N1 · BEYOND counts its own asks.** Q1: "asking increasingly little" can't be checked today. Q2: he sees, once a month,
how many questions BEYOND put to him, by area, and whether that's falling; it measures the app. Q3: no; GRAYSON-ASKS-
COUNT-001 was built (#694) and closed stale. Q4: revive it rather than invent anything. Q5: no new effort; it lets
BEYOND drop asks. Q6: asks per week fall over a block without his edits rising. Q7: no, it is the North Star's gauge.
Additive table (PROTECTED schema); after Dec 29.

**N2 · Quiet weeks.** Q1: on heavy weeks (a long run of shifts, short sleep) BEYOND asks as much as on easy ones.
Q2: in a heavy week BEYOND offers, once, to go quiet: fewer prompts, non-essential tiles folded, reminders only for
what he marked as must. Q3: partly; Lighter night does this for one night. Q4: yes; grow Lighter night instead of a new
system. Q5: reduces effort. Q6: his keep / refine / rethink after two heavy weeks, and N1's count. Q7: only if he
never takes it; then retire it. Experiment X1 first.

**U1 · One Look back home.** Twelve review surfaces become one home with Week, Month, Year and Block; Mirror, After
action report and Rotation command become its sections; Whole picture stays as one view. Navigation change: preview,
his yes.

**U4 · Facts, not verdicts.** Keep the numbers; drop amber "BEHIND PACE", amber "Overdue", "N of M this week" and
"Not checked in." for plain lines ("Protein 62 of 180 g so far"). Copy and styling; after Dec 29.

**U6 · Habits.** Six habit-like surfaces (Habits, the habit ladder, TODAY's routine, shift routines, the quit tracker,
journal experiments) exist already. When the habit work starts, it folds these into one rather than adding a seventh,
and the Weeksheet stays the home of habit awareness (see Paper fit).

**U5 · YOU's landing.** About 40 controls before he opens anything. Tiles, five views and one "Everything" row, with
search and pins. Navigation change: preview, his yes.

**N3 · Week on paper.** Q1: filling the Weeksheet means copying shift nights, planned workouts and appointments from
BEYOND by hand. Q2: on Sunday, one read-only screen lays out the week's fixed facts day by day, in the order the sheet
uses, so copying takes a minute. Q3: Week Ahead holds the facts but not in a copy-friendly layout. Q4: yes; a print
view of Week Ahead, not a new feature. Q5: reduces. Q6: he says whether he used it for four Sundays. Q7: retire it if
he doesn't. No data entry, no new record.

**N4 · Paper counts.** Q1: a reflection prompt keeps waiting when he already wrote it in Field Notes. Q2: one tap,
"Wrote it on paper", closes the prompt for the night; nothing of what he wrote is asked for or kept. Q3: SKIP exists
but reads as not doing it. Q4: yes; a second way to close the same prompt. Q5: reduces. Q6: whether prompts left open
drop. Q7: retire it if he never taps it. Inside's files, after its merges.

**U7, U8, U9, T1–T5:** as in the summary table; each is a simplification or maintenance row with no new capability.

## Picks for Gavin

- **B1 · How far builders go alone on Protected work.** Today: his 2026-12-25 "Merge with out me" lets builders merge
  Protected PRs he already approved; new Protected objectives need his yes. **Recommended:** builders may also build
  and merge reversible Protected backlog rows (additive schema, Engine numbers he can edit, presentation of what TODAY
  shows) after a fresh exact-head PASS and green CI, and still ask first for everything on DEV-FLOW-002's ask-first list.
- **B2 · Personal content in this public repository.** **Recommended:** replace the affected protected fixtures with
  synthetic copies and move his and his family's names out of shipped defaults into on-device settings. Other choice:
  make the repository private (Pages from a private repository needs a paid GitHub plan).
- **B3 · What Delta reads without "personal".** **Recommended:** check-ins, the quit tracker and handoff notes become
  "When I include personal", and never in automatic runs. He can set any back to Always on What Delta reads.
- **B4 · Relationship support.** His directive names relationships and being a better husband. **Recommended:** keep it
  inside Inside as his own words and tools (NAME IT, SAY IT, the shift down to home); BEYOND stores nothing about anyone
  else and adds no partner features unless he asks for one.
- **B5 · Usage observations.** The framework allows privacy-preserving local usage observations. **Recommended:** none
  for now; value comes from his keep / refine / rethink word and N1's count of BEYOND's own asks. Later, an
  off-by-default, on-phone "not opened in 60 days" list could suggest what to retire (experiment X5).

## Paper fit: the Weeksheet and Field Notes

**One home per job.** The Weeksheet is the home of the week's intentions and habit awareness. Field Notes is the home of
unstructured thought, reflection and feeling. BEYOND is the home of facts, plans, numbers and Delta.

1. **BEYOND never asks him to copy paper into it.** No habit grid, no journal mirror, no "log what you wrote".
2. **Paper copies from BEYOND only what's fixed**, once a week: N3's Week on paper (shift nights, planned workouts,
   appointments, the week's one focus).
3. **Paper counts as done.** N4: a reflection prompt closes with "Wrote it on paper", and nothing about it is kept.
4. **Optional bridge, his choice only.** When something on paper should reach a session or Delta, he can type one line
   into Inside's notes (BRING TO SESSION), as today. BEYOND never prompts for it.
5. **Habits stay on paper for now.** The habit tracker stays parked (his call: after Inside settles); U6 says how it
   would fold the existing surfaces if it comes.
6. **No digitizing of notebook pages.** A photo or handwriting import would put his most private words on a device
   or provider; it stays an experiment (X4) that needs his yes.

Validation: after four weeks, one keep / refine / rethink on N3 and N4; retire what he doesn't use.

## Horizons

- **Near (to Jan 31): reliability and calm.** R1–R3 now; R4–R5 on his picks; R6–R8 and R10; after Dec 29: U4, N3, N1,
  T4, R9; after the Inside merges: U3, N4; previews of U2, U1 and U5 for his direction; the block review on Jan 3
  re-scores this list.
- **Mid (Feb to Apr): one home per job.** U2, U1 and U5 on his yes; U6 when habit work starts; U7 and U8; N5 the night
  plan; T1 and T2; N2 if X1 earns it.
- **Long (May onward): BEYOND that knows him and asks less.** N5 grown into the daily loop (plan, timeline, the
  nightly saved timeline Delta reviews); Delta sees problems first; the weekly whole-life review on one screen; the
  summer 2027 body goal supported without scores; the watch where X2 proves it; on-phone Delta where X3 proves it.

## Status log

- 2026-12-26: first evaluation; EVOLUTION-001 (this file, the charter, the DEV-FLOW-002 amendment) and RELIABILITY-001
  (R1–R3) opened.
