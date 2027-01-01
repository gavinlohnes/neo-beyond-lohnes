# GRAYSON-TEACH-DEFAULTS-001 — after the same fix three times, Delta offers to change your number (part 1 of 2)

[Brief](../agent/GRAYSON-TEACH-DEFAULTS-001.md), approved by Gavin on 2026-11-24 (backlog E10). Lane: Protected. It adds no Engine
logic, no event, no table and no Dexie version. A number changes only on his tap, through Your numbers' one store.

**Part 1** (this PR) covers the three kinds of fix that the stored data shows by itself, the settings, the change
source, and the DELTA SUGGESTS row.

**Part 2** adds the rest:
- `WhyTrace.numbers` (the Your numbers ids a trace's rule read);
- the "Doesn't fit me" kind, which opens that number's stepper and guesses no value;
- the item in the weekly "What I think I'm learning".

1. **AFTER SHIFT moved → `afterShiftLogMinutes`.** The fix is a water, protein or meal log that meets both conditions:
   - its first time is exactly that lived day's shift end plus the number in force when he logged it;
   - it was then moved with `LOG_RETIMED`.

   The number in force comes from the change log (`yourNumberAt`). The log keeps his last 20 changes, so before its
   oldest entry the check reads that entry's `from`. The offer is the median of his moved times, in minutes after the
   shift end, rounded to 15 and kept inside 15 to 180. When the median equals his current number, there is no offer.
2. **The full workout after TRAIN offered the shorter one → `shortSleepNights`.** He finished a STANDARD workout,
   COMPLETED or PARTIAL, as `isFinishedWorkout` counts it. The last recommendation issued that day before he started
   carried the short-sleep fact (`traceShortSleepStreak`).
   - **Builder's reading:** the recommendation must also have had GREEN capacity. On YELLOW, TRAIN offers the shorter
     workout because of capacity, not his short nights, so doing the full one says nothing about this number.
   - The offer is one more night. At the top of the range (4) there is no offer.
3. **Rest settled away from the starting rest → `startingRestSeconds`.** Three or more exercises have a remembered rest
   30 s or more away from his starting rest, all on the same side. The offer is their median, rounded to 15.
   - Rest memory keeps no dates, so this offer names the exercises instead. Unnamed ones are counted, as in
     "on 3 exercises".
   - NOT NOW keeps the exercises it counted (`restNotNow`), and the offer returns after three new ones.
4. **Counting.** Three fixes within 30 days, one per lived day: the latest fix of each day counts.
5. **NOT NOW** keeps the latest fix it saw. It asks again after three newer ones.
6. **Several offers at once.** Every ready offer shows, one per number, with the most recent fix first. Part 1's three
   kinds each point at a different number.
7. **His choices:**
   - **CHANGE TO** re-reads the number. If he changed it since the offer was read, nothing is written and the row says
     so. Otherwise it writes one change-log entry with `source: "DELTA"`; the row then reads "Changed Jan 1 from 1 h,
     as Delta suggested". UNDO puts the store back exactly as it was.
   - **DON'T ASK ABOUT THIS** moves the number to "Delta won't suggest", with **ASK AGAIN**.
   - The switch "Delta suggests changes after 3 of the same fix in 30 days" is on by default.
8. **Backup.** `beyond.teachDefaults.v1` (on, notNow, never, restNotNow) travels in the backup as "Delta suggests your
   numbers".
9. **Calm.** Nothing shows on TODAY, nothing alerts, and Alfred sees nothing new. The offers are built from his records
   and work with Alfred off.

**REUSE:** the Your numbers store and its change log, `effectiveLogTimes`, `livedDayShiftWindow`,
`traceShortSleepStreak`, rest memory, and the `TRAVELLING_SETTINGS` backup. The pattern is Monarch's "Create rule"
after a manual fix, saved only on a tap.

**OWN:** the three detectors and their thresholds, and the offer's words.

**BUILD FROM SCRATCH:** none.

### Review fixes (2027-01-01)
- **CHANGE TO uses up the fixes behind it, the same way NOT NOW does.** Without this, the same evidence could offer a
  second step straight away.
  - **AFTER SHIFT and full workout:** the offer's last fix is recorded.
  - **Full workout:** a workout only counts when TRAIN judged that day with the number he has now. After a change from
    2 to 3, the days judged with 2 say nothing about 3.
  - **Rest:** every rest remembered so far was settled against the old starting rest, so none of them counts again.
  - UNDO puts these settings back along with his number.
- **Known limits:**
  - A log whose time he typed, or Delta set, to exactly the AFTER SHIFT time looks like an AFTER SHIFT log. Moving it
    counts as a fix. The payload doesn't keep which WHEN option he chose.
  - This is accepted under the brief's Risks: it needs three different days and his tap.
