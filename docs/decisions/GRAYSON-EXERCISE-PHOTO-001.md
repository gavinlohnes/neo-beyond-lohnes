# GRAYSON-EXERCISE-PHOTO-001 — his own photo on an exercise (owner approval, 2026-12-25)

Owner approval 2026-12-25 (TRAIN picks: yes to his own photos and the new photo table, after the wellbeing schema PRs;
his words, "All your picks"). Built in [#957](https://github.com/gavinlohnes/neo-beyond-lohnes/pull/957). Brief: [`docs/agent/GRAYSON-EXERCISE-PHOTO-001.md`](../agent/GRAYSON-EXERCISE-PHOTO-001.md). Built 2026-12-25.

1. **HOWTO-001's "No images" is lifted for his own photos only.** The library still ships no pictures, animations or
   embedded video. (Amended 2026-12-28: the library now has pictures, see
   [TDP-4-EXERCISE-PICTURES](TDP-4-EXERCISE-PICTURES.md).)
2. **One photo per exercise, in the HOW TO sheet's YOUR PHOTO section:** ADD PHOTO (the phone offers the camera or
   his photos; no `capture` attribute, which on Android would open the camera only), then the photo,
   its date, REPLACE and REMOVE. REMOVE asks nothing and offers UNDO for 8 seconds.
3. **Private and small:** re-encoded before it's kept (`reencodePhoto`: no location or other metadata, 1600 px long
   edge). It stays on his phone and in his own backups (all of them, like progress photos), and goes to no other
   service.
4. **One photo per lift:** keyed by the library id (`photoKeyFor`, via `TEMPLATE_TO_LIBRARY_ID`), so a photo added on
   `leg-press` in a workout shows on `lib-leg-press` in the library. Open exercises use their own id. His own custom
   exercises have no HOW TO sheet and no photo.
5. **Storage:** schema v33 adds `exercisePhotos` (additive, no upgrade callback). Older backups restore with none. No
   history event.
