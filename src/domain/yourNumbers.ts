/**
 * GRAYSON-YOUR-NUMBERS-001 (Gavin 2026-11-24: "I should be able to edit and tweak or correct everything in this app."):
 * the registry of the numbers GRAYSON uses about him. Each number's default lives here, once; the code that reads it
 * imports the default from here, so a reset is exact and the two can never drift. Part 1 (build order row 6) holds
 * Delta's two learning numbers; part 2 (row 8, slice A) adds Sleep and Training; part 3 adds Shift and timing, and Food.
 */
export type YourNumberGroup = "Sleep" | "Training" | "Shift and timing" | "Food" | "Delta";
export const YOUR_NUMBER_GROUPS: readonly YourNumberGroup[] = ["Sleep", "Training", "Shift and timing", "Food", "Delta"];

export interface YourNumberDef {
  id: YourNumberId;
  group: YourNumberGroup;
  label: string;
  /** One plain sentence on what it does. */
  what: string;
  /** Singular and plural unit words ("check-in", "check-ins"). Unused for the duration and percent formats. */
  unit: readonly [string, string];
  /** How the value reads: a count with its unit (default), minutes as "6 h" or "5 h 45 min", "90%", or "90 s". */
  format?: "count" | "hoursFromMinutes" | "percent" | "seconds" | "weeksFromDays";
  default: number;
  min: number;
  max: number;
  step: number;
  /** The files that read it, for the docs and the review. */
  readBy: readonly string[];
}

export type YourNumberId =
  | "shortSleepNights" | "sleepFindingUnder" | "statusAmberSleepUnder" | "statusRedSleepUnder"
  | "hardSessionsForAmber" | "hardSessionsWindowDays"
  | "stallSessions" | "deloadPercent" | "reEntryDays" | "reEntryPercent" | "startingRestSeconds"
  | "landingMinutes" | "preflightMinutes" | "afterShiftLogMinutes" | "driveMinutes" | "trainWindowMinMinutes" | "lateTrainingHours"
  | "checkInsBeforeLearning" | "workoutsBeforeLearning" | "learningOutdatedDays";

export const YOUR_NUMBERS: readonly YourNumberDef[] = [
  // Part 2 (build order row 8, the brief's slice A): Sleep.
  {
    id: "shortSleepNights", group: "Sleep", label: "Short nights in a row before TRAIN offers a lighter session",
    what: "When this many nights in a row are below your usual range, TRAIN offers the lighter session.",
    unit: ["night", "nights"], default: 2, min: 1, max: 4, step: 1, readBy: ["engine/sleepStreak.ts"],
  },
  {
    id: "sleepFindingUnder", group: "Sleep", label: "Short sleep, for \"sleep before a workout\"",
    what: "A night under this counts as short when Findings compares your workouts after short and longer sleep.",
    unit: ["minute", "minutes"], format: "hoursFromMinutes", default: 360, min: 240, max: 480, step: 15, readBy: ["engine/findings.ts"],
  },
  {
    id: "statusAmberSleepUnder", group: "Sleep", label: "Status line turns amber under this much sleep",
    what: "Your last main sleep under this turns the status line amber.",
    unit: ["minute", "minutes"], format: "hoursFromMinutes", default: 360, min: 255, max: 480, step: 15, readBy: ["application/systemStatus.ts"],
  },
  {
    id: "statusRedSleepUnder", group: "Sleep", label: "Status line turns red under this much sleep",
    what: "Your last main sleep under this turns the status line red. It stays below the amber number.",
    unit: ["minute", "minutes"], format: "hoursFromMinutes", default: 240, min: 120, max: 345, step: 15, readBy: ["application/systemStatus.ts"],
  },
  // Training.
  {
    id: "hardSessionsForAmber", group: "Training", label: "Hard sessions that turn the status line amber",
    what: "This many strength sessions within the days below turns the status line amber.",
    unit: ["session", "sessions"], default: 3, min: 2, max: 6, step: 1, readBy: ["application/systemStatus.ts"],
  },
  {
    id: "hardSessionsWindowDays", group: "Training", label: "Days counted for hard sessions",
    what: "The hard sessions above are counted over this many days.",
    unit: ["day", "days"], default: 4, min: 2, max: 10, step: 1, readBy: ["application/systemStatus.ts"],
  },
  {
    id: "stallSessions", group: "Training", label: "Sessions without a record before a deload",
    what: "After this many sessions of a lift in a row with no new record, TRAIN suggests one lighter session.",
    unit: ["session", "sessions"], default: 4, min: 3, max: 8, step: 1, readBy: ["engine/stall.ts", "engine/findings.ts", "application/coachCards.ts"],
  },
  {
    id: "deloadPercent", group: "Training", label: "Deload load",
    what: "The lighter session after a stall, as a share of the stalled load.",
    unit: ["percent", "percent"], format: "percent", default: 90, min: 80, max: 95, step: 5, readBy: ["engine/progression.ts"],
  },
  {
    id: "reEntryDays", group: "Training", label: "Days away before a lift counts as re-entry",
    what: "After this many days away from a lift, TRAIN suggests starting back lighter.",
    unit: ["day", "days"], default: 14, min: 7, max: 42, step: 1, readBy: ["engine/progression.ts"],
  },
  {
    id: "reEntryPercent", group: "Training", label: "Re-entry load",
    what: "The first session back, as a share of the last load.",
    unit: ["percent", "percent"], format: "percent", default: 90, min: 70, max: 95, step: 5, readBy: ["engine/progression.ts"],
  },
  {
    id: "startingRestSeconds", group: "Training", label: "Rest for an exercise with no rest of its own yet",
    what: "A new exercise starts with this rest; once you change its rest, it keeps yours.",
    unit: ["second", "seconds"], format: "seconds", default: 90, min: 30, max: 300, step: 15, readBy: ["application/restMemory.ts"],
  },
  // Part 3 (build order row 12, the brief's slice B): Shift and timing. TRAIN's "done 2 h before your shift" line and
  // the weekly calorie step wait on their lanes' files (F1's TrainWindowLine.tsx, F2's targetProposal.ts).
  {
    id: "preflightMinutes", group: "Shift and timing", label: "Preflight, before a shift starts",
    what: "In this stretch before a shift starts, TODAY gives the shift the whole screen and says what's still to do.",
    unit: ["minute", "minutes"], format: "hoursFromMinutes", default: 90, min: 30, max: 180, step: 15, readBy: ["application/shiftChange.ts"],
  },
  {
    id: "landingMinutes", group: "Shift and timing", label: "Landing, before a shift ends",
    what: "In this last stretch of a shift, TODAY shows LANDING: the time left and what's still open.",
    unit: ["minute", "minutes"], format: "hoursFromMinutes", default: 45, min: 15, max: 120, step: 15, readBy: ["application/shiftChange.ts"],
  },
  {
    id: "afterShiftLogMinutes", group: "Shift and timing", label: "What AFTER SHIFT means when you log",
    what: "Picking AFTER for a log's time puts it this long after the shift ends.",
    unit: ["minute", "minutes"], format: "hoursFromMinutes", default: 60, min: 15, max: 180, step: 15, readBy: ["application/logTimes.ts"],
  },
  {
    id: "driveMinutes", group: "Shift and timing", label: "Your drive home",
    what: "Your energy line marks this long after a shift ends as the drive home, for extra care when it falls in your low stretch.",
    unit: ["minute", "minutes"], format: "hoursFromMinutes", default: 60, min: 10, max: 120, step: 5, readBy: ["application/alertness.ts"],
  },
  {
    id: "trainWindowMinMinutes", group: "Shift and timing", label: "Shortest training window before a shift",
    what: "The sleep plan offers a training window before a shift only when there's at least this much room.",
    unit: ["minute", "minutes"], format: "hoursFromMinutes", default: 45, min: 20, max: 120, step: 5, readBy: ["application/shiftSleepPlan.ts"],
  },
  {
    id: "lateTrainingHours", group: "Shift and timing", label: "Training this close to sleep counts as late",
    what: "A session that ends this close to your usual sleep gets a \"Protect sleep tonight\" card.",
    unit: ["hour", "hours"], default: 3, min: 1, max: 6, step: 1, readBy: ["application/shiftSleepPlan.ts"],
  },
  {
    id: "checkInsBeforeLearning", group: "Delta", label: "Check-ins before Delta learns your energy and mood",
    what: "Until you have this many check-ins, Delta says it's still learning your energy and mood.",
    unit: ["check-in", "check-ins"], default: 7, min: 5, max: 30, step: 1, readBy: ["application/delta.ts"],
  },
  {
    id: "workoutsBeforeLearning", group: "Delta", label: "Workouts before Delta learns how you train",
    what: "Until you have this many workouts, Delta says it's still learning how you train.",
    unit: ["workout", "workouts"], default: 3, min: 2, max: 12, step: 1, readBy: ["application/delta.ts"],
  },
  {
    id: "learningOutdatedDays", group: "Delta", label: "Weeks before a kept learning goes out of date",
    what: "A learning you kept, with no fresh evidence for this long, is marked out of date.",
    unit: ["day", "days"], format: "weeksFromDays", default: 56, min: 28, max: 182, step: 7, readBy: ["application/learningLifecycle.ts"],
  },
];

export type YourNumbers = Record<YourNumberId, number>;

export const YOUR_NUMBER_DEFAULTS: Readonly<YourNumbers> = Object.freeze(
  Object.fromEntries(YOUR_NUMBERS.map((d) => [d.id, d.default])) as YourNumbers,
);

export function yourNumberDef(id: YourNumberId): YourNumberDef {
  return YOUR_NUMBERS.find((d) => d.id === id)!;
}

/** "7 check-ins", "1 workout", "6 h", "5 h 45 min", "90%", "90 s". */
export function yourNumberWords(id: YourNumberId, value: number): string {
  const d = yourNumberDef(id);
  if (d.format === "hoursFromMinutes") {
    const h = Math.floor(value / 60), m = value % 60;
    return m ? (h ? `${h} h ${m} min` : `${m} min`) : `${h} h`;
  }
  if (d.format === "percent") return `${value}%`;
  if (d.format === "seconds") return `${value} s`;
  if (d.format === "weeksFromDays") return weeksOrDays(value);
  const [one, many] = d.unit;
  return `${value} ${value === 1 ? one : many}`;
}

/**
 * Pairs that keep their order (the brief's default 6): red sleep stays below amber. Red tops out at 5 h 45 min and amber
 * starts at 4 h 15 min, so a RESET of either one can never put the pair out of order. [lower, higher]: the lower must stay
 * strictly below the higher.
 */
export const YOUR_NUMBER_PAIRS: readonly (readonly [YourNumberId, YourNumberId])[] = [["statusRedSleepUnder", "statusAmberSleepUnder"]];

/** Why a value can't be used with the others, in his words, or null when it can. */
export function yourNumberConflict(id: YourNumberId, value: number, values: Readonly<YourNumbers>): string | null {
  for (const [low, high] of YOUR_NUMBER_PAIRS) {
    if (id === low && value >= values[high]) return `Red stays below amber (${yourNumberWords(high, values[high])}).`;
    if (id === high && value <= values[low]) return `Amber stays above red (${yourNumberWords(low, values[low])}).`;
  }
  return null;
}

/** A value he may set: a whole step inside the range. */
export function isValidYourNumber(id: YourNumberId, value: unknown): value is number {
  const d = YOUR_NUMBERS.find((x) => x.id === id);
  return !!d && typeof value === "number" && Number.isFinite(value) && value >= d.min && value <= d.max
    && Math.abs((value - d.min) / d.step - Math.round((value - d.min) / d.step)) < 1e-9;
}

/** One change he made, for the "Changed Dec 26 from 7 check-ins" line. */
/** GRAYSON-TEACH-DEFAULTS-001: `source` is "DELTA" when he took Delta's suggestion; absent for his own taps and RESET. */
export interface YourNumberChange { id: YourNumberId; from: number; to: number; at: string; source?: "DELTA" }
export interface YourNumbersStore { values: Partial<YourNumbers>; changes: YourNumberChange[] }
export const YOUR_NUMBER_CHANGES_KEPT = 20;

/** A small count in words ("two"), for lines that read as sentences; past ten, the digits. */
export function countWord(n: number): string {
  return ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"][n] ?? String(n);
}
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** How many nights a short-sleep streak judged, from its saved evidence (a JSON list); 2, today's count, if unreadable. */
export function nightsInEvidence(evidence: string | undefined): number {
  try {
    const nights: unknown = JSON.parse(evidence ?? "");
    return Array.isArray(nights) && nights.length > 0 ? nights.length : 2;
  } catch { return 2; }
}

/** "Your last two main sleeps were" / "Your last main sleep was": the short-sleep sentence's subject for n nights. */
export function lastMainSleeps(n: number): string {
  return n === 1 ? "Your last main sleep was" : `Your last ${countWord(n)} main sleeps were`;
}

/** "Two short main sleeps" (with `inARow`, "… in a row"), or "A short main sleep" for one. */
export function shortMainSleeps(n: number, inARow = false): string {
  return n === 1 ? "A short main sleep" : `${capital(countWord(n))} short main sleeps${inARow ? " in a row" : ""}`;
}

/** 56 → "8 weeks", 7 → "1 week", 10 → "10 days": how a span of days reads in a sentence. */
export function weeksOrDays(days: number): string {
  if (days % 7 === 0) { const w = days / 7; return `${w} ${w === 1 ? "week" : "weeks"}`; }
  return `${days} ${days === 1 ? "day" : "days"}`;
}
