# GRAYSON-BACKUP-FIX-001 — one backup button that goes to Drive, and a stale Drive backup he can't miss

- **Authorization:** Gavin, 2026-11-29 20:44 CT, after a phone check of MORE: automatic backup is on and Drive's
  BACK UP NOW worked, but "Back up my data" at the top of MORE saved a file to the phone, not to Drive. His words then:
  > "We will fix it later"

  and 2026-11-30 00:33 CT, in the planning project's chat:
  > "Write the backup brief"

  On 2026-11-30 Gavin handed L0 to Codex as sole active builder and retained the Protected merge.

  **Merging this brief approves the defaults below**, including the one amendment to a locked rule (SUIT-001, below).
  His standing rule still holds: **"I should be able to edit and tweak or correct everything in this app."**
- **Lane: PROTECTED** (backup integrity, [DEV-FLOW-002](DEV-FLOW-002.md) line 196). No Dexie version, no event, no change
  to the backup file or its encryption, no new provider or scope. Independent fresh-context exact-head review, green CI;
  **Gavin merges.**
- **Starting commit:** brief written against `48e9e6b` (master after #778). **Do not start until GRAYSON-DELTA-FIX-001
  (X8) has merged.** Then re-fetch `origin/master` and record the exact start SHA in the PR.
- **Builder:** Codex. Branch `codex/grayson-backup-fix-001`. **Reviewer:** a
  fresh-context reviewer, not the builder. One builder at a time (Gavin, Nov 27).
- **Order:** row **L0** of Launch 1.1 in [GRAYSON-BUILD-ORDER](GRAYSON-BUILD-ORDER.md): first after 1.0, before L1. His
  4-week block starts Mon Dec 7, and right now none of that block's records would reach Drive without a tap he isn't
  being asked for. It is small and shares no files with L1 to L4. It is a TODAY change, so L5 (also TODAY) waits on it
  anyway. The L0 row is already in the build order (this PR).

## What is happening (verified in code on `48e9e6b` and in his Drive, 2026-11-30)

1. **"Back up my data" never goes to Drive.** `SystemsHome.tsx` calls `onBackUp`, which is MoreScreen's
   `handleExportBackup` → `exportBackup()`: a file download to the phone. Drive is never tried, even with Drive set up.
2. **Automatic Drive backup has not run once since setup.** His `BEYOND backups` folder holds exactly two files:
   `2026-11-13T00:38Z` (setup, Nov 12 evening CT) and `2026-11-30T02:42Z` (his BACK UP NOW, Nov 29 20:42 CT). Why:
   - The Google token lives only in memory for about an hour (`googleAuth.ts`). `backUpToDrive({ interactive: false })`
     returns `NEEDS_TAP` with no token, so a due backup only runs after a tap. Browsers only open Google's sign-in from a
     tap, so a fully silent daily Drive backup isn't possible in this app without a server (excluded).
   - The line that asks for that tap (`BackupDueLine`, kind `DRIVE_DUE`) renders only in MORE → Daily controls, as
     `dailyBanners` (`App.tsx`). He doesn't see it.
   - TODAY's backup signal (`todayRead.ts`) and the Systems readout (`SystemsReadout.tsx`) only react to `BACKUP_DUE`.
     With Drive on, `decideBackupPrompt` never returns `BACKUP_DUE`, so TODAY stays silent however old Drive gets.
   - Any file backup calls `recordBackupExported()`, so "Last backup" ages reset on a phone file even while Drive is
     weeks old. MORE's Backup status card does show the Drive time, but only under the fold and with no warning.

## Objective and benefit

One home for backup: the top button backs up to Drive when Drive is set up, and saving a file stays in Backup &
recovery. When Drive's copy is getting old, TODAY says so in one calm amber line, and two taps at most finish a Drive
backup. He never again finds out weeks later that his only off-phone copy stopped.

## Recommended defaults (approved when Gavin merges this brief)

### 1. One backup button
1. **Drive set up:** the MORE top button reads **Back up to Drive** and runs `backUpToDrive({ interactive: true })`,
   the same call as Drive's BACK UP NOW. Caption after: "Backed up to Drive · 8:42 PM." (his 12-hour clock).
2. **Drive fails or is paused:** the caption gives Drive's own message ("Drive backup didn't finish." or "Paused, tap to
   reconnect.") and one quiet **SAVE A FILE INSTEAD** button that runs today's file backup, so a tap never leaves him
   with nothing.
3. **Drive not set up:** the button stays **Back up my data** and saves the file as today, with the caption "Saved to
   this phone. Set up Google Drive in Backup & recovery for a copy off the phone."
4. EXPORT BACKUP and SHARE BACKUP in Backup & recovery stay exactly as they are: that's the home for a file.

### 2. A stale Drive backup shows on TODAY
1. **Stale rule (pure, in `autoBackupQueries.ts`):** Drive is on and its last confirmed success is missing or older
   than his "every N days" setting plus one day. With Drive, setup sets every 1 day, so stale means 2 days. He changes it
   with the existing setting (1, 3, 7, 14 or 30 days). A `PAUSED` or `FAILED` attempt only changes the words.
2. **TODAY:** the existing backup-overdue signal (`data-signal="backup-line"`) shows for a stale Drive backup too, in
   amber: "Drive backup 17 days old." / "No Drive backup yet." / "Drive backup paused." Plain words, the age as a fact,
   no count of missed days, no red, no phone alert, no sound. It goes the moment a Drive backup succeeds.
3. **From that line to a finished Drive backup in two taps at most** (builder's call how: the signal opens MORE with
   Back up to Drive first, or runs it in place).
4. **Same rule everywhere it's shown:** the Systems readout's "Last backup" row and MORE's Backup status card read the
   Drive time when Drive is on, turn amber when stale, and the card gets a **Back up now** action when stale or failed
   (today it only has Reconnect when paused). A phone file no longer hides an old Drive copy.
5. **Amends SUIT-001** (Decision Register, "Glitch is a signal vocabulary of exactly four"): "backup overdue" now means
   the existing `BACKUP_DUE` rule, or the Drive stale rule above when Drive is on. It's the same one signal, not a fifth;
   the glitch-once and reduced-motion rules are unchanged. The builder records the amendment in its existing entry.

### 3. Left as they are
The once-a-day `DRIVE_DUE` line in Daily controls, its quiet backup when a token is already in memory, LATER, and the
monthly restore check (CHECK LATEST already opens the newest Drive backup read-only).

## Everything is his to change
How often (the existing setting, which also sets when "stale" starts), Drive on or off, file or Drive, and LATER on the
daily line.

## Design principles check (Vision, Nov 24)
- **Always says why:** the line says how old Drive's copy is. **Calm:** one amber line, gone after one backup, no buzz.
  **One home per job:** the top button is backup; Backup & recovery is the file. **Data on his phone and his Drive.**

## Scope
- `application/autoBackupQueries.ts` (`isDriveBackupStale`, pure, beside `isDriveBackupDue`; one prompt/age read that
  TODAY, the readout and MORE share), `ui/screens/more/MoreScreen.tsx` (top button handler), `SystemsHome.tsx` (label,
  caption, card action), `ui/screens/today/todayRead.ts` + `TodayScreen.tsx` (the signal), `SystemsReadout.tsx`
  (Last backup row), `docs/decisions/` or `docs/UX_DECISIONS.md` (the SUIT-001 amendment), and the build order (L0 to Done).
- Keep UI changes minimal: MORE folds into YOU in Design 1, after 1.1.

## Tests (one or more per acceptance item)
- Pure: stale with no success; stale at every-days + 1 day and not one minute before; each interval; Drive off is never
  Drive-stale; `PAUSED` and `FAILED` change the words only.
- MORE: with Drive on, the top button calls `backUpToDrive({ interactive: true })` and never `exportBackup`; success
  caption; failure shows SAVE A FILE INSTEAD, which runs the file backup; with Drive off, the label, file save and caption
  are as above.
- TODAY: a 17-day-old Drive backup shows "Drive backup 17 days old." with `data-signal="backup-line"`; a fresh one
  shows nothing; a phone file saved today doesn't clear a stale Drive signal; a success clears it; two taps or fewer from
  the signal to `backUpToDrive` being called.
- Systems readout and MORE card: Drive time shown when Drive is on, amber when stale, Back up now when stale or failed.
- Existing `autoBackup`, `driveBackup`, `DriveBackupSetup`, `SuitSystems`, `MoreHome` and `TodayCalm001` tests pass.
- 320 px and axe on TODAY with the signal and on MORE with each caption.

## Excluded
A server or anything that keeps a Google token beyond the session. Background or scheduled backups. A phone
notification. Any change to the backup file, its encryption, the recovery code or Drive retention. The full trial
restore ([GRAYSON-RESTORE-DRILL-001](GRAYSON-RESTORE-DRILL-001.md), Claude Code row 23, unchanged). Moving the Daily
controls line.

## Acceptance (his phone)
1. MORE → **Back up to Drive** → "Backed up to Drive" and a new file in his `BEYOND backups` folder.
2. With Drive's last backup over 2 days old, TODAY shows the amber line; two taps later a Drive backup is done and the
   line is gone.

## Decision record
- The fix is to ask visibly, not to back up silently: a PWA can't get a Google token without a tap, so a visible line is
  the honest version of "automatic".
- Stale uses his own interval plus a day, so a sleep day with no app open doesn't trigger it, and he can change it.

## Stop and ask Gavin if
- Showing the Drive line on TODAY seems to need a new signal type, a TODAY layout change, or more than one line.
- Any step seems to need a change to the backup file, Drive scope or token handling.

## Follow-ups (not in this brief)
- Research whether a granted Google token can be renewed from an ordinary tap anywhere in the app, so the daily backup
  rides on the first tap of the day. Only with no visible popup.
- Restore drill (row 23) could move up to right after this one; his call.
- Design 1 decides where backup lives once MORE folds into YOU.
