# GRAYSON-TALK-HANDSFREE-001 — Talk to Delta, week 3: hands-free on shift, and tell Delta how the night went

- **Authorization:** Gavin, 2027-01-02 (see [GRAYSON-TALK-DELTA-001](GRAYSON-TALK-DELTA-001.md)); Block 2 plan rows T3
  and T4. His Nov 24 pick keeps the phone allowed on shift.
- **Lane: PROTECTED** (a new way into Delta and into the 06:00 debrief). Cards still need a tap. The builder merges
  after an independent exact-head PASS and green CI.
- **Starting commit:** `origin/master` after [GRAYSON-TALK-NIGHT-001](GRAYSON-TALK-NIGHT-001.md) merges. **Builder:**
  Claude Code, "Project GRAYSON TRAIN builder". Two PRs: part A (the listening loop), branch
  `claude/grayson-talk-handsfree-001a`; part B (TELL DELTA at the debrief), branch `claude/grayson-talk-handsfree-001b`.

## Part A — TALK HANDS-FREE

1. TALK already exists as the one-shot dictation toggle (TALK / STOP beside THINK HARDER) and stays as it is. The
   loop gets its own control, **TALK HANDS-FREE**, so nothing he uses is removed. One tap on it starts a listening
   loop: dictation (`useDictation.ts`) hears him, the reply is
   spoken (the existing spoken replies) in Deputy mode's shortest form, then it listens again, until he says "done",
   taps STOP, the screen locks, or two minutes pass with nothing said.
2. **A spoken word never saves.** "Save" or "yes" out loud does nothing to a card; cards wait on screen for his tap,
   and Delta says "It's on your screen to tap" once per card.
3. While it listens the sheet shows one large STOP and the last line heard, so a wrong hearing is visible.
4. Works only in the foreground; no background microphone, no wake word.

## Part B — TELL DELTA how the night went

1. The 06:00 debrief (`NightDebrief.tsx`) gains **TELL DELTA**: he talks or types his account of the night; Delta
   returns log cards (meals, water, tasks done) and a short plain-facts line comparing the plan with what happened
   ("Break came at 03:10, not 02:00. Both meals logged."). No verdicts, no scores, nothing about effort.
2. The night's CALM / NORMAL / BUSY tag stays his tap; Delta may suggest one with the reason, never set it.
3. Then shift-down and sleep, as today.

## Acceptance evidence

Part A: browser tests with mocked speech for the loop, STOP, the two-minute end, and that a spoken "save" saves
nothing. Part B: a mocked debrief talk to cards and the facts line; the tag unchanged without his tap. 360 px
screenshots; Gavin's phone check on one shift.

## REUSE / OWN / BUILD FROM SCRATCH

- **REUSE:** browser speech recognition and synthesis already used by `useDictation.ts` and the sheet, the debrief,
  the companion voice's Deputy mode.
- **OWN:** the listening loop and its stops, TELL DELTA's starter and facts line.
- **BUILD FROM SCRATCH:** none.

## Exclusions

No wake word, no background listening, no recording kept, no new alert.
