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
  format?: "count" | "hoursFromMinutes" | "percent" | "seconds";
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
  | "checkInsBeforeLearning" | "workoutsBeforeLearning";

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
export interface YourNumberChange { id: YourNumberId; from: number; to: number; at: string }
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
