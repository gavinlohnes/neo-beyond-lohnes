# GRAYSON-SLEEP-WRONG — a wrong Garmin night (owner go, 2026-11-24)

Gavin's merge of the [brief](../agent/GRAYSON-SLEEP-WRONG-001.md) approves these; the build PR records them. His
words: "I should be able to edit and tweak or correct everything in this app." Built by F2, the second feature lane
(2026-12-13).

- **NOT RIGHT? on every Garmin night** in GARMIN SLEEP: **I DIDN'T SLEEP THEN** (set aside) or **USE MY TIMES** (his
  start, end and minutes asleep, filled with Garmin's). Each saves at once with UNDO; a marked night shows **USE GARMIN
  AGAIN**. Own times: end after start, the night under 16 hours, asleep a whole number of minutes no more than the night.
- **One event:** `GARMIN_SLEEP_OVERRIDE_SET` (no day, USER, append-only) with `mode` `SET_ASIDE`, `OWN_TIMES` or
  `GARMIN`. The latest for a record key wins; `GARMIN` clears the mark. UNDO writes the state from before, naming the
  event it undoes, so History shows each change. No new table, no Dexie version. (The brief allowed two event types;
  one with three modes was enough.)
- **One effective read.** `getImportedSleep` returns every night as he left it: a set-aside night is left out, an
  own-times night carries his start and end, his minutes asleep and no stages (`ownerTimes: true`). Every reader goes
  through it: the sleep plan and the short-sleep rule, alertness, sleep rhythm, the rotation map, Delta, the family
  calendar, the month recap, the year review, stretch routines and the weekly stall check's sleep (L6b). `measuredQueries.ts` and `wholePictureQueries.ts`
  apply the same marks. `getImportedSleepAsRecorded` keeps Garmin's nights as recorded; `getGarminNights` gives the
  evidence view each night with its mark.
- **His lived-day entry follows.** Set aside: an untouched Garmin entry is withdrawn (SYSTEM, caused by the mark) and
  never filled again while the mark stands; when the mark goes, it is put back with `LOG_VOID_UNDONE`, so it never
  reads as his removal. His times: the entry gets his minutes as a USER correction caused by the mark, which keeps
  Garmin off it; with no entry and no entry of that kind of his own, his minutes are logged as his own entry. That
  correction or entry counts as his only while the night keeps his times, so USE GARMIN AGAIN and UNDO hand the entry
  back to Garmin. An entry he corrected or removed himself is left as it is.
- **A newer Garmin version keeps his mark.** The night says "Garmin changed this night after you marked it." The
  importer still imports the new version.
- **Words:** "Set aside by you." or "Your times: 22:40 → 05:10, 6h 5m asleep." (the app's usual hours-and-minutes
  form, so it matches the line above it). History: "Garmin night of Tue Nov 24 set aside.", "…: your times used.",
  "…: Garmin's times used again." 24-hour times.
- **Waits for the YOU lane:** NOT RIGHT? on last night in the sleep metric sheet (`SleepMetricSheet.tsx`). The sheet
  already reads the effective nights, so a marked night shows as he left it there today.
