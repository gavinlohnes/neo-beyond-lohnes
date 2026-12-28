# GRAYSON-FRICTION-001 — Friction, from any tab (2026-12-28)

**Authority:** Gavin, 2026-12-28, "Add both", answering his relay's offer to add a Friction button and a What's new
card to the build list. This record covers Friction; What's new has its own.

## What it is
- **Where:** hold +LOG on any tab, then **Friction**, the fourth button after Water, Weigh-in and Delta. The LOG sheet
  also ends with a quiet "Something in your way? Note friction ›". One sheet, FRICTION: "What got in your way?", a few
  words (240 characters), SAVE / CANCEL. It names the screen he was on ("On TODAY", "On YOU · Daily checks").
- **After SAVE:** "Friction noted · TODAY" with UNDO for 5 s.
- **YOU › Friction** (also found by search, in Notes): newest first, each with its time and screen and REMOVE, which
  offers UNDO. COPY ALL puts plain lines on the clipboard, oldest first ("- Oct 14 04:22 · TODAY: …"), for him to paste
  to a builder. + ADD ONE opens the same sheet.
- **Nothing leaves the phone on its own.** It is never an Engine input, never read by Delta, never sent.

## How it's kept
- localStorage `beyond.friction.v1`, a JSON list, added to the backup's travelling settings block (like his routine
  notes and exercise notes). No Dexie version and no event type. Up to 40 notes, so the list always fits the block's
  16 KB a value; at 40 SAVE says the list is full and to copy it, then remove what's been sent.

## Relation to THAT'S NOT RIGHT (NOT-RIGHT-001)
THAT'S NOT RIGHT corrects BEYOND's reasoning on one Why and is kept as a Memory that Delta may read. Friction is about
the app itself, for the builders, and Delta never reads it. They share the sheet pattern and the 44 px chip and button
sizes; neither changes the other.
