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
