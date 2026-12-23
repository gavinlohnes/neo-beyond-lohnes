# GRAYSON-WATCH-TEST-001 — one-night test: the current set on his Instinct 3, and a buzz when rest ends

- **Authorization:** beyond-research offered it to Gavin on 2026-12-13 ("Watch app test: one night to see if a small
  app on your Instinct 3 can show the current set and buzz at rest end. It needs a new set of tools, so it's a bigger
  step.") and again on 2026-12-14 as move 4 ("Instinct 3 watch app ... Size: a one-night test, then medium. Lane:
  F1."). Gavin, 2026-12-22 22:58 CT, lineup thread, picking "Refresh plan, restart all", whose text said F1 restarts
  on "the watch-app test". **Merging this brief approves the test as written and the defaults below; his picks in
  section 5 come first.**
- **Lane: PROTECTED.** It adds a new toolchain (Garmin's Connect IQ SDK and its Monkey C language), a new library in
  Health Bridge (Garmin's Connect IQ Mobile SDK for Android), a Health Bridge build he installs, and steps that need
  his Garmin account or a cable. Gavin merges every PR.
- **Starting commit:** latest `origin/master`. Written against `710d57c` (after #895). Re-fetch before starting.
- **Builder:** F1, the TRAIN feature lane (a Claude Duet thread), working **only** in a new
  `watch/connect-iq/**` folder and `android/health-bridge/**`. Codex ("GRAYSON TRAIN Codex") owns `src/ui/screens/train/**`
  and nothing here touches it. Branch `claude/grayson-watch-test-001`. **Reviewer:** a fresh-context reviewer, exact
  head, posted on the PR.
- **Health Bridge, one PR at a time (rule S1 in #883):** no Health Bridge PR is open at `710d57c`. F1 tells F2 before it
  opens one, and holds `android/health-bridge/**` until that PR merges **and** his phone check of the new build passes.
- **Merge order:** #883 (the refreshed sprint plan, which already names this test as F1's row) merges first, then this
  brief.

## 1. What he has today (checked in code at `710d57c`)

- When a rest starts in TRAIN, BEYOND already hands Health Bridge a `REST` cue (`src/application/runCueBridge.ts`:
  its end time and a line: "Rest's up. Bench press, set 3 of 4, 185 for 8." when his rest voice reads the next set,
  "Rest's up." otherwise; `src/application/restAlert.ts`). Since Bridge 0.17.2 (`RestAlarm.kt`) an alarm at the rest's end posts
  "Rest's up" on a channel that vibrates, and Garmin Connect can pass phone notifications to his watch (on 2026-12-14
  he saw the rest notification on his watch; a buzz on the watch at rest end hasn't been checked).
- So a notification at rest end may already reach his wrist. What his watch can't do is show the set he's
  on, or count the rest down, on a screen of its own.

## 2. The question this one night answers

Can a small Connect IQ app on his Instinct 3 Solar (176 × 176, two-colour, Connect IQ API 6.0 per Garmin's
[compatible devices](https://developer.garmin.com/connect-iq/compatible-devices/) page) get the current set from
Health Bridge, show it, count the rest down and buzz at zero, reliably enough to be worth a real build?

**Pass:** on his phone and watch, with the watch app open, he logs a set in TRAIN. Within about 5 seconds the watch
shows the next set (the same line the rest voice reads) and the rest counting down, and it buzzes once at zero. Five sets in a row, no misses. **Fail** is just as useful: the report says which step broke
(build, install, phone-to-watch message, or the buzz) so the medium build is either briefed or dropped.

## 3. Recommended defaults (approved when Gavin merges this brief)

1. **A watch app, not a watch face or data field:** "BEYOND Set", opened from the watch's apps list. Black screen,
   white text (the screen has two colours), no logo change: his BEYOND logo stays his.
2. **Screen:** the next set as BEYOND already words it ("Bench press, set 3 of 4, 185 for 8."), wrapped to fit the
   watch screen, and the rest as a large "1:30" counting down. The watch drops the "Rest's up." opening and shows only
   what follows it, never the payload's title. With his rest voice set to read no set, only the countdown shows. When nothing has arrived yet: "Log a set in TRAIN". When the rest hits zero: one buzz and "Go".
3. **The phone side reuses the rest cue:** Health Bridge sends the watch the same rest id, end time and next-set line it
   already receives. **No change to BEYOND's app, TRAIN screens, events, tables or Dexie version.** If the test finds
   it needs any of those, it stops and asks.
4. **Nothing leaves the phone:** the Connect IQ Mobile SDK talks to the Garmin Connect app on the same phone. Health
   Bridge still asks for no Internet permission, and CI's permission check stays as it is. If the library needs any
   new permission, or a manifest entry beyond a `<queries>` entry that lets the Bridge see the Garmin Connect app, the
   build stops and asks. The watch app's own manifest asks only for Garmin's `Communications` permission.
5. **Rest changes:** any `end` the Bridge receives (SKIP REST, a removed set, the workout ending, REST ALERT turned off)
   clears the watch, and a rest moved with ± replaces the countdown. **A timed set** (its cue's line starts "Time.")
   shows only the countdown, then "Time" and one buzz at zero, never the line.
6. **Throwaway on purpose:** one small Monkey C app and one small Bridge change, enough to answer section 2. No
   settings, no history, no store listing.

## 4. Steps (one night)

1. Monkey C app in `watch/connect-iq/beyond-set/` (manifest for the Instinct 3 Solar device ids, one view, a timer,
   `Attention.vibrate` at zero, `Communications.registerForPhoneAppMessages` for the set). Text stays clear of the
   small round window in the screen's top-right corner.
2. Health Bridge 0.19.0, **only after his yes on picks 1 and 3**: add the Connect IQ Mobile SDK; when a `REST` cue arrives, send its line and end time to
   "BEYOND Set" if the watch app is installed; otherwise do nothing. The rest alert works exactly as today either way.
3. Tests: Bridge unit tests for the message (what's sent, nothing sent when no watch app). **The watch build is his
   step** (pick 2): building Monkey C needs Garmin's SDK and device files, behind Garmin's license and maybe his sign-in,
   so F1 doesn't build it. The PR records the watch build as **not run** until he builds it, and gives him a short step
   list. F1 checks the Monkey C by reading it against Garmin's API docs only.
4. PR with the phone and watch check below, an independent exact-head review, then his merge.

**Before the test night:** a Connect IQ app likely can't stay open while the watch records its own strength activity,
so for the test he logs the workout in TRAIN only and doesn't start a strength activity on the watch.

**Phone check (three taps, with REST ALERT on in TRAIN):** open BEYOND Set on the watch › in TRAIN, log a set › watch shows the next set and the
rest, and buzzes at zero.

## 5. His picks before the build

1. **Garmin's terms:** downloading the Connect IQ SDK and the Mobile SDK means accepting Garmin's license agreement
   ([Connect IQ SDK](https://developer.garmin.com/connect-iq/sdk/)), and the SDK Manager may ask for a Garmin
   sign-in to download device files. Both are his to accept. F1 doesn't accept terms or sign in to his Garmin account.
2. **How the app reaches his watch** (sideloading needs a computer and the watch's USB cable):
   a) **He builds and copies it** on a computer (recommended): F1 writes the code and a short step list; he installs
      the SDK, makes his own developer key, builds, and copies the file to the watch's `GARMIN/APPS` folder.
   b) **CI builds it:** needs his Garmin sign-in stored as a GitHub secret. Not recommended (his account in CI).
   c) **Private beta on the Connect IQ store:** needs a Garmin developer account; slower, and it's still his account.
3. **The new Health Bridge library:** yes or no to adding Garmin's Connect IQ Mobile SDK to Health Bridge.

## 6. Out of scope

A real watch app (start a workout, log reps from the wrist, heart rate), a watch face, store publishing, the AMOLED
models, iPhone, any change to TRAIN screens (Codex's), and anything on the Dec 28 dry run or Dec 30 demo path.

## 7. Leverage gate

**REUSE:** BEYOND's existing `REST` cue and the Bridge's rest alarm; Garmin's own Connect IQ SDK and Mobile SDK (the only
supported way onto the watch). **OWN:** one small view and one message handler. **BUILD FROM SCRATCH:** none.

**Active PR:** pending until opened.
