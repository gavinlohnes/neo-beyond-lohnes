/**
 * GRAYSON-SAVED-MEALS-001 L18b: how long after logging a saved meal a second log of it asks first. His to change in
 * YOU › Settings beside Food lookup; it travels with the native backup (settingsTransfer.ts). `null` is Off: no ask.
 * The "they're right" marks stay on this phone (THEY'RE RIGHT is about one day's log, not a setting).
 */
const KEY = "beyond.mealRepeat.v1";
const OK_KEY = "beyond.mealRepeatOk.v1";
/** At most this many "they're right" marks are kept; the oldest go first. */
const MAX_OK_MARKS = 200;

export const MEAL_REPEAT_WINDOWS = [15, 30, 45, 60, 90, 120, 180, 240] as const;
export type MealRepeatWindow = typeof MEAL_REPEAT_WINDOWS[number];
export const DEFAULT_MEAL_REPEAT_WINDOW: MealRepeatWindow = 60;

/** Minutes, or null for Off. A missing or damaged value is the default. */
export function readMealRepeatWindow(): MealRepeatWindow | null {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? "null") as { windowMinutes?: unknown } | null;
    if (value && value.windowMinutes === null) return null;
    return MEAL_REPEAT_WINDOWS.find((option) => option === value?.windowMinutes) ?? DEFAULT_MEAL_REPEAT_WINDOW;
  } catch {
    return DEFAULT_MEAL_REPEAT_WINDOW;
  }
}

export function writeMealRepeatWindow(windowMinutes: MealRepeatWindow | null): void {
  try { localStorage.setItem(KEY, JSON.stringify({ windowMinutes })); } catch { /* storage unavailable */ }
}

function readOkMarks(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(OK_KEY) ?? "[]") as unknown;
    return Array.isArray(value) ? value.filter((mark): mark is string => typeof mark === "string") : [];
  } catch {
    return [];
  }
}

/** THEY'RE RIGHT on this phone: the repeat line for this meal on this lived day stays hidden. */
export function isMealRepeatOk(mark: string): boolean {
  return readOkMarks().includes(mark);
}

export function markMealRepeatOk(mark: string): void {
  const marks = readOkMarks().filter((existing) => existing !== mark);
  try { localStorage.setItem(OK_KEY, JSON.stringify([...marks, mark].slice(-MAX_OK_MARKS))); } catch { /* not kept: it shows again */ }
}
