# BEYOND — UX Decision Register

Concise, durable record of product/UX behavior that has been explicitly
decided and locked in this codebase's chat-built rebuild lineage (see
[README.md](../README.md#versions--lineage) for the lineage explanation).
Written for future sessions (human or agent) so a decision doesn't need
to be re-derived from git archaeology or re-litigated by accident.

Each entry is the *decision*, not the implementation — see the linked
file for the current code. If code and this register disagree, treat it
as an authority conflict to adjudicate; do not silently assume either
that implementation overrides a locked decision or that stale prose
accurately describes current behavior.

> **Decision entries recorded after #624 merges live one file each in [`decisions/`](decisions/README.md)**, so
> parallel work never conflicts here. This file and that folder together are the Decision Register; every entry below
> stays canonical.

## GRAYSON-C4.8b — the Eating Window meets the meal log (owner go 2026-11-23)

"7 + 8 as C4.8b." [Brief](agent/GRAYSON-C4.8B-001.md). Amends C4.8a's "nothing is inferred from meals" to: a logged
meal may *offer* a boundary, never set one. During a fast, a meal logged after it began offers END FAST AT its time;
near or past the window's end (60 min), or after the planned window with no marks, the last meal offers FAST FROM its
time. NOT NOW dismisses that offer. While the window is open, TODAY's card and the meal sheet state protein against
it ("Protein 76 / 170 g · 94 g left with 2:10 of window."); while fasting, the meal sheet says logging food doesn't end
the fast. Plain facts only: no failure or level words, no red, no target, advice or Engine change.

## GRAYSON-C4.8a — Eating Window foundation (owner go 2026-11-23)

"Approve C4.8a". [Brief](agent/GRAYSON-C4.8A-001.md); design GRAYSON-BEHAVIOR-FASTING-DESIGN-001. Off until he
turns it on behind a private safety check (only completion is stored). Neutral programme: window length is a
setting, never a level; completing a fast is not success; END FAST and SKIP TODAY need no reason; every mark has
UNDO. Context is labelled "Typical, not measured in you." Nothing is inferred from meals and no target, advice or
Engine input changes. New events: EATING_WINDOW_MARKED, EATING_WINDOW_DAY_SKIPPED, EATING_WINDOW_MARK_VOIDED.

## GRAYSON-C2.1 — arrival in two taps (owner go 2026-11-23)

Gavin: "1, yes 2 yes". [Brief](agent/GRAYSON-C2.1-001.md). PREFLIGHT shows last shift's unread handoff note and the
one BEFORE SHIFT step he's passed over most lately (on days he did that routine; at least twice), by its words only.
**ROUTINES-001 reading:** skips may be read to choose that one step; no count, "missed" or streak is ever shown.
STARTED WORK marks work started and the note on screen read in one tap.

## GRAYSON-C1.6 — Delta's voice: Mentor by default, Delta and Droid switchable (owner go 2026-11-20)

"Bruce → Terry by default, with Delta and Droid as switchable voices." [Brief](agent/GRAYSON-C1.6-001.md). One copy
library holds every Delta sentence in each voice; a voice changes words only, never facts, advice or certainty.
Hard days (Minimum Day, STABILIZE, the sustained-mood sentence) are always plain. No character names or signature
lines are copied. The choice is a device-local preference.

## GRAYSON-C1.3 — the close follows SHIFT DOWN (owner go 2026-11-20)

Gavin leaves the day running and crashes at home; SHIFT DOWN is his getting-home ritual ("from Deputy Lohnes to just
Gavin at home", 5–15 minutes). The optional close follows it, not END DAY. [Brief](agent/GRAYSON-C1.3-001.md).
After SHIFT DOWN, TODAY offers once, with no red: a "next" line only when tomorrow differs (C1.4), up to two
questions he picked, SAVE TO NOTE (a `#close` block appended to that day's Daily Note) or SKIP. END DAY is unchanged.
Once SHIFT DOWN is done, TODAY no longer offers it again before sleep.

## GRAYSON-C1.2 — Orientation follows what the day is for (owner go 2026-11-20)

Gavin approved slice 2 with both recommendations' boundaries: only the Engine's recommendation ever appears (no
invented day-off advice), and Delta may name a sustained mood drop ("Include the trend"). [Brief](agent/GRAYSON-C1.2-001.md).
START DAY opens Orientation on any day. Recovery, free and last-day-off compositions show when he's back, no
shift countdown and no work preparation; open time is named as open. A hard day (Minimum Day, or the Engine's
STABILIZE after check-in) shows one action at most. A strict mood drop across his last three submitted
check-ins is shown as a fact, never a diagnosis, and never feeds the Engine or any score.

## GRAYSON-C1.1 — Orientation opens the work day (owner go 2026-11-20)

Gavin approved Orientation slice 1 after its proposal page: "I'd rather hit a button to start my day ... Approved."
[Brief](agent/GRAYSON-C1.1-001.md). A deliberate START DAY on a work (or unconfirmed) day opens one read-and-route
screen: Situation → You → Delta → at most one recommendation → the runway to the shift → at most two actions →
ENTER TODAY. **Recommendation authority is unchanged (Option A):** only the Engine's recorded recommendation, or
else the approved pre-check-in draft, is shown, with its own kind and rationale; Orientation has no arbitration
rule of its own, and Delta's deterministic sentence explains and never advises. Viewing writes nothing; a
reviewed marker is device-local. It replaces BEYOND 4.0-d's opt-in briefing preview. Day-off grammar is C1.2.

## EARLY-DAY-START-001 — an afternoon START DAY opens tonight's day (owner go 2026-11-20; amends DAY-ROLLOVER-001)

Gavin, 2026-11-20 (Protected, approved): "A START DAY tap in the afternoon before 16:30 should open the day that
owns tonight's shift, so your check-in, your recommendation and the 'work day' label survive past 16:30 ... It
amends that September 16:30 rule and I'm okay with that." [Brief](agent/GRAYSON-C1.0-001.md).
A deliberate START DAY tap between the schedule's post-shift tail (shift end + post-work tail; 12:00 on
18:00–06:00) and 16:30 opens the lived day that begins at 16:30, stamped at that boundary the way the roll stamps
its days, closing any running day through the existing new-day path. The 16:30 roll then has nothing to do for it.
Lazy day creation and the automatic roll are unchanged. TODAY offers the tap in that window even while yesterday's
day still runs (he leaves it running), after last night's wake card is answered. Pure rule:
`engine/scheduledContext.ts`'s `earlyDayStartBoundary`. No schema or event change.

## OPERATOR-CONTEXT-002A — one inspectable context projection (owner approval 2026-11-01)

Gavin approved the advancement design's first implementation after its owner-visible walkthrough:
“Approved. I think that's a good launching point to us to grow beyond.” [Brief](agent/OPERATOR-CONTEXT-002A.md).
Existing canonical records feed one read-only source/coverage contract for local inspection and Alfred.
Sharing remains purpose-bound: Missions and confirmed personal context are conversation opt-in;
automatic consumers retain their existing prep/recovery allowance. Both memory stores retain their
current lifecycles, explicitly labelled; no migration, new fact kind, Engine rule or provider is approved.
LIFE → Memory and existing Memory expose deliberate local inspection; TODAY placement is unchanged.
Further convergence, attention placement, providers and recovery changes remain separately bounded.

## ALFRED-006 — the weekly review writes itself (owner go 2026-10-31)

> Placement amended by ATTENTION-001 (2026-11-01): on TODAY the review sits in a closed entry, shown automatically only on days off.

Alfred writes each Monday–Sunday week's review once that week's last lived day ends (Monday 16:30),
from that week and the one before. TODAY shows it under the brief until GOT IT, and every review is
kept (new additive table, schema v17, in backups) and listed in DATA → MONTH. MORE → MEMORY gains
ALFRED REMEMBERS (People, Money and bills, Health, Home, Work, Other; add or forget directly), and
Alfred reads MEMORY-001's own prep and recovery notes. Brief:
`docs/agent/ALFRED-006.md`.

## GARMIN-AUTO-001 — Garmin checks itself every 3 hours (owner go 2026-10-31)

Gavin: "Yes, auto sync every few hours", then "Do whatever you think is best". Health Bridge 0.10.0
checks Health Connect every 3 hours in the background (with "Access data in background" allowed)
and, when a new Garmin sleep has arrived, posts one quiet notification; its tap sends to BEYOND,
which imports straight away once SYNC GARMIN has been used on the phone. A fully silent import isn't
possible: Android lets no app open BEYOND or write into a web app's storage from the background,
and the Bridge has no server or Internet by design. Only new sleep notifies; no nagging.

## BOOT-ONCE-001 — the launch brief shows once per lived day (owner 2026-10-31)

Gavin, on the launch brief: "It's a good idea but having it pop up every time I open it or refresh it
is too much." It now shows on the first launch of each lived day (after 16:30) and not on later
opens or reloads that day; a tap still skips it. Supersedes BOOT-001's "once per page load".

## ALFRED-004 — Alfred remembers and reads the whole history (owner go 2026-10-31)

Gavin, 2026-10-31: "I like all of the ideas… Make it so." Alfred keeps the facts the owner confirms
(new additive table, schema v16, carried by backups) and forgets them on his word. He can search the
whole history and read any period of lived days himself; those reads never write. He can speak his
answers, a debrief becomes one card per record, and plans (flip, meals, groceries, date nights) stay
suggestions until kept as reminders or notes. DATA's cave gains MONTH (the month on one page) with
the sleep owed against 7 hours, and "Ask Alfred" opens him with a question about a day or a reading.
Health Bridge 0.9.0 speaks at the key moments around each shift (from the schedule BEYOND hands it
on SYNC GARMIN) and shows Alfred's brief in a home-screen widget; still no Internet in the Bridge.
Brief: `docs/agent/ALFRED-004.md`.

## ALFRED-003 — everyday Alfred is cheap; his brief leads TODAY; he can do it (owner go 2026-10-31)

> Placement amended by ATTENTION-001 (2026-11-01): the next action and logging come first; the brief sits below them, closed.

Gavin, 2026-10-31: "go cheap + 1 and 2". Everyday Alfred runs on Claude Haiku 5.5; THINK HARDER sends
one question to Claude Opus 5.5. TODAY's first panel under the hero is Alfred's brief: a few sentences
from the records, rewritten when they change (at most every 10 minutes) or after 3 hours, and shown
only with a key. Tap it to talk. It sits above the Engine's recommendation and never replaces it. Alfred's
cards now also cover check-in, started work, work ended, task done, task to a new date, clean day, and
opening TRAIN. Every one is still confirmed by the owner and runs BEYOND's own command. Brief:
`docs/agent/ALFRED-003.md`.

## KEYBOARD-001 — bottom sheets rise above the keyboard (owner report 2026-10-31)

Gavin, on Alfred's first open: "Looks bad. I can't even see it to type." Chrome on Android keeps the
page full height under the on-screen keyboard by default, so a sheet pinned to the bottom sat behind
it. `index.html`'s viewport now sets `interactive-widget=resizes-content`: the keyboard shrinks the
page and every bottom sheet (Alfred, MEAL, NOTE, check-in) stays above it.

## RULES-2026-10-31 — online allowed; Alfred is core (owner approval 2026-10-31)

Gavin, 2026-10-31: "I don't necessarily need everything on my phone and super private and secretive.
I don't need it to be offline all the time either. Those are outdated rules and I think they are
holding us back… I think the Claude API idea is fantastic and so is the Alfred idea." Then: "approve
the new rules."

- **Your data is yours** (replaces "local-first, offline-first: nothing leaves the phone"): it lives
  on the phone, backs up and exports anytime, never lost. BEYOND may use online services when they add
  real value; logging still works without a signal.
- **Alfred (Claude) is a core part of BEYOND** (replaces 2026-10-09 "AI optional"): he understands,
  logs, answers from BEYOND's records, reminds and plans. Never invents facts; the operator confirms
  every record; recommendations stay with the Engine for now; one switch turns him off.
- **Approved services:** Anthropic (Claude API) and the free food databases. Anything costing more or
  needing another account still needs approval.
- **Notifications** at the operator's key moments are allowed: a few a day at most, easy to turn off.
- **Kept:** no invented facts, confirm-before-save, no nagging/streaks/guilt/fake urgency, Engine
  authority over recommendations.

Amended in `docs/PRODUCT_DIRECTION.md`, `docs/agent/BEYOND_ENGINEERING_CONTRACT.md` and `AGENTS.md`.

## SLEEP-WINDOW-001 — "last night" reaches 36 hours for a night worker (owner, 2026-10-31)

Gavin, 2026-10-31: sleep showed in DATA but not TODAY — "Is it because I work overnight and sleep at
unusual times". Partly yes: TODAY's Garmin sleep reached back only 24 hours, while a night worker's
main sleep before a shift can end over a day before he next looks; logged sleep already used 36 hours
(MAIN_SLEEP_FRESH_HOURS). Garmin's last night now uses the same 36 hours everywhere it is read.
Health Bridge 0.8.1 also keeps its per-kind freshness line on screen after "Sent to BEYOND", which
0.8.0 replaced, so a kind Garmin hasn't passed to Health Connect is named, not hidden.

## SYNC-002 — SYNC GARMIN is one tap (owner go 2026-10-31)

Gavin, 2026-10-31: "Is there a way to have it automatically update on it own?" Offered A (one-tap
sync) and B (a native background app); he chose **A**: "Go A. That seems easier. I'll just update it
as needed." Amends SYNC-001's preview-before-write for this one path. Brief: [`agent/SYNC-002.md`](agent/SYNC-002.md).

- **SYNC GARMIN remembers the tap** (this phone, 15 minutes). Files the Health Bridge sends back in
  that window import straight away through the same import commands; any other share still opens
  the preview, so nothing arrives unasked and unreviewed.
- **The Bridge sends straight to BEYOND** when exactly one installed BEYOND can take the files (Health
  Bridge 0.8.0); otherwise Android's share sheet opens as before.
- **TODAY says what came** under the hero: "Garmin updated · sleep 7:15 · 8,240 steps · resting 58"
  and the newest time, or "Garmin hasn't sent anything new" with the newest time and "Sync your watch
  in Garmin Connect" when Garmin itself is behind (over 12 hours). Your own entries still win.
- **The Bridge (owner, 2026-10-31):** BEYOND's look and an angular red B icon; says what Health
  Connect lets it read, with HEALTH CONNECT ACCESS and OPEN GARMIN CONNECT; freshness per kind
  ("Behind: sleep, resting HR"); closes itself after a sync started from BEYOND.
- **Long-press BEYOND → SYNC GARMIN** does the same as the button; if Chrome holds the launch, TODAY
  offers the link to tap.
- Still excluded: background sync, new permissions, Internet access for the Bridge.

## BOOT-BRIEF-001 — the launch screen is a readable startup brief (owner choice 2026-10-30)

Gavin, 2026-10-30: "this splash screen that pops up goes too quickly I can't read it. What are
better options". Offered A (startup brief), B (slower logo), C (no splash); he chose **A**. Amends
BOOT-001's "about one second" and its status lines.

- The launch screen holds about 2.6 s (was 1.05 s); a tap anywhere still skips, reduced motion still
  shows nothing, and it still plays once per cold launch only.
- Under BEYOND: the mode, then where the shift stands ("SHIFT 1800", "SHIFT ENDS 0600", "SHIFT
  DONE" or "SHIFT OFF"), last main sleep ("SLEEP 7:15" or "SLEEP NOT LOGGED"), protein so far
  ("PROTEIN 48 / 159 G"), and the backup only when it needs you (DUE or OFF). The day count left.
- Larger, brighter lines; "TAP TO CONTINUE" at the bottom. Read only, nothing stored.

## FOOD-001 — MEAL works like MyFitnessPal, protein first (owner go 2026-10-30)

Gavin, 2026-10-30: "Let's make it closer to my fitness pal or some other food tracking and logging
app. Someone has already figured out how to do it well, so let's use their idea and make it work for
beyond." His rulings the same day: protein left is the headline; the day is listed by time, not meal
slots; barcode scanning with Open Food Facts is in. Brief: [`agent/FOOD-001.md`](agent/FOOD-001.md).

- **MEAL opens on the day's diary:** "115 g protein left", then "45 of 160 g protein · 650 kcal
  eaten", and TODAY'S FOOD in the order it was eaten. MyFitnessPal's "Goal − Food = Remaining",
  protein first; the NUTRITION ruling against a calorie-dashboard-first view stands.
- **One search for your meals and all foods.** Your saved meals filter as you type, on the phone.
  SEARCH ALL FOODS asks USDA FoodData Central only when tapped (MEAL sheet only; BODY's hidden
  FOOD LOOKUP toggle is unchanged).
- **A found food is logged by amount:** grams for a per-weight serving, otherwise servings. It is
  saved as a meal, so next time it is one tap in LIKELY NOW (MyFitnessPal's recent foods).
- **SCAN BARCODE** reads the barcode with the phone camera (the browser's own BarcodeDetector) or
  a typed number, looks it up in Open Food Facts, and credits it (ODbL). Nothing from either
  database is kept except what you log. Amends NUTRITION's "Open Food Facts conditional".
- **Any number of servings** for a saved meal (was 0.5 / 1 / 1.5 / 2), up to 20, to one decimal.

## END-OF-RUN-001 — the after-action reads a run as it was lived (owner go 2026-10-29)

Gavin, 2026-10-29: "merge 340 and go end of run". Brief: [`agent/END-OF-RUN-001.md`](agent/END-OF-RUN-001.md).
Amends REPORT-001's After Action Report; the "AFTER ACTION READY" line on the first day off stays as it is.

- **A block is the lived days that hold its shifts.** It used to start a day early, so the day off
  before a run counted (the owner's real record read "avg sleep 10h 20m" for a run of nights).
- **A workout counts only with a logged set** (the rotation rule from OWNER-GO-001). A run with none
  reads "no workouts", not "0 sessions, 0 sets".
- **Sleep by night** under the block line: "Sleep by night: Mon 7h 15m · Tue not logged".
- **FUEL:** the run's protein a day (with your target) and water a day, and how many of its days had
  a log. Facts only, no grade.
- **What's coming** also counts open tasks ("2 open tasks on TODAY").
- At most six items (was five).

## SLEEP-001 — main sleep is one tap after a shift (owner go 2026-10-29)

Gavin, 2026-10-29: "merge 339 and go sleep". Brief: [`agent/SLEEP-001.md`](agent/SLEEP-001.md).

- **The sleep draft counts from the scheduled shift end** when neither WORK ENDED nor Shift Down
  was recorded, once that end has passed, on a day not recorded as OFF. Amends the 2026-10-03
  SLEEP DRAFT rule, which stayed quiet without one of them. It is still an upper bound, still
  counts from anything logged after the shift, and still stays quiet outside 3–12 h.
- **The draft is said as a window:** "Slept 06:00 → 13:40?", with "Up to 7 hr 40 min · Shift
  ended 06:00 → opened 13:40" below. −15 / +15 move the start. LOG is the primary button.
- **After 13:00 the draft is the "Did you sleep?" card itself,** so logging it is one tap. NOT NOW
  leaves the plain question with LOG MAIN SLEEP and NOT YET.
- Garmin already files its night as main sleep on import (GARMIN-003); once it does, the draft
  steps aside. Nothing changes there.

## OWNER-GO-001 — the field study's protected fixes (owner go 2026-10-29)

Gavin, 2026-10-29: "Go." on the five Protected items from the field study
([report](https://claude.ai/artifact/3QYkVbMnVzQHUqgJLx4Mvr)), and "When I log some stuff it says
delete or undo. That can go away too." Brief: [`agent/OWNER-GO-001.md`](agent/OWNER-GO-001.md).

- **LOG is the middle of the bottom bar** on every tab: TODAY · TRAIN · + LOG · DATA · MORE. It opens
  the same LOG sheet. Amends NAV-001's floating + (bottom-right of TODAY only). Still four
  destinations; LOG is an action, outlined, not filled red. WATER and MEAL stay on TODAY.
- **Log confirmations are the message only.** No UNDO, DELETE, REMOVE ONE / REMOVE THIS ONE, KEEP
  BOTH, HISTORY / CORRECT or DISMISS after a log; receipts leave by themselves. Same-meal and
  same-food prompts are gone. Corrections stay in DATA's history (CORRECT / DELETE on the entry).
  Supersedes UNDO-001 and DUP-MEAL-001/002's prompts and Drop 15's "Same food?".
  *Amended 2026-12-12 by [GRAYSON-DOUBLE-LOG](decisions/GRAYSON-DOUBLE-LOG.md): a Log of a saved meal already
  logged within his window (1 hour by default, or Off) asks once before logging, and repeats get a KEEP ONE line.*
- **PREFLIGHT** is the sleep line plus one line of what's still to do; the cave's BRIEF keeps the
  per-system list.
- **STARTED WORK puts TODAY on shift** at once (placement only, like the pin; decisions still read
  the schedule). On shift, the route line steps back; the header counts down to the end and the
  comms line stays.
- **An empty completion never advances the rotation** (amends the rotation advancement rule): a
  STANDARD or REDUCED session needs at least one working set logged.
- **Check-in:** SAME AS LAST submits the previous values as now, in one tap. After any check-in,
  TODAY says in one line whether the recommendation changed and what holds it.

## REUSE-FIRST-002 — owner build direction (locked 2026-10-23)

Gavin directs BEYOND to reuse existing work and proven patterns by default: legally reuse and
adapt behavior before inventing it. Own only the BEYOND-specific mapping to events/rules/data;
protect Engine semantics, the lived-day model, provenance, owner-wins Garmin, local-first behavior
and FIELD doctrine. Every new brief and PR description states **REUSE**, **OWN**, and
**BUILD FROM SCRATCH** (one-sentence justification or `none`). The authoritative operational rule
is [AGENTS.md’s leverage gate](../AGENTS.md#the-leverage-gate); risk-proportional process remains
in [DEV-FLOW-002](agent/DEV-FLOW-002.md). Thin ROUTINE PRs and normal review; short brief/tests for
Careful presentation work; full Protected safeguards for Engine, schema, Garmin write/fill-in,
backup and permissions. No new report, automated gate or legacy ceremony.

**Current mainline:** WHOLE-PICTURE-001 is merged; the first DELTA slice is on TODAY only.
Claude owns that implementation (#284). **Not authorized:** SUIT-ALIVE or other visual epics,
boxed AI, ranked “what would help most,” new recommendation priority or new schema for pushback.
Parallel feature epics are parked unless Gavin names them. Earlier approval of a direction,
including DELTA-ADVANCED, is not implementation authority. This process lock is docs-only and
does not expand any product/UI scope. See [the brief](agent/REUSE-FIRST-002.md).
**Amended 2026-10-28:** Gavin opened SUIT-ALIVE slice by slice ("go S2"; the bat ruling,
SUIT-ALIVE-001). Each further slice still needs his approval.

## NAV-001 — find anything in two taps (owner approval 2026-10-23, Protected IA)

[NAV-002](decisions/NAV-002.md) supersedes this tab layout and retains the two-tap rule.

Primary tabs become TODAY · TRAIN · DATA (was BODY) · MORE (was COMMAND).

- **TODAY:** one floating **+** for every log, bottom-right. The meal sheet opens with NEW MEAL.
  The suggestion's reasoning is a visible "See the reasoning ›".
- **DATA:** one page per number, opening on this week (D/W/M/Y + swipe), your rotation, the whole
  picture and health history.
- **MORE:** starts with "Back up my data".

Every top task has a path test from TODAY by visible labels. Future UX choices are put to Gavin as
2–4 concrete options and recorded in the brief's taste log. Shipped in slices. [Brief](agent/NAV-001.md).

## SLEEP-FILING-001 — real sleep, not quiet shifts (owner approval 2026-10-23)

A Garmin "sleep" overlapping a worked shift by an hour or more isn't counted as sleep (a watch can't
tell a quiet stretch at work from sleep); days off, naps and sleep at any other time count as before.
A sleep that starts with no lived day open is filed under the day it ends in. Health history says when
and why a Garmin sleep isn't counted. [Brief](agent/SLEEP-FILING-001.md).

## SYNC-001 — current in two taps (owner go 2026-10-23)

BEYOND's SYNC GARMIN link (Android) opens BEYOND Health Bridge, which reads when it opens and sends
to BEYOND; you confirm the preview there. The helper says how current Garmin's sleep and steps are in
Health Connect and to sync Garmin Connect when they're behind. No background sync; preview-before-write
stays. [Brief](agent/SYNC-001.md).

## ROTATION-001 — runs, not calendar weeks (owner go 2026-10-23)

Whole Picture gains a Rotation tab: recorded lived days grouped into work runs, days off and
unknown-context stretches, newest first, each day showing main sleep, check-in energy and training and
opening the existing day inspector; plus the next predicted run from Week Ahead. Recorded context only,
no score, no Engine input. [Brief](agent/ROTATION-001.md).

## DELTA-ADVANCED — smarter about you, not more AI (direction approved 2026-10-23)

Gavin approved the [advanced direction](agent/DELTA-ADVANCED.md) and its order: personal
experiments first, then unusual-against-your-range and rotation-aware planning as readings, then
rotation forecasts, then "what moves the needle" once months of data exist. Guardrails: data
first, patterns not causes, sample sizes shown, every claim taps through, silence is valid. No
model required; each item still needs its own approved slice.

## WHOLE-PICTURE-001 — connected Review (owner approved 2026-10-23)

Gavin approved the complete interactive Whole Picture concept for production; see
[the bounded brief](agent/WHOLE-PICTURE-001.md) and frozen prototype. Review may lead with
aligned physical, subjective-state, measured-health and intent/journal evidence over a named
period, descriptive context/period comparisons, source inspection, operator-selected focus and
explicitly tentative planning alternatives. This extends Review's presentation/interpretation
allowance, not Engine recommendation authority. No grade, diagnosis, causal claim or inferred
historical fact. Sparse/unknown/conflicting evidence stays explicit.

The next-focus action reuses the canonical weekly-review save and its actual calendar focus week;
it must disclose that it saves/revises the weekly review and preserve its existing note and
optimistic ownership. Planning previews use existing schedule/Week Ahead and eligible commitments;
they never book, reschedule, assert availability or write a new plan. Existing weekly/monthly,
question and recommendation-ledger capabilities remain accessible. No primary-tab, Engine rule,
rotation, schema/event, backup, provider or historical-fixture amendment is authorized.

## DELTA-002 — what changed, and why it matters (direction locked 2026-10-23)

Gavin locked the direction in [the brief](agent/DELTA-002.md): DELTA is a voice for BEYOND's
existing deterministic intelligence — what changed since last shift, a plain "why", questions as
buttons, every claim tapping through to its records. It explains; it never decides, ranks or
scores. Not an AI assistant: the 2026-10-09 "smart by design, AI optional" ruling stands. Locking
the direction authorizes no implementation; slices need their own approval, after WHOLE-PICTURE-001.
- **Slice 1, "Why this?" in plain words (owner go 2026-10-23):** the "How BEYOND decided" panel leads
  with 1–3 sentences read from the recommendation's own trace, ending with what the Engine does not
  use (sleep, weight, training). The rules in detail stay below.

## UX-COHESION-001 — quiet by default (owner approved 2026-10-22)

Gavin approved [the brief](agent/UX-COHESION-001.md) after field use showed that complete imported
history was overwhelming routine mobile screens.

- **Keep everything; show what matters:** valid local evidence is retained, but primary screens do
  not grow with archive size. Recent summaries lead; long history and raw source evidence require a
  deliberate request.
- **Import is a task, not a history browser:** preview remains explicit and safe, but leads with
  counts and a readable date range. Individual sessions are optional detail. Successful import ends
  with a compact receipt; it does not append the stored archive.
- **One truth with provenance:** `GARMIN` means measured automatically, `LOGGED` means entered or
  confirmed by the operator, and calculated facts must be identified when ambiguity is possible.
  A tile may not say “not logged” while opening a valid measured value.
- **Progressive disclosure:** routine screens use familiar dates and compact rows. Raw identifiers,
  UTC timestamps, revision history, internal lived-day boundaries and unmatched-source mechanics
  belong behind source inspection.
- **Stable structure:** TODAY acts and orients, TRAIN owns training, BODY owns health logging and
  history, and COMMAND finds, plans and configures. The four primary tabs and all stored capability
  remain.
- **One health-history destination:** BODY → HISTORY shows today's records and one closed
  **Health history** disclosure. Inside, DAYS (recorded days, the seven-day strip and any date) and
  GARMIN (measured days and imported sleep) are deliberate choices; it replaces the separate
  "Browse health days" and "Garmin history". Garmin lists show ten rows and SHOW MORE ten at a time,
  so every measured day is reachable and nothing grows on its own. Closing history returns to today.
  COMMAND keeps only import, not the archive.
- **One way back:** sheets say CLOSE; sub-screens say BACK TO <place> (BACK TO COMMAND, BACK TO TODAY,
  BACK TO BODY, BACK TO MISSIONS…), never "RETURN TO" or an arrow. DONE means finished, not leave.
  Forward actions say what they do (OPEN WORKOUT, RESUME WORKOUT).
- **Quieter BODY:** no internal day-start time; NAPS appears only when a nap exists; dates use the
  app's short style ("Oct 19").
- **Bounded history:** HISTORY shows 14 days and TRAIN history 10 sessions at a time, each with SHOW
  MORE; a day opened from search is always included.
- **One sleep number (FRICTION-001):** before this lived day has a main sleep, BODY shows the same
  last main sleep TODAY and SYSTEMS read, marked "Last main sleep" (or "Garmin"), never "Not logged".
- **Copy says what's missing, once (FRICTION-001):** with no weigh-in, BODY's protein line reads
  "No target yet · a weigh-in sets it." instead of repeating the gram total. Workout titles are
  sentence case ("Chest, legs, and triceps").
- **Weight lives in one place on BODY home (FRICTION-001 slice 2):** the WEIGHT card is the weight
  surface (latest value, trend, LOG WEIGHT, WEIGHT HISTORY); the readout grid no longer repeats it.
  LOG WEIGHT opens the existing bodyweight sheet. A sleep shown from the day before says so
  ("Garmin · last main sleep") and opens all sleep history rather than an empty day.
- **COMMAND speaks plainly (FRICTION-001 slice 3):** COMMAND descriptions say what a tool does,
  never "existing …", and items inside COMMAND carry no "COMMAND ·" tag; a BODY · / TODAY · /
  TRAIN · tag stays where an item leaves COMMAND.
- **Plain dates on Plan today and the weekly summary (FRICTION-001 slice 4):** Plan today names the
  day ("Thu, Oct 22"), not an ISO date; the Weekly summary and the weekly review's record count no
  longer state the 16:30 boundary. Other 16:30 lines (Review's period text, Minimum Day, and the
  TODAY/SYSTEMS pin and reset times) are unchanged.
- **A Garmin night is as fresh as its wake time (FRICTION-001 slice 5, owner approval 2026-10-22):**
  the last-main-sleep 36 h window counts from when the sleep ended (Garmin's wake time, or your own
  entry's log time), never from the import; SYSTEMS shows "Garmin · woke HH:MM".
- **The PARTIAL rotation note appears when PARTIAL is a real choice (slice 5, owner approval
  2026-10-22):** after a set is logged and before the workout is complete.

## GARMIN-005 — eaten vs burned (owner approved 2026-10-22)

Gavin approved [the brief](agent/GARMIN-005.md), including the defaults below and its wording table.

- **Meaning:** calories eaten are BEYOND meal logs; calories burned are Garmin's total estimate,
  resting plus active. They are shown side by side, never reduced to net, remaining, deficit or
  surplus, and never used as an Engine target or recommendation.
- **Placement and history:** CALORIES sits next to PROTEIN when Garmin supplied calorie data. Its
  TODAY/7D/4W/1Y sheet compares the two series, preserves missing as missing, excludes today from
  completed-period averages and remains read-only. Weekly adds Garmin's measured average beside the
  existing weight-trend estimate rather than replacing it.
- **Trust:** every sheet shows `Garmin as of …`; TODAY calls out data older than 12 hours. Copy says
  burned is a watch estimate that can be off by 10–20%. Older helper files remain compatible and
  cannot erase already imported calorie values. If a later export cannot read calories, the prior
  value keeps the timestamp of the export that actually supplied it; active-only data does not
  expose the total-calorie comparison.
- **Amended by METRIC-PAGE-001 slice 4 (Gavin, 2026-11-14):** the comparison now lives on the shared metric page
  (TODAY/7D/30D/1Y), with eaten in white and burned in Garmin blue. Every meaning and trust rule above is unchanged.

## GARMIN-004 — Garmin numbers you can see (owner approved 2026-10-22)

Gavin approved [the brief](agent/GARMIN-004.md); its wording table is for his review before merge.

- **TODAY numbers:** with Garmin data, STEPS and RESTING HR join the numbers (three across) and SLEEP
  shows your usual. Tiles state value and `USUAL …` (GARMIN-003's 28-day median, 14+ days) or
  `GARMIN` / `NOT MEASURED`. Resting HR shows the latest from today or yesterday (Garmin publishes it
  daily). Without Garmin data the four tiles are unchanged.
- **Detail sheets** open over TODAY: steps (today's running total, 7D/4W/1Y), resting heart rate and
  sleep (last night's hypnogram and stage minutes, 7D/4W/1Y). Bars are tappable, every chart has a
  table view, missing days and stages are "Not recorded"/"not measured", never zero.
- **Never:** comparisons with other people, streaks, auto goals, or any change to advice. Sleep
  stages use one validated blue ramp (Awake light → Deep dark); Garmin data wears blue, red stays the
  action color.

## FIELD-AUTHORITY-001 — one next thing, one red (owner approved 2026-10-22)

Gavin wrote and approved [the brief](agent/FIELD-AUTHORITY-001.md). It amends REDESIGN-001's
TODAY, check-in placement and COMMAND groups below; destinations, sheets, tabs, Engine rules,
recommendation selection, schema, events and Garmin semantics are unchanged.

- **TODAY priority:** a real next thing leads — START DAY, an active operation, shift-down, the
  late sleep prompt, or an Engine recommendation that asks for something — with WATER · MEAL · LOG
  right under it. Otherwise logging leads and the card is a calm line: "Log when you want." before
  any guidance, "Nothing needs you." for an all-clear. No "CHOOSE AN ACTION", "No guidance recorded
  yet" or "Your tools are ready". The two sections reorder without remounting.
- **One red:** at most one filled red action on TODAY; none in calm states. The all-clear's GOT IT
  is neutral (supersedes REDESIGN-001's red all-clear acknowledgement). TRAIN's check-in gate is one
  line with a neutral QUICK CHECK-IN; START WORKOUT stays its only red.
- **Check-in, said once:** no separate CHECK-IN section. TODAY's single surface is "Not checked in."
  with a neutral CHECK IN under the next card, absent while an operation or the sleep prompt owns
  the card. NOT CHECKED IN never repeats as STATUS on the signal line.
- **Signal line:** save failed, offline and backup due, plus System Status only when no real
  recommendation is already speaking. SYSTEMS keeps the full readout.
- **Honest headline:** the redesigned TODAY never says "One question below"; it renders no question.
- **Numbers:** tiles show value, unit and a factual meta (NO TARGET, NOT LOGGED, counts). "A weigh-in
  sets the protein target." moves to one line under the grid (supersedes TONIGHT-001's ADD WEIGHT).
- **Amendments (Gavin's objectives, 2026-11-12):** GUIDANCE-001 adds one sentence to the check-in
  surface, "Not checked in. Check in for today's recommendation."; it stays the single, neutral path.
  DENSITY-001: a tile with nothing logged reads "—" / NOT LOGGED, protein included (never "—/182g");
  BEHIND PACE still comes first.
- **Mode band:** when the schedule says nothing (or no day is set) the scene compacts; Gotham and the
  timeline stay.
- **COMMAND:** search, then eight job rows — Log, On shift, Review, Plan, Notes, Systems, Backup &
  recovery, Settings. The last two hold their tool panels; "A place to start" lives under Settings.
  The Control center blurb, shortcuts and the destination glossary are removed. Every destination
  stays reachable.
  *Amended 2026-10-28 (MORE-TRIM-001, Gavin: "trim MORE next"):* the browse list shows each
  destination once, at its home. A row whose destination is already one tap away becomes
  search-only (`browse: false` in `src/ui/systemCatalog.ts`). That covers LOG's forms, the
  TRAIN and DATA tabs, TODAY TOOLS' controls, MONTHLY REVIEW (inside REVIEW), and the Settings and
  Backup rows that point at panels sitting right below them. 50 rows become 23, and the Log job
  row leaves the browse list. Search still finds every destination, so none is removed.
  *Amended 2026-10-28 (WHOLE-PICTURE-IN-DATA, Gavin: "go whole picture"):* DATA's WHOLE
  PICTURE and the cave FILE's OPEN WHOLE PICTURE open the same Whole Picture inside DATA, with
  BACK TO DATA. They no longer jump to MORE // REVIEW, which still shows it too.

## REDESIGN-001 — one job, one home (owner approved 2026-10-19)

Gavin approved [the frozen brief](agent/REDESIGN-001.md) and
[unchanged prototype](../prototype/redesign/index.html), then explicitly authorized Codex to
build it. This bounded Protected amendment supersedes conflicting placement, label and default
presentation rulings below; it does not authorize Engine, phase, rotation, status or scoring changes.

- **TODAY:** full mode scene → WATER / MEAL / LOG → one NEXT surface → today's numbers →
  check-in until complete, plus a compact truthful signal when active. *(Order, check-in placement
  and red rules amended by FIELD-AUTHORITY-001 above.)* Existing authoritative
  guidance, active-operation continuation, recovery and safety behavior remain. Other controls,
  prompts and outcome ratings remain available on demand in COMMAND → TODAY TOOLS.
- **Check-in:** manual entry opens a stable sheet, initially blank. All five answers are required.
  Anchors: Energy Drained–Sharp, Stress Calm–Maxed, Mood Low–Good, Soreness None–Wrecked,
  Urge None–Strong. ALL GOOD remains explicit, secondary and disclosed before submission.
  Previous answers and subsequent facts are reference only; they never fill or confirm today's
  answers. This replaces Drop 5's automatic carried-answer presentation; historical CONFIRMED /
  ADJUSTED provenance and commands remain compatible. Partial manual input stays session-local.
- **Logging:** sheets overlay the current tab; selecting an amount or serving does not remount
  the modal. No inferred quantity or silent submit. Existing canonical commands, undo, corrections,
  duplicate safeguards, Back and focus return remain. Saved meals log one serving explicitly;
  name opens supported portions. New meals are saved as presets only when explicitly selected.
- **Bounded meal extension, separately approved 2026-10-22:** Gavin replied “Yes, I approve” to
  canonical unsaved meals and portions ([ruling](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/261#issuecomment-6330409263)).
  A one-off has `savedMealId: null`; optional `servings` preserves the explicit multiplier while
  consumed macros remain immutable snapshots. Old absent servings mean one. Optional preset save
  and log are atomic. This supersedes the brief's event/command exclusion only for these paths;
  no schema, migration, backup format, historical repair or Engine-rule change. Corrections/voids
  keep original provenance. This is a bounded portion control, not a serving ontology.
- **BODY:** numbers → progress (existing weight/goal date, TRAIN records, photos/measurements) →
  days/history and source detail. Main entry forms move into sheets. Hold to open existing
  correction/delete controls; edits target the actual source day and preserve originals.
  Protein-only logging stays available independently of the optional Minimum Day screen.
- **TRAIN:** top WORKOUT / HISTORY / RECORDS switcher. A workout and its inputs remain mounted
  across views. Existing records/queries power history and each exercise's best, newest PR first;
  every previous PR remains accessible. LAST TIME / BEST include dates. Typed fields clear on
  focus, show the old value as placeholder, and restore an empty blur. Gym, holds and rotation stay.
- **COMMAND:** one searchable catalog for screens, log actions, saved meals and exercises; Search
  all records retains FIND-001. *(Groups amended by FIELD-AUTHORITY-001 above.)* Today / Review / Plan / Notes / Systems / Settings & backup groups
  preserve every destination, including backup/restore, help, reports, Mirror and existing prompts.
  NEW on the report uses existing timing/seen evidence, never a fabricated readiness claim.
- **Optional tools:** Minimum Day's screen/tool, Small Steps and online food lookup start hidden;
  COMMAND → Hidden features can restore each. Browser-local presentation preferences do not change
  data, canonical commands, Engine Minimum Day logic, backup formats or recommendations.
- **Display:** black/charcoal, restrained meaningful red, strong typography, four existing tabs.
  TODAY, MY MEALS, HISTORY/open, NOT CHECKED IN, WORKOUT A and TRAINING SUMMARY replace older labels.
  Guidance avoids the internal Minimum Day name; mapping is UI-only. Literal facts, 24-hour time,
  provenance, accessibility/reduced motion and manual authority remain binding.

## POLISH-002 — the whole prototype, ported (owner approved 2026-10-19)

**REDESIGN-001 amendment:** conflicting placement/default/copy rules below are superseded by the bounded entry above. Canonical behavior remains except the separately approved meal extension.

Brief: [POLISH-002](agent/POLISH-002.md). The approved prototype is the visual source: its CSS
values, markup structure, city generator and copy are ported (`src/ui/cc/cc.css`), not
reinterpreted. Where the prototype conflicts with an earlier ruling, the earlier ruling holds
and the prototype supplies the look:

- **FIND-001 search:** stays one tap from every screen, as a search glyph beside the header
  clock.
- **Drop 2 countdown:** leads the hero's meta line ("Shift in 50m · Shift's coming…").
- **POLISH-001 fold:** the action row stays above the fold at 390×844 and 360×800. The card
  folds "Not now" / "GOT IT" into its "How BEYOND decided" row, and narrow phones get a
  compacted hero.
- **The standing work-context change:** stays in the hero, as a chip on the meta line.
- **The header clock:** decorative (it repeats the phone's clock), so it stays out of the
  accessibility tree.
- **Guidance and pins:** the all-clear card's "what's next" line follows the schedule, never a
  pin, so a pin still changes no guidance.

## POLISH-001 — production command center (owner approved 2026-10-18)

**REDESIGN-001 amendment:** conflicting placement/default/copy rules below are superseded by the bounded entry above. Canonical behavior remains except the separately approved meal extension.

This bounded ruling supersedes conflicting TODAY placement and red-button details below.
Brief: [POLISH-001](agent/POLISH-001.md). Engine and canonical semantics remain unchanged.

- TODAY order in every mode: mode header, one Engine next-action card, today's numbers,
  WATER · MEAL · LOG, existing mode rows, Tools. Keep the action row above the fold at
  390×844 and 360×800. Review readiness is a compact line under the card.
- TODAY's only action red belongs to the next-action card. Other actions and selected
  duration chips are neutral; selection uses an ivory border. Existing authorized sky,
  mode-change feedback, navigation and SUIT signals retain their bounded meanings.
- WATER opens an amount sheet on TODAY: +8/+12/+16 oz, Repeat last, canonical log and undo.
  More opens BODY water. Suppress Advisory's redundant water chips while the row is visible.
- New BODY meals offer SAVE & LOG first and SAVE ONLY second. A successful save survives a
  failed log; LOG retries that saved meal, never creates another preset. No unsaved log command.
- From 13:00 in actual post-shift RECOVER, without main sleep, replace idle SHIFT DOWN with
  “Did you sleep?”, LOG MAIN SLEEP and NOT YET. Existing sleep drafts remain proposals.
  No phase or Engine change; active operations remain available.
- All human-readable times use local HH:MM without seconds. Stored timestamps are unchanged.
- A COMMAND destination opened from TODAY returns with “← TODAY”; COMMAND browsing keeps
  its COMMAND return. The COMMAND index header reads “COMMAND”.

## Constitutional adjudication

Locked 2026-08-29: [`OPERATOR_INTERFACE_DOCTRINE.md`](OPERATOR_INTERFACE_DOCTRINE.md) is the
durable constitutional authority for what BEYOND's operator interfaces are allowed to mean.
This register records narrower locked product/UX adjudications under that doctrine; code and
tests record current implementation truth. Neither doctrine nor this register independently
authorizes implementation: future changes require an approved objective recorded in a bounded
brief under [`DEV-FLOW-002`](agent/DEV-FLOW-002.md), with explicit owner approval for Protected
boundaries. Historical references to Drops retain their product scope and evidence, but do not
require the legacy lifecycle for new work. `FIELD_ALPHA_CAMPAIGN.md` remains unchanged historical
evidence, not standing implementation authority.

## GARMIN-003 — owner rulings, 2026-10-22

Brief: [`agent/GARMIN-003.md`](agent/GARMIN-003.md). Gavin reviewed the scope after using
GARMIN-002 on the phone. He said: "the watch does a good enough job of tracking a lot of my
stuff. If I have less to log that's a good thing."

- **Garmin fills in your record** (replaces GARMIN-002's "Garmin data never silently becomes a
  manual log", and the earlier choice to log sleep by hand rather than add Garmin).
  - Confirming a Garmin import writes that lived day's sleep as an ordinary sleep entry marked
    **source: Garmin** (approach A, chosen over deriving it in every reader).
  - Your own entry for that day and kind replaces Garmin's; nothing is counted twice.
  - A newer Garmin version updates the entry with a correction, unless you have corrected it
    yourself.
  - Sleep with no BEYOND day stays Garmin evidence and is not logged.
- **Garmin may only soften advice.** Short sleep or a high resting heart rate can lower a
  suggestion, for example to SHORT or rest. Good numbers never raise it above what BEYOND would
  otherwise suggest.
- **Your check-in wins.** When Garmin and how you say you feel disagree, advice follows the
  check-in, and a quiet line shows what Garmin measured.
- **Compare against your own baselines**, rolling 28 days, not fixed thresholds.
- Display changes and advice wording wait for REDESIGN-001 (#261). They will be shown to Gavin
  before they are built.

## TONIGHT-001 — owner rulings, 2026-10-19

Brief: [`agent/TONIGHT-001.md`](agent/TONIGHT-001.md). Gavin approved the TONIGHT release from the
product discovery proposal and answered three questions the same day.

- **An idle workout no longer holds the 16:30 roll** (amends DAY-ROLLOVER-001's "an in-progress
  workout is never interrupted"). Gavin chose this option, "Idle workouts don't block", over
  "always roll" and "keep the rule, just prompt". At a due rollover, a workout with nothing
  recorded for 2 hours (`IDLE_WORKOUT_RELEASE_MS`; no set logged or skipped since the later of its
  start and its last set) no longer blocks the close. The workout stays ACTIVE and resumable on its
  original day, and every later write still uses its own `beyondDayId`. Nothing is closed,
  migrated or rewritten for the operator. A workout in use still holds the day. Explicit END DAY
  and the new-day-start fallback keep the CONTINUITY-001 guard. TODAY labels such a workout
  "WORKOUT STILL OPEN" with its start day and time.
- **Week Ahead may place a workout on a post-shift morning** (amends WEEKAHEAD-001 rule A, "a
  workout on each day off, none on a work day"). The morning after a shift belongs to a work lived
  day, so rule A could never suggest the post-shift workouts Gavin wants. Gavin chose "off days +
  last shift": every day off, plus the morning after the last shift of a work block (a work day
  whose next lived day is off). Other work days rest, and "at most 2 days in a row" stays. Week
  Ahead labels that suggestion "after shift".
- **Online food lookup, Minimum Day and Small Steps leave TODAY and the meal screen.** Nothing is
  deleted. COMMAND → FOOD LOOKUP opens BODY's meals with the lookup open. Minimum Day and Small
  Steps appear in TOOLS when it's opened from COMMAND → Today tools, and Minimum Day stays visible
  while it's on. TODAY no longer offers Minimum Day after a constrained check-in (amends the Phase 3
  "Item 1" offer and Drop 1.6b's one-line offer). With the lookup gone from ADD MEAL, manual macros
  are its direct path (amends BODY-UX-001's search-first disclosure).
- **TODAY asks one question per mode** (TONIGHT-001 PR 2, within the approved release):
  - PREP and ON SHIFT lead with QUICK LOG: up to three saved meals by recent use and water at the
    last amount, each one tap through the canonical commands with UNDO. Nothing is pre-checked.
  - MEAL opens a sheet on TODAY: every saved meal with a name filter, plus "New meal or manual
    entry", which opens BODY.
  - RECOVER asks the morning call (train / short / sleep first), then shows the night's totals and
    main sleep. On a day off, the same call (start / later / not today) waits for the first open.
    An answer is the existing PLANNED_WORK_SET; LATER is placement-only localStorage for that
    BeyondDay. The SUGGESTED tag is TRAIN's existing session-variant suggestion; the Engine's
    recommendation stays in its own card, unchanged.
  - SHIFT DOWN (with MARK WORK ENDED) and the check-in wait in TOOLS behind the call, which offers
    CHECK IN FIRST. Neither is repeated in Attention while the call's row is scheduled.
  - The all-clear reads "Nothing urgent. One question below." while the work question or an
    unanswered workout call is on screen; its meaning is unchanged.
  - The protein tile reads ADD WEIGHT instead of NO TARGET when no weigh-in exists.
  - The 03:00 briefing opens with "Tonight so far" in place of the block comparison, which the
    After Action report keeps.
- **Garmin:** Gavin wants his watch connected. A Health Connect bridge is a separate, later
  Protected objective, not part of TONIGHT-001.

## Product direction and creative freedom — owner ruling, 2026-10-09

[`PRODUCT_DIRECTION`](PRODUCT_DIRECTION.md) records Gavin's current vision and creative approach.
Historical design choices are informed starting points, not unquestionable truths: Builders may
recommend replacing them, explain the benefit/tradeoff, and seek a specific owner amendment for
locked or Protected changes. Until amended, the existing rulings remain binding; ordinary
unlocked details are resolved within approved objectives. This ruling does not itself change
four-tab navigation, visual identity rules, Engine authority or runtime behavior.

Smart by design, AI optional supersedes the standing supervised-Delta-advisor assumption.
Delta's active AI removal is a separately approved future implementation objective; preserve
useful deterministic intelligence. No Delta removal or new AI capability is implemented here.
Protected review/CI and owner-controlled merges remain under DEV-FLOW-002.

### Delta cleanup audit — owner-approved objective, 2026-10-09

Gavin separately authorized removing active Delta AI implementation while preserving useful
intelligence and historical compatibility. Fresh master after #210 contains no Delta assistant
screen/control, model integration, AI prompt/configuration, AI-specific dependency or Delta-specific
storage contract. The cleanup therefore corrects active documentation rather than deleting runtime
code or introducing a migration. The future-cleanup wording above records the earlier ruling;
no further Delta-removal objective is pending on this audited baseline.

Retain the deterministic Engine, read-only advisory notes, personal baselines, date suggestions,
analytics, manual workflows and optional USDA food lookup. These are real non-AI capabilities,
not obsolete assistant infrastructure. Existing records and native/legacy backup support remain
unchanged; future AI still requires a new owner decision.

## SUIT-001 — stealth, glitch signals, SYSTEMS, owner rulings, 2026-10-18

Brief: [`agent/SUIT-001.md`](agent/SUIT-001.md). Gavin accepted the full command-center prototype on
2026-10-18 and chose a long-press on the emblem for stealth and one SYSTEMS line on TODAY with a
tap for the readout. COMMAND-CENTER-001's effects rule and Bruce-voice rules bind here too.

- **Stealth is screen privacy only.** A ~550 ms long-press on the header emblem toggles it (a thin
  progress line shows while held); a short tap still goes to TODAY. COMMAND's STEALTH entry is the
  keyboard and screen-reader path; Escape or EXIT leaves. It shows the time, the mode and hidden
  PROTEIN/WATER readings that show only while held. WATER and MEAL (saved meals only) log blind
  through the canonical commands with their usual undo; no total appears anywhere in stealth. The
  app behind it is inert and unchanged, an active workout included. The on/off state stays on this
  phone across reloads (localStorage); it is not an event and not in backups. Copy never calls it
  security: it hides the screen, not the data.
- **Glitch is a signal vocabulary of exactly four:** stale reading (the shown day outlived its
  16:30 boundary; REFRESH runs the existing rollover and re-read), offline (`navigator.onLine`;
  "Offline. Logging still saves on this phone."), backup overdue (the existing BACKUP_DUE rule and
  threshold, or with Drive on, no confirmed Drive backup or one at least his chosen interval plus one day old,
  as approved in GRAYSON-BACKUP-FIX-001) and save failed (existing command failure messages). Each always has plain words. The
  glitch plays once when the signal first appears (about 2 × 0.36 s), never on a healthy screen,
  never on the control being operated, never again on re-render, and not at all under reduced
  motion. No new signal type without a new owner ruling.
- **SYSTEMS replaces the System Status line on TODAY** (amends the STATUS-001 placement only):
  one line of last main sleep, fuel (protein against target, or the total), check-in and any
  active warning. AMBER, RED and NO READ still lead that line in words beside the existing dot, so
  the strip's tint is never the only carrier. Tapping it, or COMMAND → SYSTEMS, opens a read-only
  readout: BODY (each row opens the existing metric history), TRAINING, STATE (check-in, the full
  System Status explanation, work context and mode with their sources) and DEVICE (connection,
  last backup, records on this phone). Existing queries only; no score, no combined number, no
  new interpretation. System Status keeps its exact meaning and evidence; it only moves.

## COMMAND-CENTER-001 — visible modes, COMMAND tab, one LOG entry, owner rulings, 2026-10-17/18

Brief: [`agent/COMMAND-CENTER-001.md`](agent/COMMAND-CENTER-001.md). Gavin approved the plan on
2026-10-17 and accepted the full command-center prototype on 2026-10-18
(`prototype/command-center/index.html`, sample data, interaction reference only).

- **Four tabs are now TODAY · TRAIN · BODY · COMMAND** (amends ROADMAP Command Center Rule 2 and
  every "four tabs" mention below). COMMAND replaces MORE: same position; every MORE view,
  setting, backup/recovery tool, guided suggestion and the Weekly Review stay, plus a search over
  the capability catalog and a log-actions group. Still exactly four tabs; no new tabs.
- **Modes are the existing Shift Clock phases, made visible:** PRE_WORK = PREP,
  SCHEDULED_SHIFT = ON SHIFT, EXPECTED_POST_WORK = RECOVER, OFF = OFF DUTY. They follow the
  schedule automatically. A manual **pin** is placement only: it chooses which existing phase rows
  TODAY shows and holds until the 16:30 roll or END DAY. It is stored per BeyondDay in
  localStorage, is not an event, is not backed up, never writes work context and never feeds the
  Engine, recommendation, Attention or System Status. Pinning ON SHIFT on a day declared OFF only
  offers an optional, separate work-day record through the existing work-context command.
- **The TODAY action row is + WATER · + MEAL · + LOG** in fixed positions in every mode. It
  supersedes the Command Console milestone 1 placement exception (WATER, MEAL, SYSTEM) below.
  + LOG routes to existing canonical forms only. The SYSTEM dialog is retired once COMMAND
  reaches every catalog destination.
- **Red sky over Neo-Gotham** — a bounded exception to "red never decorates": a dark crimson glow
  behind the TODAY mode-header skyline, driven by real lived-day time (never the pin). Red is
  otherwise still reserved for the one next step, the active tab and change feedback.
- **The suit changes with the effective mode** (token swap; AA contrast floors hold in every mode).
- **Bruce's voice, text only:** terse, dry, calm display copy that advises and leaves the decision
  to Gavin. Numbers, labels, buttons and data stay literal; Engine strings are mapped in the UI
  layer, never edited; meanings stay identical. No character names, catchphrases, sound or logo.
  **Amended 2026-10-28 (SUIT-ALIVE-001):** the original red bat mark is allowed in the header,
  the cave and the cold start; names, catchphrases and sound stay excluded.
- **Effects rule:** every effect is presentation only, has no animation under reduced motion,
  keeps AA contrast in every mode and never blocks or delays logging.

## BODY-PROGRESS-001 — owner approval, 2026-10-18

Gavin approved a connected BODY Progress overview with dated measurements and a photo timeline.
Trends, Measurements and Photos share the existing progress destination. Reuse the released
measurement/photo records and commands; measurements retain correction provenance. Photo
comparison is same-pose and makes no body-composition verdict. Existing hide/permanent-delete
and backup rulings below remain unchanged. Brief: [`agent/BODY-PROGRESS-001.md`](agent/BODY-PROGRESS-001.md).

## REVIEW-001 — data review, owner rulings, 2026-10-14

Gavin approves the plan in `agent/REVIEW-001.md`:
- A question-based **Review** destination in MORE. The always-on home leads with six goal-ordered
  questions.
- A **weekly review** on Mondays, covering the Monday–Sunday week. It stays ready until done, with no
  missed state or streak.
- A **monthly review** every 4th Monday, for body composition and photo comparison.
- Weekly check-in stays as its own screen.

Owner ruling 2026-10-15: the name stays **Review**.
- The existing MORE → REVIEW screen (the Recommendation Ledger) becomes Review's **Recommendations**
  section. Its read-only, no-aggregate contract is unchanged.
- The SYSTEM catalog's REVIEW entry is re-described rather than duplicated.
- The 2026-09-30 trend exception ("Review … may show trends") applies to this Review.

TODAY may show one quiet, neutral "Weekly review ready" line, outside the phase-row cap, following the
backup-due-line pattern. It appears only in the `OFF` phase, LATER hides it for that lived day, and it
disappears when the review is done. It is not a recommendation.

Phase 1a adds the following additive data. Each requires the Protected review and backup safeguards.
- Body measurements, with waist primary.
- Progress photos, kept on the device only and included in the normal backup file (Gavin,
  2026-10-17: REVIEW-001 Decision 2, option (a)). A photo can be hidden (kept, including in
  backups) or deleted permanently, which removes the image from the device and from later backups
  (Gavin, 2026-10-17). This is a deliberate exception to "undo, never erase", for privacy; the
  deletion itself is still recorded as an event, without image data.
- An operator-chosen weekly focus and note.

Review remains read-only analysis. The general rules:
- Counts, not causes. No body-composition verdict: BEYOND does not measure fat or muscle.
- Named windows and abstain floors. Missing data stays missing.
- Neutral ink, no grades. One y-axis per chart.
- No Engine input and no recommendation.

Reference ranges are shown only as cited context when the operator sets a target (option C, delivered
as follow-up C2). Until then, comparisons are against the operator's own usual. Strength and muscle
analytics (Phase 1b) wait for about 3 weeks of real training. Each later phase needs its own go-ahead.

## DAILY-EXPERIENCE-001 — owner-authorized daily experience, 2026-10-13

Gavin approves the complete five-part objective in `agent/DAILY-EXPERIENCE-001.md`: session-local
interruption safety, compact Day Line-inspired TODAY, canonical fast actions, Plan Today over
existing Missions/Obligations, and compact MORE/plain language/main accessibility landmark.
This narrowly supersedes tab-navigation rules that silently canceled BODY meal edits or discarded
unfinished input: supported tab and cross-feature navigation now retains forms and meaningful
position/focus. Fresh destinations and deliberate target links start at their relevant location;
active-tab re-taps can return to the top without discarding input. Unsubmitted drafts are not
persisted and do not survive reload/process eviction. Actual saves/corrections/undo stay canonical.

WATER, MEAL, CAPTURE, SYSTEM and optional PLAN TODAY access are operator controls outside the
phase-row limit, not additional demands or recommendations. Existing phase timing/caps, low-energy,
Minimum Day, shift/recovery and safety behavior remain. System Status and Engine guidance retain
separate evidence/authority; presentation never manufactures an all-clear or new recommendation.
MORE guidance becomes on-demand; all existing capabilities and Backup/Recovery remain accessible.
The SYSTEM catalog gains explicit Plan Today navigation, preserving its navigation-only contract.

Plan Today groups explicit planned dates and due/overdue dates using the existing local-date
semantics and canonical Mission eligibility. It never schedules automatically or grades adherence.
The composer explicitly adds a commitment planned today; optional due date, active Mission and
recurrence reuse existing commands. Completion and release still use the existing detail workflow.
No Engine, schema, event/backup contract, persistent draft store, provider, subscription or dependency
change; no historical repair, prototype integration, merge or deployment. Independent Claude Code
exact-head review, green required CI and Gavin's separate merge approval remain required.

## ULTIMATE-FOUNDATION-001 — Connected Health Record, 2026-10-17

Gavin approved the bounded Connected Health Record proposal in `agent/ULTIMATE-FOUNDATION-001.md`.
BODY gains read-only historical lived-day selection, direct number-to-existing-trend navigation,
a raw recorded-water trend, and exact source-record/History inspection with interruption-safe
return. Existing TODAY FUEL may link to that evidence in its existing placement; no new phase
row or recommendation. Historical browsing does not retarget canonical current-day saves or add
backdated writes. Preserve existing correction/undo, missing data, separate main sleep/naps,
dated weight, current-target labeling, rolling chart ranges and 16:30 recorded day ownership.
This extends BODY's presentation/trend allowance only; no schema/event/backup/Engine/dependency
change. REVIEW-001's analytics, photos, measurements, focus and readiness line remain separate.

## BODY Insights & Progress — owner-approved bounded amendment, 2026-10-13

Gavin explicitly authorizes richer read-only BODY progress graphs and historical comparisons,
including nutrition, reliable sleep records and recorded training frequency, building on the
existing Daily Health Record. This narrowly extends the earlier trend-chart exception to this
BODY objective; it does not authorize a recommendation/learning engine, medical conclusions,
new goals, schemas, logging, dependencies or automatic action. Keep calories/protein primary,
carbs/fat secondary and fiber explicitly unavailable in current records. Missing remains missing;
partial logging is not total intake, sparse observations are not correlations, and ambiguous
multiple-main-sleep records must not masquerade as one night's sleep. Existing manual/correction,
goal/target, offline, backup, navigation and operator-authority safeguards remain binding.

## BODY Daily Health Record — owner-approved Protected amendment, 2026-10-09

Gavin approves replacing BODY's locked four-tracker presentation and latest-entry sleep summary
with one daily health record, immediate meal/water access, focused existing recording/correction
forms and inspectable progress. This supersedes the conflicting BODY presentation portions of
FIELD-PROTOTYPE-001, the later latest-sleep tile ruling and the all-trackers arrangement below;
their history remains. It does not redefine any event, phase, recommendation or day boundary.

Calories and protein lead nutrition; carbs/fat remain secondary and inspectable. Current canonical
meal records have no fiber field: disclose that absence, never estimate it or change the schema.
Separate the latest effective main-sleep record from summed effective naps; disclose multiple
main-sleep records rather than pretending to combine them. The daily record uses the active
wake-to-sleep day, including overnight work, not calendar-midnight totals. Latest weight is dated
and is not implied to belong to the current day. Progress/accomplishments do not require a weigh-in.

Records open existing canonical correction forms. Keep meal preset save and consumption separate,
direct BODY access and TODAY return, undo, duplicate prevention, drafts, read/write recovery and
interruption safeguards. Preserve four tabs, neutral BODY action treatments, locked identity assets,
accessible controls, reduced motion, Engine authority, offline/privacy/data/backup safeguards.
Reuse existing trends, ribbon, timeline and baselines without new inference or punitive scoring.
One-off meals, new logging/storage, AI and unrelated functionality remain excluded.

## Focused meals — Product Experience Milestone 3, owner ruling, 2026-10-09

Gavin approved the assessed bounded Protected objective: a focused meal presentation within BODY,
using the existing logger and all journey safeguards. TODAY/SYSTEM MEAL opens this surface;
ordinary BODY retains its trackers and direct meal entry, with OPEN MEALS / ALL BODY TRACKERS
providing local access without discarding input. Saved-meal logging leads; preset management and
online lookup are secondary disclosures. Manual macros are directly available in focused meals,
a narrow presentation exception to the earlier search-first BODY entry treatment. Saving a reusable
preset and recording consumption remain separate explicit actions; no automatic save-and-log.

Preserve canonical commands, immutable consumed snapshots, correction/undo, duplicate safeguards,
in-memory drafts, read recovery and focus/return protections. Four tabs, Engine/recommendation
meaning, schemas, persistence, backups and BODY's restrained red budget remain unchanged. No new
food capability, dependency, hydration redesign or progress consolidation is authorized. VCC-001
stays paused. Independent exact-head review, required CI and Gavin's merge approval remain required.

## Searchable SYSTEM catalog — owner ruling, 2026-10-09

**Amended 2026-10-17 (COMMAND-CENTER-001):** the catalog moves into the COMMAND tab's search;
the SYSTEM dialog is retired once COMMAND reaches every destination. Kept below for history.

Gavin authorizes the bounded 18-entry production catalog assessed after PR #207 merged.
SYSTEM remains a navigation-only native dialog over existing destinations: TODAY Tools,
TRAIN/BODY/MORE; Water, Meal, Sleep, Bodyweight and Workout; History, Weekly Check-in, Review,
Decision Journal, Missions & Obligations, Work Schedule, Exercise Library, Custom Programs,
and Search Records. Browse without typing or filter names/explicit aliases locally.
Capability discovery is separate from personal record search; the existing top-bar search and
MORE Search remain. No automatic logging/start, personal ranking, new commands/storage/dependencies,
primary-tab replacement, Engine changes or new product capabilities. Existing in-flight/discard,
meal recovery/return, workout continuity, keyboard focus, mobile accessibility and offline
protections remain binding. Independent exact-head review, green CI and owner merge approval
are required. This ruling supersedes only milestone 1's deferral of this bounded catalog;
VCC-001 remains paused. No merge or deployment is authorized.

## Command Console production milestone 1 — owner ruling, 2026-10-08

Gavin approves the Command Console + System Launcher hybrid direction and this bounded first
production milestone: a compact TODAY console using Concept A from PR #204 as an interaction
reference, genuine System Status and one canonical recommendation with reasons/operator decisions,
work context, active-workout resumption, and existing logging workflows. The four primary tabs and
all production capabilities remain accessible; the complete searchable launcher is deferred.

**Superseded 2026-10-17 by COMMAND-CENTER-001's action row (+ WATER, + MEAL, + LOG); kept for
history.** **Explicit placement exception:** WATER, MEAL and SYSTEM may remain directly accessible across
all phases, outside the four-row contextual limit. They are optional operator controls, never
logging demands or competing recommendations. WATER and MEAL reuse canonical workflows and
their error, correction and recovery protections; SYSTEM preserves complete existing access.
The four-row limit still governs phase-specific content. Phase meanings, timed prompts,
active-operation priority, System Status and recommendation authority remain unchanged.

The console consolidates presentation of the existing RecommendationCard into one inspectable
location; its dominant/attention/support weight still comes from the existing attention policy.
Contextual check-in controls remain available, with their existing timing. This is presentation
integration, not new Engine behavior, command semantics, persistence, schema or backup authority.
No prototype fixture/state or synthetic production data is adopted. Small-screen accessibility,
offline operation and workout continuity remain binding. VCC-001 remains paused; this does not
implement its State Rail contract. Independent exact-head review and explicit owner merge approval
are required. No Milestone 2, merge or deployment is authorized.

## ROADMAP 1.0 rulings (locked 2026-09-30, direct owner ruling, ROADMAP-1.0-001)

These rulings go with [`ROADMAP_1.0.md`](ROADMAP_1.0.md). Where one overrides an older entry
below, this entry wins; the older entry is kept for history.

- **Bodyweight trends, milestones, and a projected goal date are now allowed.** Overrides BODY's
  "a fact only, no goal" position for bodyweight.
- **Review and the weekly check-in may show trends.** Narrows the "Trend charts" item in
  "Explicitly out of scope" below for these two surfaces.
- **Planned Work lives on TRAIN only.**
- **Nutrition Targets move to a Settings group in MORE.**
- **BODY's STATUS box shrinks.** Overrides FIELD-PROTOTYPE-001's fixed height.
- **The "No action needed" button becomes neutral, not red.** Overrides the red-budget entry
  below that kept it red.
- **Red never decorates.** Remove it from headers, labels, brackets, the status strip edge, and
  BODY chips.
- **Hold-to-confirm is for big moments only** (finishing a workout, ending the day, logging a
  clean day), never for routine sets.
- **As built in Drop 2 (Declutter II).** BODY's sleep, bodyweight, and protein trackers are
  one-line rows until tapped, with a DONE chip to close them. Red stays only on primary buttons,
  the dominant recommendation's rail, real warnings (yellow/red status), and the active-tab
  marker. Headers, eyebrows, section labels, the GREEN status-strip edge, and BODY's selected
  chips are neutral; the field-note corner brackets are gone.
- **As built in Drop 3 (Tidy).** Planned Work is off TODAY (TRAIN keeps its card; the same
  fact still feeds the Engine). MORE has a Settings group: Nutrition Targets (moved from BODY,
  which keeps its read-only progress lines) and Diagnostic detail, which now holds the SYSTEM
  readings. Backup status ("Last backup: N days ago.") sits under EXPORT BACKUP; TODAY's backup
  reminder is gone. **Lucide React is adopted** (owner approval 2026-09-30) for row icons the
  locked glyph family doesn't cover, drawn through `src/ui/icons/LineIcon.tsx` at the glyphs'
  1.7 stroke with square caps. It never replaces a locked glyph. Rows whose icon and name say
  what they are drop their fixed description line; rows whose summary reports live state keep it.
- **As built in Drop 4 (TRAIN).** A logged set is a personal record when earlier history exists for
  that exercise and it is either the heaviest weight yet, or the most reps yet at that weight or
  heavier. The first session with an exercise, skipped sets, zero-rep sets, and substituted movements never count.
  Records are derived from logged sets on the fly (nothing stored, nothing fed to the Engine), and
  BEYOND never mentions a record that wasn't hit. The finish summary adds the session's records and
  total volume (weight × reps). COMPLETE and PARTIAL are press-and-hold (`HoldButton`, 1 s, a quick
  tap shows "Hold to finish."); set logging stays one tap.
- **As built in Drop 5 (BODY).** The open BODYWEIGHT tracker shows a neutral 60-day line and, when
  notable, "Lowest since {date}" / "Lowest yet" (the last earlier weigh-in at or below today's, if
  2+ weeks back; "Highest" when the goal is a gain), a milestone in whole 5-lb steps since the first
  weigh-in, and "at this pace, about {date}" from a least-squares line over the last 28 days (needs
  5+ weigh-ins across 14+ days and a trend heading toward the goal; otherwise nothing, never a
  warning). The collapsed row reports the latest weight plus best-since. **Goal weight is stored**
  (owner approval 2026-09-30) as an optional `goalWeightLbs` on the nutrition-targets row, set in
  MORE → Settings; additive, so older rows and backups stay valid and it rides along in backups.
  Meal Memory's SAME AS YESTERDAY logs the previous meal day's still-active saved meals as ordinary
  MEAL_LOGGED entries, and hides once today already has all of them.
- **As built in Drop 6 (quit tracker).** Lives on **BODY** (owner ruling 2026-09-30) as a
  collapsible row, "QUIT: {NAME}", set up in MORE → Settings (name, optional daily cost, optional
  post-shift plan). **New `quitHabits` table at Dexie v12** (owner approval 2026-09-30): one
  settings row, additive, not seeded — "not set up" is the honest default. Clean days are
  `CLEAN_DAY_LOGGED` events, logged only by hold-to-confirm, at most one per BeyondDay, never
  inferred; the tracker shows clean days this calendar month (by the BeyondDay's start) and in
  total — no streak, no reset, no slip wording, and an unmarked day is simply not counted. Urges
  are one tap per trigger (After shift, Stress, Tired, Social, Bored, Other) as `URGE_LOGGED`, with
  undo via `URGE_UNDONE`. Money saved = daily cost × clean days. The post-shift plan shows as
  "Your plan: …" inside SHIFT DOWN. None of it feeds the Engine, recommendations, or the
  check-in's alcohol-urge field.
- **Urge if-then plans (Drop 4, owner approval 2026-10-03 — "go all").** In MORE → Settings →
  QUIT TRACKER the owner can write one short plan per urge trigger ("If it's “After shift”, then
  I'll…", up to 140 characters each, all optional) — stored on the `quitHabits` row as
  `ifThenPlans` (configuration, like the post-shift plan; no migration — an optional field on the
  existing row, carried by the restore validator). Right after an urge with that trigger is logged,
  the quit tracker shows "Your plan for After shift: …" in the owner's own words, with PLAN USED /
  NOT THIS TIME. The tap is optional, asked once per urge, and recorded as `URGE_PLAN_RESPONDED`
  (urge, trigger, the plan text as it read, used yes/no) — a manual entry in the Burden Meter. No
  plan for a trigger: nothing extra appears. Surfaces only on BODY, never on TODAY; BEYOND never
  writes, suggests, or scores a plan, and nothing feeds the Engine.
- **Launch polish (owner approval 2026-10-01, after a review against the Launch Vision
  prototype).** TODAY's ORIENT reading is a status line: no visible label (the level-2 heading
  stays for screen readers) and no box, with the colored left tick kept only on YELLOW/RED days.
  While Work Context is unanswered, its card drops the schedule paragraph the status line already
  states. Advisory folds into one row when every note is QUIET (SURFACE/INTERRUPT stay open). A
  suggested day end is a neutral row, not a red signal row. The mono face is for small labels
  only (`.eyebrow`, `.tool-label`, `.section-label`, chips); `.meta`, `.meta-strong` and the status
  strips use the body face. MORE's TURN ON and EXPORT BACKUP are secondary buttons.
  `FieldDisclosure` summaries are quiet caret rows, not grey button slabs. TRAIN shows the
  suggested workout first and Planned Work under it, drops the picker card's fixed min-height,
  and puts UNDO on the logged set's own line.
- **As built in Drop 7 (tie together, owner approval 2026-10-01).** A read-only WEEKLY CHECK-IN
  opens from MORE → Evidence. "The week" is the last 7 days (rolling — fits shift work), compared
  with the 7 before: weight average and change plus the projected goal date; workouts finished
  (COMPLETED or PARTIAL) and the PRs they set, judged only against earlier sessions; quit-tracker
  clean days of 7 and money saved; average protein per logged day (protein logs + meals) with the
  target shown as a fact; PRs show the best per exercise, at most 5 lines. Thin sections say
  "Not enough data yet", never a grade. Android
  home-screen shortcuts (manifest `shortcuts`: Water, Weight, Meal, Urge) open `?go=…`, which lands
  on BODY at that control (bodyweight entry or quit tracker opened, the rest scrolled into view)
  and is then cleared from the URL; a shortcut never logs anything by itself and takes
  precedence over resuming an active workout (the workout stays active on TRAIN).
- **Field fixes, Drop 0 (direct owner ruling, 2026-10-03).**
  - **Standing schedule: an owner-approved exception to "prediction never writes
    `workContext`"** (see AI_CANNOT_SILENTLY_CHANGE_PLANS below). A schedule the operator saved
    themselves is their declaration, so when it's clear a new BeyondDay starts from it: WORK or
    OFF, recorded as `WORK_CONTEXT_SET` with source `SCHEDULE_STANDING` (event source `SYSTEM`),
    shown on TODAY as "Working · per schedule" / "Off · per schedule" with a one-tap CHANGE TO
    OFF / CHANGE TO WORKING. **Clear** = the schedule has been saved by the operator at least once
    (its `updatedAt` differs from the seeded default's) and no earlier BeyondDay in the same 16:30
    lived-day window carries a MANUAL work-context change. **Unclear** → the day starts UNKNOWN
    and TODAY asks the existing question once. A lived day (start → next 16:30) is a work day when
    a scheduled shift overlaps it, so the 16:30 day owns that evening's 18:00 shift. Only
    `startDay` writes the standing value, only at day start; any later change is an ordinary
    MANUAL declaration and wins. Pure rule: `engine/scheduledContext.ts`'s
    `deriveStandingWorkContext`. No schema change.
  - **Open screens follow the 16:30 roll.** While the app is open it arms a timer for the next
    boundary (`App.tsx`), and every real rollover notifies subscribed screens
    (`subscribeToDayRollover`, `useDayRolloverRefresh`): TODAY, BODY, the quit tracker and TRAIN
    re-read their data without remounting, so unsaved typing survives.
- **As built in Drop 1 (Day Ledger + Burden Meter, owner brief 2026-10-03).**
  - **Day Ledger.** `engine/dayLedger.ts`'s pure `projectDaySummaries` derives one record per
    BeyondDay from stored history (days, events, workout sessions, sets, the saved schedule):
    lived-day window, declared/scheduled work and when work ended, main sleep and naps, water,
    protein (logs + meals), meal kcal, workouts (status, minutes, sets, PRs), urges with their
    schedule phase, clean day, the latest check-in's capacity, and the latest recommendation with
    the operator's decision. **Missing stays missing:** a value exists only when something was
    logged (never a 0 stand-in). Corrections and deletions resolve exactly as the screens resolve
    them. Read-only, nothing stored, nothing fed to the Engine; covers all history via
    `application/dayLedgerQueries.ts`'s `getDaySummaries`. The pure PR rule moved, unchanged, to
    `engine/personalRecords.ts` so the ledger can use it (re-exported from its old home).
  - **Burden Meter.** Per day: manual entries (body logs, check-ins, answers, routine
    completions, quit entries), corrections (fixes, deletions, undone urges, changing an
    already-set work context), and training sets, counted apart. Weekly shows one neutral line:
    "Entries per day: N · corrections this week: N". **Not built:** time from first open to first
    useful action. No stored event records an app open, so it can't be derived from existing data
    without guessing; it needs a new, owner-approved signal first.
- **As built in Drop 2 (Shift Clock v1, owner brief 2026-10-03).** TODAY shows the rows the
  current part of the shift needs — at most 4 (`MAX_PHASE_ROWS`, enforced by test) — and one TOOLS
  row holding every other TODAY capability (nothing removed). Pure placement policy in
  `ui/screens/today/shiftClock.ts`; the Engine and recommendations are unchanged. Phases reuse the
  `SchedulePhase` names, read from the BeyondDay's own lived-day window and the scheduled shift it
  owns: **PRE_WORK** 16:30 → 18:00 (countdown strip "Shift in 1h 20m", AFTER SHIFT workout preview,
  FUEL); **SCHEDULED_SHIFT** 18:00 → 06:00 ("Shift ends in …", QUICK LOG water/meal/urge, FUEL);
  **EXPECTED_POST_WORK** from 06:00 (or MARK WORK ENDED) until a main sleep is logged after the shift
  (or the 16:30 roll) — SHIFT DOWN with MARK WORK ENDED folded in and the post-shift plan, the
  check-in (which becomes the recommendation once done), the workout, MAIN SLEEP; **OFF** a day off,
  and the rest of a work day once main sleep is logged ("After sleep") — check-in/recommendation and
  workout. A declared work context wins over the schedule; an unanswered day takes no phase from the
  schedule's prediction (it shows the work question, check-in and workout). Attention and its cap
  of 2 are unchanged, except that a phase row showing the same thing isn't also offered as an
  attention item (post-shift MARK WORK ENDED; the check-in where it is a row), and two owner rulings
  (2026-10-03): **(a)** MARK WORK ENDED is offered only once the shift has started — never in
  PRE_WORK; **(b)** the check-in is never prompted in Attention before or during the shift (it
  happens after shift); outside its rows it waits in TOOLS. Kept visible above
  TOOLS while they matter: the per-schedule one-tap change (in the status strip), an
  Engine-recommended SHIFT DOWN/RESET, a check-in form or work-context card opened from Attention,
  and SURFACE/INTERRUPT advisory notes. **Time-Fit** (`engine/timeFit.ts`): the median of the last 5
  COMPLETED sessions of that template + variant, shown as "~48 min" only once 3 exist; display only.
  Fuel shows protein (logs + meals) against its target when one exists, and water as a plain total —
  there is no water target to compare against. The check-in row's ALL GOOD is neutral, so red stays
  on the one next step. Burden Meter baseline: Drop 1 merged 2026-10-03 05:27 UTC (PR #131).
- **As built: sleep draft (owner approval 2026-10-03) — the first Draft.** A Draft
  (`domain/intelligence/types.ts`) is a value BEYOND proposes from evidence it already has, with a
  plain reason and basis; it is never written until the operator confirms it, and the resulting fact
  records how it was decided (`DraftDecision`: CONFIRMED or ADJUSTED). The sleep draft
  (`engine/sleepDraft.ts`) replaces the post-shift MAIN SLEEP row's text — no new row: "Slept up to
  7 hr 15 min?" with the reason "Shift Down 07:05 → opened 14:20", LOG, ±15 min, NOT NOW and ENTER IN
  BODY. It is an **upper bound** — from the latest Shift Down / MARK WORK ENDED to the app being
  opened — rounded down to 5 min, and only when nothing else was done in BEYOND in between, main sleep
  isn't logged yet, and the gap is 3–12 h (12 h matches BODY's plausible main-sleep range). LOG
  writes an ordinary main-sleep `SLEEP_LOGGED` carrying the optional `draft` field (shown in
  History); NOT NOW is remembered on this phone only, for that day. Known gap left for later: sleeping
  past the 16:30 roll ends the post-shift phase, so no draft appears (log it in BODY as before).
- **TODAY behavior from the field soak (Drop 1.6b, owner approval 2026-10-03).**
  - **Sleep draft counts from your last activity.** It used to stay quiet whenever anything was
    logged after Shift Down / MARK WORK ENDED — but the after-shift rows themselves suggest a workout,
    and an urge or a glass of water broke it too. It now runs from the last thing logged after the
    shift ended to the app open ("Last logged 08:15 → opened 14:20"), still an upper bound (the
    operator was awake to log it), still 3–12 h, still never written without a tap.
  - **Minimum Day's Attention offer is one line.** After a YELLOW check-in it used to fill TODAY's
    first screen (long body, red button), pushing SHIFT DOWN, the workout and main sleep below the
    fold. Now: "Minimum Day is available if it helps." with a neutral TURN ON, the explanation behind
    WHY. Placement in Attention is unchanged (the offer still comes from the same capacity rule); only
    its size and button weight changed. Once on, its checklist is as before.
  - **MARK WORK ENDED waits for the shift's last hour.** During the scheduled shift it takes an
    Attention slot only from `WORK_END_LEAD_MINUTES` (60) before the scheduled end; before that it is
    one tap away in TOOLS (WORK CONTEXT shows it open) for a night that ends early. Owner ruling (a) —
    never before the shift — is unchanged; a WORK day the schedule doesn't cover keeps it as before.
  - **No work-day memory on a day off.** A prior day's undecided "Shift down after work" is not shown
    as a continuity advisory on a day declared OFF. The locked FOUNDATION-1B continuity rule
    (`engine/continuity.ts`) still resolves it exactly as before; only whether today shows its note
    changed (`application/advisoryQueries.ts`).
- **As built: the Ribbon (owner weekend order 2026-10-03).** Weekly's new LAST 28 DAYS section,
  above WEIGHT: one column per lived day (16:30 → 16:30, built from the Day Ledger by the pure
  `engine/ribbon.ts`), one row per fact — Shift (worked), Sleep (main sleep, a bar up to 12 h), Lift
  (filled square finished, open square partial, a dot for a PR), Protein (filled at or above today's
  protein target, open below it, said in a line under the strip; all filled when there's no target),
  Urges (up to 3 dots), Clean (clean day). Facts only: no score, no colour judgement — every mark is
  neutral ink and rows are told apart by their labels, never colour. A row with nothing in all 28
  days is left out; a day with no record is an empty column, said as "nothing logged". Each column is
  a real button whose name is that day in words ("Thu, Oct 1 · worked · slept 7 hr 15 min · lift B,
  1 PR · protein 182 g · 2 urges · clean day"); tapping one shows the same sentence underneath.
  Where one lived day holds two BeyondDays (ended early, started again) their records are combined.
  Read-only; nothing stored, nothing fed to the Engine; no new tab and nothing on TODAY.
- **As built: read-only findings (owner decision 2026-10-03: "read-only findings over workout
  data are approved, including stall detection and the exercise story as findings").** Weekly's
  FINDINGS section, under LAST 28 DAYS. A fixed catalogue of five templates in the pure
  `engine/findings.ts`, over the Day Ledger and logged sets (undone sets removed):
  **sleep before workouts** (finished workouts split by the main sleep logged in the 24 h before
  each: under 6 h vs 6 h or more — how many were COMPLETED, and PRs); **before vs. after the shift**
  (work days only; "after" starts at the scheduled shift end, or at MARK WORK ENDED when that came
  earlier; mid-shift starts aren't counted); **when urges came** (urges by schedule phase); a
  **stall** (an exercise's last 4 sessions set no new record — heaviest or reps, the PR rule
  already in use); an **exercise story** (first top set → latest, at least 4 sessions over at least
  14 days). Comparisons and urge timing look back 45 days; stall and story cover only exercises done
  in the last 28 days, at most 2 each, with one lift's story and stall under one heading.
  **Counts only:** each finding shows its real numbers and its window, never a cause or a habit
  ("usually", "tends to", "because" are excluded by test). **Abstain floor:** a comparison needs 6
  workouts on each side and urge timing 6 urges; below that it's listed in one quiet line ("Not
  enough data yet: sleep before workouts (2 of 6 each way), …") and never shown as a finding.
  Recomputed on every read; nothing stored, nothing fed to the Engine, nothing to accept or act on.
  Adopting a finding as a rule, deload/stall *suggestions*, and any Engine use wait for separate
  sign-off. *(2026-11-15: the stall became the DELOAD suggestion, with Gavin's sign-off; see the
  progression rule's deload amendment.)* The Day Ledger's sleep gains `primaryLogs` (each main-sleep log's time and minutes) so a
  sleep can be placed before a workout by time.
- **Historical presentation; superseded by REDESIGN-001 above. As built: check-in draft (Drop 5, owner approval 2026-10-03 — "Never auto-confirm. Record
  whether each draft was confirmed unchanged or adjusted.").** The check-in form (MANUAL CHECK-IN,
  or UPDATE) opens pre-set to the operator's own latest check-in, when it's no more than 36 hours
  old (`engine/checkInDraft.ts`): "Draft: your check-in Wed 07:00. Change anything that's different
  now.", plus "Since then: main sleep 7 hr · lift B (partial) · 1 urge" — the facts logged after it.
  **No value is guessed from other data** (no "short sleep → lower energy" rule): the check-in
  feeds the Engine's locked capacity read, and any evidence-to-value rule waits for separate
  sign-off. Taps win over the draft; the button reads CONFIRM CHECK-IN while nothing has changed,
  SUBMIT CHECK-IN once anything has. START BLANK escapes to the old empty form. Nothing is written
  until the tap; the check-in records `draft: CONFIRMED | ADJUSTED` (absent for ALL GOOD and a blank
  start), shown in History. ALL GOOD is unchanged. Older than 36 hours: no draft, the empty form as
  before (doctrine: prefill only when evidence is stable).
- **As built: position and reveal (FIELD-NAV-001, PR #149, plus follow-up, owner approval
  2026-10-04).** Every tab switch, from the bottom nav or from a button inside a screen (OPEN
  RECOVERY ON TRAIN, RESUME WORKOUT, VIEW, a BODY row, MORE's capture link), opens the destination
  at its top; re-tapping the current tab does the same. Navigation position is not operation
  state: an active workout still resumes at its exact next set. A newly opened disclosure or
  UPDATE CHECK-IN is brought into view by the smallest scroll that shows all of it above the
  bottom nav (measured live, so the iPhone safe area counts), or its top at the top when it's
  taller than the screen; content already fully in view doesn't move. UPDATE CHECK-IN also moves
  focus to the form so screen readers announce it. Reduced motion jumps instead of gliding. Pure
  helpers in `ui/navigationPosition.ts`; shared hook `ui/hooks/useRevealOnOpen.ts`.
- **As built: UNDO after every log (UNDO-001, owner approval 2026-10-04, option A).** Water,
  sleep, bodyweight and protein-only logs get the same UNDO meals already had. BODY's banner reads
  UNDO for its first 5 seconds (`UNDO_WINDOW_MS`), then CORRECT as before; TODAY's water, sleep
  draft and Minimum Day protein banners read UNDO, then CORRECT IN BODY. UNDO appends a void event
  naming the root log: `WATER_LOG_VOIDED`, `SLEEP_LOG_VOIDED` and `BODYWEIGHT_LOG_VOIDED` (one
  `BodyLogVoidedPayload` shape), and protein's existing `PROTEIN_LOG_VOIDED`. Nothing is erased;
  History says "Water log undone." and so on. An undone entry leaves every list and total — BODY,
  TODAY, the Day Ledger and Burden Meter (where an undo counts as a correction), the weight trend
  and protein target's latest weight, and the end-the-day suggestion after main sleep — and can't
  be corrected afterwards. Undoing twice is a no-op. No schema change; backups carry the new events
  like any other.
  **Amended (GRAYSON-FIX-UNDO-001, Gavin 2026-11-24 02:02 CT, option 1: undo shows only after a fix
  or a removal):** "can't be corrected afterwards" holds only while the void stands. A removal can be
  put back (`LOG_VOID_UNDONE`, one tap on UNDO for 8 s, or PUT IT BACK in History later); every
  reader goes through `domain/logVoids.activeVoids`, so a put-back entry is back everywhere and can be
  corrected and removed again. TODAY's log sheet removes on one tap with no "Remove …?" step. See
  `docs/decisions/GRAYSON-FIX-UNDO-001.md`.

- **As built: duplicate-meal prompt (DUP-MEAL-001, owner brief 2026-10-04, PR #155).** Field case:
  dinner logged twice doubled the day's protein and kcal. Right after a meal is logged on BODY, an
  earlier standing meal the same BeyondDay counts as a possible duplicate when it was logged at
  most 2 minutes before (`SAME_FOOD_WINDOW_MS`) and is the same saved meal, or has the same name
  (trimmed, case-insensitive) with the same effective calories and protein. BODY asks under that
  meal's row: "Same meal? Dinner already logged at 02:14." — KEEP BOTH (writes nothing) / REMOVE
  THIS ONE (voids only the new entry via `MEAL_LOG_VOIDED`; "Removed the second Dinner. Protein
  today: 50 g."). Never a silent merge. When the protein-vs-meal "Same food?" check would also
  fire, only "Same meal?" shows. Pure rule `findDuplicateMeal` in `engine/sameFood.ts`. SAME AS
  YESTERDAY batches aren't checked. No schema or new event type.
- **As built: SAME AS YESTERDAY duplicates (DUP-MEAL-002, owner approval 2026-10-04).** The
  duplicate-meal prompt now also covers SAME AS YESTERDAY: after the batch logs, each new meal that
  repeats a standing meal logged within the 2 minutes before the tap (same rule as DUP-MEAL-001) is
  named in one question under the button — one: "Same meal? Dinner already logged at 20:00." with
  KEEP BOTH / REMOVE THIS ONE; several: "Same meals? Dinner (20:00) and Shake (20:01) were already
  logged." with KEEP ALL / REMOVE THE REPEATS. Meals inside the batch never match each other, so a
  day with two shakes repeats as two shakes. Removing voids only the repeated new entries and
  clears the batch's UNDO banner. Pure rule `findBatchDuplicateMeals` in `engine/sameFood.ts`.
- **Soak-run fixes (2026-10-04, owner-approved soak run "A").** A scripted night-shift → day-off
  walk through the production build at phone width found: (1) a completed SHIFT DOWN kept showing
  its start form after the shift (row now steps back into TOOLS once a SHIFT DOWN completed after
  the shift began; from history, so a reload knows too); (2) at 15:00 after a night shift the
  header said "before your shift" (the wall-clock schedule's NEXT shift) while the rows said AFTER
  SHIFT — on a work day the header now follows the lived day's Shift Clock phase ("after your
  shift" / "after sleep"); (3) "Capacity is UNKNOWN — no check-in yet today." is now "No check-in
  yet today."; GREEN's reason reads "nothing in your check-in needs care"; (4) the all-clear
  acknowledge button "No action needed" (under the "No action required" title) is now GOT IT;
  (5) PROTECT said water "hasn't been logged" once some was logged under the Minimum Day amount —
  now "today's water … is still short of the Minimum Day amount"; (6) the End Day card's
  "BEYONDDAY" label is END DAY; (7) SHIFT DOWN / RESET start times drop the seconds; (8) the WORK
  SCHEDULE screen said a schedule "never counts … until you confirm it" — since DROP 0 a saved
  schedule starts each day ("per schedule"), so the screen and its preview say that. TODAY's
  unconfirmed-day card keeps "a prediction, not a fact, until you confirm" (still true there).
- **HUD design system approved (owner ruling 2026-10-04, decision 1A).** HUD-001 may bring back
  cut corners and bracket ticks (removed 2026-09-30) as functional frame geometry, with one red
  (#D0141B) and AA contrast; the doctrine's "decorative HUD geometry" line carries the amendment.
  Weekly keeps its look until the F1 review.
- **As built: HUD design system (HUD-001, PR #160, merged 2026-10-04 on the owner's "merge as
  is").** Black #000 ground; every red role resolves to #D0141B; 8px cut corners on cards and
  buttons with the 1px diagonal drawn back in; bracket ticks on `.equipment-row` frames; square
  corners; Chakra Petch + JetBrains Mono self-hosted and precached. #D0141B is ~3.8:1 on black,
  so small red text became white with a red stroke (e.g. an error line reads white beside a red
  left edge). Weekly keeps the pre-HUD look via `.hud-legacy`.
- **Automatic backup is due-on-open + share (owner ruling 2026-10-04, decision 2A).** No Google
  account or OAuth: when a backup is due, BEYOND reminds on open and one tap shares the file to
  Drive/Files; a monthly restore check previews the latest file without writing.
- **As built: automatic backup (BACKUP-AUTO-001, PR #162, merged 2026-10-04 on the owner's
  option A).** Off by default; MORE → Data safety → AUTOMATIC BACKUP turns it on (every 1/3/7/14/30
  days, default 7). When it is on and a backup is due (none on record, or the last one at least N
  days old), TODAY opens with one line, e.g. "Backup due · 9 days old" with BACK UP NOW (the
  existing share-menu backup, same file format) and LATER (hidden for a day). Once a month it asks
  "Check your latest backup": the chosen file is only previewed, never restored, and its table
  counts are compared with the device ("Backup from Oct 3 restores 1,204 records ✓", or the
  tables that differ). The month is counted from when the setting is turned on.
- **As built: PR record cards (PR-CARDS-001, PR #164, merged 2026-10-04, Routine).** A record set shows a quiet 1px red-outlined `PR` tag (no fill, no sound, no vibration), and TRAIN → RECORDS (pre-workout only) lists every PR as a card, newest first, e.g. "Machine Chest Press · Heaviest: 145 lb × 6", using the same rule as the finish summary and Weekly.
- **As built: transformation timeline (BODY-TIMELINE-001, PR #166, merged 2026-10-04, Routine).** BODY → BODYWEIGHT → SHOW TIMELINE draws the last 90 days of weight (inline SVG, neutral ink) with PRs, clean-day milestones (7/30/60/90/180/365 clean days, a running count, never a streak), weight milestones and the projected goal date pinned as 44 px markers, a filter chip per kind, read only; every label reuses its source wording, e.g. a marker reads "Machine Chest Press: heaviest yet (145 lb)", as the finish summary does, and with no weigh-ins it says "Log a bodyweight to start your timeline."
- **Advanced batch (owner brief 2026-10-05).** The field-week hold is lifted; field notes still
  jump the queue for a TRAIN or BODY break. Approved merges: System Status is one line on TODAY
  (not a new screen or phase row); Briefing and After Action Report are one report with two
  timings; the Mirror is a closed row in Weekly. Ten Drops written (ADVISORY-002 through
  WEEKAHEAD-001, see the roadmap Queue). Example: "AMBER · 5h sleep, 3 hard sessions in 4 days" is
  the whole System Status surface.
- **As built: Advisory cleanup (ADVISORY-002, PR #187, merged 2026-10-06, Routine).** TODAY's
  ADVISORY shows one row per kind, three rows at most ("Easing back in · 8 lifts"; the rest fold
  into "More · n notes"); SHOW lists each item with its plain WHY. Obligation notes left ADVISORY:
  COMMITMENT lists every other due one ("Also: Blood work · Overdue — was due …"). TODAY never
  shows the Engine title "An obligation needs attention": a current OBLIGATION_DUE names the due
  commitment ("Blood work · Overdue"), otherwise it reads "A commitment was due" (History, the
  outcome prompt, a "still relevant" note). The "Background context…" line is gone.
- **As built: finish-and-feel pass (FEEL-001, PR #188, merged 2026-10-06, Routine).** A tab change
  arrives in 180 ms (fade + 6 px rise, no overshoot); HUD section rules and frame ticks draw in
  once; BODY's water/protein and TODAY's FUEL totals count up in 250 ms; one short tap (Vibration
  API, skipped on iPhone) when a set is saved and when a hold-to-confirm completes — a PR set gets
  the same single tap, nothing extra; every enabled button has a press state; reduced motion keeps
  all of it instant. Example: LOG in gym mode buzzes once and the set appears.
- **As built: boot sequence (BOOT-001, PR #189, merged 2026-10-06, Routine).** On a cold launch
  only, about one second on pure black: the app icon file as-is, a 1px line draws across, "BEYOND"
  types in, three status lines tick in — e.g. "DAY 14 · SHIFT 1800 · BACKUP OK" (DAY = BEYOND days
  on record; SHIFT OFF on a day off; BACKUP DUE/OK from the backup's own age, so LATER on TODAY
  doesn't turn it OK; OFF when automatic backup is off) — then a cut to the app. Never on resume;
  a tap skips; reduced motion shows nothing; the page paints black from the first frame.
- **As built: home-screen shortcuts (SHORTCUTS-001, PR #190, merged 2026-10-06, Routine).**
  Long-pressing the icon offers exactly START WORKOUT (TRAIN at the workout start, or the workout
  in progress), +WATER (BODY at the water quick-add) and LOG MEAL (BODY with the meal entry open).
  A shortcut never logs or starts anything (Drop 7 ruling); older pinned weight/urge shortcuts
  still open their controls.
- **As built: data views (VIEWS-001, PR #191, merged 2026-10-06, Routine).** TRAIN → RECORDS: a
  tap on a record opens that lift's strength curve — the heaviest counted set per finished session
  (substituted, skipped and undone sets left out, as RECORDS counts them), PR sessions as
  red-outlined squares, and a words line, e.g. "100 lb (Sep 10) → 125 lb (Oct 10) over 6 sessions
  · 5 PR sessions". Weekly: SHOW 12 WEEKS under LAST 28 DAYS opens an 84-day grid (strength /
  recovery / none, each cell labeled). Read only; no row added. "Your usual" bands wait for F1.
- **As built: System Status (STATUS-001, PR #192, merged 2026-10-06 on Gavin's "1. A",
  Architectural).** TODAY's status-strip line is the System Status: GREEN / AMBER / RED (text label
  and dot) plus only the facts that set it, e.g. "AMBER · 5h sleep, 3 hard sessions in 4 days".
  Locked thresholds: RED = a RED check-in or a main sleep under 4 h; AMBER = a YELLOW check-in, a
  main sleep under 6 h, or 3+ finished STANDARD/REDUCED sessions started in the last 4 days; GREEN
  otherwise. The main sleep is the latest PRIMARY on the active day, else the day before, and only
  if logged in the last 36 h. With neither sleep nor a check-in: "NO READ · log sleep or check in".
  It replaced the capacity sentence (the check-in's reasons ride inside it); the strip's edge
  follows it. Read only; never feeds the Engine.
  **Amended 2026-10-18 (SUIT-001):** the line moves into SYSTEMS. TODAY keeps the dot and level word
  (AMBER/RED, or the NO READ sentence); the full sentence and its facts move to SYSTEMS → STATE.
  Thresholds, meaning and evidence are unchanged.
- **VCC-001 authorized: TODAY State Rail (owner approval 2026-10-07).** Replace the existing
  status strip in its current position and footprint with one compact State Rail. It leads with
  the current operational state, retains System Status as an explicit subordinate reading, and
  shows `BEFORE → SHIFT → AFTER → OFF` using only `deriveShiftClockView`; UNKNOWN highlights
  nothing. A closed-by-default INTELLIGENCE disclosure may reveal only existing work-context
  provenance, System Status reasons, and phase/countdown basis. RED illuminates the rail only for
  existing RED status; AMBER uses the warning treatment; GREEN and NO READ remain neutral; meaning
  is always written. Existing choices, row/surface counts, recommendation authority, thresholds,
  behavior, and other screens remain unchanged. Full contract: `docs/agent/drops/VCC-001.md`.
- **Week Ahead placement rule (owner sign-off 2026-10-06, "3. A").** WEEKAHEAD-001 suggests a
  workout on each day off and none on a work day, following the A/B rotation, at most 2 days in a
  row. Suggestions only; Gavin moves or skips; the Engine is not told.
- **As built: Week Ahead (WEEKAHEAD-001, PR #196, merged 2026-10-07 after Gavin's explicit
  approval, Architectural).** Weekly's closed-by-default WEEK AHEAD row shows today plus six days
  from the saved schedule. Work days show SHIFT and never receive a workout; days off advance the
  canonical A → B → C rotation, with no more than two suggested workout days in a row. The third
  consecutive day off is rest before suggestions resume. The projection is deterministic and
  read only, never feeds the Engine, and says suggestions may be moved or skipped. Example: if
  Thursday and Friday are off and Saturday through Monday are shifts, it suggests workouts on
  Thursday and Friday only.
- **As built: search everything (FIND-001, PR #193, merged 2026-10-06, Routine).** Search covers
  lifts, PRs, saved meals, journal entries, shift-handoff notes and History days (lifts trained,
  meals eaten — deleted meals left out — and notes) alongside Missions, Obligations and Capture;
  "chest" returns the lift, every chest PR and each day it was trained. A tap opens where it lives
  (a lift or PR at its strength curve in TRAIN → RECORDS; a note or day in HISTORY with that day
  open; a meal at BODY's meal entry; a journal entry in JOURNAL). A search icon sits at the top
  right of every primary screen; MORE's SEARCH row stays. Sealed time capsules are never indexed.
- **As built: the Mirror (MIRROR-001, PR #194, merged 2026-10-06, Routine).** Weekly's MIRROR row
  (closed; SHOW MIRROR) compares NOW / 30 / 90 DAYS AGO: 7-day average weight, the 3 most-trained
  lifts' heaviest counted set by then, 7-day average main sleep, and clean days in the 30 days
  ending then (only once the quit tracker existed). An empty value reads "not enough data yet";
  nothing is estimated. Read only.
- **Icon on the boot screen (owner ruling 2026-10-05).** The existing app icon (`public/icons`, the
  bat) stays and may appear on the icon and the boot screen only, used as-is, never redrawn; this
  amends the HUD no-logo rule and the EMBLEM entry's "not used anywhere inside the running app".
  Example: BOOT-001 shows `icons/icon-192.png` on black, then cuts to TODAY.
- **Gym mode (owner rulings 2026-10-04: 1A, 2A, 3A).** Built as two Drops: GYM-001 is the gym
  screen (full-screen current lift, big buttons, screen awake, auto-advance, ghost set, plate math,
  warm-up ramp); GYM-002 adds Gavin's own cue text per lift, **stored in the database so it is in
  backups** (not device-only). The **warm-up ramp is a suggestion only**: shown before the first
  working set of a session's first barbell lift, never logged unless Gavin logs it; the bar ×10,
  then about 50% ×5, 70% ×3 and 85% ×1 of the working weight, rounded to the nearest loadable weight.
  Example: working weight 185 lb reads "Warm-up: 45 ×10 · 95 ×5 · 130 ×3 · 155 ×1". Plate math and
  the ramp apply to barbell lifts only (built-in templates A/B/C are machine and cable).
- **As built: gym screen (GYM-001, PR #170, merged 2026-10-04, Architectural).** TRAIN → GYM MODE
  during a workout covers the screen with the current lift: typeable weight and reps with −/+, LOG
  SET n, SKIP, the rest countdown, "Last time 185 × 5", auto-advance, the screen kept awake; a
  barbell lift adds "185 lb = bar + 45 + 25 per side" and, before its first set, the warm-up line.
  Logging goes through TRAIN's own path; EXIT keeps everything.
- **Cue text storage and editing (owner sign-off 2026-10-04: "1. a, 2. A").** A cue is a saved
  entry (`EXERCISE_CUE_SET` event) in the existing events list, so it is in every backup with no
  database upgrade; the latest one per lift wins and an empty one clears it. It is edited only in
  the gym screen, where it's used. Example: Leg Press shows "Feet high, slow down, don't lock
  knees." under its name.
- **As built: cue text (GYM-002, PR #173, merged 2026-10-04, High-Risk).** Gym mode → + ADD CUE /
  EDIT under the lift's name saves up to 140 characters as an `EXERCISE_CUE_SET` event; the latest
  per lift shows, an empty one clears it, History reads "Cue set: Leg Press.", and backups carry it
  with no database upgrade.
- **Notes that go somewhere (owner rulings 2026-10-04: 1A, 2A, 3 "A and B").** Three Drops, in order:
  day-off notes sweep, shift handoff, time capsule. Handoff notes and capsules are stored as saved
  entries (events) like cue text: in backups, no database upgrade. The sweep offers DONE, MAKE IT A
  TASK, KEEP and DELETE; DELETE needs a hold and has UNDO, like DELETE on a logged entry. Example:
  on a day off, "Sweep your notes · 6 waiting" → "Swept 6: 3 done, 1 task, 1 kept, 1 deleted."
- **As built: shift handoff (NOTES-HANDOFF-001, PR #177, merged 2026-10-04, High-Risk).** MARK WORK
  ENDED brings up "Note for next shift?" above TODAY (SAVE writes `SHIFT_HANDOFF_NOTED`; SKIP writes
  nothing). The next work day opens with "From last shift · Tue, Oct 13" and the note until GOT IT
  (`SHIFT_HANDOFF_READ`); unread notes show newest first; nothing on days off.
- **As built: time capsule (NOTES-CAPSULE-001, PR #179, merged 2026-10-04, High-Risk).** MORE →
  Direction → TIME CAPSULE → WRITE ONE seals a note (up to 500 characters) for 1 month, 3 months,
  6 months or 1 year; MORE lists sealed ones by date only ("Sealed Oct 4, 2026 · opens Jan 4,
  2027"); on the day, TODAY shows "TIME CAPSULE · A NOTE FROM OCT 4, 2026" with the note until GOT
  IT. Stored as `TIME_CAPSULE_SEALED` / `TIME_CAPSULE_OPENED` events with no day attached.
- **Plan after Notes (owner ruling 2026-10-04, "2. A, 3. A").** Finish the time capsule, then a
  phone-size walk-through of the live app with screenshots, a small review-note cleanup, then a
  week of field use with no new features (field notes first). A separate GitHub review account so
  independent reviews count as formal approvals; Gavin creates it, Claude never handles its token.
  **Procedural update, DEV-FLOW-002 (2026-10-08):** the account plan remains historical;
  Protected review requires an independent qualified agent/session and durable exact-head evidence,
  not a particular provider or newly created account. Existing repository protections still apply.
- **Walk-through findings: fix all 13 (owner ruling 2026-10-04, "Let's do B. All 13").** Split into
  CLEANUP-002 (gym mode and TODAY) and CLEANUP-003 (words and clutter). TODAY says "task", not
  "obligation", for turning a note into something to do (the sweep's "MAKE IT A TASK"; Attention's
  "→ TASK"). Example: gym mode gains a "Last set" line with the PR tag and UNDO.
- **As built in CLEANUP-002 (PR #182, merged 2026-10-04).** The backup, sweep, handoff and capsule lines
  render inside TODAY under its header; on a day off Attention's CAPTURE points to the sweep instead of
  listing the notes. Example: gym mode shows "Last set: Machine Chest Press #1 — 110 × 10" with the PR tag
  and UNDO, which removes the same set TRAIN's UNDO LAST SET would.
- **As built in CLEANUP-003 (PR #184, merged 2026-10-04).** Engine wording is translated on screen only
  (display maps; the Engine's strings are unchanged); BODY times show hour:minute; the timeline's chips are
  outlined and replace the 60-day line while open; "Planning to train today?" hides after a finished
  (COMPLETED or PARTIAL) workout; MORE's backup row offers EXPORT BACKUP and SHARE BACKUP, with no separate
  ARCHIVE row. Example: "How BEYOND decided" reads "Nothing else needed attention first." instead of "No
  higher-priority rule matched."
- **As built in NOTES-SWEEP-001 (PR #175, merged 2026-10-04).** The sweep line sits above TODAY only on
  a day off with open notes. Each choice uses the existing capture/obligation commands, and DELETE removes the
  capture row (captures are mutable rows, not events). Example: hold DELETE on "Old grocery list", tap UNDO, and
  the same note returns as it was.
- **Plain words on screen (owner ruling 2026-10-04).** Text the operator reads says "today" / "the
  day", never "BeyondDay", and never "deterministic" or "STATE INPUT": the check-in row's label is
  CHECK-IN and the form's title "Check-in"; the End Day card says "Main sleep logged — today looks
  done. End the day whenever you're ready."; Minimum Day reads "Today · 2 / 6" and "40 oz recorded
  today."; the no-check-in card says "No check-in yet today. Suggestions still work without one; a
  check-in just helps them fit." The "How BEYOND decided" machinery panel stays technical by
  design. `tests/ui/plainWords.test.ts` guards TODAY, BODY, TRAIN, Weekly and History. Red on the
  attention card's ALL GOOD stays: the owner likes some red (same ruling).
- **As built: personal baselines in Weekly (FOUNDATION-A-F1, owner approval 2026-10-04, with
  addendum and the water fix).** A YOUR USUAL section compares the last 7 finished lived days
  (16:30 → 16:30, never the one in progress) with Gavin's own usual range over the 56 lived days
  before them — no overlap, so a week is never compared with itself. Measures: main sleep (naps
  excluded), water, protein; per day kind from the **declared** work context (what was said, or
  what stood per the saved schedule), never re-derived from today's schedule; UNKNOWN days count
  for neither kind. A day counts only when really logged: main sleep with any main-sleep log;
  water with 2+ entries or one entry of 40 oz or more (the Minimum Day water amount — "one big
  bottle" counts, a lone 8 oz quick-add doesn't); protein with 2+ food entries. Kcal, check-in
  capacity, workouts and urges are left out (categories and small counts don't get a median).
  Usual range = the middle half (P25–P75, linear interpolation), at least 30 min / 8 oz / 10 g wide,
  rounded outward; the week's value is the median of its qualifying days; the verdict (below /
  inside / above your usual) is judged on the rounded numbers shown. Under 10 comparable days it
  says "Still learning your usual … (N of 10)"; with fewer than 2 days this week, "Nothing to
  compare this week". At most 6 comparison lines and 1 quiet line, neutral words, no color.
  Derived on read, never stored, never fed to the Engine; nothing on TODAY. The shared primitive is
  `engine/livedDaySeries.ts`; the Ribbon now uses its lived-day grouping. Field-test stop: about 3
  work rotations before any F2/F3/F4 work.
## FOUNDATION-1A — Product-language pillars & behavioral guarantees

Locked 2026-09-16, direct owner authorization (FOUNDATION-1A, a doctrine/architecture
reconciliation Drop — see `docs/agent/drops/FOUNDATION-1A.md` for the full reconciliation
matrix and evidence trail). These are official product-language names for guarantees
`OPERATOR_INTERFACE_DOCTRINE.md` and this register already establish, reconciled against
repository truth rather than pasted in as new authority, plus one newly authorized guarantee
(ENJOYMENT_COUNTS). A pillar name here never renames or supersedes the lower-level
architectural/doctrine term it reconciles to (e.g. STABILIZE → RECOVER → EXECUTE, INFORM →
INTERPRET → RECOMMEND → USER DECIDES) — both names refer to the same guarantee; use whichever
is clearer in context.

### Pillars

- **Quiet Intelligence** — BEYOND recedes by default and escalates attention only when evidence
  earns it. Reconciles to doctrine's KNOW → ANTICIPATE → SURFACE → CONFIRM/CORRECT → LEARN →
  RECEDE loop and its four-question escalation test
  (`OPERATOR_INTERFACE_DOCTRINE.md` "Depth, attention, and control").
- **Attention Supremacy** — the operator's attention is the scarcest resource in the system;
  recommendation surfacing spends as little of it as truthfully possible. Reconciles to
  doctrine's Attention states (AVAILABLE/SUGGESTED/ATTENTION/CRITICAL) and "Availability is not
  urgency."
- **Quick Log** — the fastest path to record something true is always available and never
  requires organizing it first. Reconciles to Capture (`captureItem` in
  [commands.ts](../src/application/commands.ts) — "capture first, organize second, act only
  when clarified") and BODY's quick-add water control.
- **Automatic Time State** — BEYOND infers day/time state from real activity rather than asking
  the operator to declare it. Reconciles to lazy day creation (`ensureActiveDay()`, see "Day
  model" below), the PRIMARY/SUPPLEMENTAL sleep model and overnight-shift handling, and
  `scheduledContext.ts`'s non-authoritative work-phase suggestion.
- **Human Control** — user authority is absolute; BEYOND recommends, the operator decides.
  Reconciles to doctrine's "user authority is absolute" and gets its concrete, testable shape
  from the USER_DECIDES / MANUAL_INPUT_ALWAYS_AVAILABLE / AI_CANNOT_SILENTLY_CHANGE_PLANS
  guarantees below.
- **No Gamification** — no shame copy, punitive streaks, failure theater, withheld capability,
  nagging, or engagement pressure. Reconciles to doctrine's "No guilt mechanics" and "Measure
  operator burden—not engagement" (`OPERATOR_INTERFACE_DOCTRINE.md` "Operator Model and
  reality" / "Evidence, experiments, and field learning").
- **Progressive Disclosure** — capability depth coexists with surface calm; deeper detail is
  opt-in, never forced. Reconciles to doctrine's four depth levels (Surface/Operate/Inspect/
  System), the `FieldDisclosure` component
  ([FieldDisclosure.tsx](../src/ui/components/FieldDisclosure.tsx)), and the Exposed Machinery
  reveal pattern (see "Visual system — red budget" below).
- **Continuity** — an interrupted operation resumes at the point of interruption, never
  silently restarted or abandoned. Reconciles to doctrine's "Interruption preserves state and
  intent," CONTINUITY-001 (workout/day/navigation continuity), and RESET/SHIFT DOWN's own
  documented resumability (see "RESET / SHIFT DOWN" below).

### Behavioral guarantees

- **USER_DECIDES** — every Recommendation is a proposal, never an executed action; only an
  explicit operator action commits a plan. Already the literal decision model: INFORM →
  INTERPRET → RECOMMEND → USER DECIDES.
- **NO_CATCH_UP** — BEYOND never demands retroactive completion of missed days/logs as a
  precondition for using it today. Reconciles to lazy day creation (no day exists until an
  action needs one), doctrine's "not a dashboard, backlog, or demand for interaction," and the
  check-in reminder's hard at-most-once-per-day cap (no accumulating reminders).
- **REDUCE_BEFORE_SKIP** — when capacity is constrained, BEYOND's first move is to offer a
  reduced version of the plan, not to drop it. Reconciles to `trainSuggestion.ts`'s
  capacity-driven session variant (RED → RESET, YELLOW → REDUCED, GREEN → STANDARD) and
  doctrine's "shorter reality path: preserve essential capability, reduce decisions and steps."
- **ONE_PRIMARY_RECOMMENDATION** — the Engine surfaces exactly one primary Recommendation at a
  time, never a competing list. Already literal: `evaluate.ts`'s single-recommendation
  arbitration and doctrine's "the deterministic Engine owns one primary Recommendation."
- **MANUAL_INPUT_ALWAYS_AVAILABLE** — every assisted/prefilled input path has a manual fallback
  that is never blocked or degraded by the assist failing or being unavailable. Already literal:
  doctrine's "manual operation remains available," concretely BODY's USDA lookup (a failed or
  absent lookup falls back to manual entry, never blocks logging).
- **AI_CANNOT_SILENTLY_CHANGE_PLANS** — a prediction or inference never becomes committed state
  without an explicit operator action. Reconciles to doctrine's learned-shortcuts guarantee
  ("never silently execute consequential actions") and the concrete `scheduledContext.ts`
  boundary: prediction never writes `workContext`; only the explicit `setWorkContext` command
  can. **One owner-approved exception (2026-10-03, Drop 0):** a clear, operator-saved schedule
  sets a new day's starting value (`SCHEDULE_STANDING`) — see "Field fixes, Drop 0" above.
- **ENJOYMENT_COUNTS** (new canon) — subjective enjoyment/satisfaction is a legitimate signal to
  record and surface back to the operator, not a lesser one than raw adherence; a
  completed-but-disliked session and a skipped-but-enjoyed one are both honestly representable.
  Scope boundary: this does not reopen or change "Recommendation Engine — outcome ratings stay
  observational" below — enjoyment stays observational data, same as any other Outcome rating,
  unless a future Protected objective is separately authorized to change that.
- **BEYOND_MAY_DO_LESS** — a successful outcome can be BEYOND doing nothing. Already literal:
  doctrine's "**NO ACTION REQUIRED** is a successful FIELD state."
- **NO_FAKE_PRECISION** — BEYOND never presents a fabricated, guessed, or default-substituted
  number as if it were real. Already this repo's existing "no fabrication" doctrine in practice
  — e.g. `getEffectiveProteinTargetG()` returning `undefined` rather than a guessed number (see
  "NUTRITION TARGETS" below) — and doctrine's "must not fabricate missing facts."

A future implementation brief that touches behavior one of these guarantees describes should
cite the guarantee name above alongside its underlying mechanism — the name is a pointer to the
mechanism, not an independent authority of its own.

## FOUNDATION-1B — Operational Continuity

Locked 2026-09-20, direct owner authorization (FOUNDATION-1B — see `docs/agent/drops/
FOUNDATION-1B.md` for the full contract). Formalizes three concepts FOUNDATION-1B's product
objective ("what matters right now?") requires and the existing architecture already implied but
had not yet named or completed: a bounded Attention Authority, a Continuity Engine, and a
resolved arbitration-priority question. Terminology note: this Drop's "Continuity Engine"
(historical DROP/DEFER/REINTRODUCE relevance resolution, `engine/continuity.ts`) is distinct from
the existing "Continuity" pillar above (interruption/resume, `OPERATOR_INTERFACE_DOCTRINE.md`'s
"Interruption preserves state and intent") and from CONTINUITY-001 (workout/day/navigation
continuity) — three different concepts that happen to share the English word "continuity," not
one renamed concept. Keep them distinct when citing this section.

- **PROTECT vs EXECUTE — resolved as Advisory-only PROTECT.** FOUNDATION-1B's arbitration
  hierarchy (`STABILIZE → PROTECT → RECOVER → EXECUTE → OPTIONAL`) and its Scenario B ("PROTECT
  outranks EXECUTE") were found, during investigation, to conflict with the locked
  INTENT-ARBITRATION-001 entry above, which ranks `OBLIGATION_DUE` — the closest existing
  analogue — below `EXECUTE_PLANNED_WORK` and records that the owner "explicitly rejected"
  ranking it higher. Presented to the owner directly rather than silently resolved either way
  (matching this register's own stated rule and INTENT-002's precedent for reopening a locked
  ranking). **Resolved: `evaluate.ts`'s kind set, ranking, and trace shape are unchanged —
  INTENT-ARBITRATION-001 stands exactly as locked.** A shift-protection concern instead composes
  into an INTERRUPT-tier `AdvisoryNote` (`engine/shiftProtection.ts`'s `evaluateShiftProtection`,
  composed by `engine/advisory.ts`'s `composeAdvisoryNoteFromShiftProtection`) that accompanies
  whatever `evaluate.ts` selected as primary — it never becomes a competing Engine kind. Gated on
  `scheduledContext.ts`'s existing `PRE_WORK` phase, a real scheduled work day, capacity not
  already RED/YELLOW (the operator's own physical state still wins first), and an unmet Minimum
  Day hydrate/protein floor (reusing MINIMUM DAY's already-locked 40oz/25g thresholds — see
  "Recommendation Engine" and Minimum Day's own six-item baseline — rather than inventing a new,
  unconfigured "shift protection" number).
- **TIME.** FOUNDATION-1B's illustrative TIME-state list (wake period/pre-shift/on-shift/
  post-shift/wind-down/sleep window/off-day) is satisfied for this Drop by reusing
  `scheduledContext.ts`'s existing, tested `SchedulePhase` (`PRE_WORK`/`SCHEDULED_SHIFT`/
  `EXPECTED_POST_WORK`/`OFF`) exactly as-is — "Automatic Time State" above already names this the
  canonical mechanism, and the brief itself asks to "use existing repo concepts where available
  rather than creating unnecessary duplicate representations." **Deliberately not built this
  Drop:** a finer wake/wind-down/sleep-window state distinct from the work schedule. No
  acceptance scenario requires it, and no real-time wake/sleep-detection signal exists to ground
  it honestly — BEYOND only ever learns about sleep after the fact, via a logged `SLEEP_LOGGED`
  duration, never a live clock-based wake/bedtime event. Building it would mean fabricating an
  unconfigured threshold (e.g. "wind-down starts at 9pm"), which NO_FAKE_PRECISION and this
  Drop's own "do not create speculative abstractions" instruction both rule out. Revisit only if
  a future Drop introduces a real evidence source for it.
- **Continuity Engine (DROP/DEFER/REINTRODUCE).** New, `engine/continuity.ts`'s
  `resolveContinuity`: a prior day's unresolved (never accepted/declined/acknowledged)
  Recommendation resolves against **today's** current state, never yesterday's — enforcing
  NO_CATCH_UP mechanically, not just by convention. `NO_ACTION_REQUIRED` and any explicitly
  DECLINED/ACCEPTED/NO_ACTION_RECORDED prior recommendation always resolve DROP (nothing was
  pending, or the operator already decided). An undecided prior recommendation resolves DEFER
  when today's capacity is RED/YELLOW or an unresolved post-shift fact exists (something with
  real, current authority already wins), otherwise REINTRODUCE. **REINTRODUCE is advisory-only
  for this Drop** — composed into a SURFACE-tier `AdvisoryNote`
  (`composeAdvisoryNoteFromContinuity`) via `application/continuityQueries.ts`'s
  `resolvePriorDayContinuity`, never fed back into `evaluate.ts` and never written as a new
  obligation-shaped fact. DROP/DEFER are deliberately silent (no note) — BEYOND does not narrate
  every piece of history it chose not to carry forward.
- **Attention Authority (QUIET/SURFACE/INTERRUPT).** New,
  `domain/intelligence/types.ts`'s `AttentionLevel` — a narrower, code-level formalization of
  `OPERATOR_INTERFACE_DOCTRINE.md`'s four-state AVAILABLE/SUGGESTED/ATTENTION/CRITICAL prose,
  scoped to exactly one thing: how insistently an already-informational `AdvisoryNote` presents
  itself. Every pre-FOUNDATION-1B producer (obligation relevance, TRAIN progression, Decision
  Journal lessons) is QUIET. REINTRODUCE continuity notes and the pattern-proposal note (below)
  are SURFACE. The shift-protection note above is the one and only INTERRUPT-tier producer —
  "rare, reserved for meaningful conflicts or protection of important obligations" is enforced by
  `evaluateShiftProtection`'s own narrow gate, not by convention alone. Distinct from
  TodayScreen's own pre-existing "ATTENTION" budget (the 2-slot Commitments/Capture/
  pending-outcome surfacing mechanism), which is unchanged by this addition. An `AdvisoryNote` at
  any attention level remains only ever an `AdvisoryNote` — no priority, never accepted/declined/
  executed, never an Engine input; see `.claude/rules/engine.md`.
- **Recommendation lifecycle — materially-new-evidence gate and read-time disposition.** New,
  `engine/continuity.ts`'s `isMateriallyNewEvidence` compares two `Recommendation.trace`s (kind
  plus every input/derived key-value pair) structurally; `application/continuityQueries.ts`'s
  `wasRecommendationMateriallyRepeated` uses it to detect when the current recommendation is
  indistinguishable from an immediately-prior DECLINED one on the same day (Scenario E). This is
  presentation-only: `submitCheckIn` still issues a real, honest `Recommendation`/
  `RECOMMENDATION_ISSUED` fact every time (nothing about check-in evidence recording changes) —
  only the "same as before" framing (`RecommendationCard`'s one line of copy) differs. Separately,
  `deriveRecommendationDisposition` derives a read-time-only PENDING/COMPLETED/DISMISSED/
  SUPERSEDED/EXPIRED label for REVIEW's ledger (`getRecommendationDisposition`) from the exact
  same decision-reconstruction path REVIEW already used — no new stored field, no new event type.
- **Outcome feedback (BETTER/SAME/WORSE/SKIP).** Reconciled to the existing `Outcome.rating`
  mechanism (GOOD/NEUTRAL/BAD, "Recommendation Engine — outcome ratings stay observational"
  below) rather than a second, parallel rating vocabulary — TODAY's existing GOOD/NEUTRAL/BAD/
  DISMISS control (`TodayScreen.tsx`'s OUTCOME row) already is the lightweight, optional,
  non-mandatory feedback FOUNDATION-1B describes; "SKIP" already means "leave it unrated" (the
  existing DISMISS path). No code change; this is the same ALREADY_CANONICAL treatment
  FOUNDATION-1A gave several of its own pillars. The locked non-biasing rule below is unchanged
  and unreopened by this entry.
- **Pattern proposal (Scenario F).** New, `engine/patternProposal.ts`'s
  `detectRepeatedRatingPattern`: the most recent three rated Outcomes sharing both the same
  Recommendation kind and the same non-NEUTRAL rating compose into one SURFACE-tier
  `AdvisoryNote` naming the real count and rating in its own copy (never "usually"/"tends to" —
  NO_FAKE_PRECISION). Recomputed fresh on every read; nothing is itself stored, and nothing it
  returns can be accepted/declined/executed or silently changes any plan/threshold/doctrine —
  PATTERN → PROPOSAL → USER DECIDES stays literal. This is the one, deliberately narrow exception
  the FOUNDATION-1B brief itself authorizes to the "Explicitly out of scope: any AI/learning
  layer over workout data" entry further below — not a general reopening of that exclusion.

## PLANNED-WORK-001 — Explicit Planned Work

Locked 2026-09-20, direct owner ruling (following the `hasPlannedWork: false` hardcoding
FOUNDATION-1B discovered and explicitly deferred — see `docs/agent/drops/PLANNED-WORK-001.md`).
Two options were presented (rotation-implied vs. explicit operator intent); the owner chose
**explicit operator intent**, with GREEN capacity never itself implying planned work and
USER_DECIDES remaining authoritative.

- **`hasPlannedWork` is now genuinely wired** — `application/commands.ts`'s `submitCheckIn`
  passes `application/queries.ts`'s `hasActivePlannedWork(beyondDayId)` instead of a hardcoded
  `false`. `EXECUTE_PLANNED_WORK` is reachable through the real app for the first time.
  `evaluate.ts` itself is unchanged: same kind set, same ranking, same purity.
- **The one true source is `PLANNED_WORK_SET`** (`domain/common/types.ts`), written only by
  `application/commands.ts`'s `setPlannedWork(beyondDayId, planned, kind)` — an explicit,
  operator-initiated declaration, never inferred from capacity, schedule, or TRAIN's rotation
  state (`suggestTemplateForNextWorkout` always has a "next" template, so "a workout exists in
  rotation" is trivially true every day and was explicitly rejected as a signal).
- **A declaration resolves itself.** `hasActivePlannedWork` returns false again once a
  `WORKOUT_COMPLETED`/`WORKOUT_ABANDONED` event (any session type) happens after the
  declaration — a fulfilled or deliberately-stopped session both legitimately resolve it,
  matching REDUCE_BEFORE_SKIP/BEYOND_MAY_DO_LESS. Re-declaring afterward is a legitimate new
  fact, not a duplicate.
- **`kind: "WORKOUT"` is a real union, not a bare boolean**, specifically so a later Drop can
  add a second planned-activity source without changing this event's shape or
  `hasActivePlannedWork`'s already-generic read logic (it checks "any active declaration," not
  a TRAIN-specific one). No second `kind` value exists yet — this Drop's own exclusions rule
  that out for now.
- **TODAY's `PlannedWorkCard`** offers an explicit TRAIN TODAY / NOT TODAY toggle (same chip
  pattern as `WorkContextCard`'s YES/NO), with a real tri-state read
  (`getPlannedWorkDeclaration`) so "never answered" never reads as a silent "no" —
  NO_FAKE_PRECISION. Labels are deliberately distinct from `WorkContextCard`'s "YES"/"NO" (both
  cards can render together; identical labels for two different yes/no questions would be
  genuinely ambiguous, not just a test-collision concern).

## Day model

- **Lazy day creation.** No day exists until the first action of the day
  needs one; `ensureActiveDay()` creates it on demand rather than
  requiring an explicit "start my day" ritual. [queries.ts](../src/application/queries.ts)
- **One ACTIVE `BeyondDay` at a time**, enforced by `ensureActiveDay()`'s
  in-flight-promise guard (Product Experience Sprint, Phase 0) — see
  README "Known limitations" for the one narrower case (true
  cross-tab concurrency) this doesn't cover.
- **Sleep/Day-Ownership Model** (locked): sleep logs carry a `kind` field,
  `PRIMARY` or `SUPPLEMENTAL`. Only a `PRIMARY` sleep log can trigger the
  "did your day end?" suggestion (`shouldSuggestEndDay`); naps and other
  supplemental sleep never do. This is what lets someone log a nap at
  3pm without BEYOND thinking their day just ended.
- **Overnight shifts** are handled by this same PRIMARY/SUPPLEMENTAL
  split — a shift worker's "night's sleep" after an overnight shift is
  still PRIMARY regardless of calendar clock time, so END DAY suggestion
  logic tracks lived days, not calendar days.
- **DAY-ROLLOVER-001 (2026-09-21): automatic 16:30 boundary — a recorded
  override, not a reversal, of the "no automatic clock boundary"
  reasoning above.** Direct owner mission this session ("MISSION: DAY
  ROLLOVER AT 16:30"): the BeyondDay boundary is now also 16:30 local
  time, automatic — at 16:30, the current day auto-closes through the
  same `endDay()` path as an explicit END DAY (reason
  `AUTO_CLOSED_DAY_ROLLOVER`), and a fresh day starts (water/protein
  reset; bodyweight already carries forward via
  `getMostRecentBodyweight()`'s existing global scope). This is a
  genuine conflict with the "Calendar midnight is explicitly rejected as
  a boundary" reasoning immediately above — 16:30 is the same category
  of thing (an automatic fixed-clock trigger), not merely a different
  hour. The conflict was surfaced to the owner directly before any
  implementation; the owner's ruling was to override it for this
  specific case and record the override here, not to reopen calendar
  midnight or any other automatic boundary generally. `PRIMARY`/
  `SUPPLEMENTAL` sleep-kind rules are unchanged; the "lived days, not
  calendar days" concern this override reintroduces (a PRIMARY sleep
  landing on a rollover-created day instead of the day it was meant to
  close) is never silently resolved — it is flagged via a SURFACE-tier
  `AdvisoryNote` (`dayRolloverAmbiguity`,
  `engine/dayRollover.ts`/`engine/advisory.ts`) and left to the operator.
  An in-progress workout is never interrupted — rollover happens once it
  ends. See `docs/agent/drops/DAY-ROLLOVER-001.md` for the full
  contract. **Amended by TONIGHT-001 (2026-10-19):** only a workout in
  use holds the roll; one with nothing recorded for 2 hours no longer
  does. See the TONIGHT-001 entry at the top of this register.

## RED / capacity override

- Declining a RED-tier recommendation requires an explicit confirmation
  step: the first decline attempt returns `RED_OVERRIDE_NOT_CONFIRMED`;
  only a second attempt with `{ overrideConfirmed: true }` succeeds. This
  is a deliberate extra-friction gate on overriding the most constrained
  state, not a bug. [redOverride.ts](../src/engine/redOverride.ts)
- YELLOW-tier declines require no such confirmation.

## RESET / SHIFT DOWN

- Both are guided, multi-step experiences (not a single button/toggle) —
  see [resetShiftDownCopy.ts](../src/ui/screens/today/resetShiftDownCopy.ts).
  An interrupted RESET or SHIFT DOWN is expected to be resumable, not
  something the user has to restart from scratch.

## TRAIN

- **Progression advice is advisory only.** The engine (`evaluateProgression`
  in [progression.ts](../src/engine/progression.ts)) always produces a
  suggestion (INCREASE / HOLD / REDUCE) with a plain-language reason —
  it never auto-applies a weight change. The lifter always chooses.
- **Re-entry — an amendment to the locked progression rule (direct owner approval,
  2026-10-03).** When an exercise was last actually performed 14 or more days ago — in any
  template or variant (a layoff is about the lift, not the slot), not counting skipped or undone
  sets or a session still in progress — an INCREASE or HOLD becomes `RE_ENTRY`: about 90% of the
  last load (the clean last weight, or the heaviest set done when last time was mixed or
  incomplete), rounded **down** to the exercise's own increment so it's a weight the equipment
  has. 270 lb on a 10-lb stack → 240 lb. REDUCE stays as it is (already lighter); NO_HISTORY has
  nothing to ease back into; with no lighter step available the ordinary advice stands. The WHY is
  visible ("20 days since you last did this — suggests easing back in at 240lb (about 90% of
  270lb)."), and like all progression advice it is never applied and never pre-fills an input —
  the set inputs still pre-fill from the last performed set, unchanged. Pure rule in
  `engine/progression.ts` (`RE_ENTRY_DAYS`, `RE_ENTRY_FRACTION`); the day count comes from
  `application/trainQueries.ts`'s `getDaysSinceExerciseLastPerformed`.
- **Deload after a stall — a second amendment to the locked progression rule (BEYOND 4.0-b slice 1;
  direct owner approval 2026-11-15: "I approve the [deload] rule").** When a lift's last 4 finished
  sessions — any template or variant, the last within 28 days — set no new record (the stall
  finding's own test: heaviest or reps, the PR rule) and are steady (every top set within 95% of the
  run's heaviest), a HOLD or REDUCE becomes `DELOAD`: about 90% of the last load (clean last weight,
  or the heaviest set done), rounded **down** to the exercise's own increment, for one session; the
  locked rule builds back from there. It never replaces INCREASE, and a 14-day layoff gets RE-ENTRY.
  A lighter session inside the run (the deload itself, or building back) means it isn't a plain
  stall, so DELOAD comes back only after 4 new sessions without a record. The WHY is visible ("No
  new record in your last 4 sessions — suggests one lighter session at 90lb (about 90% of 100lb),
  then building back."); never applied, never pre-fills an input. Pure rule in
  `engine/progression.ts` (`DELOAD_FRACTION`) and `engine/stall.ts` (`deloadStall`, shared with the
  stall finding); the history comes from `application/trainQueries.ts`'s `getProgressionSuggestion`.
- **His own progression rule per lift: a third amendment to the locked progression rule
  (GRAYSON-PROGRESSION-RULE-001; owner picks 2026-12-25: "All your picks", meaning the suggestion only, the live
  exercise's ⋯ sheet, and yes to the engine change).** On the live exercise's ⋯ sheet he can set a lift's **step**
  (its default, 2.5, 5 or 10 lb, or his own 0.5 to 50 lb) and **when** it goes up: after one session at the top
  (the default) or after two sessions in a row at the top at one weight.
  - His step changes only what the rule suggests (INCREASE, REDUCE, and the rounding of RE-ENTRY and DELOAD). The
    live ± buttons, drop sets, Delta's in-set proposal and the block's first-week weight keep the exercise's own step.
  - With "two in a row", the first session at the top reads as a HOLD; TRAIN's ⋯ sheet says "Every set hit the top
    at 185lb. One more session at the top, then up 5lb (your rule)."
    That HOLD never becomes DELOAD, though RE-ENTRY still wins after 14 days off.
  - The engine's WHY ends "(your rule for Bench press)" and the sheet's line ends "(your rule)". With no rule saved,
    every result is exactly the locked rule's.
  - The rule is kept in `beyond.progressionRule.v1`, keyed by the library id, and travels in backups. It's read
    inside `getProgressionSuggestion`, so TRAIN, TODAY's coach cards and the advisory agree, and the strength
    guardrail (`comparableLiftSessions`) uses the same rule.
  - Timed lifts keep their own +5 s rule.
- HOLD has three distinct sub-paths in the engine (clean hold, incomplete
  evidence, mixed weights in recent history) and only the clean-hold path
  sets a numeric `lastWeight`. UI copy must fall back to the engine's own
  `reason` text for the other two — see `describeProgressionAdvisory` in
  [trainCopy.ts](../src/ui/screens/train/trainCopy.ts) and the bug this
  fixed (rendered "undefined" until caught in live browser testing,
  2026-08-20).
- Every exercise card shows last weight/reps prominently and never shows
  a bare "0" as a placeholder for "no data yet" — no-history is its own
  explicit copy state.
- **Locked A/B/C rotation advancement**, enforced by
  `doesSessionAdvanceRotation`: STANDARD sessions advance the rotation
  only on COMPLETED; REDUCED sessions advance on COMPLETED or PARTIAL;
  RECOVERY sessions never advance the rotation, regardless of outcome.
- Stopping a workout mid-session uses neutral wording (not "quit" /
  "fail") and a PARTIAL completion explicitly explains its rotation
  impact inline, since that's the one place a lifter's choice changes
  what happens next time they open TRAIN.
- Exercise substitution is a fast, low-friction quick-pick sourced from
  the lifter's own most recent substitutions for that exercise
  (`getRecentSubstitutions`), not a full exercise-database search.
- If no check-in exists yet for the day, TRAIN surfaces a one-tap prompt
  to do one rather than blocking or silently proceeding without one.
- A workout session in progress must survive a page reload — resuming
  is a confirmed, tested behavior, not a "best effort."
- **Pre-workout override picker sits behind CHANGE (locked 2026-09-30,
  direct owner ruling, DECLUTTER-001).** The suggested workout card shows
  the current choice as one line ("Template A · STANDARD") with a CHANGE
  button; the template and variant chips appear only after that tap. This
  keeps START WORKOUT on the first phone screen. Override stays one tap
  away and the chosen template/variant is always visible, so the
  suggests/decides/override pattern is unchanged. The TODAY → RECOVERY
  handoff opens the picker automatically so it can focus the RECOVERY
  choice.
- **One set at a time during a workout (locked 2026-09-30, direct owner
  ruling, DECLUTTER-001 / ROADMAP Drop 1).** Only the current set (the
  first one not yet logged or skipped) shows weight/reps inputs and LOG /
  SKIP. Finished sets stay as one-line summaries; later sets are counted
  in one "N more sets" line. Logging, undo, rest timing and rotation rules
  are unchanged.
- **TODAY stays short (locked 2026-09-30, direct owner ruling,
  DECLUTTER-001 / ROADMAP Drop 1).** A finished check-in is one line
  ("Checked in 7:08 AM · all good") with UPDATE to reopen ALL GOOD and the
  manual form. The quiet "No action required" state shows no rationale
  line, keeps its "Just records that you saw this" note inside "How BEYOND
  decided", and no longer reserves an empty field below it (TODAY-005's
  min-height is removed). The Work State card drops its explanation
  sentence. Goal: MARK WORK ENDED and SHIFT DOWN visible without scrolling
  on a phone.

## BODY

**REDESIGN-001 amendment:** conflicting placement/default/copy rules below are superseded by the bounded entry above. Canonical behavior remains except the separately approved meal extension.

- **Sleep entry guardrails (Drop 3, owner approval 2026-10-03).** Field use found a 14 hr 30 min
  sleep reading. BODY's SLEEP tile shows one entry (the latest, main sleep or nap) and never adds
  entries up, so it was one stored entry; the likeliest way in was the Minutes box, which accepted
  any number (7 hours + 450 minutes saved as 14 hr 30 min), or a correction, which had no range
  check. Now, in both the log form and a correction (`readSleepDuration`): hours are a whole
  number, minutes a whole number 0–59, and something must be entered; the message shows inside the
  form or entry, not up in the water card. A correction outside the usual range (main sleep 2–12 h,
  nap 5 min–3 h) asks "… is outside the usual range — save it anyway?" with SAVE ANYWAY, the same
  as a new log's LOG ANYWAY — flagged, never blocked. When a day has more than one sleep entry the
  tile adds "latest of N".
- **Correction, not just logging.** Water, sleep, protein, and
  bodyweight all support in-place correction of a past entry via the
  same correction-chain pattern: the original event stays untouched, a
  `*_CORRECTED` event supersedes it, and every query resolves the
  HEAD-of-chain (most recent correction) as the effective value. Nothing
  is ever mutated or deleted in place — this preserves full history
  while still always showing the corrected number.
- Every correction gets an on-screen confirmation and an immediate,
  one-tap undo — a correction should never feel risky to make.
- Sleep and water are shown in human-readable form (e.g. "7h 15m", not
  raw minutes; a quick-add control for common water amounts), not raw
  numeric fields.
- **No "exposed machinery" reveal (locked 2026-09-16, direct owner ruling, DEPTH-001 scope
  question).** BODY renders neither `.command-surface` nor any WHY/diagnostic disclosure —
  by design, it has four peer trackers and no single dominant decision to expose. Asked
  directly whether DEPTH-001's PCB-trace reveal (see "Visual system — red budget" below, whose
  final bullet records DEPTH-001 itself) should extend to BODY; answer was to skip it entirely
  rather than invent a correction-history
  or per-tracker variant. Matches this section's own "four peers, no leader" doctrine. Not a
  temporary placeholder — a future BODY reveal would need its own fresh ask, not an inferred
  extension of this scope.

## Recommendation Engine — outcome ratings stay observational

Locked 2026-09-16, direct owner ruling, asked directly alongside DEPTH-001's BODY question
above (same session, same "no invented scope" discipline as "Intent & Commitment — Obligations
enter Engine recommendation arbitration" further below).

- **Rated Outcome history (GOOD/NEUTRAL/BAD, `rateOutcome` in
  [commands.ts](../src/application/commands.ts)) never biases or tie-breaks which recommendation
  `evaluate.ts` selects.** Asked explicitly: should a pattern of ratings ever influence future
  Engine behavior, even just as a tie-break? Answer: no — it stays exactly as observational as
  it already was. This confirms, rather than changes, the doctrine already stated at
  `rateOutcome`'s own call sites ("rules provide consistency, outcomes provide correction," not
  silent rule adjustment) and the pre-existing "Explicitly out of scope" entry below ("Any AI /
  learning layer over workout data") — now extended explicitly to the Engine's primary
  recommendation selection generally, not just workout data.
- A future session should not re-raise this as an open question without new information — it
  was asked and answered directly, not merely undecided.

## NUTRITION (Meal Memory — NUTRITION-001, locked)

**REDESIGN-001 amendment:** conflicting placement/default/copy rules below are superseded by the bounded entry above. Canonical behavior remains except the separately approved meal extension.

- **SavedMeal is a preset, not history.** A SavedMeal (name + calories/
  protein/carbs/fat) is a small, directly-mutable reusable record — same
  treatment as CaptureItem/SchedulePattern, not itself event-sourced.
  Editing or archiving it changes the preset going forward only.
  *Amended 2026-12-13 by [GRAYSON-SAVED-MEAL-PUT-AWAY](decisions/GRAYSON-SAVED-MEAL-PUT-AWAY.md): a saved meal's
  edit has UNDO, and archiving is "Put away", reversible with UNDO and BRING BACK. Past logs still never change.*
- **Logging snapshots.** Logging a SavedMeal writes an immutable
  `MEAL_LOGGED` event carrying a copy of its macros AT THAT MOMENT.
  Meal history is DomainEvent truth with the same hydration-style
  correction chain (`MEAL_LOG_CORRECTED` supersedes without erasing the
  original) as water/sleep/protein/bodyweight. A later SavedMeal edit or
  archive can never rewrite a past log — the log doesn't re-read the
  preset, it already has its own values.
- **Effective meal protein counts toward Minimum Day**, summed alongside
  protein-only BODY logs (one combined total, not two competing ones) —
  see `application/queries.ts`'s `getMinimumDayStatus`.
- No food provider, barcode, recipe, serving ontology, calorie/macro
  goal, or nutrition scoring — a SavedMeal is "the sandwich I always
  make," not a food database entry. **Partially reversed 2026-09-15,
  direct owner ruling — see "NUTRITION TARGETS" below**: a calorie
  target and a bodyweight-derived protein target now exist. The rest of
  this bullet still holds — no food provider/barcode/recipe/serving
  ontology, and no nutrition *scoring* (a single pass/fail or point
  value judging a day) — only two plain numeric targets with honest
  progress-toward-target display.
- **As built in Drop 1.5 (protein totals fix, owner brief 2026-10-03).**
  - **One protein total.** `application/queries.ts`'s `getDayProteinTotalG` (protein-only logs +
    effective meal protein, deleted entries excluded) is the day's protein for every screen: TODAY's
    fuel line and Minimum Day card, BODY's PROTEIN status tile and NUTRITION TARGETS, Minimum Day's
    check and the weekly check-in. The Day Ledger computes the same sum. BODY's status tile used to
    show protein-only logs (49 g) while the rest showed the combined total (99 g).
    `getTotalProteinGrams` still means protein-only logs and is no longer shown on its own.
  - **DELETE for a protein-only log.** Same as meals: tap CORRECT on the entry, then hold DELETE.
    It appends `PROTEIN_LOG_VOIDED` naming the root `PROTEIN_LOGGED` (nothing erased; History shows
    "Protein log deleted."), the whole chain leaves every total, and a deleted entry can't be
    corrected. Confirmation: "Deleted 49 g. Protein today: 50 g." Counted as a correction by the
    Burden Meter.
  - **Correcting to 0** ("0", "00", "0.0") is refused with "0 g can't be saved as a correction. To
    remove this entry, hold DELETE.", shown inside the entry — it used to land in the water card,
    off screen. `correctProtein` refuses a non-positive value too.
  - **"Same food?"** (`engine/sameFood.ts`): right after a protein-only log or a saved-meal LOG, if
    the other kind was logged within 2 minutes with protein within 5 g or 10% (whichever is wider),
    BODY asks "Same food? 49 g protein at 20:43 and Dinner (50 g protein) at 20:43." with KEEP BOTH /
    REMOVE ONE. REMOVE ONE deletes the protein-only entry (the meal carries calories and macros) and
    says so before you tap. Never blocks a log, never removes anything on its own.

## NUTRITION TARGETS (Calorie + Protein Targets — NUTRITION-003, locked)

Direct owner ruling, 2026-09-15 (in chat): reverses NUTRITION-001's "no calorie/macro goal"
restriction specifically for calories and protein, in order to support eating at a deficit while
hitting a protein floor.

- **Calorie target is set directly by the operator — no formula.** No BMR/TDEE estimate
  (Mifflin-St Jeor or otherwise) and no adaptive/trend-derived calorie estimate (a Hacker's
  Diet/MacroFactor-style weight-trend-correlated TDEE was considered and deliberately deferred
  as a possible future direction, not built here). `NutritionTargets.calorieTargetKcal` is an
  optional plain number; omitted means "no target set," not zero.
- **Expenditure readout (Drop 6, owner approval 2026-10-03 — "go all").** The deferred
  weight-trend estimate now exists as a **read-only readout in Weekly only** — the calorie target
  above is still set by hand, with no formula, and nothing reads the estimate. `engine/expenditure.ts`:
  over the last 28 days, average logged intake (finished BeyondDays with at least one meal; today
  and meal-less days are missing, never zero) minus the least-squares weight slope × 3,500 kcal/lb.
  Shown as a range — ± two standard errors of the slope, at least ±100 kcal, rounded outward to 50 —
  "About 2,150–2,350 kcal a day", with what it came from and "Assumes those days' meals were all
  logged." It abstains ("Not enough data yet — needs …") below 14 meal-logged days or 8 weigh-ins
  spanning 2 weeks, and when the range would be wider than 1,000 kcal.
- **Amended by TARGET-PROPOSAL-001 (Gavin, 2026-11-14: "Approved").** The target is still set only by the operator,
  but Weekly now *offers* one: CALORIES FOR THIS WEEK reads the estimate above, with the operator's goal weight and
  weekly rate, and proposes a number to SAVE (with UNDO) or KEEP. Nothing is saved without a tap; the estimate still
  feeds nothing else (no Engine, recommendation, TODAY or Alfred). See TARGET-PROPOSAL-001 below.
- **Protein target is derived, not set directly.** `getEffectiveProteinTargetG()`
  (`application/nutritionTargetQueries.ts`) = `proteinMultiplierGPerLb` × the most recently
  logged bodyweight (`getMostRecentBodyweight()`, cross-day — unlike the day-scoped
  `getLatestBodyweight` HYDRATION/SLEEP/etc. use). Default multiplier is 1.0 g/lb; the operator
  can adjust it. This is the standard cutting-lifter heuristic (RP, Cronometer, most coaches: 0.8
  – 1.0 g/lb), not a BEYOND-invented number.
- **Never a guessed number.** With no bodyweight ever logged, `getEffectiveProteinTargetG()`
  returns `undefined` — the UI shows "log a bodyweight to see your target," never a fabricated
  default bodyweight or a target computed from zero.
- **`NutritionTargets` is a single mutable settings row** (`id: "current"`), same treatment as
  `SchedulePattern` — not event-sourced, since "what target the operator is currently aiming for"
  isn't itself a historical fact the way a logged meal or bodyweight is.
- **Still no nutrition scoring.** Progress is shown as a plain "logged / target" readout
  (`describeCalorieProgress`/`describeProteinProgress` in `ui/screens/body/nutritionCopy.ts`) —
  remaining or over-by-X, never a score, grade, streak, or judgment.

## WORKOUT LIBRARY (Personal Exercise Library — TRAIN-CREATE-001, locked)

Direct owner ruling, 2026-09-12 (in chat): general authorization to build toward workout
"guider and creator" capability, starting with this foundation Drop.

- **CustomExercise is a preset, not history.** Same treatment as SavedMeal: a small,
  directly-mutable record (name/muscle group/equipment/rep range/notes) that changes in place
  when edited, and `archivedAt` hides it from the active list without deleting it. No event
  trail for "what exercises exist" — this Drop introduces no new historical fact type.
- **A bundled reference list is inert, hand-authored data, never a bulk-imported third-party
  database.** `EXERCISE_LIBRARY` (`src/domain/workout/exerciseLibrary.ts`) is informed by the
  shape of open, permissively-licensed datasets (free-exercise-db, Unlicense; wger, exercise data
  CC-licensed separately from its AGPL code) but every entry is a hand-authored generic exercise
  fact — never a verbatim copy of a specific dataset's file or content.
- **Amended (GRAYSON-OPEN-LIBRARY-001, Gavin's merge of its brief, 2026-11-28):** for free-exercise-db only, a pinned, generated copy of its data (no pictures) is bundled as the open exercise library; see [GRAYSON-OPEN-LIBRARY](decisions/GRAYSON-OPEN-LIBRARY.md). wger's code stays rejected.
- **Amended (GRAYSON-ROUTINE-EDIT-001, Gavin, 2026-11-25):** A, B and C are now editable with a one-tap reset to
  the code's version, through an override event; see [GRAYSON-ROUTINE-EDIT](decisions/GRAYSON-ROUTINE-EDIT.md).
  `WORKOUT_TEMPLATES` itself still never changes, and its exercise ids stay a closed set.
- **Does not touch the fixed A/B/C `WORKOUT_TEMPLATES` system or Engine progression.** The
  domain-layer comment "No broad exercise database" on `WorkoutTemplateId`
  (`src/domain/workout/types.ts`) constrains *that* fixed template system specifically — why its
  own exercise IDs stay a small closed set for progression-history continuity. It is not a
  blanket rule against a personal exercise library existing elsewhere in the app. This entry
  makes that boundary explicit rather than leaving the two facts to read as a silent
  contradiction.
- **Not yet consumed by TRAIN.** `CustomExercise` is a standalone personal list only — not wired
  into TRAIN's substitution field, set logging, or any execution surface, and there is no way yet
  to assemble saved exercises into a new selectable workout template. Both are explicit exclusions
  of this Drop, left to a distinct, larger future Drop that this one is designed to feed.

## HISTORY

- Read-only, complete: every `BeyondDay` and every event that occurred
  on it, in chronological order within the day, most-recent-day-first.
  No filtering or summarization — HISTORY is the audit trail.
- Each day is collapsed by default (status/date/event count only); the
  event-by-event detail is opt-in per day via SHOW/HIDE, so the screen
  stays scannable as history grows.
- **Field polish (Drop 1.6a, owner approval 2026-10-03, from the field-test soak).** History says
  things in words: "Work marked ended.", recommendations by the title TODAY shows ("Recommendation:
  Shift down after work."), exercises by name, sleep as "6 hr 30 min", and each day as "In progress ·
  day off · 2 events" instead of raw codes. Unmapped future event types still fall back to their
  raw name rather than vanishing. In the same Drop: TRAIN's LOG with no reps entered says "Enter
  your reps first — or SKIP if you didn't do this set." and saves nothing (`logSet` refuses fewer
  than 1 rep or a negative weight; bodyweight sets at 0 lb are fine) — an empty tap used to save
  "0 lb x 0"; the workout summary says "Next time: Machine Chest Press: same weight (was: not
  enough history yet)" instead of "no suggestion yet → hold"; Minimum Day drops the internal word
  "BeyondDay"; Weekly's subtitle notes that LAST 28 DAYS and FINDINGS look further back than 7
  days; and tapping MORE again inside a MORE sub-screen returns to the MORE menu.

## Intent & Commitment — Mission archival and Obligation current-attention eligibility

Locked 2026-08-23 (Intent Lifecycle Integrity — Audit + Correction Drop), owner decision, following
real-device evidence: archived Missions' still-unresolved Obligations were surfacing as live/overdue
in TODAY's COMMITMENT card and in Intelligence Spine AdvisoryNotes.

- **Option B, approved.** Archiving a Mission (`archiveMission`) stays non-destructive and does not
  automatically SATISFY or RELEASE its linked Obligations — their `status` is never touched. They
  remain historically unresolved and remain visible/manageable in the Intent/Obligations management
  surface (`getUnresolvedObligations`, `IntentScreen`'s UNRESOLVED view, unchanged).
- However, an OPEN or WAITING Obligation whose linked Mission is `ARCHIVED` is **not currently
  attention-eligible**: it must not participate in TODAY commitment/attention, AdvisoryNotes, or any
  future current-intelligence consumer while its parent Mission stays archived. A standalone
  Obligation (no `missionId`) is never affected by any Mission's lifecycle. An Obligation whose
  `missionId` cannot be resolved to a live Mission (an unresolved/invalid reference) is treated the
  same as archived — conservatively excluded, never a confident current-attention signal merely
  because its own `status` is `OPEN`.
- This is a pure read-time projection (`engine/obligationEligibility.ts`'s
  `isObligationCurrentlyEligible`/`filterCurrentlyEligibleObligations`, consumed via
  `application/intentQueries.ts`'s `getCurrentlyEligibleUnresolvedObligations`) — no schema change,
  no mutation, no migration of existing records. `getUnresolvedObligations` itself is unchanged and
  keeps its literal OPEN/WAITING meaning for management purposes.
- Write-side companion invariant: `createObligation` and `modifyObligation` reject creating or newly
  linking an Obligation to an already-`ARCHIVED` Mission (`MISSION_ARCHIVED` error). Existing
  historical links predating this rule are untouched and remain valid/readable — the check only runs
  when a caller supplies a new `missionId`.
- Deferred, not implemented now: an explicit disposition flow at archive time (retain / move / satisfy
  / release each unresolved child) — a future UX enhancement if real use proves it valuable, not
  required by this Drop.

## Intent & Commitment — TODAY headline completion

Locked 2026-08-23 (TODAY Headline Commitment Completion), owner decision. This supersedes Drop 02's
presentation ruling that the expanded TODAY commitment is entirely read-only, but only for one
canonical operation:

- The collapsed headline commitment is unchanged. Its expanded detail offers `SATISFY COMMITMENT`,
  which uses the exact displayed Obligation's ID and the existing `satisfyObligation` command.
- Satisfaction means the Obligation was fulfilled and remains distinct from `RELEASE`. TODAY does
  not expose release, waiting, editing, re-linking, or reopening.
- Because satisfaction currently has no reopen operation, mutation requires an explicit inline
  confirmation. Cancellation never mutates.
- Successful satisfaction refreshes the existing eligible-obligation query and lets the existing
  deterministic relevance ordering select any next headline. It does not promote an Obligation
  manually or change Recommendation/DecisionTrace or Attention policy.
- Archived-Mission and invalid-parent Obligations remain excluded by the current-attention
  eligibility rule above; this completion action does not weaken Mission lifecycle semantics.

## Intent & Commitment — Recurring Obligations (INTENT-002)

**Reversed 2026-09-15, direct owner ruling.** Drop 01 (2026-08-22) had explicitly locked "do
not implement a custom recurrence engine," "do not introduce RRULE/rrule.js" — `RecurrenceRule`
existed only as a dormant, unused placeholder shape. Separately, `docs/agent/CAPABILITY_MAP.md`
had pre-approved rrule.js as the standard for exactly this, once recurrence was ever actually
wanted. The genuine conflict between the two was surfaced to the owner directly rather than
silently resolved either way (per CLAUDE.md's authority-order doctrine); the owner chose
rrule.js. Drop 01's original restriction is kept in `src/domain/intent/types.ts`'s own doc
comment for history, not deleted.

- **Recurrence is created and edited from the Obligation form** in `IntentScreen.tsx`: Does
  not repeat / Daily / Weekly (with weekday selection) / Monthly, plus an interval ("every N").
  Stored as a full RFC 5545 `DTSTART:...\nRRULE:...` string, always produced by
  `engine/recurrence.ts`'s `buildRecurrenceRule` — never hand-formatted, never accepted as
  free-form text from the operator.
- **Satisfying a recurring Obligation materializes its next occurrence as a new Obligation** —
  same title/description/mission/recurrence, due on the next computed date. The satisfied
  instance is never reopened (Drop 01's "no reopen action" is unchanged); this also applies
  automatically to TODAY's own `SATISFY COMMITMENT` action above, since both paths call the
  same `satisfyObligation` command — no separate wiring was needed or added there.
- **Releasing a recurring Obligation does not continue the schedule.** "No longer required" is
  read as stopping the standing commitment, not skipping one instance — only `satisfyObligation`
  continues it.
- **Still no calendar/agenda view of upcoming occurrences**, and no RFC 5545 features beyond
  DAILY/WEEKLY(+BYDAY)/MONTHLY are exposed in the picker — this Drop is the create/edit/execute
  mechanism only.

## Intent & Commitment — Obligations enter Engine recommendation arbitration (INTENT-ARBITRATION-001)

Locked 2026-09-15, direct owner ruling via two explicit questions (rank, then eligible tiers) —
Obligations previously had zero influence on `evaluate.ts`'s own recommendation, only on
TODAY's separate ATTENTION budget.

- **New `OBLIGATION_DUE` recommendation kind, ranked bottom-of-stack** — above only
  `NO_ACTION_REQUIRED`, below STABILIZE/POST_SHIFT_TRANSITION/RECOVER/EXECUTE_PLANNED_WORK. The
  owner explicitly rejected the alternative of ranking it between POST_SHIFT_TRANSITION and
  RECOVER.
- **Eligible only for `OVERDUE`/`DUE_TODAY` obligations** — `DUE_SOON`/`PLANNED_TODAY` remain
  advisory-only via the pre-existing TODAY ATTENTION budget, unchanged.
- **Engine purity preserved.** `evaluate.ts` itself imports nothing from
  `engine/obligationRelevance.ts` — `application/commands.ts` computes one boolean
  (`hasEligibleObligationDueOrOverdue`) via `hasObligationRequiringArbitration` and passes only
  that into `evaluate()`, the same pattern as `hasPlannedWork`/`hasUnresolvedPostShift`.
- Known, accepted overlap: an `OVERDUE`/`DUE_TODAY` obligation can show both as the dominant
  `OBLIGATION_DUE` recommendation and as a separate `COMMITMENT_DUE` attention chip — same
  treatment `POST_SHIFT_TRANSITION` already has with its own underlying fact, not a new
  inconsistency.

## Backup / restore / archival

- **Replace-only restore, preview-before-write, always.** Nothing is
  ever written until the user has seen a preview (row counts, dates,
  format) and explicitly confirmed. No merge-with-existing-data path
  exists or is planned.
- Two backup formats are supported for **reading**, but only one is ever
  **written** going forward — see
  [README.md — Versions & lineage](../README.md#versions--lineage) for
  why a second, historical format exists at all.
- **Backup reminder is a passive in-app banner** (days-since-last-export,
  surfaced at 7+ days), never a push notification — BEYOND has no
  backend, and a push notification would require one, contradicting the
  local-first doctrine.
- **Archival is via the OS share sheet**, handed the same export file
  Gavin already has — not an in-app Google Drive integration. In-app
  Drive/OAuth was explicitly considered and **rejected**: archived data
  stays fully on-device until the user themselves chooses where to send
  the share-sheet output.

## Accessibility

- **16px is the app-wide minimum font size**, full stop — no card
  metadata, label, eyebrow, or button text may render smaller. This
  doubles as the iOS Safari input-focus auto-zoom threshold (text under
  16px in a focused input causes Safari to zoom the viewport), so it's
  both a legibility and an anti-jank decision. Audited via live
  `getComputedStyle` sweep, not just source inspection, since Vitest
  alone can't verify rendered pixel sizes. 2026-08-20.
  **Amended 2026-11-14 (Gavin, VISUAL-FOUNDATION-002):**
  - **16 px or larger:** sentences, buttons and inputs, which covers the input-zoom reason above.
  - **May be smaller:** short mono-capital labels, source tags and chart ticks, never under 10 px. This is the BODY
    dashboard's look.
  - **BODY brought up (VISUAL-FOUNDATION-003, Gavin's go):** BODY's dashboard captions, units, quick adds, chips,
    links, LOG, meters and stage key are now 16 px. BodyDash001 asserts the rule.

## Visual system — red budget

**Bounded exception, 2026-10-18 (COMMAND-CENTER-001):** the red sky behind the TODAY mode header;
see that entry above.

- **Primary CTA color, reversed (locked 2026-09-03, direct owner ruling, LAUNCH-VISION-001).**
  VISUAL-001 (Hybrid Foundation) had made `.btn-primary`'s default fill neutral (near-white on
  near-black) specifically so red stayed reserved for recommendation/active/earned/warning/
  critical/selection — never merely "the main button." That rule is now overturned:
  `.btn-primary`'s default fill is red again (`--action-primary-bg: var(--accent)`,
  `--action-primary-text: var(--text-1)` in [tokens.css](../src/ui/styles/tokens.css)), following
  a direct owner decision made while comparing the BEYOND Launch Vision prototype's "Terry's
  Suit" direction (`prototype/launch-vision/`) against the running app.
- **Scoped narrowly — not a general loosening of red-scarcity doctrine.** This changes
  `.btn-primary`'s fill only. `.btn-danger`'s distinct `--danger` fill, `.command-surface`'s red
  edge/chamfer treatment, `.capacity-dot--red`, and every other existing red usage are unchanged.
  `OPERATOR_INTERFACE_DOCTRINE.md`'s "red authority must be earned; significance earns intensity"
  still governs every red usage this decision doesn't touch — red is simply no longer scarce
  specifically at the primary-action layer, where it is now the default rather than an exception.
- **BODY carve-out (locked 2026-09-03, direct owner ruling, LAUNCH-VISION-002).** Running the
  real app surfaced a genuine second-order consequence the reversal above didn't anticipate: BODY
  renders one primary log action per tracker (WATER/SLEEP/BODYWEIGHT/PROTEIN, plus meal logging)
  on a single long-scrolling screen, so an app-wide red `.btn-primary` showed up several times at
  once there — unlike TODAY/TRAIN, which only ever surface one dominant action at a time. Rather
  than invent a new "pick one tracker to stay red" rule — which would manufacture a hierarchy
  among the four peer trackers that BODY's own STATUS instrument-cluster doctrine (below, and
  [global.css](../src/ui/styles/global.css)'s own `.instrument-cluster` comment: "BODY's red
  budget is deliberately lower than TODAY/TRAIN's — no red accent at all") already forbids — BODY's
  `.btn-primary` reverts to the neutral fill (`.body-field .btn-primary` in global.css, reusing
  `--text-1`/`--bg`), consistent with that same pre-existing, lower-red-budget identity. TODAY,
  TRAIN, and MORE are unaffected and keep the red default above. The quiet/successful "No action
  needed" state on TODAY was considered for a similar carve-out and explicitly rejected by direct
  owner ruling — it stays red, no per-state exception beyond the BODY-wide one here.
  **Superseded 2026-09-30 (ROADMAP-1.0-001):** "No action needed" becomes neutral, not red —
  see "ROADMAP 1.0 rulings" above.
- The broader "Terry's Suit" direction this reversal is drawn from (chamfered/angular surface
  geometry beyond the existing single-surface `--chamfer` primitive, ambient motion, an
  abstract glyph family) remains prototype-only pending its own separate, explicitly
  authorized objective(s). Typography is no longer in that deferred set — see "Visual system —
  typography" below (TYPOGRAPHY-001). One narrow slice of motion is also now authorized — see
  "Visual system — motion" below (MOTION-001) — but that Drop only reshaped the timing curve
  of transitions/animations that already existed; it did not add, and does not authorize, any
  new ambient/decorative motion. "Ambient motion" as a category stays deferred.
  **Partially reversed 2026-09-15, direct owner ruling, LAUNCH-VISION-003** — four specific,
  named elements are now authorized (below); everything else in this deferred set (an abstract
  glyph family, and any chamfer/motion/bloom beyond the four named elements) stays
  prototype-only.
- **Four elements authorized (locked 2026-09-15, direct owner ruling, LAUNCH-VISION-003).**
  Chamfered plating extends beyond `.command-surface` alone to two more filled, bordered
  surfaces where the production DOM genuinely supports it without changing an established
  identity: `.instrument-cluster` and `.card--warning` (the RED-tier override confirm panel —
  the real analog of the prototype's `.confirm-panel`). A third prototype-listed target,
  `.equipment-row`, was deliberately excluded — it has no background/border by design (a
  different silhouette entirely, not a card with styling removed — see its own doc comment in
  [global.css](../src/ui/styles/global.css)), so a corner cut there would be invisible at best
  and would clip real content at worst; adding a background/padding to make it visible would
  itself be new geometry beyond the four authorized elements, not truthful adaptation of them.
  An ambient red bloom now surrounds `.command-surface` (the one dominant/earned surface, not
  an app-shell-wide glow — the prototype's "device frame" has no real production equivalent);
  since BODY never renders `.command-surface`, its lower red budget holds without a separate
  carve-out. TODAY's START DAY fires a one-time power-on sweep (`.today-field--boot`), never
  replayed within the same day. `ConfirmBanner.tsx`'s shared root (BODY's water/sleep/
  bodyweight/protein/meal confirmations, TODAY's capture-undo and check-in confirmations) gets
  a one-time confirmation pulse on mount; TRAIN's own pre-existing per-set flash (`.set-earned`,
  VISUAL-001) already serves the identical purpose for set logging and is left untouched rather
  than duplicated. All four are pure presentation — no command/query/engine/domain change.
- **Chamfered plates have square corners (locked 2026-09-30, direct owner ruling).** On
  `.card--warning` and `.instrument-cluster`, the three corners without the chamfer are square
  (`border-radius: 0`) instead of inheriting the 4px `--radius` rounding. `.command-surface`
  already had square corners. So each chamfered surface now has exactly one diagonal cut, and
  its other three corners are square. Ordinary `.card`s without a chamfer keep `--radius`.
- **Removed 2026-10-27 (direct owner ruling: "Those are left over from an idea I wanted to see. It
  did not work out and those screens can be removed or hidden").** The DEPTH-001 reveal below no
  longer exists; WHY/diagnostic disclosures open inline only. Kept as history.
- **"Exposed Machinery" reveal (locked 2026-09-16, direct owner ruling over four rendered
  mockup passes, DEPTH-001).** A narrow, explicit authorization beyond this section's own
  "ambient motion stays deferred" framing above — obtained through its own independent review
  process the next day, not an automatic extension of LAUNCH-VISION-003's four named elements.
  Opening any of TODAY's "How BEYOND decided," TRAIN's "Why this suggestion"/"Exercise detail,"
  or MORE's "Diagnostic detail" now also shows a full-viewport, purely decorative, `aria-hidden`
  PCB-style circuit-trace network (flat, unglowing red, matched directly to real circuit-board
  photography — an SVG blur/glow filter was tried and explicitly rejected) behind the still-
  legible disclosed content. Reached over four passes: thin hairline traces confined to the
  panel (rejected as "not dramatic enough"); full-screen solid shattered plates matching a
  Batman Beyond character render (rejected — wrong reference entirely, real PCB photos supplied
  instead); a glowing converging trace network (right direction, but faded toward the edges);
  finally flat, uniformly-bright, unglowing traces matched to the supplied photograph —
  "Perfect. Ship it man." See `docs/agent/drops/DEPTH-001.md` for the full history.
  `prefers-reduced-motion: reduce` fully suppresses it (never mounts, not just hidden). Does not
  extend to BODY (see "BODY" above) and deliberately does not include a whole-screen shake that
  an earlier reviewed pass had — kept only the reveal itself and a contained brightness-pulse
  flash, consistent with this app's own existing "motion explains a state change, never
  decorates" doctrine (see "Visual system — motion" below, MOTION-001).
  **Narrowed 2026-09-30, direct owner ruling:** MORE's "Diagnostic detail" no longer triggers
  the reveal. SYSTEM's diagnostics are plain technical readouts, so they expand inline only
  (`WhyDisclosure reveal={false}`). TODAY's "How BEYOND decided" and TRAIN's "Why this
  suggestion"/"Exercise detail" keep the reveal unchanged.

## Visual system — typography

- **Display font, swapped (locked 2026-09-10, direct owner ruling, TYPOGRAPHY-001).**
  `--font-display` (headlines: `.title`, `.command-title`, `.recommendation-title`, and every
  other consumer of the token in [global.css](../src/ui/styles/global.css)) changes from Space
  Grotesk to Big Shoulders Display, matching the BEYOND Launch Vision prototype's "Terry's Suit"
  direction. Same self-hosted-via-`@fontsource` pattern and the same weights (600/700) as before
  — see [fonts.ts](../src/ui/styles/fonts.ts) — only the family named changed.
- **Scoped narrowly.** `--font-body` (IBM Plex Sans) and `--font-mono` (IBM Plex Mono) are
  unchanged. Font sizes, per-element weights, and letter-spacing are unchanged — this is a
  typeface swap, not a type-scale redesign.

## Visual system — motion

- **Easing curve, swapped (locked 2026-09-10, direct owner ruling, MOTION-001).**
  `--motion-easing` changes from the generic `ease-out` to `cubic-bezier(.2, .8, .2, 1)`,
  matching the BEYOND Launch Vision prototype's "Terry's Suit" direction. All 11 existing
  `var(--motion-easing)` consumers in [global.css](../src/ui/styles/global.css) inherit the new
  curve automatically — no per-component change.
- **Scoped narrowly.** `--motion-fast` (150ms) and `--motion-base` (220ms) are unchanged — both
  already sit inside the Product Experience Sprint P2's documented 100-250ms target range and
  are already close to the prototype's own numbers. Only the curve shape changed, not the
  durations, and no new animation/transition was added.

## System identity — EMBLEM vs. GLYPHS split

Locked 2026-08-31 (SHELL-001, direct owner ruling), correcting SHELL-001's original contract
framing, which had claimed the universal/core diamond motif was itself "BEYOND's one stable
system-identity glyph."

- **The universal/core diamond is retired as BEYOND system identity.** It is not, and is not
  meant to become, the machine's own signature mark.
- **EMBLEM = THE MACHINE.** A single dedicated machine-identity mark is BEYOND's system
  identity, distinct from GLYPHS below.
- **The emblem exists, silhouette and color replaced once already (locked 2026-09-13/14, direct
  owner ruling, EMBLEM-002 — supersedes EMBLEM-001's geometry/color, not the EMBLEM/GLYPHS split
  itself).** A bat-form primary mark, `#EA131C` on `#000000` — silhouette, proportions, and color
  are owner design authority. EMBLEM-001's original mark (`#D6202B`) didn't read well at real
  device size and was replaced after the owner viewed it live on a phone home screen; the
  replacement was traced from an owner-supplied reference image (no vector source existed) and
  independently verified maskable-safe before shipping. Source SVGs (master/foreground/folded/
  micro) live in `docs/brand/beyond-mark/`, per that directory's own README: update the master
  geometry there first, then regenerate derivatives — never redraw from concept imagery. Wired in
  as the app icon / home-screen mark (`public/icons/icon-*.png`, `index.html`'s favicon and
  `apple-touch-icon` links) only; it is not used anywhere inside the running app's own UI —
  except the boot screen, where the icon file is shown as-is (owner ruling 2026-10-05, BOOT-001).
  **Amended 2026-10-28 (SUIT-ALIVE-001):** a separate in-app red bat mark is allowed in the header,
  the cave and the cold start; this emblem stays the app icon, unchanged.
- **Emblem color is independent of the in-app UI's red.** `#EA131C` is the emblem's own locked
  brand color — it does not change, and was not derived from, `--accent`/`--red-b` in
  [tokens.css](../src/ui/styles/tokens.css). Unifying the two is a separate, larger decision
  nobody has made; don't infer it from this entry.
- **Maskable-safe as of EMBLEM-002.** Unlike EMBLEM-001's geometry (wingtips ~20% past the safe
  radius), EMBLEM-002's silhouette was sized to fit the standard maskable safe zone from the
  start (farthest vertex ~395.5 of a safe 409.6, in the 0–1024 viewBox, with margin). The
  manifest's icon entries now declare `purpose: "any maskable"` accordingly. See
  `docs/brand/beyond-mark/README.txt`'s EMBLEM-002 note for the numbers.
- **GLYPHS = THE INSTRUMENTS.** TODAY/TRAIN/BODY/COMMAND's (MORE before COMMAND-CENTER-001) existing locked pilot icon family
  ([Icon.tsx](../src/ui/icons/Icon.tsx)) remains the existing locked destination/instrument
  glyph set — unchanged geometry, unrelated to machine identity.

## Explicitly out of scope (do not build without direct sign-off)

- BATCAVE
- Trend charts — **except** bodyweight trends/milestones/goal date, and trends on Review and the
  weekly check-in, allowed 2026-09-30 (see "ROADMAP 1.0 rulings" above)
- Any AI / learning layer over workout data — **except** the read-only findings (deterministic
  counts with an abstain floor, shown in Weekly, never fed to the Engine), approved by the owner
  2026-10-03 (see "As built: read-only findings" above)

These need Gavin's direct input and, for the learning layer, real
workout data volume that doesn't exist yet. A future session should not
infer scope for these from adjacent code.


## Daily preparation — PREP-001 (2026-10-26)

Owner approved the focused first Prepared for Real Life step: food/snacks and bottle preparation
inside TODAY’s existing logging area, contextual before work and manually available otherwise.
Preparation confirmations are separate from food eaten/water consumed; practical frozen/other
arrangements and not-needed choices are valid. No scores, overdue/catch-up tasks, notification
pressure or competing Engine advice. Facts persist locally for the current lived day, with
change/undo and inspectable history; new days start unconfirmed. Spending and automated
recommendations remain outside PREP-001. Implementation/review bounds: `agent/PREP-001.md`.

## Confirmed personal memory — MEMORY-001 (2026-10-27)

Gavin authorizes operator-authored prep-food, bottle, other preparation and recovery facts with
source/creation/last-confirmed timestamps and active/irrelevant lifecycle. Additive append-only
events reuse the existing store and backup path; corrections, re-confirmation and explicit restore
remain inspectable. Active facts surface only in the matching PREP/recovery context, in the
operator's own words, with an inspect/fix route. No inference, confidence/score, AI/cloud,
notifications, auto logging, obligations or Engine/recommendation influence. Other domains wait
for later scope. Bounds and event/command acceptance: `agent/MEMORY-001.md`.

## Rotation intelligence — ROTATION-002 (2026-10-27)

Owner approved ("Go A + B") sleep timing per lived day and run-position patterns in Whole
Picture's Rotation tab, plus two readings: multi-day "unusual for you" against the operator's own
range on TODAY's existing Garmin tiles, and the next predicted window of days off. This extends the
2026-10-03 read-only findings exception to Review's Rotation tab: deterministic counts with an
abstain floor and sample sizes, never Engine input, never a cause. Readings stay silent when
nothing is unusual. Spending/finances are tracked outside BEYOND (owner, 2026-10-27); do not
propose them as a BEYOND campaign stage. Bounds: `agent/ROTATION-002.md`.

## Sleep in the Engine — SLEEP-ENGINE-001 (2026-10-27)

Owner approved ("approve option 1") the first sleep input to the Engine: under a GREEN check-in
with planned work, two most recent main sleeps both below the operator's own usual range suggest
the reduced session. Same recommendation kind, priority and command; the locked capacity rule and
rule order are unchanged; STANDARD stays the operator's choice. "Why this?" names the nights and
the range, and its closing line now says sleep can only change the session size. This supersedes
the DELTA-002 slice 1 statement that the Engine never considers sleep. Bounds:
`agent/SLEEP-ENGINE-001.md`.

## SUIT-002 — commit feedback and short evidence copy (2026-10-27)

Owner: Gavin's direct BEYOND // SUIT brief. Existing SUIT-001 stealth/signals remain intact.
Reuse a single native, best-effort semantic feedback path: light for ordinary saved records,
medium for a saved check-in/set, heavy for void/destruction/closure. A hold threshold means
armed, never saved; only the successful write earns completion. Inspection and navigation
stay mute. Use a 120ms neutral confirmation pulse, no new red or idle motion. Reduced-motion
suppresses tactile and decorative feedback; plain confirmation and all functions remain.
No sound in this slice. Native support and physical strength cannot be guaranteed by web code.
Keep next-window detail optional and flip record labels plain; preserve provenance, sample
floors, uncertainty and trace-only Why this? MEMORY-001 #303 supplies confirmed prep/recovery
memory; do not introduce a parallel store or inference. Engine, primary navigation, and data
contracts are outside this presentation slice. Every merge remains Gavin's.

SUIT-002 clarification: opening a historical record/correction form is inspection, so it uses
one ordinary tap without haptics. Hold-to-fill remains on the actual charged commit; correction
preview, historical/day guards and append-only deletion semantics remain intact. Recorded-day lists retain their readable record controls without a navigation hold.

## SUIT-ALIVE-001 — the red bat mark inside the app (owner ruling, 2026-10-28)

Gavin, 2026-10-28: "If we can add a good red bat logo or symbol I'm fine with it", then, having
seen it in the Suit & Cave prototype, "I'm good with the symbol. I kind of like it." Brief:
[`agent/SUIT-ALIVE.md`](agent/SUIT-ALIVE.md).

- **Allowed:** the original angular red bat mark from `prototype/suit-alive/index.html` (the `#bat`
  symbol, `#D0141B` on black) may appear inside the running app in three places only: the header
  emblem, the cave's heading and the cold start. It is BEYOND's own drawing, not a copy of any
  published emblem, and it carries no character name, catchphrase or sound.
- **Amends** COMMAND-CENTER-001's "no … logo" (names, catchphrases and sound stay excluded) and the
  EMBLEM entry's "not used anywhere inside the running app's own UI" for those three places.
- **Unchanged:** EMBLEM-002 stays the app icon and home-screen mark, its geometry and `#EA131C`
  locked; the in-app mark does not replace it. The header emblem keeps its SUIT-001 jobs (tap goes
  to TODAY, long-press toggles stealth) and its accessible name. Red stays reserved as before; the
  mark is identity, not a signal, and never pulses or animates under reduced motion.
- **Open for S1 (owner choice when S1 is built):** draw the in-app mark from the prototype's geometry
  (what Gavin approved), or from the EMBLEM-002 master so the app has one bat. Either way the geometry
  gets one source file under `docs/brand/`, and nothing is redrawn from concept imagery.
- This ruling records permission only. Building it is SUIT-ALIVE S1, which needs its own approval.
- **S1 resolved 2026-10-28:** Gavin chose the prototype's geometry ("go S1 with the prototype bat").
  Its one source is `docs/brand/suit-mark/suit-mark.svg`; `ui/components/BatMark.tsx` draws it, and
  a test keeps the two identical. Stealth keeps its own discreet glyph.

## SUIT-ALIVE-002 — comms line and the cave's Tonight (owner approval, 2026-10-28)

Gavin, 2026-10-28: "go S3", approving the build plan's S3: "the comms line on TODAY in the mentor's
voice, and the cave's Tonight tab". Protected: it changes how recommendation authority is presented.
Brief: [`agent/SUIT-ALIVE.md`](agent/SUIT-ALIVE.md#s3--comms-and-tonight).

- **Comms line on TODAY:** one line closing the mode hero. It is not a phase row, so
  `MAX_PHASE_ROWS` is unchanged. It reports how today's readings sit against your own usual range:
  the two furthest outside it, that everything sits inside it, or that the usual range is still
  being learned. It never states or restates the call, which stays on the NEXT card, and it never
  asks for anything. Amber marks a line with an off-normal reading; red is not used. Tapping it
  opens the cave on TONIGHT.
- **The cave's TONIGHT view** has three parts:
  - **The call**, exactly as the Engine made it, with your recorded answer and its plain reasoning
    read from its own trace, as "See the reasoning" shows it.
  - **Furthest from your normal:** complete readings outside your usual range (S2's
    personal-baselines rule), ordered by how far outside, in widths of that range. This order is
    never shown as a number and never combined into one. The readings are today's last main sleep,
    today's check-in energy, and the last finished lived day's protein and water. Today's running
    totals are not judged.
  - **Overdue:** commitments past their due date.
- **Unchanged:** the Engine, recommendation priority, accept and decline, TODAY's rows and
  their order, and every stored record. Nothing new is stored.

## SUIT-ALIVE-003 — the route (owner approval, 2026-10-28)

Gavin, 2026-10-28: "go S4", approving the build plan's S4: "Next three waypoints on the suit, full
route in the cave, from schedule, NEXT, PREP and your usual sleep. Callouts as waypoints pass,
in-app only." Protected: it changes TODAY's primary layout. Brief:
[`agent/SUIT-ALIVE.md`](agent/SUIT-ALIVE.md#s4--the-route).

- **The route** is the lived day's points, 16:30 to 16:30. It is derived on read; nothing is stored.
  - **Fixed points:** the scheduled shift start and end, and the rollover.
  - **Usual points:** your sleep start and wake time. Each is the median of your own Garmin-timed
    days of the same kind, shown only with at least 3 of them. They are always marked "usual" and
    said to be "not an order".
  - **Food and bottle preparation** rides on the shift point.
  - **Marking work ended** passes the shift's end.
  - **A work day without a scheduled shift** says so instead of guessing times.
- **TODAY:** ROUTE shows the next three points, with the time to the first, once one of them is more
  than the rollover. It sits in the mode hero's closing band, above COMMS. It is not a phase row, so
  `MAX_PHASE_ROWS` is unchanged. Tapping it opens the cave on ROUTE.
- **Callouts** are in-app only. For half an hour after a point passes, the comms line says it, for
  example "On shift. Bottle not confirmed." No notification, alarm, sound or schedule is created.
- **The cave** gains ROUTE between TONIGHT and VITALS: the whole day, with passed, next, fixed and
  usual marked.
- **Not built:**
  - **A break time.** It needs a new schedule field, which is a schema change, so it waits for its
    own ruling.
  - **"Last coffee."** BEYOND records no caffeine.
    **Amended (Gavin, 2026-11-11, CIRCADIAN-SPIKE-001 "Approved"):** ROUTE may show a cited caffeine *cutoff
    time*, derived from the saved schedule and your usual sleep start. Caffeine is still never recorded. The cutoff
    stays out of TODAY's next three points unless Gavin separately approves.
    **Amended (Gavin, 2026-11-25, GRAYSON-CAFFEINE-LOG-001 "Yes", built 2027-01-01):** caffeine he logs is recorded
    (LOG › CAFFEINE ›, or LOG A DRINK on ROUTE's caffeine card), one drink name and a time, no amounts. Nothing reads
    it to advise him: not the Engine, the sleep plan, the cut-off, the energy curve or any pattern. ROUTE's card lists
    the night's drinks and says "after your HH:MM cut-off" as a fact against his own setting. Delta may answer what he
    logged when he asks, and never links it to anything.
- **Unchanged:** the Engine, recommendations, TODAY's rows and their order, and every stored record.

## SUIT-ALIVE-004 — pace and the dark cockpit (owner approval, 2026-10-28)

Gavin, 2026-10-28: "go S5", approving the build plan's S5: "'By now' pace for water and protein, and
in-range vitals dimmed." Protected: it changes how TODAY's primary readings look. Brief:
[`agent/SUIT-ALIVE.md`](agent/SUIT-ALIVE.md#s5--pace-and-the-dark-cockpit).

- **Pace:** today's protein and water are judged against what you had logged by this point of your
  past lived days of the same kind. It uses the last 28 such days, at least 10, and the middle half,
  which is the personal-baselines rule. Each log counts when it was recorded, at its corrected
  amount. A day with no logs is missing, not zero. It is never judged against a full day.
  Amends SUIT-ALIVE-002's "today's running totals are not judged": once pace has a range, TONIGHT
  and the comms line judge them by pace. Until then they use the last full day.
- **Dark cockpit on TODAY's numbers:**
  - **Dims:** a reading inside your normal, in plain text colour that keeps AA contrast. That covers
    protein and water on or ahead of pace, and the Garmin sleep, steps and resting tiles inside their
    usual range.
  - **Stays lit, with amber words:** protein or water behind pace, which reads "BEHIND PACE".
  - **Unchanged:** readings with no normal yet, and weight.
  - Ahead of pace is not off-normal, because the day isn't over.
- **The cave:** VITALS shows pace for protein and water ("Behind your usual pace: usually 20 oz by
  now.").
- **Unchanged:** the Engine, recommendations, targets, and TODAY's rows and their order. Nothing is
  stored. Red is not used.

## SUIT-ALIVE-005 — preflight and after-action (owner approval, 2026-10-28)

Gavin, 2026-10-28: "go S6 and make it bigger more more impressive and badass", approving the build
plan's S6: the pre-shift checklist from PREP, memory and the handoff, auto-ticked by logs; and the
after-action report built on LOOP-002's handoff, using the route as "planned". Brief:
[`agent/SUIT-ALIVE.md`](agent/SUIT-ALIVE.md#s6--preflight-and-after-action).

- **PREFLIGHT, the cave's BRIEF view:** a T-minus clock to the shift and a poll of each system.
  - **The systems:** sleep, check-in, fuel (a meal before the shift), hydration, food and bottle
    packing, and last shift's handoff note.
  - **States:**
    - GO: earned from a record you made.
    - HOLD: open.
    - LATE: still open after the shift starts.
    - ADVISORY: a reading outside your own normal, such as sleep under your usual or behind pace.
      It never blocks anything.
  - **The verdict line** names what's open: "Hold: fuel and pack · bottle." It is never a count or a
    score. "All systems go." shows only when nothing is open.
  - **Inline actions:** packing (READY, NOT NEEDED) and the note (READ IT, GOT IT) can be closed
    there, through their existing commands: preparation, and the handoff marked read.
  - **Intel:** how last shift felt, the plan you left, and your preparation notes from MEMORY-001.
  - The poll stamps in turn once. Under reduced motion it shows at once.
- **AFTER-ACTION:** planned beside actual, once the shift is done or work is marked ended.
  - **Rows:** shift, meal before, meals on shift, water, protein, sleep and debrief.
  - **"Planned"** is the schedule, your usual pace by the shift's end, and your usual sleep. These are
    never orders.
  - **Verdicts:** "on plan" or "off plan" in words, amber for off. No score.
- **TODAY:** for the 3 hours before a shift and the 3 hours after it, the hero's route line becomes
  PREFLIGHT or DEBRIEF, with the verdict, and opens BRIEF. The hero does not grow, and it is not a
  phase row.
- **Unchanged:** the Engine, recommendations, schema, events, and TODAY's rows and their order.

## SUIT-ALIVE-006 — the cave's File (owner approval, 2026-10-28)

Gavin, 2026-10-28: "go S7", approving the build plan's S7: the case file, calibration with FIRM /
BUILDING / THIN, and the whole-run table. These are read-only and shared with Codex's Personal
Understanding, so there is one knowledge view, not two. Brief:
[`agent/SUIT-ALIVE.md`](agent/SUIT-ALIVE.md#s7--the-cave-file).

- **One knowledge view:** FILE reads PERSONAL-UNDERSTANDING-001's query for run positions and
  written lessons, and links to it ("OPEN PERSONAL UNDERSTANDING", in REVIEW) for depth. Personal
  Understanding is unchanged.
- **Case file:** findings, each shown only once its own floor is met (3 runs or timed days, as
  ROTATION-002 sets):
  - the weakest place in a work run, for sleep and for energy;
  - the day off you train most;
  - when you fall asleep after a run;
  - your latest experiment lesson;
  - your latest written lesson.

  These are patterns, never causes or predictions.
- **Calibration:** every usual range BEYOND judges with, by kind of day: sleep, energy, protein and
  its pace, water and its pace, usual sleep and wake timing, and run positions. Each is rated THIN
  (under its floor, so BEYOND says it's still learning), BUILDING (at the floor) or FIRM (twice the
  floor), in words. It also lists what BEYOND does not know: caffeine and light exposure. This is a
  presentation rule, not a score. **Corrected 2026-10-28:** sleep stages were wrongly listed as not
  known. Garmin's stages are imported and shown in TODAY's sleep sheet; they are not yet judged
  against your usual.
- **Whole run:** shift 1… and day off 1…, with sleep, energy, how often you trained, and runs on
  file. Averages need 3 measured days; below that, the count is shown in brackets.
- **Unchanged:** the Engine, recommendations, schema, events and TODAY. Nothing is stored.

## SUIT-ALIVE-007 — suit systems, vision and the cave's Log (owner rulings, 2026-10-28)

Gavin, 2026-10-28, answering the S8 rulings: "1. Night vision is fine to be automatic. 2. I will turn
it on when I'm ready" (cloak). Brief: [`agent/SUIT-ALIVE.md`](agent/SUIT-ALIVE.md#s8--suit-systems-vision-and-the-log).

- **Vision is presentation only.** It uses token overrides, so every function stays and AA contrast
  holds.
  - NIGHT: a dim, warm palette. Text-1 is about 12:1 against black, and the deepest text is about
    5.6:1.
  - THERMAL: off-normal readings glow amber; what's inside your normal stays dark.
  - NORMAL.
  - **AUTO** is the default. It turns NIGHT on by itself from midnight while the screen is ON SHIFT,
    and returns to normal after.
  - The choice stays on this phone, like stealth. It is not an event and not in backups.
  - The optional red night-vision palette was not taken: red keeps its one job.
- **Cloak is never automatic.** CLOAK in SYSTEMS → SUIT SYSTEMS enters the existing stealth (SUIT-001)
  only when pressed, beside the long-press on the bat. There is no default-on late in a shift.
- **The cave's LOG.**
  - COMMS shows what the cave said today: each recommendation as issued and each route callout when
    its point passed. It is rebuilt from records at each moment, so nothing new is stored.
  - RECORDER shows today's events as recorded: who did what, and when.
  - Both read newest first.
- **The cave** now has six views, set in two rows: TONIGHT, ROUTE, BRIEF, VITALS, FILE and LOG.
- **Unchanged:** the Engine, recommendations, schema, events, and TODAY's rows and layout.

## CAVE-DATA-001 — the cave is DATA (owner choice, 2026-10-28)

Gavin chose option A, "DATA becomes the cave", over a cave card on DATA (B) or a shortcut (C). DELTA
is to live in it. Brief: [`agent/CAVE-DATA.md`](agent/CAVE-DATA.md). **Amends NAV-001's DATA line:**
DATA is the cave. Its first view, NUMBERS, keeps everything NAV-001 put on DATA. Built in slices
D1–D5, each for Gavin's merge. The tab keeps its name.

- **D1:**
  - **One cave, in DATA.** TODAY's comms, route and brief bands and SYSTEMS's readings open DATA's
    cave on the view they name, and focus lands on that view's tab. SYSTEMS keeps its readings, CLOAK
    and vision, and no longer holds a second cave.
  - **Unchanged:** DATA still opens on NUMBERS, and retapping DATA returns to it. Every DATA path,
    sheet and history is unchanged.
  - **Not changed:** the Engine, schema, events, TODAY, and stored records.
- **D2 (Gavin, 2026-10-28: "D2 next"):**
  - **VITALS carries each reading's own page.** SLEEP shows the Day / Week / Month / Year sleep page,
    which is the same component as TODAY's sleep sheet, with stages on a day. PROTEIN and WATER show
    their 7 / 28 / 90-day page, the same explorer as DATA's progress, locked to that measure. FULL
    HISTORY still opens the full progress page with sources.
  - **Default view held, pending Gavin.** The plan was for DATA to open on TONIGHT. Doing so breaks
    NAV-001's locked two-tap paths: 42 path and round-trip tests in 10 files cover weight, Whole
    Picture, Your Rotation, Health History, sleep's week and the shortcut returns, and each would
    need a tap through NUMBERS. That conflicts with a locked decision, so DATA keeps opening on NUMBERS
    until Gavin chooses.
- **Default view decided (Gavin, 2026-10-28: "Go with number"):** DATA opens on NUMBERS, and
  retapping DATA returns to it. NAV-001's two-tap paths stand, and the cave's other views are one tap
  away.
- **D3 (Gavin, 2026-10-28: "start d3"):**
  - **FILE carries YOUR ROTATION**, the same view as Whole Picture's Rotation: runs, patterns, flips
    and the next window. It replaces FILE's own whole-run table, which duplicated those patterns.
  - **NUMBERS' YOUR ROTATION** opens FILE in place, with focus on the rotation. That is still two taps
    from DATA.
  - **A day tapped in the rotation** opens that day's records under NUMBERS.
  - **WHOLE PICTURE** stays in REVIEW, one tap from NUMBERS or FILE ("OPEN WHOLE PICTURE"). Its own
    Rotation tab is unchanged.
- **D4 and D5 (Gavin, 2026-10-28: "If we can get D4 and D5 done…"; this is also DELTA-002's slice go
  for "since last shift"):**
  - **TONIGHT leads with SINCE LAST SHIFT.** Up to four plain facts:
    - how long ago the last finished shift was, and how many full days off have passed since;
    - how the nights since sat against your usual sleep on days off;
    - when you last trained;
    - how weight moved since the shift.
  - Each fact says where it was read from, and opens its day's records in DATA. Sleep opens VITALS.
  - **Questions as buttons:** WHY THIS? goes to the call's own reasoning, and WHAT'S NORMAL FOR ME?
    opens VITALS. "What would help most?" is not built, because ranking factors is Protected.
  - **VITALS adds RESTING HR and STEPS** from Garmin's daily summaries. Each is judged on the last
    finished day against your usual range for that kind of day, and both are informational: they
    never feed the advice. They join TONIGHT's readings and, by distance from your normal, the comms
    line.
  - **Not built: sleep stages against your usual.** Stages are shown on SLEEP's day page, but
    Whole Picture's rows don't carry them. Judging them needs a new projection, so it is left for a
    later slice.
  - **Not changed:** the Engine, schema, events, NAV-001's paths and stored records. Nothing is a
    score.

## BRAND-MARK-002 — the split bat is BEYOND's mark (owner Drop, 2026-10-28)

Gavin locked the mark and sent it as a Routine Drop of three SVGs (`docs/brand/suit-mark/`). It
supersedes EMBLEM-002 as the app icon and SUIT-ALIVE-001's in-app bat.

- **One mark, tall ears everywhere.** The geometry is not to be altered. It is drawn in the HUD red
  and HUD black.
- **Two cuts.** The icon-safe gap is for the app icon, the favicon and anything under ~64px. The
  hairline gap is for the boot screen and large headers only, never below ~64px.
- **Home-screen icon:** the icon cut on full-bleed black with no chamfer, because Android masks the
  shape. The manifest lists separate "any" and "maskable" icons. Files are new `beyond-v2-*` names,
  and a new service-worker cache id makes installed phones pick them up. No old icon is referenced.

## SUIT-VOLUME-001 — flashy on action, calm at rest (owner go, 2026-10-28)

Gavin: "Go volume. But make it bigger." Brief: [`agent/SUIT-VOLUME-001.md`](agent/SUIT-VOLUME-001.md).
This amends SUIT-002 and FIELD-AUTHORITY-001 with one law: the suit may be dramatic when the
operator touches it or when one thing truly needs them, never by default.

- **Volume 0, idle:** Gotham, the mode, the mark and one calm line. Nothing loops or pulses, and
  there is no extra red.
- **Volume 1, commit:** SUIT-002's feedback on every saved record.
- **Volume 2, signal:** one red next thing, plus at most one amber suit band at a time. The order is
  a late preflight, then a point just passed, then off-normal.
- **The skyline beam** sweeps once when a real next thing appears, then holds. No animation in the
  app may loop.
- **Off-normal** is outside your usual in either direction, on the VITALS chart as in its headline.
- **The floating LOG steps aside while you scroll down** (Gavin, 2026-10-28: "Fix the LOG button
  overlap"). It returns when you scroll up, reach the end or return to the top, and keyboard focus
  always brings it back. NAV-001's place for it, bottom-right of TODAY, is unchanged. At the end of
  TODAY it covers no control.
- **Steps never take a comms slot on TODAY.** They stay in VITALS and TONIGHT, so a low-step day cannot push
  sleep off the line.

## SHIFT-CHANGE-001 — the end of a shift, given the whole screen once (owner go, 2026-10-28)

Gavin, on shift at 04:18, asked for something that "blows my mind when I open it again at 5:30 or
6:30 am", and confirmed AM. The moment is Volume 2 under SUIT-VOLUME-001: earned by the shift itself,
shown once, and never looping.

- **LANDING, the last 45 minutes:**
  - a T-minus to the end;
  - what can still be done (fuel, water, the handoff note);
  - the landing plan (your usual sleep and lights-out).
- **SHIFT SECURED, for 3 hours from the real end** (work marked ended counts):
  - time on the clock;
  - the after-action rows, on or off plan in words;
  - the landing plan.
- **At most one amber,** for sleep before the shift when it is off your usual.
- **Once per shift and phase.** CONTINUE or Escape dismisses it, and FULL DEBRIEF opens the cave's
  BRIEF. Reduced motion shows it still. It reads the BRIEF and ROUTE already computed, and nothing is
  stored except the dismissal.
- **The real end** is work marked ended, if that tap came within 2 hours of the scheduled end. A
  later tap is a late record, so the schedule's end stands. The clock never shows a 19-hour shift.
- **STARTED WORK (Gavin: "Just hit it and it's logged … Do it"):**
  - One tap records `WORK_PERIOD_STARTED`, at most once per day, on a work day, and never after work
    ended.
  - TODAY offers it in the mode hero from 3 hours before the scheduled start to 2 hours after. Once
    tapped, the hero reads "ON THE CLOCK · 17:40". The cave's PREFLIGHT offers it too.
  - The brief goes ON from the tap. The after-action reads "Started 17:40 · ended 05:40", and SHIFT
    SECURED counts from the real start.
  - It is a new user event, so it is kept in backups and listed in history as "Work marked started."
    It never reaches the Engine.

- **PREFLIGHT (Gavin, 2026-10-28: "go preflight"):** the 90 minutes before a scheduled shift, until
  STARTED WORK, get the same moment once. It shows:
  - a T-minus to the start;
  - every system polled GO or HOLD, with what is open;
  - the verdict ("Hold: food and bottle.");
  - the sleep signal if sleep was off;
  - STARTED WORK, one tap, in the moment itself.

  A tap there closes the moment, and TODAY reads "ON THE CLOCK" at once.

- **WORK ENDED, one tap (FIELD-REHEARSAL-002, Gavin: "Go H.A.M."):** ending a shift was buried in
  TODAY's tools at the moment it mattered. LANDING now carries WORK ENDED. Tap it and SHIFT SECURED
  follows at once, counted to the real end. TODAY's shift line offers WORK ENDED from 2 hours before
  the scheduled end until it is tapped, beside "ON THE CLOCK". Both use TODAY's existing end-work path,
  so the handoff-note prompt still follows.

## LOG-TIME-001 — when it actually happened (owner go, 2026-10-28)

Gavin: "make it so I can edit the times … Sometimes I eat or drink and don't log it for a while. Or I
prelog stuff too." On the rules he said "your call".

- **WHEN on the water and meal sheets:**
  - the options are NOW (the default), 30 MIN AGO, 1 H AGO, 2 H AGO or a picked time;
  - it applies to the next log, then returns to NOW;
  - the receipt says "16 oz recorded at 03:30."
- **CHANGE TIME on any water, protein or meal entry in BODY:**
  - it saves a `LOG_RETIMED` fact naming the original log, and the latest move wins;
  - the log, its amount and its correction chain are never touched;
  - a voided log cannot move.
- **The window is the log's own lived day** (16:30 to 16:30), behind or ahead. A time ahead is a
  pre-log.
- **Totals count a log as they always have**, so a pre-log counts from when it is entered. This
  overrides the "planned until its time" idea: honouring that would change the Engine's day totals,
  which is Protected, for little gain. Everything placed in time reads when it happened: pace "by
  now", the brief, the after-action, the rotation day strip and the shift strip.
- **When it was entered is kept as it always was.** History lists a move as "Water log moved to 01:30."
  Old backups are unchanged, and the new fact is restored like any other event.

## LOG-WHEN-001 — WHEN gets a day and the shift (owner go, 2026-11-23)

Gavin: "I can select time but not a day." Then: "1 + 2 together, as one 'When' upgrade. Day picker plus
shift-shaped times." This amends LOG-TIME-001 in one place: a new log may be placed on an earlier lived day.

- **DAY on the water and meal sheets:** TODAY (the default, every time the sheet opens), YESTERDAY and EARLIER…
  for the lived days on record from the last 7. An earlier day has no NOW or AGO; it asks for a time or a shift
  point first.
- **SHIFT:** START, MID, END and AFTER (end + 1 hour) from the chosen day's own scheduled shift, each showing its
  clock time. Not shown on a day without a shift. Shift times come from the schedule as saved now, so changing the
  schedule changes the SHIFT times shown for earlier days.
- **Today is never "yesterday":** an ended day in the current lived day (after END DAY, before a new day opens) is
  not offered as an earlier day; TODAY covers it.
- **Unchanged from LOG-TIME-001:** the log lives inside its own day's 16:30 to 16:30, entered-at is kept, totals
  count it as always, and a later move stays within its day. The receipt names the day ("…recorded yesterday at
  06:00."). That day's Engine advice is not re-run.
## LOG-CATCHUP-001 — post-shift catch-up (owner go, 2026-11-23)

Gavin: "Then: 3, the post-shift catch-up. It's the biggest time saver for how your nights actually go."

- **Where:** TODAY, after SHIFT DOWN on a shift day, above CLOSE THE DAY, once per day. No red.
- **What:** "ON SHIFT, DID YOU HAVE:" with his usual shift items not yet logged tonight. A saved meal counts as usual
  when it was logged inside the shift on 2+ shift days in the last 28; water likewise, offered as his usual count
  minus tonight's.
- **When it lands:** each meal at its median point into the shift, water spread evenly across it, never outside the
  shift or after now. Nothing is pre-ticked; NOTHING ELSE writes nothing. Writes are ordinary meal and water logs.

## BRAND-MARK-003 — Brand Drop v2: the emblem and the palette (owner decision, 2026-10-28)

Gavin's Brand Drop v2 supersedes the split-bat Drop (BRAND-MARK-002), and every split-bat and older
bat asset is removed. The doctrine is amended in place (`OPERATOR_INTERFACE_DOCTRINE.md`).

- **Palette:** HUD v3's "one red" rule is retired.
  - Red `#D0141B` (`--red`) is primary.
  - Yellow `#F7C928` (`--brand-yellow`) is the brand accent.
  - HUD black is `#000000` (`--black`).
  - Any further color is added as an explicit token in `tokens.css` first, never hardcoded. AA
    still applies.
  - FIELD-AUTHORITY's one filled red action on TODAY is an attention rule and still stands.
- **The emblem** (`docs/brand/beyond-emblem/`) has locked geometry. The Drop's colors are mapped to
  the tokens.
  - **Home-screen icon:** full-bleed yellow, manifest "maskable".
  - **Chamfered plate:** manifest "any", apple-touch, favicon, launch splash on black, the boot
    screen and every in-app logo (header, cave heading, shift moments).
  - **Monochrome silhouette:** the Android themed icon.
  - No oval or circle container, ever.
- **Chamfer:** the plate's cut is 80/512, the HUD's square-tile proportion (the 64px LOG tile's 10px
  cut, 0.156). It replaces the Drop's 60/512 placeholder.
- **Install:** new `beyond-v3-*` icons; theme and background colors HUD black; service-worker cache
  `beyond-mark-v3`.


## 2026-10-31 — PERSONAL-CONTEXT-001 / Alfred communication

Owner direction: “Guilt is a no go”, Delta (Red vs Blue) as a style reference, then
“That's what I want” and “Let's get after it” for the bounded connected-context slice.
Alfred's original voice is calm, precise, observant and direct with practical warmth.
No shame, disappointment, moral food judgments or repeated pressure after refusal.
A missing log is not proof of a missed action. User choices and source uncertainty remain explicit.
This authorizes no new proactivity, reminder cadence or recommendation authority.

Bounded implementation: DIRECTION/CONSTRAINT extend confirmed-memory history; existing
Missions retain their semantics. Newly connected personal sources require explicit inclusion
per conversation and are not added to TODAY's automatic brief. Inspection/correction stays
local and uses canonical sources. Sensitive-context changes reset the model conversation;
earlier external requests cannot be recalled. Engine, priority and TODAY composition unchanged.
[Implementation brief](agent/PERSONAL-CONTEXT-001.md); merge remains Gavin's.


## 2026-10-31 — PROJECTS-001: help me get this done

Owner approval: "Yes, build it" for PROJECTS-001, including the additive database change.
A Project is a finite effort with steps; a Mission stays ongoing direction and never completes.
Steps are ordinary Obligations. Pause, complete or close changes only the Project, never its steps.
The next step is the operator's own choice; BEYOND never picks one. Progress counts steps
("2 of 4 done"), not a goal percentage, and is not an Engine input. Projects live inside
MISSIONS & OBLIGATIONS; no new tab or TODAY row. Alfred proposes a project and its steps as one
card; nothing is saved until SAVE. Goals are deferred. [Brief](agent/PROJECTS-001.md).


## 2026-10-31 — RELATIONSHIPS-001: remember the people who matter

Owner: "Go relationships". A person's yearly date is a PERSON fact plus an ordinary yearly
commitment, saved together on confirm. People in Personal Understanding is a view over those
records, not a contacts app. No contact cadence, "you haven't called" prompts or scores; dates
simply show when they come round. Alfred's repeat rules are anchored on their due date.
[Brief](agent/RELATIONSHIPS-001.md).


## 2026-10-31 — ALFRED-COST-001: Alfred's monthly limit and automatic switch

Owner concern: Alfred costing too much and being too big a part; "Build those 2". Alfred gets a
monthly limit (no requests once BEYOND's estimate reaches it; plainly stated; everything else works)
and an Automatic Alfred switch (off: no TODAY brief or auto weekly review; he speaks only when
asked). The Anthropic console limit remains the hard ceiling. [Brief](agent/ALFRED-COST-001.md).


## 2026-10-31 — ROUTINES-001: my shift rhythm

Owner: "Routines sound better to me! Let's do that"; approved the additive routines table and
"One quiet row on TODAY". A routine is the operator's own list for one moment: before shift,
on shift, after shift, or a day off. TODAY shows only the current moment's routines, collapsed,
next to prep; nothing when none fits. Ticks are today's only: no streaks, no "missed", no
counts or percentages, no reminders. Alfred drafts and edits routines only as confirmed cards
and never sees tick history. [Brief](agent/ROUTINES-001.md).


## 2026-10-31 — HOME-001: keep the house running

Owner: "Go home?" on the HOME-001 proposal. A home item is a HOME fact plus, if it recurs, an
ordinary repeating commitment titled "Home: …", saved together on confirm. Home in Personal
Understanding is a view over those records: what's coming round and what BEYOND knows about the
house. No scores, overdue alarms or new notifications. [Brief](agent/HOME-001.md).

## 2026-11-01 — OPERATOR-CONTEXT-002B: one lifecycle for new personal facts

Gavin explicitly approved [#368](https://github.com/gavinlohnes/neo-beyond-lohnes/issues/368),
including its global fact event contract and retention choice. New general personal facts use
MEMORY_RECORDED with kind PERSONAL_FACT and an explicit topic, without a lived-day association.
Existing preparation/recovery/direction/constraint facts retain their day guards and sharing rules;
correction cannot change a fact between those purposes and general personal facts.

Personal facts retain Alfred's existing default sharing allowance. STOP USING removes them from
active context while retaining correction history; RESTORE makes them active again. Neither is
physical erasure. Unconverted legacy entries retain physical-delete FORGET. Individual conversion
requires a preview and confirmation, retains original evidence, records confirmation time honestly,
and suppresses the original active copy even after retirement. Long originals need operator-chosen
wording of at most 280 characters; no silent truncation, splitting, inference or bulk migration.
New exports require this build or newer to interpret PERSONAL_FACT history; there is no downgrade
conversion or selective erasure of older backups/external requests. Engine authority is unchanged.

## 2026-11-01 — ATTENTION-001: next action first, deliberate supporting depth

Gavin approved [#370](https://github.com/gavinlohnes/neo-beyond-lohnes/issues/370), including the
explicit ALFRED-003/006 placement amendments: “Approved. But make sure it is pleasant to look at
and still looks like Batman Beyond.” On primary TODAY the existing next-action/log pair precedes
closed Alfred narrative. Saved AI weekly reviews and the separate structured review remain distinct;
a shared neutral review disclosure may surface automatically only in the actual OFF phase when
backed by existing availability/readiness. Operator-opened review depth survives phase changes.
Generation, cost gates, stored records, GOT IT and MONTH access retain existing behavior; opening
or closing a disclosure does not request another review or create a canonical record.

Current-moment routines share one collapsed entry without adding a tap for a single routine. LIFE
keeps its six tabs and mounted drafts; general personal facts use one canonical memory editor,
with legacy original-entry conversion/deletion retained separately. Management and planning are
inspectable depth. People/Home compound writes, Engine decisions, trace, actual phases, mode-pin
semantics, primary logging routes and active operation/error visibility remain unchanged.

The visual pass preserves black-dominant space, sharp BEYOND framing, typography, restrained red
emphasis and current brand tokens (including the approved yellow accent). No new dashboard,
provider, dependency, notification, recovery inference or navigation scheme follows from this ruling.
## 2026-11-01 — FREE-HELPER-001: free first, Alfred when needed

Owner: work that doesn't need Alfred-level thinking should use a free helper. Everyday messages
in Alfred's sheet try BEYOND's free helper first: if it understands the whole message it answers or
makes the same confirm cards (labelled BEYOND · FREE), free and offline; anything it isn't sure of goes
to Alfred whole, within the monthly limit. It never guesses and never writes without SAVE. THINK
HARDER, planning starters and shift debriefs always go to Alfred. [Brief](agent/FREE-HELPER-001.md).

## 2026-11-02 — BEYOND-2.0 night campaign (#373)

Gavin, 2026-11-01: "I approve all edits" and "if it passes review and CI is green you have permission
to always merge." Goal: log almost anything free by voice or text, every screen shift-aware, answers from
his own records. Rulings recorded for this campaign (details in each PR):
- **Free first, paid on purpose.** Unknown food is found free in MEAL's USDA/Open Food Facts search;
  Alfred's estimate is a deliberate tap. Words sent from search or drive home never become a paid call
  on their own. TODAY's closed brief is free from records when Alfred isn't writing one.
- **One box.** The header search goes, logs (free, after SAVE), answers and finds.
- **Hands-free.** DRIVE HOME reads back what it heard and saves only on "save" or SAVE; a spoken "save"
  after a full readback is explicit confirmation. It is one quiet tap on TODAY in the after-shift phase.
- **Shift-aware everywhere.** One line under every other screen's title (mode, scheduled time, the Engine's
  open action only); "scheduled: night N of M · next day off" from the saved schedule only, never a
  record or a claim about rest, hidden when he declared the day otherwise.
- **Correctable.** Saved log cards have UNDO (the LOG sheet's void); plain corrections ("that was 12 oz,
  not 16") change today's latest log through its correction chain; gym sets log into the workout in progress.

## 2026-11-03 — Apps checklist selection

Gavin selected from a list which outside-app jobs BEYOND takes over: snippets and log templates,
share into BEYOND, daily note with [[links]], routine player, habits without streaks, collections,
highlights and smart task lists, plus two new providers: **Google Calendar sync** (his own Google
sign-in) and **IFTTT webhooks** (off by default, events he chooses). Not selected: focus timer,
sound, Obsidian export, time blocking, offer-only rules, Readwise/Raindrop import. Each item still needs
its own brief, review and green CI. [Checklist](BEYOND_APPS_CHECKLIST.md).

## 2026-11-04 — MORE-LIBRARY-001: understandable Home + Library architecture

Gavin approved the researched direction derived from Garmin Connect, Oura, Apple Health, Google
Health/Fitbit, WHOOP, Todoist, Day One, Notion and Samsung Health, and explicitly approved using
**MORE instead of COMMAND**. The fourth primary destination is MORE: a complete visual library with
search, Favorites, Recent, job-based groups, consistent icons and plain-language descriptions.
TODAY remains the sparse current-moment FIELD rather than a generic dashboard; later approved
slices may add restrained At a Glance customization, a universal capture action and a shared
calendar/day-detail spine. Engine authority, required information, canonical records and explicit
confirmation cannot be hidden or replaced by customization. Social feeds, engagement streaks,
generic scores and unbounded card walls are not part of the direction. Implementation begins with
the bounded protected [MORE-LIBRARY-001 brief](agent/MORE-LIBRARY-001.md).

## TODAY-GLANCE-001 — a personal overview with a dependable DATA library (owner approved 2026-11-04)

Gavin approved starting TODAY at a Glance after MORE-LIBRARY-001 merged. This bounded ruling amends the visible name and drill-in path of TODAY's existing numbers surface; it does not change its readings, order, metric semantics, evidence sheets, Engine authority or one-red rule.

- TODAY's existing live metric grid is named **AT A GLANCE**. It remains factual FIELD context, not a second recommendation or engagement dashboard.
- **SEE ALL** opens the existing DATA home, establishing the dependable personal-library path. Individual metric tiles retain their existing evidence routes.
- The first slice adds no new metric, trend, card customization or persistence. Those wait until Gavin tests this foundation as an actual daily-driver experience.
## TODAY-FOLD-001 — LOG owns logging; TODAY reveals the day sooner (owner approved 2026-11-05)

Gavin reviewed the first physical-phone TODAY at a Glance screenshots, approved the tighter fold,
and explicitly removed TODAY's WATER and MEAL buttons because the permanent center LOG action owns
those jobs. This amends FIELD-AUTHORITY-001's fixed action row and the corresponding placement rules.

- TODAY keeps mode/COMMS and one next action first, then AT A GLANCE before recessed Alfred support.
- WATER and MEAL remain canonical and equally available in LOG and DATA; only duplicate shortcuts
  leave TODAY. This is consolidation, not capability removal.
- The on-shift decorative scene compacts, header actions align, and glance-only protein/calorie
  values use whole-unit display precision. Exact stored facts and detail evidence remain unchanged.

## LIFE-PATTERN-001 — the YOUR LIFE section pattern across BEYOND (owner approved 2026-11-05)

Gavin said "Go" to applying what worked on the YOUR LIFE page (#423) across BEYOND, then confirmed it
directly: "Plan confirmed." Presentation only, one screen per PR (TRAIN, BODY, MORE and Plans, weekly
review, TODAY last), each with before and after phone screenshots and independent review.

- Every section has one shape: an eyebrow, a plain heading, a line or two and one way in. The order is
  where you are, then what's next, then the rest by importance, with "more" last.
- Empty sections use calm, true wording, never a "0" or a nudge. Only recorded numbers are shown; missing
  data says missing, and each section fails on its own.
- BEYOND's plain voice stays, with no slogans. Phone pages stay short.
- No change to the Engine, recommendations, what's saved, schema, events, backups or the four primary tabs.
  On TODAY, the order and the Engine's next action above the fold stay exactly as they are.
  [Brief and pattern guide](agent/LIFE-PATTERN-001.md).

## CONNECTED-001 — a more interconnected, smarter BEYOND (owner approved 2026-11-07)

Gavin asked to make BEYOND "more interconnected and smarter" and chose all four slices: Connections (what links
to a project or task, from explicit `[[links]]` only), descriptive Patterns in Review, Google Calendar events
beside tasks in LIFE and Plans, and connected context for Alfred. Each slice is read-only composition with no
Engine, recommendation, schema, event, backup or primary-tab change, and nothing inferred is shown as fact.
[Brief](agent/CONNECTED-001.md).

## APPS-PICKS-002 — eight more proven ideas (owner selected 2026-11-07)

From a list of 35, Gavin picked: tappable links, person pages, quick add in plain words, end-of-shift shutdown,
a plate calculator, year in pixels, daily resurfacing and "plan my day off" with Alfred. Each is BEYOND's own
version, built from existing records and commands, with no new stored data type, dependency, Engine or TODAY
change. Saving always goes through a confirm card or an existing command. [Brief](agent/APPS-PICKS-002.md).

## APPS-PICKS-003 — eighteen more, kept simple (owner selected 2026-11-07)

Gavin picked 17, 19, 38, 11, 13, 7, 29, 30, 34, 39, 12, 36, 18, 20, 26, 31, 35, 40 from the big list, with the
direction to keep BEYOND simple to use and looking great. Each pick folds into the screen that already owns its job,
stays quiet by default, shows only true recorded values and saves only on a tap. Supersets (18) and Places (31) are
approved Protected additions with their own schema/backup evidence. [Brief and UX rules](agent/APPS-PICKS-003.md).

## DRIVE-BACKUP-001 — Google Drive for encrypted backups only (owner rulings 2026-11-08; brief pending approval)

Gavin approved Google Drive as a provider **for encrypted backups only**, extending RULES-2026-10-31: scope
`drive.file`, one BEYOND folder, Google stores ciphertext only. Backups unlock with a passphrase or a one-time recovery
code; losing both means nobody can open them, and the app says so. "Automatic" means once a day on first open after
16:30, with a quiet reconnect line when Google needs sign-in. **Gavin approved the brief on 2026-11-09.** This
**supersedes** the 2026-08-19 BODY & Backup Decisions rejection of in-app Google/Drive OAuth, for encrypted backups
only; the share-sheet backup stays. [Brief](agent/DRIVE-BACKUP-001.md).

**Amendment (Gavin, 2026-11-09, directly to the Builder: "One tap is okay. Merge it"):** because phone browsers only
allow Google sign-in from a tap and tokens last about an hour, the daily Drive backup is usually one tap on TODAY's
quiet "Drive backup due" line (BACK UP / LATER); it runs by itself when the session already holds a token.


## MORE-HOME-001 — MORE opens like YOUR LIFE (owner approval 2026-11-09)

Gavin approved rebuilding MORE's top in YOUR LIFE's guided style ("Redo more"). MORE now opens with the date,
**YOUR SYSTEMS.**, Back up my data and Find anything, then area shortcuts that open the existing panels, then one
status card per system (Backup, Garmin, Work schedule, Alfred, and Calendar when connected). Nothing is removed;
every panel, command and route below is unchanged. Status shows only recorded facts. This amends MORE's primary
information architecture. [Brief](agent/MORE-HOME-001.md).
**Amended 2026-11-14 (VISUAL-FOUNDATION-004):** the hero is now the foundation's command bar (MORE // SYSTEMS, the
date, the purpose line). YOUR SYSTEMS. stays the screen-reader heading; both actions, the areas and the status cards
(now framed panels) are unchanged in content and order.


## DATA-HOME-001 — DATA opens like YOUR LIFE and MORE (owner approval 2026-11-09)

Gavin: "Next is data. Make it fall in line with our new screens." DATA now opens with the date, **YOUR NUMBERS.**,
Log weight and Sleep, then shortcuts to its existing views (Weight, Training records, Photos, Measurements, Whole
picture, Your rotation, History). Everything below is unchanged and nothing is removed. This amends DATA's primary
information architecture. [Brief](agent/DATA-HOME-001.md).


## TRAIN-HOME-001 — TRAIN opens like the other screens (owner approval 2026-11-09)

Gavin picked "A". When no workout is running, TRAIN opens with a compact hero: the date, **YOUR TRAINING.** and its
purpose line. It is compact so START WORKOUT stays on the first phone screen (DECLUTTER-001). The live workout view
and everything else is unchanged. [Brief](agent/TRAIN-HOME-001.md).
**Amended 2026-11-14 (VISUAL-FOUNDATION-002):** the hero is now the foundation's command bar (TRAIN // STRENGTH, the
date and the day's context). The purpose line stays in it, and YOUR TRAINING. stays as the screen-reader heading.


## DELTA-GROWS-001 — DELTA grows and learns with you (owner approval 2026-11-09)

Gavin: "Make it like Delta… It grows and learns with me," then "Yes, build DELTA. Yes, with the TODAY line."
DELTA is BEYOND's own original voice, not the show's character. Personal Understanding opens on DELTA: what it
knows, what it is still learning (with counts) and a dated notebook of what it learned, all derived from records
with nothing new stored. The daily note carries one DELTA question a day. **TODAY amendment:** one quiet line, "DELTA
learned something new about you", shows only when a new learning exists and hides on GOT IT. Patterns not causes; no
advice change. [Brief](agent/DELTA-GROWS-001.md).

## SHIFT-SLEEP-PLAN-001 — the circadian plan's first slice, in ROUTE (owner approval 2026-11-11, CIRCADIAN-SPIKE-001)

Gavin, 2026-11-11: "Approved" ([CIRCADIAN-SPIKE-001](agent/CIRCADIAN-SPIKE-001.md)). Protected timing guidance. Below the
cave's ROUTE, for the next shift transition (a shift under way, or one starting within 24 h): four cards, each with
its rule, its inputs and a source quoted from the full text. **Not on TODAY**: they are not waypoints, so TODAY's next
three points are unchanged.
**Amended (Gavin, 2026-11-13, "A", DAY-MAP-001 slice 2):** the nap window and your usual post-shift sleep may appear
on TODAY's lived-day bar, under these conditions:
- they are outlined, planned blocks only, shown while still ahead;
- they carry no advice text on TODAY, and their times are the cards' own;
- "SLEEP PLAN ›" opens ROUTE, where the cards, their sources and SAVE/SKIP stay.
- On the last shift of a run, the sleep window is the FIRST SLEEP card's own past-runs times, or none, so the bar and
  ROUTE never disagree (review of #507). The key says "Planned sleep" and "Planned nap".

Everything else in this entry is unchanged.
- **Caffeine cutoff:** no substantial caffeine for 6 h before your usual post-shift sleep (SLEEP-RHYTHM-001, 3+
  Garmin-timed work days), otherwise before the shift's end, and the card says so. Drake et al. 2013.
  **Amended and narrowed (Gavin, 2026-11-20, C4.2a / PR #595):** owner-editable cutoff only: 6 h remains
  BEYOND's starting default, CHANGE selects whole hours 3–12, SAVE is explicit, and UNDO restores the prior
  setting unless a later change replaced it. The source explanation identifies Drake et al.'s 400 mg study
  at bedtime/3 h/6 h and its general guidance; neither a safe personal threshold nor a personalized benefit
  is established. Values below 6 are described as below the app's default, not below a proven safety boundary.
  Only OWNER provenance and the setting timestamp are stored on the schedule row; native backups retain them,
  with no Dexie version change. ROUTE and TODAY's cutoff marker use the same hours; no Engine input changes.
  The earlier proposed automated DELTA suggestion, short-sleep trigger, count-based confidence, approval path
  and NOT NOW/suppression state are removed from this objective. BEYOND has no actual caffeine exposure or
  adherence evidence; short sleep alone does not identify caffeine as a cause.
  **Deferred, not authorized:** a future separate caffeine experiment may use BEYOND's existing experiment
  lifecycle, with exposure/adherence context, duration, outcome measures, stopping conditions, provenance and
  owner consent. No experiment implementation, caffeine log or generalized Delta plan-number authority follows.
- **Pre-shift nap window** (night shifts not yet started; marked on the first night of a run): from your usual wake
  time on the day before to 60 minutes before the shift. Planned napping before a night shift: AASM practice
  parameters 2007 (Standard). The 60 minutes: sleep inertia takes at least an hour to clear (Hilditch & McHill
  2019). No nap length is set.
- **First sleep after the run** (last shift of a run): on a night shift, "Sleep soon after this shift"; always your own record from past
  runs (ROTATION-003), never a prescribed length. Source: Kalkanis et al. 2023, Recovery from shift work (Front
  Neurol). **Amended (Gavin, 2026-11-11, "Use it, cite as search-confirmed"):** its full text couldn't be read
  automatically, so the quote is from search results, and the card says so.
- **Light on the way home** (night shifts): keep light low on the commute if going straight to sleep (dark
  sunglasses). Smith, Fogg & Eastman 2009. BEYOND records no light.

The spike named McKenna & Wilkes (BMJ 2018) and Intensive Care Society guidance; their full texts block automated
reading, so the build cites the primary studies above, whose full texts were read. Shift-work guidance, not a
decision: never an Engine input. **SAVE** shows a preview, then adds one plan item through `createObligation` with
`plannedAt` only, never `dueAt`, so it is at most PLANNED_TODAY and never reaches `evaluate`. **SKIP** hides the card
for that shift on the device. No schema change, network, notification or AI.


## FAMILY-CALENDAR-001 — a calendar for family with three kinds of event (owner approval 2026-11-12, BIG-IDEAS-001 item 8)

Gavin, 2026-11-12, approving the privacy design "as described". Protected: outward sharing. In Week Ahead, SHARE WITH
FAMILY makes the next 4 weeks of exactly three kinds of event, with fixed titles and nothing else:
- **"Working"**: the saved schedule's shift times.
- **"Asleep — please don't call (usual time)"**: the usual post-shift main sleep from SLEEP-RHYTHM-001, only with 3
  or more Garmin-timed work days. It is never guessed, and the panel says when it isn't shared yet.
- **"Day off"**: all day.

No health numbers, sleep amounts, notes, tags, plans, places or people are ever written, and no description,
location or attendee is set. The panel previews exactly what she sees. **SYNC TO GOOGLE** writes, after CONFIRM, to a
separate calendar "BEYOND — family" in Gavin's own Google account, using the existing Google Calendar connection
(no new provider and no Drive change). Only events this feature wrote are changed. Future events that leave the
schedule are removed, and past ones stay. Gavin shares it view-only in Google Calendar's own settings and stops
sharing there. **SEND AS A FILE (.ICS)** gives the same events through his share sheet; a sent file can't be recalled,
and the panel says so. Never an Engine input; nothing is stored in BEYOND's records.
[Brief](agent/BIG-IDEAS-001.md).

**Review of #483 (post-merge BLOCK), fixed:**
- **Separation:** the main "BEYOND writes to" picker never lists the family calendar, and BEYOND's own sync refuses
  it, so task or plan titles can't reach her.
- **Upcoming events only:** sync reads and edits only the family events that haven't ended yet, so today's finished
  shift and past sleep stay as history.
- **Day off:** a day off is a calendar date on which no shift starts, which is also right for day-shift rotations.
- **Deleted calendar:** a family calendar deleted in Google is recreated on the next sync instead of failing.
- **Description:** the calendar itself carries one fixed description ("Shifts, usual sleep and days off, shared from
  BEYOND. Nothing else."); events carry none.
- **After a reinstall (review of #484):** sync finds an existing "BEYOND — family" he owns by name and reuses it,
  instead of making a second, unshared one.

## LIFE-STATE-001 — the day's operating state on TODAY (owner objective, 2026-11-13; slice 1)

Gavin: "Life-State Engine — Slice 1: detect operating state and make TODAY state-aware." Brief:
[agent/LIFE-STATE-001.md](agent/LIFE-STATE-001.md).

- **Four states, derived only:** WORK RUN (today is a work day), RECOVERY (today off, yesterday a work day — a single
  day off between runs is recovery), FLIP (today off, tomorrow a work day), FREE (off with no work day either side).
  Today's recorded work context wins over the schedule; yesterday uses its recorded lived day, else the schedule;
  tomorrow comes from the saved schedule. No record and no schedule: no state, and TODAY says nothing.
- **Shown once, calmly:** one line above the next card ("RECOVERY The first day off after the run…") with WHY, which
  names each source and says BEYOND's advice still comes from the check-in. It describes the day and never prescribes;
  "Log when you want." still leads the next card (FIELD-AUTHORITY-001 unchanged).
- **Order by state:** in a WORK RUN or on a FLIP, the day's preparation and routines come before YOUR LIFE; on
  RECOVERY, FREE or unknown the usual order stays. Nothing is hidden, and the two move without remounting.
- **Not an Engine input** and never stored; no recommendation, priority, schema or command change. Overloaded, evidence,
  training coupling, capture and family sharing are later slices.
- **Amends SHIFT-RECOVERY-001's** "no inferred recovery state" exclusion, on this objective.

## LIFE-STATE-002 — the moments between states (owner objective, 2026-11-13; slice 2)

Gavin: "Life-State Engine — Slice 2: make state transitions explicit, calm, and useful." Brief:
[agent/LIFE-STATE-002.md](agent/LIFE-STATE-002.md). Builds on LIFE-STATE-001.

- **Moments, on the day they happen:** RUN STARTS (the first shift), LAST SHIFT (recovery starts after it ends), RUN
  OVER (the first day off), FLIP DAY (back on shift at the next scheduled start) and FREE DAYS (free days follow
  recovery). Yesterday's state uses slice 1's own rule, so a moment is named only when both sides are known;
  mid-state days name none.
- **Clock words, not calendar words (review of #495):** a lived day runs 16:30 to 16:30, so lines are worded against
  the scheduled shift times and now ("The run starts tonight at 18:00", "The first shift of the run is done",
  "Back on shift tonight at 18:00"), never a bare "today"/"tomorrow" that is wrong after midnight.
- **Shown in the state band:** the moment line leads the state line, in the same calm weight. It steps aside with the
  band while an operation owns the card.
- **One follow-up, confirm-first:** RUN OVER offers PLAN A LIGHT DAY, a preview, then a plan item "Keep today light"
  planned for the calendar day you're in, only on CONFIRM, and not offered again in that lived day once it exists (on
  either calendar date it covers, in any status). Nothing else writes.
- **Not an Engine input;** no schema, command or recommendation change. Recovery contracts are slice 3.

## LIFE-STATE-003 — post-run report and recovery contract (owner objective, 2026-11-13; slice 3)

Gavin: "Life-State Engine — Slice 3: recovery contract and post-run report." Brief:
[agent/LIFE-STATE-003.md](agent/LIFE-STATE-003.md). Builds on LIFE-STATE-001/002.

- **Trigger:** slice 2's RUN OVER moment. The section sits just below TODAY's next card (the real next thing still
  leads, FIELD-AUTHORITY-001) and steps aside while an operation owns the card.
- **Post-run report:** a quiet POST-RUN REPORT disclosure, read when opened: the run's shifts and dates, main sleep and
  check-in energy averages with how many shifts each rests on, workouts, and a plain line when little was recorded.
  Records only: nothing estimated, compared or scored. The run's length and dates come from the saved schedule, so an
  unrecorded shift doesn't split it ("3 shifts, … (2 recorded)"); with no saved schedule it says "N recorded work days".
- **Recovery contract (optional):** "Sleep first", "Easy training or rest" (the programme is unchanged) and "Keep the
  day light", for the first full day off (the recovery lived day's second calendar date). Pick any or none, preview,
  then CONFIRM writes them as plan items through `createObligation`; change or remove them in MORE → PLAN TODAY. Not
  offered again in that lived day once any is planned. Items are written one at a time, so a partial failure says what
  was saved. It replaces slice 2's single light-day follow-up.
- **Not an Engine input;** no schedule, training-plan, schema or command change.

## CONTEXT-INTEGRATION-001 — one answer for work or off (owner objective, 2026-11-13)

Brief: [agent/CONTEXT-INTEGRATION-001.md](agent/CONTEXT-INTEGRATION-001.md).

- **One rule** for a lived day's work context, read by Week Ahead, the energy forecast, Life State, Alfred, the free
  helper and the training programme: RECORDED (and who set it) → PREDICTED (saved rotation) → UNKNOWN.
- **No invented schedule:** with no saved schedule, future days are unknown everywhere; BEYOND's built-in default
  rotation is never shown as yours, and no shift time is made up.
- **Provenance in words:** "set from your saved schedule when the day started", "recorded by you", "(a forecast)".
- **Confirmed future exceptions** are not stored yet; they need an owner decision (new persistence, Protected).
  Decided and built in SCHEDULE-EXCEPTIONS-001 (below).

## SCHEDULE-EXCEPTIONS-001 — confirmed future schedule changes (owner objective, 2026-11-13; Protected, approved)

Brief: [agent/SCHEDULE-EXCEPTIONS-001.md](agent/SCHEDULE-EXCEPTIONS-001.md).

- **Four actions:** overtime (WORK on a scheduled day off), time off (OFF on a scheduled work day), a shift swap (two
  dates, one operation), and change or cancel without rewriting history.
- **Authority:** RECORDED > CONFIRMED > PREDICTED > UNKNOWN. A confirmed change is a plan, never "worked". When its day
  starts, it is recorded as `SCHEDULE_EXCEPTION`, and a manual correction on TODAY still wins.
- **Confirmation:** every write follows a preview and CONFIRM in Week Ahead. What-If, Alfred, calendars and
  conversation never create one.
- **Safety:**
  - One active change per date; a second is refused, never overwritten.
  - Only days that haven't started (16:30), and only with a saved rotation.
  - A change that matches the rotation is refused.
  - Cancellation keeps the row and its history.
  - Editing the rotation later leaves confirmed changes as they are.

## SCHEDULE-MOVE-001 — move a confirmed change (owner objective, 2026-11-13)

- **MOVE** on a single-day confirmed change in Week Ahead's CONFIRMED CHANGES list. It reuses
  `moveScheduleException`, which cancels the old day and confirms the new one, keeping both histories.
- **Day choice:** the operator picks from the next 14 lived days that haven't started, where the rotation says the
  opposite and nothing else is confirmed (`getMoveTargets`). Then a preview, then CONFIRM. BACK writes nothing.
- **Swaps don't move:** cancel the swap and confirm a new one.

## OPERATOR-EXPERIENCE-001 — NOW · NEXT · WEEK AHEAD on TODAY (owner objective, 2026-11-13; slice 1)

Brief: [agent/OPERATOR-EXPERIENCE-001.md](agent/OPERATOR-EXPERIENCE-001.md).

- **NEXT:** TODAY's operating-state band adds one line under the state: the next switch between work and off in the
  coming week, labelled "forecast" or "confirmed change", with a count of other confirmed changes. With no saved
  schedule it says it isn't known. Lived days count from 16:30.
- **WHY:** WHY also says where NEXT came from.
- **WEEK AHEAD:** a quiet control beside WHY opens Week Ahead in place, including confirm, move and cancel. Every write
  stays confirm-first, and TODAY refreshes after a change.
- **No change to:** primary IA, Engine authority or the recommendation order; no new card.
- **Slice 2: Alfred explains TODAY.** Alfred's context and the free helper read the same NOW and NEXT through
  `todayPicture`.
  - The words are the same as TODAY's, with sources.
  - The answer is labelled "not a recommendation", and the Engine's recommendation stays its own record.
  - TODAY's actions are named, each confirm-first; Alfred cannot change anything.
  - The free helper answers "why does today say …" and "what's next".
- **Slice 3: "since you last looked"** (device-local, Gavin 2026-11-13).
  - One quiet line leads TODAY's band when something changed since the last look on this device: new advice, a
    state change, confirmed changes or NEXT, a Garmin sleep sync.
  - Never from unloaded fields or the visit's own actions.
  - Kept in `localStorage` only; not a record, and not in backups.

## TODAY-CLARITY-001 — say the run once (Gavin, 2026-11-13: "Let's work. Give me awesome stuff"; WALKTHROUGH-002 findings 3–4)

- While TODAY's operating-state band shows NOW and NEXT, the hero drops its "scheduled: …" shift-run line. The band
  already carries both facts with their source.
- The hero keeps the line whenever the band steps aside (an operation, a workout, the late sleep prompt) or NEXT
  couldn't be read. Nothing is lost.
- Under the NEXT label, the line drops its own leading "Next": "NEXT Shift: Thu, Oct 29 · 18:00 · confirmed change".
- Alfred and the helper keep the full sentence.

## DAY-MAP-001 — the lived-day map on TODAY's bar (Gavin, 2026-11-13: "top tier improvements"; slice 1)

Brief: [agent/DAY-MAP-001.md](agent/DAY-MAP-001.md).

- **What it draws:** what has been recorded on the lived day, on the hero's 16:30 → 16:30 bar. Spans for Garmin
  sleep, work (the one red) and a lift; ticks, dots and a diamond for meals, water and the check-in.
- **What it says:** a key with only the kinds present, and one hidden sentence with the same facts. Read only; no
  advice.
- **When it's hidden:** while an operation owns the screen, so RESUME stays above the fold.
- **Slice 3: THE NIGHT SO FAR** (Gavin, 2026-11-14: "Let's work").
  - A quiet toggle under the map lists its marks, each with its time.
  - Where an item has its own screen, the row opens it: water, food and sleep evidence, TRAIN history, or ROUTE for a
    planned window. Work and the check-in are facts only.
  - It reads only: nothing is written, so no confirm step is needed.
  - The list stays transparent so the red night sky above the cityscape shows through (Gavin: "a nice Gotham night
    sky").
  - It steps aside during operations, like the map.
- **New since you last looked, on the map** (Gavin, 2026-11-14: "Let's work").
  - A recorded mark that wasn't on the map at the last look on this device gets a red outline for that visit.
  - THE NIGHT SO FAR counts it ("· 1 NEW"), its row says "NEW ·", and the hidden sentence names it.
  - "New" means not seen before, not recently happened, so a Garmin sleep imported later still stands out.
  - Never the visit's own additions, never planned blocks, and never without an earlier look.
  - It uses the same device-only snapshot as SINCE.

## BODY-DASH-001 — DATA opens on the numbers (owner approval 2026-11-14; Protected)

Gavin approved a numbers-first dashboard above the cave, with his concept image as the visual direction.
Brief: [agent/BODY-DASH-001.md](agent/BODY-DASH-001.md). **This amends DATA-HOME-001 and CAVE-DATA-001's DATA first
view.**

- **Order:** DATA opens on a compact header (DATA / BODY / HEALTH, LOG +, the lived day's context), then adaptive
  cards: hydration, sleep, weight, nutrition, steps, resting HR and lifestyle.
- **Kept below:** the YOUR NUMBERS hero is replaced, and its Log weight and Sleep actions move onto their cards. DATA's
  shortcuts and the cave (all eight tabs) follow, unchanged.
- **Provenance:**
  - your logs are LOGGED, in white;
  - Garmin's watch measurements are GARMIN, in Garmin blue, with freshness (OLD past 12 hours);
  - missing reads "Not logged" or "Not measured".
- **No invented targets:**
  - no hydration or step goal, because water is shown against your own usual pace;
  - meters only against targets you set; weight's goal only when set;
  - calories burned beside eaten, never netted.
- **Writes and history:** every write is an existing command (water quick-add with undo, the LOG sheets), and every ›
  opens existing history.
- **Garmin scope:** imports stay watch-only (steps, heart rate, resting HR, sleep, calories). No weight or hydration
  import.
- **Visual acceptance pass (Gavin, 2026-11-14):**
  - **Header:** no second DATA title; one command bar carries BODY // HEALTH, the day and LOG.
  - **Layout:** at most two columns; hydration and sleep are primary.
  - **Actions:** log actions are a + on each card; narrow cards put the source and + on their own row.
  - **Lifestyle:** it opens the existing Habits (YOUR LIFE) and quit tracker (LOG), not an inline form.

## NUMBERS-CLEANUP-001 — the cave's NUMBERS no longer repeats the dashboard (owner approval 2026-11-14)

Gavin approved it as the first follow-up to BODY-DASH-001. **This amends CAVE-DATA-001's NUMBERS view.**

- **What changed:** the cave's own copy of today's tiles and the Weight card now sits in one closed **Today's
  readings** disclosure, because the dashboard above leads with the same numbers. History stays open below it.
- **Nothing removed:** every tile, way in ("water history", "WEIGHT HISTORY") and LOG WEIGHT is unchanged inside it,
  one tap away. History, correction and logging paths are untouched.
- **The dashboard is unchanged.**

## SHORTCUT-GRID-001 — shortcut grids follow their own width (owner approval 2026-11-14)

Gavin approved it as the second post-BODY follow-up.

- **What changed:** DATA's and MORE's shortcut grid (`.sys-area-nav`) and YOUR LIFE's (`.wl-area-nav`) now choose
  their columns from the area's own width (container queries), not the window's. A wide window can no longer squeeze
  four columns into the phone-width app ("Measur ements").
- **Columns:**
  - **DATA and MORE:** two columns at phone width; four only if the area itself is 760 px or more.
  - **YOUR LIFE:** its six one-word areas stay three across on a phone, as before, which keeps its first task on the
    first screen. Two when the area is under 300 px; six from 1000 px of its own width.
- **Labels:** they break between words only; a single word breaks only if it can't fit at all.
- **Accessibility:** buttons, touch size and keyboard order are unchanged.

## VISUAL-FOUNDATION-001 — BEYOND's visual foundation (owner approval 2026-11-14; slice 1)

Gavin approved a reusable BEYOND visual foundation based on the approved BODY direction. Brief and design language:
[agent/VISUAL-FOUNDATION-001.md](agent/VISUAL-FOUNDATION-001.md).

- **What it is:** BODY-DASH-001's language, extracted unchanged into `src/ui/foundation/`: tokens, the command bar,
  framed panels, source tags, numerals, sparklines and meters.
- **What changed:** BODY uses it, with no visual change. The dashboard's screenshots match master byte for byte; the one
  exception was the order of two habits created in the same millisecond, which varied on master too (fixed in
  VISUAL-FOUNDATION-002). No
  other screen changes in this slice.
- **Colour roles:**
  - red is structure and the one action;
  - your own logs are white;
  - Garmin's watch data is Garmin blue (GARMIN-004);
  - sleep stages keep their stage blues.
  - New colours are tokens first (BRAND-MARK-003).
- **Emblem and skyline:**
  - **Unchanged:** their locked places (BRAND-MARK-003, SUIT-ALIVE-001, COMMAND-CENTER-001's red sky). The guide
    records how they are to be used deliberately later.
  - **New places:** each one needs Gavin's approval in the slice that proposes it. This slice adds none.
- **Later slices:** TRAIN, TODAY, MORE and the cave adopt the foundation one slice at a time, each with Gavin's go.

## VISUAL-FOUNDATION-002 — TRAIN's first view on the foundation (owner approval 2026-11-14)

Gavin: "Start. Keep last session." Brief: [agent/VISUAL-FOUNDATION-002.md](agent/VISUAL-FOUNDATION-002.md).

- **Command bar:** TRAIN opens on the foundation's command bar (TRAIN // STRENGTH, the date and the day's context, from
  BODY's shared rule). The purpose line stays. The bar has no action: START WORKOUT lives on the suggested workout, so
  there is one way to start.
- **Suggested workout:** it keeps its primary-decision frame, suggestion, wording, CHANGE and WHY. Its exercise and set
  counts are foundation numerals.
- **Numbers under it:**
  - **LAST SESSION** (kept, Gavin) shows working sets, template, status, duration and date. Its › opens TRAINING
    SUMMARY's details.
  - **THIS WEEK** shows sessions and working sets by lived-day week, with eight weeks as a white sparkline. Its › opens
    HISTORY.
  - **NEWEST RECORD** shows the latest personal record. Its › opens RECORDS.
  - Only finished sessions with a working set count. With nothing recorded, each panel says so plainly.
- **Switcher:** WORKOUT / HISTORY / RECORDS use mono capitals; the chosen view is underlined in red, as the active tab.
- **Sizes:** the Accessibility rule is amended (see Accessibility); TRAIN follows it.
- **Unchanged:** the live workout, suggestions and Engine, commands, data, the history and records pages, and every other
  screen.

## VISUAL-FOUNDATION-003 — TODAY's first view on the foundation (owner approval 2026-11-14; Protected)

Gavin: "Do all [but] 5. I don't need to be asked if I want to work out today. If I do want to work out I will just
start a work out." Brief: [agent/VISUAL-FOUNDATION-003.md](agent/VISUAL-FOUNDATION-003.md). **Amends TODAY's primary
composition** (FIELD-AUTHORITY-001, LIFE-STATE-001) as follows, and nothing else:

- **Horizon:** the skyline mode header stays TODAY's top. It now carries the date as the foundation's eyebrow
  ("/// WED, OCT 21") above the mode. The red sky keeps COMMAND-CENTER-001's bounded exception.
- **Framed panels:** the operating-state band (with the week strip), the next step and each reading are framed panels:
  cut corners, a 1 px line and the red bracket. The bracket is structure, not an action, so FIELD-AUTHORITY-001's one
  filled red action, and none in calm states, still holds. A recommendation card is its own panel (no second frame).
- **Numbers after the next step:** AT A GLANCE moves directly under the next step (and the after-the-run report).
  - **Unchanged below:** LIFE-STATE-001's order of preparation, routines and YOUR LIFE.
  - **Unchanged in the numbers:** the tiles, their values and wording, pace dimming, BEHIND PACE, Garmin's unusual
    labels and every tap. They are laid out two across.
  - **Garmin blue:** Garmin's readings (steps, resting HR, Garmin sleep) are captioned in Garmin blue (GARMIN-004).
- **Week strip:** cut-corner day cells; today carries the red bracket.
- **No training on TODAY:** there is no workout panel or prompt. TRAIN stays where a workout starts.
- **Empty preparation:** on shift, with nothing to show, the preparation group no longer draws an empty frame.
- **Sizes:** the restyled parts keep the amended 16 px rule, and so does BODY's dashboard now (see Accessibility).
- **Unchanged:** recommendation selection and authority, wording, actions, the check-in path, the day map's marks, the
  band's content, Engine, schema, commands and every other screen.

## VISUAL-FOUNDATION-004 — MORE and THE CAVE on the foundation (owner approval 2026-11-14)

Gavin, on "MORE and the cave … headers onto the same command bar, tiles into framed panels": "Let's get to work. Amaze
me." Brief: [agent/VISUAL-FOUNDATION-004.md](agent/VISUAL-FOUNDATION-004.md).

- **MORE:**
  - the hero is the command bar, with no action of its own;
  - Back up my data, Find anything, the areas grid and every panel below are unchanged;
  - HOW THINGS ARE's status cards are framed panels (amends MORE-HOME-001's look, not its content).
- **THE CAVE:**
  - **Head:** a command bar. The emblem stays in its locked cave-heading place (SUIT-ALIVE-001).
  - **Views:** mono-capital tabs, with the chosen view in red as the active tab.
  - **Framed panels:** every view's blocks. ROUTE's stops, LOG's lines, and BRIEF's poll and after-action table are
    one panel each.
  - **Unchanged:** what every view says, shows and does.
- **Sizes:** sentences in MORE and the cave are 16 px.
  - **One wording split:** VITALS' trend caption becomes a short label ("Last 14 finished days") plus a 16 px legend
    sentence.
  - **Exception, recorded here:** FILE's run table, MONTH's day grid and REVIEW's embedded rotation map keep their
    compact table and chart labels. They are dense data views; a later slice can revisit them.

## METRIC-PAGE-001 — one metric page for a number (Gavin, 2026-11-14)

The pilot was approved for hydration and steps ("Build and validate a reusable metric-detail foundation") and merged
as #519. Slice 2 was approved after it ("Approved and continue working"). Brief:
[agent/METRIC-PAGE-001.md](agent/METRIC-PAGE-001.md).

- **What opens it:** TODAY's tiles and DATA's panels for hydration, steps and resting heart rate, and (slice 4,
  "That's good for me") TODAY's CALORIES tile.
- **What it shows:** TODAY (or LATEST), 7D, 30D and 1Y on lived days, with gaps shown as gaps; your usual; work days
  compared with days off; the source and its freshness; and each metric's existing routes (records and corrections,
  logging, Garmin sync, Alfred).
- **Each metric keeps its meaning:**
  - **Water:** your logs, in white, by the hour. 1Y is the average of logged days.
  - **Steps:** Garmin, in blue, as a running total. 1Y is weekly totals.
  - **Resting heart rate:** Garmin, in blue, one reading a day. 1Y is the average of measured days.
  - **Calories:** eaten (your logs, white) beside burned (Garmin, blue), each with its own coverage, usual and work/off
    split; never added, netted or turned into a deficit. GARMIN-005's other rules hold; its 4W becomes 30D.
- **Sleep keeps `SleepPeriods`,** which does more (period navigation, night evidence, rhythm, logged nights where Garmin
  missed). Slice 3 adds the shell's source line and work days compared with days off, without changing its chart.
- **90-day direction (DIRECTION-90-001, Gavin 2026-11-14: "Approved"):** one line, "Last 90 days: … higher than /
  lower than / about the same as your year's …", from medians of recorded days. Quiet until the records span 180 days.
  Never a score, arrow or judgement. [Brief](agent/DIRECTION-90-001.md).
- **Unchanged:** read only, no Engine input, no new data or schema.



## HABIT-RHYTHM-001 — explicit habit answers and recent history (owner approved 2026-11-14)

Gavin approved the bounded recording/history/correction proposal ("Approved.").
[Brief](agent/HABIT-RHYTHM-001.md).

- The existing habit system gains Done, Didn't do it and Not recorded, a seven-day row and 28-day
  history with work context. No punitive streaks, guilt copy or inferred negative answers.
- Preserve legacy HABIT_SET truth: true is Done; old false was an undo and stays Not recorded.
  New explicit answers are additive, with the existing done boolean retained for compatibility.
  Corrections append at the real recording time, to the selected original lived-day record.
- Existing current-day logging, schedule, archive, Alfred-confirmed marks and DATA routes remain.
  History aligns to local 16:30 days, with recorded work context taking precedence, then confirmed
  exceptions, then labelled planned fallback. Missing day records stay visible and unrecorded: browsing fabricates no day or answer.
- Existing past days can be corrected. Calendar gaps with no original BEYOND day have no correction
  target and are read-only; creating historical day lifecycle records is outside this objective.
- Quit tracker unchanged. Reminders, new schedules, health correlations and recommendation changes
  are deferred and receive no implementation authority from this approval. No schema/backup/provider
  change or new dependency; foundation identity, emblem and primary tab composition remain.


## GYM-UPGRADE-001 — live workout recording and honest recap (2026-11-14)

**Owner authorization:** Gavin approved clearer normal/Gym workout execution, optional “how many reps left” recording, warm-up/working labels and a finish compared with the previous session. CSV remains deferred.

Working sets are the default. Additional warm-ups leave the prescribed working slot open and remain visible/undoable history, excluded from working counts, volume, records, trends and rotation evidence. Historical sets without a kind remain working sets. Optional integer reps left is 0–10: blank is unknown and 0 means none left. Previous effort is never copied implicitly. Effort is recording only and must not change recommendations without a separate owner decision. The recap compares matching actual lifts in the same template and STANDARD/REDUCED variant, labels a prior partial, excludes changed lifts and presents weight × reps as volume rather than a strength score. Existing training workflows and visual identity remain authoritative. No schema, dependency or provider expansion.

## TARGET-PROPOSAL-001 — a weekly calorie proposal you save or keep (Gavin, 2026-11-14: "Approved")

[Brief](agent/TARGET-PROPOSAL-001.md). Protected: amends NUTRITION-003's "no formula" and Drop 6's "nothing reads the
estimate".

- **Where:** the weekly check-in, CALORIES FOR THIS WEEK, after EXPENDITURE. Nowhere else.
- **The number:** the middle of the weight-trend burn estimate, moved by the operator's weekly rate (% of bodyweight ×
  current weight × 3,500 / 7) toward the goal weight; holding within 1 lb of it. Capped at 1,000 kcal a day under and
  500 over the burn, never below 1,500, moved at most 150 kcal a week from the current target, rounded to 50. Within 50
  of the aim it says the target already fits.
- **Choice:** SAVE writes the calorie target through the existing targets save with UNDO; KEEP / NOT NOW changes
  nothing. No record of the choice is stored, and nothing reminds.
- **Abstains** without the burn estimate, a goal weight, a weigh-in, or (when the goal is more than 1 lb away) a weekly
  rate, and says which.
- **Never:** Garmin's burned estimate as an input (GARMIN-005 unchanged); deficit, surplus, net, remaining or "left"
  wording; automatic targets; macro or protein changes; Engine or recommendation input.
- **TARGET-PROPOSAL-002 (Gavin, 2026-11-15):** the floor is the operator's own setting in TARGETS (default 1,500,
  1,000–4,000), and the proposal never goes below it; with a target under the floor the step starts from it. The
  current weight is this week's average or a weigh-in from the last 14 days, shown with its source. Under a cap the
  shown weekly change is the capped one.
- **Owner direction (2026-11-15):** "I want Beyond to be smart and act like a coach or nutritionist or weight management
  professional." Future proposals build toward this; each new capability is still approved by Gavin.

## FOOD-SOURCES-001 — where your calories and protein came from (Gavin, 2026-11-15: "I approve food source as the next objective")

[Brief](agent/FOOD-SOURCES-001.md).

- **Where:** the calories metric page (7D and 30D) and BODY's YOUR PROGRESS for meal calories and protein (over the
  chosen range).
- **What:** WHERE IT CAME FROM, the top five sources by total with share and times logged, then the rest together; a
  row opens its lived days, and in BODY a day opens its records.
- **Rules:** corrected values, undone meals left out; a saved meal is one source even if renamed, a typed meal groups
  by name; finished lived days only; missing days left out and counted, never zero; read only.
- **Never:** judgement of foods, suggestions to cut or avoid, Engine or recommendation input.

## WEEK-PLANNER-002 — actionable week from existing plans (2026-11-14)

Gavin selected the week planner after the proposal to bring shifts, commitments and workouts together and make rearranging an overloaded week easy. The bounded implementation reuses Week Ahead, work-context precedence, the operator’s programme and canonical task/calendar readers. Inside Plan Today, seven local dates show work provenance, distinctly assigned versus suggested workouts, planned tasks, deadlines and saved calendar freshness. Counts describe known items, not hours available or a capacity grade. Shifts retain 16:30 lived-day ownership; tasks/calendar retain calendar dates with an explicit explanation.

An explicit task move changes plannedAt only, through the existing intent command within its atomic gateway. Due date, recurrence, status and mission rules are preserved; stale/closed/archived tasks or dates outside the acquired transaction’s current seven-day window are rejected. No automatic scheduling or new recommendation rules; no per-date workout overrides, schema, provider or dependency change. Existing task-detail completion/release and all prior Plan Today views remain. Drafts keep their intended date across midnight and require explicit reselection; unavailable context is not an empty day, and a saved move remains saved if its follow-up read fails. Independent exact-head review and green CI precede Gavin’s separate merge decision.

## TIMELINE-EDIT-001 — fix a meal or water entry where you see it (Gavin, 2026-11-15: "Approved.")

[Brief](agent/TIMELINE-EDIT-001.md).

- TODAY's timeline list (EDIT › on meal and water items) and the food diary's rows open one sheet for the entry:
  CHANGE TIME, EDIT AMOUNT, REMOVE (confirmed).
- Every fix is the existing append-only correction, retime or removal; HISTORY keeps the original. Times stay inside
  their lived day. No Engine, schema, command or event change.

## ALFRED-FIX-001 — Alfred and the free helper fix a logged entry (Gavin, 2026-11-15: "Approved."; Protected)

[Brief](agent/ALFRED-FIX-001.md). Extends ALFRED-001's cards; Alfred still never writes.

- Alfred reads the current and previous lived day's meal, water and protein entries with ids (`day_entries`) and
  proposes `fix_entry`: move to a time, correct the amount, or remove. The free helper proposes the same from plain
  words with no AI call.
- BEYOND fills every fix card from the record (the real before and after); a wrong id or impossible time is never a
  card. SAVE re-checks the record, refuses if it changed since, and runs the existing retime, correction or removal.

## DOCTRINE-ALFRED-001 — the Doctrine records that Alfred is part of BEYOND (Gavin, 2026-11-15: "Approved the doctrine")

The Operator Interface Doctrine's 2026-10-09 "smart by design, AI optional; an AI Advisor is not required" note is
replaced by RULES-2026-10-31, already in PRODUCT_DIRECTION: Alfred (Claude) is part of BEYOND, answers from the records,
never invents facts and proposes changes the operator confirms; the deterministic Engine keeps recommendation
authority; BEYOND works fully without him. No behaviour changes: this aligns the constitution with the ruling.

## BEYOND-4.0 — "The Chief of Staff" (Gavin, 2026-11-15: five decisions)

[Master brief](agent/BEYOND-4.0.md). Gavin asked for "a pretty big transformation" and ruled:

1. **The Engine learns** ("Yes. I want it to learn."): adaptive, deterministic, explained rules from his own history;
   evidence and sample sizes shown; abstains when thin; suggests, never changes a record. Protected per change.
2. **Coaching, Gavin keeps the final say:** BEYOND and Alfred may suggest with reasons; every change is confirmed.
3. **TODAY may be redesigned** as a mission briefing, previewed on his phone before it replaces the current TODAY.
4. **Photos only for progress pictures of himself:** no meal-photo logging. Alfred may describe change between two of
   his progress photos only when he taps to ask; body photos are never sent automatically or kept outside the phone.
5. **Proactive notifications, at most 3 a day**, each kind easy to turn off.

Releases a (foundation + zero-effort input) → b (coach brain) → c (self-running week) → d (mission briefing), each with
its own PRs, review where Protected, and Gavin's merge.


## BEYOND 4.0-b slice 2 — one optional coach suggestion (owner-approved 2026-11-15)

Under the primary Engine recommendation, never above it: today's lift advice, then a finished experiment awaiting verdict, a changed weekly calorie proposal, then DELTA's test offer. One card only; no candidate means no card. REVIEW opens its existing confirmation flow; no write or acceptance occurs on TODAY. SKIP is phone-local and evidence-bound. Hide while an active workout/reset/shift-down owns the operation. This approved secondary surface does not change Engine arbitration or reorder primary navigation.

## ALFRED-TOOLS-001 — one tool registry; Alfred proposes what BEYOND can already do (Gavin, 2026-11-15)

Gavin, 2026-11-15, 04:26 CT: "Start with missions 1 and 2 (tool registry + shift correction)." [Brief](agent/ALFRED-TOOLS-001.md).
Every Alfred and free-helper card kind lives in one typed registry (tool, checks, fill-from-record, card line, guard,
command, undo). Alfred may now propose protein, a time on food/water/protein, sleep/weight correction and removal,
today WORK/OFF, a future overtime/time-off/swap, a next-shift handoff note, a task dropped or waiting, a habit done and
a list item. Every one is still a card he confirms; BEYOND fills cards from the records, never Alfred. When no tool
fits, Alfred says what BEYOND can't do yet instead of only refusing.

## ALFRED-ACT-001 — low-risk logging may run immediately with UNDO (Gavin, 2026-11-15; built by ALFRED-ACT-001)

Gavin, 2026-11-15, 04:26 CT: "Yes, low-risk logging runs immediately with undo." Recorded now; built later as its own
Protected objective. Intent: for a clear, explicit command, a small set of reversible logs (to be named in that brief:
e.g. water, food, protein, weight, a habit or routine tick) may save at once and show UNDO plus a HISTORY record instead
of waiting for SAVE; everything else stays one-tap confirm, and Engine decisions are never Alfred's. Until that
objective ships, every Alfred change remains confirm-first. **Conflict to resolve in that objective:** the Doctrine
(`OPERATOR_INTERFACE_DOCTRINE.md`, "proposes changes the operator confirms") and BEYOND-4.0 decision 2 ("every change is
confirmed") must be amended in their own text in the same Protected PR, with the exact list of immediate actions.

**Built (ALFRED-ACT-001, [brief](agent/ALFRED-ACT-001.md)); the conflict above is resolved** by amendments in the
Doctrine and BEYOND-4.0 decision 2. Locked:

- Immediate with a 10-second UNDO, per the registry's `autonomy`: water, a meal, protein, weight, a habit done, a set
  into the workout in progress. Nothing else; sleep, shift marks, schedule, tasks, memory, collections, handoff notes,
  `correct_log`/`remove_log`/`fix_entry` and every edit of an existing record stay one-tap confirm.
- Only when clear: no time named; an ordinary amount; a meal only from his saved meals (never Alfred's estimate; a
  new food keeps its card and SAVE + REMEMBER MEAL); a weight within 10 lb of his last; a habit not already done; the whole message understood; not
  repeated in the message. Otherwise the card, as before. Alfred and the free helper follow the same rule.
- UNDO is the record's existing append-only reversal (void, the habit's earlier answer, TRAIN's set undo), survives
  backup, and is available only inside the window, which holds while UNDO is hovered or focused. After it the entry
  stays and is changed through LOG or HISTORY.

## WORK TRANSITION amended — explicit shift start/end corrections (SHIFT-CORRECT-001, Gavin, 2026-11-15)

Gavin, 2026-11-15, 04:26 CT, after WORK ENDED had been recorded at 04:20 while he was still working ("Im still working
till 0600. Fix my log"): "Yes, amend WORK TRANSITION to allow explicit shift start/end corrections."
[Brief](agent/SHIFT-CORRECT-001.md).

- Unchanged: a shift's start and end are never inferred from time, schedule, GPS, inactivity or any hidden signal, and a
  day has at most one effective work-ended fact.
  **Amended 2026-12-28 (GRAYSON-SHIFT-TIMELINE-001, Gavin: "Build the shift timeline"; on the mockup, "I approve. Make it
  happen."):** his saved schedule now records the start at the scheduled start and the end at the scheduled end when
  nothing was tapped by then, each marked "by schedule". A tap still records the real time, and these corrections fix a
  schedule mark the same way. GPS, inactivity and hidden signals still never infer either.
  [Decision](decisions/GRAYSON-SHIFT-TIMELINE-001.md).
- New: the operator may explicitly **change the time** of a recorded start or end, **reopen** a shift marked ended, or
  remove a start marked by mistake (while no end is recorded). Each is an append-only correction naming the original
  (WORK_PERIOD_RETIMED / WORK_PERIOD_VOIDED); HISTORY keeps both. A corrected time stays inside the lived day, is never
  later than now, and keeps start before end. A shift that hasn't ended yet is reopened, then marked WORK ENDED when it
  does.
- Every reader (TODAY, the brief, post-shift, the sleep draft, the Engine day ledger, Alfred's context) uses the
  corrected value.
- Where: EDIT › on the work mark in TODAY's timeline (SHIFT sheet), Alfred's `shift_fix` card, and the free helper
  ("still working till 0600", "got off at 05:45"). Always one explicit confirm.
- What it can't undo: an automation that already ran (the IFTTT "work ended" webhook); the card and sheet say so.

## BRIDGE-NOTIFY-001 — key-moment alerts: 3 a day, kinds off, quiet hours (Gavin, 2026-11-15)

Implements BEYOND-4.0 decision 5 for the existing Health Bridge moments. [Brief](agent/BRIDGE-NOTIFY-001.md).
At most 3 alerts per lived day; when more are due, BEFORE SHIFT, then SHIFT'S DONE, then TASK DUE, then WAKE win,
earlier first within a kind. Each kind can be switched off and there are owner-set quiet hours (MORE → Work Schedule);
nothing sounds inside a scheduled shift. Day off rides on the last shift's SHIFT'S DONE; plan-to-confirm moments wait
for a new kind. No new alert kinds; settings sit on the schedule row and travel with backups. The phone keeps a
four-week plan and re-arms it in the background; changes reach it at the next SYNC GARMIN.

## SLEEP-DEBT-LEARNED-001 — sleep owed against your own usual sleep, not 7 hours (Gavin, 2026-11-15)

Gavin chose ranked item 2 ("Measure sleep debt against your own learned sleep, not a fixed 7 hours").
[Brief](agent/SLEEP-DEBT-LEARNED-001.md). Supersedes ALFRED-004's "sleep owed against 7 hours" for the owed figure.

- Each of the last 7 lived days with sleep logged is judged against the **low end of your usual main sleep for that
  kind of day** (work or off), the same personal baseline Weekly shows (56 days, at least 10 of the kind). Below it
  owes the difference; at or above owes nothing and repays nothing.
- **Still learning** while a kind has fewer than 10 days: those nights aren't counted, and with none counted there is
  **no figure** (never a 7-hour fallback). Every readout shows the targets and how many days each is based on.
- MONTH, the energy forecast and Alfred's context use it; the recovery-sleep offer keeps its one-hour threshold on the
  learned figure and is not offered while still learning. The Engine does not read it. The month grid's short-night
  underline stays on the 7 h guideline, labelled as such.
- FOLLOWUPS-001 (from #555's review): only a day with **main sleep** logged is judged. A day with only a nap logged is
  not measured against a full night; it is listed as not counted, as the baseline leaves it out. Naps on a judged day
  still count toward the night.

## WORK-RUN-REDRAFT-001 — offer a fresh work-run draft when something changes (Gavin, 2026-11-15)

Extends 4.0-c's work-run draft journey. [Brief](agent/WORK-RUN-REDRAFT-001.md). Plan Today → Week planner offers
DRAFT FRESH RUN PLAN when the latest saved work-run note no longer matches: a covered date (today onward, within seven
dates) now has different work/off context or shift start (a confirmed extra shift included, also on the days off
before the note's first day), or the existing two-short-main-sleeps guidance first judged its nights after the note
was saved. The offer only offers: the existing replace warning protects unsaved edits, a new note is saved only on CONFIRM SAVE PLAN NOTE, and old notes are never edited.
NOT NOW lasts until the change changes. No TODAY hint, notification, Engine or schema change.

## CAPTURE-PARITY-001 — turning a capture into a task works the same everywhere (Gavin, 2026-11-15)

Gavin approved the ranked item "Make turning a capture into a task work the same everywhere" (HARVEST-002's best new
refinement). [Brief](agent/CAPTURE-PARITY-001.md).

- Quick capture, Notes Sweep's MAKE IT A TASK and the Capture list's → TASK show one form: the capture's words as an
  editable title, an optional planned day and an optional due date. Nothing is written until CREATE TASK (CREATE PLAN
  ITEM once a planned day is set); cancelling writes nothing. A planned day is never a deadline.
- Notes Sweep keeps its four choices (2026-10-04 ruling); MAKE IT A TASK now asks first instead of creating the task in
  one tap. Example: "Renew truck registration" → MAKE IT A TASK → planned Fri, due Mon → CREATE PLAN ITEM.
- The Capture list keeps its detected-date proposal for the due date only, still editable and clearable.
- No schema, Engine, event or notification-kind change; every path uses the existing `convertCaptureToObligation`.

## DRAFT-RECOMMENDATION-001 — provisional guidance before check-in (Gavin, 2026-11-19)

Gavin approved the HARVEST-003 pre-check-in draft and explicitly approved the bounded objective again. [Brief](agent/DRAFT-RECOMMENDATION-001.md).

- TODAY may replace its generic no-recommendation guidance with one clearly labelled, unsaved starting point from recorded evidence. Existing unresolved post-shift context takes precedence; otherwise the existing personal two-short-main-sleeps signal may provisionally suggest recovery. Thin evidence stays quiet. No subjective check-in answer or capacity is inferred.
- This narrowly extends SLEEP-ENGINE-001 before check-in, not its confirmed GREEN reduced-session rule or any canonical evaluation priority. After the operator submits a real check-in, existing evaluation decides final guidance; RED still wins.
- The draft’s action opens the existing check-in, where the operator confirms or adjusts how he feels. Viewing the draft/opening the form saves nothing. No directly executable or persisted recommendation is created. The neutral standalone check-in prompt stays hidden while the draft supplies that action; existing fallback/manual operation remains available otherwise.

## PROJECT-GRAYSON-VISION-001 — Life OS destination and companion relationship (Gavin, 2026-11-19)

Gavin approved the canonical destination and exact identity structure:

> **BEYOND is what we built. Project Grayson is what it is becoming. GRAYSON is the Life OS. Delta
> is the companion intelligence inside it.**

- **Current versus destination:** the functioning app remains BEYOND and its implemented intelligence
  remains Alfred until separately approved changes ship. No piecemeal runtime rename follows from
  this decision. Public/commercial naming receives later legal and originality review.
- **Relationship:** Gavin is the operator; GRAYSON is the connected capability or suit; Delta
  understands the field, remembers the mission, prepares options, helps operate approved capability,
  and learns through corrections and outcomes. Gavin retains final authority. Delta respects an
  override without concealing its evidence-based disagreement or material consequence.
- **Earned challenge:** ask when context is unclear; identify repetition; challenge calmly when the
  evidence supports avoidance; examine the plan, obstacle, priority, or goal when repeated prompting
  fails. The strength of the challenge cannot exceed the evidence. No guilt, excessive positivity,
  inspirational language, badges, streak pressure, nagging, or character verdicts.
- **Difficult periods:** several days of declining mood, feeling overwhelmed, or Gavin explicitly
  saying he cannot manage the normal plan activate a shorter reality path. Believe him in the moment;
  study the pattern later. Mental-health capability supports reflection and appropriate help but does
  not diagnose or replace professional care.
- **Whole life:** work and time off, family, rest, enjoyment, health, relationships, home, maintenance,
  growth, and difficult periods are equal parts of the Life OS. The system must not treat non-work time
  as unused productivity capacity.
- **Inspectable learning:** Delta states what it thinks it is learning. Gavin can confirm, correct,
  narrow, contest, defer, or retire it. Consequential learnings retain source, evidence, recency,
  confidence, context, and correction routes; no hidden personality model.
- **Design freedom:** Gavin is open to a substantial redesign or reimagining when it better serves the
  approved destination. This permits proposals and prototypes inside an approved objective, not a
  standing primary-navigation, visual-identity, semantic, or implementation change.
- **Authority:** [`PROJECT_GRAYSON_VISION.md`](PROJECT_GRAYSON_VISION.md) is the full destination
  blueprint. It guides future briefs but authorizes no build by itself.

## GRAYSON-EVOLUTION-RULE-001 — BEYOND is the functioning foundation (Gavin, 2026-11-19)

Gavin approved the following permanent evolution rule:

> **BEYOND is the functioning foundation of GRAYSON, not disposable scaffolding. No proposal begins
> from a blank canvas. Every proposed change must first establish repository truth, identify what
> should be preserved, and explain how the existing system can be connected, deepened, reframed or
> carefully adapted toward the approved Project Grayson vision. External products and open-source
> systems are research donors, not replacement templates. Replacement requires evidence that
> evolution is insufficient, a preservation and migration plan, and Gavin’s approval wherever a
> protected boundary is involved.**

- **Proposal standard:** every GRAYSON proposal begins with verified current capability and states
  the continuity from BEYOND foundation to proposed evolution and operator benefit.
- **Research boundary:** external products and open-source systems may supply proven patterns,
  architecture, or legally reusable primitives; they do not supply product authority or justify
  inheriting another product's assumptions.
- **Replacement burden:** replacement is not forbidden, including substantial redesign when it is
  better. It must show why connection, deepening, reframing, or careful adaptation is insufficient,
  what capability and data survive, how migration remains safe, and which Protected approvals apply.
- **No implementation authority:** this ruling governs future proposals and objectives. It does not
  authorize a redesign, runtime rename, replacement, migration, or product-code change.

## LIVED-DAY-ORIENT-REFINE-001 — opening relationship and adaptive command (Gavin, 2026-11-19)

After the first Orientation design merged as PR #587, Gavin reviewed its protected experience choices
and approved these refinements as documentation-only:

- Deliberately pressing `START DAY` opens Orientation automatically; immediate exit remains available.
  If another action already began the day, Orientation remains an optional, non-interrupting invitation.
- Check-in improves Orientation but never gates it. Missing subjective context reduces Delta's certainty,
  not Gavin's access or control; mood, stress, energy, and capacity are never inferred from biometrics.
- The opening hierarchy is **Situation → You → Delta → Recommendation → Supporting actions → Release**.
  Show at most one primary recommendation and two supporting actions, and show fewer or none when the
  evidence does not justify priority.
- Delta uses adaptive analytical command: concise by default, explanatory when a tradeoff matters,
  direct when evidence and consequence are strong, and gentler around uncertainty or vulnerability.
  Directness may rise with evidence and consequence; certainty may not exceed the evidence. Once Gavin
  makes an informed decision, Delta respects it unless material circumstances change.
- Workdays protect operational readiness. Days off are purpose-first: rest, family, enjoyment,
  maintenance, progress, or intentionally open time are valid, and unallocated time is not a problem
  to fill. Difficult days protect essentials and reduce load without diagnosis or character judgment.
- One difficult submitted check-in may change today's load. A supported sustained pattern may increase
  Delta's concern. Gavin explicitly saying he cannot manage the normal plan permits immediate reduction
  without waiting for a trend. Crisis behavior requires a separate safety-reviewed objective.
- Orientation remains read-and-route, local-first, and usable without an automatic model call. It never
  silently reschedules, cancels, accepts, completes, or transmits anything.
- The new primary-recommendation destination is not current Engine behavior. A future Protected objective
  must explicitly adjudicate its relationship to Engine guidance, the pre-check-in draft, preparation,
  commitments, and training; no competing authoritative answers or hidden priority change.

Canonical detail: [`LIVED_DAY_ORIENTATION_DESIGN.md`](LIVED_DAY_ORIENTATION_DESIGN.md). This ruling
authorizes no implementation. The next proposed step is a separately approved phone-first prototype/
visual checkpoint.
## 2026-11-20 — GRAYSON-GUIDED-START-001: guided understanding is optional and explicitly confirmed

**Protected owner authorization.** **A PLACE TO START** and **What BEYOND should remember** evolve
into one optional phone-first teaching journey. It begins from a small useful subject, asks one
question at a time, exposes related confirmed memory, and shows the exact proposed understanding
before retention. Gavin may change it, postpone it or leave; direct tools and the existing memory
editor remain available.

Only **CONFIRM & REMEMBER** may use the existing confirmed-memory command. Draft answers and proposed
words are not records. Confirmed understandings retain operator provenance, correction/retirement
history and existing sharing boundaries; they do not automatically alter Engine guidance, plans,
recommendation semantics or Mission authority. This slice adds no provider, autonomous inference,
hidden profile, schema or primary-navigation change. Mounted-session resumption does not establish a
new persisted guided-session contract.

## 2026-11-20 — GRAYSON-TRAIN-INTELLIGENCE-001: guided training with restrained adaptation

**Protected documentation/design-only owner authorization.** The canonical design is
[`GRAYSON_TRAIN_INTELLIGENCE.md`](GRAYSON_TRAIN_INTELLIGENCE.md). It refines, rather than replaces,
the merged Integrated Health Mission and current TRAIN implementation.

- **Programme identity:** a sequenced three-day full-body A/B/C Mission, not fixed weekdays. A
  permanent balanced foundation remains beneath zero-to-three owner-selected emphasis areas.
- **Training Emphasis Rule:** focus runs in four-to-six-week blocks. Weekly flexibility may move,
  reduce or temporarily substitute work; it changes dosage, not programme identity. Gavin chooses a
  new emphasis.
- **Calibration:** the first exposures learn conservative working loads through preparation sets and
  explicit feedback, not guessed loads or a forced maximum test. Proposed understandings remain
  inspectable and owner-controlled.
- **Delta Training Intervention Rule:** Delta stays quiet after normal sets; speaks briefly when
  recorded evidence justifies an adjustment; responds immediately to reported pain or safety; gives
  detail on request; and consolidates proposed learnings after the workout. It never claims to have
  observed technique without an authorized observation source and never diagnoses pain.
- **Adaptation:** change the smallest supported variable. One poor session ordinarily holds. Stalls
  require multiple comparable exposures and context; associations do not become causes. Current
  Engine progression, REDUCED/RECOVERY and programme-selection semantics remain authoritative until
  separately amended.
- **Progress:** TRAIN Progress and Direction composes the Mission, current emphasis, four performance
  tracks, strength/coverage, consistency/recovery and one inspectable Delta assessment. A muscle map
  navigates anatomy and planned/completed coverage; it does not claim hypertrophy. Estimated 1RM is
  never presented as an observed test.
- **Scope boundary:** exercise demonstrations are deferred. This ruling authorizes no code,
  navigation, schema, provider, dependency, programme activation or recommendation change.

## 2026-11-22 — GRAYSON-TRAIN-SEQUENCE-ACTIVATE-001: owner-confirmed sequence, derived position

**Protected owner authorization.** Gavin may activate exactly three existing active custom workout
templates as one explicitly reviewed A → B → C sequence. The programme stores the confirmed member
identity and exact reviewed content in the existing `TRAIN_PROGRAM_SET` revision chain; it does not
add a table or mutable position cursor. The next member is derived from the activation revision and
causally ordered recorded workout outcomes.

- STANDARD completed with at least one working set advances; STANDARD partial holds.
- REDUCED completed or partial with at least one working set advances.
- RECOVERY, abandoned, zero-working-set and non-member sessions hold. An explicitly completed
  out-of-order member advances from that member.
- Dates never advance the sequence and missed time creates no catch-up debt. Sequence selects the
  workout identity; existing capacity and RED override authority still select or guard its form.
- Changed, archived, missing or causally incomplete member evidence pauses guided START NEXT and
  explains why. Direct owner workout choice remains available.
- Activation, replacement, undo/prior restoration and deactivation are explicit stale-write-guarded
  owner actions. Existing weekday and WORK/OFF modes, history, progression and backup compatibility
  remain supported.

This ruling does not authorize linked short/home variants, programme adaptation, Week Planner/Week
Ahead changes, exercise-content changes, schemas, dependencies, providers or primary-navigation
changes.
