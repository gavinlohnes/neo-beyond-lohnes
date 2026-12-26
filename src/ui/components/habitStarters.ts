import type { HabitScheduleKind } from "../../domain/habits";

/**
 * GRAYSON-STARTER-HABITS-001: one-tap starters above Add a habit's name field. A tap fills the form and never saves;
 * SAVE HABIT saves through `createHabit` exactly as a typed habit does. The order is the brief's.
 */
export type HabitStarter = { name: string; kind: HabitScheduleKind; perWeek?: number; schedule: string };

export const HABIT_STARTERS: readonly HabitStarter[] = [
  { name: "Drink-free day", kind: "TIMES_A_WEEK", perWeek: 3, schedule: "3 a week" },
  { name: "Evening walk", kind: "ANY_DAY", schedule: "Any day" },
  { name: "Stretch", kind: "DAYS_OFF", schedule: "Days off" },
  { name: "Lights out on time", kind: "WORK_DAYS", schedule: "Work days" },
];

/** The one NHS line, shown while the Drink-free day starter's form is still a Times a week habit of that name. */
export const DRINK_FREE_LINE = "The NHS suggests at least 3 days off drinking a week.";
export const DRINK_FREE_NAME = "Drink-free day";

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A starter whose name matches an active habit (ignoring case) is hidden; put-away habits don't hide it. */
export function startersToShow(activeNames: readonly string[]): HabitStarter[] {
  return HABIT_STARTERS.filter((s) => !activeNames.some((n) => sameName(n, s.name)));
}

export function showsDrinkFreeLine(form: { name: string; kind: HabitScheduleKind }): boolean {
  return form.kind === "TIMES_A_WEEK" && sameName(form.name, DRINK_FREE_NAME);
}

/**
 * "Habit starters" on or off (default on), a device preference in localStorage like the other view settings. It
 * travels in the backup's settings block (TRAVELLING_SETTINGS in settingsTransfer.ts). Never throws; anything
 * unreadable reads as on.
 */
export const HABIT_STARTERS_KEY = "beyond.habitStarters.v1";

export function readHabitStartersOn(): boolean {
  try { return localStorage.getItem(HABIT_STARTERS_KEY) !== "off"; } catch { return true; }
}

export function writeHabitStartersOn(on: boolean): void {
  try { localStorage.setItem(HABIT_STARTERS_KEY, on ? "on" : "off"); } catch { /* storage blocked: the default stays */ }
}
