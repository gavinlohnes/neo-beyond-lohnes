import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "../../src/persistence/db";
import "dexie-export-import";
import { updateNutritionTargets } from "../../src/application/nutritionTargetCommands";
import { getNutritionTargets } from "../../src/application/nutritionTargetQueries";
import { nutritionTargetsSchema } from "../../src/persistence/nutritionTargetValidation";
import { goalRow } from "../../src/application/weekInReview";
import type { WeeklyDashboard } from "../../src/application/weeklyDashboardQueries";

/**
 * GRAYSON-GOAL-RANGE-001 (Gavin, 2026-12-28, "What ever you think is best for me"): an optional low end under the goal
 * weight. The goal stays the high end; blank keeps one number. Additive: older rows and backups stay valid.
 */
beforeEach(async () => { await db.open(); });
afterEach(async () => { await db.delete(); });

describe("the goal range setting", () => {
  it("saves a low end under the goal, keeps it through other saves, and clears it with null", async () => {
    await updateNutritionTargets({ goalWeightLbs: 170 });
    expect((await updateNutritionTargets({ goalWeightLowLbs: 165 })).goalWeightLowLbs).toBe(165);
    expect((await updateNutritionTargets({ waterTargetOz: 100 })).goalWeightLowLbs).toBe(165);
    expect((await getNutritionTargets()).goalWeightLowLbs).toBe(165);
    const cleared = await updateNutritionTargets({ goalWeightLowLbs: null });
    expect(cleared.goalWeightLowLbs).toBeUndefined();
    expect(cleared.goalWeightLbs).toBe(170);
  });

  it("refuses a low end at or above the goal, or with no goal, and changes nothing", async () => {
    await expect(updateNutritionTargets({ goalWeightLowLbs: 165 })).rejects.toThrow(/Set a goal weight/);
    await updateNutritionTargets({ goalWeightLbs: 170 });
    await expect(updateNutritionTargets({ goalWeightLowLbs: 170 })).rejects.toThrow(/under your goal of 170 lb/);
    await updateNutritionTargets({ goalWeightLowLbs: 165 });
    // Moving the goal below the low end is refused too: the range would turn upside down.
    await expect(updateNutritionTargets({ goalWeightLbs: 160 })).rejects.toThrow(/under your goal of 160 lb/);
    expect(await getNutritionTargets()).toMatchObject({ goalWeightLbs: 170, goalWeightLowLbs: 165 });
  });

  it("older rows without it still parse, and a row with it parses", () => {
    const row = { id: "current", proteinMultiplierGPerLb: 1, goalWeightLbs: 170, createdAt: "x", updatedAt: "x" };
    expect(nutritionTargetsSchema.safeParse(row).success).toBe(true);
    expect(nutritionTargetsSchema.safeParse({ ...row, goalWeightLowLbs: 165 }).success).toBe(true);
  });

  it("survives a backup round trip", async () => {
    await updateNutritionTargets({ goalWeightLbs: 170 });
    await updateNutritionTargets({ goalWeightLowLbs: 165 });
    const blob = await db.export();
    await db.delete(); await db.open();
    await db.import(blob, { clearTablesBeforeImport: true });
    expect((await getNutritionTargets()).goalWeightLowLbs).toBe(165);
  });
});

describe("WEEK IN REVIEW's GOAL row with a range", () => {
  const dash = (lbs: number[][]): WeeklyDashboard => ({
    rows: lbs.map((ws, i) => ({ start: `2026-10-${12 + i}T21:30:00.000Z`, dayIds: [`d${i}`], context: "WORK", weights: ws.map((x) => ({ dayId: `d${i}`, lbs: x, at: "", rootId: "" })), ambiguousSleep: false, sessions: 0 })),
  } as unknown as WeeklyDashboard);
  it("counts weigh-ins inside the range (both ends) beside those above it; no range keeps the old row", () => {
    expect(goalRow(170, dash([[171], [170], [166.5], [165]]), null, 165)).toMatchObject({ goalLbs: 170, lowLbs: 165, above: 1, inRange: 3 });
    const single = goalRow(170, dash([[171]]), null)!;
    expect(single.lowLbs).toBeUndefined();
    expect(single.inRange).toBeUndefined();
  });
});
