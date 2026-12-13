import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startDay } from "../../src/application/commands";
import { createSavedMeal, logManualMeal, logMeal } from "../../src/application/nutritionCommands";
import { getMealEntries, type NutritionEntry } from "../../src/application/nutritionQueries";
import {
  describeRepeatAsk,
  describeRepeatGroup,
  findRecentLog,
  findRepeatGroups,
  getRepeatAsk,
  getRepeatGroups,
  keepOneMeal,
  markRepeatsRight,
  readMealRepeatWindow,
  undoKeepOne,
  writeMealRepeatWindow,
} from "../../src/application/mealRepeat";
import { applySettingsBlock, readTravellingSettings } from "../../src/persistence/settingsTransfer";
import { db } from "../../src/persistence/db";

/** GRAYSON-SAVED-MEALS-001 L18b: the ask before a second log, and KEEP ONE, over real logs. */
const at = (hour: number, minute: number) => new Date(2026, 11, 12, hour, minute);
const iso = (hour: number, minute: number) => at(hour, minute).toISOString();
const entry = (id: string, savedMealId: string | null, when: string, name = "Breakfast bowl", calories = 520, proteinG = 40) =>
  ({ rootEventId: id, savedMealId, at: when, name, effectiveCalories: calories, effectiveProteinG: proteinG }) as NutritionEntry;

beforeEach(async () => {
  await db.open();
  localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
});
afterEach(() => {
  vi.useRealTimers();
  db.close();
});

describe("findRecentLog (pure)", () => {
  const logs = [entry("a", "bowl", iso(19, 0)), entry("b", "bowl", iso(19, 42)), entry("c", "shake", iso(19, 45))];
  it("asks at 59 minutes and not at 61, naming the latest earlier log", () => {
    expect(findRecentLog(logs, "bowl", at(20, 41), 60)).toMatchObject({ entry: { rootEventId: "b" }, minutesAgo: 59 });
    expect(findRecentLog(logs, "bowl", at(20, 43), 60)).toBeNull();
  });
  it("ignores other meals and logs eaten after the new log's time", () => {
    expect(findRecentLog(logs, "bowl", at(19, 30), 60)).toMatchObject({ entry: { rootEventId: "a" }, minutesAgo: 30 });
    expect(findRecentLog(logs, "toast", at(19, 50), 60)).toBeNull();
  });
});

describe("findRepeatGroups (pure)", () => {
  it("chains logs within the window of the one before, two or more, first kept", () => {
    const groups = findRepeatGroups([
      entry("d", "bowl", iso(19, 58)), entry("a", "bowl", iso(19, 40)), entry("b", "bowl", iso(19, 45)), entry("c", "bowl", iso(19, 52)),
      entry("z", "shake", iso(19, 41), "Shake", 200, 30),
    ], 60);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ name: "Breakfast bowl", rootEventIds: ["a", "b", "c", "d"], firstAt: iso(19, 40), lastAt: iso(19, 58) });
  });
  it("splits a run when the gap passes the window, and matches one-offs by name and numbers", () => {
    const groups = findRepeatGroups([
      entry("a", "bowl", iso(8, 0)), entry("b", "bowl", iso(12, 0)),
      entry("m1", null, iso(13, 0), "Toast", 200, 6), entry("m2", null, iso(13, 5), " toast ", 200, 6), entry("m3", null, iso(13, 6), "Toast", 210, 6),
    ], 60);
    expect(groups.map((group) => group.rootEventIds)).toEqual([["m1", "m2"]]);
  });
});

describe("copy", () => {
  it("says when and how long ago, and the run", () => {
    expect(describeRepeatAsk({ at: iso(19, 42), minutesAgo: 6 })).toBe("Logged at 7:42 PM, 6 minutes ago. Log it again?");
    expect(describeRepeatAsk({ at: iso(19, 42), minutesAgo: 1 })).toBe("Logged at 7:42 PM, 1 minute ago. Log it again?");
    expect(describeRepeatAsk({ at: iso(19, 42), minutesAgo: 0 })).toBe("Logged at 7:42 PM, just now. Log it again?");
    const group = { key: "k", mealKey: "saved:bowl", name: "Breakfast bowl", rootEventIds: ["a", "b", "c", "d"], firstAt: iso(19, 40), lastAt: iso(19, 58) };
    expect(describeRepeatGroup(group)).toBe("Breakfast bowl is logged 4 times between 7:40 and 7:58 PM.");
    expect(describeRepeatGroup({ ...group, rootEventIds: ["a", "b"], firstAt: iso(11, 40), lastAt: iso(12, 10) })).toBe("Breakfast bowl is logged 2 times between 11:40 AM and 12:10 PM.");
  });
});

describe("the window setting", () => {
  it("is 60 by default, saves, turns Off, and travels with the backup's settings block", () => {
    expect(readMealRepeatWindow()).toBe(60);
    writeMealRepeatWindow(15);
    expect(readMealRepeatWindow()).toBe(15);
    writeMealRepeatWindow(null);
    expect(readMealRepeatWindow()).toBeNull();
    const block = readTravellingSettings();
    expect(block.values["beyond.mealRepeat.v1"]).toBe(JSON.stringify({ windowMinutes: null }));
    localStorage.clear();
    expect(readMealRepeatWindow()).toBe(60);
    applySettingsBlock(block);
    expect(readMealRepeatWindow()).toBeNull();
    localStorage.setItem("beyond.mealRepeat.v1", "{damaged");
    expect(readMealRepeatWindow()).toBe(60);
  });
});

describe("over real logs", () => {
  it("asks before a second log inside the window, not after it, and not with Off", async () => {
    vi.setSystemTime(at(19, 0));
    const day = await startDay();
    const bowl = await createSavedMeal({ name: "Breakfast bowl", calories: 520, proteinG: 40, carbsG: 50, fatG: 12 });
    vi.setSystemTime(at(19, 42));
    const first = await logMeal(day.id, bowl.id);
    expect(await getRepeatAsk(day.id, bowl.id, at(20, 41))).toMatchObject({ beyondDayId: day.id, rootEventId: first.eventId, name: "Breakfast bowl", minutesAgo: 59 });
    expect(await getRepeatAsk(day.id, bowl.id, at(20, 43))).toBeNull();
    writeMealRepeatWindow(null);
    expect(await getRepeatAsk(day.id, bowl.id, at(19, 48))).toBeNull();
  });

  it("KEEP ONE removes all but the first in one write; UNDO puts every one back; THEY'RE RIGHT hides that day's line only", async () => {
    vi.setSystemTime(at(19, 0));
    const day = await startDay();
    const bowl = await createSavedMeal({ name: "Breakfast bowl", calories: 520, proteinG: 40, carbsG: 50, fatG: 12 });
    const ids: string[] = [];
    for (const minute of [40, 45, 52, 58]) {
      vi.setSystemTime(at(19, minute));
      ids.push((await logMeal(day.id, bowl.id)).eventId);
    }
    vi.setSystemTime(at(20, 0));
    await logManualMeal(day.id, { name: "Shake", calories: 200, proteinG: 30, carbsG: 5, fatG: 3 });
    const [group] = await getRepeatGroups(day.id);
    expect(group).toMatchObject({ rootEventIds: ids });

    const removed = await keepOneMeal(day.id, group!);
    expect(removed).toEqual(ids.slice(1));
    expect((await getMealEntries(day.id)).map((e) => e.name).sort()).toEqual(["Breakfast bowl", "Shake"]);
    expect(await getRepeatGroups(day.id)).toEqual([]);

    await undoKeepOne(removed);
    expect((await getMealEntries(day.id)).filter((e) => e.savedMealId === bowl.id).map((e) => e.rootEventId)).toEqual(ids);
    expect(await db.events.where("type").equals("LOG_VOID_UNDONE").count()).toBe(3);

    const [again] = await getRepeatGroups(day.id);
    markRepeatsRight(day.id, again!);
    expect(await getRepeatGroups(day.id)).toEqual([]);
    expect((await getMealEntries(day.id)).filter((e) => e.savedMealId === bowl.id)).toHaveLength(4);
    // THEY'RE RIGHT is about the meal for the day: a later run of it stays quiet too.
    vi.setSystemTime(at(22, 0)); await logMeal(day.id, bowl.id);
    vi.setSystemTime(at(22, 5)); await logMeal(day.id, bowl.id);
    expect(findRepeatGroups(await getMealEntries(day.id), 60)).toHaveLength(2);
    expect(await getRepeatGroups(day.id)).toEqual([]);
  });

  it("THEY'RE RIGHT on one day leaves the same meal's line on another day", async () => {
    vi.setSystemTime(at(8, 0));
    const first = await startDay();
    const bowl = await createSavedMeal({ name: "Breakfast bowl", calories: 520, proteinG: 40, carbsG: 50, fatG: 12 });
    await logMeal(first.id, bowl.id);
    vi.setSystemTime(at(8, 5)); await logMeal(first.id, bowl.id);
    markRepeatsRight(first.id, (await getRepeatGroups(first.id))[0]!);
    vi.setSystemTime(new Date(2026, 11, 13, 8, 0));
    const second = await startDay();
    await logMeal(second.id, bowl.id);
    vi.setSystemTime(new Date(2026, 11, 13, 8, 5)); await logMeal(second.id, bowl.id);
    expect(await getRepeatGroups(first.id)).toEqual([]);
    expect(await getRepeatGroups(second.id)).toHaveLength(1);
  });

  it("KEEP ONE is all or none", async () => {
    vi.setSystemTime(at(19, 0));
    const day = await startDay();
    const bowl = await createSavedMeal({ name: "Breakfast bowl", calories: 520, proteinG: 40, carbsG: 50, fatG: 12 });
    vi.setSystemTime(at(19, 40)); await logMeal(day.id, bowl.id);
    vi.setSystemTime(at(19, 45)); await logMeal(day.id, bowl.id);
    const [group] = await getRepeatGroups(day.id);
    await expect(keepOneMeal(day.id, { ...group!, rootEventIds: [...group!.rootEventIds, "missing-root"] })).rejects.toThrow();
    expect(await getMealEntries(day.id)).toHaveLength(2);
  });
});
