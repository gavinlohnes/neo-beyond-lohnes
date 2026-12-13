import { isSameMeal, type SameFoodMeal } from "../engine/sameFood";
import {
  DEFAULT_MEAL_REPEAT_WINDOW,
  isMealRepeatOk,
  markMealRepeatOk,
  readMealRepeatWindow,
  type MealRepeatWindow,
} from "../persistence/mealRepeatPreference";
import { getMealEntries, type NutritionEntry } from "./nutritionQueries";
import { voidMealLog } from "./nutritionCommands";
import { putBackLogEntry } from "./logVoidCommands";
import { DAY_WRITE_TABLES, writeAtomically } from "./atomicWrite";

/**
 * GRAYSON-SAVED-MEALS-001 L18b (Gavin, 2026-12-12: "Yes to both"; his report: he couldn't find how to fix a logged
 * breakfast, so he logged it three more times). Two reads over the day's standing meals, both only questions:
 *
 * - Before a second log: a saved meal already logged on this lived day within his window (60 minutes by default,
 *   15 to 240 or Off) asks "Log it again?" first. It never blocks; one more tap logs it.
 * - KEEP ONE: the same meal (`isSameMeal`, reused as is) logged two or more times within the window of each other is
 *   one quiet line; KEEP ONE removes all but the first through the existing removal, and UNDO puts each one back.
 *
 * No Engine change, no new event, no Dexie version: removal is `voidMealLog`, and putting back is `putBackLogEntry`
 * (LOG_VOID_UNDONE). OWNER-GO-001's amendment is recorded in docs/decisions/GRAYSON-DOUBLE-LOG.md.
 */
export { MEAL_REPEAT_WINDOWS, DEFAULT_MEAL_REPEAT_WINDOW, readMealRepeatWindow, writeMealRepeatWindow, type MealRepeatWindow } from "../persistence/mealRepeatPreference";

const MINUTE_MS = 60_000;

export interface RepeatAsk {
  beyondDayId: string;
  /** The earlier log's root id: FIX THAT ONE opens its fix sheet. */
  rootEventId: string;
  name: string;
  /** When the earlier log was eaten. */
  at: string;
  minutesAgo: number;
}

/**
 * The latest standing log of `savedMealId` on these entries eaten up to `windowMinutes` before `at` (and not after
 * it), or null. Pure.
 */
export function findRecentLog(entries: readonly NutritionEntry[], savedMealId: string, at: Date, windowMinutes: number): { entry: NutritionEntry; minutesAgo: number } | null {
  const now = at.getTime();
  const recent = entries
    .filter((entry) => entry.savedMealId === savedMealId)
    .map((entry) => ({ entry, gap: now - Date.parse(entry.at) }))
    .filter(({ gap }) => gap >= 0 && gap <= windowMinutes * MINUTE_MS)
    .sort((a, b) => a.gap - b.gap)[0];
  return recent ? { entry: recent.entry, minutesAgo: Math.floor(recent.gap / MINUTE_MS) } : null;
}

/** Before a log of `savedMealId` on `beyondDayId` at `at` (now by default): the earlier log to ask about, or null. */
export async function getRepeatAsk(beyondDayId: string, savedMealId: string, at: Date = new Date()): Promise<RepeatAsk | null> {
  const windowMinutes = readMealRepeatWindow();
  if (windowMinutes === null) return null;
  const recent = findRecentLog(await getMealEntries(beyondDayId), savedMealId, at, windowMinutes);
  return recent ? { beyondDayId, rootEventId: recent.entry.rootEventId, name: recent.entry.name, at: recent.entry.at, minutesAgo: recent.minutesAgo } : null;
}

const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

/** "Logged at 7:42 PM, 6 minutes ago. Log it again?" */
export function describeRepeatAsk(ask: Pick<RepeatAsk, "at" | "minutesAgo">): string {
  const ago = ask.minutesAgo < 1 ? "just now" : `${ask.minutesAgo} ${ask.minutesAgo === 1 ? "minute" : "minutes"} ago`;
  return `Logged at ${clock(ask.at)}, ${ago}. Log it again?`;
}

export interface RepeatGroup {
  /** One run of repeats: its meal and its first log. */
  key: string;
  /** The meal, whichever run: what THEY'RE RIGHT remembers for the day. */
  mealKey: string;
  name: string;
  /** Root ids, earliest first; KEEP ONE keeps the first. */
  rootEventIds: string[];
  firstAt: string;
  lastAt: string;
}

const toSameFood = (entry: NutritionEntry): SameFoodMeal => ({
  id: entry.rootEventId,
  // As in sameFoodQueries: a one-off has no saved meal, so only its name and numbers can match.
  savedMealId: entry.savedMealId ?? `manual:${entry.rootEventId}`,
  name: entry.name,
  calories: entry.effectiveCalories,
  proteinG: entry.effectiveProteinG,
  at: entry.at,
});

const identity = (meal: SameFoodMeal) => meal.savedMealId.startsWith("manual:")
  ? `name:${meal.name.trim().toLocaleLowerCase()}|${meal.calories}|${meal.proteinG}`
  : `saved:${meal.savedMealId}`;

/**
 * Runs of the same meal, each log within `windowMinutes` of the one before it, two logs or more. Pure; entries in
 * any order.
 */
export function findRepeatGroups(entries: readonly NutritionEntry[], windowMinutes: number): RepeatGroup[] {
  const meals = entries.map(toSameFood).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const runs: SameFoodMeal[][] = [];
  for (const meal of meals) {
    const run = runs.find((candidate) => isSameMeal(candidate[0]!, meal)
      && Date.parse(meal.at) - Date.parse(candidate.at(-1)!.at) <= windowMinutes * MINUTE_MS);
    if (run) run.push(meal); else runs.push([meal]);
  }
  return runs.filter((run) => run.length > 1).map((run) => ({
    key: `${identity(run[0]!)}@${run[0]!.id}`,
    mealKey: identity(run[0]!),
    name: entries.find((entry) => entry.rootEventId === run[0]!.id)!.name,
    rootEventIds: run.map((meal) => meal.id),
    firstAt: run[0]!.at,
    lastAt: run.at(-1)!.at,
  }));
}

/** The repeat lines for a day, less those he said are right. Off still shows them, over the default window. */
export async function getRepeatGroups(beyondDayId: string): Promise<RepeatGroup[]> {
  const windowMinutes: MealRepeatWindow = readMealRepeatWindow() ?? DEFAULT_MEAL_REPEAT_WINDOW;
  return findRepeatGroups(await getMealEntries(beyondDayId), windowMinutes)
    .filter((group) => !isMealRepeatOk(`${beyondDayId}|${group.mealKey}`));
}

/** "Breakfast bowl is logged 4 times between 7:40 and 7:58 PM." */
export function describeRepeatGroup(group: RepeatGroup): string {
  const first = clock(group.firstAt);
  const last = clock(group.lastAt);
  const sameHalf = first.slice(-2) === last.slice(-2);
  return `${group.name} is logged ${group.rootEventIds.length} times between ${sameHalf ? first.slice(0, -3) : first} and ${last}.`;
}

/** KEEP ONE: removes every log of the group but the first. Returns the removed root ids, for UNDO. */
export async function keepOneMeal(beyondDayId: string, group: RepeatGroup): Promise<string[]> {
  // All or none: a failure part way leaves every log standing.
  return writeAtomically(DAY_WRITE_TABLES, async () => {
    const removed: string[] = [];
    for (const rootEventId of group.rootEventIds.slice(1)) {
      if (await voidMealLog(beyondDayId, rootEventId)) removed.push(rootEventId);
    }
    return removed;
  });
}

/** UNDO for KEEP ONE: puts every removed log back. */
export async function undoKeepOne(rootEventIds: readonly string[]): Promise<void> {
  await writeAtomically(DAY_WRITE_TABLES, async () => {
    for (const rootEventId of rootEventIds) await putBackLogEntry(rootEventId);
  });
}

/** THEY'RE RIGHT: hides the line for this meal on this day (every run of it), on this phone. */
export function markRepeatsRight(beyondDayId: string, group: RepeatGroup): void {
  markMealRepeatOk(`${beyondDayId}|${group.mealKey}`);
}
