# EVOLUTION-BACKLOG — the one scored list, the horizons and the paper fit

Rules: [EVOLUTION-CHARTER](EVOLUTION-CHARTER.md). Scores rate **proposals**, never Gavin. Score = the framework's
weighted sum of seven 0–10 marks, in this order: life 25%, load 20%, values 15%, lasting 15%, frequency 10%, fit
10%, simplicity 5%. P0 is by kind (security, privacy, data integrity, broken essential function), whatever the score.
Benefits are hypotheses until Gavin's keep / refine / rethink word or a practical test shows them.

- **Kept by:** beyond-research (Gavin's planning home). Any session may propose or re-score a row, but a row reaches
  Ready only through a PR with an independent review (or Gavin's own word), so no builder approves its own scope. Next up in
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
| R1 | Deploys finish; each one tagged; deploy any commit | 73.5 | P0 (broken delivery) | S | High | Merged (#1059); deploys finish again (first: 0188cde2); a superseded waiting run shows cancelled by design |
| R2 | Sealed letters never in Delta's search; handoff notes follow their own row | 75 | P0 (privacy) | S | High | Merged (#1059) |
| R3 | Ask the browser to keep BEYOND's storage at every start | 83.5 | P0 (data integrity) | S | High | Merged (#1059) |
| R4 | Personal content out of the public repository | 69.5 | P0 (privacy) | M | High | Docs (#1062) and test backups (#1064) done; the shift-down chip default now a neutral "Family" (Claude Code, 2026-12-26) |
| R5 | Check-ins, quit tracker and handoff notes reach Delta only with personal on | 76.5 | P0 (privacy) | S | Med | Done in EVOLUTION-002 |
| R6 | Inside's own "last backed up" clock | 71.5 | P0 (data integrity) | S | Med | Done: [#1074](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1074) (F2) |
| R7 | Restore waits until the safety copy is saved | 68 | P0 (data integrity) | S | High | In progress (F2, [#1077](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1077)) |
| R8 | A plain screen when his data can't open | 70.5 | P0 (data integrity) | M | Med | Done: [#1121](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1121), [GRAYSON-DATA-WONT-OPEN-001](../decisions/GRAYSON-DATA-WONT-OPEN-001.md) (Claude Code); launches keep what they carried in its follow-up |
| R9 | Content-Security-Policy and BEYOND's own origin | 62.5 | P2 (hardening) | M | Med | The policy folds into [GRAYSON-TALK-DELTA-001](GRAYSON-TALK-DELTA-001.md) part B (2027-01-02); BEYOND's own origin stays here |
| T1 | Talk to Delta: Sonnet for talks, a $20 cap, the key locked down, Delta as a companion | 92.5 | P1 | M | Med | Briefed 2027-01-02: [GRAYSON-TALK-DELTA-001](GRAYSON-TALK-DELTA-001.md), [GRAYSON-DELTA-COMPANION-001](GRAYSON-DELTA-COMPANION-001.md); Next up T1a to T1c |
| T2 | Talk the night through at 16:30 | (in T1's 92.5) | P1 | M | Med | Briefed: [GRAYSON-TALK-NIGHT-001](GRAYSON-TALK-NIGHT-001.md) |
| T3 | Hands-free talk on shift; tell Delta how the night went | (in T1's 92.5) | P1 | M | Med | Briefed: [GRAYSON-TALK-HANDSFREE-001](GRAYSON-TALK-HANDSFREE-001.md) |
| R10 | New flaky tests recorded and fixed | 60.5 | P2 | S | High | YouTimeBox done in [#1061](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1061) (F2); TrainOneHanded, BodyDash001 and SavedMealUndo001 fixed in `GRAYSON-FLAKES-006.md` (Claude Code, `claude/r10-flakes`); the rest Ready (any lane, tests only) |
| D1 | One check-in answer, two numbers on screen (MESSAGES vs the check-in card) | 71.5 | P0 (data integrity) | S | Med | Traced 2026-12-27: all three read the same check-in; agreement test in the D2 follow-up PR |
| D2 | TODAY's NEXT card names a private health item on the glance screen | 74 | P0 (privacy) | S | High | Done: [#1085](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1085), merged 2026-12-27 |
| D3 | The fast timer doesn't reach the lock screen | 77 | P0 (broken essential) | M | Med | In progress (F2) |
| D4 | Check-in answer as plain facts against his usual, one line, one optional step | 82.5 | P1 | M | Med | Preview first; checks the locked recommendation rules |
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
| H1 | A home job can repeat from when he did it, not from its due date | 72 | P2 | S | High | Done: [#1126](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1126), [GRAYSON-HOME-FROM-DONE-001](GRAYSON-HOME-FROM-DONE-001.md) |
| T4 | Load the language library only when needed (faster TODAY start) | 66 | P2 | S | Med | After Dec 29 (Engine file) |
| U8 | Every preference listed in Settings, linked from where it's used | 66 | P2 | M | Med | After U5 |
| T2 | Archive old briefs; one start pointer; current checkpoint | 64 | P2 | M | High | Start pointer done in EVOLUTION-001 |
| H2 | Rest a home job until a later date (gutters until spring) | 63.5 | P2 | S | High | Done: [#1127](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/1127), [GRAYSON-HOME-REST-001](GRAYSON-HOME-REST-001.md) |
| H3 | Steps on a home job that start fresh each repeat | 62 | P2 | M | Med | Ready: [GRAYSON-HOME-STEPS-001](GRAYSON-HOME-STEPS-001.md); Next up row 18 |
| T5 | Health Bridge plan links need a per-install secret | 58 | P0 (security) | M | Med | After #907/#911 (one Bridge PR at a time) |
| H4 | A home job's repeat ends on a date or after N times | 57 | P3 | S | High | Ready: [GRAYSON-HOME-REPEAT-ENDS-001](GRAYSON-HOME-REPEAT-ENDS-001.md); his yes 2027-01-01 ("Build it"); after STEPS (#1132) |
| T1 | Split `domain/common/types.ts` behind a re-export | 53.5 | P3 | M | High | Later |
| U10 | Shape today's "Kept for …" line is read aloud right after KEEP THIS | 49.5 | P3 (accessibility polish) | S | High | Built 2026-12-27 by Claude Code (`claude/u10-kept-announce`) |
| T3 | Retire the legacy Factory tooling and its dead workflow | 45 | P3 | S | High | Needs his yes (CI change) |

## Rows

Each row gives: **Problem** · **Solution** · **Benefit** (a hypothesis until shown) · **Marks** (life, load, values,
lasting, frequency, fit, simplicity → score) · **Build** (effort, risk, dependencies, reversibility, exclusions) ·
**Validation**. New capabilities also answer the admission test (Q1–Q7). A row a builder may take alone is a brief;
anything it leaves out is out of scope.

### Reliability and privacy

**R1 · Deploys finish; tagged; any commit.**
- Problem: of the last 50 deploy runs, 42 were cancelled and 2 failed, so merged fixes often never reach his phone.
- Solution: a running deploy finishes (one waiting run keeps the newest commit); each published commit is tagged;
  the manual deploy takes a commit or tag.
- Benefit: what's merged is what he has; a bad release rolls back by deploying the last good tag.
- Marks: 7, 6, 6, 8, 9, 9, 10 → 73.5. P0 (broken delivery).
- Build: S; workflow only; no app change; reversible in one line. Excludes test-suite and flake changes (R10).
- Validation: the next five merges each finish a deploy and push a tag.

**R2 · Delta's search and private notes.**
- Problem: Delta's record search read sealed time-capsule letters and shift handoff notes; no "What Delta reads" row
  covers either.
- Solution: time-capsule events never in search; handoff events owned by the Notes row.
- Benefit: a sealed letter stays sealed; work notes follow his own setting.
- Marks: 7, 5, 10, 9, 5, 9, 10 → 75. P0 (privacy).
- Build: S; tightens only; no new data leaves. Excludes changing any row's default (that is R5 / pick B3).
- Validation: an integration test that a letter never matches and the Notes row governs a handoff.

**R3 · Persistent storage.**
- Problem: the browser was asked to keep BEYOND's storage only when a progress photo was added, so it may clear
  everything under storage pressure.
- Solution: ask at every start (silent on installed Chrome).
- Benefit: his records are far less likely to be evicted.
- Marks: 8, 5, 9, 10, 10, 10, 10 → 83.5. P0 (data integrity).
- Build: S; one boot call; no screen change. Excludes a Diagnostics line (later, with U8).
- Validation: a unit test; on his phone, Diagnostics or Chrome's site settings show storage as persistent.

**R4 · Personal content in this public repository.**
- Problem: some files hold personal content; details are in a private note, not here.
- Solution (pick B2): invented stand-ins. Docs: done in EVOLUTION-002. Test backups: rebuilt with invented check-ins
  and their derived records in their own PR, keeping every compatibility test. A shipped default chip: after Dec 29
  (it shows on the dry-run's shift down). Old content stays in git history; rewriting history needs his separate yes.
- Benefit: what's his stays his.
- Marks: 7, 4, 10, 9, 3, 8, 9 → 69.5. P0 (privacy).
- Build: M; touches protected files; needs his yes; must keep the tests those files support.
- Validation: a search of the repository and the built bundle finds none of it.

**R5 · What Delta sends without "personal".**
- Problem: check-in numbers, quit-tracker urges and handoff notes go to Delta in ordinary chats and automatic runs
  by default.
- Solution (pick B3): Check-ins and the quit tracker default to "When I include personal"; a new "Shift handoff
  notes" row does too. Automatic runs never include personal, so none of these reach them.
- Benefit: the most sensitive records leave his phone only when he chooses.
- Marks: 7, 5, 10, 9, 7, 9, 9 → 76.5. P0 (privacy).
- Build: S; registry defaults; reversible on What Delta reads; a choice he saved stays as he saved it.
- Validation: tests that automatic runs never carry those rows; his word that Delta still helps enough.

**R6 · Inside's own backup clock.**
- Problem: a plain export leaves Inside out but resets the "last backup" clock, so Inside may have no backup while
  the reminder reads fine.
- Solution: a separate clock for Inside and one calm line when it was never backed up or is over 7 days old.
- Benefit: he knows whether his most private records would survive a lost phone.
- Marks: 7, 6, 9, 9, 3, 8, 8 → 71.5. P0 (data integrity).
- Build: S; F2's export files, after #1031 merges; no change to what an export holds.
- Validation: a test that a plain export leaves Inside's clock alone and an encrypted backup sets it.

**R7 · Restore waits for the safety copy.**
- Problem: restore goes ahead even if the safety download was blocked.
- Solution: keep the download link alive a moment, then ask "I have the copy" before replacing.
- Benefit: a restore can always be undone.
- Marks: 7, 5, 8, 9, 2, 9, 8 → 68. P0 (data integrity).
- Build: S; F2, after #1031 (the restore drill); no change to restore's checks.
- Validation: a browser test that restore doesn't start before the tap.

**R8 · When his data can't open.**
- Problem: when his records can't be opened, TODAY looks as if nothing was ever recorded. (Corrected 2027-01-01: this row
  said older code over a newer database fails to open. It doesn't; Dexie 4 opens it, and a test now holds that.)
- Solution: a plain screen that says what happened and offers RELOAD for the newest version.
- Benefit: a rollback never looks like lost data.
- Marks: 7, 6, 8, 9, 2, 9, 9 → 70.5. P0 (data integrity).
- Build: M; boot path; after Dec 29; never deletes or upgrades data itself.
- Validation: browser tests that refuse to open storage and show the screen, and that open a newer database.

**R9 · Security headers and origin.**
- Problem: no Content-Security-Policy, and the Claude key sits in local storage on the shared `github.io` origin.
- Solution: a CSP listing only the hosts BEYOND calls; BEYOND's own origin if another Pages site ever shares it.
- Benefit: a script from elsewhere can't read his key or records.
- Marks: 6, 3, 8, 9, 5, 7, 8 → 62.5. P2 (hardening; P0 if another Pages site shares the origin).
- Build: M; risk of a missed host breaking a feature, so the host list comes from the code; after Dec 29.
- Validation: every feature that calls out still works in a browser test with the policy on.

**R10 · Flaky tests.**
- Problem: new flakes fail deploys and PRs: Alfred006's "writes last week's review once" (failed once on #1064,
  passed on re-run), TapFixes001's welcome check and YouTimeBox's unawaited write
  (`DatabaseClosedError`), BodyDash001's DATA test, TrainOneHanded's 160% case; three tests still tap CHECK IN
  without `todaySettled()`.
- Solution: fix each named race; record them in the flake file.
- Benefit: fewer re-runs, deploys that finish (with R1).
- Marks: 4, 5, 5, 8, 9, 8, 8 → 60.5. P2.
- Build: S; tests only; never weaken an assertion.
- Validation: ten CI runs without these failures.


### From his phone dry run (2026-12-26, 04:07 CT)

His results, his words: "Garmen sync button works great"; the check-in suggestion is "on the main page. It honestly
not very helpful yet"; two other steps "are working and easy to use"; "The fast starts a timer in my app. No timer on
lock screen"; "Inside and you. It looks good and sounds good." What works is recorded so it isn't redesigned away:
SYNC GARMIN, the two easy steps, Inside and YOU.

**D1 · Two numbers for one check-in.**
- Problem: after one check-in, MESSAGES showed energy 3 while the check-in card showed energy 4.
- Solution: trace which record each reads (a correction, a draft or the latest event), make both read the same one,
  and add a test that the two always agree.
- Benefit: what BEYOND shows him can be trusted.
- Marks: 6, 5, 8, 8, 9, 9, 9 → 71.5. P0 (data integrity: two values for one answer).
- Build: S; read paths only unless the trace finds a write bug, which then gets its own row.
- Validation: the test; his next check-in shows one number everywhere.

**D2 · A private item on the glance screen.**
- Problem: TODAY's NEXT card names a private health item, where anyone glancing at his phone at work can read it.
- Solution: the card says a neutral "Shot due"; the detail is one tap away.
- Benefit: privacy at a glance, nothing lost.
- Marks: 7, 4, 10, 8, 8, 9, 9 → 74. P0 (privacy).
- Build: S; copy on TODAY's card only; nothing about the record changes.
- Validation: a test that the card never shows the item's name; his word.

**D3 · Fast timer on the lock screen.**
- Problem: START FAST runs a timer in the app but none on the lock screen (dry run M3).
- Solution: F2's fix.
- Marks: 7, 7, 8, 8, 8, 9, 9 → 77. P0 (broken essential).
- Build: M; F2, Health Bridge one PR at a time.
- Validation: the M3 step on his phone.

**D4 · The check-in's answer.**
- Problem: after a check-in, three cards (Delta, the recommendation and MESSAGES) react with verdict words
  ("Protect recovery", "Capacity is constrained", "a lighter evening"); he finds it "not very helpful yet".
- Solution: one line of plain facts against his own usual ("Stress 1, lower than usual. Energy near your usual."),
  and one optional step only when something is clearly off (for example short sleep with hours of shift left).
- Benefit: a check-in that tells him something, in one glance, without a grade.
- Wider problem (rule 15): every surface that answers a record (Close, weekly review) has the same pattern; fix the
  check-in first and reuse its line.
- Marks: 8, 8, 9, 8, 9, 8, 8 → 82.5. P1.
- Build: M; the Engine's recommendation stays the single authority (locked capacity rule and doctrine), so this
  changes how its result is said and merges surfaces, not what it decides; a preview first; checks UX_DECISIONS for
  the locked wording.
- Validation: his keep / refine / rethink after a week of check-ins.

### Calm and one home per job

**N5 · The night plan at 16:30 (L7).**
- Problem: each night he assembles the plan in his head from five tabs.
- Solution: as on the destination (L7, his words): talk the night through, an editable plan, then a timeline once he
  approves.
- Benefit: one decision at 16:30 instead of many through the night.
- Marks: 9, 9, 9, 9, 9, 8, 7 → 88. P1.
- Admission: Q1 above; Q2 one approved plan; Q3 pieces exist (shift plan, workout cards, meals, Lighter night);
  Q4 yes, it connects them; Q5 reduces; Q6 his keep / refine / rethink after a week of nights; Q7 no.
- Build: L; already on the Launch 1.0 plan for the Jan 2-3 review; not restarted here.
- Validation: as Q6.

**U3 · Inside as the one wellbeing home.**
- Problem: Inside's rows live in the check-in and the Close, its tools are spread out, it's filed in two places, and
  the safety line is last.
- Solution: Inside holds its rows, tools (linking SHIFT DOWN and RESET), words and session notes; the check-in and the
  Close link to it; the safety line near the top.
- Benefit: one place to go when he needs it.
- Marks: 9, 8, 10, 9, 6, 8, 8 → 85. P1.
- Build: M; the Inside lanes' files, after their held PRs (Dec 29, Dec 31); nothing about what's recorded changes.
- Validation: his word; and that he reaches a tool in two taps from TODAY.

**U2 · One "next" on TODAY.**
- Problem: PREP, ORIENT TODAY and "What's next tonight" compete; about 31 controls.
- Solution: one block with up to three actions; the eating window, Lighter night and the week strip in one closed
  "Tonight" fold.
- Benefit: he sees what's next in one glance.
- Marks: 8, 9, 8, 8, 10, 8, 9 → 84.5. P1.
- Build: M; PROTECTED (what TODAY shows); preview first, after Dec 29; nothing removed.
- Validation: control count on first screen; his word after a week.

**N1 · BEYOND counts its own asks.**
- Admission: Q1 "asking increasingly little" can't be checked today. Q2 once a month he sees how many questions BEYOND
  put to him, by area; it measures the app. Q3 GRAYSON-ASKS-COUNT-001 was built (#694) and closed stale. Q4 revive it.
  Q5 no new effort. Q6 asks per week fall over a block without his fixes rising. Q7 no; it is the North Star's gauge.
- Marks: 7, 9, 10, 9, 8, 8, 8 → 84. P1.
- Build: M; an additive table (PROTECTED schema); after Dec 29.
- Validation: as Q6.

**N2 · Quiet weeks.**
- Admission: Q1 on heavy weeks BEYOND asks as much as on easy ones. Q2 once in a heavy week it offers to go quiet:
  fewer prompts, non-essential tiles folded, reminders only for what he marked must. Q3 Lighter night does this for one
  night. Q4 grow Lighter night. Q5 reduces. Q6 his word after two heavy weeks, and N1. Q7 retire it if he never takes it.
- Marks: 8, 9, 10, 8, 7, 8, 8 → 84. P1.
- Build: M; experiment X1 first; not Ready until X1 shows value.
- Validation: as Q6.

**U1 · One Look back home.**
- Problem: twelve places look back (week, month, year, block, mirror, after action report, rotation command and more).
- Solution: one home with Week, Month, Year and Block; the others become its sections.
- Benefit: one place to understand the past, not twelve to remember.
- Marks: 8, 9, 9, 9, 6, 8, 9 → 83.5. P1.
- Build: L; navigation change, so a preview and his yes; nothing removed.
- Validation: his word; entries reached through one home.

**U4 · Facts, not verdicts.**
- Problem: amber "BEHIND PACE", amber "Overdue", "N of M this week" and "Not checked in." read as judgments.
- Solution: the same numbers in plain lines ("Protein 62 of 180 g so far"), neutral colour.
- Benefit: information, not a grade.
- Marks: 7, 7, 10, 9, 9, 9, 9 → 82.5. P1.
- Build: S; copy and styling across TODAY, FUEL and YOU; after Dec 29 (dry-run screens). Excludes any change to what is
  counted or when anything appears.
- Validation: a copy search finds none of those words; his word.

**U6 · Habits, folded.**
- Problem: six habit-like surfaces exist (Habits, the habit ladder, TODAY's routine, shift routines, the quit tracker,
  journal experiments) and a seventh is planned.
- Solution: when habit work starts, fold these into one; habit awareness stays on the Weeksheet meanwhile.
- Benefit: one place, and no tracker to maintain.
- Marks: 7, 8, 9, 9, 7, 9, 8 → 80.5. P1.
- Build: L; after Inside settles (his rule); a migration plan that keeps every record.
- Validation: his word; the count of habit surfaces goes from six to one.

**U5 · YOU's landing.**
- Problem: about 40 controls before he opens anything.
- Solution: tiles, five views and one "Everything" row with search and pins.
- Benefit: YOU reads at a glance.
- Marks: 7, 9, 8, 8, 8, 7, 9 → 79. P2.
- Build: M; navigation change: preview and his yes; nothing removed.
- Validation: control count; his word.

**N3 · Week on paper.**
- Admission: Q1 filling the Weeksheet means copying shift nights, workouts and appointments by hand. Q2 on Sunday one
  read-only screen lays out the week's fixed facts day by day. Q3 Week Ahead holds the facts, not in that layout.
  Q4 a print view of Week Ahead, not a new feature. Q5 reduces. Q6 whether he used it on four Sundays. Q7 retire it if not.
- Marks: 7, 8, 9, 7, 7, 9, 8 → 77.5. P2.
- Build: S; read only; no new record; after Dec 29. Excludes any habit grid.
- Validation: as Q6.

**N4 · Paper counts as done.**
- Admission: Q1 a reflection prompt keeps waiting when he wrote it in Field Notes. Q2 "Wrote it on paper" closes it for
  the night; nothing he wrote is asked for or kept. Q3 SKIP exists but reads as not doing it. Q4 a second way to close
  the same prompt. Q5 reduces. Q6 prompts left open drop. Q7 retire it if he never taps it.
- Marks: 6, 8, 9, 8, 6, 9, 9 → 76. P2.
- Build: S; Inside's files, after its merges.
- Validation: as Q6.

**U7 · One notes inbox.**
- Problem: about twelve places hold notes (capture, inbox, daily note, decision journal, handoff, saved, collections,
  highlights, time capsule, session notes, workout notes, memory, snippets).
- Solution: one inbox with type filters; each store stays where it is underneath.
- Benefit: one place to find anything he wrote.
- Marks: 6, 8, 7, 9, 6, 8, 8 → 73. P2.
- Build: L; design only for now; no data moves.
- Validation: a design preview he can judge.

**U8 · Every preference in Settings.**
- Problem: alerts, meal repeat, flip, Garmin and rest-buzz settings live in five other places.
- Solution: each listed in Settings and linked back from where it's used.
- Benefit: he can always find a setting.
- Marks: 5, 7, 7, 8, 5, 8, 8 → 66. P2.
- Build: M; after U5; links only, nothing moves.
- Validation: every setting reachable from Settings in a test.

**U9 · Readable text and tested contrast.**
- Problem: 249 CSS rules set 10–13 px text, and colour contrast is switched off in 132 axe checks.
- Solution: lift body and label text to readable sizes; turn contrast checks back on and fix what fails.
- Benefit: easier reading on a tired night.
- Marks: 6, 6, 7, 9, 10, 8, 8 → 73. P2.
- Build: M; visual change: a preview; after Dec 29.
- Validation: axe contrast on across the suite.

**U10 · Shape today's kept line is read aloud.**
- Problem: on TODAY's day-off card (DAY-OFF-SHAPE-001, #1078) the empty status line in the offer view and the
  "Kept for …" line in the kept view are separate elements, so React may mount a new live region and a screen reader
  may not announce "Kept for …" after KEEP THIS.
- Solution: give both status lines in `DayOffShape.tsx` one shared `key` (or keep one status element mounted across
  both views) so the same live region gets the new text.
- Benefit: a screen-reader user hears that the day was kept.
- Marks: 3, 3, 6, 6, 4, 9, 10 → 49.5. P3.
- Build: S; one TODAY file; no data or copy change; reversible.
- Validation: a browser test that the same status element holds "Kept for …" after KEEP THIS; axe stays clean.

### Home, chores and plans (scout, 2026-12-30)

Gavin, 2026-12-30 13:44Z, to the weekly scout's Theme 6: "Brief all 4". Source: tasks.org's recurrence docs and the
scout's read of six chore apps. Skipped by the scout: place-based reminders (location access and an unapproved
service), points and races (rewards), prices and warranties (HOME-001 left them out). Each row's brief is its scope;
its Objective and benefit section is the row's Benefit (a hypothesis until he uses it), and its Acceptance section and
admission Q6 are the row's Validation.

**H1 · Repeat from when he did it.**
- Problem: a late chore's next date still counts from its due date, so late jobs pile up.
- Solution: per job, "Next one counts from: DUE DATE / WHEN I DO IT", on his lived day.
- Marks: 6, 7, 8, 8, 6, 9, 8 → 72. P2. Build: S, PROTECTED (an additive field and the next-occurrence rule), reversible.
- Admission: Q1 above; Q2 the next date matches when he really did it; Q3 no (HOME-LASTDONE-001 left it out on purpose);
  Q4 it extends Home's repeat; Q5 reduces; Q6 he stops moving dates by hand after a late job; Q7 no.

**H2 · Rest until.**
- Problem: a seasonal job keeps coming back in winter; today he removes it or works out a date by hand.
- Solution: REST UNTIL (SPRING, FALL, a date) moves it to its first repeat date after that, keeping everything, with UNDO.
- Marks: 5, 6, 8, 7, 3, 9, 9 → 63.5. P2. Build: S, FEATURE (EDIT's own command), reversible.
- Admission: Q1 above; Q2 no winter noise, nothing lost; Q3 partly (EDIT moves a date; season packs); Q4 yes, a guided
  EDIT; Q5 reduces; Q6 he uses it instead of REMOVE in the fall; Q7 no.

**H3 · Steps on a job.**
- Problem: multi-step jobs live in one block of details text, with no place kept and no fresh list next time.
- Solution: steps he writes and ticks on Home; the next one comes back unticked; no tally.
- Marks: 5, 6, 7, 7, 5, 8, 7 → 62. P2. Build: M, PROTECTED (an additive field), reversible.
- Admission: Q1 above; Q2 he keeps his place; Q3 ROUTINES has steps, not on jobs; Q4 reuses their shape; Q5 neutral to
  reduces; Q6 steps still in use after a month; Q7 no, it's optional per job.

**H4 · Repeat ends.**
- Problem: a job that should stop (six monthly checks, watering until fall) keeps coming back until he removes it.
- Solution: Ends: NEVER, ON a date, AFTER N times, with the line saying what's left. The engine already stops a rule
  that has run its course; this adds the form and keeps a count true when dates move.
- Marks: 4, 5, 7, 7, 3, 9, 8 → 57. P3, so it needed Gavin's yes: 2027-01-01, "Build it". Cheap with H1
  (same function and form row). Build: S, PROTECTED (the next-occurrence rule for counted repeats), reversible.
- Admission: Q1 above; Q2 nothing to remember to remove; Q3 partly (stored rules can end; no way to set one); Q4 yes;
  Q5 reduces; Q6 an ended job leaves on its own; Q7 no.

### Engineering

**T4 · Load the language library only when needed.**
- Problem: a 1.8 MB language library loads on TODAY's first start for one negation check.
- Solution: load it on demand, or a small negation rule with the same tests.
- Benefit: TODAY opens faster.
- Marks: 5, 5, 6, 7, 10, 9, 10 → 66. P2.
- Build: S; an Engine file (PROTECTED); after Dec 29; same results on the existing tests.
- Validation: bundle size and first-load time before and after.

**T2 · Fewer, current docs.**
- Problem: about 340 briefs in `docs/agent/` (about 50 live); three start points; a stale checkpoint header.
- Solution: one start pointer (done here); archive briefs nothing live links to; keep the checkpoint header current.
- Benefit: cheaper, steadier sessions, so fewer agent mistakes reach him.
- Marks: 4, 6, 6, 9, 8, 8, 7 → 64. P2.
- Build: M; moves only, no deletion; links kept working.
- Validation: what a session reads to start falls from about 180 KB.

**T5 · Health Bridge plan links.**
- Problem: any web page can send a plan link that overwrites or silences his alerts.
- Solution: a per-install secret in the link, or a confirmation when the plan changes.
- Benefit: only BEYOND changes his alerts.
- Marks: 5, 4, 7, 8, 4, 7, 8 → 58. P0 (security: a page can change his alerts), whatever the score.
- Build: M; Health Bridge, one PR at a time, after #907 and #911.
- Validation: an Android test that a link without the secret is ignored.

**T1 · Split the shared types file.**
- Problem: 216 source files import `domain/common/types.ts`, so lanes collide there.
- Solution: per-domain files behind the same import path.
- Benefit: fewer merge conflicts, so fixes arrive sooner.
- Marks: 3, 4, 5, 9, 7, 7, 6 → 53.5. P3.
- Build: M; no import changes; later.
- Validation: conflicts on the file over a month.

**T3 · Retire the legacy Factory tooling.**
- Problem: a dead workflow and Factory scripts and tests run on every PR and deploy.
- Solution: remove them in one PR (history stays in git).
- Benefit: shorter CI.
- Marks: 2, 3, 5, 8, 5, 6, 7 → 45. P3.
- Build: S; a CI change, so his yes first.
- Validation: CI time before and after.

## Picks for Gavin

Decided: Gavin, 2026-12-26, 03:10 CT, in his main chat, to the five picks: **"Merge both, all 5 yes"**. Each pick below was taken as recommended.

- **B1 · How far builders go alone on Protected work.** Today: his 2026-12-25 "Merge with out me" lets builders merge
  Protected PRs he already approved; new Protected objectives need his yes. **Recommended:** builders may also build
  and merge reversible Protected backlog rows (P0 fixes that only tighten privacy or protect data, additive schema,
  Engine numbers he can edit, presentation of what TODAY shows) after a fresh exact-head PASS and green CI, and still ask first for everything on DEV-FLOW-002's ask-first list.
- **B2 · Personal content in this public repository.** Details are in his private note. **Recommended:** replace it
  with invented stand-ins and keep anything personal in on-device settings. Other choice: make the repository private
  (Pages from a private repository needs a paid GitHub plan).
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

- 2026-12-26: first evaluation; EVOLUTION-001 (#1057) and RELIABILITY-001 (#1059, R1–R3) merged on Gavin's "Merge
  both, all 5 yes". EVOLUTION-002 (#1062) recorded the five picks and did R5 and R4's docs; #1064 did R4's test
  backups. EVOLUTION-003 adds Part D to the charter and rows D1 to D4 from his phone dry run.
- 2026-12-26: U10 added from the DAY-OFF-SHAPE-001 (#1078) review: a polish row for the kept line's announcement.
