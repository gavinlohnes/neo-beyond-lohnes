# GRAYSON-GARMIN-WORKOUTS-001 step 2

Gavin authorized Codex to build and verify step 2 on 2026-11-29 using
synthetic sessions, including a run with distance and one without. Bridge
0.14.0 read sleep, steps and heart rate on his phone with Workouts granted.
The workout count was zero before his first recorded watch workout. The first
real run remains the phone verification before Gavin merges.

The [approved brief](../agent/GRAYSON-GARMIN-WORKOUTS-001.md) records the defaults.
The Garmin settings expose the sync window, workout kinds, overlap threshold,
units, RUNS window, Garmin pace estimate and sync inclusion. A watch-only run
advances the running plan only through COUNT AS. Workout calories stay in the
workout record and export.

Starting master: `4eca6888b6e156054b9d4d704e59a482020a1479`.
Builder: Codex, branch `codex/grayson-garmin-workouts-step-2`.
