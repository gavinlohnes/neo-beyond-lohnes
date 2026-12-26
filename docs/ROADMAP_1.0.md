# BEYOND 1.0 Roadmap

> History since 2026-11-19. The current scored list is [EVOLUTION-BACKLOG](agent/EVOLUTION-BACKLOG.md) and the
> work queue is Next up in [GRAYSON-BUILD-ORDER](agent/GRAYSON-BUILD-ORDER.md) (Gavin, 2026-12-26).

Owner rulings, 2026-09-30 (ROADMAP-1.0-001). This is the build plan for BEYOND 1.0. When the
owner says "Advance BEYOND" or "let's work", follow the
[`Advance BEYOND` protocol](agent/DEV-FLOW-002.md#advance-beyond): verify live work and completion,
resume authorized work when ownership permits, or recommend one next objective for approval.
New work follows [`DEV-FLOW-002`](agent/DEV-FLOW-002.md); every merge needs owner approval. Historical Drop names,
feature history, and product rulings below are preserved.

## Destination — Project Grayson (Gavin, 2026-11-19)

Gavin approved [`Project Grayson`](PROJECT_GRAYSON_VISION.md) as the destination: BEYOND is what was
built; Project Grayson is what it is becoming; GRAYSON is the Life OS; Delta is the companion
intelligence inside it. Existing work is preserved and classified **Preserve / Adapt / Connect /
Deepen / Replace carefully / Retire / Defer**, not discarded for a rewrite.

The report-only [current-product baseline](PROJECT_GRAYSON_BASELINE.md) merged as PR #586. It found
that BEYOND already contains most of the suit and recommended orchestration around lived transitions,
not a rewrite or a broad autonomy push. The documentation/design-only
[`LIVED-DAY-ORIENT-001`](agent/LIVED-DAY-ORIENT-001.md) objective merged as PR #587. Gavin then
reviewed and approved a documentation-only refinement of the opening relationship, adaptive Delta
voice, action limit, day-off philosophy, and difficult-day response. The isolated phone-first
prototype remains open as PR #589 and authorizes no implementation. The report-only
[Research-to-Evolution Synthesis](GRAYSON_RESEARCH_SYNTHESIS.md) compares commercial/open-source
donors with verified BEYOND capability and recommends `LIVED-DAY-ORIENT-PRODUCTION-001` as the first
bounded production evolution. That recommendation is not implementation authority. The existing
queue and active PRs continue unless Gavin explicitly reprioritizes them.

## Now — BEYOND 4.0 "The Chief of Staff" (Gavin, 2026-11-15)

Approved transformation in four releases: a foundation + zero-effort input → b coach brain → c self-running week → d
TODAY as a mission briefing. [Master brief](agent/BEYOND-4.0.md) with Gavin's five decisions.

## Completed — ship existing work before anything new (Gavin, 2026-11-15: "Go")

From the [audit](audit/AUDIT-REPORT.md): 1 week planner (#529, merged) → 2 timeline editing (#540, merged) →
3 #482 closed, #473 parked (Gavin) → 4 ALFRED-FIX-001 (#541, merged) → 5 documentation truth (#542, and the Doctrine's
"AI optional" note replaced by owner approval) → 6 the field gate on the
phone. New objectives start only after these. Live status: CURRENT_CHECKPOINT and GitHub.

Earlier: HABIT-RHYTHM-001 (2026-11-14) merged as #520.

## Earlier field priority — complete the 3.0 field gate

**Apps Checklist completed, 2026-11-04.** All ten deliverables across A1–A9 are merged through
PRs #405, #406 and #410–#417. Master is at Dexie v25 and the integrated gate passes 432 test files
and 3,510 tests plus architecture, TypeScript, production build and PWA generation. Snippets,
Share Inbox, Smart Lists, Routine Player, Habits, Daily Note, Collections, Highlights, Google
Calendar and IFTTT are now one tested system; provider keys remain phone-local and outside backups.

**Now: resume `ROTATION-FIELD-001`.** The checklist merge satisfies the mission's pause condition.
The remaining 3.0 launch gate is not another speculative feature: Gavin daily-drives BEYOND through
one complete work run and the first full day off, with checkpoints at final shift, next wake and
full day off. Record `FIELD · INCIDENT`, `FRICTION`, `MISSING JOB`, `TRUST GAP`, or `CLEAR` through
the existing LOG → NOTE path. Repository tests cannot substitute for this physical-phone evidence.
The mission is report-only; any resulting repair or post-3.0 build receives its own bounded brief
and owner approval. After a clean or reconciled rotation, the planned 3.1 direction is the
self-running week described in [`BEYOND_AFTER_3`](BEYOND_AFTER_3.md), refined by field evidence.

## Active priority

**Completed, 2026-10-31 — Alfred is part of BEYOND (#346–#350).** Owner rulings RULES-2026-10-31
(online allowed, Alfred core, Anthropic approved, notifications at key moments), then "go cheap + 1
and 2" and "Make it so" for the fifteen ideas. Shipped:
- Alfred on Claude, cheap by default with THINK HARDER; his brief leads TODAY; cards for food,
  water, sleep, weight, reminders, notes, check-in, work start/end, tasks, clean day, urges.
- Memory with Forget (schema v16); whole-history search and period reads.
- Speak answers; DEBRIEF MY SHIFT; weekly review, flip plan, meal plan and grocery starters.
- MONTH in DATA with sleep owed; "Ask Alfred" on a day and on every vital.
- Health Bridge 0.9.0: notifications at the key moments around each shift and a home-screen widget.
- The launch brief shows once per lived day.

Briefs: [ALFRED-001](agent/ALFRED-001.md), [ALFRED-003](agent/ALFRED-003.md),
[ALFRED-004](agent/ALFRED-004.md). Alfred's monthly spend now shows in the sheet (ALFRED-005); Garmin checks itself every 3 hours
(GARMIN-AUTO-001); the weekly review writes itself and Alfred's memory joins MORE → MEMORY
(ALFRED-006); Ask Alfred from the Garmin sheets and after a workout (ALFRED-007). Next candidates for Gavin to pick
from: reminders at an exact time of day (tasks due this week now notify at 16:00 on the day); Garmin sync without a tap;
real-phone tuning of the brief and the moments after a week of use.

**Completed, 2026-10-19 — TONIGHT-001 (#255, #256).** Gavin approved the TONIGHT release from the product
discovery proposal: no frozen days (PR 1), then the morning call, wake card, quick log, night-closed
summary, briefing and honest headline on TODAY (PR 2). Builder: Claude Code.
[Brief](agent/TONIGHT-001.md). Both PRs are merged; final CI: 2,700 passed, 1 skipped.
Next preparation: [GARMIN-001 discovery](https://github.com/gavinlohnes/neo-beyond-lohnes/issues/257),
starting with phone/watch compatibility and the Health Connect check. Integration implementation
has not been approved.

**Owner approval, 2026-10-18 — BODY-PROGRESS-001.** Gavin approved Codex building the BODY
Progress overview, dated measurement interface and photo timeline/comparison using existing
storage/commands. [Brief](agent/BODY-PROGRESS-001.md). It stays separate from Claude's SUIT-001
(#242) and the merged pin-expiry repair (#243); no shared TODAY/global-style implementation.


**Current owner objective, 2026-10-18 — COMMAND-CENTER-001, then SUIT-001.** Gavin approved
visible modes, the COMMAND tab and one LOG entry (2026-10-17) and accepted the command-center
prototype (2026-10-18). Briefs: [`agent/COMMAND-CENTER-001.md`](agent/COMMAND-CENTER-001.md) and
[`agent/SUIT-001.md`](agent/SUIT-001.md); one PR each, in order. BODY overview follows SUIT-001
as a separate objective.

Previous: **Current owner objective, 2026-10-17 — ULTIMATE-FOUNDATION-001: Connected Health Record.**
Gavin approved BODY lived-day browsing, direct metric/source/History exploration, a raw water
trend and existing TODAY FUEL evidence links, with retained input and canonical current-day writes.
Brief: [`agent/ULTIMATE-FOUNDATION-001.md`](agent/ULTIMATE-FOUNDATION-001.md). Historical browsing
is read-only; no Engine/schema/event/backup/dependency change. REVIEW-001 (#231) remains separate.

Historical priority before this approval: Recently merged: COMMAND-ATOMICITY-002 (#226, issue #225), which
makes the remaining compound commands atomic; BODY Daily Health Record (#212), the operator
experience stages 2–5 for shared shell, TODAY, TRAIN and MORE (#214–#217), BODY Insights &
Progress (#218), Guided MORE + Low-Energy TODAY (#220) and WORKOUT-ATOMICITY-001 (#223, issue #221),
which saves each workout row and its event together. Operator stage 6 (consolidation) waits for
field evidence; VCC-001 stays paused. See CURRENT_CHECKPOINT for the latest handoff.

## Goal

BEYOND 1.0 means TRAIN and BODY work perfectly and the whole app feels finished, calm, and fun on
a night shift.

**Principle:** each screen does one job and shows less.

## Vision

Current product vision and creative approach: [`PRODUCT_DIRECTION`](PRODUCT_DIRECTION.md).
Historical build choices and queue entries below remain useful context, not permanent design
constraints. Builders may propose better outcomes and ambitious alternatives; Gavin approves
priorities and any locked/Protected amendments before implementation. Favor complete experiences
rather than automatic micro-milestones; no standing authority to begin unrelated work.

### Command Center Rules

Owner rulings, 2026-10-03.

1. Replace an app's core job, not all its features.
2. Four tabs are fixed: TODAY, TRAIN, BODY, COMMAND. No new tabs. (Amended 2026-10-17,
   COMMAND-CENTER-001: COMMAND replaces MORE; was TODAY, TRAIN, BODY, MORE.)
3. Every new feature must state when it surfaces. Default home is Tools; it appears on TODAY only in
   the phase where it matters.
4. The per-phase row cap is enforced by test. A new item on TODAY must replace an existing one.
5. Burden Meter is the judge: a feature that raises burden has failed.

## Build order

Historical build batches below used at most 3 changes per Drop. New objectives use a bounded
brief under DEV-FLOW-002; the old batching rule does not require a formal Drop.

### Drop 1 — Declutter I

- START WORKOUT on TRAIN's first screen, with template/variant overrides behind "Change".
  **Done (PR #118, merged).**
- During a workout, show only the current set and collapse finished sets. **Done (stacked in PR #119).**
- On TODAY, collapse a finished check-in to one line and cut helper text/dead space so MARK WORK
  ENDED and SHIFT DOWN are visible without scrolling. **Done (stacked in PR #119).**

### Drop 2 — Declutter II

- Shrink BODY's STATUS box and collapse once-a-day forms (sleep, bodyweight, protein) so the
  hydration buttons are on the first screen. **Done (PR #120, merged).**
- Cut slogans, section intros, and repeated text app-wide. **Done (PR #120, merged).**
- Remove decorative red (headers, section labels, corner brackets, the status strip edge, BODY
  selected chips). **Done (PR #120, merged).**

### Drop 3 — Tidy

- Move Planned Work to TRAIN only. **Done (PR #121, merged).**
- Add a Settings group in MORE: Nutrition Targets; backup status (replacing TODAY's reminder);
  the SYSTEM panel inside Diagnostic detail. **Done (PR #121, merged).**
- Adopt Lucide icons to replace multi-line row descriptions. **Done (PR #121, merged).**

### Drop 4 — TRAIN

- Live PR alerts. **Done (PR #122, merged).**
- A finish-workout summary. **Done (PR #122, merged).**
- Hold-to-confirm on finish. **Done (PR #122, merged).**

### Drop 5 — BODY

- A weight trend with "lowest since", milestones, and a projected goal date. **Done (PR #123, merged).**
- One-tap "same as yesterday" meals. **Done (PR #123, merged).**

### Drop 6 — Quit tracker

- A generic habit to avoid, named by the owner in the app. **Done (PR #124, merged).**
- It shows "clean days this month" (never a resetting streak). **Done (PR #124, merged).**
- A one-tap urge log (time + trigger). **Done (PR #124, merged).**
- A post-shift plan inside SHIFT DOWN. **Done (PR #124, merged).**
- Money saved. **Done (PR #124, merged).**

### Launch polish (owner-added 2026-10-01, after a review against the Launch Vision prototype)

- A quieter TODAY on calm days. **Done (PR #125, merged).**
- Mono type for small labels only; red off routine buttons. **Done (PR #125, merged).**
- BODY/TRAIN tidy: disclosure rows instead of button stacks, Planned Work under the workout card,
  LOG clear of the screen edge. **Done (PR #125, merged).**

### Drop 7 — Tie together

- A weekly check-in screen: weight trend + goal date, workouts + PRs, quit-tracker days, protein
  average. **Done (PR #126, merged).**
- Home-screen quick-log shortcuts: water, weight, meal, urge. **Done (PR #126, merged).**

### Then: field use

Two weeks of field use. Fix whatever bugs the owner. That's 1.0.

### Field-test weekend (owner-added 2026-10-03)

Built during field use, by owner decision: the field test becomes a before/after, with the Burden
Meter (merged 2026-10-03 05:27 UTC) as the baseline line for the Oct 16 debrief. One Drop at a
time, each briefed by the owner.

- **Drop 0 — field fixes:** the saved schedule answers "Are you working today?"; open screens
  follow the 16:30 roll. **Done (PR #130, merged).**
- **Drop 1 — Day Ledger + Burden Meter.** **Done (PR #131, merged).**
- **Drop 1.5 — protein + sleep totals fix:** one protein total on every screen, DELETE for a
  protein-only log, correcting to 0 points to DELETE, "Same food?" for a protein log and a meal
  logged moments apart. **Done (PR #138, merged).**
- **Drop 2 — Shift Clock v1** (TODAY by shift phase, row cap by test, Time-Fit line), with rulings
  (a) no MARK WORK ENDED before the shift and (b) no check-in prompt before or during it.
  **Done (PR #132, merged).**
- **Progression re-entry** (14+ days away → ~90%). **Done (PR #134, merged).**
- **Sleep draft** ("Slept up to 7h 15m?" after Shift Down). **Done (PR #135, merged).**
- **The Ribbon** (the last 28 lived days in Weekly, one column each). **Done (PR #136, merged).**
- **Read-only findings** in Weekly (sleep before workouts, before vs. after the shift, when urges
  came, stalls, exercise stories — counts only, with an abstain floor). **Done (PR #137, merged).**
- **Weekend push (owner: "go all out", 2026-10-03)** — one PR each, built back to back:
  - **Drop 3 — sleep entry guardrails:** whole hours and minutes 0–59, the "outside the usual
    range" check on corrections too, and BODY's SLEEP tile says "latest of N" when a day has more
    than one entry. **Done (PR #139, merged).**
  - **Drop 4 — urge if-then plans** (stretch): your own plan per trigger, shown right after an
    urge, with PLAN USED / NOT THIS TIME. **Done (PR #140, merged).**
  - **Drop 5 — check-in draft** (stretch): the form opens with your last answers and what's been
    logged since; never auto-confirmed; records CONFIRMED / ADJUSTED. **Done (PR #141, merged).**
  - **Drop 6 — expenditure readout** (read-only, in Weekly): an estimated kcal-a-day range from
    logged meals and the weight trend. **Done (PR #142, merged).**
  (The urge-timing finding shipped with the findings.)
- **Field-test soak (2026-10-03):** 2½ simulated days of the owner's routine through the real app
  found one data bug and several frictions. Shipped mid-test, dated so the Oct 16 debrief can tell
  before from after:
  - **Drop 1.6a — field polish:** no empty "0 lb x 0" sets; History and the workout summary in
    plain words; Minimum Day without jargon; MORE re-tap returns to its menu. **Done (PR #144, merged).**
  - **Drop 1.6b — TODAY behavior:** the sleep draft counts from your last activity after the shift;
    Minimum Day's offer shrinks to one line; MARK WORK ENDED waits for the last hour of the shift;
    no work-day memory on a day off. **Done (PR #145, merged).**
- **FIELD-NAV-001 — position and reveal reliability:** every tab opens at its top; UPDATE
  CHECK-IN and disclosures open into view. **Done (PR #149, merged).** Follow-up: tab switches
  from buttons inside a screen also start at the top; a revealed surface clears the real bottom
  nav (iPhone safe area included); reduced motion tested in a real browser. **Done (PR #150,
  merged).**

### After the field test (owner ruling, 2026-10-04)

The Oct 16 debrief is dropped: BEYOND keeps improving now instead of waiting out the field test.
Items once held until after Oct 16 (the Engine reacting to evidence, Week Ahead, deload/stall
suggestions, wildcards) are no longer date-gated, but each still needs its own owner brief, and
adopting a finding as an Engine rule still needs owner sign-off (ruling 2026-10-03).

- **Undo after every log** (owner ruling 2026-10-03; scope approved 2026-10-04: water, sleep,
  weight and protein, in BODY and on TODAY). **Done (PR #151, merged).**
- **FOUNDATION-A-F1 — lived-day series, personal baselines in Weekly** (owner approval
  2026-10-04, with addendum; water fix: one entry of 40 oz or more counts a day). **Done (PR #152,
  merged 2026-10-04).** Now in its field-test stop: about 3 work rotations (~3 weeks, to about
  Oct 25). Passing tests doesn't authorize F2, F3 or F4; field use is the gate.
- **Plain words** (owner ruling 2026-10-04: "fix the developer wording"): TODAY's check-in row
  reads CHECK-IN (was STATE INPUT); "this BeyondDay" becomes "today" / "the day" on the End Day
  card and in Minimum Day; the no-check-in card's "Guidance remains deterministic, but less
  informed" becomes "Suggestions still work without one; a check-in just helps them fit." A test
  keeps those terms off TODAY, BODY, TRAIN, Weekly and History. **Done (PR #154, merged).**
- **Red ALL GOOD stays** (owner ruling 2026-10-04: "I don't mind some of the red. I kind of like
  it."). Not a defect; no change.
- **DUP-MEAL-001 — duplicate-meal prompt** (owner brief 2026-10-04; built by Codex). **Done (PR
  #155, merged).** First Codex-built Drop under the builder-roles rules.
- **DUP-MEAL-002 — SAME AS YESTERDAY duplicates** (owner approval 2026-10-04, option B): the
  duplicate-meal prompt covers the SAME AS YESTERDAY batch too. **Done (PR #157, merged).**
- **Soak-run fixes** (owner approval 2026-10-04, option A): eight frictions from a scripted
  night-shift → day-off walk through the real app (Shift Down repeating, a contradictory header at
  15:00, leftover developer wording, a stale schedule-screen promise). **Done (PR #157, merged).**
- **PR-CARDS-001 — PR record cards** (owner brief 2026-10-04, Queue item 3): a quiet red-outlined
  PR tag, and every PR kept as a card in TRAIN → RECORDS. **Done (PR #164, merged 2026-10-04).**
- **HUD-001 — HUD design system** (owner brief 2026-10-04, Queue item 1; doctrine amendment 1A):
  black, one red, cut corners, 1px lines, self-hosted fonts, every screen except Weekly.
  **Done (PR #160, merged 2026-10-04).**
- **BACKUP-AUTO-001 — automatic backup** (owner brief 2026-10-04, Queue item 2; decision 2A):
  opt-in, due-on-open backup shared to a destination Gavin picks, monthly restore check, no server.
  **Done (PR #162, merged 2026-10-04).**
- **BODY-TIMELINE-001 — transformation timeline** (owner brief 2026-10-04, Queue item 4): BODY →
  BODYWEIGHT → SHOW TIMELINE shows 90 days of weight with PRs, clean-day milestones (7/30/60/90/
  180/365, a count, never a streak), weight milestones and the goal date pinned; filters per kind;
  read only. Example: tapping a marker reads "Machine Chest Press: heaviest yet (145 lb)", the
  finish summary's own words. **Done (PR #166, merged 2026-10-04).**
- **HUD-002 — sprint cleanup** (Gavin's sprint go-ahead 2026-10-04): contrast comment and test gaps only. **Done (PR #168, merged 2026-10-04).**
- **GYM-001 — gym screen** (owner rulings 2026-10-04, 1A/3A): GYM MODE in an active workout opens a
  full-screen, one-handed view (typeable weight/reps, LOG, ghost set, auto-advance, screen awake,
  plate math and warm-up ramp for barbell lifts). **Done (PR #170, merged 2026-10-04).**
- **GYM-002 — cue text per lift** (owner sign-off 2026-10-04, "1. a, 2. A"): a cue under the lift's
  name in the gym screen, stored as an `EXERCISE_CUE_SET` event (in backups, no database upgrade).
  **Done (PR #173, merged 2026-10-04).**
- **NOTES-SWEEP-001 — day-off notes sweep** (owner rulings 2026-10-04, 1A / 3 "A and B"): on a day off, "Sweep your notes · 6 waiting" walks open notes one at a time (DONE / MAKE IT A TASK / KEEP / hold DELETE with UNDO). **Done (PR #175, merged 2026-10-04).**
- **NOTES-HANDOFF-001 — shift handoff** (owner rulings 2026-10-04, 1A/2A): after MARK WORK ENDED, "Note for next shift?"; the next work day opens with "From last shift" until GOT IT; stored as events. **Done (PR #177, merged 2026-10-04).**
- **NOTES-CAPSULE-001 — time capsule** (owner rulings 2026-10-04, 1A/2A): MORE → TIME CAPSULE seals a note for 1/3/6/12 months; it opens on TODAY that day until GOT IT; text hidden until then; stored as day-independent events. **Done (PR #179, merged 2026-10-04).**
- **WALKTHROUGH-001 — phone-size walk-through** (owner ruling 2026-10-04): report in `docs/agent/WALKTHROUGH-001.md`, 13 screenshots; nothing broken, 13 polish findings for Gavin to pick from. **Done 2026-10-04.**
- **GYM-POLISH-001 — gym screen follow-ups** (Gavin's "A" on #170, 2026-10-04): EXIT 56 px, focus into gym mode and Escape closes it, wake lock released before replaced, NEXT EXERCISE on a finished exercise. **Done (PR #171, merged 2026-10-04).**
- **CLEANUP-002 — gym mode and TODAY polish** (Gavin's "Let's do B. All 13", 2026-10-04): walk-through findings 1–4, 11, 13 and the sweep's silent UNDO failure; e.g. gym mode shows "Last set: Machine Chest Press #1 — 110 × 10" with the PR tag and UNDO. **Done (PR #182, merged 2026-10-04).**
- **CLEANUP-003 — words and clutter** (Gavin's "Let's do B. All 13", 2026-10-04): walk-through findings 5–10 and 12 plus the Windows test timeouts; e.g. TRAIN's advice reads "Last time a set was skipped or short, so keep the same weight." **Done (PR #184, merged 2026-10-04).**

## Queue

_Refreshed 2026-11-19 (Gavin: "Yes, refresh the roadmap queue"), last updated from master `b26c309`. The checkpoint holds
the live objective; this is the order. Everything below "Earlier queue entries" is history._

**Approved tonight** (Gavin, 2026-11-19: "1 through 5 are approved. You may work in whatever order is best. Keep usage
as low as we can.")
1. **ONE-LOOK-002:** finish the one look. REVIEW, TRAIN history/records, MY PROGRAMME, and the 44 px Ask Alfred. PR #572.
2. **EXPORT-001:** readable CSV export ([brief](agent/EXPORT-001.md)). PR #573.
3. **NUTRIENTS-001:** fiber and sodium. **Stopped, Protected.** It needs new stored fields on saved meals and the
   meal-log event (schema, events, backup), which wasn't part of the approval as described. Waiting for Gavin.
4. **TODAY-SPLIT-002 slice 2:** TODAY TOOLS out of `TodayScreen.tsx` ([brief](agent/TODAY-SPLIT-002.md)). **Stopped**
   under the brief's own rule: the TOOLS code reads 141 pieces of TODAY's shared state, so "explicit props" means
   reorganising that state. Waiting for Gavin.
5. **METRIC-CHANGE-001:** "what changed" on the metric pages. **Mock first**, as promised to Gavin. The pages already
   show the 90-day direction and work/off medians, so the mock proposes what new comparison would earn a line.

**Merge delegation** (Gavin, 2026-11-19: "You have permission to merge from now on. As long as it works in good to
have you merge."). It conflicts with DEV-FLOW-002's "no self-merge", so Gavin chose to amend the charter. The
amendment is [#574](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/574), which is Protected and his to merge. Until it lands,
Builder merges are paused. Already merged under the permission: #569, #570, #571.

**In flight**
- **METRIC-PAGE-002 slice 3 — finished workouts on the shared metric page** ([brief](agent/METRIC-PAGE-002.md)).
  Builder: #567's builder (Gavin, 2026-11-19). Slices 1 weight (#566) and 2 protein (#567) are merged.

**Next, in order**
1. **TODAY-SPLIT-002.** Brief merged (#570). Slice 2 (TOOLS) is stopped (see item 4 above); a smaller first slice
   (the confirmation toasts, about 18 inputs) is proposed to Gavin.
2. **BODY protein tap.** BODY's NUTRITION card opens calories; a tap on its Protein meter opening the protein page is
   one small objective after slice 3 (Gavin leaned yes, 2026-11-19; needs his go).

**Harvest backlog still open** (ranked in [HARVEST-001](agent/harvest/HARVEST-001.md) and
[HARVEST-002](agent/harvest/HARVEST-002.md); research is not approval, each needs its own go)
- HARVEST-001 #9 **MONEY-DISCOVERY-001**: report only.
- HARVEST-002: home-screen Capture entry (validate launcher limits first), manual timeboxing, micronutrients
  (each conditional on its own owner decision).

**Delivered from the harvests** (so they are not re-proposed): one metric page for water, steps, resting heart rate,
calories, weight and protein (#1, #7 direction line, #10 food sources); set effort and warm-ups (GYM-UPGRADE-001, #2,
#12); calorie target proposal (#3); "N times a week" habits (#4, HABIT-QUOTA-001); week planner (#529); capture
parity (#557, #564); the live workout and gym mode (GYM-FOUNDATION-001, #569, HARVEST-001 #8); every sheet on the
foundation (SHEETS-FOUNDATION-001, #571, HARVEST-001 #11).

**Open, separate:** #473 BIG-IDEAS shift what-if (draft, last touched 2026-11-15).

**Phone checks owed to Gavin:** HABIT-QUOTA-001 (three Done days, then Monday), the WEIGHT and PROTEIN pages from
TODAY, CAPTURE-PARITY-002 (two open notes on a work day).

### Earlier queue entries (history)

**Owner objective, 2026-10-14 — REVIEW-001 data review.** Gavin approved the plan in
`docs/agent/REVIEW-001.md`. Phase 1a (PROTECTED) is approved to start once that brief merges. It covers
the Review hub, Monday weekly review, monthly review, measurements, on-device progress photos and the
weekly focus. The existing REVIEW screen (the Recommendation Ledger) becomes Review's Recommendations
section. Phase 1b (strength and muscle analytics, after about 3 weeks of real training), the
operator-set targets (C2) and JOURNAL-002 each need their own go-ahead.

**Current owner objective, 2026-10-09 — Delta removal and intelligence preservation.**
Gavin approved this Protected cleanup. Audit of fresh master found no active Delta assistant,
model integration, AI-specific dependency or storage contract to remove. Correct misleading active
documentation and preserve all useful deterministic intelligence, workflows and compatibility;
no replacement AI infrastructure or runtime changes are needed. Verification and independent
exact-head review belong in the cleanup PR; green required CI and Gavin's merge approval remain required.

**Completed — product direction and creative freedom transition.** PR #210 merged at
`1170a13bbbd96627665087cef203e45d662f3a86`. Smart by design, AI optional replaces the standing
Delta-advisor requirement. The follow-up audit above resolves the assumed future cleanup requirement.

**Completed — focused meals, Product Experience Milestone 3.** PR #209 merged at
`5a021de81d73520c3ed3a32d47ca5e5d85e69a76`. Its scope/evidence remain in the UX register,
checkpoint and PR; no active meal implementation overlaps this cleanup objective. VCC-001
stays paused, not canceled or superseded. Prototype PR #204 remains separate and untouched.

**Historical objective, 2026-10-09 — searchable SYSTEM catalog.** PR #207 is merged at
`9b2e62417d639eb541b1de47e1b52ff9f5502845`. Gavin approves the bounded 18-entry catalog of
existing destinations, with browsable groups and local name/alias filtering. Four tabs,
canonical workflows and separate record search stay; no new commands, storage or dependencies.
This objective is merged; milestone 1 below is historical. VCC-001 remains paused.

**Historical owner objective, 2026-10-08 — Command Console production milestone 1.** The meal
round trip and recovery-focus follow-up are integrated through PRs #205/#206. Gavin now authorizes
a compact production TODAY console inspired by PR #204 Concept A, with persistent WATER/MEAL/
SYSTEM controls under the narrow placement exception in the UX Decision Register. Existing four
tabs and all capabilities remain; phase meanings/timed prompts, active-operation priority,
canonical Engine/commands, records, corrections and backups are preserved. Complete searchable
System Launcher is Milestone 2 and is not started. VCC-001 remains paused, not canceled or
superseded. This does not integrate the prototype PR or deploy anything. Current handoff:
`docs/agent/CURRENT_CHECKPOINT.md`.

**Owner priority 2026-10-08 — Product Unification.** The bounded first milestone is the
existing TODAY → BODY meal-logging round trip, followed by explicit return with context and
undo/correction access preserved. It takes priority over VCC-001, which is **paused**, not
canceled or superseded. No broader redesign, State Rail work, or PR #204 integration is
authorized by this milestone. Current implementation handoff: `docs/agent/CURRENT_CHECKPOINT.md`.

The Queue preserves owner priorities; it is not standing implementation authorization. Builders
proactively recommend additions, alternatives and useful next outcomes; Gavin decides priorities
and approves objectives. Each approved objective has one concise durable brief under DEV-FLOW-002
with authorization, risk lane, scope/exclusions, acceptance evidence, starting commit, Builder,
and active PR. Existing approved scope documents may serve as that brief; no duplicate Drop or
separate authorization PR is required.

**Owner brief 2026-10-05 ("Advanced batch").** Rulings, same day:

- **The field-week hold is lifted; build now.** Field notes still jump the queue for any TRAIN or
  BODY break. Example: a GitHub Issue labeled `field` saying "LOG doesn't save in gym mode" goes
  ahead of everything below.
- **The app icon stays** (`public/icons`, the bat). It may appear on the icon and the boot screen
  only (the HUD no-logo rule is amended), used as-is, never redrawn. Example: BOOT-001 shows the
  icon file itself, not a traced or animated copy.
- **Approved merges:** System Status is one line on TODAY; Briefing and After Action Report are
  one report; the Mirror lives in Weekly. Example: there is no separate "Mirror" screen; it is a
  closed row in Weekly.
- **The review account stays in the Queue; nothing waits on it.**
- **Gavin's answers, 2026-10-06 ("1. A 2, a 3. A"):** (1) STATUS-001 merges with the proposed
  thresholds — RED: a RED check-in or under 4 h sleep; AMBER: a YELLOW check-in, under 6 h sleep,
  or 3+ strength sessions in 4 days. (2) Order after STATUS: FIND-001, MIRROR-001, then REPORT-001
  (Mirror moves ahead of the report). (3) Week Ahead rule A: a workout on each day off, none on a
  work day, following the A/B rotation, at most 2 days in a row. Example: a week with Thu/Fri off
  and Sat–Mon on shift suggests workouts Thu and Fri only. (The smaller choices Gavin wasn't asked
  to answer stay as built until he says otherwise: +WATER opens the quick-add; boot "DAY n" counts
  BEYOND days on record; a PR set taps once like any set.)
- Follow this owner-approved build order with one brief per objective. Preserve each objective's
  acceptance evidence, including required screenshots. All PRs wait for Gavin's merge approval;
  Protected work also requires independent exact-head review.

1. **VCC-001 — TODAY State Rail** (Protected under DEV-FLOW-002; formerly Architectural,
   owner approval 2026-10-07). Replace TODAY's
   existing status strip in place with one compact State Rail: operational state first, existing
   System Status subordinate, `BEFORE → SHIFT → AFTER → OFF` from `deriveShiftClockView`, and one
   closed `INTELLIGENCE` disclosure containing existing provenance/reasons/basis only. No new fact,
   inference, choice, row, recommendation authority, or red semantics. Written contract:
   `docs/agent/drops/VCC-001.md`.
2. **ADVISORY-002 — Advisory cleanup** (Routine). Same-kind notes grouped ("Easing back in · 4
   lifts", a tap lists the lifts with WHY); real to-dos such as "Blood work OVERDUE" go to
   Commitments; the vague "An obligation needs attention" line and the "Background context..."
   explainer are cut; three rows max. **Done (PR #187, merged 2026-10-06).**
3. **FEEL-001 — finish-and-feel pass** (Routine, visual only). 150–250 ms transitions, no bounce;
   HUD lines draw in; numbers tick up; haptic tap on LOG, finished set and hold-to-confirm where
   supported; press states; reduced motion makes it instant; phone screenshots of every screen.
   **Done (PR #188, merged 2026-10-06).**
4. **BOOT-001 — boot sequence** (Routine). Cold launch only: icon, a 1px line, "BEYOND" types in,
   three status lines (e.g. DAY 14 · SHIFT 1800 · BACKUP OK), about 1 s, tap to skip.
   **Done (PR #189, merged 2026-10-06).**
5. **SHORTCUTS-001 — home-screen shortcuts** (Routine). START WORKOUT, +WATER, LOG MEAL.
   **Done (PR #190, merged 2026-10-06).**
6. **VIEWS-001 — data views** (Routine, read only). Lift strength curve with PRs; 12-week heat
   grid in Weekly. "Your usual" bands wait for the F1 stop (~Oct 25). **Done (PR #191, merged
   2026-10-06).**
7. **STATUS-001 — System Status** (Architectural). One TODAY line, e.g. "AMBER · 5h sleep, 3 hard
   sessions in 4 days"; never changes the Engine. **Done (PR #192, merged 2026-10-06 on Gavin's
   "1. A": the proposed thresholds).**
8. **FIND-001 — search everything** (Routine, read only). "chest" returns every chest PR, note and
   session. **Done (PR #193, merged 2026-10-06).**
9. **MIRROR-001 — the Mirror** (Routine, read only, in Weekly). Now vs 30 and 90 days ago.
   **Done (PR #194, merged 2026-10-06).**
10. **REPORT-001 — Briefing / After Action Report** (Architectural). BRIEFING READY on work nights
   0200–0500, AFTER ACTION READY on the first day off; five items max; one suggested call.
   **Done (PR #195, merged 2026-10-06).**
11. **WEEKAHEAD-001 — Week Ahead** (Architectural). Placement rule signed off 2026-10-06 ("3. A"):
    a workout on each day off, none on a work day, the A/B rotation, at most 2 days in a row.
    **Done (PR #196, merged 2026-10-07 after Gavin's explicit approval).**
12. **Review account** (owner ruling 2026-10-04, "3. A"). Gavin sets up a separate GitHub account
    for reviews (Claude walks him through it; Claude never creates accounts or handles the token),
    so independent reviews are formal approvals. Nothing waits on it. This is a historical
    account plan, not a new-work prerequisite under DEV-FLOW-002; existing protections remain.

### Known, not yet approved

Spotted but not briefed. The owner moves an item up into the Queue or drops it.

- Items no longer held for Oct 16: the Engine reacting to evidence, deload/stall suggestions.
  Each needs a brief; Engine rule adoption needs sign-off. (Week Ahead was briefed 2026-10-05 as
  WEEKAHEAD-001.)
- **Parking lot (owner brief 2026-10-04), no Drops yet:**
  - **Data views:** moved to the Queue as VIEWS-001 (owner brief 2026-10-05); "your usual" bands
    still wait for the F1 review.
  - **Gym mode:** moved to the Queue as GYM-001 and GYM-002 (owner rulings 2026-10-04).
  - **Notes that go somewhere:** moved to the Queue (NOTES-SWEEP-001, -HANDOFF-001, -CAPSULE-001), 2026-10-04.
  - **Data views (after the F1 review):** tap a number to see its story: lift strength curve,
    12-week training heat grid, a measure against its "your usual" band.
  - **Open-source parts to evaluate (licenses first):** free-exercise-db; wger (study only).

## Development workflow

DEV-FLOW-002 supersedes the 2026-10-04 provider roles, half-page Drop requirement, and automatic
Routine merge rule. Qualified Builders are provider-neutral, one per objective; verification is
proportional to the Routine, Feature, or Protected lane. Every merge needs owner approval.
Protected work needs independent exact-head review and green required CI. Keep a concise GitHub
checkpoint for handoffs; field notes remain GitHub Issues labeled `field`. The workflow charter
is the sole procedural authority; this roadmap records priorities and feature history.

## Design rules

- A hard cap on the items visible per screen.
- Hold-to-confirm only for big moments (finishing a workout, ending the day, logging a clean
  day), never for routine sets.
- Adherence-neutral: facts and trends, never shame.

## Later list (not part of 1.0)

- ~~Google Fit / Health Connect sync.~~ Done: BEYOND Health Bridge (GARMIN-001…005).
- ~~Progress photos.~~ Done: BODY-PROGRESS-001.
- Pre-built meal plans.
