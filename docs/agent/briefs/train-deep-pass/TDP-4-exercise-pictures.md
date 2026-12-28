# TDP-4: pictures for library exercises (approved)

- **Authorization:** the deep pass (Gavin, 2026-12-28 04:47Z). **This lifts a recorded rule:** GRAYSON-TRAIN-HOWTO-001
  says "No images, animations or embedded video", and GRAYSON-EXERCISE-PHOTO-001 kept "the library's own pictures stay
  out". Gavin lifted it on 2026-12-25 for his own photos only. **Approved:** Gavin, 2026-12-28 05:02Z (23:02 CT Dec 27), main chat: **"Queue all four"**, his answer to "Should the TRAIN builder queue all four upgrades, pictures included?" This lifts HOWTO-001's "No images" for the library's own pictures, within this brief's exclusions (still no video or animation).
- **Lane:** PROTECTED (lifts a ruling; adds bundled assets).
- **Starting commit:** latest `origin/master`.
- **Builder:** TRAIN's builder. Branch `claude/tdp-4-exercise-pictures`. Can run beside TDP-1 (no shared files).
- **Files:** `scripts/build-open-exercises.mjs`, a new `public/exercise-images/` folder, `src/domain/workout/openLibrary.ts`,
  the HOW TO view and the SWAP / ADD EXERCISE pickers in TRAIN, tests. Not `src/ui/screens/more/ExerciseLibraryScreen.tsx`
  (rule S3); MORE picks it up later.

## Today
- The open library (876 moves) is free-exercise-db, Unlicense (public domain), at a pinned commit. That project ships
  two pictures per move (start and end); BEYOND drops them. HOW TO is text plus his own photo.

## Build
1. The build script copies each move's two pictures from the pinned commit, resized to 360 px WebP (about 15-25 KB
   each). Licence and commit recorded beside them.
2. They're served from the app's own site like its other files, loaded when he opens a move and kept offline after
   that. Builder measures the added size and says it in the PR; if the total is over about 30 MB, ship only moves that
   fit his gym's equipment list first.
3. HOW TO shows the two pictures above the steps (tap to swap start/end); his own photo, when set, comes first.
   SWAP and ADD EXERCISE show a small thumbnail per row.
4. Alt text from the move's name and step; pictures never replace the words.

## Excluded
No video, no animation, no new outside host, no pictures for his own exercises (his photo covers those).

## Done when
A library move shows both pictures in HOW TO and a thumbnail in SWAP; with the network off a viewed move still shows;
an unviewed move shows its words and "Picture loads when online". Screenshots at 360 px.
REUSE: open library data and its licence. OWN: picture view. BUILD FROM SCRATCH: none.
