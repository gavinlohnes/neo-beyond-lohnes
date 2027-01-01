# GRAYSON-DATA-WONT-OPEN-001 — a plain screen when his records can't be opened

- **Authorization:** [EVOLUTION-BACKLOG](../agent/EVOLUTION-BACKLOG.md) row R8 (P0, data integrity), "Ready after Dec
  29", taken under DEV-FLOW-002's Autonomous evolution items 1 and 3.
- **Lane:** PROTECTED (data integrity). Merged after an independent exact-head PASS and green CI.
- **Builder:** Claude Code, the TRAIN builder, 2027-01-01. Starting commit `d2dfb4b1`.

## What the row had wrong

R8 said older code over a newer database (a rollback) fails to open. Checked first: it doesn't. Dexie 4 opens the newer
database, his records show and saving works. `RecordsGate001.test.tsx` holds that from now on.

What does happen, when the phone refuses to open storage for any other reason: every screen reads "nothing there", so
TODAY says "Start your day" and START DAY does nothing. It looks like lost data. R8's benefit is that it never should.

## What was decided

1. **At start, BEYOND checks that its records open.** The app starts at once as before; a normal start waits for nothing.
2. **One failed try is not news.** It tries twice more, 0.3 and 1 second later, showing "Opening your records…". If one
   works, the app starts fresh, so nothing keeps an empty first read.
3. **Otherwise the screen says so:** "Your records didn't open", TRY AGAIN (the one red), RELOAD APP, what to do if it
   keeps happening, a warning not to uninstall or clear data, and the browser's own error name.
4. **RELOAD APP** switches to a newer version first if one is already downloaded, since the update banner isn't showing.
5. **A launch keeps what it carried** (added 2027-01-01, after #1121's review). Opened by a shortcut, a share or a lock
   screen tap, the app starts only once the records are open, so a failed first try can't use the launch up or run it
   twice. It shows "Opening your records…" for that moment; after 8 seconds without an answer it offers RELOAD APP.
6. **It never deletes, repairs or clears anything.** No schema, backup or restore change.

## Not in this

Storage that fails later in a visit, or a plain start whose open never answers (another tab holding an old version): both
stay as they are today.

## REUSE / OWN / BUILD FROM SCRATCH

- **REUSE:** Dexie's own `open()`, the screen and buttons of `RootErrorBoundary`'s fallback, workbox's `SKIP_WAITING`.
- **OWN:** the two retries and the words.
- **BUILD FROM SCRATCH:** none.
