# GRAYSON-TAP-FIXES-001 — First look: a welcome, past meals in FUEL, Settings and Backup up top (row D1b)

- **Authorization:** Gavin, 2026-12-07, 20:33 CT, in his main chat, to sending the tap test fixes for Design 1,
  starting with 1 to 3: **"Send it"**. His goal, his words: **"I want to be sure anyone could open the operating
  system and figure out what it does and how to use it."** Merging this brief approves the slice below, its place in
  the build order and the small amendment to [GRAYSON-NAV-MAP-001](GRAYSON-NAV-MAP-001.md) it names.
- **What it is:** three fixes from a tap test of the live five-tab navigation (D1a, #805 to #807) against
  [Design 1](GRAYSON-DESIGN-002.md)'s slice A baseline (#809, [`docs/design/AUDIT-1.md`](../design/AUDIT-1.md)). Like
  D1a, it is placement and wayfinding only. It pulls nothing else forward from Design 1.
- **Order:** row D1b in [GRAYSON-BUILD-ORDER.md](GRAYSON-BUILD-ORDER.md): **after L11 (GRAYSON-SWAP-SCOPE-001)
  merges, before L12.** L8 keeps its Dec 28 deadline: if D1b hasn't merged by Dec 18, L8 goes ahead of D1b and
  L12. DESIGN-002's "No slice starts until L6b has merged" and "no Design PR while a 1.1 PR is open" do not apply to
  D1b, as for D1a; they still hold for slices B to J.
- **Builder:** Claude Code, "Project GRAYSON TRAIN builder". One builder at a time: it starts when L11 has merged.
- **Lane: PROTECTED** (NAV-002 placement and a new first-open surface). Green CI, a fresh-context reviewer's
  exact-head PASS, **Gavin merges**.
- **Starting commit:** latest `origin/master` when D1b starts. Written against `ed88254` (#810 merged).
- **Branch / PR:** `claude/grayson-tap-fixes-001`, started from `baa14a7` (#812, L11, merged). One PR.

## Operator benefit
Someone opening GRAYSON for the first time is told in one screen what each tab is for and where to start. Gavin
fixes yesterday's meal without leaving FUEL. Settings and Backup are one tap from the top of YOU instead of at the
end of a long scroll.

## What exists on master (`ed88254`, checked in code)
- **No welcome.** On a cold launch the boot sequence (`ui/components/BootSequence.tsx`, once per lived day) cuts to
  the opening tab. The only guide, **A place to start** (`ui/screens/more/GuidedOverview.tsx`, catalog entry `A PLACE
  TO START` in `ui/systemCatalog.ts`, group Settings, `browse: false`), sits in the Settings disclosure at the bottom
  of YOU. The five tab lines Gavin approved in #804 are written only in
  [GRAYSON-NAV-MAP-001, "The five tabs"](GRAYSON-NAV-MAP-001.md#the-five-tabs); no screen shows them.
- **Past meals.** FUEL (`BodyScreen` with `fuelOnly`) shows today's meals; a tap opens the fix sheet
  (`LogEntrySheet`, with fix, time and hold-to-remove plus Undo). FUEL's **Food history** button
  (`App.tsx`, `onOpenFoodHistory` → `showYouHealth`) **switches to YOU** and opens Health history → DAYS
  (`HealthDayBrowser.tsx`). To fix a past meal: FUEL → Food history (now in YOU) → the day → "Recorded entries" →
  FIX = 4 taps to the fix sheet, 5 with the save, and he ends up in YOU.
- **Settings and Backup.** YOU is DATA's dashboard, VIEWS shortcuts and THE CAVE, then the systems part
  (`SystemsHome.tsx`) with its "YOU areas" buttons, search and the groups, with **Settings** and **Backup &
  recovery** last as disclosures (`MoreScreen.tsx`, `menuAreas`). Both are 1 to 2 taps away, but only after
  scrolling past everything else.

## Scope

### 1. A welcome on first open, reachable again later
1. On the **first open on a device**, after the boot sequence, show one **Welcome** sheet over the opening tab. It
   shows **once per device**; Gavin's phone sees it once after this update, so he can check it.
2. Content, short enough to fit one screen at 360 × 640 at default text size without scrolling:
   - one line on what the app is for (his day, food, training and records, built around his shifts). It names no
     app: today the boot screen and page title say BEYOND and a few lines say GRAYSON, which is follow-up 5;
   - the **five tab lines** exactly as approved in GRAYSON-NAV-MAP-001 "The five tabs" (TODAY, FUEL, +LOG, TRAIN,
     YOU);
   - one line on the chat button in the header, called by the label it shows on screen at build time (the Alfred
     and Delta naming is queued follow-up 5, not this slice);
   - one line: everything can be edited, and changes show Undo;
   - two buttons: **A place to start** (opens the existing guide in YOU) and **Got it** (closes).
3. It never shows over a live or resumed workout, a share-sheet entry, a `?go=` shortcut, a Delta deep link or a
   restore. It waits for the next plain open.
4. "Seen" is a per-device setting next to the boot sequence's flag (localStorage), no new table, event or Dexie
   change, and it isn't part of backup.
5. **Reachable again:** YOU → Settings → **How this app works** (2 taps, the first row in Settings after Back up my
   data, which stays first). YOU's search finds it under "welcome", "help", "how it works", "tabs".
6. Home: **YOU** (NAV-002 rule: its tab is named and its path is two taps).

### 2. Past meals fixed inside FUEL
1. FUEL's **Food history** no longer switches tabs. It opens a **food-only history inside FUEL**: a strip of the last
   7 lived days, **with the most recent past day that has food already selected**, and older days by the same date
   control Health history uses.
2. The selected day shows its meals, protein-only entries and water, each one tap to the **existing** fix sheet
   (`LogEntrySheet` in past-day mode: fix the amount, move the time, hold to remove, Undo), the existing **ADD A MEAL
   TO THIS DAY** and the existing **Not fully logged** row. It reuses `getHealthDay` and the same records; it shows
   nothing new and changes no record or event.
3. YOU's Health history (DAYS and GARMIN) is unchanged and keeps every food control it has today.
4. **Tap counts from FUEL:** a meal from the most recent past day: Food history → meal = **2 taps** to its fix sheet
   (3 with the save). Any of the last 7 days: Food history → day → meal = **3 taps** (4 with the save). Today's
   meals stay 1 tap. Before: 4 to the sheet, 5 with the save, and a tab switch.
5. Update GRAYSON-NAV-MAP-001's "Historical food day" row: FUEL / Food history now opens FUEL's own food history;
   YOU still owns the full day browser.

### 3. Settings and Backup one tap from the top of YOU
Settings and Backup & recovery **stay at the bottom of YOU** (D1a's approved layout and NAV-002). Add a way to reach
them fast:
1. **Default (A):** two neutral shortcut buttons, **Settings** and **Backup**, directly under the YOU header, visible
   without scrolling at 320, 360 and 412 px. Each runs the existing `openArea` handler: it opens that disclosure at
   the bottom, scrolls to it and moves focus to it. No red, no new colours, no other order change.
2. **Alternative (B),** only if Gavin picks it on the PR: put the same two as the first two VIEWS shortcuts instead.
3. **Tap counts from YOU, with no scrolling:** Settings = 1 tap; Back up my data = 2 taps (Settings → Back up my
   data); Backup & recovery = 1 tap; How this app works = 2 taps.

## Done criteria (tested in real Chromium, in the style of `tests/browser/Audit.test.tsx`)
Counting follows AUDIT-1's rule: opening a sheet counts as a tap; typing and scrolling don't, except where a row
below says no scroll is allowed.
| Task | Before | After |
|---|---:|---|
| See the welcome on first open | never | shown once, 0 taps; not shown on the second open |
| Open the welcome again | none | YOU → Settings → How this app works, 2 taps |
| Fix a meal from the last day with food, from FUEL | 4 (5 with save), ends in YOU | 2 (3 with save), stays in FUEL |
| Fix a meal from any of the last 7 days, from FUEL | 4 (5 with save), ends in YOU | 3 (4 with save), stays in FUEL |
| Open Settings from YOU | 1, after a long scroll | 1, no scroll |
| Back up my data from YOU | 2, after a long scroll | 2, no scroll |
| Open Backup & recovery from YOU | 1, after a long scroll | 1, no scroll |

## Tests
- **Welcome:** a fresh device shows it once after the boot sequence and not on the next open; it doesn't show with a
  live workout, a share entry or a `?go=` link and shows on the next plain open; **Got it** closes it; **A place to
  start** opens the guide; it fits 360 × 640 without scrolling; axe on the sheet (no serious or critical issues);
  reopens from YOU → Settings → How this app works; search finds it.
- **Food history:** a tap path test per table row above with seeded past meals; the default day is the most recent
  past day with food; fixing an amount, moving a time and hold-to-remove each work with **Undo** from FUEL; the active
  tab is still FUEL after every step; ADD A MEAL TO THIS DAY attaches the right day; YOU's Health history tests still
  pass unchanged.
- **YOU shortcuts:** both buttons are in the first viewport at 320, 360 and 412 px; each opens and focuses its
  disclosure; Settings still starts with Back up my data; Settings and Backup & recovery are still the last two
  areas of YOU.
- Existing path tests (`GraysonNavSliceA/B`, `NavPaths`, `NavReach001`, `Audit`) are relabelled where a path changed,
  never deleted or weakened. The FUEL → Food history test in `GraysonNavSliceB` now expects FUEL to stay active.
- 360 px screenshots of the welcome, FUEL's food history and the top of YOU in the PR. `npm run verify` green.

## Excluded
Any visual restyle, tokens or the Delta mark (Design 1 slice B), renames, any data, Dexie, event, command or Engine
change, Health Bridge, TODAY's cards or order, and the queued follow-ups below.

## Queued follow-ups (not in this brief)
Gavin, 2026-12-08, 18:41 CT: **"Send it"** to recording 4 to 6 as Design 1 findings. They now live in
[GRAYSON-DESIGN-002](GRAYSON-DESIGN-002.md): 4 in slice D (item 14a), 5 in slice E (items 20a to 20c, with rename
options for his pick), 6 in slices C, D and E (items 11a, 19a, 21a and 21b). D1b's scope is unchanged.

4. **FUEL buttons:** nine look-alike buttons; TARGETS and Plan My Meals each appear twice.
5. **Jargon:** The Cave, Route, Comms, Brief, Mode, Urge, the assistant called both Alfred and Delta, and the app
   itself called BEYOND (boot screen, page title) and GRAYSON (a few lines). Any rename needs Gavin's approval first.
6. **Leftovers:** five messages still point to the old MORE tab; TRAIN lists its shortcuts twice; the Weight button
   opens a screen titled Progress.

Already fine in the tap test, no change: Shot log, logging a shot, Weekly check-in, Targets and Backup (2 taps each),
a past workout (3).

## REUSE / OWN / BUILD FROM SCRATCH
- **REUSE:** the approved five tab lines (NAV-MAP), `GuidedOverview`, the boot sequence's per-device flag pattern,
  `getHealthDay` and `HealthDayBrowser`'s day strip and date control, `LogEntrySheet` (past-day fix, time, remove,
  Undo), ADD A MEAL TO THIS DAY, `NotFullyLoggedRow`, `openArea` and the existing sheet and button components. Pattern:
  a one-time welcome that is reachable again from settings (Apple and Google onboarding guidance); a diary's past days
  inside the food tab (MacroFactor, Cronometer).
- **OWN:** the welcome's wording around the approved tab lines, the food-only filter of a past day, the two YOU
  shortcuts and the tap tests.
- **BUILD FROM SCRATCH:** none.

## Stop and ask Gavin if
- The welcome can't fit one 360 × 640 screen without dropping a tab line.
- A food control from Health history can't be reused in FUEL without changing what it does.
- The YOU shortcuts would change the order of anything else on YOU.
- A test would have to be deleted or weakened rather than relabelled.
