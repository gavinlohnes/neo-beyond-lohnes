import { afterEach, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { applyRestore, exportNativeBackup } from "../../src/persistence/backup";
import { logBodyweight, logSleep, setWorkContext, startDay } from "../../src/application/commands";
import { logManualMeal } from "../../src/application/nutritionCommands";
import { getBodyweightHistory, getBodyweightHistoryWithSources } from "../../src/application/bodyTrendQueries";
import { getWeighInEvidence } from "../../src/application/weighInEvidence";
import { setWeighInExcluded } from "../../src/application/weighInExclusion";
import { getNutritionTargets } from "../../src/application/nutritionTargetQueries";
import { saveNutritionTargets } from "../../src/application/nutritionTargetCommands";
import { getWeeklySummary } from "../../src/application/weeklyQueries";
import { setFoodDayPartial } from "../../src/application/foodDayMark";
import { describeEvent } from "../../src/ui/screens/history/historyCopy";

const clock = (day: number, hour = 19) => { const at = new Date(2026, 11, day, hour); vi.setSystemTime(at); return at; };
afterEach(() => vi.useRealTimers());

it("marks by root, derives sleep and shift tags, and keeps the exclusion and settings through backup", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  clock(9); const day = await startDay();
  await logSleep(day.id, 430);
  await setWorkContext(day.id, "WORK", "MANUAL");
  clock(9, 20);
  const id = await logBodyweight(day.id, 200);
  expect((await getWeighInEvidence()).rows[0]).toMatchObject({ rootEventId: id, afterSleep: true, kind: "WORK" });
  const mark = await setWeighInExcluded(id, true);
  expect(await getBodyweightHistory()).toEqual([]);
  expect((await getBodyweightHistoryWithSources())[0]).toMatchObject({ excluded: true, weightLbs: 200 });
  const event = (await db.events.where("type").equals("BODYWEIGHT_EXCLUDED_SET").first())!;
  expect(event.beyondDayId).toBe(day.id);
  expect(describeEvent(event)).toBe("Weigh-in marked as not counting.");
  expect(await mark.undo()).toBe(true);
  expect(await getBodyweightHistory()).toHaveLength(1);
  await setWeighInExcluded(id, true);
  const settings = { strengthGuardrailOn: false, fallingSessions: 3, slowByPoints: 0.3, minimumPacePercent: 0.65 };
  expect((await getNutritionTargets()).plateau).toBeUndefined();
  await expect(saveNutritionTargets({ plateau: { ...settings, fallingSessions: 1 } })).rejects.toThrow();
  await saveNutritionTargets({ plateau: settings });
  await saveNutritionTargets({ calorieTargetKcal: 2000 });
  const backup = new File([await exportNativeBackup(false)], "beyond.json");
  await setWeighInExcluded(id, false);
  await applyRestore(backup);
  expect((await getNutritionTargets()).plateau).toEqual(settings);
  expect(await getBodyweightHistory()).toEqual([]);
  await setWeighInExcluded(id, false);
  expect(await getBodyweightHistory()).toHaveLength(1);
});

it("uses finished lived days and excludes partial days and absent food from the logging count", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const ids: string[] = [];
  for (let number = 1; number <= 6; number++) {
    clock(number); const day = await startDay();
    ids.push(day.id);
    await logManualMeal(day.id, { name: "Dinner", calories: 2000, carbsG: 200, proteinG: 150, fatG: 65 });
  }
  expect((await getWeeklySummary(clock(8))).logging).toMatchObject({ logged: 6, enough: true });
  await setFoodDayPartial(ids[0]!, true);
  await setFoodDayPartial(ids[1]!, true);
  expect((await getWeeklySummary(clock(8))).logging).toMatchObject({ logged: 4, enough: false });
});

it("removes an excluded weigh-in from the burn slope and calorie proposal, then restores both", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  let excluded = "";
  for (let number = 1; number <= 17; number++) {
    clock(number); const day = await startDay();
    const id = await logBodyweight(day.id, number === 17 ? 199 : 200 - number * 0.25);
    if (number === 17) excluded = id;
    await logManualMeal(day.id, { name: "Dinner", calories: 2100, carbsG: 200, proteinG: 150, fatG: 65 });
  }
  await saveNutritionTargets({ goalWeightLbs: 180, weightChangeTargetPercentPerWeek: 0.75 });
  const now = clock(18);
  const before = await getWeeklySummary(now);
  expect(before.expenditure.kind).toBe("ESTIMATE");
  const result = await setWeighInExcluded(excluded, true);
  const after = await getWeeklySummary(now);
  expect(after.expenditure.kind).toBe("ESTIMATE");
  if (before.expenditure.kind === "ESTIMATE" && after.expenditure.kind === "ESTIMATE") {
    expect(after.expenditure.weeklyChangeLbs).not.toBe(before.expenditure.weeklyChangeLbs);
  }
  expect(after.calorieProposal).not.toEqual(before.calorieProposal);
  expect(await result.undo()).toBe(true);
  expect((await getWeeklySummary(now)).calorieProposal).toEqual(before.calorieProposal);
});
