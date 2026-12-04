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

**L15b (dose on the trend, mover, doctor page, weekly, Delta)**

- **Dose on the weight trend:** a dose change is the first logged shot at a different dose or unit from the one before.
  BODY's weight chart gets a thin neutral tick at each change inside its 60 days, "5 mg" beside it; the chart's screen
  reader label adds "dose 2.5 to 5 mg on Nov 12". One line under the chart: "On 5 mg since Nov 12 (3 weeks). Trend
  since then: down about 0.8% a week." It needs at least 2 whole weeks on the dose and the trend's minimums (5 weigh-ins
  over a week) since the change, and reads the chart's own trend smoothing and "doesn't count" marks. The pace runs from
  the trend at the change to its latest point. It never says raise, lower or hold, or that a dose works.
- **Mover (MOVE THIS WEEK'S SHOT):** the next 14 days from today, each with his shift (work night or day off: record,
  confirmed change, then the rotation) and whether it fits; nothing is preselected and GRAYSON never brings it up. The
  time defaults to his usual time. Gaps: last shot → moved, and moved → the shot after it. MOVE IT: the next usual
  weekday after the moved day. ALSO FROM NOW ON: the same weekday a week on. Both must be at least his shortest gap;
  otherwise it says which side and by how many hours, and MOVE IT isn't shown. There's no override. MOVE IT sets only the
  next shot day (and `nextShotTime` when his time differs), so the reminder moves with it. ALSO FROM NOW ON also makes
  that weekday his usual day; his usual time stays. Either has UNDO, and History says "Shot moved." / "Shot move
  undone." (`SHOT_PLAN_SET` with an optional `via`). A day too close to the next this week but fine as his new usual
  day reads "fits from now on" and offers ALSO FROM NOW ON alone. A move belongs to the shot it follows
  (`nextShotAfter`): once another shot is logged, the move ends and the next day goes back to his usual-day rule, so no
  reminder ever follows a logged shot inside his gap (#801 review).
- **Doctor page:** the period defaults to the end of the last page he shared or printed, else the last 12 weeks, and
  always ends today. It holds: the name and current dose with since when, and every dose change; shots logged and sites
  used (no "missed" count); each visible symptom's days rated, average, highest and the day after the shot it ran
  highest (food noise the same when on); trend weight start and end with the pace; protein's average against target
  over logged days; and up to six lifts from the existing strength review (last 4 weeks against the 4 before) as up,
  held or down. Then "Questions for my prescriber" (empty) and the footer "From my own logs in GRAYSON. Not a medical
  record." Every line, the questions and the footer are editable, and any line can be removed. His edited copy is kept
  in this phone's storage (`beyond:doctorPage`, not in the backup) until START FRESH. SHARE uses the share sheet
  (clipboard where there's none); PRINT prints a plain-text copy only. GRAYSON sends nothing.
- **Weekly check-in SHOTS:** only while Shot log is on. It shows shots this week with dose; the two symptoms rated
  highest this week, with their average and the day after the shot they ran highest; and food noise's average.
  Read-only, no grade.
- **Delta:** a SHOT LOG fact only with Shot log on, his setup answer YES and the personal opt-in for the conversation.
  It holds: current dose and since when, last shot, next due, the side-effects table in words, food noise's average and
  the dose line. Facts only. PERSONA carries the rule: never suggest, change or comment on a dose or which day; never
  call a symptom safe or a side effect; at most "worth raising with his prescriber"; may plan the rest of the day,
  saying why and never acting without his yes.
- **From #800's review:**
  - A day that hasn't started can't be rated.
  - Logging, fixing, removing or moving a shot, saving its settings, and their UNDOs hand the rebuilt plan to the phone
    in the same tap (Android, "Update the phone when I save here"). That week's alert clears once the shot is logged.
  - An emptied number field in setup names that field.
  - The ratings panel rolls to the new lived day at 16:30 when it was showing the day that ended.
