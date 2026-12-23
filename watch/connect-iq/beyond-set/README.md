# BEYOND Set: the watch test app (GRAYSON-WATCH-TEST-001)

A one-night test app for Gavin's Instinct 3 Solar. It shows the next set and a rest countdown sent from Health Bridge,
and buzzes once at zero. See [the brief](../../../docs/agent/GRAYSON-WATCH-TEST-001.md).

**Building it is Gavin's step.** Garmin's SDK comes with Garmin's license, and its SDK Manager may ask for his Garmin
sign-in, so no builder installs it or builds this app. Nothing here has been compiled yet.

## His steps on the computer (about 20 minutes the first time)

1. **Get Garmin's tools:** install [Visual Studio Code](https://code.visualstudio.com/), then Garmin's Connect IQ SDK
   Manager from Garmin's [Connect IQ SDK](https://developer.garmin.com/connect-iq/sdk/) page. Accepting Garmin's
   license and any Garmin sign-in are yours.
2. **In the SDK Manager:** download the latest SDK and set it as current. Under Devices, download **Instinct 3 Solar**
   in your watch's size.
3. **Watch size:** this app lists the 45 mm (`instinct3solar45mm`). If yours is the 50 mm, the SDK Manager shows its
   device id; tell the builder, or add it next to the 45 mm line in `manifest.xml`.
4. **In VS Code:** install the **Monkey C** extension (by Garmin). Press Ctrl+Shift+P, run **Monkey C: Verify
   Installation**, then **Monkey C: Generate a Developer Key** and save it somewhere you'll keep (it signs your own
   builds; don't share it or put it in the repo).
5. **Open this folder** (`watch/connect-iq/beyond-set` from the repo) in VS Code. Run **Monkey C: Build for Device**,
   pick the Instinct 3 Solar, and pick an output folder. You get `BeyondSet.prg`.
6. **Copy it to the watch:** plug the watch in with its cable. Copy `BeyondSet.prg` into the watch's `GARMIN/APPS`
   folder, then unplug it. BEYOND Set shows in the watch's apps list.
7. **If the build fails,** copy the whole error text and send it to the builder.

## The test night

The phone side comes in Health Bridge 0.19.0, after his yes to Garmin's library (brief picks 1 and 3). Then, with
REST ALERT on in TRAIN: open BEYOND Set on the watch › in TRAIN, log a set › the watch shows the next set and the rest,
and buzzes at zero. Don't start a strength activity on the watch at the same time.
