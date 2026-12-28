# Shift timeline mockup (2026-12-28)

This is a mockup only. No app code changed. Gavin asked for "Build the shift timeline", and the mockup comes first. The look gets built only after he OKs it.

## The images
- `before-412.png` and `before-360.png` show TODAY as it is today. They were taken from the real app at 19:11 on a night shift, using invented rotation data.
- `after-a-1911-{412,360,320}.png` show the proposed shift card at 19:11:
  - **One big countdown:** "10:49 LEFT". The "Shift ends in 10h 49m" line and the separate SHIFT · ON THE CLOCK row are gone.
  - **One line for the times:** "In 18:00 by schedule · out 06:00 · FIX".
  - **A thicker bar:** it shows the shift window 18:00 to 06:00, with the part already worked filled in. A white NOW line marks the current time. Marks sit on the bar itself: check-in, meal, water, the 00:00 last-caffeine line, and the planned sleep.
  - **Labels:** 18:00 and 06:00 under the shift edges. They used to read 16:30 at both ends.
  - **No red glow** behind the card. Red stays on LOG MEAL and the active tab. The logo, skyline, perch and the black-and-red style are unchanged.
- `after-b-0545-412.png` shows 05:45, when the buzz opens TODAY:
  - "SHIFT ENDS AT 06:00", with WORK ENDED and STAYING LATE.
  - The calm / normal / busy tag for the night.
  - If nothing is tapped, the shift ends at 06:00 on its own.

## How the "after" images were made
`compose-after.test.tsx.txt` renders the real app and swaps the card's rows for the mockup markup. That markup is in `shift-card.css` and the file itself, and uses the app's own tokens. `capture-before.test.tsx.txt` takes the "before" images. Both are kept as `.txt` so they don't run in CI. To re-run one, copy it to `tests/browser/` as a `.test.tsx` file.
