# GRAYSON-ALERT-ONE-BUZZ-001: one buzz for alerts that land together, built so it can't lose or repeat one

- **Origin:** split out of [GRAYSON-ALERT-QUIET-001](GRAYSON-ALERT-QUIET-001.md) (PR #1075, 2026-12-26). That brief's default 3 says: "after the cap and priorities run, moments that remain within 15 minutes of each other merge into one". Gavin approved it with the brief (Nov 24, backlog row E14, "one heads-up at a time"). This file says how to build it safely. It adds no new behaviour beyond that.
- **Lane: PROTECTED** (notification delivery). Builder: the TODAY Duet lane or Claude Code, one builder only; claim it in the build order first. Gets an independent exact-head review and green CI.

## Why the first try was taken out
The plan handed to Health Bridge is rebuilt often: on every SYNC GARMIN, save and hand-off. A merge made only in BEYOND's plan, with no memory of what was already sent, failed two independent reviews in three ways:
1. **A rebuild between members.** A task at 17:20 and the shift alert at 17:30 buzz once at 17:20. A rebuild at 17:25 sees only the 17:30 alert, which has a key the phone hasn't shown, so it buzzes a second time.
2. **Chains.** With alerts at 10:00, 10:10 and 10:20, a build at 09:00 groups 10:00 with 10:10. A rebuild at 10:16 groups 10:10 with 10:20 at 10:10, then drops that buzz as past, so the 10:20 reminder is never sent. A 15-minute look-back doesn't fix chains.
3. **A member drops out after the buzz.** If he logs the shot or finishes the task, the merged alert's first member disappears and the others come back under a new key.

## How to build it
- **Fixed runs.** Group alerts into runs that don't depend on when the plan is built. One way is fixed 15-minute clock slots in the lived day. Another is to anchor at the first alert after a gap of more than 15 minutes, worked out from every alert of the lived day with past ones included. Never fold in the wake prompt.
- **Remember what went out.** When a run's buzz time has passed, keep its members' keys (time and kind) in the sent record, `beyond.bridgePlan.sent.v1`, beside `moments`, until that lived day ends. On every later build, leave out any alert whose key is in a sent run, even if its run would now regroup. That is what fixes cases 1 and 3.
- **Plan key.** Key a merged alert by its members' own keys (`planMomentKey` of each), so small changes to a cutoff's minutes or a window's protein figure don't read as a new plan.
- **Screen.** Key-moment alerts says a folded alert's buzz time ("with the shift alert at 17:20"). After that buzz has gone out, it says the alert went out with it.
- **Alternative:** a Health Bridge change that replaces a showing notification with the merged one. ALERT-QUIET-001 excluded this as a Bridge change. It needs Gavin's computer for the watch app, so it isn't the first choice.

## Tests (must pass before review)
- Rebuild every 5 minutes across each case above: every alert is shown exactly once, in one buzz or alone.
- Cases: two alerts 10 minutes apart become one; 20 minutes apart stay two; a chain of three; a member resolved after the buzz; the wake prompt never folded; the cap counted first.
- `planBehind`/`sentStateOf`: no "behind" line from a rebuild between members.
- The Bridge's 160-character line limit.

## Excluded
Changing the cap. Silencing anything. Any Bridge change unless the alternative is chosen.
