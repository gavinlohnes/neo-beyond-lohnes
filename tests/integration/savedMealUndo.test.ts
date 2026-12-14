import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import "dexie-export-import";
import { startDay, updateSchedulePattern } from "../../src/application/commands";
import {
  archiveSavedMeal,
  bringBackSavedMeal,
  createSavedMeal,
  logMeal,
  undoSavedMealEdit,
  updateSavedMeal,
} from "../../src/application/nutritionCommands";
import {
  getLikelySavedMeals,
  getMealEntries,
  getPutAwaySavedMeals,
  getRecentSavedMeals,
  getSavedMeals,
} from "../../src/application/nutritionQueries";
import { updateNutritionTargets } from "../../src/application/nutritionTargetCommands";
import { getFitsNow } from "../../src/application/fitsNowQueries";
import { searchAll } from "../../src/application/searchQueries";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";

/** GRAYSON-SAVED-MEALS-001 L18c: a saved meal's edit UNDO, Put away with UNDO, and BRING BACK. */
beforeEach(async () => {
  await db.open();
  localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 10, 18, 17));
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(schedule);
});
afterEach(() => { vi.useRealTimers(); db.close(); });

const looked = () => createSavedMeal({ name: "Greek yogurt", calories: 150, proteinG: 15, carbsG: 8, fatG: 4, fiberG: 1, sodiumMg: 60, source: "usda", sourceId: "171304" });

describe("Saved meal edit UNDO", () => {
  it("puts back every field and the source, exactly as it was", async () => {
    const before = await looked();
    const after = await updateSavedMeal(before.id, { name: "Yogurt, big tub", calories: 300, proteinG: 30, carbsG: 16, fatG: 8 });
    expect(after.source).toBeUndefined(); // new numbers are his own
    expect(await undoSavedMealEdit(before, after)).toBe(true);
    expect(await db.savedMeals.get(before.id)).toEqual(before);
    expect((await getSavedMeals())[0]).toEqual(before);
  });

  it("a rename-only edit undoes too, and keeps the source both ways", async () => {
    const before = await looked();
    const after = await updateSavedMeal(before.id, { name: "Yogurt" });
    expect(after.source).toBe("usda");
    expect(await undoSavedMealEdit(before, after)).toBe(true);
    expect(await db.savedMeals.get(before.id)).toEqual(before);
  });

  it("does nothing when the meal changed again since the edit", async () => {
    const before = await looked();
    const after = await updateSavedMeal(before.id, { calories: 200 });
    const later = await updateSavedMeal(before.id, { calories: 250 });
    expect(await undoSavedMealEdit(before, after)).toBe(false);
    expect(await db.savedMeals.get(before.id)).toEqual(later);
    await archiveSavedMeal(before.id);
    const away = (await db.savedMeals.get(before.id))!;
    expect(await undoSavedMealEdit(before, later)).toBe(false);
    expect(await db.savedMeals.get(before.id)).toEqual(away);
  });

  it("past logs keep their snapshot through the edit and its UNDO", async () => {
    const day = await startDay();
    const before = await looked();
    await logMeal(day.id, before.id, 1);
    const after = await updateSavedMeal(before.id, { calories: 900 });
    await logMeal(day.id, before.id, 1);
    await undoSavedMealEdit(before, after);
    expect((await getMealEntries(day.id)).map((e) => e.effectiveCalories)).toEqual([150, 900]);
  });
});

describe("Put away and BRING BACK", () => {
  it("a put-away meal is offered nowhere and can't be logged until it's back; past logs stay", async () => {
    const day = await startDay();
    await updateNutritionTargets({ calorieTargetKcal: 2000 });
    const meal = await looked();
    await logMeal(day.id, meal.id, 1);

    expect(await archiveSavedMeal(meal.id)).toBe(true);
    expect(await getSavedMeals()).toEqual([]);
    expect(await getRecentSavedMeals()).toEqual([]);
    expect(await getLikelySavedMeals()).toEqual([]);
    const fitIds = async () => { const fits = await getFitsNow(); return fits?.kind === "LIST" ? fits.rows.map((row) => row.meal.id) : []; };
    expect(await fitIds()).not.toContain(meal.id);
    await expect(logMeal(day.id, meal.id, 1)).rejects.toThrow();
    expect((await getPutAwaySavedMeals()).map((m) => m.id)).toEqual([meal.id]);
    expect(await getMealEntries(day.id)).toHaveLength(1);
    // MORE's search still finds it, under the word the meal lists use.
    expect(await searchAll("yogurt")).toContainEqual(expect.objectContaining({ domain: "MEAL", id: meal.id, status: "PUT AWAY" }));

    expect(await bringBackSavedMeal(meal.id)).toBe(true);
    expect(await searchAll("yogurt")).toContainEqual(expect.objectContaining({ domain: "MEAL", id: meal.id, status: "" }));
    const back = (await db.savedMeals.get(meal.id))!;
    expect(back).toEqual(meal);
    expect("archivedAt" in back).toBe(false);
    expect((await getSavedMeals()).map((m) => m.id)).toEqual([meal.id]);
    expect((await getRecentSavedMeals()).map((m) => m.id)).toEqual([meal.id]);
    expect(await getPutAwaySavedMeals()).toEqual([]);
    expect(await fitIds()).toContain(meal.id);
    await logMeal(day.id, meal.id, 1);
    expect(await getMealEntries(day.id)).toHaveLength(2);
  });

  it("is idempotent both ways, and lists the most recently put away first", async () => {
    const a = await looked();
    const b = await createSavedMeal({ name: "Shake", calories: 200, proteinG: 30, carbsG: 5, fatG: 3 });
    expect(await bringBackSavedMeal(a.id)).toBe(false);
    await archiveSavedMeal(a.id);
    vi.setSystemTime(new Date(2026, 10, 18, 18));
    await archiveSavedMeal(b.id);
    expect(await archiveSavedMeal(b.id)).toBe(false);
    expect((await getPutAwaySavedMeals()).map((m) => m.name)).toEqual(["Shake", "Greek yogurt"]);
    await expect(bringBackSavedMeal("missing")).rejects.toThrow(/SAVED_MEAL_NOT_FOUND/);
  });

  it("a meal put away and one brought back both survive a backup round trip", async () => {
    const away = await looked();
    const back = await createSavedMeal({ name: "Shake", calories: 200, proteinG: 30, carbsG: 5, fatG: 3 });
    await archiveSavedMeal(away.id);
    await archiveSavedMeal(back.id);
    await bringBackSavedMeal(back.id);
    const awayRow = (await db.savedMeals.get(away.id))!;

    const blob = await db.export({ prettyJson: true });
    const file = new File([blob], "native-backup.json", { type: "application/json" });
    await createSavedMeal({ name: "Divergent", calories: 1, proteinG: 1, carbsG: 1, fatG: 1 });
    await bringBackSavedMeal(away.id);
    await db.import(file, { clearTablesBeforeImport: true });

    expect(await db.savedMeals.get(away.id)).toEqual(awayRow);
    expect((await getSavedMeals()).map((m) => m.name)).toEqual(["Shake"]);
    expect((await getPutAwaySavedMeals()).map((m) => m.name)).toEqual(["Greek yogurt"]);
    expect(await bringBackSavedMeal(away.id)).toBe(true);
    expect((await db.savedMeals.get(away.id))!).toEqual(away);
  });
});
