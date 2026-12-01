# GRAYSON-CPAP-IMPORT-001 — CPAP nights from myAir, beside sleep

- **Authorization:** Gavin, Nov 30, 2026 ("Send it"), sending his myAir export to the planning project so Delta can see
  a day off coming and plan the sleep block first. The planning project wrote a plan and asked "Should I write the L10
  brief?". On Dec 1, 2026 (09:27 CT) Gavin started the task "Write the CPAP sleep import brief?" from his Tasks page.
  On PR #789 he picked **"Add edits first"** (Dec 1, 2026), which added Part B2.
  His standing rules: **"I should be able to edit and tweak or correct everything in this app"**; Delta never acts
  without his yes; never plans over sleep; no scores, streaks or guilt. **Merging this brief approves the scope and the
  defaults below**, each marked as his to change.
- **Lane: PROTECTED.** New Dexie tables at the next free version (L3 takes v30, so expect v31; confirm at build time),
  carried by the backup, and a YOU composition change. No Engine change, no Health Bridge change, no TODAY change, no
  new dependency, no new provider. One builder PR, green CI, a fresh-context reviewer's exact-head PASS on the PR, and
  **Gavin merges**.
- **Starting commit:** written against `4d87d75` (master after #787). Starts only after D1 (every slice) has merged.
  Re-fetch `origin/master` and record the exact start SHA in the PR.
- **Builder:** Gavin names the chat (one builder at a time, Gavin, Nov 27: "one at a time"). Branch
  `claude/grayson-cpap-import-001`. **Reviewer:** a fresh-context reviewer, never the builder.
- **Order:** row **L10** in [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md), after D1 and before L7. L7 (the night plan)
  is its first reader. The order L0 > L6a > L9a > L9b/L9c > L1-L5 > L6b > D1 > L7 is unchanged.

## Privacy (binding for this row)

CPAP data is Gavin's health data. **No real myAir data, and no figure from it, goes into the repository, tests,
fixtures, screenshots, PR text, CI logs, issues or any web search.** Tests and screenshots use synthetic nights only.
The data lives in the phone's local store and his backup. Nothing here sends it to any service. Delta's chat reads CPAP
numbers only if he turns that on (Part D, off by default).

## Objective and benefit

GRAYSON can't see CPAP nights from ResMed's myAir app today, so Delta can't tell a short night on
the mask from a short night of sleep, and can't plan a day off around sleep. After this:

1. **He imports his myAir file** whenever he likes. Re-importing the same or a newer file only adds what's new.
2. **Each night lands on the right lived day**, even when his day sleep after a shift crosses myAir's day boundary.
3. **YOU shows one glance line** under his Garmin sleep: mask time, AHI and leak, nothing graded.
   Every number on it is his to edit, marked edited, undoable, and kept through any later re-import.
4. **When Garmin says he slept longer than the mask was on**, GRAYSON asks once, with one tap, instead of guessing.
5. **L7 can put the sleep block first on a day off**, with one line saying why, from his own nights.

## Where things stand (checked on master `4d87d75`)

- No CPAP, ResMed or myAir code. The word "CPAP" appears only in Alfred's record-search example and tests.
- Sleep comes in only as Garmin evidence: `src/domain/health/sleepImport.ts`,
  `src/application/externalSleepCommands.ts`, `src/application/garminSleep.ts`. Health Bridge reads Garmin only
  (`dataOriginFilter = setOf(DataOrigin(GARMIN_PACKAGE))`). Imported sleep is evidence, never an Engine input
  (GARMIN-001); a lived day's sleep entry is Garmin's unless he logged his own (GARMIN-003).
- No CSV import exists, and there is no zip library. The import UI is `src/ui/screens/health/HealthImportScreen.tsx`.
- YOU is built by D1 ([GRAYSON-DESIGN-002](GRAYSON-DESIGN-002.md)); this row adds one line to its sleep section.

## Ways in (research, Nov 30)

| Route | Ruling | Why |
|---|---|---|
| myAir to Health Connect, through Health Bridge | REJECT for now | ResMed's own help page says myAir asks Health Connect for steps only and shares nothing back. Recheck in a later Grok scout. |
| An official ResMed API | REJECT | There is no patient API; AirView is for clinicians. |
| Unofficial myAir login scrapers | REJECT | They would hold his myAir password and break without notice. |
| Garmin | Not a source | No CPAP data, but its asleep time is how Part C tells mask-off from less sleep. |
| **The myAir account export, `SLEEP_RECORD.csv`** | **BUILD OWNED** | Local-first, no account, no provider. The only file in the export with therapy data. |

## Part A — Import, and fix the day split first

1. **The file.** He unzips the myAir export on the phone and picks `SLEEP_RECORD.csv`. Columns, matched by header
   name: `SESSION_DATE`, `USAGE_HOURS`, `AHI`, `LEAK_50_PERCENTILE`, `LEAK_95_PERCENTILE`, `SLEEP_SCORE`,
   `MASK_SESSION_COUNT`. A small owned parser that handles quoted fields. A missing column, an unknown date format or a
   bad number refuses the whole file with "Nothing was imported" and the reason. Extra columns are ignored.
   `SLEEP_SCORE` is read and dropped: never stored, never shown (no scores).
2. **Preview, then import.** The preview says how many myAir days, the date range, and how many are new, changed or
   unchanged. Nothing is written before Import. One atomic write, one receipt.
3. **Stored as evidence**, copying the Garmin sleep pattern: one row per myAir day keyed by `SESSION_DATE`, a revision
   when a re-import changes a day, and a receipt per import. A day is never an Engine input.
4. **The day split.** ResMed counts a therapy day noon to noon. His sleep after a night shift crosses noon, so one
   sleep can be split across two myAir dates. Before any number is shown, myAir days are turned into **CPAP nights**
   by a pure, tested function:
   - Each myAir day covers its noon-to-noon window. The builder confirms from ResMed's public help pages which date a
     window carries (the day it starts or ends) and makes the split hour a setting (**noon, his to change**), like
     OSCAR's "day split time".
   - Each Garmin main sleep collects the myAir days whose windows it overlaps. A myAir day shared by two Garmin sleeps
     splits its mask time between them in proportion to their asleep minutes inside its window. A night's mask time
     never exceeds the window it came from.
   - The night is attached to the lived day its Garmin sleep belongs to (GARMIN-003's association).
   - A night built from two myAir dates carries a quiet "from 2 myAir dates" note in its detail.
   - A myAir day with no Garmin sleep in its window stays a night of its own on its myAir date, marked "no Garmin
     sleep to match", attached to no lived day until he picks one.
   - CPAP nights are derived when read, never stored, so a newer import or a change of split hour re-derives them.
5. **Ask him on the first import.** The first preview shows his three most recent nights as myAir dates, mask time
   and the Garmin sleep each was matched to, with "These line up" and "Change the split hour". Nothing is assumed.
6. **UNDO.** An 8-second UNDO after import, and "Undo this import" on the import line, which removes that receipt's
   new days and restores the revisions it replaced.

## Part B — One line on YOU

1. **The line**, in YOU's sleep section, under the Garmin sleep line, on the lived day the night belongs to:
   `Mask {h:mm} · AHI {n.n} · leak fine` (or `leak high`). Garmin's asleep time stays on its own line above it.
2. **Leak** is "fine" or "high" from the 95th percentile against ResMed's own large-leak mark. The builder cites the
   ResMed public page the mark comes from; if no page gives one, the line shows leak in L/min with no word.
3. **Not shown:** the myAir score, streaks, counts of short nights, under-4-hour marks, colors, grades, or the word
   "compliance". AHI is a plain number with no color: GRAYSON never grades therapy.
4. **Tap** opens the last 30 nights as a list, work and off days marked. Tapping a night opens its edit sheet
   (Part B2).
5. **The import line** at the bottom of the list: "myAir file from {date of the newest night}", with Import and Undo.
   No nag when it gets old. A reminder to re-export exists only if he asks for one.
6. **Not on TODAY.**

## Part B2 — Edit any night (Gavin, Dec 1, 2026, on PR #789: "Add edits first")

His standing rule: **"I should be able to edit and tweak or correct everything in this app."**

1. **One edit sheet per night**, from the 30-night list or a tap on the YOU line: **mask time, AHI, leak (50th and
   95th percentile)**, "doesn't count", the lived day the night belongs to, and his Part C answer. Any night he has,
   not only the last 30 (the list pages back).
2. **Edits are stored as his own correction on top of the import**, never by changing the imported row. A night
   built from two myAir dates (Part A4) is edited as one night; the edit applies to the night, not to either date.
   Plain checks only: mask time 0 to 24 h, AHI and leak not negative. No "out of range" judgement beyond that.
3. **Marked as edited.** An edited value shows the same **edited** mark as every other fixed value
   ([GRAYSON-EDITED-MARK-001](GRAYSON-EDITED-MARK-001.md)), and a tap shows what myAir said and each change.
4. **Undoable.** The 8-second UNDO after each save (FIX-UNDO pattern), and "Back to myAir's numbers" on the sheet,
   which removes his corrections for that night (itself undoable).
5. **A re-import never overwrites his edits.** A newer myAir file may revise the imported row underneath; the night
   still shows his edited value, and the tap-through shows that myAir's number changed since. Undoing an import never
   removes his edits either. If the night his edit sits on disappears (he changed the split hour or the lived day),
   the edit stays with the myAir dates it came from and the sheet asks him where it belongs. Nothing is dropped
   silently.
6. **Every reader uses the edited value.** The YOU line, Part C's question (it is not asked on a night whose mask time
   he edited) and Part D's day-off note all read the night after his edits.

## Part C — Mask off, or less sleep? Ask once

1. **When:** a matched night where Garmin's asleep time is more than mask time by **60 min (default, his to change)**.
2. **Where:** inline under that night's YOU line, for the newest such night only. Never a notification, never in the
   sleep block, so it doesn't use an alert slot.
3. **One tap:** "Part of it without the mask" · "Slept less than Garmin says" · "Skip". The answer is saved on that
   night and can be changed. Skip or no answer lets it go: the question doesn't come back for that night.
4. **"Don't ask about this"** turns the question off (his to turn back on).
5. **Nothing assumed.** An unanswered night counts as neither. No reader treats it as mask-off or as short sleep.

## Part D — What Delta can read

1. **A query** returns CPAP nights for a range, with each night's lived day, work or off day, his edits and his
   answer. Read-only.
2. **A day-off sleep note**, pure: over the last 28 lived days, median mask time on days off against work days, with at
   least 7 nights on each side (reusing `PICTURE_MEAN_FLOOR` style floors), nights marked "doesn't count" left out.
   It returns either one plain line, "Days off have run shorter on the mask than work days", or "not enough nights
   yet". No numbers in the line.
3. **L7 reads the note** (see the amendment in [GRAYSON-NIGHTPLAN-001](GRAYSON-NIGHTPLAN-001.md) Part 3): on a day
   off, the draft places the sleep block first and shows that line as the reason. This row builds the note; L7 shows it.
4. **Delta's chat** may read CPAP numbers only when "Delta can read my CPAP nights" is on: **off (default, his to
   change)**. When off, Delta's chat sees only the note's plain line.
5. **Advice:** CPAP nights are not an input to any recommendation in this row. Any later use follows GARMIN-003's rule:
   it may only soften advice or protect sleep, never push harder, and never shortens or plans into the sleep block.

## REUSE / OWN / BUILD FROM SCRATCH

- **REUSE:** the Garmin sleep import (revisions, records index, receipts, `writeAtomically`), GARMIN-003's lived-day
  association and owner-wins rule, `HealthImportScreen`, the FIX-UNDO 8-second UNDO, EDITED-MARK-001's edited mark,
  askProjection's floors. OSCAR's
  configurable day split time as a pattern only (no code).
- **OWN:** the myAir column mapping, the noon-to-noon to lived-day night builder, the YOU line, the night edit sheet,
  the one-tap question, the day-off note.
- **BUILD FROM SCRATCH:** a small CSV parser for one known file; no live route exists and adding a CSV or zip
  dependency isn't worth it for one file.

## Data

- New tables at the next free Dexie version: myAir days (keyed by date, with revision), their revisions, import
  receipts, and his night corrections and answers (keyed by night, each with a revision chain so the edited mark and
  "what it was" can be shown). Split hour and the two switches are settings rows.
- The backup carries every new table (dexie-export already exports all tables); restoring an older backup leaves them
  empty. Add the tables to the backup round-trip test and the CSV records export.

## Tests

- Parser: good file, quoted fields, missing column, bad date, bad number, extra column, score dropped.
- Night builder (property tests with fast-check): a day sleep crossing the split hour collects both myAir dates; a
  shared myAir day splits in proportion; total mask time is conserved; no night exceeds its window; no Garmin sleep
  keeps the myAir date; changing the split hour re-derives.
- Import: re-import is a no-op; a changed day makes a revision; UNDO restores.
- Edits (Part B2): editing mask time, AHI and leak marks each as edited; UNDO and "Back to myAir's numbers" restore;
  a newer import and an import UNDO both leave his edits in place; a night that moves keeps its edit and asks; every
  reader sees the edited value; bad input (negative, over 24 h) is refused with nothing saved.
- Part C: asks only over the threshold, once, never in the sleep block; "Don't ask" holds; unanswered counts as neither.
- Day-off note: floors, "doesn't count" excluded, plain line only.
- Browser: the YOU line at 320 and 360 px, the 30-night list, the first-import check, night mode.
- All fixtures synthetic.

## Acceptance (on his phone)

1. He imports his own file on the phone (it never leaves the phone): the preview count and range look right.
2. The first-import check shows three recent nights that match his Garmin sleep, or he moves the split hour until
   they do.
3. Yesterday's YOU sleep section shows the CPAP line under Garmin's.
4. He edits one night's mask time, AHI and leak: each shows edited, and UNDO puts it back. He edits again, then
   undoes the import and imports again: his edit is kept.
5. A night with Garmin well over mask time asks once; his answer shows in the list.
6. A backup made after import restores the nights.

## Excluded

Any live sync, Health Bridge change, myAir sign-in, AirView, reading the machine's own card, TODAY lines, alerts,
recommendation changes, therapy advice, and any use of the myAir score.

## Stop and ask Gavin if

- ResMed's public pages don't settle which date a therapy day carries, and the first-import check can't settle it.
- The file has columns or units other than the ones above.
- The build seems to need an Engine change, a Health Bridge change, a new dependency or a TODAY change.

## Decision record

Add `docs/decisions/GRAYSON-CPAP-IMPORT-001.md` with the authorization lines, his Dec 1 pick "Add edits first"
(Part B2), the defaults above (split hour noon, question threshold 60 min, Delta's chat reading CPAP off, never show
the score) and the privacy rule.
