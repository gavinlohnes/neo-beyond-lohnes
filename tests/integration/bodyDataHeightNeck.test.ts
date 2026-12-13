import { afterEach, beforeEach, describe, expect, it } from "vitest";
import "dexie-export-import";
import { db } from "../../src/persistence/db";
import { saveNutritionTargets, updateNutritionTargets } from "../../src/application/nutritionTargetCommands";
import { getNutritionTargets } from "../../src/application/nutritionTargetQueries";
import { nutritionTargetsInputSchema, parseNutritionTargets } from "../../src/persistence/nutritionTargetValidation";
import { correctMeasurement, logMeasurement, voidMeasurement } from "../../src/application/measurementCommands";
import { getLatestMeasurements, getMeasurements } from "../../src/application/measurementQueries";
import { findActiveLogVoid, undoLogVoid } from "../../src/application/logVoidCommands";
import { measurementInputSchema } from "../../src/persistence/bodyRecordValidation";
import { MEASUREMENT_SITES, PRIMARY_MEASUREMENT_SITE } from "../../src/domain/body/types";
import { applyAnyRestore, previewAnyRestore } from "../../src/persistence/restore";

/**
 * GRAYSON-BODY-DATA-001 L17d (PROTECTED): his height once, on the nutrition-targets row, and a NECK tape site. Both
 * are additive: older rows, events and backups stay valid, and a backup with them restores both. Nothing reads them
 * yet (L17e adds the readings).
 */
const NOW = new Date("2026-12-12T18:00:00.000Z");
beforeEach(async () => { await db.open(); });
afterEach(async () => { await db.delete(); });

describe("height on the targets row", () => {
  it("is unset by default, saves with one decimal, keeps other targets, and clears with null", async () => {
    expect((await getNutritionTargets()).heightInches).toBeUndefined();
    await updateNutritionTargets({ calorieTargetKcal: 2200, waterTargetOz: 100 });
    await updateNutritionTargets({ heightInches: 70.5 });
    expect(await getNutritionTargets()).toMatchObject({ calorieTargetKcal: 2200, waterTargetOz: 100, heightInches: 70.5 });
    // Another target's save carries height through.
    await updateNutritionTargets({ goalWeightLbs: 168 });
    expect((await getNutritionTargets()).heightInches).toBe(70.5);
    await updateNutritionTargets({ heightInches: null });
    const after = await getNutritionTargets();
    expect(after.heightInches).toBeUndefined();
    expect(after).toMatchObject({ calorieTargetKcal: 2200, waterTargetOz: 100, goalWeightLbs: 168 });
  });

  it("accepts 48 to 96 in steps of a tenth and refuses the rest", async () => {
    for (const ok of [48, 96, 70, 70.1, 69.9, 71.3]) expect(nutritionTargetsInputSchema.safeParse({ heightInches: ok }).success).toBe(true);
    for (const bad of [47.9, 96.1, 0, -70, 70.55, 70.123]) {
      expect(nutritionTargetsInputSchema.safeParse({ heightInches: bad }).success).toBe(false);
      await expect(updateNutritionTargets({ heightInches: bad })).rejects.toThrow();
    }
    expect((await getNutritionTargets()).heightInches).toBeUndefined();
  });

  it("a stored row with a bad height fails the read check, so the defaults show rather than a wrong number", () => {
    const row = { id: "current", proteinMultiplierGPerLb: 1, createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z" };
    expect(parseNutritionTargets({ ...row, heightInches: 70 })!.heightInches).toBe(70);
    expect(parseNutritionTargets({ ...row, heightInches: 200 })).toBeNull();
    // Older rows without it stay valid.
    expect(parseNutritionTargets(row)).toMatchObject({ proteinMultiplierGPerLb: 1 });
    expect(parseNutritionTargets(row)!.heightInches).toBeUndefined();
  });

  it("UNDO puts the row back exactly as it was, with or without an earlier height", async () => {
    await updateNutritionTargets({ calorieTargetKcal: 2100 });
    const first = await saveNutritionTargets({ heightInches: 71 });
    expect((await getNutritionTargets()).heightInches).toBe(71);
    expect(await first.undo()).toBe(true);
    expect((await getNutritionTargets()).heightInches).toBeUndefined();
    expect((await getNutritionTargets()).calorieTargetKcal).toBe(2100);

    await saveNutritionTargets({ heightInches: 71 });
    const second = await saveNutritionTargets({ heightInches: 70.5 });
    expect(await second.undo()).toBe(true);
    expect((await getNutritionTargets()).heightInches).toBe(71);
  });
});

describe("the NECK tape site", () => {
  it("is a site, optional, and waist stays first", () => {
    expect(MEASUREMENT_SITES).toContain("NECK");
    expect(MEASUREMENT_SITES[0]).toBe("WAIST");
    expect(PRIMARY_MEASUREMENT_SITE).toBe("WAIST");
    expect(measurementInputSchema.safeParse({ site: "NECK", inches: 16.5, measuredOn: "2026-12-10" }).success).toBe(true);
    expect(measurementInputSchema.safeParse({ site: "THROAT", inches: 16.5, measuredOn: "2026-12-10" }).success).toBe(false);
  });

  it("logs on a past date, corrects through the chain keeping the original, and stays separate from waist", async () => {
    await logMeasurement({ site: "WAIST", inches: 40, measuredOn: "2026-12-10" }, NOW);
    const neckId = await logMeasurement({ site: "NECK", inches: 16.5, measuredOn: "2026-12-10" }, NOW);
    let [neck] = await getMeasurements("NECK");
    expect(neck).toMatchObject({ site: "NECK", inches: 16.5, measuredOn: "2026-12-10", correctionCount: 0 });
    expect((await getMeasurements("WAIST"))).toHaveLength(1);

    await correctMeasurement(neckId, { inches: 16.25, measuredOn: "2026-12-09" }, NOW);
    [neck] = await getMeasurements("NECK");
    expect(neck).toMatchObject({ inches: 16.25, measuredOn: "2026-12-09", originalInches: 16.5, originalMeasuredOn: "2026-12-10", correctionCount: 1 });
    // A stale screen can't correct the old link again.
    await expect(correctMeasurement(neckId, { inches: 17 }, NOW)).rejects.toThrow(/STALE_CORRECTION_TARGET/);
    expect((await getLatestMeasurements()).NECK?.inches).toBe(16.25);
  });

  it("refuses a future date like the other sites", async () => {
    await expect(logMeasurement({ site: "NECK", inches: 16, measuredOn: "2026-12-20" }, NOW)).rejects.toThrow();
  });

  it("is removed from every reading and put back with UNDO", async () => {
    const neckId = await logMeasurement({ site: "NECK", inches: 16.5, measuredOn: "2026-12-10" }, NOW);
    await voidMeasurement(neckId);
    expect(await getMeasurements("NECK")).toEqual([]);
    expect((await getLatestMeasurements()).NECK).toBeUndefined();
    const removal = await findActiveLogVoid(neckId);
    expect(removal?.type).toBe("MEASUREMENT_LOG_VOIDED");
    expect(await undoLogVoid(null, removal!.id)).toBe("PUT_BACK");
    expect((await getMeasurements("NECK")).map((m) => m.inches)).toEqual([16.5]);
  });
});

describe("backup round trip", () => {
  async function roundTrip(diverge: () => Promise<unknown>) {
    const blob = await db.export({ prettyJson: true });
    const file = new File([blob], "native-backup.json", { type: "application/json" });
    await diverge();
    await db.import(file, { clearTablesBeforeImport: true });
  }

  it("a backup with height and a neck tape restores both", async () => {
    await updateNutritionTargets({ calorieTargetKcal: 2200, heightInches: 70.5 });
    const neckId = await logMeasurement({ site: "NECK", inches: 16.5, measuredOn: "2026-12-10" }, NOW);
    await correctMeasurement(neckId, { inches: 16.25 }, NOW);
    await roundTrip(async () => {
      await updateNutritionTargets({ heightInches: null });
      await voidMeasurement(neckId);
    });
    expect(await getNutritionTargets()).toMatchObject({ calorieTargetKcal: 2200, heightInches: 70.5 });
    expect((await getMeasurements("NECK")).map((m) => [m.inches, m.originalInches, m.correctionCount])).toEqual([[16.25, 16.5, 1]]);
  });

  it("the app's own preview and replace-only restore carry both", async () => {
    await updateNutritionTargets({ heightInches: 69.5 });
    await logMeasurement({ site: "NECK", inches: 15.75, measuredOn: "2026-12-11" }, NOW);
    const backup = new File([await db.export()], "synthetic-l17d.json", { type: "application/json" });
    await updateNutritionTargets({ heightInches: null });
    await logMeasurement({ site: "NECK", inches: 17, measuredOn: "2026-12-12" }, NOW);
    expect((await previewAnyRestore(backup)).format).toBe("NATIVE");
    await applyAnyRestore(backup);
    expect((await getNutritionTargets()).heightInches).toBe(69.5);
    expect((await getMeasurements("NECK")).map((m) => m.inches)).toEqual([15.75]);
  });

  it("an older backup without either restores unchanged", async () => {
    await updateNutritionTargets({ calorieTargetKcal: 2000, waterTargetOz: 90 });
    await logMeasurement({ site: "WAIST", inches: 41, measuredOn: "2026-12-01" }, NOW);
    const before = await db.nutritionTargets.get("current");
    await roundTrip(async () => {
      await updateNutritionTargets({ heightInches: 72 });
      await logMeasurement({ site: "NECK", inches: 17, measuredOn: "2026-12-11" }, NOW);
    });
    expect(await db.nutritionTargets.get("current")).toEqual(before);
    expect((await getNutritionTargets()).heightInches).toBeUndefined();
    expect(await getMeasurements("NECK")).toEqual([]);
    expect((await getMeasurements("WAIST")).map((m) => m.inches)).toEqual([41]);
  });
});
