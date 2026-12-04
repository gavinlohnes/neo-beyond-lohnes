# GRAYSON-SHOT-LOG — the shot log's defaults (owner go, 2026-12-02 "Yes, write L15")

Gavin's merge of the [brief](../agent/GRAYSON-SHOT-LOG-001.md)'s PR approves the scope and these defaults. Each is his to
change in MORE → Shot log, except where marked.

**L15a (shot log, side effects, food noise, reminder, export)**

- **Off until he turns it on.** Off hides it everywhere (DATA, LOG, the export list, the reminder) and deletes nothing.
- **Setup defaults:** name "Shot"; unit mg (mg, mcg, mL or units); usual day **Sunday** (the brief said "a weekday";
  the builder picked Sunday); 17:00; reminder on; sites belly, thigh, arm, left then right, in that rotation (add,
  rename, reorder, hide); symptoms nausea, heartburn, constipation, diarrhoea, tiredness, headache, injection site
  (add, rename, reorder, hide; hiding keeps every past rating); food noise off; shortest gap 72 hours; table over the
  last 4 shots (2 to 12); "Let Delta read your shot log?" asked with nothing chosen (Delta reads nothing until L15b, and
  then only with YES and the personal opt-in). RESET TO DEFAULT fills these in, keeping his on/off and Delta answer.
- **Logging:** dose prefilled from his last logged shot, blank the first time, never any other number; dose more than 0
  and up to 1000; never a future time. The next site is the next visible one after the last shot's, with "Last: …".
- **Next shot day:** the first usual weekday after the last shot whose usual time is at least the shortest gap later; a
  moved day (L15b) wins when it's after the last shot; a day passed with nothing logged moves on to the next usual day
  from today. "Today" is the lived day (16:30 to 16:30), so a Sunday shot is still due at 02:00 Monday. Nothing is ever
  "missed" or red.
- **Ratings:** 0 to 10 per symptom and for food noise, per lived day; the newest for a day wins; tapping the chosen
  value again clears it; any day can be fixed; every write has UNDO. A blank is never read as 0. At 8 or more, one
  quiet line: "If that's severe or won't settle, it's worth raising with your prescriber."
- **Table:** rows are his visible symptoms (and food noise when on), columns days 0 to 6 since the shot; each cell the
  average over his last N shots with its count; a day counts for a shot only until the next shot's lived day.
- **Reminder `SHOT_DAY`:** "Shot day. Log it in GRAYSON when it's done." at his time on the next shot day, then his
  usual day each week inside the four-week plan; it moves on once a shot is logged. Own switch, quiet hours, quiet on
  the clock, cap of 3. Priority after `SHIFT_DONE`, before `TASK_DUE` (builder's, his to change once L4 makes it
  editable). On a work day it outranks only the wake prompt, so the default 17:00 isn't capped out.
- **Undo for a removal:** `SHOT_LOG_RESTORED` names the removal it takes back (the shot log's own put-back, kept out of
  the shared `LOG_VOID_TYPES` family so the Engine's Day Ledger readers are untouched).
- **Export:** a "Shots" area, one row per shot and one per rated lived day, with a column for every symptom ever rated,
  hidden ones too; blanks are empty cells; formula-safe.
- **Privacy:** shot-log events are kept out of Delta's record search. Nothing real is in the repository.
