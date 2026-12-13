# GRAYSON-REST-ALERT-001 — rest's end buzzed and spoken with the phone locked (row L2)

**Authorization.** Gavin, 2026-11-27, 21:23 CT: **"2 and 6 we can wait until 1.1"**; 21:28 CT: **"Add to 1.1"**, which
put "Rest alert with the phone locked" on the Launch 1.1 list; 22:28 CT, on the 1.1 briefs: **"You start here and get
ready for a builder to start."** The cue channel is his 2026-11-24 pick: Health Bridge Android voice and buzz. His
standing rule: **"I should be able to edit and tweak or correct everything in this app."** Merging the
[brief](../agent/GRAYSON-REST-ALERT-001.md) approved its defaults; 2026-12-13, **"Yes, set it up"** started the F1 lane
that built it. Lane: PROTECTED (a Health Bridge change and a new Bridge build he installs); Gavin merges.

## What it does
1. **When it fires.** TRAIN hands Health Bridge one short timeline inside his taps only: DONE SET, a rest ± , SKIP REST,
   a timed set's START, END and the last set. Nothing is sent on load or reload; the Bridge already holds the rest.
2. **What he hears.** At rest end, one buzz (three pulses, unlike a run's) and "Rest's up. Bench press, set 3 of 4, 185
   for 8.", the next set as TRAIN would prefill it (a bodyweight set says its reps, a timed set its seconds).
3. **Heads-up.** Off by default; 5, 10 or 15 seconds before the end gives one short buzz.
4. **Changes keep up.** ± resends the rest with its new end (after a reload too, which itself sends nothing); SKIP REST, a removed set, END or the last set sends `end`.
5. **No double buzz.** With the screen on and unlocked, the Bridge doesn't buzz (TRAIN's own rest buzz does), as with
   the run cues. The voice still speaks, as the run cues' does.
6. **Timed sets.** A timed set's START hands the Bridge "Time. Plank done." at its target. On by default.
7. **Lock-screen DONE.** A DONE tapped on the lock-screen notification runs no page, so it can't open the Bridge link;
   those rests keep their clock time and the card says "Rests started from the lock screen show their end time but
   don't alert." The service worker isn't changed; his phone check confirms it.
8. **Calm.** One alert per rest, never repeated, nothing sent off the phone. The Bridge keeps the rest in memory, shows
   "Rest · next Bench press set 3" with a countdown on the lock screen, and stops itself 10 seconds after the end.

## Everything is his to change
REST ALERT sits under the rest ring (and in the exercise list between rests, beside the lock-screen switch, since
MORE belongs to the YOU lane this month): the switch, then behind CHANGE what he hears ("Rest's up, and the next set",
"Rest's up" only, buzz only), the heads-up, and timed sets, with RESET. It is on by default once Health Bridge has sent
BEYOND data, off with an install line otherwise. A phone preference (`beyond.restAlert.v1`) that travels in the
native backup's settings block.

## No new data
No Dexie version, no event, no Engine change. Health Bridge 0.17.0 adds two cue kinds (`REST`, `SOON`) to its existing
run-cue service; no new Android permission.
