# GRAYSON-EXERCISE-PHOTO-001 — his own photo on an exercise (his seat, pin or grip), in the exercise's HOW TO

- **Authorization:** Gavin, 2026-12-14, main chat: **"Let's focus strictly on improving, expanding and deepening the Train
  // work out capabilities."** Feature lanes row 11, item 6: **"his own photo on an exercise"**. 2026-12-24 20:56 CT:
  **"Give TRAIN to F1"**.
- **Lane:** this brief is docs only. **The build is PROTECTED**: it adds stored data (a new Dexie table, so a schema
  version) and it would lift a recorded ruling (HOWTO-001 "No images"). **Gavin answers section 3's picks and merges
  the build.** Nothing is built before his yes to pick 1 and pick 3.
- **Starting commit:** latest `origin/master`. Written against `c2c431b` (after #939, #940). Re-fetch before starting.
- **Builder:** F1, the TRAIN feature lane. Branch `claude/grayson-exercise-photo-001`. **Reviewer:** a fresh-context
  reviewer, exact head, posted on the PR.
- **Files:**
  - TRAIN's own: `ui/components/ExerciseHowToSheet.tsx` (HOWTO-001 made it for TRAIN) and new TRAIN files in
    `application/` (`exercisePhotoCommands.ts`, `exercisePhotoQueries.ts`).
  - `application/atomicWrite.ts` gets one new tables list (`EXERCISE_PHOTO_WRITE_TABLES`).
  - Tests.
  - The photo pipeline is reused, not edited: `application/photoEncoding.ts` `reencodePhoto` redraws on a canvas,
    strips location and other EXIF, and scales to 1600 px on the long edge.
- **Files outside F1's lane, a bounded exception for Gavin (pick 3):** F1's lane line keeps it out of
  `src/persistence/**`. This build needs one additive version in `persistence/db.ts`, adding `exercisePhotos` with no
  upgrade callback, as v13 did for `progressPhotos`. It also adds `docs/UX_DECISIONS.md`'s amendment line to HOWTO-001.
  Nothing else in those files changes. **F1 edits them only after Gavin says yes**, and only while no other lane has
  a PR open on `db.ts`.

## 1. What he has today (checked in code at `c2c431b`)

- Every exercise has a **HOW TO** sheet, reached from TRAIN's exercise sheet and from the library. It shows setup, cues,
  common mistakes and a video link, and he can edit them. The words are stored on the device (`beyond.exerciseHowTo.v1`)
  and travel in backups. HOWTO-001 ruled out images: **"No images, animations or embedded video."**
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
5. **His own lifts too:** library exercises and his own custom exercises both get it, keyed by the exercise's id. An
   archived exercise keeps its photo.
6. **Nothing else moves:** the how-to words, the video link, RECORDS and the set screen all stay as they are.

## 3. Gavin's picks

1. **Lift HOWTO-001's "No images" for his own photos:** yes or no. The library's own pictures stay out either way. The
   build doesn't start without a yes.
2. **How many:** a) one per exercise (recommended: one look at the setup, and less to back up) b) up to three.
3. **The storage exception:** yes or no to F1 adding the `exercisePhotos` table in `persistence/db.ts` (see Files). The
   build doesn't start without a yes.

## 4. Acceptance

- Unit tests:
  - add, replace and remove-with-undo through the commands, in one write each;
  - a non-image file is refused with a plain message;
  - the stored Blob is the re-encoded one;
  - a backup round-trip keeps the photo;
  - a v29 backup restores with an empty table.
- A browser test at 360 px:
  - HOW TO › ADD PHOTO with a synthetic image shows it, its date, REPLACE and REMOVE;
  - REMOVE and UNDO bring it back;
  - nothing is clipped, and axe is clean.
- 360 px screenshots with a synthetic picture only, never a photo of him.
- Phone check, three taps: TRAIN › START › the exercise's ⋯ › HOW TO (the third tap), then ADD PHOTO.

## 5. Out of scope

Photos on sets or sessions, several photos, drawing on a photo, video, and library pictures.

## 6. Leverage gate

**REUSE:** the HOW TO sheet, `reencodePhoto`, the `progressPhotos` pattern (table, commands, Blob viewer) and the
Dexie backup.
**NEW:** one additive table, two small application files and one section. Active PR: pending.
