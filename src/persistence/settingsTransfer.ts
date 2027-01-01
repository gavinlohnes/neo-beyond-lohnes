/**
 * GRAYSON C8.1 (Q6), "Settings travel with the backup" (Gavin, 2026-11-24: "Go ahead and start"): the non-secret
 * preferences this phone keeps in localStorage ride along in every native backup and come back on restore, so a new
 * phone gets the whole setup, not only the records.
 *
 * The backup stays the unchanged dexie-export-import document; the preferences sit beside it in one extra top-level
 * block, `beyondSettings`, which dexie-export-import and every older BEYOND build ignore. Only the keys below travel.
 * Everything else in localStorage stays on the phone by design:
 * - secrets and sign-ins: the Alfred API key, the IFTTT config (holds its webhook key), the Google Calendar store,
 *   the Drive backup link (its key lives in IndexedDB outside db.export, see driveKeyStore.ts);
 * - screen privacy (stealth: "never an event or backup record", SUIT-001);
 * - device bookkeeping: drafts, seen/snooze flags, last-backup and last-sent clocks, spend counters, caches.
 *
 * Values travel as the exact strings the app stored. Each reader already falls back to its default on a missing or
 * malformed value, so a damaged block can never break a screen; values are still bounded here.
 */
export const SETTINGS_BLOCK_VERSION = 1;

/** The allowlist: key → what it is, for the restore preview and the docs. */
export const TRAVELLING_SETTINGS: Readonly<Record<string, string>> = {
  "beyond.alfredCap": "Alfred monthly spend cap",
  "beyond.alfredAuto": "Alfred automatic mode",
  "beyond.alfredSpeak": "Alfred spoken replies",
  "beyond.deltaCalendarTomorrow": "Alfred overnight date preference",
  "beyond.delta.voice.v1": "Delta's voice",
  // GRAYSON-NOT-RIGHT-001: whether THAT'S NOT RIGHT shows on every Why.
  "beyond.notRight.v1": "That's not right",
  // GRAYSON-FRICTION-001: his friction list (his words for the builders; bounded to fit one value).
  "beyond.friction.v1": "Friction list",
  "beyond:checkInReminderPreference": "Check-in reminder",
  "beyond:autoBackupPreference": "Automatic backup preference",
  "beyond:restSecondsByExercise": "Rest timer per exercise",
  "beyond.exerciseHowTo.v1": "Exercise how-to edits",
  "beyond:restBuzzPreference": "Rest timer buzz",
  "beyond.dropStep.v1": "Drop set step",
  // GRAYSON-PROGRESSION-RULE-001: his own progression rule per lift (step and when).
  "beyond.progressionRule.v1": "Progression rule per exercise",
  "beyond.openLibrary.v1": "Open exercise library (hidden exercises, stretches)",
  "beyond:garminWorkouts": "Garmin workouts",
  "beyond:runningBuzz": "Running buzz",
  "beyond:runningHalfwayCue": "Running halfway cue",
  "beyond:runningKeepAwake": "Running keeps the screen on",
  "beyond.runCues.v1": "Run cue words and voice",
  "beyond.lockScreenSets.v1": "Lock-screen sets",
  "beyond.exerciseNotes.v1": "Exercise notes",
  // GRAYSON-WORKOUT-NOTES-001 (L14): his note on each routine. Today-only notes are events and travel in the backup itself.
  "beyond.routineNotes.v1": "Routine notes",
  "beyond.standardTargets.v1": "Standards targets",
  "beyond:weightTrendPreference": "Weight trend",
  "beyond:whatMovesPreference": "What moves your numbers",
  "beyond.fitsNow.v1": "Fits now",
  // GRAYSON-MEAL-LOOKUP-001: the FOOD LOOKUP card (order, branded foods, log at once, the usual, inline lookup).
  "beyond.foodLookup.v1": "Food lookup",
  // GRAYSON-HOME-STRETCH-001: TRAIN's stretch suggestion, on or off, and its windows.
  "beyond.stretchSuggest.v1": "Stretch suggestion",
  // GRAYSON-LIGHTER-NIGHT-001: the lighter-last-night card and its three parts (each night's choices stay on the phone).
  "beyond.lighterNight.v1": "Lighter last night",
  "beyond.windowReview.v1": "Eating window review",
  "beyond.hiddenFeatures": "Hidden features",
  // GRAYSON-COMING-UP-001: where new People dates start for Show it early (saved dates keep their own).
  "beyond.peopleDateLeadDays": "New People dates show early",
  "beyond.vision": "Vision mode",
  "beyond.more.favorites.v1": "MORE favorites",
  "beyond.close.prompts.v1": "Evening close prompts",
  "beyond.close.gaps.v1": "Evening close gaps",
  // GRAYSON-CARRY-001: whether the close shows "Didn't get to".
  "beyond.close.carry.v1": "Evening close carry",
  // GRAYSON-DELTA-READS-001: his choice of what Delta may read, per kind of record.
  "beyond.deltaReads.v1": "What Delta may read",
  // INSIDE-001: which Inside rows he asks himself (the answers are records and travel in the backup itself).
  "beyond.inside.rows.v1": "Inside rows",
  // INSIDE-003: his own feeling-word list.
  "beyond.inside.words.v1": "Feeling words",
  // GRAYSON-SHIFTDOWN-TAPS-001: "Before you go" in SHIFT DOWN (tonight's home pick, beyond.shiftDownHomeFirst.v1, stays).
  "beyond.shiftDownBridge.v1": "Shift down: before you go",
  "beyond.logNudge.v1": "Logging nudge",
  "beyond.todayQuiet.v1": "TODAY quiet lines",
  // GRAYSON-DAY-OFF-SHAPE-001: Shape today? on days off and its person row. Today's answer (beyond.dayOffShape.today.v1)
  // is this phone's for the lived day and doesn't travel.
  "beyond.dayOffShape.v1": "Day-off shape",
  // GRAYSON-PLAN-FRESH-001: his two phone-alert switches. What was last sent to the phone (beyond.bridgePlan.sent.v1)
  // is this phone's state and doesn't travel.
  "beyond.bridgePlan.settings.v1": "Phone alert updates",
  // GRAYSON-DICTATE-001: the TALK buttons and "sort what I say into logs".
  "beyond.dictation.v1": "Voice (TALK buttons)",
  // GRAYSON-WORK-RECORD-001: his yearly training-hours goal, the month his year starts, per-kind reminder days.
  "beyond.workRecord.v1": "Work record",
  // GRAYSON-CHALLENGE-LADDER-001: the habits he told Delta to stop asking about.
  "beyond.habitLadder.v1": "Habit check-ins: habits Delta doesn't ask about",
  // GRAYSON-SAVED-MEALS-001 L18b: how long after a saved meal's log a second log of it asks first (THEY'RE RIGHT marks stay).
  "beyond.mealRepeat.v1": "Ask before logging a meal again",
  // GRAYSON-REST-ALERT-001: REST ALERT (Health Bridge buzzes and speaks rest's end with the phone locked).
  "beyond.restAlert.v1": "Rest alert with the phone locked",
  // GRAYSON-BRISK-001: his brisk goal and pace, set on the STEPS page.
  "beyond.brisk.v1": "Brisk minutes goal and pace",
  // GRAYSON-STARTER-HABITS-001: whether Add a habit shows its one-tap starters.
  "beyond.habitStarters.v1": "Habit starters",
  // GRAYSON-YOUR-NUMBERS-001: his own values for the numbers GRAYSON uses about him, and his last 20 changes.
  "beyond.yourNumbers.v1": "Your numbers",
  // GRAYSON-WEEKLY-ACTION-001: whether the weekly review suggests a focus for his goal.
  "beyond.weeklySuggest.v1": "Weekly focus suggestion",
<<<<<<< HEAD
  // GRAYSON-CAFFEINE-LOG-001: his caffeine drinks, their order, the one logged last, and whether CAFFEINE shows in LOG.
  "beyond.caffeineDrinks.v1": "Caffeine drinks",
=======
  // GRAYSON-TEACH-DEFAULTS-001: whether Delta suggests his numbers, each NOT NOW, and DON'T ASK ABOUT THIS.
  "beyond.teachDefaults.v1": "Delta suggests your numbers",
>>>>>>> origin/master
};

const MAX_VALUE_LENGTH = 16_384;

/** `oversized`: travelling keys left out for size (over 16 KB); restore leaves those as they are on the target. */
export interface SettingsBlock { version: number; values: Record<string, string>; oversized?: string[] }

/** This phone's travelling preferences, as stored. Keys never set are left out. */
export function readTravellingSettings(): SettingsBlock {
  const values: Record<string, string> = {};
  const oversized: string[] = [];
  for (const key of Object.keys(TRAVELLING_SETTINGS)) {
    try {
      const value = localStorage.getItem(key);
      if (value === null) continue;
      if (value.length <= MAX_VALUE_LENGTH) values[key] = value; else oversized.push(key);
    } catch { /* Storage unavailable: nothing to carry. */ }
  }
  return oversized.length ? { version: SETTINGS_BLOCK_VERSION, values, oversized } : { version: SETTINGS_BLOCK_VERSION, values };
}

/** A backup's settings block if it is one this build understands, else null (older backups have none). */
export function parseSettingsBlock(raw: unknown): SettingsBlock | null {
  if (!raw || typeof raw !== "object") return null;
  const block = raw as { version?: unknown; values?: unknown; oversized?: unknown };
  if (block.version !== SETTINGS_BLOCK_VERSION || !block.values || typeof block.values !== "object" || Array.isArray(block.values)) return null;
  const values: Record<string, string> = {};
  // A value too large to trust is skipped like one the backup left out for size: the target keeps its own.
  const oversized = Array.isArray(block.oversized) ? block.oversized.filter((key): key is string => typeof key === "string" && Object.hasOwn(TRAVELLING_SETTINGS, key)) : [];
  for (const [key, value] of Object.entries(block.values as Record<string, unknown>)) {
    if (!Object.hasOwn(TRAVELLING_SETTINGS, key) || typeof value !== "string") continue;
    if (value.length <= MAX_VALUE_LENGTH) values[key] = value; else oversized.push(key);
  }
  return oversized.length ? { version: SETTINGS_BLOCK_VERSION, values, oversized } : { version: SETTINGS_BLOCK_VERSION, values };
}

/**
 * Replace-only, like the data: the block is authoritative for the travelling keys. A key it holds is written; a
 * travelling key it lacks returns to its default. Keys outside the allowlist are never touched. A backup with no
 * block (made before C8.1) leaves this phone's preferences as they are.
 */
export function applySettingsBlock(block: SettingsBlock | null): void {
  if (!block) return;
  for (const key of Object.keys(TRAVELLING_SETTINGS)) {
    try {
      if (Object.hasOwn(block.values, key)) localStorage.setItem(key, block.values[key]!);
      else if (!block.oversized?.includes(key)) localStorage.removeItem(key);
    } catch { /* Storage unavailable: the data restore still stands. */ }
  }
}

/** The native export with the settings block added beside it. The dexie document itself is unchanged. */
export function withSettingsBlock(exported: Blob): Blob {
  const head = `{"beyondSettings":${JSON.stringify(readTravellingSettings())},`;
  // dexie-export-import always writes one JSON object; its first character is "{".
  return new Blob([head, exported.slice(1)], { type: exported.type });
}


export const GARMIN_WORKOUT_SYNC_KEY = "beyond:garminWorkoutSync";

/** A replaced database needs a new Garmin workout backfill. */
export function clearGarminWorkoutSync() {
  try { localStorage.removeItem(GARMIN_WORKOUT_SYNC_KEY); } catch { /* storage is unavailable */ }
}
