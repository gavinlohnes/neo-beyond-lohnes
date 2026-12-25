# GRAYSON-PROGRESSION-RULE-001 — his own progression rule per exercise, with reset to default

- **Authorization:** Gavin, 2026-12-14, main chat: **"Let's focus strictly on improving, expanding and deepening the Train
  // work out capabilities."** Feature lanes row 11, item 2: **"edit the progression rule"** (one of Round 1's TRAIN ideas
  for the Jan 2-3 review). 2026-12-24 20:56 CT: **"Give TRAIN to F1"**. His standing rule: **"I should be able to edit
  and tweak or correct everything in this app."** The build is PROTECTED (it amends the locked progression rule, as
  RE-ENTRY and DELOAD did), so **Gavin approves the defaults below when he merges the build PR.**
- **Lane:** this brief is docs only. **The build is PROTECTED**: Engine recommendation authority. No domain event, table
  or Dexie version: the per-exercise choice is a preference in localStorage that travels in the backup's
  `beyondSettings` block, like the drop-set step (`beyond.dropStep.v1`), which already changes a TRAIN suggestion;
  `settingsTransfer.ts` takes it as one allowlist line.
- **Starting commit:** latest `origin/master`. Written against `957954e` (after #927, #929). Re-fetch before starting.
- **Builder:** F1, the TRAIN feature lane. Branch `claude/grayson-progression-rule-001`. **Reviewer:** a fresh-context
  reviewer, exact head, posted on the PR.
- **Files:** TRAIN's files, `engine/progression.ts` (one new optional input; with it absent every result is today's),
  `application/trainQueries.ts` (`getProgressionSuggestion` reads the choice, so every caller, TODAY's coach cards and
  the advisory included, shows the same advice with no export's signature changed), `engine/strengthGuardrail.ts` and
  `application/strengthGuardrailQueries.ts` (the guardrail re-runs the rule and must use the same choice), a new
  preference module in `persistence/`, `settingsTransfer.ts` (one key), `docs/UX_DECISIONS.md` (the amendment line,
  as for RE-ENTRY and DELOAD) and tests. Nothing in TODAY, FUEL, YOU, MORE or +LOG: TRAIN › Library is
  `more/ExerciseLibraryScreen.tsx`, which TRAIN's builder doesn't edit (rule S3), so the row lives on the ⋯ sheet only.

## 1. What he has today (checked in code at `957954e`)

- One rule for every lift (`engine/progression.ts`, the locked rule): when **every working set reached the top of the
  rep range at one weight** last session, TRAIN suggests the weight **up by the exercise's own step**
  (`incrementLbs`, from the library or his own exercise). Every set below the bottom of the range suggests down one step;
  anything else holds. RE-ENTRY (14+ days off) and DELOAD (a 4-session stall) adjust it. Always advisory: nothing is
  applied or pre-filled, and the WHY is the reason text.
- He can't change the step for one lift, or make a lift wait for two good sessions before going up.

## 2. Recommended defaults (approved when Gavin merges the build)

1. **Where:** the live exercise's **⋯** sheet gets a **Progression** row reading the current rule in words, for example
   "Up 5 lb after one session at the top of 8-12". One tap opens it. It doesn't show for timed exercises or for a lift
   whose step is 0 (bodyweight and HOME forms), where there's no load to step.
2. **Two choices, one screen:**
   - **Step up by:** the exercise's default step, or 2.5, 5, 10 lb, or his own number (0.5 to 50 lb).
   - **When:** **After one session at the top** (today's rule, the default) or **After two sessions in a row at the
     top**: the last matching session and the next older one in the same list `getProgressionSuggestion` already
     reads both qualify at the same weight. No new read.
3. **Lower it:** unchanged (every set below the range steps down by the same step). DELOAD and RE-ENTRY keep their
   rules and round to his step, so a custom step can change which round number they land on.
4. **Waiting for the second session is not a stall:** with "two in a row", a first qualifying session reads "Hold:
   one more session at the top, then up". It is never turned into DELOAD, the same way DELOAD never replaces INCREASE
   today (UX_DECISIONS). RE-ENTRY still wins after 14 days off.
5. **The step is for the suggestion only:** his "Step up by" changes what the progression suggests. The live ± buttons,
   the drop-set step, Delta's in-set proposal ("N lb is this exercise's load step") and the block's first-week weight
   keep the exercise's own step. Using his step everywhere is Gavin's pick (section 3).
6. **Reset to default:** one button that clears his choice for that lift, with UNDO on the confirmation line.
7. **The WHY says his rule:** "All 3 sets reached the top at 185 lb, two sessions in a row (your rule for Bench press)."
8. **Timed exercises** (planks) keep their own rule (+5 s, `TIMED_STEP_SEC`).
9. **Nothing else moves:** it's still a suggestion; the weight box isn't filled; history isn't rewritten.

## 3. Gavin's picks (the defaults above stand unless he says otherwise when he merges the build)

1. **His step everywhere:** a) the suggestion only (recommended: smallest change, and the ± buttons stay the
   equipment's real step) b) also the ± buttons, drop sets, Delta's in-set proposal and the block's first-week weight.
2. **Library row:** a) ⋯ sheet only (recommended, inside TRAIN's files) b) also TRAIN › Library, which needs the MORE
   file's owner.

## 4. Acceptance

- Unit tests in `engine/progression`: with no choice saved the results are identical to today's for every existing case;
  a custom step changes INCREASE, REDUCE, DELOAD and RE-ENTRY rounding; "two in a row" holds after one qualifying
  session and increases after two at the same weight, holds when the two were at different weights, and its waiting
  hold never becomes DELOAD; the strength guardrail gives the same verdicts as TRAIN under the same choice.
- Browser test at 360 px: open ⋯ › Progression, pick 2.5 lb and two in a row, see the row's words change, reset, UNDO.
- Backup: the preference survives export and restore (settingsTransfer), and an unreadable value falls back to default.
- Screenshots at 360 px of the ⋯ sheet row and the Progression screen. Phone check: TRAIN › START › ⋯ › Progression.

## 5. Out of scope

Rep-range edits (already in the routine editor), percentage-based steps, automatic weight changes, and any change to how
records or the block review read progress.

## 6. Leverage gate

**REUSE:** the locked rule, `incrementLbs`, the live ⋯ sheet, the localStorage preference pattern (`beyond.dropStep.v1`)
and its backup key list.
**OWN:** one preference module, one optional input to `evaluateProgression`, one small screen. **BUILD FROM SCRATCH:** none.

**Active PR:** pending until opened.
