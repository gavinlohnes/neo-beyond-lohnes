/**
 * GRAYSON-YOUR-NUMBERS-001 (Gavin 2026-11-24: "I should be able to edit and tweak or correct everything in this app."):
 * the registry of the numbers GRAYSON uses about him. Each number's default lives here, once; the code that reads it
 * imports the default from here, so a reset is exact and the two can never drift. Part 1 (build order row 6) holds
 * Delta's two learning numbers; parts 2 and 3 add Sleep, Training, Shift and timing, and Food.
 */
export type YourNumberGroup = "Sleep" | "Training" | "Shift and timing" | "Food" | "Delta";
export const YOUR_NUMBER_GROUPS: readonly YourNumberGroup[] = ["Sleep", "Training", "Shift and timing", "Food", "Delta"];

export interface YourNumberDef {
  id: YourNumberId;
  group: YourNumberGroup;
  label: string;
  /** One plain sentence on what it does. */
  what: string;
  /** Singular and plural unit words ("check-in", "check-ins"). */
  unit: readonly [string, string];
  default: number;
  min: number;
  max: number;
  step: number;
  /** The files that read it, for the docs and the review. */
  readBy: readonly string[];
}

export type YourNumberId = "checkInsBeforeLearning" | "workoutsBeforeLearning";

export const YOUR_NUMBERS: readonly YourNumberDef[] = [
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

/** "7 check-ins", "1 workout". */
export function yourNumberWords(id: YourNumberId, value: number): string {
  const [one, many] = yourNumberDef(id).unit;
  return `${value} ${value === 1 ? one : many}`;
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
