# GRAYSON-LABEL-SCAN-001 — a photo of a nutrition label fills a food

- **Authorization:** Gavin, 2026-11-27. 21:23 CT: **"2 and 6 we can wait until 1.1"**; 21:28 CT: **"Add to 1.1"**;
  22:28 CT, on the 1.1 briefs: **"You start here and get ready for a builder to start."** Merging the brief
  ([GRAYSON-LABEL-SCAN-001](../agent/GRAYSON-LABEL-SCAN-001.md)) approved its defaults. Build order row 5 (L3a), from
  2026-12-25 Claude Code's. Gavin, 2026-12-25: **"Build and grow Beyond as much as you can and merge everything."**
- **Lane:** PROTECTED (a photo goes to Anthropic; a model's numbers become his records). Merged after an independent
  exact-head PASS and green CI.

## What L3a decided (slice A)

1. **Where.** PHOTO OF LABEL beside SCAN BARCODE in the MEAL sheet, and on the "not found" line after a barcode miss. Not
   red.
2. **Taking it.** TAKE PHOTO (the camera, `capture="environment"`) or CHOOSE A PHOTO (one he has). The photo is shrunk on
   the phone to 1280 px on the long side, JPEG 0.85, before it is sent: about 1,500 image tokens, so one read costs about
   $0.0002 on the everyday model (well under the brief's "a few cents" stop line). His phone check measures it on real
   labels.
3. **Reading it.** One call with his Delta key and the everyday model (`ALFRED_MODELS.everyday`), forced through one tool,
   `record_label`, for a structured answer: name, serving as printed, serving grams, calories, protein, carbs, fat, fiber,
   sodium, and the fields it couldn't read. `readLabelAnswer` (`src/domain/labelAnswer.ts`) checks it: units (mg and g
   converted, kJ and anything else left blank), ranges per serving, "<1 g" as 0.5. The cost is added to the monthly spend
   line and the call stops before sending at his cap.
4. **He confirms.** The reading fills a form: name, serving, the six numbers and servings eaten, all editable. A number it
   couldn't read is blank, never guessed and never 0, and one line names the blanks. LOG, the page's one red action, waits
   for a name, calories, protein, carbs and fat; fiber and sodium may stay blank (not recorded). Nothing is saved before
   LOG. The entry's source is `label`: "From the label" under LOG, "from the label" on the logged entry in FUEL and
   HISTORY.
5. **The sanity line.** When calories differ from 4 × protein + 4 × carbs + 9 × fat by more than 20%: "These numbers
   don't add up. Check them against the label." Quiet under 20 kcal, with a blank number, and when off. Never blocks LOG.
6. **His copy next time** is slice B (a barcode on saved meals needs a Dexie version). In slice A, "Save for next time"
   (on) keeps the food as one serving, so it is in LIKELY NOW and search from then on.
7. **The photo isn't kept.** It is only an argument to the call: never in the database, the backup or anywhere else. Until
   his first label is sent: "The photo goes to Anthropic with your key to read the numbers, and isn't kept."
8. **Without the reader.** Off, no Delta key, at the cap, or offline: one line says why, with NEW MEAL right there.

## Everything is his to change (FOOD LOOKUP card, with RESET)

PHOTO OF LABEL on or off (on), and the sanity line's threshold: 10, 20 or 30%, or off (20%). Slice B adds the barcode
settings.

## Not in L3a

The barcode memory on saved meals (slice B, the next free Dexie version after L3a merges), ingredient lists, allergens,
micronutrients beyond fiber and sodium, keeping photos, and anything sent to Open Food Facts.

## Slice B: the barcode memory (built 2026-12-26)

Gavin's approval of the brief covered a `barcode` index on saved meals, written as Dexie v30. INSIDE-001 took v30, so
slice B uses v34, the next free version, as the build order's row 5 said.

1. **Schema.** Dexie v34 adds a `barcode` index to `savedMeals`. It is an index only, with no upgrade callback: no
   existing row is touched, and a meal with no barcode just isn't in the index. `SavedMeal.barcode` is optional and
   digits only (6 to 14, which covers UPC-E's 6 up to GTIN-14).
2. **His copy keeps it.**
   - After a barcode miss, the meal he saves next from PHOTO OF LABEL or NEW MEAL keeps that barcode. A food he logs
     from Open Food Facts after a scan keeps its barcode too.
   - The "not found" line offers PHOTO OF LABEL and NEW MEAL right there, and says "The meal you save next keeps this
     barcode, so the next scan finds it."
   - A kept food reused from before slice B gains its barcode the next time it's logged from a scan.
   - The barcode belongs to the saved meal, never the log. Leaving the scan, label and new-meal pages forgets it, so it
     can't land on an unrelated meal.
3. **His copy comes first** (default 6).
   - A scan checks his saved meals before Open Food Facts, offline: first the barcode index, then a meal kept from Open
     Food Facts before slice B, whose record id is the barcode.
   - That fallback counts any record id but USDA's (an FDC id is digits too), so a label meal saved from a logged entry
     is found by its carried barcode as well.
   - UPC-A (12 digits) and its EAN-13 form (the same with a leading 0) are one barcode.
   - Only active meals count, most recent first. A put-away meal is never offered.
   - A match opens its SERVINGS page with "Your saved meal for this barcode." and makes no network call.
4. **The editor.** EDIT SAVED MEAL has "Barcode (optional)": add it, change it, or empty it to remove it. A barcode that
   isn't 6 to 14 digits says so and holds SAVE CHANGES. Changing only the numbers keeps the barcode (the numbers become
   his own, as default 11 says). For a meal kept before slice B, the field starts with its record id, so saving writes
   it as the barcode. Emptying that field removes the barcode and also the record id that was one (never a USDA
   id), so no scan finds the meal by it. Its source stays, and past logs keep their own record id (#1024's review note 1).
   A kept food reused after a scan learns its barcode only if it came from that same barcode, so a same-named
   product never takes it. NEW MEAL on the "not found" line opens an empty form.
5. **CSV and backups.**
   - A log from a saved meal that has a barcode and no other record id carries the barcode as its `sourceId`, so the
     meals CSV's `record_id` shows it.
   - Backups dump whole tables, so the barcode travels with its saved meal. A backup made before slice B loads as it
     stands: no barcode.
6. **Settings** (FOOD LOOKUP card, with RESET):
   - "Saved meals keep the barcode they came from" (on).
   - "A barcode scan finds your saved meal before Open Food Facts" (on).
7. **The #975 note.** A thousands group never starts with 0, so a label's "0,125 g" is left blank to fill in, not read as
   125. "1,580 mg" and "2,5 g" read as before.
