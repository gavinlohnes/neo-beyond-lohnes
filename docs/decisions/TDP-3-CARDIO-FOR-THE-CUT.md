# TDP-3-CARDIO-FOR-THE-CUT: planned cardio with cues (owner go, 2026-12-28)

Gavin, 2026-12-28, starting the TRAIN builder: "Build the TRAIN deep pass from the briefs in
docs/agent/briefs/train-deep-pass/ ... the 1.5-mile run phase, one training week, and cardio for the cut." Brief:
[TDP-3](../agent/briefs/train-deep-pass/TDP-3-cardio-for-the-cut.md).

- **Five sessions, all his to edit:** incline walk (30 min), bike steady (35), bike intervals (30), stair climber (20)
  and rower intervals (28). Name, each part's words and each part's time change; RESET THIS SESSION and UNDO bring them
  back. The times are plain starting points: BEYOND claims no calories, zones or fat loss for them.
- **A session is its own kind (PROTECTED).** It sits in the run table with kind CARDIO, so nothing that reads runs (his
  place in the plan, runs a week, best pace) can count one. It reuses the run's start, pause, end, correct and remove
  events. No new table, index, event type or schema version. A session keeps the name and parts it was done with.
- **His versions** ride on the running plan's edits, so they're in backups and share its UNDO. Resetting the whole
  running plan leaves them alone.
- **Cues:** each part speaks its own words. If he set his own cue words for that kind (Run, Walk, Warm-up), those win.
  Health Bridge needs no change.
- **Garmin:** a walk or another workout (bike, stairs, rower) at the same time links to the session and shows once. A
  Garmin run never links to cardio. Garmin's calories stay marked as Garmin's.
- **One line for the week:** "Cardio: 2 sessions · 55 min", Monday to Sunday, on TRAIN's start card and the finish
  screen. TRAIN no longer has a separate week bar. Nothing shows in a week with none; no target or score.
- **On his week (TDP-2),** a day can hold a cardio session beside its lift, like a run.
- **Daily checks:** a session is one of the day's records. The incline walk is a walk; the others are "Cardio or another
  workout".
