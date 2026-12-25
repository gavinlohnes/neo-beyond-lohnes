# GRAYSON-EXERCISE-PHOTO-001 — his own photo on an exercise (his seat, pin or grip), in the exercise's HOW TO

- **Authorization:** Gavin, 2026-12-14, main chat: **"Let's focus strictly on improving, expanding and deepening the Train
  // work out capabilities."** Feature lanes row 11, item 6: **"his own photo on an exercise"**. 2026-12-24 20:56 CT:
  **"Give TRAIN to F1"**.
- **Lane:** this brief is docs only. **The build is PROTECTED**: it adds stored data (a new Dexie table, so a schema
  version) and it would lift a recorded ruling (HOWTO-001 "No images"). **Gavin answers section 3's picks and merges
  the build.** Nothing is built before his yes to pick 1 and pick 3.
- **Starting commit:** latest `origin/master`, **after the wellbeing stack's schema PRs merge** (#909, #913, #914, #921,
  #926, #928, #931 and #934 change `persistence/db.ts` and add versions 30 to 32). Written against `c2c431b`, where the latest
  version is 29, so this table becomes version 33 or later. Re-fetch before starting.
- **Builder:** F1, the TRAIN feature lane. Branch `claude/grayson-exercise-photo-001`. **Reviewer:** a fresh-context
  reviewer, exact head, posted on the PR.
- **Files:**
  - New TRAIN files in `application/`: `exercisePhotoCommands.ts` and `exercisePhotoQueries.ts`.
  - Tests.
  - The photo pipeline is reused, not edited: `application/photoEncoding.ts` `reencodePhoto` redraws on a canvas,
    which drops EXIF and location, and scales to 1600 px on the long edge (JPEG 0.85).
- **Files outside F1's lane, a bounded exception for Gavin (pick 3):** the build order's F1 list doesn't name any of
  these:
  - `ui/components/ExerciseHowToSheet.tsx`, built for HOWTO-001 with no owner on record. MORE's library opens the same
    sheet, so the photo section shows in MORE too.
  - `application/atomicWrite.ts`, one new tables list.
  - `persistence/db.ts`, one additive version adding `exercisePhotos`, with no upgrade callback, as v13 did for
    `progressPhotos`.

  Nothing else in those files changes. **F1 edits them only after Gavin says yes**, and only once no other lane has a
  PR open on `db.ts`. `ExerciseLibraryScreen.tsx` is not edited (rule S3).

## 1. What he has today (checked in code at `c2c431b`)

- The 64 guided library exercises (54 gym, 10 HOME), and the template exercises that map to one (`TEMPLATE_TO_LIBRARY_ID`, for example
  `leg-press` → `lib-leg-press`), have a **HOW TO** sheet, reached from TRAIN's live exercise sheet and from the
  library. His own custom exercises have none. It shows setup, cues,
  common mistakes and a video link, and he can edit them. The words are stored on the device (`beyond.exerciseHowTo.v1`)
  and travel in backups. The HOWTO-001 brief ruled out images: **"No images, animations or embedded video."**
- Progress photos already have a full private pipeline: camera or import, re-encoding, the `progressPhotos` table,
  and backups. A Dexie export carries every table, Blobs included.
- He can't keep a picture of how he sets up a machine (seat 4, pin 7, the handle he uses).

## 2. Recommended defaults

1. **Where:** a **YOUR PHOTO** section near the top of the exercise's HOW TO sheet. With no photo it shows **ADD PHOTO**,
   which opens the phone's camera or photo picker (`accept="image/*"`, `capture="environment"`, the back camera).
   With a photo it shows the image at the sheet's width, its date, and **REPLACE** and **REMOVE**.
2. **One photo per exercise:** REPLACE swaps it. REMOVE asks nothing and shows **UNDO** for 8 seconds. After that the
   photo is deleted for good, and the backup made before then still has it.
3. **Private and small:** re-encoded with `reencodePhoto` before saving (no location, 1600 px). The photo stays on his
   phone and in his own backups only. It is never sent to Delta, Garmin or any service, and never put in an export
   other than the backup.
4. **During a workout:** the HOW TO sheet already opens from the live exercise's sheet, so the photo is one tap away
   there. No new button goes on the set screen.
5. **One photo per lift, whichever way he opens it:** the photo is keyed by the library id (`TEMPLATE_TO_LIBRARY_ID`,
   as his notes are keyed by `noteKeyFor`), so a photo added during a workout on `leg-press` also shows from the
   library on `lib-leg-press`. A library copy he owns (`libraryExerciseId`) shares its library photo, and an open-set
   exercise that opens the sheet shows its guide's photo. His own custom exercises have no HOW TO sheet, so they're out
   of scope here.
6. **No history event:** unlike progress photos (which log `PROGRESS_PHOTO_ADDED` and the rest), an exercise photo
   logs none, the same as his exercise notes and how-to edits, so there's no new event type and no change to the shared
   events file.
7. **Where the lifted rule is recorded:** the build adds one line under GRAYSON-TRAIN-HOWTO-001.md's Excluded
   ("his own photos allowed, GRAYSON-EXERCISE-PHOTO-001") and an as-built entry in `docs/UX_DECISIONS.md`.
8. **Nothing else moves:** the how-to words, the video link, RECORDS and the set screen all stay as they are.

## 3. Gavin's picks

1. **Lift HOWTO-001's "No images" for his own photos:** yes or no. The library's own pictures stay out either way. The
   build doesn't start without a yes.
2. **How many:** a) one per exercise (recommended: one look at the setup, and about 5 to 10 MB of backup for 10 to 15
   machines) b) up to three (up to three times that).
3. **The files exception:** yes or no to F1 changing `ExerciseHowToSheet.tsx` (the photo shows from MORE's library too),
   `atomicWrite.ts` and `persistence/db.ts` (see Files). The build also waits for the wellbeing stack's schema PRs to
   merge first. The build doesn't start without a yes.
4. **Plain backup files:**
   - a) Include the photos (recommended: they're pictures of machines). They'd sit unencrypted in a plain backup file
     he shares, and encrypted in the Drive backup.
   - b) Leave them out of plain backup files, like the wellbeing tables (#913, #934). This also means changing
     `persistence/backup.ts` (`INNER_TABLES`, which #913 and #934 have open), and his yes to b covers that file.

## 4. Acceptance

- Unit tests:
  - add, replace and remove-with-undo through the commands, in one write each;
  - a non-image file is refused with a plain message;
  - the stored Blob is the re-encoded one;
  - a backup round-trip keeps the photo;
  - a backup from the version before this one restores with an empty table;
  - a photo added under a template id shows under its library id;
  - `schemaMigration.test.ts`'s `CURRENT_SCHEMA_VERSION` moves to the new version.
- A browser test at 360 px:
  - HOW TO › ADD PHOTO with a synthetic image shows it, its date, REPLACE and REMOVE;
  - REMOVE and UNDO bring it back;
  - nothing is clipped, and axe is clean.
- 360 px screenshots with a synthetic picture only, never a photo of him.
- Phone check, three taps, without starting a workout: TRAIN › LIBRARY › an exercise › HOW TO, then ADD PHOTO.

## 5. Out of scope

Photos on sets or sessions, several photos, drawing on a photo, video, and library pictures.

## 6. Leverage gate

**REUSE:** the HOW TO sheet, `reencodePhoto`, the `progressPhotos` pattern (table, commands, Blob viewer) without its
events, and the Dexie backup.
**NEW:** one additive table, two small application files and one section. Active PR: pending.
