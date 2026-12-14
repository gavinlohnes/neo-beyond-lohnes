# GRAYSON-SAVED-MEAL-PUT-AWAY — a saved meal's edit has UNDO; Put away is reversible (owner go, 2026-12-12)

**Amends NUTRITION-001** ("Editing or archiving it changes the preset going forward only") and the saved-meal half of
GRAYSON-FIX-UNDO-001's and GRAYSON-OLD-RECORDS-001's exclusions ("archiving saved meals", "bringing back an archived
saved meal").

Gavin, 2026-12-12 20:34 CT, on FUEL during a shift, couldn't find where to edit a breakfast he'd logged; his standing
rule is that everything editable has an undo. Merging
[GRAYSON-SAVED-MEALS-001](../agent/GRAYSON-SAVED-MEALS-001.md) approved slice L18c; L18c is PROTECTED and merges
with his own merge of its PR.

1. **SAVE CHANGES** on a saved meal (the MY MEALS sheet's EDIT SAVED MEAL, and BODY's saved meal list's SAVE MEAL)
   shows "Saved Turkey wrap." (the meal's name) with **UNDO** for the fix-undo window (`FIX_UNDO_MS`, 8 seconds). UNDO puts the saved meal back
   exactly as it was, its name, numbers and source (`source`, `sourceId`) included, through
   `undoSavedMealEdit(before, after)` beside `updateSavedMeal`. If the meal changed again since the edit, nothing is
   undone and it says so: "It changed again since, so nothing was undone."
2. **ARCHIVE becomes Put away**, the word L16a's habits and TRAIN's routines use. It is still a hold on the meal
   (`archivedAt`), never a delete, and now one tap with **UNDO** instead of press and hold: "Turkey wrap put away. Past
   logs stay." The MY MEALS sheet's list ends with **"Put away (n)"**, most recently put away first; each has **BRING
   BACK** (`bringBackSavedMeal`, which clears `archivedAt`), itself with UNDO. No delete is added. MORE's search
   labels a put-away meal PUT AWAY.
3. **Past logs never change** (each `MEAL_LOGGED` keeps its own snapshot). A put-away meal is offered nowhere (FUEL's
   rows and search, FITS NOW, LIKELY NOW, the MEAL and MY MEALS sheets) and can't be logged until it's back, as before.
   A change made in a sheet over FUEL re-reads FUEL at once.
4. **No new data.** Saved meals stay directly-mutable presets with no event trail. `archivedAt` already travels in the
   native backup; no schema, event or Dexie version change. A backup round trip keeps a put-away meal put away and a
   brought-back meal active.
