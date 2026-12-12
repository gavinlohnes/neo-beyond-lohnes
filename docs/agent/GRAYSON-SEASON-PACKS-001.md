# GRAYSON-SEASON-PACKS-001: spring and fall house jobs, ticked and added together

- **Authorization:** Gavin, 2026-12-12: "You may merge everything you can from now on. We are in sprint improvement
  mode now. I want to see great improvements being pushed to the Project that add real value and benefit." Campaign
  plan item **C3.5 "Seasonal packs"** (`docs/GRAYSON_CAMPAIGN_PLAN.md`, Not started until this PR).
- **Lane: FEATURE** (the plan's own lane for C3.5: "Feature · S"). Saves through the existing Home command as ordinary
  yearly "Home: …" reminders (`createObligation`). No new table, field, domain event, Dexie version, Engine,
  notification, TODAY or navigation change. Under the 2026-12-12 delegation the Builder merges after an independent
  exact-head PASS and green CI.
- **Starting commit:** `origin/master` `2b6e17d4`.
- **Builder:** Claude Code. Branch `claude/grayson-season-packs`. **Reviewer:** a fresh-context reviewer.

## Objective and benefit
Home already offers one-at-a-time presets (furnace filter, smoke alarms, the dogs). The jobs that come round once a
season (hoses off before the freeze, the furnace before the cold, the winter car kit, tires) still live in his head
and get remembered when it's too late. After this, **YOU → Home → ADD SOMETHING → Spring and fall lists** shows the
season coming up with its jobs as a checklist. He ticks the ones he does, picks the date, and **ADD 3 JOBS** saves
them as yearly Home jobs that appear in COMING ROUND and the week ahead like any other.

## Behaviour
- Two lists, SPRING (Apr 1) and FALL (Oct 1), seven jobs each, each with a one-line how-to. Opens on the season
  whose start comes next. The date starts at that season's next start and can be changed.
- Nothing is ticked to start with; only ticked jobs save. Switching season clears the ticks.
- A job already open on Home (same "Home: …" title) shows ticked and disabled, "already on your list", and is never
  added twice.
- All ticked jobs save in one transaction, all or none (`addHomeItems`). A failure says nothing was saved and keeps
  his ticks.
- The how-to line is saved as the job's description only, not as a HOME fact: generic advice isn't something he
  told BEYOND about his house (`keepFact: false`). Jobs typed by hand keep their details as a fact, as before.
- After ADD, focus lands on the "Added …" line (ADD is disabled then); switching season clears that line.
- Every job repeats every year; no alert time (the existing 16:00 default and its notes apply). Move any job with
  NEW DATE once added.

## Leverage gate
- **REUSE:** `addHomeItem` validation and write path, `createObligation` + `repeatRule` (rrule), HOME_PRESETS'
  `home-presets` disclosure, RoutinesPanel's `chip`/`chip--selected` two-way toggle, `CommitmentQuickActions` on the
  added rows.
- **OWN:** the two lists, the season-date rule, skipping jobs already listed, no fact for generic advice.
- **BUILD FROM SCRATCH:** none.

## Acceptance evidence
- `tests/homeSeasons.test.ts`: season dates and the coming season; only ticked, never already listed; unique names;
  batch save yearly with no generic fact; one bad job saves none; a failure on the third of three saves leaves no job
  and no event; empty list refused; no-fact-no-repeat refused.
- `tests/browser/SeasonPacks001.test.tsx`: opens on spring in December with Apr 1; fits 320/360/412; FALL; listed
  job disabled; tick two, change the date, ADD 2 JOBS, rows appear with the date, focus on the "Added" line, switching season clears it, rows at least 44px; axe; keyboard tick; season switch
  clears ticks; a failed save keeps everything and writes nothing.
- Screenshots: `docs/agent/screenshots/season-packs-001/`.

## Review follow-ups (#841, comment 7651172923)
Done here: tracker row `Done (#841)`; a mid-batch failure test; focus after ADD; the "Added" line cleared on a season
switch; a 44px row check. Left as they are, the same as the hand-typed path today: the duplicate check is in the UI,
not the command (two tabs could add a job twice), and a near-duplicate such as the 6-monthly "Gutters" preset beside
"Gutters, fall" isn't caught. All ticked jobs share one date and the 16:00 alert; the screen says to move any with
NEW DATE.
