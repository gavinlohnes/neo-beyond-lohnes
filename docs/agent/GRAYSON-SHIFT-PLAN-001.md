# GRAYSON-SHIFT-PLAN-001 — Delta sees tonight's shift plan, the phone buzzes at the caffeine cutoff, and every alert is his to name and time

- **Authorization:** Gavin, 2026-11-29 21:17 CT, answering "Should both go on the 1.1 list?" about (1) Delta seeing
  tonight's shift plan and (2) a buzz at the caffeine cutoff: **"Add both"**. Both came from the Round 3 night-shift
  research triage (`ROUND-3-NIGHTSHIFT-triage.md` in the project's research folder, rows 2 and 5), which found the app
  already works out the cutoff, nap and sleep windows but Delta never sees them and nothing alerts at the cutoff. His
  standing rule: **"I should be able to edit and tweak or correct everything in this app."** At 21:24 CT, asked whether
  the buzz should take the "Up for the shift?" slot or the daily cap should rise to 4: **"Raise cap to 4. I'd also like
  them to be adjustable and customisable. Like I can change the name and times."** That second sentence is Part C.
  Merging this brief approves the defaults below.
- **Lane: PROTECTED.** Part A adds a section to the shared context projection (`src/application/operatorContext.ts`), a
  context contract (OPERATOR-CONTEXT-002A). Part B adds an alert kind and changes the notification contract for that
  kind, raises the daily cap from 3 to 4 (BRIDGE-NOTIFY-001, decision 5, on his word above), the same lane
  GRAYSON-WINDOW-ALERT-001 took. Part C adds optional fields to the stored key-moment settings. No new table, domain event,
  Dexie version, Engine input or Health Bridge change. Gavin merges after green CI and a fresh-context reviewer's
  exact-head PASS posted on the PR.
- **Starting commit:** latest `origin/master` after L3 (GRAYSON-LABEL-SCAN-001) merges. Re-fetch before starting.
  Written against `6866610`.
- **Builder:** Claude Code, Delta-track (the "Project Grayson codex notes" chat). Branch
  `claude/grayson-shift-plan-001`. **Reviewer:** a fresh-context reviewer, not the builder. **Two PRs:** L4a is Parts A
  and B; L4b is Part C, on top of L4a. Part C touches every alert kind, so it gets its own PR and review.
- **Order:** row L4 in the Launch 1.1 table of [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md), after L3. One builder at a
  time (Gavin, Nov 27: "one at a time").
- **Reused later:** the 1.1 lift-timed fasting row (not briefed yet; Gavin: "I want to set the time and Delta is smart
  enough to plan the fasting start and end time appropriately") needs the same numbers. Part A's one read is the source
  it uses. Build it so it can.

## Objective and benefit
Checked in code at `6866610`:

- ROUTE's shift sleep plan (`src/application/shiftSleepPlan.ts`, CIRCADIAN-SPIKE-001, FLIP-PLAN-001, C4.4) works out,
  for the next shift: a caffeine cutoff counted back from his usual post-shift sleep (Garmin rhythm) or the shift's end,
  a pre-shift nap window, his first sleep after a run, sunglasses on the way home, a train window before the shift, and
  a "protect sleep" card after a hard or late session. Each card names its rule, source and what it assumed. The cutoff
  is his to set, 3 to 12 hours (`CaffeineCutoff.tsx`, `sleepPlanSettingsValidation.ts`; default 6 h).
- **Delta sees none of it.** `operatorContext.ts` gives Delta the shift times ("Today's shift forecast") but no cutoff,
  nap, sleep window, light card or train window. Delta's own "Plan my flip" chip (`AlfredSheet.tsx`) asks about caffeine
  and light without the data. So "when do I stop coffee tonight?" makes Delta guess while the app already knows.
- **Nothing alerts at the cutoff.** It shows on ROUTE's card, Orientation's runway (`orientation.ts`) and the energy
  curve (`TodayEnergy.tsx`). SAVE adds a plan item (`saveShiftPlanCard`), never an alert. The phone's key-moment alerts
  (`src/application/bridgePlan.ts`, BRIDGE-MOMENTS-001 / BRIDGE-NOTIFY-001) have no caffeine kind.

After this: Delta answers caffeine, nap, sleep, light and training-time questions from the same numbers ROUTE shows,
and his phone buzzes once at the cutoff on work nights, phone locked, through Health Bridge's existing alerts.

## Part A — Delta reads tonight's shift plan
1. **One read.** A new `read("Tonight's shift plan", ...)` section in `operatorContext.ts`, right after "Today's shift
   forecast", from `getShiftSleepPlan(now)`. Nothing when the plan is null (no saved schedule, or no shift within 24 h).
2. **What it says.** One `SHIFT PLAN:` line per card, plus the windows, in the cards' own words and times: the cutoff
   with its hours and whose number it is ("6 h, BEYOND's default" or "8 h, his setting"); the nap window; his usual
   post-shift sleep window and its basis (Garmin rhythm or past runs); first sleep after the run on a last night; light
   on the way home; the train window; the protect-sleep card when present. Each line keeps the card's `basis` and source
   label, so Delta can say where a number came from.
3. **How Delta uses it.** The line tells Delta these are guidance he can change, not medical advice; to use these times
   rather than generic hours; to say which numbers are his own settings; and that his cutoff is changed in ROUTE's
   caffeine card. Delta never says he did or didn't follow a card (BEYOND records no light, and caffeine only once
   CAFFEINE-LOG-001 lands).
4. **Same numbers everywhere.** No new rule. The section is derived on read from the plan TODAY and ROUTE already use,
   so Delta, ROUTE and the energy curve can't disagree.
5. **Privacy and history.** It is operational context, not personal context, so it follows the operational rules of
   OPERATOR-CONTEXT-002A unchanged. It does not count as an outside record change for GRAYSON-DELTA-FIX-001's history
   rule (it is derived, not recorded).

## Part B — a buzz at the caffeine cutoff
1. **One cutoff rule.** Pull the CAFFEINE card's cutoff instant into a pure exported helper
   (`caffeineCutoffAt(shiftEnd, rhythm, hours)`): his usual work-day sleep start when it begins within 12 h of the shift's
   end, otherwise the shift's end, minus his cutoff hours. The card and Part B both call it. The card's output does not
   change (existing tests stay green).
2. **The alert.** A new key-moment kind `CAFFEINE_CUTOFF` in `bridgePlan.ts`, one per work shift in the 28-day horizon,
   at that shift's cutoff. Title "Caffeine cutoff". Text: "No more caffeine tonight. You usually sleep at 07:10." (or
   "…before the shift ends at 06:00." without enough Garmin nights). Tap opens TODAY (`go: ""`). The Bridge already shows
   any kind with its title and text, so no Bridge change and no new Bridge build.
3. **On by default, one switch.** It is on (he asked for it). It gets its own switch in KEY-MOMENT ALERTS
   (`src/ui/screens/more/KeyMomentAlerts.tsx`, `KEY_MOMENT_KINDS`), like WINDOW_OPEN. ROUTE's caffeine card shows one
   line under the hours: "Buzz: on · reaches your phone at the next SYNC GARMIN", or why it won't ("off", "in your quiet
   hours", "the day's 3 alerts are full"), using the same contract check as REMIND-AT-001's `reminderAlert`.
4. **Editable.** The time follows his cutoff hours (3 to 12 h, already his). Changing the hours, the switch or his
   schedule reaches the phone at the next SYNC GARMIN, the same as every other key moment; the card line says so.
5. **On the clock.** The cutoff nearly always falls inside his shift, and quiet-on-the-clock drops those. CAFFEINE_CUTOFF
   alone is exempt from quiet on the clock (his Nov 24 pick: phone allowed on shift). His own quiet hours still apply.
6. **The cap rises to 4.** `MAX_PER_DAY` goes from 3 to 4 on every lived day (his "Raise cap to 4"). A work night then
   has room for WAKE ("Up for the shift?"), BEFORE_SHIFT, SHIFT_DONE and the cutoff, so nothing he gets today is pushed
   out. `KIND_PRIORITY` becomes BEFORE_SHIFT, SHIFT_DONE, CAFFEINE_CUTOFF, TASK_DUE, WAKE, WINDOW_OPEN, which only matters
   on a day with five or more. Every place that says "3 a day" (KeyMomentAlerts.tsx, `describeReminderAlert`'s cap line,
   the WINDOW_OPEN note) says 4.
7. **Calm.** One buzz per work night, never repeated, never on a day off, no sound. Nothing sent off the phone.

## Part C — every alert is his to name and time (L4b)
Today each kind has a fixed title, text and time (`planCandidates` in `bridgePlan.ts`): WAKE 3 h before the shift,
BEFORE_SHIFT 30 min before, SHIFT_DONE at its end, TASK_DUE at its reminder time or 16:00, WINDOW_OPEN at the window's
opening, and (after Part B) CAFFEINE_CUTOFF at the cutoff. He can only turn a kind off or set quiet hours.

1. **One row per alert in KEY-MOMENT ALERTS**, each with: its on/off switch (as today), an editable **name** (the
   notification's title, 1 to 40 characters), an editable **line** under it (0 to 120 characters), an editable **time**,
   and **RESET** back to BEYOND's default for that row. A RESET ALL at the bottom.
2. **Time, in the terms each alert already has**, so it still moves with his shift:
   - Up for the shift and Before the shift: minutes or hours **before the shift starts** (0 to 8 h, 5-minute steps).
   - Shift's done: at the end, or up to 60 minutes **after** it.
   - Task due: the **clock time** used when a task has no reminder time (default 16:00). A task's own reminder time still
     wins.
   - Eating window opens and Caffeine cutoff: at the time, or up to 60 minutes **before** it. The cutoff itself stays set
     by his hours in ROUTE's caffeine card, and the window by the Eating Window; the row says where.
3. **What he sees while editing.** Each row shows its next real time in plain words ("Next: Mon 15:00"), and says when
   it won't fire (quiet hours, on the clock, switched off, day full), reusing `reminderAlert`'s contract check.
4. **Stored with the settings he has.** Optional `custom` entries on `KeyMomentAlertSettings` (per kind: title, text,
   offset or clock), validated in `keyMomentAlertsValidation.ts`; anything missing or malformed reads as BEYOND's
   default for that kind. Backups already carry the row. No new table, event or Dexie version.
5. **The phone.** The plan carries his title and line as the moment's title and text, so the Bridge shows them with no
   Bridge change (it already caps title at 60 and text at 160). Changes reach the phone at the next SYNC GARMIN or the
   plan hand-off, as every key-moment setting does today.
6. **Kept as is:** the cap of 4, quiet hours, quiet on the clock (with Part B's caffeine exemption), priority order, and
   what a tap opens.

## Design and locks
- FIELD-AUTHORITY-001: no new red. The card line and switch are quiet.
- NAV-001: no new tab or screen. The switch goes in KEY-MOMENT ALERTS, the line on ROUTE's caffeine card.
- BRAND-MARK-003: existing tokens only.
- No streaks, scores or "you missed your cutoff" lines anywhere.

## REUSE / OWN / BUILD FROM SCRATCH
- **REUSE:** `getShiftSleepPlan` and its cards, `CaffeineCutoff.tsx`, the key-moment contract (`applyAlertContract`,
  `inQuietHours`, `reminderAlert` as the model for the card line), `KeyMomentAlerts.tsx`, Health Bridge's MomentAlerts.
  WINDOW-ALERT-001 is the pattern for adding a kind. Pattern elsewhere: AfterShift and Arcashift advertise a caffeine
  cutoff tied to planned sleep.
- **OWN:** the context section, `caffeineCutoffAt`, the new kind and its priority, the on-the-clock exemption.
- **BUILD FROM SCRATCH:** none.

## Tests
- Part A: the section appears with a saved schedule and a shift within 24 h, and not otherwise; it carries the cutoff's
  hours and whose number it is; its times equal the plan's cards and `windows`; a last-night plan carries the first-sleep
  card.
- Part B: `MAX_PER_DAY` is 4; a work night keeps WAKE, BEFORE_SHIFT, SHIFT_DONE and the cutoff; `caffeineCutoffAt` matches the CAFFEINE card for rhythm and no-rhythm cases; one CAFFEINE_CUTOFF per work shift
  across the horizon and none on days off; it survives quiet-on-the-clock but not quiet hours or its own switch; on a
  day with five candidates the lowest-priority one waits; changing his cutoff hours moves the moment; the
  settings parse accepts the new kind and an old stored row still parses. The card line for on, off, quiet hours and cap
  full. KeyMomentAlerts and the caffeine card at 320, 360 and 412 px with axe.
- Part C: each kind's custom title, line and time reach the plan's moment; RESET restores the default; out-of-range or
  malformed custom entries read as the default; a task's own reminder time beats the custom default clock; the "Next:"
  line matches the plan; an old stored row with no `custom` still parses.

## Excluded
Adding new alert kinds he makes himself, sounds, changing the cap from his settings, recording caffeine (that is CAFFEINE-LOG-001, log only), any comparison of sleep with and without caffeine, a cutoff
that learns from him, alerts for the nap, sleep or light cards, a Health Bridge change, and any change to how the plan
or its cutoff is worked out.

## Acceptance
On his phone after a SYNC GARMIN on a work day: KEY-MOMENT ALERTS says at most 4 a day and shows a Caffeine cutoff
switch, on, and the "Up for the shift?" alert still comes. ROUTE's caffeine
card says the buzz is on. At the cutoff during the shift, the phone buzzes once with "Caffeine cutoff". Ask Delta "when
should I stop caffeine tonight?" and it gives the same time as ROUTE's card, saying whether 6 h is the default or his
setting. Change the hours to 8, SYNC GARMIN, and the card, the buzz time and Delta's answer all move. After L4b: rename
"Before the shift" and move it to 45 minutes, SYNC GARMIN, and the next one arrives at the new time with the new name;
RESET brings back the default.

## Stop and ask Gavin if
- A cap of 4 still leaves the cutoff out on most work nights.
- Part C seems to need a new table, event or Dexie version, or a Health Bridge change.
- Part A needs a stored table, a new event or a Dexie version.
- The on-the-clock exemption would need to apply to any other kind.

## Decision record
Add `docs/decisions/GRAYSON-SHIFT-PLAN-001.md` with the defaults above and Gavin's authorization line.
