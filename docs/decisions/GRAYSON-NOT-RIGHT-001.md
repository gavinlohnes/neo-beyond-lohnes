# GRAYSON-NOT-RIGHT-001 — THAT'S NOT RIGHT on every Why, as built (2026-12-26)

The brief's defaults, approved when it merged (Gavin, 2026-11-24), built by F2 on 2026-12-26. This records what was
built and where it differs, so a reviewer or Gavin can change any of it.

1. **Where it shows:** at the end of WHY THIS? on the coach card, Delta's line on TODAY, learning answers and advisory
   notes (`WhyTraceDisclosure` / `WhyTraceBody` take a `correct` prop with the panel and its stable key). The
   recommendation card's decline stays C6.5's.
2. **What it asks:** THAT'S NOT RIGHT (44 px), then four chips: A fact is wrong · Doesn't fit me · Already handled ·
   Something else. A fact is wrong lists the Why's facts; a fact whose record the panel can open opens it ("Sleep ·
   open to fix" on Delta's line opens the sleep page; Check-in opens the check-in), and the fact he picks is kept.
   Optional words, 280 characters. SAVE writes; a chip alone saves nothing; CANCEL saves nothing.
3. **How it's kept:** a memory of kind `CORRECTION`, saved through `recordMemory` on the active lived day with
   `via: "WHY"` and `about: { surface, key, rule, chip, fact? }`. `about` is optional on the payload, so every older
   memory event parses unchanged; only a correction carries one, and it can't change across revisions. The words are
   his, or the chip's ("Doesn't fit me", "A fact is wrong: Sleep").
4. **What changes after:** the next Why with the same panel and key adds "You said: doesn't fit me (Dec 26)" with
   OPEN, which opens the correction in MORE · Memory. Nothing is hidden, re-ranked or suppressed, and no advice changes.
5. **In MORE · Memory:** each correction shows what it was about ("On Delta's line on TODAY: "…" · A fact is wrong:
   Sleep"). Correct, STOP and restore work as for any memory; STOP removes the "You said" line and shows the usual undo.
   The switch "Show THAT'S NOT RIGHT on every Why" sits under MANAGE MEMORY, on by default (`beyond.notRight.v1`,
   carried in the backup's settings block).
6. **Delta:** a correction reaches Delta only with the personal opt-in, through the same personal sources as every
   memory he writes, worded as "HIS CORRECTION … Context BEYOND got wrong, not a new rule." Automatic uses never read it.

## Where the build differs from the brief

- **TRAIN's "Why this suggestion" has no THAT'S NOT RIGHT yet.** `TrainScreen.tsx` is F1's, with F1's PR open on it;
  the `correct` prop is ready for F1 to pass `{ surface: "TRAIN_SUGGESTION", key }`.
- **No TALK button.** The words box takes typing only; voice can join it where DICTATE's hook is used.
- **Delta's line uses its rule text as its key**, since the line has no other stable key. A rule whose wording changes
  starts with no "You said" line.
- **The habit ladder's Why is left as it is**, as habit work waits on Gavin's later pick.
- **Corrections are listed among his memories** with their "about" line, not under a separate Corrections heading.
- **The switch hides only THAT'S NOT RIGHT**; a "You said" line he saved still shows until he stops that correction.
