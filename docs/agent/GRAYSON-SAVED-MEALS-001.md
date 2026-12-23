# GRAYSON-SAVED-MEALS-001 — FUEL's meals in order: today's meals first, saved meals as short rows, a fix in one tap (row L18)

- **Authorization:** Gavin, 2026-12-12 20:34 CT, in his main chat, with a screenshot of FUEL on shift: "The 2nd screen
  shot is the saved meals. It takes up most of the page on the fuel tab and I think it looks bad and it isn't
  organised. I also tried to add and edit a meal I had for breakfast and it took me a long time to find where to even
  go as well as to edit it. I ended up logging the meal 3 more times before I figured it out." Merging this brief is
  his approval of slice L18a and of the defaults below. **His picks (Gavin, 2026-12-12 21:03 CT, "Yes to both"):**
  L18b (ask before a second log) and L18d (Design 1's four FUEL buttons now) are both in; see "His picks". L18b,
  L18c and L18d are PROTECTED and also need his merge of their own PRs.
- **Row:** L18 in [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md). Four PRs, L18a to L18d, one at a time, one builder.
- **Lanes:** L18a **FEATURE** (FUEL's layout order and rows, the "careful" kind in DEV-FLOW-002's 2026-10-23
  clarification; no data, event or Engine change). L18b **PROTECTED** (amends the locked OWNER-GO-001 ruling on
  prompts around a log). L18c **PROTECTED** (a saved meal's put-away becomes reversible; archive is documented as
  one-way today). L18d **PROTECTED** (FUEL's first row and the NAV-MAP paths; Design 1 item 14a pulled forward).
- **Starting commit:** `origin/master` `59f10ac` (L17d merged as #843). Re-fetch before each slice.
- **Builder:** Claude Code ("Project GRAYSON TRAIN builder"), after L17e merges, so one builder at a time. Branches
  `claude/grayson-saved-meals-a` to `-d`. **Active PR:** linked in GitHub once opened.
- **Order:** row L18, right after L17 and before L13: ... > L16 > L17 > **L18** > L13 > L14 > L1 onward. He hit this
  live on a work night, so it goes ahead of the unstarted rows. While other PRs are open, leave the campaign tracker
  and the checkpoint to the oldest open PR (DEV-FLOW-002 rule 2).

## Objective and benefit

FUEL is where he logs and fixes food, and on a work night it shows a wall of saved-meal cards with a big LOG button
each, while the meals he has already eaten sit in a closed disclosure. He tried to fix a breakfast he had logged,
couldn't find where, and logged it three more times. After this brief: the meals he ate today are the first thing
under the totals, each one tap from its fix sheet; saved meals are short rows with a small Log tap and a search;
nothing on FUEL can be mistaken for today's diary; and (with his yes) a second log of the same meal within the hour
asks first and offers to fix the first one instead.

## What the code has today (read on `59f10ac`, not plan rows)

FUEL is `BodyScreen` with `fuelOnly` (`src/ui/screens/body/BodyScreen.tsx`, rendered from `src/app/App.tsx`). From the
top, at 360 px:

1. Header **FUEL**, then the nutrition totals (`BodyDashboard`, section `nutrition`).
2. A row of **ten** look-alike secondary buttons (MEAL, MY MEALS, PROTEIN ONLY, TARGETS, Water, Food history, Scan
   barcode, Meal tools, Meal plan + grocery list, FOOD LOOKUP). Design 1 item 14a already records this.
3. FUEL's Food history (D1b, `FoodHistory.tsx`), then the meal section (`mealSheetContent`):
   - FITS NOW compact line and the protein heads-up line;
   - **"SHOW TODAY'S MEALS (n)"**, a disclosure **closed by default** (`mealHistoryOpen` starts `false`). Inside, each
     logged meal is a tall card; a tap opens `LogEntrySheet` (EDIT AMOUNT, RENAME, hold REMOVE, the time, UNDO);
   - a **"MY MEALS"** label with **"N meals logged today"** under it, which sits directly above the saved meals, so
     the saved meals read as today's diary;
   - SAME AS YESTERDAY when it applies;
   - **every active saved meal as a full card** (`savedMeals.map`): name, "kcal · g protein", a "Carbs and fat"
     disclosure, a **full-width filled LOG button** (`btn-primary`, white fill on FUEL), then "SHOW MANAGE <name>"
     with EDIT and ARCHIVE. Ten saved meals is about ten card heights. Nothing marks a meal already logged today;
   - SHOW ADD MEAL, the meal plan and meal tools.
4. Water totals, then the Eating window, far below.

Other facts the slices rest on:

- **The MY MEALS sheet already does saved meals well** (`src/ui/components/RecordSheets.tsx`, target `myMeals`):
  compact `record-meal-row` rows with a small LOG, a search box ("Search your meals and foods"), a row tap to the
  servings page, EDIT SAVED MEAL and a hold-to-archive. The MEAL sheet's LIKELY NOW orders saved meals with
  `getRecentSavedMeals(limit, now)` (`nutritionQueries.ts`): recency from his surviving logs, weighted to the hour.
- **Fixing a logged meal** is `LogEntrySheet` with UNDO (GRAYSON-FIX-UNDO-001); L1 (#828) added RENAME.
- **Removing a log** is `voidMealLog`; UNDO is `LOG_VOID_UNDONE` (`logVoidCommands.ts`). No new event is needed here.
- **Saved meal edit** (`updateSavedMeal`) has no UNDO. **Archive** (`archiveSavedMeal`) is one-way by its own comment
  ("matching archiveMission's precedent"); there is no way to bring a saved meal back.
- **A duplicate check exists but shows nothing.** `findDuplicateMeal` (`engine/sameFood.ts`, a 2-minute window) and
  `getDuplicateMealCheck` still run after a FUEL log and set `duplicateMeal`, but no JSX renders it, and
  `handleDuplicateMealRemoveThisOne` has no caller. That is on purpose: **OWNER-GO-001** (Gavin, 2026-10-29: "When I
  log some stuff it says delete or undo. That can go away too.") removed the same-meal prompts after a log
  (`docs/UX_DECISIONS.md`). The MEAL sheet and FITS NOW's LOG have no check at all.
- **Tap counts today, from FUEL** (360 × 640, ten saved meals, three logged): fix a meal eaten today = scroll past the
  buttons, SHOW TODAY'S MEALS, the meal (**2 taps** to the fix sheet, behind a closed disclosure), EDIT AMOUNT, SAVE
  AMOUNT (**4 with the save**). Edit a saved meal = scroll to its card, SHOW MANAGE, EDIT, SAVE MEAL (**3**). Log a
  saved meal = scroll to its card, LOG (**1**, after scrolling).

## Already planned vs new

| Piece | Already planned or built | New here |
|---|---|---|
| Today's meals right under the totals, each tap opens it to fix | Design 1 item 14 (FUEL order: totals > red "Tell Delta what you ate" > today's meals > small buttons) and 14a ("Today's meals" heading). Not built; D1's FUEL slice sits after L13, L14, L1 to L5 and L6b | Built now in L18a, open by default, one-line rows. D1 later adds "Tell Delta" above them and restyles; it doesn't redo this |
| Saved meals as short rows with search | The MY MEALS sheet has them; D1 item 14 says "small ... saved-meal buttons" on FUEL | FUEL's own list becomes those rows: five likely-now meals, search on top, "All saved meals (n)" for the rest, a "Logged 7:42 PM" mark |
| Fix a meal in two taps | D1b: past meals in FUEL's Food history (2 to 3 taps). Today's meals: NAV-MAP says 2 | Today's meals: **1 tap** to the fix sheet, 3 with the save, no disclosure |
| FUEL's first row down to four | Design 1 item 14a (his "Go with your picks", Dec 8: Targets option A) | Only pulled forward if he picks it (L18d) |
| A guard against double logs | Built once (DUP-MEAL-001/002), then removed at his word (OWNER-GO-001) | An ask **before** a second log within the hour, with FIX THAT ONE, and a quiet "logged 4 times" line with KEEP ONE, only if he picks it (L18b) |
| UNDO on saved meal edit; bring back a put-away meal | "Everything editable with undo" (his standing rule); L16a's habits have Put away · BRING BACK | L18c |
| Clean up the three extra logs he already made | Possible today: the fix sheet's hold REMOVE with UNDO, one log at a time | L18a makes that 1 tap + hold each; L18b's KEEP ONE does them in one tap |

## His picks

**Answered:** Gavin, 2026-12-12 21:03 CT, to both questions below with option 1 recommended: **"Yes to both"**.
L18b and L18d are built as written.

1. **L18b, ask before a second log** (amends OWNER-GO-001). **(1, recommended)** Yes: when he taps Log on a saved meal
   already logged in the last 60 minutes, FUEL asks once, with FIX THAT ONE, and Today's meals offers KEEP ONE when
   the same meal is logged more than once inside the hour. **(2)** No ask: L18a's "Logged 7:42 PM" mark on the row
   is the only signal, and repeats are removed one at a time from the fix sheet. L18b is skipped.
2. **L18d, Design 1's four FUEL buttons now.** **(1, recommended)** Yes: build item 14a now, as L18d, so the ten
   buttons go in the same pass. **(2)** Leave it with Design 1's FUEL slice. L18d is skipped.

## Locked rules this brief keeps

Design 1: FUEL's order is totals > (later, D1) red "Tell Delta what you ate" > today's meals > the rest; **no filled
button in the saved-meal list** (one main action per screen; red only where Design 1 allows); amber only for a warning
(none here). Every screen names its tab: no new screen; the saved meal opens the existing MY MEALS sheet from FUEL.
Everything he enters is editable with UNDO after a fix or a removal; **no UNDO or prompt after a plain log** unless he
picks L18b (OWNER-GO-001; FIX-UNDO-001's "undo only after fix/removal"). No streaks, scores, badges or check-mark
counts. NAV-002: nothing on FUEL goes past two taps. Nothing leaves the phone. Logged meals keep their own snapshot;
editing or putting away a saved meal never changes a past log.

## Slices

### L18a — today's meals first, saved meals as short rows (FEATURE)

1. **Today's meals, open, first.** In FUEL only (`fuelOnly`), the order becomes: totals > FITS NOW and protein
   heads-up lines > **"Today's meals"** (D1 14a's heading) > **"Your saved meals"** (item 3) > FUEL's button row >
   Food history (when opened), SAME AS YESTERDAY, SHOW ADD MEAL, the meal plan and meal tools > water > eating window.
   That is item 14's order (meals above the small buttons) with D1's red "Tell Delta" still to come. Today's meals is
   **not a disclosure**: the meals show as one-line rows, newest first: name, then "520 kcal · 42 g
   protein · 7:42 PM", and the source label where one exists. Over six rows, the first six show with "Show all n".
   The row is the button (≥ 44 px, the existing chevron); a tap opens `LogEntrySheet` exactly as today (EDIT AMOUNT,
   RENAME, hold REMOVE, the time, UNDO). Empty: the existing `MEALS_TODAY_EMPTY` line.
2. **The stray label goes.** The "MY MEALS" label and "N meals logged today" above the saved meals are removed; the
   count moves into the heading: "Today's meals · 3". BODY's and the LOG sheet's meal views keep their current
   layout (they are not FUEL).
3. **Saved meals as rows.** Under Today's meals, **"Your saved meals"**: a search box first ("Search your meals",
   filters by name as he types, as the MY MEALS sheet does), then the **five** saved meals in the order the MEAL
   sheet's LIKELY NOW uses (`getRecentSavedMeals(limit, now)`; the builder confirms it's the same call and says so in
   the PR). Each row reuses the `record-meal-row` pattern: the name and "520 kcal · 42 g protein" on the left, a
   small secondary **Log** on the right (≥ 44 × 44 px, not full width, **not filled**). A meal already logged on this
   lived day adds a quiet third line, **"Logged 7:42 PM"** (the latest), no colour and no icon.
4. **The name opens the meal.** A tap on a row's name opens the MY MEALS sheet on that meal's servings page (servings,
   LOG, EDIT SAVED MEAL, hold ARCHIVE), so carbs, fat, edit and archive live there and leave FUEL's list. App's
   `mealRequest` carries the meal id; the sheet's title stays MY MEALS / SERVINGS.
5. **The rest behind one row.** **"All saved meals (n)"** opens the MY MEALS sheet's list (`onOpenRecord("myMeals")`).
   A search with no match on FUEL says "No saved meal matches. Search all foods" and that opens the MEAL sheet with
   the words in its search.
6. **What stays the same.** FITS NOW (compact line, and the full block when FUEL opens on the meals from the eating
   window alert), SAME AS YESTERDAY, the protein heads-up, the button row, SHOW ADD MEAL, the meal plan, meal tools,
   water and the eating window keep their components and words; only their places follow item 1. Every `?go=` and
   alert landing on FUEL's meals still lands (path tests).
7. **Logging from a row** is the same `handleLogMeal` path as today: the existing confirmation under the row, the
   buzz and flash, no UNDO (OWNER-GO-001). Today's meals updates at once.
8. **Note for Design 1's FUEL slice:** this order is item 14's order minus the red "Tell Delta what you ate", which D1
   inserts between the totals and Today's meals. D1 restyles these rows; it doesn't rebuild them.

**L18a build notes (2026-12-13, FEATURE, Builder merges).**

- **Where.** `src/ui/screens/body/FuelMeals.tsx` (`FuelTodayMeals`, `FuelSavedMeals`) and `fuelMeals.css`, placed by
  `BodyScreen`'s meal content only when `fuelOnly`. BODY's and the LOG sheet's meal views take the old branch
  unchanged: no BODY or LOG-sheet test changed.
- **Order on FUEL:** totals > FITS NOW and protein heads-up lines (and, from the eating window alert, "Log a saved
  meal" with the full FITS NOW block) > Today's meals · n > Your saved meals > the button row > Food history (when
  opened) > SAME AS YESTERDAY > SHOW ADD MEAL > meal plan > water > eating window.
- **Today's meals** is not a disclosure: one row per meal, newest first, the name and "7:55 PM", then "380 kcal ·
  26 g protein" plus the source label ("saved meal" on FUEL) where one exists; six show, then "Show all n". The row (`Edit <name>`) opens
  `LogEntrySheet` as before. The FUEL-only branches of the old "SHOW TODAY'S MEALS" disclosure stay for BODY.
- **Saved meals.** `getLikelySavedMeals(now, 5)`, the very call the MEAL sheet's LIKELY NOW makes
  (`getRecentSavedMeals(limit, now)`), read with FUEL's other readings. Search filters every active saved meal by
  name; a miss says "No saved meal matches." with Search all foods, which opens the MEAL sheet's SEARCH ALL FOODS with
  the words (App's existing `mealRequest.query`). Each row is a plain line: the name (`Open <name>`) opens the MY
  MEALS sheet on its servings page (App sets `mealRequest.id` and opens `myMeals`; `RecordSheets` now applies an id
  request to MY MEALS too, and nothing else), and a small bordered **Log** (44 px, not filled), named "Log" inside the
  "Saved meal <name>" group so it never doubles the LOG sheet's own "Log <name>" while FUEL stays mounted. "Logged
  7:42 PM" is the latest log of that saved meal on this lived day. The log confirmation shows under its row (or above
  the list when the meal isn't on screen); no UNDO after a plain log.
- **Height.** With ten saved meals and three logged, FUEL from its top to the water section at 360 px: **3871 px
  before** (`cd2616f`), **about 1900 px after**, under half; the test pins it. Screenshots:
  `screenshots/GRAYSON-SAVED-MEALS-001/l18a-fuel-before-360.png` and `l18a-fuel-after-360.png`.
- **Food history** opens lower on the shorter page, so the opened history is at least a screen tall and its title
  still lands just under the header (TapFixes001 unchanged).
- **One FUEL test relabelled:** `GraysonNavSliceA` no longer taps "SHOW TODAY'S MEALS" (the meals are open).
- **Tests.** `tests/browser/SavedMeals001a.test.tsx`: order and no MY MEALS label or count; fix in 1 tap (3 with the
  save) with RENAME, hold REMOVE and UNDO in FUEL; five rows in LIKELY NOW's order, small unfilled Log, Logged time,
  no `btn-primary`; Log from a row updates Today's meals at once with no UNDO; name to SERVINGS; All saved meals;
  search, Log from a match in 2, a miss to SEARCH ALL FOODS; edit a saved meal in 3; six then Show all; axe and no
  overflow at 320, 360 and 412; the height.
- **Review fixes (first review FAIL).** `RecordSheets` forgets its meal read when it closes, and treats a request
  still waiting at close as used, so FUEL's tap on a meal saved since MY MEALS last opened finds that meal rather than
  "That saved meal is unavailable" (a test makes the meal through NEW MEAL › Save for next time and fails without
  the fix). The five saved rows show LIKELY NOW's latest order; only after a Log on FUEL do they hold the order
  they had (`steadyOrder`) until FUEL is left, so the log doesn't move a row under the next tap. A meal logged
  elsewhere or saved through the MEAL sheet shows in the five at once (tests for both, with the search empty). The
  rows are disabled during a food search too.
- **Second-builder review (Gavin's side) at `d5f2f6fb`.** No blocking findings; two acted on. Today's meals rows
  are two short lines at 360 px: the name with the time on the right, then "380 kcal · 26 g protein · saved meal".
  FUEL says "saved meal" for the shared "from your saved meal"; other sources keep their label. A save from a sheet
  over FUEL (App's write count) lets a held order go, so a meal saved and logged there joins the five at once.

### L18b — ask before a second log, and KEEP ONE (PROTECTED; his yes, 2026-12-12)

1. **Before, not after.** When he taps Log (FUEL rows, the MY MEALS and MEAL sheets' rows, the servings page's LOG,
   FITS NOW's LOG) on a saved meal **already logged on this lived day within the last 60 minutes**, nothing logs yet.
   Under the row, one quiet line: **"Logged at 7:42 PM, 6 minutes ago. Log it again?"** with **LOG AGAIN** and
   **FIX THAT ONE** (opens the earlier log's fix sheet). One more tap logs it; it never blocks. SAME AS YESTERDAY
   keeps its own rule (it already hides once today has every one of its meals).
2. **The window is his:** 60 minutes by default, 15 to 240 or **Off**, in YOU › Settings beside Food lookup, a device
   preference that travels with the native backup like the weight trend preference. Off means no ask.
3. **KEEP ONE.** When Today's meals holds the same saved meal (or the same name with the same calories and protein,
   `isSameMeal`) logged two or more times **within the window of each other**, one quiet line over those rows:
   **"Breakfast bowl is logged 4 times between 7:40 and 7:58 PM."** with **KEEP ONE** (removes all but the first
   through `voidMealLog`; one UNDO puts every one back through `LOG_VOID_UNDONE`) and **THEY'RE RIGHT** (hides the
   line for that meal on that day, device-local). FUEL's Food history shows the same line on a past day, so last
   night's extras can be cleared the same way.
4. **The check is a read** in the application layer (`sameFoodQueries.ts` or beside it), over `getMealEntries`; the
   pure `isSameMeal` is reused as is. No Engine change, no event, no Dexie version. The dead after-log state
   (`duplicateMeal`, `handleDuplicateMealRemoveThisOne`) is removed, since this replaces it; `findDuplicateMeal`
   stays with its tests if SAME AS YESTERDAY still reads it.
5. **Record the amendment** in `docs/decisions/GRAYSON-DOUBLE-LOG.md`: OWNER-GO-001's "Same-meal and same-food prompts
   are gone" now allows this one ask before a second log and the KEEP ONE line, with his words.

**L18b build notes (2026-12-13, PROTECTED, Gavin merges).**

- **Where.** The reads are `src/application/mealRepeat.ts` (beside `sameFoodQueries.ts`): `findRecentLog` and
  `findRepeatGroups` are pure over `getMealEntries`; `keepOneMeal` voids all but the first inside one
  `writeAtomically(DAY_WRITE_TABLES)` and `undoKeepOne` puts each back through `putBackLogEntry`. The window is
  `src/persistence/mealRepeatPreference.ts` (`beyond.mealRepeat.v1`, added to `TRAVELLING_SETTINGS`); THEY'RE RIGHT
  marks (`beyond.mealRepeatOk.v1`, at most 200) stay on the phone and do not travel. The UI is
  `src/ui/components/MealRepeat.tsx`: `useRepeatAsk` (the ask), `RepeatAskLine`, and `RepeatGroupLines` (KEEP ONE).
- **Every Log asks.** FUEL's saved rows and FITS NOW (BodyScreen `fuelLog`); the MEAL and MY MEALS sheets' rows, the
  MEAL sheet's FITS NOW and the servings page (RecordSheets). The sheet checks the day and time the log would land on
  (a chosen past day and WHEN included) without opening a day first; with no day yet there is nothing to repeat. A
  failed read logs without asking. FIX THAT ONE opens `LogEntrySheet` on the earlier log (FUEL's own, or the sheet's).
  The ask closes with the sheet and never shows after a plain log. BODY's own meal Log is unchanged.
- **KEEP ONE** sits over Today's meals on FUEL and over a past day in Food history (not the current day there, which
  Today's meals already shows). With the ask Off, the line still reads over the default hour.
- **Setting:** "Ask before logging a meal again within" in YOU › Settings › TARGETS, right after FOOD LOOKUP.
- **Removed:** BodyScreen's unrendered `duplicateMeal` state, `handleDuplicateMealRemoveThisOne` and its after-log
  `getDuplicateMealCheck` call. `getDuplicateMealCheck`, `findDuplicateMeal` and their tests stay (SAME AS YESTERDAY).
- **Tests:** `tests/integration/mealRepeat.test.ts` (59 vs 61 minutes, Off, copy, runs, one-offs by name and numbers,
  KEEP ONE all or none, UNDO, THEY'RE RIGHT, the setting through the backup's settings block) and
  `tests/browser/MealRepeat001.test.tsx` (every Log path, LOG AGAIN logs one, FIX THAT ONE, 61 minutes, Off, 15
  minutes, KEEP ONE + UNDO, THEY'RE RIGHT, Food history's past day, the setting and a reload, axe and no overflow at
  320, 360 and 412 px). With the ask switched off in code, 8 of the 14 browser tests fail. Screenshot:
  [l18b-fuel-ask-keep-one-360.png](screenshots/GRAYSON-SAVED-MEALS-001/l18b-fuel-ask-keep-one-360.png).
- **After the first review (FAIL, one blocker).** LOG AGAIN ran the log as it stood at the first tap, so changing
  servings, WHEN or the day under an open ask logged the old choice. The sheet's ask now closes when the page, the
  meal, servings, WHEN, the day, the clock pick or the search changes (tested: 3 servings then LOG AGAIN logs 1020
  kcal; YESTERDAY closes it; the test fails with the old rule). Also: FUEL's ask closes when FUEL is hidden or the
  lived day changes; a second tap while the first is checking is ignored; THEY'RE RIGHT covers the meal for the whole
  day (every run), not one run; KEEP ONE with nothing left to remove shows no "removed 0" and no UNDO.
- **#847's note (Next up).** A fix or KEEP ONE on FUEL itself now lets go of the saved rows' order held after a Log,
  like a sheet's save. The hold remembers the write count it was taken under, so the release happens in the same
  render rather than waiting for a ref cleared in an effect.

### L18c — UNDO for a saved meal's edit, and bring back a put-away meal (PROTECTED)

1. **SAVE CHANGES** on EDIT SAVED MEAL shows "Saved. UNDO" for the fix-undo window (`FIX_UNDO_MS`); UNDO puts back the
   saved meal row exactly as it was, its source included (a small restore command beside `updateSavedMeal`).
2. **ARCHIVE becomes Put away**, the word L16a's habits use, still a hold, with UNDO. The MY MEALS sheet's list ends
   with **"Put away (n)"**; each put-away meal has **BRING BACK** (clears `archivedAt`). No delete is added.
3. Past logs never change (they keep their snapshot). A put-away meal can't be logged until it's back, as today.
4. `archiveSavedMeal`'s "one-way" comment and the persistence notes say it is reversible now. `archivedAt` already
   travels in the backup; no schema or Dexie version change. Backup round-trip test for a meal put away and brought
   back.

### L18c build notes

- **Built as asked, with three choices.** (1) Put away is one tap with UNDO, not press and hold: UNDO and BRING BACK
  make it reversible, and L16a's habits and TRAIN's routines put away in one tap too. (2) BODY's saved meal list (the
  meal-focused BODY view) gets the same words and UNDO (its ARCHIVE is PUT AWAY; SAVE MEAL shows "Saved <name>." with
  UNDO), so the app says one thing; one BODY test's button name changes from ARCHIVE to PUT AWAY, nothing else in it.
  (3) An UNDO of an edit checks the meal still stands as the edit left it; if it changed since, nothing is undone and
  it says so. A change in a sheet over FUEL now re-reads FUEL (`onSaved`), so a put-away meal leaves FUEL's rows at
  once and an edit shows there at once.
- **Data:** `undoSavedMealEdit(before, after)` and `bringBackSavedMeal(id)` in `application/nutritionCommands.ts`
  (each in one write), `getPutAwaySavedMeals()` in `nutritionQueries.ts`. No event, schema, Dexie version or Engine
  change; `archivedAt` already travels in the backup. Decision
  [GRAYSON-SAVED-MEAL-PUT-AWAY](../decisions/GRAYSON-SAVED-MEAL-PUT-AWAY.md); NUTRITION-001 amended in the register.
- **L18b re-review notes taken here.** Note 1: a repeat check that a dismiss overtakes while it reads now neither
  asks nor logs (a round counter in `useRepeatAsk`). Note 4: the held saved-row order is now tested through FUEL
  itself (a Log holds it, a fix on Today's meals lets go). Note 5: the checkpoint no longer lists #848 as open.
- **After the review (PASS, non-blocking notes).** The sheet's ask no longer closes when App re-renders with a new
  `open` (its once-a-minute tick), which could drop a Log tap mid-check with the round counter and, since L18b, could
  close an open "Log it again?"; the UNDO line names the meal ("Saved Turkey wrap."), so it can't be taken for
  another meal's; MORE's search labels a put-away meal PUT AWAY, not ARCHIVED.
- **Tests:** `tests/integration/savedMealUndo.test.ts` (every field and the source back; rename-only; changed since;
  past logs; offered nowhere while away, FITS NOW included; idempotent; most recent first; backup round trip) and
  `tests/browser/SavedMealUndo001.test.tsx` (FUEL to SAVE CHANGES in 3 taps and UNDO; the window ends; changed since;
  Put away from FUEL's sheet leaves FUEL and UNDO returns it; Put away (n), BRING BACK and its UNDO, axe at 360 px;
  BODY's list; the held order through FUEL; the overtaken check). Screenshot:
  [l18c-my-meals-put-away-360.png](screenshots/GRAYSON-SAVED-MEALS-001/l18c-my-meals-put-away-360.png).

### L18d — FUEL's first row down to four (PROTECTED; his yes, 2026-12-12)

Design 1 item 14a, built now, with one difference until D1 adds "Tell Delta what you ate":

1. One row, sentence case: **Log a meal · Scan barcode · My meals · Food history**. Log a meal opens the MEAL sheet,
   which already holds search, SEARCH ALL FOODS, quick add, new meal and the talk button, so it stands in for 14a's
   "Search foods" until D1's red Tell Delta goes above the row and Log a meal becomes Search foods.
2. **Targets** (option A, Gavin 2026-12-08): the editor stays in YOU › Settings; FUEL keeps the numbers and WHY THIS
   TARGET with one quiet link under the totals, **"Change targets in YOU"**.
3. **Water**: the water section's own add buttons stay (one tap). **Protein only**: the +LOG sheet's list gains
   **PROTEIN** (it isn't there today, so 14a's "stays one tap on +LOG" needs it), and FUEL keeps a "Protein only" row
   under Today's meals. **Meal tools**, **Plan my meals** (one name, once, its button "Draft a plan") and **Food
   lookup** (when shown) become rows lower on FUEL beside what they act on.
4. Amend [GRAYSON-NAV-MAP-001](GRAYSON-NAV-MAP-001.md)'s FUEL rows for every path that changes, with the new tap count.
   Stop if any FUEL path would pass two taps.

**L18d build notes (2026-12-14).** FUEL's row is the four buttons, one line at 320 to 412 px (group "Food tools").
Under it, two quiet rows: Meal tools and Food lookup (only when Food lookup is on). Protein only is a row under Today's
meals. "Change targets in YOU" is an underlined link under the totals, next to WHY THIS TARGET, and opens YOU's targets
editor. The meal plan section is "Plan my meals" once, its button "Draft a plan". +LOG's list gains PROTEIN after MEAL.
One addition the brief didn't name: without the Water button, the WATER sheet's custom amount and entries would have been
three taps (+LOG, WATER, Custom), past the two-tap stop, so FUEL's water card gained the + (Log water) its nutrition card
already had: WATER is one tap, custom amount two. The old test for a Water button in the row now checks the water
section's add buttons instead; every other existing test changed labels only. Tests:
`tests/browser/SavedMeals001d.test.tsx` (every FUEL path one or two taps, axe at 320/360/412, logs nothing). Screenshot:
[l18d-fuel-four-buttons-360.png](screenshots/GRAYSON-SAVED-MEALS-001/l18d-fuel-four-buttons-360.png).

## Tap counts (from FUEL, 360 × 640, ten saved meals, three logged)

| Path | Today | After |
|---|---|---|
| Fix a meal eaten today, to the fix sheet | 2, behind a closed disclosure and the button row | **1** (L18a) |
| Fix a meal eaten today, amount saved | 4 | **3** |
| Log one of the five likely-now saved meals | 1, after scrolling to its card | **1**, no scroll past the cards |
| Log any other saved meal | 1, after scrolling | **2** (type in search, Log) or All saved meals, Log |
| Edit a saved meal | 3, after scrolling (SHOW MANAGE, EDIT, SAVE MEAL) | **3** (name, EDIT SAVED MEAL, SAVE CHANGES) |
| Tap Log on a meal logged 6 minutes ago | logs a duplicate | with L18b: asks; FIX THAT ONE reaches the first log in **2** |
| Remove three extra logs of one meal | 3 × (open disclosure, meal, hold REMOVE) | L18a: 3 × (meal, hold REMOVE); L18b: **1** (KEEP ONE) |

## Acceptance a builder can test

- **L18a:** at 360 px FUEL shows "Today's meals · n" open, under the totals and above the saved meals, with no
  "MY MEALS" label or "meals logged today" line on FUEL, and the order of slice L18a item 1; a meal row opens the fix sheet in one tap and EDIT AMOUNT,
  RENAME, hold REMOVE and UNDO all work from it with FUEL still the active tab; "Your saved meals" shows a search
  then at most five rows in LIKELY NOW's order, each with a small unfilled Log; a meal logged today reads "Logged
  <time>"; the name opens the MY MEALS sheet on that meal; "All saved meals (n)" opens the full list; search filters,
  and a miss offers Search all foods. **No `btn-primary` inside the saved-meal list.** With ten saved meals and three
  logged, FUEL's height down to the water section is at least **half** of today's (measured before and after in the
  PR). BODY's and the LOG sheet's meal views unchanged (their tests pass untouched). Tap tests for every row of the
  table. axe at 320, 360 and 412 px. 360 px before-and-after screenshots.
- **L18b:** Log on a meal logged 59 minutes ago asks; at 61 minutes (or with Off) it logs; LOG AGAIN logs exactly one;
  FIX THAT ONE opens the earlier log; every log path listed asks; the window setting saves, survives a reload and
  travels through a backup; KEEP ONE removes all but the first, one UNDO restores them all; THEY'RE RIGHT hides the
  line for that meal and day only; a past day in FUEL's Food history shows and clears the same way; the after-log
  dead code is gone and no prompt shows after a plain log.
- **L18c:** saved meal edit UNDO restores every field and the source; Put away with UNDO; Put away (n) and BRING BACK;
  a put-away meal is not offered in FUEL, the sheets or FITS NOW until brought back; past logs unchanged; backup
  round trip.
- **L18d:** FUEL's first row is exactly the four buttons in sentence case; Change targets in YOU opens the editor;
  PROTEIN is on +LOG's list; Meal tools, Plan my meals and Food lookup are reachable as rows; NAV-MAP amended; no FUEL
  path past two taps (path tests).
- Every slice: green CI, an independent exact-head PASS. L18a the Builder may merge under the delegation; L18b to L18d
  Gavin merges.

## REUSE / OWN / BUILD FROM SCRATCH

- **REUSE:** the MY MEALS sheet's `record-meal-row` rows, search and servings page; `getRecentSavedMeals` (LIKELY
  NOW's order); `LogEntrySheet` (fix, rename, hold remove, UNDO); `voidMealLog` and `LOG_VOID_UNDONE`; `isSameMeal`;
  `useUndoWindow` and `FIX_UNDO_MS`; L16a's Put away · BRING BACK pattern; the weight trend preference's backup path.
  Proven patterns: a food diary that opens on today's entries with recent foods as compact rows and a search on top
  (MyFitnessPal, Cronometer, MacroFactor's food log); "already logged" marks on recent foods (MacroFactor).
- **OWN:** FUEL's order and row wording, the one-hour ask and its window, KEEP ONE, and the tap tests.
- **BUILD FROM SCRATCH:** none.

## Excluded

The red "Tell Delta what you ate" and every other Design 1 change not named here; Delta's meal logging (L1);
TODAY; Health Bridge; any Engine, event or Dexie change; deleting a saved meal; streaks, counts or badges for meals.

## Stop and ask Gavin if

- A FUEL path would pass two taps.
- The saved meal can't open on its own servings page without a new screen.
- L18b's check would need an Engine change or a new event.
- A BODY or LOG-sheet meal test would have to change to make FUEL's new order pass.
- A test would have to be deleted or weakened rather than relabelled.

## Risks

- **Design 1's FUEL slice comes later.** L18a follows item 14's order on purpose, so D1 restyles rather than redoes.
- **The ask can annoy.** It is one line, one extra tap, only inside his window, and Off is one setting away.
