# DN-4: Delta sees problems first, one heads-up at 16:30

- **Authorization:** as Delta next (Gavin, 2026-12-28 06:59Z); queued: Gavin, 2026-12-28 07:04Z, main chat: **"Queue the
  Delta builds"**. One of his "finished" tests for Delta: "Delta sees problems first".
- **Lane:** PROTECTED (TODAY composition). No Engine input, no new alert, no new store.
- **Starting commit:** latest `origin/master` after the other TODAY PRs of row 15 merge (one TODAY PR at a time).
- **Builder:** the Night Loop's builder. Branch `claude/dn-4-heads-up`.
- **Files:** a new pure module `src/application/headsUp.ts`, `src/ui/screens/today/TonightPlan.tsx`, tests.

## Today
- The 16:30 briefing is `TonightPlan.tsx` (PLAN TONIGHT and TONIGHT).
- The pieces exist apart: the next work run (`nextForecastRun`, `rotationProjection.ts`), past runs by position
  (DELTA-NEXT-001), his usual sleep, Coming up's lead times (COMING-UP-001), and the planned training week (WEEK PLAN,
  TDP-2). Nothing joins them into a heads-up.

## Build
1. `headsUp.ts` (pure) checks the next 7 days for three cases, from records only:
   - **Short sleep into a run:** his last two main sleeps were both under his usual, and a run of 3 or more work nights
     starts within 2 days.
   - **Due on a work night:** a dated item from Coming up is due inside a shift or its sleep block.
   - **A workout with no room:** a planned workout's day has no free window outside shift, travel and sleep.
2. The briefing shows the single nearest case as one line of facts, with a tap through to the records behind it: "Two
   short sleeps before Monday's 3-night run." No advice of its own, no colour beyond amber, no count of misses.
3. Nothing off: nothing shown. A heads-up he closes with GOT IT stays closed for that item.
4. Thresholds (2 days, 3 nights, "under his usual") come from Your numbers where a matching number exists; otherwise
   they are named constants marked "his to change", for a later Your numbers row.

## Excluded
No phone alert (the cap of 4 stays as it is), no Delta model call, no moves or fixes offered beyond a tap to the
records, nothing written.

## Done when
Fixed-date tests with made-up records show each of the three lines in its case and nothing in a clean week; GOT IT
hides that item only; the nearest case wins when two apply. 360 px screenshots of each line.

REUSE: `nextForecastRun`, the sleep rhythm, Coming up, WEEK PLAN, the briefing. OWN: the three rules and their
wording. BUILD FROM SCRATCH: `headsUp.ts`.
