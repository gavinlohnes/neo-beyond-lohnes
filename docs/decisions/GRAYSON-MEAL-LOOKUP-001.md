# GRAYSON-MEAL-LOOKUP-001 — Delta logs meals from real numbers (owner go, 2026-11-27; add-ons 2026-11-29)

Gavin approved the [brief](../agent/GRAYSON-MEAL-LOOKUP-001.md) on 2026-11-27: 21:23 CT, **"2 and 6 we can wait until
1.1"**; 21:28 CT, **"Add to 1.1"**; 22:17 CT, "We will just focus on getting to 1.1"; 22:28 CT, on the 1.1 briefs,
**"You start here and get ready for a builder to start."** His standing rule: **"I should be able to edit and tweak or
correct everything in this app."** On 2026-11-29, 21:09 CT, on three add-ons from the Grok Round 2 FUEL research:
**"Add all 3."** Merging the brief approved its defaults. Slice A shipped in 1.0 (row A1, #758). Slices B and C are
row L1 of the Launch 1.1 table in [GRAYSON-BUILD-ORDER](../agent/GRAYSON-BUILD-ORDER.md), lane PROTECTED, Gavin merges.

On 2026-11-30 (after this environment couldn't reach Open Food Facts to check that its name search answers a browser
call), Gavin chose the builder's recommendation: **"We will do what you recommend"**. Open Food Facts' name search is
built as written, and any failure, a browser that refuses the call included, reads as "no match", so the lookup goes on
to Delta's estimate and the card says so. His phone check settles it.

## Slice A: USDA search numbers are right (row A1, #758)

- Search requests name USDA's supported `Foundation`, `SR Legacy`, `Survey (FNDDS)` and `Branded` data types
  explicitly.
- USDA standardizes Branded nutrient values to a 100 g or 100 ml basis. When a branded search row gives a gram or
  milliliter serving, BEYOND scales calories, protein, carbs, fat, fiber and sodium to that serving and labels it with
  normalized `g` or `ml` units.
- When a branded serving unit cannot identify the 100-unit basis, BEYOND does not guess a conversion and labels the
  returned numbers `100 g`.
- The existing meal-search review and logging flow is otherwise unchanged. Search remains a live, uncached proposal;
  manual entry remains available when lookup fails.

Live evidence on 2026-11-27: USDA `/foods/search`, filtered to `Branded`, returned Cheerios FDC `2517161` with a
20 `GRM` serving and 359 kcal per 100 g. The corrected result is 71.8 kcal per 20 g serving.

## Slices B and C (row L1): the defaults, as built
1. **Lookup order.** His saved meals first, then USDA FoodData Central (Foundation, SR Legacy, Survey (FNDDS) and
   Branded, from USDA's OpenAPI spec), then Open Food Facts by name. Delta's own estimate only when nothing matches.
2. **BEYOND fills the numbers, not Delta.** Delta picks the match (`source`, `source_id`) and the amount (`servings`);
   BEYOND refills the card from the record and again at LOG. A match this session didn't find is refused.
3. **The card says where the numbers came from**, in one line under the meal: "USDA · Egg, whole, cooked ·
   2 × 100 g", "Your saved meal", "Your usual", "Delta's estimate"; "amount guessed" when he didn't say how much.
4. **Tap to fix.** The amount is editable in place, OTHER MATCHES lists the next two, and EDIT opens NEW MEAL
   prefilled. After logging, the existing correction path fixes the entry.
5. **Confirm stays as today.** A saved meal logs at once with UNDO (ALFRED-ACT-001). A looked-up food or an estimate
   stays a card until LOG. FOOD LOOKUP's "log a looked-up food at once, with UNDO" is off by default.
6. **The free helper looks it up too.** FIND "x" FREE runs the same lookup inline and shows the top match as a card,
   with no Alfred call and no cost; SEARCH ALL FOODS opens the full search sheet.
7. **Every entry keeps its source.** `MEAL_LOGGED` and saved meals carry optional `source` (`saved`, `usda`, `off`,
   `label`, `estimate`) and `sourceId` (FDC id or barcode, kept as a string). Shown in FUEL, DATA's meals, the entry's
   fix sheet, HISTORY and the records CSV (`numbers_from`, `record_id`, `edited`; the existing `source` column still
   says who entered it). Backups carry them as ordinary optional fields; older records read as "not recorded". A kept
   food logs with the source it came from until he changes its numbers; then they are his ("saved").
8. **His usuals come first.** "The usual" or "my usual breakfast" matches the saved meal he has logged most within two
   hours of this time of day in the last 30 days (14, 30 or 90 in settings); the card says "Your usual".
9. **Gentle on free services.** Lookups are cached in memory for the session only. Open Food Facts is asked only when
   USDA has no result naming every word he said, and at most 10 searches a minute. Offline, only his saved meals are
   searched and Delta marks its numbers as an estimate.
10. **Delta shows what it assumed** (add-on). An estimate lists each food with the amount Delta assumed, plus a
    cooking-fat line when a food is usually cooked in fat and he didn't say how. Each line can be changed or removed;
    the card's totals are the lines' sum, logged with source `estimate`.
11. **Barcode data says it is community data** (add-on). An Open Food Facts result reads "Open Food Facts · … ·
    entered by other users · check the label", on Delta's card and on the meal sheet. Kept as his own meal (SAVE +
    REMEMBER MEAL, or editing a kept food's numbers), the numbers are his ("saved"). PHOTO OF LABEL waits for L3.
12. **Rename a logged meal** (add-on). From the entry's fix sheet (RENAME, with UNDO) and through Delta's `fix_entry`.
    `MEAL_LOG_CORRECTED` gains an optional `name`; a correction without one keeps the name it had. Append-only, the
    entry reads edited, its source and saved-meal link stay, and the saved meal's own name never changes.

## Everything is his to change
MORE → Nutrition targets → FOOD LOOKUP, with RESET: each lookup step on or off (saved, USDA, Open Food Facts), branded
foods, log looked-up foods at once (off), "the usual" window, and the free helper's inline lookup. It travels with
backups (`beyond.foodLookup.v1`).

## Locks kept
FIELD-AUTHORITY-001 (LOG is the card's one red action), NAV-001 (no new tab, screen or menu entry), BRAND-MARK-003
(existing tokens only). No Dexie version change; no change to targets, the burn estimate or FITS-NOW.

## After review (#828, 2026-12-09)
- **Provenance comes only from what actually produced the numbers.** A meal he types himself in the free helper
  carries no source and reads "not recorded", like a NEW MEAL in the meal sheet. It is never "Delta's estimate"; only
  Delta's own estimates are.
- **A saved meal keeps the source it was saved from.** A meal kept from a USDA or Open Food Facts match logs with
  that source until he changes its numbers. Lookup and "the usual" list it as his saved meal, because the name and
  amount are his. FUEL, HISTORY and the CSV show where the numbers came from. That is default 7's "every entry keeps
  its source", read strictly.
- **Session cache:** only a non-empty answer is kept. A failed or capped search is asked again next time.
- **"The usual":** a removal he put back counts again. Times are the logged times; a later re-time (`LOG_RETIMED`)
  isn't applied here.
