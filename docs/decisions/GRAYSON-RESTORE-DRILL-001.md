# GRAYSON-RESTORE-DRILL-001 — TRY A FULL RESTORE, as built (2026-12-26)

The brief's defaults, approved when it merged (Gavin, 2026-11-24), built by F2 on 2026-12-26. This records where the
build follows them and the five places it doesn't, so a reviewer or Gavin can change any of them.

1. **Where:** MORE · Backup › Automatic backups & file check, beside CHECK A BACKUP (a file he picks), and on the Google
   Drive row beside CHECK LATEST (the newest Drive backup, opened with this phone's key as a real restore would).
2. **What it does:** the real restore's validation (`previewAnyRestore`), then the real import (`importNativeBackupInto`,
   which `applyRestore` now also uses, or the legacy importer) into a scratch database named `beyond-restore-drill`
   built from the same `BeyondDB` class, then a fresh open of that copy, then every table read in full and every
   backed-up record id looked up, then the preferences block read. The copy is deleted whether it passed or failed, and
   any copy a crash left is deleted before a drill starts, ahead of the room check. One drill runs at a time (a second waits, in this tab or
   another), because they share the one scratch name; a file made under another database name fails, as the real
   restore would.
3. **Result line:** "Full restore passed: 1,204 records in 9 areas read back in this version. The trial copy was deleted,
   and nothing on this phone changed." A failure names the step and the area ("Full restore didn't pass: some records
   in days were missing after the restore."), and a backup from a newer BEYOND says to update the app. "Deleted" is
   said only once the copy is gone. Details lists the technical reason and each area's restored count of its
   backed-up count.
4. **Counts as the monthly check:** any drill that got past reading the file. The date shows as "Last checked 26 Dec."
   under the two buttons.
5. **Safety:** his database is read only to show the line he already sees; the drill never opens a database named
   "beyond". This phone's preferences are never written: the legacy import's one preference write is skipped for the
   scratch copy. A phone with less free room than twice the file stops before importing.

## Where the build differs from the brief

- **The app's screen queries aren't run against the copy.** Every query in `src/application` reads his live database
  directly, and making each one take the scratch copy would touch files across every lane. The drill instead reads
  every table in full through the real database class after a fresh open, which is what those queries read from, and
  checks every record id. Follow-up, for CURRENT_CHECKPOINT when this merges: give the nine queries the brief names a database
  argument and run them on the copy.
- **"Every upgrade runs":** a restore imports into a database already at this version, so Dexie's upgrade steps don't
  run on restored rows, on his phone or in the drill. The drill matches the real restore here rather than testing a
  path no restore takes.
- **Preferences are read and checked, not applied to a copy.** Applying them would mean changing `settingsTransfer.ts`,
  which another PR has open; reading the block is what tells whether a restore would get them.
- **The check date sits under the two buttons**, as "Last checked 26 Dec.", not beside the last backup: the Drive row's
  "Last backup" line belongs to the Drive section, and the date is about both kinds of check.
- **Not on TODAY's monthly line.** The brief's scope list leaves `BackupDueLine.tsx` out, so the second button there
  waits for TODAY's builder.
