# GRAYSON-TELL-DELTA-FIX-001 — fix a sleep or a weigh-in by telling Delta (part 1 of 3)

[Brief](../agent/GRAYSON-TELL-DELTA-FIX-001.md), approved by Gavin (2026-11-24, backlog row E11: "I should be able to
edit and tweak or correct everything in this app"). Lane: Protected. No new event, table or Dexie version.

This PR is **part 1**: SLEEP and WEIGHT in `fix_entry` and `day_entries`, and the 7-lived-day window. Part 2 is
`fix_check_in`; part 3 is `fix_set`.

1. **Window:** the lived day now and the six before it, by the 16:30 boundary (`fixWindowStart`), the week the log-time
   day picker offers (LOG-WHEN-001). Delta's meal, water and protein window widens to match. The free helper keeps its
   own two-day window (`recentEntries`).
2. **Sleep:** correct the minutes (1 to 1440) or remove, through `correctSleep` and `voidSleepLog`. A Garmin-filled sleep
   corrected here is his own correction, so the next Garmin import leaves it (GARMIN-003, tested). `day_entries` marks an
   untouched Garmin sleep "from Garmin".
3. **Weight:** correct the pounds (50 to 700) or remove, through `correctBodyweight` and `voidBodyweightLog`.
4. **No move** for a sleep or a weigh-in: Delta is told it can correct or remove them. A different day is never picked.
5. **The card:** "Sleep on Tue, Nov 24 at 08:00: 7 h 00 min → 6 h 30 min"; "Remove weight on … (182.4 lb)". CONFIRM re-reads
   the entry; if it changed since the card, nothing is saved (CHANGED_SINCE_CARD, ALFRED-FIX-001's rule).
6. **UNDO on every saved fix card** (a new `fix` kind of saved log): a correction is corrected back to the card's before
   as one more correction, so HISTORY keeps all three; a removal is put back with the log sheet's own put-back
   (`undoLogVoid`); a move goes back to its time.
7. **What Delta reads:** each kind by its own row: food by Food, sleep by Sleep comparison, weight by Targets and weight (the rows their events belong to). A kept
   out kind isn't listed, and Delta is told to say so.
8. **Only when he says so:** `fix_entry` and `day_entries` tell Delta to propose a fix only when he says an entry is
   wrong, one card per entry. `correct_log` and `remove_log` stay for today's latest log and point older ones here.
