# GRAYSON-WORK-BOUNDARY-001: "keep case details out", once per run, while on shift

- **Authorization:** Gavin, 2026-12-12 sprint mode ("You may merge everything you can from now on … great
  improvements … that add real value and benefit"). Campaign plan item **C2.6 "Work boundary guard"**
  (`docs/GRAYSON_CAMPAIGN_PLAN.md`, Not started until this PR).
- **Lane: FEATURE** (the plan's own lane for C2.6: "Feature · S"). A quiet line on two existing input screens. No
  new event, table, field, Dexie version, Engine, TODAY, notification or navigation change. Under the 2026-12-12
  delegation the Builder merges after an independent exact-head PASS and green CI.
- **Starting commit:** `origin/master` `878f8e4e`. **Builder:** Claude Code. Branch `claude/grayson-work-boundary`.

## Objective and benefit
He writes notes and journal entries on shift. What happens at work (people, cases) doesn't belong in a personal
app that keeps everything on his phone and can send it to Alfred. One quiet reminder at the moment he is typing,
once a run, keeps that boundary in view without nagging or getting in the way.

## Behaviour
- **Where:** quick capture (+LOG → NOTE, and wherever `FastCapture` shows) and the Decision journal's RECORD A
  DECISION form.
- **When:** only while he is on shift. That is the lived day's scheduled shift window, or from a STARTED WORK tap,
  until END WORK or the scheduled end (a forgotten END WORK can't hold it open). With no shift in the schedule, a
  STARTED WORK tap counts for 12 hours. A day marked OFF never shows it.
- **How often:** once per run of shifts. GOT IT records the end of this shift on the device. A shift starting within
  24 hours of the last one he saw it on is the same run: it stays quiet and carries the run on. After days off it
  shows again. It stays until GOT IT, so closing the sheet doesn't count as seen.
- **What it says:** "On shift: keep case details out of BEYOND. Write what it means for you, not who or what the
  case was." GOT IT. No red, no blocking, nothing scanned: it never reads what he types.
- **Storage:** a device preference (`beyond.workBoundarySeen`, localStorage), not one of his records, so not in
  backup. With storage blocked it simply shows again.

## Leverage gate
- **REUSE:** `livedDayShiftWindow` (the schedule's shift for a lived day, as the ROUTE uses), `getWorkMarks` (the
  effective STARTED / END WORK marks), the one-time GOT IT pattern of the welcome and the drink withdrawal note.
- **OWN:** the on-shift rule for this note and the once-per-run rule.
- **BUILD FROM SCRATCH:** none.

## Acceptance evidence
- `tests/workBoundary.test.ts` (TZ=UTC and America/Chicago): the scheduled window and its edges, STARTED WORK early,
  END WORK, a day off, no schedule with and without a tap; once per run, same shift, next night, after days off.
- `tests/browser/WorkBoundary001.test.tsx`: the note on capture at 20:00 on a work day, typing and CAPTURE
  unaffected, a 44px GOT IT, widths 320/360/412, axe, GOT IT writes no record and keeps it away; the next night stays
  quiet and carries the run on; after days off it shows again; not on shift or the sheet not showing: no note; the
  journal shows it once RECORD A DECISION is open.
- Screenshot: `docs/agent/screenshots/work-boundary-001/capture-on-shift-360.png`.
- Follow-up (#842 review nits, 2026-12-13): a note left open from last night's shift goes when the sheet opens again
  off shift (the sheet stays mounted, so the effect now clears it); tests for a day started at 5 AM, before the 16:30
  rollover, taking last night's shift, and for the stale note. Four Dictate001 screenshots that a shots run left in
  this folder are removed, and Dictate001 now writes only into its own folder.
