# GRAYSON-DESIGN-002 — Design 1: one look, five tabs, Delta on every screen

**Supersedes [GRAYSON-DESIGN-001](GRAYSON-DESIGN-001.md) (#755).** DESIGN-001 was written before the five design
rounds; this rewrite carries Gavin's round answers. Where the two differ, this file wins. DESIGN-001's audit,
token and after-pass slices are kept here; its CLASSIC TABS switch and red-text night palette are dropped (see
"Changed from DESIGN-001").

- **Authorization:** Gavin.
  - 2026-11-27, after the look-and-layout tour (`/mnt/project-files/grayson/UX-TOUR.md`): "It dosent feel like a
    professionally designed and tested app // life os." Then five design rounds, all answered by him that night
    (his picks are quoted under each slice).
  - 2026-11-27: "Just log for later for now. It will be a later task. We will just focus on getting to 1.1 and then
    we can do all of the things we discussed." So Design 1 starts after 1.1.
  - 2026-11-29: "I will over ride my previous decision. I like that all of the buttons to start a work out are red."
  - 2026-11-30, 01:09 CT: "All three"; 01:11 CT: "Make it the Delta mark" (the white chat button); 01:11 CT: "Fold MORE
    into YOU".
  - 2026-11-30, 01:33 CT: "Add all five" (contrast checks, one-tap repeat logs, TODAY card control, TRAIN HUD, night
    mode on his schedule; slice notes cite `/mnt/project-files/grayson/research/ROUND-8-DESIGN-grok.md`).
  - Standing rule: "I should be able to edit and tweak or correct everything in this app."
  - 2026-12-08, 18:41 CT, in his main chat: **"Send it"** to recording tap test fixes 4 to 6 (queued in
    [GRAYSON-TAP-FIXES-001](GRAYSON-TAP-FIXES-001.md)) as Design 1 findings. They sit in slices C, D and E below
    (items 11a, 14a, 19a, 20a to 20c, 21a and 21b), checked in code on `359a402`. **No rename ships without his
    pick**, on the PR that records them or at slice E; until he picks, each name stays. The build order is
    unchanged.
  - 2026-12-08, 19:11 CT, in his main chat, to "say 'go with your picks' and I'll use the first option on each, with
    Targets staying in YOU > Settings": **"Go with your picks"**. Option 1 on every rename in 20a and 20b, and
    Targets option A in 14a. (20b replaced 2026-12-12: BEYOND stays the app's name.) Recorded in [GRAYSON-PLAIN-WORDS](../decisions/GRAYSON-PLAIN-WORDS.md).
  - **Merging this brief approves the slices below and the amendments they name to NAV-001 and FIELD-AUTHORITY-001.**
- **Order:** row D1 in [GRAYSON-BUILD-ORDER.md](GRAYSON-BUILD-ORDER.md), after the Launch 1.1 rows. **No slice
  starts until L6b has merged.** L7 (GRAYSON-NIGHTPLAN-001, Delta plans the night) waits on Gavin's pick
  there: if he picks Design 1 first, slices B and C go before L7; otherwise D1 starts after L7. One Design PR open at a time; no Design PR while a 1.1 PR is open.
- **Builder:** Codex for slice A (Gavin, 2026-12-06: "Over ride and you will do it"). Claude Code is parked for this slice. The remaining slices keep their existing assignment.
- **Slice A exception:** Gavin approved starting the audit, screenshots and tests before L6b merges. The L6b gate still applies to later slices.
- **Lane: PROTECTED.** It changes the primary tabs (NAV-001), adds palette tokens (BRAND-MARK-003) and touches every
  screen. Every slice: green CI, a fresh-context reviewer's exact-head PASS on the PR, **Gavin merges**.
- **Starting commit:** latest `origin/master` when D1 starts. Written against `823545b`.

## What exists on master today (`823545b`, checked in code)
- **Bottom bar** (`src/app/App.tsx:880`): TODAY · TRAIN · LOG (+, opens the LOG sheet) · DATA · MORE. Internal keys
  are `TODAY`, `TRAIN`, `BODY`, `COMMAND`; DATA and MORE are labels only (`App.tsx:88`).
- **The chat button** is a white angular speech mark, `.cc-alfred-btn` in `ui/components/OperatorHeader.tsx:72`,
  aria-label "Ask Alfred", on every screen's header. There is no Delta mark in the code yet.
- **The logo tile** is `ui/components/Emblem.tsx` (BRAND-MARK-003, locked geometry) at the left of the header.
  **It stays exactly as it is.**
- **MORE** (`ui/screens/more/MoreScreen.tsx:172`) has 29 views; NAV-001 says it starts with "Back up my data".
- **Colours** (`ui/styles/tokens.css`): `--bg #000`, surfaces `#070707` / `#0f0f0f`, text `#f2f2f2` / `#a8a8a8` /
  `#808080`, `--red #D0141B`, `--brand-yellow #F7C928`, `--warning #c8901e`, borders `#2a2a2a` / `#3a3a3a`. Three
  more style layers on top (`ui/cc/`, `ui/foundation/`, `ui/vision/`) plus per-screen CSS.
- **Fonts:** Chakra Petch (display and body) and JetBrains Mono (numbers) are already the only fonts
  (`tokens.css:145`). **Cut corners** exist (`--cut`, `--cut-shape`). **Spacing scale** 4 to 48 px exists.
- **No night mode**, no per-card show/hide on TODAY, no app-wide contrast check. `axe-core` is already a dev
  dependency.
- **Measured contrast on black today:** red `#D0141B` 3.8:1 (passes 3:1 for marks and lines, fails 4.5:1 as text);
  text on the red button 4.9:1; `#808080` text 5.3:1 (under the 7:1 aim); borders `#2a2a2a` 1.5:1 and `#3a3a3a`
  1.9:1 (under 3:1 where a border is the only edge of a control).

## Objective and benefit
GRAYSON already does a lot; it doesn't yet look and feel made by one team. After Design 1:
- every screen is built from one set of tokens and components, so it reads the same everywhere;
- food has its own tab (FUEL) and the two deep drawers (DATA and MORE) become one tab (YOU) with a clear order;
- Delta has one name and one red mark on every screen, which opens Delta;
- the things he repeats (water, a set, a weigh-in) are one tap with Undo;
- at 3 AM on shift and on the drive home the app is dimmer and larger on its own, on his schedule;
- tests prove it: same look, contrast, and the tap counts below, on every screen.

## Gavin's design rules (all slices follow these)
1. **Red:** "The Batman Beyond red will stay." Black base. Red only on the Delta mark, the active tab and the one
   main action per screen, **plus every button that starts a workout** (his Nov 29 override). Warnings are amber.
   No red text for reading.
2. **Feel:** HUD on shift and in the gym (frames, brackets, mono numbers), calm otherwise. Glance-first.
3. **Type and shape:** Chakra Petch + JetBrains Mono; cut corners.
4. **Feedback:** a short buzz and a flash on every log tap; no sounds.
5. **One name:** Delta. **One chart style:** gray history, red today, dashed goal; tapping a point opens that day's
   timeline.
6. **No CLASSIC TABS switch.** His words: "If I have a problem I'll communicate with you and we will fix it then."
7. **Rejected and staying out:** zones, streaks, scores, rings to close.
8. **Everything is editable**, with a reset to default.

## Slices, in order (one PR each unless it says)

### A. Audit and baseline (tests and docs only, no screen changes)
1. Inventory of every screen and sheet with a 360 px screenshot: `docs/design/AUDIT-1.md` and
   `docs/agent/screenshots/GRAYSON-DESIGN-002/before/`.
2. A re-runnable script (`scripts/design-audit`) that counts font sizes, raw colours, spacing values and shared
   component use per screen.
3. **Contrast and axe on every screen and sheet**, at 320, 360 and 412 px and at the phone's largest font size:
   problems listed, not fixed, here.
4. **Tap-count tests** for: log water, log a set, log a weigh-in, log a meal with Delta, start a workout, see today's
   food totals, see the weight trend, ask Delta, open each former MORE view.

### B. One design system: tokens, components, the Delta mark
5. **Tokens** in `ui/styles/tokens.css`, the one source; the three layers read them instead of their own values.
   Colour roles (base, two surfaces, two text levels, lines, red action, red mark, amber warning, success), a type
   scale of at most 7 sizes, the existing spacing scale, the HUD frame and motion (reduced motion respected).
6. **Contrast tokens, enforced** (Gavin's "Add all five", item 1). Defaults, editable later by a reviewed PR:
   - body and number text **aims for 7:1** on its background and **never goes under 4.5:1**;
   - rings, chart lines, focus rings and any border that is a control's only edge **at least 3:1**;
   - the red is checked on the black base: as a mark, line or filled button it must reach 3:1 (today 3.8:1), and its
     button label 4.5:1 (today 4.9:1). If a red text use is ever needed, it gets a lighter red token; **the red of
     the mark, tab and buttons stays red** (adjust the shade only if a check fails, and show Gavin before and after).
   - A test fails any token pair, and any rendered screen in either mode, below these. (The 7:1 and 3:1 figures
     come from Apple's HIG and WCAG 1.4.11 as quoted in Round 8; the "aim" is a default, not a law.)
7. **Shared components** in `ui/foundation/`: screen header, section, card, list row, stat, buttons (filled red
   action, secondary, quiet), empty state, sheet, toast with Undo, confirm. Each with default, pressed, disabled,
   loading and error states, and tests.
8. **The Delta mark** ("Make it the Delta mark"). A new red mark that replaces the white speech mark in
   `.cc-alfred-btn` on every screen's header and is Delta's one visual identity (on Delta's cards, the Delta sheet
   and Delta's lines). Rules: red on black, angular, in the HUD's cut-corner geometry, at least 44 px tap target,
   aria-label "Ask Delta". It is **not** the logo tile and never sits on the yellow plate; the logo tile stays
   where it is. The builder draws **2 or 3 options** at 360 px for Gavin to pick on the PR before the slice merges
   (NAV-001's "2 to 4 concrete options").
9. A CI check that fails a changed file adding a raw colour, font size or spacing value outside the tokens.
10. `docs/design/SYSTEM.md`: each token and component and when to use it.

### C. Every screen onto the system (one PR per tab)
11. Presentation only, one tab at a time (TODAY, TRAIN, the LOG sheet, DATA, MORE): each swaps its own styles for
    tokens and components with the same words, order, taps and data; per-screen CSS it no longer needs is removed.

**11a.** **YOU's PR also styles the Settings backup button** (tap test fix 6). YOU → Settings → **Back up my data**
(`#command-back-up-now`, class `sys-primary` in `MoreScreen.tsx`) renders as a bare browser button, because
`sys-primary` is only styled inside `.sys-home` (`systemsHome.css`) and D1b moved the button out of it. It takes
the shared primary button; same words, place and tap.

### D. Five tabs: TODAY · FUEL · +LOG · TRAIN · YOU (amends NAV-001)
12. **Bar order:** TODAY · FUEL · +LOG (centre) · TRAIN · YOU. Active tab shows red.
13. **+LOG:** a tap opens the full LOG sheet (as today); a **press and hold** opens a row of quick buttons
    (water, weight, meal with Delta, set if a workout is live). Both reachable with one thumb.
14. **FUEL** (Round 3): totals for today (calories in against target and against burned, protein) > one red
    **"Tell Delta what you ate"** > today's meals, each tap opens it to fix > small barcode, search and saved-meal
    buttons. Every meal card shows its source: USDA, label, or Delta's guess. The FITS-NOW line, protein heads-up,
    eating window, water and the existing food components move from DATA as they are.

**14a.** **FUEL's buttons** (tap test fix 4, checked on `359a402`). Today FUEL opens on a row of **nine look-alike
secondary buttons, ten with online food lookup shown**, in mixed casing (`BodyScreen.tsx`, `fuelOnly`): MEAL,
MY MEALS, PROTEIN ONLY, TARGETS, Water, Food history, Scan barcode, Meal tools, Meal plan + grocery list, FOOD
LOOKUP. Below them a **"MY MEALS"** label heads *today's* diary ("N meals logged today"), not the saved meals
the MY MEALS button opens. The meal plan shows under three names: the **Meal plan + grocery list** button, then
the panel's **PLAN MY MEALS** title and its **PLAN MY MEALS** button (`MealPlanPanel.tsx`). **TARGETS** opens the
targets editor in YOU → Settings, so the tap leaves FUEL. After:
- **Three or four buttons in one row, in one casing** (sentence case), under the red "Tell Delta what you ate".
  Default: **Scan barcode · Search foods · My meals · Food history**. Search foods opens the food search the MEAL
  sheet already has (SEARCH ALL FOODS), with online food lookup when it's shown. Meal, Protein only and Water stay one tap on +LOG and in the
  Delta sheet; Meal tools and the meal plan become rows lower on FUEL, next to what they act on.
- **One meal plan:** one name, **Plan my meals**, once as the panel title; its button says what it does
  ("Draft a plan"). The extra Meal plan + grocery list button goes.
- **No stray My Meals label:** today's diary is headed **Today's meals**.
- **One home for Targets (picked: A, Gavin 2026-12-08):** **(A)**, the editor stays in YOU → Settings, as the approved NAV-MAP says
  ("Settings editor stays in YOU"), and FUEL shows the numbers and WHY THIS TARGET with one quiet link,
  **Change targets in YOU**. **(B)**, only if Gavin picks it on the PR: the editor moves to FUEL (his FUEL tab
  line says "what goes into your targets") and YOU → Settings keeps a row that opens it there.
- Any FUEL path in [GRAYSON-NAV-MAP-001](GRAYSON-NAV-MAP-001.md) that gets longer is listed in the PR and
  amended in NAV-MAP; nothing goes past two taps (NAV-002). The PR shows 360 px before and after.

15. **YOU** (Round 2 and "Fold MORE into YOU"), top to bottom: smoothed weight trend toward 165-170 > lifts over the
    current block > sleep against shift weeks > an editable **"What Delta knows about you"** > then everything that
    was DATA and MORE: DATA's cards, VIEWS and THE CAVE, then MORE's views in labelled groups, with search at the top
    of the groups. **Settings, backup and data sit at the bottom of YOU.** The **MORE tab is removed.** Exercise
    library and routines link to TRAIN.
16. **Backup:** "Back up my data" moves with MORE to YOU's settings group, in whatever form L0
    (GRAYSON-BACKUP-FIX-001) leaves it. NAV-001's "MORE starts with Back up my data" becomes "YOU's settings group
    starts with Back up my data". L0's stale-backup line on TODAY is unchanged.
17. **Nothing lost:** internal keys (`BODY`, `COMMAND`, `MoreView` values) stay, so history, back, pins, recents,
    `?go=` shortcuts, the share-sheet entry and "Ask Delta" deep links still land. Old DATA and MORE pins map to YOU.
18. **Opens where needed:** on launch the app opens on the tab that fits the moment (a live workout opens TRAIN; a
    share opens where it does today; otherwise TODAY), with a setting **"Always open on TODAY"**.
19. Record **NAV-002** in `docs/decisions/NAV-002.md`: the new tab list, MORE folded into YOU, and that anything is
    still findable in two taps by visible label or by search.

**19a.** **TRAIN keeps one list of its places** (tap test fix 6). D1a (#806) added a shortcut row (Routines, Library,
History, Garmin, Records, Progress, Home workouts, This week, Stretch routines, Running plan) that shows while
OPTIONS is closed; OPTIONS opens a grouped list (PLAN, LOOK BACK, LEARN) of mostly the same places. They don't
show together, but it is the same list twice in two styles. After: one list, in TrainList's style, with
NAV-002's one-tap paths kept (Records and Progress stay 1 tap from TRAIN, as NAV-MAP says). Start buttons stay
red (LAYOUT-002).

### E. One name, plain words, Delta on every screen
20. Every visible "Alfred" becomes "Delta": buttons, header, aria-labels, sheets, settings, toasts and Delta's own
    replies. Code names, events and stored data stay `alfred`. A test checks no rendered screen says "Alfred".

**20a.** **Plain words** (tap test fix 5). These on-screen names don't say what they are. **Picked: option 1 on every
row** (Gavin, 2026-12-08, "Go with your picks"; the new names are in bold below and in
[GRAYSON-PLAIN-WORDS](../decisions/GRAYSON-PLAIN-WORDS.md)).
Only visible words change: code names, events, stored data, `localStorage` keys and saved links stay. The cave's
names come from SUIT-ALIVE-002 to 007 and CAVE-DATA-001 in the Decision Register, so his pick amends those
entries. The logo tile in the cave's heading stays (BRAND-MARK-003).

| On screen today | Where, and what it is | Options (picked in bold) |
|---|---|---|
| THE CAVE | YOU: the deep panel of seven views (`CaveVitals.tsx`) | **1 Deep dive** · 2 Behind the numbers · 3 Your data |
| ROUTE | Cave view and TODAY's ROUTE › line: the lived day's points, 16:30 to 16:30 | **1 Day map** · 2 Your day · 3 Timeline |
| COMMS (TODAY) | TODAY's COMMS line: how tonight's readings sit against your normal | **1 Your normal** · 2 Readings · 3 Tonight's readings |
| COMMS (cave's Log) | The cave's Log: what the app said today, newest first | **1 What Delta said** · 2 Said today · 3 Messages |
| BRIEF | Cave view: the shift's before (T-minus check) and after (planned beside actual) | **1 Shift check** · 2 Before and after shift · 3 Shift prep |
| FILE | Cave view: findings with enough evidence, and how sure each usual range is | **1 What I've learned** · 2 Findings · 3 Patterns |
| MODE | TODAY's header picker: Follow schedule, PREP, ON SHIFT, RECOVER, OFF DUTY | **1 Day type** · 2 Shift status · 3 Today is |
| URGE | +LOG's sheet and the quit tracker entry | **1 Craving** · 2 Quit tracker · 3 Keep Urge |
| MIRROR | Weekly check-in and YOU: you now beside 30 and 90 days ago | **1 Then and now** · 2 30 and 90 days ago · 3 Compare |
| BURDEN | Weekly check-in: entries a day and corrections this week | **1 Logging load** · 2 How much you logged · 3 Effort |

The cave's other view names (TONIGHT, VITALS, LOG, MONTH) and COMMS' RECORDER follow the same rule if Gavin
asks; they aren't on his list.

**20b.** **The app's one name** (tap test fix 5). The page title (`index.html`), the boot screen's typed word
(`BootSequence.tsx`), the installed app's name (`vite.config.ts` manifest `name` and `short_name`) and many lines
of screen text say **BEYOND**; a few lines say **GRAYSON** (for example TRAIN's "GRAYSON can't tell which workout
is next", the eating window's "GRAYSON won't ask about this for 14 days"). **Picked: 1, GRAYSON everywhere on
screen, the installed name included** (Gavin, 2026-12-08, "Go with your picks"; the destination name in
PROJECT_GRAYSON_VISION). Not picked: 2, GRAYSON on screen with BEYOND kept as the installed name; 3, BEYOND
everywhere for now. **Replaced 2026-12-12:** Gavin, 23:05 CT, "I think I'd like to keep "BEYOND" as the name"
(after "Keep BEYOND" for the header at 22:29 CT). BEYOND stays the app's name everywhere, and the few lines that say
GRAYSON as the app's name read BEYOND; recorded in [GRAYSON-PLAIN-WORDS](../decisions/GRAYSON-PLAIN-WORDS.md). The
rest of this item below describes the replaced pick. Lines that say BEYOND as the app's name become GRAYSON; "Delta" stays the assistant's name. The manifest `id`, start URL, icons, the service-worker cache name and the
logo stay, so the phone keeps one app and its data.

**20c.** Where a name sits inside an approved line (the five tab lines in NAV-MAP, the welcome), the line keeps its
wording apart from the renamed word.

21. The Delta mark (slice B) is on every screen's header; a test checks every tab and full-screen sheet has it.

**21a.** **No line points to an old tab** (tap test fix 6, checked on `359a402`). These still send him to MORE or DATA,
which are gone from the bar; each points to where the thing lives now, in words he can follow:
- MORE: `RecoveryContract.tsx` (three lines, "MORE → PLAN TODAY"), `HabitLadderLine.tsx` ("Turn it back on in
  MORE · Settings · TODAY"), TODAY's Small Steps line in `TodayScreen.tsx` ("Show Small Steps in MORE → Hidden
  features"), the alert note in `application/bridgePlan.ts` ("MORE → Work Schedule → KEY-MOMENT ALERTS"),
  `WholeLifeHome.tsx`'s **MORE** label over "Everything else", and two capture notes in `todayActions.ts`
  ("searchable in MORE", "MORE → SEARCH").
- DATA (found in the same check): `ConsoleControls.tsx`'s five "DATA · …" descriptions and its "Log a meal in
  DATA" label, and `TodayReviewSupport.tsx`'s "Saved Alfred reviews remain in DATA → MONTH".
- **YOU's Weight button opens a screen headed PROGRESS** (`BodyScreen.tsx`: the Weight shortcut runs
  `showProgress("weight")`, whose heading is PROGRESS). The heading names what he opened (Weight), and Health
  progress keeps PROGRESS.

**21b.** **A test that no screen names MORE or DATA as a place to go:** it fails on visible text or an aria-label that
sends him to MORE or DATA (for example "MORE →", "MORE ·", "in MORE", "DATA →", "DATA ·", "in DATA"), across
`src/ui` and `src/application` strings and the screens slice A's audit renders. Code comments, internal keys
(`BODY`, `COMMAND`, `MoreView`) and words like "N MORE" or "show more" don't count.

### F. TODAY order and card control
22. **Order** (Round 3): Delta's one line > the one red action > numbers (calories in vs burned, protein, steps,
    sleep) > what's next. **Shift strip** when on shift: time to 0600, water, and the fast timer or "last ate X ago".
    The energy curve shows on the shift timeline.
23. **One red on TODAY stands** (FIELD-AUTHORITY-001). On a gym day the top card reads "Workout B, 4 exercises, about
    45 min" with its red Start, and that is TODAY's one red. If another lead action owns the card, a workout Start
    elsewhere on TODAY stays neutral; the start-every-workout-red override is TRAIN's (GRAYSON-TRAIN-LAYOUT-002).
24. **Show, hide and reorder** (item 3): every TODAY card below Delta's line can be shown, hidden or moved; **any
    number can be hidden** (for example scale weight on a rough week) and shows "hidden" in its place only if he
    chooses; one **Reset to default**. A hidden number is still recorded and Delta still reads it; hiding is display
    only. Saved per device as a setting, no new table.

### G. One-tap repeat logs (item 2)
25. **Water:** one tap adds his last amount (default 250 ml until he logs one).
26. **A set that matches last time:** one tap on ✓ logs last time's weight and reps and starts the rest timer.
27. **Weight:** the last weigh-in is filled in with **−** and **+** buttons (step 0.1 lb, editable) and one tap saves;
    two taps when nudged once.
28. Each of these shows an **inline Undo** in the toast for a few seconds (default 5 s, editable), **never a confirm
    dialog**, plus the buzz and flash. Undo removes exactly that entry. Prefill never logs on its own.

### H. TRAIN live screen as a HUD (item 4)
29. The live workout shows **at most 4 big numbers**, which he picks and orders from a list (default: this set's
    weight × reps, set N of M, rest timer, next exercise), like Apple's workout views.
30. A **large text** option for the live workout, and the set's ✓ is **the biggest tap target on the screen**
    (a test measures it against every other control).
31. Start buttons stay red (LAYOUT-002); everything else in the live screen follows the red rule.

### I. Night mode on his schedule (item 5, Round 4)
32. **Automatic by default**, on an **editable window**: from **0400 on a worked night until he wakes from his main
    sleep** (from his Shift events and sleep record), plus **On** and **Off**, one tap in the header and in settings.
    The window's start, end and on-days are his to edit; reset to default.
33. It covers **every screen, sheet, dialog and toast**, Gym Mode and the live workout. It is dimmer surfaces and
    text, **larger text** (one type step up, default) and fewer frame lines; the red budget is unchanged (no red
    text). Contrast is re-checked in this mode by the same tests as slice B.

### J. After pass
34. Re-run slice A's audit; fill the "after" column of `docs/design/AUDIT-1.md` with screenshots in `.../after/`.
    Gavin phone-checks across one worked shift.

## Targets (checked in slice J)
| Measure | Before (`823545b`) | After |
|---|---|---|
| Font sizes, raw colours, spacing in CSS | many (counted in A) | tokens only, at most 7 sizes |
| Text contrast | some text under 7:1 | aims 7:1, none under 4.5:1, both modes |
| Control edges, chart lines | borders 1.5 to 1.9:1 | 3:1 or more |
| Axe serious or critical, 320 to 412 px | measured in A | 0, both modes |
| Log a set | 1 | 1 (matching last time) |
| Start a workout | 1 to 2 | 1 |
| Log a meal with Delta | 2 to 4 | 2 taps (open, send), typing aside |
| Log water | 2 or more | 1 |
| Log a weigh-in | 4 to 5 | 1 (same as last) or 2 |
| See today's food totals | 1 to 2 | 1 (FUEL) |
| Open any former MORE view | measured in A | 2 by label, or search |
| Visible "Alfred" | 7 or more | 0 |
| Lines that send him to MORE or DATA (`359a402`) | 9 to MORE, 7 to DATA | 0 |
| Buttons in FUEL's first row (`359a402`) | 9, or 10 with food lookup | 3 or 4, one casing |
| Names for the meal plan on FUEL (`359a402`) | 3 | 1 |
| Screens with the Delta mark | 0 | every tab and full-screen sheet |

## Acceptance a builder can test
- Bar shows exactly TODAY, FUEL, +LOG, TRAIN, YOU; no MORE and no DATA tab; no CLASSIC TABS setting.
- Every former MORE view and DATA view opens from YOU in two taps by label or by search; every old pin, `?go=`
  shortcut and back-stack entry lands (path tests).
- +LOG: tap opens the LOG sheet; hold opens the quick row.
- The header on every screen has the Delta mark, labelled "Ask Delta", opening Delta; the logo tile is unchanged
  (Emblem geometry test still passes).
- TODAY renders in the order of slice F; at most one filled red action; each card can be hidden, moved and reset;
  a hidden number is not shown and Delta's reads still include it.
- FUEL renders in the order of slice D, each meal card shows its source.
- YOU renders in the order of slice D with settings, backup and data last.
- Water, matching set and weight log in the taps above, each with a working Undo and no dialog.
- Live TRAIN: at most 4 big numbers, his picks persist, large text works, ✓ is the largest target.
- Night mode turns on and off at the window's edges in a clock-mocked test, covers sheets and dialogs, and passes
  the contrast tests.
- Contrast and axe tests pass on every screen in both modes at 320, 360 and 412 px.
- No visible "Alfred"; no streak, score, zone or ring anywhere.
- FUEL's first row has 3 or 4 buttons in one casing; the meal plan has one name; today's diary is headed Today's
  meals; Targets has one home (his pick, A by default).
- TRAIN shows one list of its places; Records and Progress are still 1 tap.
- Each plain-word rename matches Gavin's pick (option 1 on every row of 20a; for 20b, BEYOND stays the
  app's name, his 2026-12-12 call); nothing else is
  renamed. The phone keeps one installed app with its data after the name change.
- No visible line or aria-label sends him to MORE or DATA (slice E's test); YOU → Weight opens a screen headed
  Weight; the Settings backup button is styled.

## Changed from DESIGN-001
- **CLASSIC TABS removed** (Round 5).
- **Night mode is not red text.** DESIGN-001 proposed a red-on-black text palette; Round 1 keeps red off reading
  text, so night mode dims and enlarges instead. Garmin-style red shift was in Round 8 and is **not** adopted.
- **YOU** is now his order (weight, lifts, sleep, what Delta knows, then the rest, settings last), not DATA-first.
- **Added:** the Delta mark, contrast tokens, card control, one-tap repeats, TRAIN HUD, schedule window, +LOG hold,
  open-where-needed.
- **Not adopted from Round 8** (his locked calls stand): red only for safety alerts, a grey base, a "next thing
  tonight" hero.

## REUSE / OWN / BUILD FROM SCRATCH
- **REUSE:** the existing tokens, fonts, cut-corner frame, `ui/foundation/primitives.tsx`, the LOG sheet, `axe-core`
  (already a dev dependency), the existing Undo in `ui/components/ConfirmBanner.tsx`, the Shift events and sleep
  record for the night window. Proven patterns: MacroFactor and WHOOP card show/hide, Hevy's prefilled ✓, Apple's
  4-metric workout view, Garmin's scheduled display mode (Round 8 sources).
- **OWN:** the Delta mark, the mapping of DATA and MORE into YOU, the night window from his rotation, and the tests.
- **BUILD FROM SCRATCH:** none beyond the Delta mark's drawing.

## Excluded
A light theme, new features beyond those named, changes to stored data, events, Dexie or the Engine, Health Bridge,
the logo tile, red shift, sounds, and any Delta behaviour change.

## Stop and ask Gavin if
- A screen can't move onto the system without changing its words, order or taps.
- Any MORE or DATA view doesn't fit a YOU group.
- The red fails a check and the only fix is a shade he'd notice.
- A card control or prefill needs a new table or event.
- Two red actions would show on TODAY at once.
- A test would have to be deleted or weakened rather than relabelled.
- A rename in slice E has no pick from Gavin, or a picked name clashes with another screen's name.
- A FUEL change in item 14a would take any FUEL path past two taps.

## Risks
- **It touches every screen.** Slice A first, then one tab per PR.
- **Slice D moves things mid-block** if it lands during a training block (block Dec 7 to Jan 3). Gavin picks when D
  merges; there's no CLASSIC TABS fallback by his choice.
