# BEYOND Health Bridge — phone test build

An isolated Android helper for GARMIN-001. The existing BEYOND PWA keeps its URL,
browser storage and manual records. This app reads only Garmin sleep through the
official AndroidX Health Connect client, then saves a versioned JSON file for an
explicit BEYOND preview/import. GARMIN-002 adds optional steps and heart-rate reads: hourly
step totals, hourly heart-rate low/average/high and Garmin resting heart rate, saved as a
separate `BEYOND_HEALTH_CONNECT_ACTIVITY` file, imported through the same COMMAND → IMPORT HEALTH DATA screen. READ FULL HISTORY (GARMIN-003) reads everything Health Connect has from Garmin, up to 366 days, and asks for the optional "Access past data" permission; without it Health Connect only returns data from up to 30 days before access was first granted. SEND TO BEYOND shares both prepared files to the installed BEYOND app through Android's share sheet, with the same preview and confirmation. No Internet permission, account, server, background
worker, health write permission, analytics or third-party exporter.

SYNC-001 (0.7.0): once access is allowed, the helper reads its 7-day window as soon as it opens and
says how current Health Connect's Garmin sleep and steps are (with a hint to sync Garmin Connect when
they're behind). BEYOND's **SYNC GARMIN** link opens the helper through `beyond-bridge://sync`; it
reads and sends. SYNC-002 (0.8.0): it sends straight to the one installed BEYOND (the share sheet
opens only when there isn't exactly one), and because BEYOND remembers its own SYNC GARMIN tap it
imports those files straight away; any other share still opens BEYOND's preview. Still no
background sync.

BRIDGE-MOMENTS-001 (0.9.0): BEYOND's SYNC GARMIN link also carries a small plan — BEYOND's own
address, Alfred's brief and this week's key moments from the saved schedule (3 hours before each
shift, 30 minutes before, and its end). The Bridge keeps it on the phone, sets one inexact alarm per
moment (re-armed after a restart) and posts a notification that opens BEYOND; "Shift's done" opens
Alfred's debrief. A home-screen widget (BEYOND · Alfred) shows the brief and the next moment. It asks
once to show notifications. Still no Internet permission; nothing leaves the phone.

GARMIN-AUTO-001 (0.10.0, owner go 2026-10-31: "auto sync every few hours"): with Health Connect's
"Access data in background" allowed (asked with ALLOW ACCESS AND READ, where the phone offers it),
a WorkManager job checks every 3 hours for a new Garmin sleep. When one arrives it posts one quiet
notification, "Garmin: slept 7h12 · 8,400 steps today. Tap to send to BEYOND"; the tap runs the usual
sync and BEYOND imports it straight away (BEYOND trusts the Bridge once SYNC GARMIN has been used on
that phone). Android lets no app open BEYOND or write into it from the background, so that one tap
stays. CI allows exactly the WorkManager services and the one background permission; still no Internet.

BRIDGE-NOTIFY-001 (0.11.0, 0.11.1; Gavin 2026-11-15; BEYOND-4.0 decision 5): BEYOND's plan now reaches four
weeks ahead and is already held to the notification contract in BEYOND (at most 3 a lived day, each kind can be
turned off, quiet hours, nothing during a shift of the standing rotation). The Bridge still holds at most 24 alarms,
so it rolls the window forward: after each moment fires, after a restart, at each SYNC GARMIN, and, only when Health
Connect's "Access data in background" (Auto sync) is allowed, at each 3-hourly background check. Without background
access the window still rolls on each fired alert and on restart. One SYNC GARMIN therefore keeps alerts coming for
four weeks; a changed schedule, task or setting reaches the phone at the next SYNC GARMIN (Android lets BEYOND hand
the Bridge nothing without a tap). No new permission.

0.11.1 (review fixes): the alarms are inexact, so Android may deliver one up to an hour late. The Bridge remembers
which moments it has actually shown; a re-arm sets again every moment not yet shown that is still to come or came due
within the last 2 hours (it fires at once), so a re-arm can no longer cancel a late alarm for good, and a moment is
never shown twice. A moment is identified by its time and kind, so two moments at the same minute (for example
"Shift in 30 minutes" and "Due today" at 16:00) are two notifications.

0.11.2 (FOLLOWUPS-001): an alarm Android delivers 2 hours or more after its moment is dropped rather than shown, the
same window a re-arm uses. On the first run after upgrading from 0.11.0 (which kept no record of shown moments), every
moment of the stored plan that came due within the last 2 hours counts as shown (older ones are already outside the
window), so nothing 0.11.0 showed appears a second time (the one-off cost: an alarm Android was still holding at that
instant is not shown).

0.12.0 (GRAYSON-TRAIN-RUN-CUES-001, Gavin 2026-11-24): spoken run and walk cues, and a buzz, with the phone
locked. When he starts, pauses, resumes or ends a run in BEYOND with **VOICE CUES** on, BEYOND opens
`beyond-bridge://run` carrying the whole run: each cue's time, its words (his own, from CUE WORDS) and whether to
speak or buzz it. A no-screen activity hands that to a foreground service and closes, so he lands straight back in
BEYOND. The service speaks each cue with the phone's own text-to-speech voice (music ducks, then comes back) and,
only while the screen is off or locked, buzzes: a long double buzz before a run, one short buzz before a walk. An
ongoing notification shows "Running · Week 1, run 1" and the interval with a countdown to the next change, with
**MUTE** (silences this run) and **END CUES** (stops the Bridge). It works the time out from the same timestamps
BEYOND uses, so a pause in BEYOND moves every later cue, and a cue it can't say on time is said late only while its
interval is still running, never out of order. It stops itself 10 seconds after the finish, when BEYOND ends the run,
on END CUES, or 4 hours after the start, and never restarts after a reboot. BEYOND keeps the only record of the run;
nothing is written to the phone.

New permissions, and why: `FOREGROUND_SERVICE` and `FOREGROUND_SERVICE_HEALTH` (install-time) for the service, which
Android describes as being for exercise trackers; `ACTIVITY_RECOGNITION` (asked once, the first time cues start, on
Android 14 and later), because Android requires one of the health type's runtime permissions to start it; `VIBRATE`
for the buzz; and a query for the phone's text-to-speech engine. **It reads nothing new:** no activity, sensor,
location or health data is read with these permissions, no health permission changes, and there is still no Internet
permission. If he denies the physical activity permission, the Bridge doesn't start, a notification says "Voice cues
need the physical activity permission. Allow it in Health Bridge's settings.", and the run carries on in BEYOND with
its on-screen cues. CI allows exactly one new service, `RunCueService`.

The packaged manifest allows the official Health Connect SDK's bound
`HealthDataSdkService`, used for platform/client IPC. It is not a scheduled sync
worker. CI rejects other services, other health permissions and Internet access.

0.13.0 (GRAYSON-PLAN-FRESH-001, Gavin 2026-11-24): BEYOND can hand the alert plan over without a SYNC GARMIN. Its
update link (`beyond-bridge://plan?plan=…`), opened when he saves alert settings, his schedule or a confirmed schedule
change, or taps UPDATE ALERTS, lands on `PlanActivity`: it saves the plan with the same `MomentAlerts.save`, re-arms
the moments and finishes at once with no screen. It reads nothing, sends nothing and asks for no permission; no new
service. A Bridge older than 0.13.0 doesn't know the link, and Chrome goes back to BEYOND's KEY MOMENT ALERTS, which
says to update the Bridge.

## Build and provenance

Java 17, Gradle 8.11.1, Android compile SDK 36 (target 35; minimum 28). Run:

```sh
gradle -p android/health-bridge testDebugUnitTest lintDebug assembleDebug
```

The separate **Health Bridge** GitHub Action attaches the test APK, SHA-256,
source commit and signing-certificate fingerprint to the PR run. The APK is a
debug-signed private test build, not a Play Store release. CI generates the debug
key; a later build may have a different signature. If Android refuses an update,
uninstall **BEYOND Health Bridge** only, then install the new helper and grant
sleep access again. Uninstalling the helper does not remove Garmin's Health
Connect records or BEYOND's browser data. A durable production signing/release
process is a separate decision; no private signing keys are committed here.

## Phone test

1. In the reviewed PR's passing Health Bridge run, download the named artifact,
   unzip it and open `app-debug.apk`. Allow your browser/file manager to install
   this app when Android asks. Turn that install permission off afterward.
2. Open **BEYOND Health Bridge**. Tap **ALLOW SLEEP ACCESS AND READ** and grant
   sleep access only. If none are found, sync Garmin and check that recent Garmin
   sleep appears in Android Settings → Health Connect → Sleep.
3. Tap **SAVE SLEEP FILE** and choose a local folder such as Downloads.
4. In the BEYOND version containing this PR, open COMMAND and search **IMPORT
   HEALTH DATA**. Choose the saved file. Check Garmin source, session times and
   stages. Leave source dates unassigned, or explicitly select an existing lived
   day; the app never guesses a night worker's lived day from midnight.
5. Confirm. Inspect **IMPORTED SLEEP** in BODY. Manual sleep and TODAY guidance
   must be unchanged. Import the same file again: zero new/revised records.
6. Export a BEYOND backup. Test restore in a separate browser profile with no
   valuable records; verify imported evidence and revision history survive.
7. Revoke the helper's sleep permission in Health Connect; a new read must fail
   without preparing a partial export. Cancel a save/preview; no BEYOND import.

Complete sessions fully inside the previous 7 days only; no background/history
permission. Maximum 500 records, 15,000 stages, 2 MiB; oversized/malformed exports
fail as a whole. File absence does not delete previously imported records.
Session span is not an asleep total: BEYOND only derives asleep time when known
stages cover the entire session. No exercises, steps, energy, nutrition, body
measurements, automatic corrections, source deletion reconciliation or Engine
inputs in this version. The transfer file contains private health data: remove
it from Downloads when finished and avoid sharing it publicly.

## Reuse

Uses the official AndroidX Health Connect SDK 1.1.0 (Apache-2.0), AndroidX Activity
and Lifecycle (Apache-2.0), Kotlin coroutines (Apache-2.0). SDK permission and
record APIs follow Android developer documentation. No code from the evaluated
MIT multi-category exporter was copied. PWA interchange/storage is BEYOND-owned.

0.14.0 (GRAYSON-GARMIN-WORKOUTS-001 step 1, Gavin's merge of the brief): Garmin's workouts. ALLOW ACCESS AND READ also
asks, optionally, for exercise, distance, speed and elevation reads (heart rate and active calories are already
there). Each read lists the Garmin exercise sessions of the last 90 days and, over each session's own time, its total
distance, average speed, average and highest heart rate, elevation gained and active calories, each only if Health
Connect has it; never a route or GPS points. The screen says "Found N Garmin workouts in the last 90 days" with how
many runs and walks carry distance: that count is the phone check that the data exists before BEYOND builds on it.
The file (`BEYOND_HEALTH_CONNECT_WORKOUTS`, schema 1) can be saved under MORE; SEND TO BEYOND doesn't send it yet,
because BEYOND imports it only from step 2. Sleep, steps, heart rate and calories are unchanged. Still read only, no
Internet permission.


### 0.15.0 — Garmin workouts to TRAIN

SYNC GARMIN from a compatible PWA requests the selected workout history window and sends
the workout file with sleep and activity. Earlier PWA versions continue to receive sleep
and activity. The workout file is still available under MORE for manual import.

### 0.16.0 — Lock screen timer (GRAYSON-DAILY-CHECKS-001 L16f)

While a fast or an eating window is live in BEYOND and its Lock screen timer is on (MORE → Work Schedule →
KEY-MOMENT ALERTS), the plan BEYOND hands over carries the timer and the Bridge shows one quiet ongoing notification:
"Fasting" with a clock counting up, or "Window open" counting down to the close. Its channel ("Eating window timer")
is low importance and local only: it never sounds or buzzes. END FAST and CLOSE WINDOW work from the lock screen
without opening anything: the tap is kept on the phone with its time and added (`bm=`) to the next BEYOND page the
Bridge opens (the timer itself, any alert, the widget), where BEYOND saves it as the same mark its own buttons write.
A swipe hides that fast or window until the next one. Every BEYOND page the Bridge opens now goes through one
no-screen, unexported activity that adds those taps. No new permission, no Internet permission, no health data read.

### 0.20.1 — The fast timer on the lock screen (GRAYSON-FAST-TIMER-001)

0.20.0 posted the timer, but Android filed it under "Silent", which most lock screens hide. It now has its own channel
("Eating window timer", id `window_timer_lock`) at default importance, still with no sound and no vibration, and shown
in full on the lock screen. Android can't raise a channel's importance in place, so the old silent channel
(`window_timer`) is removed when the timer next updates. Nothing else changes.

### 0.20.0 — Phone alerts line (GRAYSON-FAST-TIMER-001)

The Bridge's own screen gets a PHONE ALERTS panel above TEST REST ALERT, so one look shows where the lock screen
timer stops: when BEYOND's plan last arrived and how many alerts it holds ahead (or that a plan came that couldn't be
read), whether it carries a fast or window, and whether Android shows the timer now. When Android has Health Bridge's
notifications off, or only "Eating window timer", the panel says which, and ALLOW NOTIFICATIONS opens that settings
page. A failed post of the timer is kept with its time and named there (it used to pass silently), and opening the
Bridge posts the timer again. No new permission, no Internet permission, no health data read.

### 0.18.0 — Brisk minutes from Garmin's steps (GRAYSON-BRISK-001, slice A)

With steps allowed, ALLOW ACCESS AND READ (and SYNC GARMIN) also reads Garmin's raw step records for the same
window, in 30-day slices, and counts each hour's brisk minutes on the phone: a record's cadence is its steps per
minute, and every minute of a record at 90, 100, 110, 120 or 130 steps a minute or faster counts at that cadence, in
the hour it falls in. Records over 15 minutes are too coarse to judge: their steps are counted as `stepsTooCoarse`
instead. Overlapping records count once (the newest one wins). The activity file is now schema 3: each hour adds
`briskMinutesAt` (five whole minutes, 0 to 60, or null when no record that hour was short enough) and `stepsTooCoarse`
(null when step records weren't read). BEYOND still takes schema 1 and 2 files. The screen shows one new line after a
read, "Step detail: median record 1 min over the last 7 days; 0% too coarse to judge.", which shows what Garmin
actually writes. If the raw records can't be read, only brisk minutes are left out. No new permission.

### 0.17.2 — The rest's end wakes the Bridge (GRAYSON-REST-ALERT-001, L2 second phone check)

His phone check of 0.17.1: still no buzz and no voice at a rest's end, though the rest notification reached his watch
at the start. So the Bridge was running at the start but never woke at the end: his phone paused it mid-rest, and the
timer inside the service never ran. Now each rest also gets:

- an alarm at its end (an alarm-clock alarm, the kind phones with strict battery saving still ring on time; Android
  shows its alarm icon until the rest ends). It hands the rest to the Bridge so it speaks and buzzes;
- the processor kept awake until the rest ends (15 minutes at most);
- a "Rest's up" notification on its own channel ("Rest's up", high priority, vibrates), posted by whichever of the two
  gets there first, once per rest. It buzzes the phone even if the Bridge was stopped, and Garmin Connect passes it to
  the watch, which buzzes too.

A timed set's alert reads "Time's up". MUTE, END CUES, a paused rest or a rest ended early in TRAIN cancels the
alarm.

His third check (screen on, Battery set to Unrestricted): still nothing at the end. So the Bridge's main screen now
has TEST REST ALERT, a 10-second rest made on the phone that checks the Bridge without BEYOND, and a REST LOG under
it: the last 40 things the Bridge did with a rest (rest received and when it ends, alarm set, cue fired and how late,
buzz sent with the ringer mode, voice ready and line queued with the media volume, notification posted or blocked,
stopped and why). Times and events only, on the phone only; no set, weight or health data. New permissions: WAKE_LOCK and exact
alarms (USE_EXACT_ALARM, SCHEDULE_EXACT_ALARM before Android 13), granted at install, nothing to tap. Some phones
(Xiaomi, Samsung, OnePlus) also want the Bridge's Battery set to "Unrestricted" or "No restrictions".

### 0.17.1 — The rest alert buzzes on the home screen and on silent (GRAYSON-REST-ALERT-001, L2 phone check)

Gavin's phone check of 0.17.0: the rest showed on the home screen with no buzz. 0.17.0 buzzed only with the screen off
or locked, on the idea that TRAIN's own buzz covers a screen that's on; but on the home screen or in another app
BEYOND's page is hidden and can't buzz at all. Now a rest or timed-set timeline buzzes whenever it's due, screen on or
off, and TRAIN skips its own rest buzz while the Bridge holds the rest (he still feels one). Runs keep the 0.17.0 rule.
Every Bridge buzz is now marked as an alarm, so a phone on silent still buzzes; Android's own Alarm vibration switch
still turns it off. The spoken line is unchanged and follows the media volume. No new permission.

### 0.17.0 — Rest alert with the phone locked (GRAYSON-REST-ALERT-001, L2)

After DONE on a set, BEYOND's REST ALERT (on the rest ring in TRAIN) opens the same `beyond-bridge://run` link as the
run cues, carrying one short timeline: a `REST` cue at the rest's end with the line BEYOND wrote ("Rest's up. Bench
press, set 3 of 4, 185 for 8."), and, if he chose a heads-up, a `SOON` cue a few seconds before it that only buzzes.
A rest's end buzzes three firm pulses, so it never feels like a run's change; the heads-up is one short tap. The
ongoing notification reads "Rest · next Bench press set 3" with Android's countdown to the end, then "Rest's up", and
the Bridge stops itself 10 seconds after the end. A rest ±, SKIP REST, a new set or the end of the workout sends a new
timeline or `end`. A timed set (a plank) sends one too, so its target is said ("Time. Plank done."). As with runs, it
speaks with the screen on and buzzes only with the screen off or locked, so with TRAIN open he feels TRAIN's own buzz
once. No new permission, no Internet permission, nothing read and nothing written to the phone.

GRAYSON-WATCH-TEST-001 (0.19.0; Gavin 2026-12-23: "Yes, accept and add it"): a one-night test. When BEYOND hands the
Bridge a rest, the Bridge also sends it to the "BEYOND Set" watch app (`watch/connect-iq/beyond-set`) on his Instinct 3
through Garmin's Connect IQ Mobile SDK, which talks to the Garmin Connect app on the phone: the rest's end, the REST
cue's words and whether it's a timed set. BEYOND's `end`, END CUES or a paused rest clears the watch. Runs send nothing.
Best effort: without Garmin Connect, a connected watch or the watch app, nothing is sent and the rest alert works as
before; each step shows in the rest log, and after Garmin Connect was missing it tries again at most once a
minute. The library adds no permission and no service, only a `<queries>` entry for
Garmin Connect. Still no Internet permission.
