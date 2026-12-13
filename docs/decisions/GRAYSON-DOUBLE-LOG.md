# GRAYSON-DOUBLE-LOG — ask before a second log of a saved meal, and KEEP ONE (owner go, 2026-12-12)

**Amends OWNER-GO-001** ("Same-meal and same-food prompts are gone", 2026-10-29) for one case only.

Gavin, 2026-12-12 20:34 CT, on FUEL during a shift: "I also tried to add and edit a meal I had for breakfast and it took
me a long time to find where to even go as well as to edit it. I ended up logging the meal 3 more times before I figured
it out." Asked whether FUEL should ask before a second log (option 1, recommended) or stay silent (option 2), he
answered at 21:03 CT: **"Yes to both"** (L18b and L18d). [Brief](../agent/GRAYSON-SAVED-MEALS-001.md), slice L18b.

1. **One question, before, never after.** When he taps Log on a saved meal already logged on the same lived day within
   his window, nothing logs yet. One quiet line under the row: "Logged at 7:42 PM, 6 minutes ago. Log it again?" with
   **LOG AGAIN** (logs it, one tap) and **FIX THAT ONE** (opens the earlier log's fix sheet). It never blocks.
   It applies to every saved-meal Log: FUEL's saved rows and FITS NOW, the MEAL and MY MEALS sheets' rows and FITS NOW,
   and the servings page. SAME AS YESTERDAY keeps its own rule. Nothing shows after a plain log: OWNER-GO-001's
   "log confirmations are the message only" and FIX-UNDO-001's "undo only after a fix or removal" still hold.
2. **The window is his:** 1 hour by default; 15, 30 or 45 minutes, 1.5, 2, 3 or 4 hours, or **Off** (no ask), in
   YOU › Settings › TARGETS beside Food lookup. It is a phone preference (`beyond.mealRepeat.v1`) that travels in the
   native backup's settings block like the other preferences there.
3. **KEEP ONE.** When a day holds the same meal (`isSameMeal`: the same saved meal, or the same name with the same
   calories and protein) logged two or more times, each within the window of the one before, one quiet line sits over
   Today's meals: "Turkey wrap is logged 4 times between 7:42 and 7:47 PM." **KEEP ONE** removes all but the first in
   one write through the existing removal (`MEAL_LOG_VOIDED`); one **UNDO** (the 8-second fix window) puts every one
   back (`LOG_VOID_UNDONE`). **THEY'RE RIGHT** hides that line for that meal on that day, on this phone. FUEL's Food
   history shows the same line on a past day. With the ask Off, KEEP ONE still reads over the default hour.
4. **No new data.** Both are reads over the day's standing meals in `application/mealRepeat.ts`; no Engine change,
   no new event, no Dexie version. The after-log duplicate state that OWNER-GO-001 left unrendered in FUEL
   (`duplicateMeal`, `handleDuplicateMealRemoveThisOne`) is removed; `findDuplicateMeal` stays, since SAME AS
   YESTERDAY still reads it.
