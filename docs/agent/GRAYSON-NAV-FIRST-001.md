# GRAYSON-NAV-FIRST-001 — Navigation first: five tabs, every screen has one home (row D1a)

- **Authorization:** Gavin, 2026-12-04, 07:45 CT: "this app is so unorganized and all over the place it's hard for
  me to know where to go. We need to buckle done and get that taken care of". Offered: pull Design 1's navigation
  part ahead of L15b as the first build after tonight's usage reset, plus a standing rule that every new screen
  lives under one of the five tabs. His answer: **"Move nav to the front"**.
- **What it pulls forward:** the navigation and placement part of [GRAYSON-DESIGN-002](GRAYSON-DESIGN-002.md)
  slice D (items 12, 14, 15, 16, 17 and 19). Merging DESIGN-002 (#783) already approved slice D's amendments to
  NAV-001; this brief only changes **when** that part is built and keeps it to placement. DESIGN-002's "No slice
  starts until L6b has merged" and "no Design PR while a 1.1 PR is open" do not apply to D1a; they still hold for
  the rest of D1.
- **Order:** row D1a in [GRAYSON-BUILD-ORDER.md](GRAYSON-BUILD-ORDER.md): built now (Dec 4), ahead of L15b and
  ahead of every row not yet started; L15b comes right after D1a's last slice.
- **Builder:** Codex, "Audit GRAYSON Launch 1.0 Status" (Gavin, 2026-12-04, 07:52 CT: Codex takes D1a today). Built in
  slices, one PR each; every slice leaves every screen reachable. Claude Code does not touch navigation files
  (`src/app/App.tsx`'s bar and tab routing, `ui/screens/more/MoreScreen.tsx`, `ui/systemCatalog.ts`,
  `ui/screens/body/BodyScreen.tsx`, `DataHome.tsx`) until D1a's last slice merges.
- **Lane: PROTECTED** (primary tabs, NAV-001). Green CI, a fresh-context reviewer's exact-head PASS, **Gavin merges**.
- **Starting commit:** latest `origin/master` when D1a starts. Written against `26df4ed` (L15a, #800, merged).
- **Branch / PR:** pending.

## Operator benefit
One bottom bar that says where everything is: food under FUEL, training under TRAIN, him and his settings under
YOU, logging in the middle. Every screen has one home tab, and he can reach it in two taps or less from that tab.

## What exists on master (`26df4ed`, checked in code)
- **Bottom bar** (`src/app/App.tsx`): TODAY · TRAIN · + LOG · DATA · MORE. Internal keys `TODAY`, `TRAIN`, `BODY`,
  `COMMAND`; DATA and MORE are labels only (`TAB_LABEL`). LOG opens the LOG sheet (OWNER-GO-001).
- **DATA** (`ui/screens/body/BodyScreen.tsx`, `DataHome.tsx`): the dashboard (log weight, sleep), today's numbers
  and nutrition (meals, saved meals, WHY THIS TARGET), weight trend and progress, history, the SHOT LOG section
  (L15a), VIEWS shortcuts (Weight, Training records, Whole picture, Your rotation, History, NUMBERS) and THE CAVE
  (NUMBERS, TONIGHT, ROUTE, BRIEF, VITALS, FILE, LOG, MONTH).
- **MORE** (`ui/screens/more/MoreScreen.tsx`, catalog in `ui/systemCatalog.ts`): search, then groups Backup &
  recovery, Log, On shift, Review, Plan, Notes, Systems, Settings; 29 `MoreView` values. TARGETS, Shot log settings,
  alerts, backup and diagnostics are in Settings or Backup.

## Scope
1. **Bar:** TODAY · FUEL · +LOG (centre) · TRAIN · YOU. MORE and DATA tabs are gone. Active tab keeps today's red
   indicator. No other visual change.
2. **FUEL** gets DATA's food pieces as they are, in today's order: today's nutrition totals, meals (tap to fix),
   saved meals, WHY THIS TARGET, FITS-NOW, protein heads-up, eating window, water, and the food entries from MORE
   (MEAL, FOOD LOOKUP, MY MEALS, PROTEIN ONLY, MEAL PLAN + GROCERY LIST, FUEL).
3. **YOU** gets everything else from DATA and MORE: DATA's dashboard, numbers, weight and progress, history, the
   SHOT LOG section, VIEWS and THE CAVE first; then MORE's search and groups; **Settings and Backup & recovery at
   the bottom**. "YOU's settings group starts with Back up my data" (replaces NAV-001's MORE line).
4. **TRAIN** is the home of TRAIN, WORKOUT, EXERCISE LIBRARY, ROUTINES · WORKOUTS and Training records. YOU's
   "Training records" shortcut stays and opens TRAIN.
5. **One home:** YOU's browse list shows only screens whose home is YOU; a FUEL or TRAIN screen is found in its own
   tab, and YOU's search still finds every screen (it opens the screen in its home tab).
6. **Nothing lost:** internal keys stay, so back, history, pins, recents, `?go=` shortcuts, the share-sheet entry,
   Delta deep links and cave requests land. Old DATA and MORE targets map to the new home tab.
7. **Decision record:** add `docs/decisions/NAV-002.md` (the tab list, MORE and DATA folded into YOU, FUEL, the
   two-tap rule, the standing rule below) and a one-line pointer under NAV-001 in `docs/UX_DECISIONS.md`.
8. **Checkpoint:** update `docs/agent/CURRENT_CHECKPOINT.md` and this file's row in the build order.

## Screen map (home tab, tap path from that tab)
The builder checks this against the code first; a screen missing here gets a home in the PR and is listed for
Gavin.

| Screen | Home | Path from the tab |
|---|---|---|
| Today's card, check-in, shift tools on TODAY | TODAY | as today (TODAY unchanged) |
| LOG sheet (water, meal, sleep, weight, note, urge, shot, set) | +LOG | 1 tap |
| Today's nutrition, meals, saved meals | FUEL | 0 to 1 |
| WHY THIS TARGET, FITS-NOW, protein heads-up, eating window, water | FUEL | 1 |
| FOOD LOOKUP, MY MEALS, PROTEIN ONLY, MEAL PLAN + GROCERY LIST, FUEL | FUEL | 1 to 2 |
| Workout, live workout, routines, exercise library, training records | TRAIN | as today (1 to 2) |
| Weight trend, progress, numbers, history, health history | YOU | 1 to 2 |
| Shot log (section, from L15a #800) | YOU | 1 (a "Shot log" shortcut in VIEWS opens the section) |
| Log a shot | +LOG | 2 (+LOG, SHOT) |
| Whole picture, Your rotation | YOU | 1 (VIEWS) |
| THE CAVE: TONIGHT, ROUTE, BRIEF, VITALS, FILE, LOG, MONTH | YOU | 1 to 2 |
| Review group: Rotation command, Import health data, Weekly check-in, Review, History, Decision journal, Delta, Patterns, Weekly interview, Search records, Monthly review, After action report, Mirror, Calendar export, Google Calendar | YOU | 2 (group, row) |
| Plan group: Plan today, Missions & obligations, Life, Shift routines, Habits, Projects, People, Home, Work schedule, Work record | YOU | 2 |
| Notes group: Daily note, Time capsule, Capture, Saved, Collections, Highlights, Shift handoff notes | YOU | 2 |
| On shift group: Stealth, Today tools, Work context, Mark work ended, End day, Check in, Shift down, Reset, Minimum day, Small steps, Drive home | YOU (unchanged in D1a) | 2 |
| Systems group: Systems, Advisory | YOU | 2 |
| Settings: Targets, Shot log settings, alerts, Snippets, Automations, What BEYOND should remember, Quit tracker settings, Check-in reminder, Diagnostics, A place to start, Hidden features | YOU, bottom | 2 |
| Backup & recovery | YOU, bottom | 2 |

## Gavin's hunted screens
Gavin is sending the screens he has had to hunt for. Each one gets a home and a path here; the builder adds a path
test for each.

- **Shot log** (Gavin, 2026-12-04: "No idea where to go for the shot log."). Today it is a section partway down
  DATA, and its switch is in MORE → Settings. Home: **YOU**. YOU → **Shot log** (a VIEWS shortcut, new label for
  the existing section, 1 tap); the switch at YOU → Settings → **Shot log settings** (2 taps); logging a shot at
  +LOG → **SHOT** (2 taps). The label reads "Shot log" everywhere it appears.

## Standing rule (new)
**Every screen lives under one of the five tabs, TODAY, FUEL, +LOG, TRAIN or YOU, and is reachable in two taps or
less from it.** Every later brief names the tab its new screen lives under and its tap path; a reviewer fails a PR
that adds a screen without one. Recorded in NAV-002.

## Acceptance
- The bar shows exactly TODAY, FUEL, +LOG, TRAIN, YOU; no MORE or DATA tab.
- A path test per row of the screen map (and per hunted screen): each opens from its home tab in two taps or less
  by visible label.
- Every existing NAV-001 / CAVE-DATA path test is relabelled to the new tab, not deleted or weakened.
- Every old pin, `?go=` shortcut, back-stack entry, share entry and Delta deep link lands (existing tests pass).
- YOU ends with Settings, then Backup & recovery, and Settings starts with Back up my data.
- 360 px screenshots of the bar, FUEL and YOU in the PR. `npm run verify` green.

## Excluded
Visual restyle, tokens, the Delta mark, +LOG press-and-hold, open-where-needed, YOU's new top cards ("What Delta
knows about you"), FUEL's red "Tell Delta what you ate" and new order, any TODAY change, removing any feature,
data, Dexie, events, Engine, Health Bridge. Those stay in D1 (DESIGN-002) where they are.

## REUSE / OWN / BUILD FROM SCRATCH
- **REUSE:** the existing bottom bar, `TAB_LABEL` and internal keys, the MORE catalog, search and groups
  (`systemCatalog.ts`), DATA's components and cave, NAV-001's path tests. Pattern: one home per job in a five-tab bar
  (MacroFactor, Hevy).
- **OWN:** the mapping of each screen to a home tab and the path tests.
- **BUILD FROM SCRATCH:** none.

## Stop and ask Gavin if
- A screen doesn't clearly belong to one tab.
- A move would change TODAY, a screen's words or its order.
- A test would have to be deleted or weakened rather than relabelled.

## Risks
- **Lands just before the Dec 7 block.** It moves where things are, not what they do; the screen map is his guide.
