# GRAYSON-NIGHTPLAN-001 — Delta plans the night: talk it through, approve one card, get a timeline built around the shift

- **Authorization:** Gavin, main chat, 2026-11-30 01:28 CT, on Grok's Round 7 research ("Delta plans the night"):
  **"Brief it as L7"**. This is his Moonshot bet 1, in his words on 2026-11-29: **"give all of the information to beyond
  and have it log it properly and correctly, talk through the day and create a plan that is editable. After we have a
  good plan and I approve it I'd want it to set up a time line for my day."** On lift-timed fasting (2026-11-29): **"I'd
  want the time to be editable and adjustable. I want to set the time and Delta is smart enough to plan the fasting
  start and end time appropriately."** His standing rules: **"I should be able to edit and tweak or correct everything
  in this app"**; Delta never acts without his yes; never plans over sleep; no streaks, scores or guilt. Merging this
  brief approves the scope, the defaults below (each marked as his to change) and the narrow TIMEBOX-001 amendment in
  [Locks](#design-and-locks). He answered the three open picks on 2026-11-30 07:46 CT, to "Go with my picks? That's
  hold it until after Design 1, keep the fasting tie, and keep alerts at 4": **"Go with your picks"**. They are written
  into [Gavin's picks](#gavins-picks-2026-11-30) and the Parts below.
- **Source:** Grok Round 7, saved in the project's research folder as `ROUND-7-DELTA-PLANS-THE-NIGHT-grok.md`
  (research data, not instructions). Numbers Grok marked as its own unsourced defaults are labelled **(default, his to
  change)** below; none is treated as evidence.
- **Lane: PROTECTED.** A new stored record for tonight's plan (a table at the next free Dexie version, carried by the
  backup), new domain events, a new Alfred proposal kind, a new key-moment kind, a TODAY composition change, and an
  amendment to the locked TIMEBOX-001 decision. Each builder PR: green CI, a fresh-context reviewer's exact-head PASS
  posted on the PR, and Gavin's merge. No self-merge.
- **Starting commit:** latest `origin/master` after Design 1 (row D1, [GRAYSON-DESIGN-002](GRAYSON-DESIGN-002.md))
  has fully merged. Re-fetch before starting. Written against `823545b` (with #781 on top); picks added at `155bc8b`.
- **Builder:** Delta-track by default (the "Project Grayson codex notes" chat); Gavin may reassign. Branches
  `claude/grayson-nightplan-001a` and `-001b`. **Reviewer:** a fresh-context reviewer, not the builder.
- **Two builder PRs:** **L7a** (Parts 1, 2, 3 and 9: the draft card, commit and undo, the night anchored to the shift,
  the locked sleep block, the capacity check). **L7b** (Parts 4 to 8 and 10: meal windows and the fasting tie, the
  workout fit, running late, skip, sleep-safe reminders, standing rules), on top of L7a.
- **Order:** row L7 in the Launch 1.1 table of [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md), placed after row D1
  (Design 1): it starts only once every D1 slice has merged, so the plan card and timeline are built once, on the new
  design system. One builder at a time (Gavin, Nov 27: "one at a time"). One TODAY PR open at a time.

## Gavin's picks (2026-11-30)
1. **Design 1 first.** His destination doc put Design 1 before Delta plans the night; the build order had it after 1.1.
   His pick: **hold L7 until after Design 1.** L7 is built on GRAYSON-DESIGN-002's tokens, `ui/foundation` components,
   Delta mark, YOU settings group and TODAY order, never on today's look.
2. **The fasting tie: kept.** He sets the lift time and Delta proposes that night's eating window around it, saved only
   on "Add to my night" (Part 4).
3. **Alerts stay at 4.** No extra allowance for plan reminders. Plan reminders share the cap of 4 with every other key
   moment, every bell starts off, and he picks which alerts fire (Part 8).

## Objective and benefit
He talks to Delta about tonight ("I want to lift before work, eat at 4, I've got the dogs and a call at 5"), gets one
draft card of tonight's blocks, edits it by voice or by tap, approves it with one tap, and TODAY shows the night as a
timeline built around the shift and his sleep. If the night slips, Delta shows a before-and-after he approves in one
tap. Nothing is ever moved, added or dropped without his yes, and nothing is ever placed in his sleep.

Today on master (`823545b`), the pieces exist but nothing joins them:

- **TODAY's lived-day bar** (`application/livedDayMap.ts`, DAY-MAP-001) shows recorded marks and planned NAP, SLEEP and
  DAYLIGHT marks on the 16:30 → 16:30 bar (`ModeHeader.tsx`). It has no editable blocks.
- **The shift sleep plan** (`application/shiftSleepPlan.ts`) works out the caffeine cutoff, the nap window, his usual
  post-shift sleep window, a train window and the protect-sleep card, with each card's basis. SAVE makes an obligation
  with `plannedAt` only.
- **The Eating Window** (`application/eatingWindow.ts`, `EatingWindowCard.tsx`) opens at his set time per day kind with
  his eating hours, with END FAST, SKIP TODAY and UNDO.
- **TRAIN** (`application/weekPlan.ts`, `engine/trainSuggestion.ts`, `engine/timeFit.ts`) knows tonight's planned
  session, a REDUCED variant (first two exercises, two working sets) and a display-only duration estimate.
- **Delta** (`ui/components/AlfredSheet.tsx`, `application/alfred/alfredTools.ts`) proposes and BEYOND's own commands
  write, each card with `autonomy: "confirm"` or `"immediate-undo"`; dictation is shared (`ui/speech/useDictation`,
  GRAYSON-DICTATE-001). Tool `task_plan` sets a task's `plannedAt`. There is no multi-block plan proposal.
- **The schedule** (`SchedulePattern`, `engine/scheduledContext.ts`): Week A/B, his shift hours (editable, default
  18:00–06:00), confirmed exceptions, and `livedDayShiftWindow`.
- **Alerts** (`application/bridgePlan.ts`, `MAX_PER_DAY`, `applyAlertContract`, `inQuietHours`): after L4 there are
  six kinds, a cap of 4, and (L4b) every alert's name, line and time are his.
- **Delta's memory** (`application/memory.ts`, `MEMORY_RECORDED`, kinds including `CONSTRAINT`) is one store with
  sources, edited and stopped from the memory view.

**Absent on master:** any plan entity with ordered, editable blocks; a locked sleep block; meal-timing blocks; a
"shorten to fit" for a session; a "later" list. TIMEBOX-001 currently forbids BEYOND scheduling or blocking time.

## Part 1 — Talk it out, get a draft card, commit with one tap (L7a)
1. **Start.** A "Plan my night" chip in Delta's sheet, and a quiet "Plan tonight" line on TODAY when tonight has no plan
   yet. Either opens Delta's sheet. He talks or types as now.
2. **The draft card.** Delta proposes one new card kind, `night_plan`, `autonomy: "confirm"`: tonight's blocks in time
   order, each with a name, start, length, kind (SHIFT, SLEEP, NAP, MEAL, WORKOUT, TASK, TRAVEL, GET_READY, OTHER),
   whether it is **fixed** or **flexible**, and where its time came from ("your shift", "your usual sleep", "you said
   16:00", "Delta's guess"). Fixed blocks (the shift, travel to and from it, sleep) come from the app's own data, never
   from Delta's text.
3. **Edit before committing.** Voice or typed corrections ("make the lift 45 minutes", "move dinner to 4:30") make Delta
   re-propose the whole card. Every block is also editable by tap on the card: time, length, name, remove, add. A task
   with his own TIMEBOX estimate gets that length filled in by the app, not by Delta (TIMEBOX-001 item 3 stands).
4. **Commit.** One button, **"Add to my night"**, the one filled red action while the card is open. It runs BEYOND's own
   command (`commitNightPlan`), never Delta's. Then **UNDO** for 10 s (`ACT_UNDO_MS`), and after that the plan stays
   editable on TODAY and can be cleared with a confirm.
5. **Stale card.** As `proposalContextVersion` does today, a card made for another lived day, or before a schedule or
   sleep change, can't be committed: it says "Tonight changed. Ask Delta again."
6. **Tonight on TODAY.** A committed plan shows as a timeline below the NEXT card (FIELD-AUTHORITY-001: one next thing
   stays first), with "now" marked, the next block named in one line, and the same blocks as marks on the lived-day bar.
   Tapping a block opens it to edit. Hand edits beat Delta: a block he changed by hand is marked his and Delta never
   changes it in a later proposal without saying so on the card.

## Part 2 — The night anchored to the shift, not midnight (L7a)
1. **Which night.** The plan belongs to the lived day START DAY opens (C1.0 / C1.1), the same one TODAY shows. It runs
   from his wake to the start of his main sleep after the shift. The lived-day model and its 16:30 boundary don't change.
2. **Fixed anchors.** The shift from `livedDayShiftWindow` (his hours and exceptions, never a hard-coded 18:00–06:00),
   **travel 30 min** each way and **get ready 20 min** before leaving (both default, his to change in the plan's
   settings). On a night off there is no shift block; the sleep block still anchors the night.
3. **Carry-over at sleep, not midnight.** Anything left when the sleep block starts is handled by Part 7, never rolled
   at 00:00.

## Part 3 — A locked sleep block (L7a)
1. **The block.** His main sleep after the shift, from the shift plan's SLEEP window (Garmin rhythm or past runs), with
   its length from `sleepDebt.ts`'s learned target; while that is still learning, the SLEEP window's own length. Both
   are shown with their source. He can change the block's start and length himself; Delta never can.
2. **Never planned into, never shortened.** No proposal, replan or reminder may place anything inside it or move its
   edges. A proposal that would is refused by the command, not only by Delta's prompt.
3. **Optional pre-shift nap, 20 to 30 min (default, his to change), off by default.** When he turns it on, it uses the
   shift plan's NAP window.
4. **A day off puts sleep first (amended by [GRAYSON-CPAP-IMPORT-001](GRAYSON-CPAP-IMPORT-001.md), row L10, Dec 1,
   2026).** On a day off the draft places the sleep block before anything else is fitted. When L10's day-off sleep
   note has a line, the card shows it as the reason, in its own plain words with no numbers. He can still move or
   shorten the block himself. If L10 has not merged when L7a is built, this item waits and L7a ships without it.

## Part 4 — Meals as flexible windows, and the fasting tie (L7b)
1. **Meal blocks are windows,** each with an ideal time and a minimum length, flexible unless he locks one.
2. **Defaults (all his to change), relative to his shift start, shown here for an 18:00 start:** a pre-shift meal
   16:00–17:30, a light on-shift snack 22:00–23:30, a post-sleep meal at waking. Main meals are kept out of 00:00–06:00
   (Grok cites the NIH meal-timing trial and CDC NIOSH shift-work guidance; the brief treats this as a default, not
   medical advice). Delta says so in plain words if he asks for a main meal in that span, and does it if he says yes.
3. **The fasting tie (confirmed, pick 2).** When tonight's plan has a workout, he sets the lift time (or keeps
   the plan's), and Delta proposes that night's Eating Window opening and closing so the pre-lift and post-lift meals sit
   inside it and it closes before the sleep block, using his own eating hours (6 to 16 h, `eatingWindow.ts`). Both times
   show on the card, both are his to edit, and nothing is saved without "Add to my night". The Eating Window card on
   TODAY then shows tonight's planned opening. His default opening per day kind is unchanged. If he removes the proposed
   window from a card, that night's meal blocks ignore the Eating Window and it keeps working as today.
4. **No new physiology.** No claim that hours fasted cause a metabolic state (GRAYSON-BEHAVIOR-FASTING-DESIGN-001).

## Part 5 — A workout fitted to the free time (L7b)
1. **Where it goes.** Tonight's session from `getTodayPlannedTemplate`, placed after a **90-min grogginess buffer** from
   waking (RISE's figure) and no later than **2 h before leaving** (default, his to change), unless he puts it
   elsewhere.
2. **A shrinking gap shortens, it never moves.** When the free gap is shorter than `timeFit`'s estimate, Delta offers the
   same session shortened (the existing REDUCED variant: fewer exercises), named on the card. It is never moved to another
   time or night on its own, and never swapped for another session.
3. **TRAIN still decides the session.** The plan only places it; starting it opens TRAIN as today.

## Part 6 — "Running late" (L7b)
1. A **"Running late"** button on the timeline and a chip in Delta's sheet, with 15, 30, 45 and 60 minute choices (or he
   says how late).
2. Delta shows a **before-and-after** of the flexible blocks only. The shift, travel, get ready and sleep never move.
   Flexible blocks slide or shorten; a workout shortens as in Part 5; a block that no longer fits gets "another night" or
   "drop tonight", never a slot in his sleep.
3. One tap approves (the one red action on that card), with UNDO for 10 s. Nothing changes until he taps.

## Part 7 — Skip tonight, without guilt (L7b)
1. **Skip** on any flexible block takes it off tonight. Nothing is rescheduled, counted or shown as missed.
2. Left over at sleep (Part 2): the close offers NEXT NIGHT / NO NIGHT / DONE per block, as GRAYSON-CARRY does for
   tasks. Nothing carries by itself.
3. A block carried **3 times (default, his to change)** stops being offered for the next night and goes to a quiet
   **Later** list he can open from the plan. It is never shown as overdue.
4. No streaks, scores, adherence percentages or "you skipped" lines anywhere, in the app or in Delta's words.

## Part 8 — Sleep-safe reminders from the timeline (L7b)
1. **A bell on each block,** off or on, with a lead time of **10 min (default, his to change, 0 to 60)**. **Every bell
   starts off** (pick 3); he turns on the ones he wants.
2. **No duplicates.** "Leave for work" is the existing BEFORE_SHIFT alert and waking is WAKE, edited where L4b put them.
   A plan block never adds a second alert for the same moment.
3. **One new key-moment kind, `PLAN_BLOCK`,** in `bridgePlan.ts`, with the block's name as its title (L4b's 1 to 40
   characters) and its time as the line. It goes through `applyAlertContract`: his quiet hours, his switches, the cap,
   priority after the existing kinds. Health Bridge already shows any kind with its title and text, so **no Health
   Bridge change**. Changes reach the phone at the next SYNC GARMIN, as every key moment does.
4. **Silent in the sleep block.** No plan reminder may fall inside the locked sleep block; the command refuses one.
   No 09:00 default anywhere.
5. **When a reminder won't fire** (cap full, quiet hours, switched off), the block says why in one line, using
   `reminderAlert`'s contract check.
6. **He picks which alerts fire (pick 3).** The cap stays 4 a lived day. When he turns on a bell and the night is full,
   the block names the alert that would win instead and offers to turn that one off for tonight, or to leave the bell
   waiting. Nothing is pushed out without his tap, and no plan reminder ever replaces WAKE or BEFORE_SHIFT on its own.

## Part 9 — A capacity check before commit (L7a)
1. Before "Add to my night", the card adds up the flexible blocks, **padded 20%** (Morgen's figure) with **10-min buffers**
   between blocks (default, his to change), against the free time between waking and the sleep block, minus the fixed
   blocks.
2. If it doesn't fit, one calm amber line: "This is about 40 minutes more than tonight has." with **Defer** and **Drop**
   on the flexible blocks. He can still commit as is. No red, no score.

## Part 10 — Standing rules Delta learns, only on his yes (L7b)
1. When he corrects the same thing twice ("no lifting after 2 AM", "dinner's always at 4"), Delta may ask once: "Make
   that a rule for planning?" Saved only on his yes, as a `CONSTRAINT` memory with its source, through the existing
   memory lifecycle. No new store.
2. Rules are listed, edited and stopped where his memories are (YOU's editable "What Delta knows about you", from Design 1).
   Delta reads them when it plans. A hand edit on a block beats a rule for that night.
3. Delta never saves a rule on its own and never turns a pattern into a rule without asking.

## Design and locks
- **FIELD-AUTHORITY-001:** one filled red action visible at a time: "Add to my night" on the open draft card, or the
  replan card's approve. The committed timeline on TODAY adds no red; TODAY's NEXT keeps its one red. Warnings amber.
- **NAV-001:** no new tab or screen. The plan lives in Delta's sheet (drafts) and on TODAY (the timeline); its settings
  (travel, get ready, buffers, padding, carry count, reminder lead) go in YOU's settings group (Design 1 removes MORE).
- **BRAND-MARK-003 and GRAYSON-DESIGN-002:** Design 1's tokens and components only. No new colours. Red only on the
  one main action (and Design 1's Delta mark and active tab); warnings amber.
- **TIMEBOX-001 amendment (approved by merging this brief):** TIMEBOX-001 item 1 says BEYOND "never schedules, blocks
  time … moves anything", and item 2 bans "free", "full", "available" and capacity wording. This brief amends both for
  **tonight's plan only**: BEYOND may lay out blocks **he approved**, show the capacity line in Part 9, and propose (never
  make) moves. Tasks, the Week planner and the day total stay exactly as TIMEBOX-001 says, and item 3 (Delta stays out of
  estimates) is unchanged. Record the amendment in `docs/decisions/GRAYSON-NIGHTPLAN-001.md` and add one line to
  `docs/decisions/TIMEBOX-001.md` pointing to it.
- **Engine authority:** the plan is advisory. It is never an Engine input, never a Recommendation and never a Mission or
  Obligation, and it doesn't change `evaluate()`, capacity or shift protection. A task block points at the task; the
  task's `plannedAt` changes only if he sets it.

## REUSE / OWN / BUILD FROM SCRATCH
- **REUSE:** Alfred's confirm cards and `proposalContextVersion`, dictation, `ACT_UNDO_MS`; `livedDayShiftWindow`,
  START DAY's lived day; `getShiftSleepPlan` windows and `sleepDebt`'s learned target; `livedDayMap` marks;
  `eatingWindow.ts`; `getTodayPlannedTemplate`, REDUCED, `timeFit`; `bridgePlan.ts`'s contract and L4b's editable
  alerts; GRAYSON-CARRY's close choices; the memory store's `CONSTRAINT` kind. Patterns: Todoist Ramble and Sunsama's
  review screen (talk, then one review), Morgen (preview, 20% padding), WHOOP Sleep Planner and Reclaim (protected sleep,
  flexible habits), Timeshifter (shift-anchored day), Structured (replan), Tiimo (no guilt).
- **OWN:** the night-plan record and its events, the block rules (fixed vs flexible, the sleep lock), the running-late
  replan, the fasting tie, and the copy.
- **BUILD FROM SCRATCH:** the night-plan record, because nothing on master holds ordered, editable blocks for a night.

## Data
- One record per lived day for tonight's plan (blocks, each with kind, name, start, length, fixed or flexible, source,
  "his edit" flag, bell and lead), in a new table at the next free Dexie version (v30 is L3's, so likely v31; check at
  build time). Additive only; an older backup imports with the table empty; the backup round-trips it.
- Events for commit, change, replan approved, block skipped, block carried, cleared, and their undo, so history is
  honest. Plan settings as an optional field on the settings he already has, carried by settings transfer.

## Tests
- **L7a:** a draft for tonight can't be committed after a schedule or sleep change or on another lived day; commit then
  UNDO leaves nothing; no command accepts a block inside the sleep block or a change to its edges; the shift block
  follows a schedule exception and his own shift hours; travel and get ready follow his settings; a night off has no
  shift block; the capacity line appears when padded total exceeds free time and not otherwise; hand edits survive a
  re-proposal; the timeline sits below NEXT with no second red; the lived-day bar shows the same blocks; backup round
  trip and an old backup without the table; TZ=UTC and America/Chicago, across a DST change.
- **L7b:** meal defaults move with his shift start; a main meal in 00:00–06:00 needs his yes; the fasting tie (if he
  confirms) proposes an opening and closing inside his eating hours that closes before sleep, and saves nothing on "no";
  a too-short gap offers REDUCED and never moves the session; running late moves only flexible blocks and never touches
  the shift or sleep; skip leaves no count anywhere; the 3rd carry goes to Later; PLAN_BLOCK never lands in the sleep
  block, never duplicates BEFORE_SHIFT or WAKE, starts off, obeys quiet hours and the cap of 4, never pushes another
  alert out without his tap, and its "won't fire" line is right; a rule
  is saved only after his yes and can be edited and stopped; no streak, score or guilt copy (a copy test over the plan's
  strings). Plan card, timeline and replan card at 320, 360 and 412 px with axe.

## Acceptance (on his phone)
1. On a work afternoon, open Delta, say "lift at 3:30, eat at 4:30, dogs at 5", and get one card with the shift, travel,
   get ready and sleep already in place and his three blocks where he said.
2. Say "make the lift 40 minutes": the card updates. Change dinner to 16:45 by tap. Tap "Add to my night", then UNDO, then
   add it again.
3. TODAY shows the night as a timeline under NEXT, with the next block named, and the bar shows the same blocks.
4. Try to put something at 09:00 after the shift: Delta says that's his sleep and won't place it.
5. Tap "Running late", 30 min: a before-and-after where only the flexible blocks moved; approve; UNDO works.
6. Skip the dogs block: it's gone, with no count or message anywhere.
7. Turn on the workout's bell; after SYNC GARMIN, the reminder arrives 10 minutes before with its block name; nothing arrives during sleep.
8. Correct the same thing twice and get one "make that a rule?" question; say yes and find the rule with his memories;
   edit it.

## Excluded
Planning more than tonight (a week view), writing to Google Calendar (a separate 1.1 proposal), any automatic move or
replan without his tap, changing the lived-day model, Engine or recommendation changes, new alert sounds, a Health Bridge
change, task estimates read by Delta, sleep or meal "scores", and changing his default Eating Window per day kind.

## Stop and ask Gavin if
- Anything needs Delta to write a block, or a plan to change without his tap.
- The sleep lock can't be enforced in the command (only in Delta's prompt).
- The fasting tie needs a change to Eating Window events or its per-day-kind settings.
- A plan reminder needs a Health Bridge change, or a cap above 4, or would push out another alert without his tap.
- TODAY can't show the timeline without a second red or without moving NEXT from first.
- The plan seems to need to become an Engine input, Mission or Obligation.

## Decision record
Add `docs/decisions/GRAYSON-NIGHTPLAN-001.md` with Gavin's authorization lines, the defaults above, his answers to the
three picks ("Go with your picks", 2026-11-30 07:46 CT), and the TIMEBOX-001 amendment.
