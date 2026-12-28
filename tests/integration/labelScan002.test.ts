import Dexie from "dexie";
import { beforeEach, describe, expect, it } from "vitest";
import "dexie-export-import";
import { db } from "../../src/persistence/db";
import { startDay } from "../../src/application/commands";
import { createSavedMeal, logManualMeal, logMeal, undoSavedMealEdit, updateSavedMeal } from "../../src/application/nutritionCommands";
import { barcodeForms, findSavedMealByBarcode, getSavedMeals } from "../../src/application/nutritionQueries";
import { getRecordsExport, toCsv } from "../../src/application/recordsExport";
import { FOOD_LOOKUP_DEFAULTS, readFoodLookupSettings, resetFoodLookupSettings, writeFoodLookupSettings } from "../../src/application/foodLookup";
import { readLabelAnswer } from "../../src/domain/labelAnswer";
import { parseSavedMeal } from "../../src/persistence/nutritionValidation";
import { applyRestore, exportNativeBackup } from "../../src/persistence/backup";

/**
 * GRAYSON-LABEL-SCAN-001 slice B: the barcode memory. Dexie v34 indexes saved meals' barcode (index only), a scan finds
 * his saved meal before Open Food Facts, the editor adds, changes or removes it, CSV and backups carry it, old backups
 * load, and the FOOD LOOKUP card's two switches. Plus the #975 note: "0,125 g" is not 125.
 */
const OAT = { name: "Oat bar (label)", calories: 190, proteinG: 10, carbsG: 25, fatG: 6, source: "label" as const };

beforeEach(async () => {
  await db.delete(); await db.open();
  try { localStorage.clear(); } catch { /* node */ }
});

describe("Dexie v33 -> v34: the barcode index", () => {
  it("keeps every saved meal as it was, and finds an older Open Food Facts meal by its record id", async () => {
    // A v33 install: every table as this build declares it, less the new barcode index.
    const stores = Object.fromEntries(db.tables.map((t) => [t.name,
      [t.schema.primKey.src, ...t.schema.indexes.map((i) => i.src).filter((src) => !(t.name === "savedMeals" && src === "barcode"))].join(", ")]));
    db.close(); await Dexie.delete("beyond");
    const v33 = new Dexie("beyond");
    v33.version(33).stores(stores);
    await v33.open();
    const mine = { id: "m-own", name: "Chicken rice", calories: 600, proteinG: 45, carbsG: 70, fatG: 12, createdAt: "2026-12-01T12:00:00.000Z" };
    const kept = { id: "m-off", name: "Power Cup", calories: 230, proteinG: 14, carbsG: 34, fatG: 4, source: "off", sourceId: "0850015717023", createdAt: "2026-12-02T12:00:00.000Z" };
    await v33.table("savedMeals").bulkAdd([mine, kept]);
    v33.close();

    await db.open();
    expect(db.verno).toBeGreaterThanOrEqual(34);
    expect(await db.savedMeals.get("m-own")).toEqual(mine);
    expect(await db.savedMeals.get("m-off")).toEqual(kept);
    expect(await db.savedMeals.where("barcode").equals("0850015717023").count()).toBe(0); // no row was touched
    expect((await findSavedMealByBarcode("0850015717023"))?.id).toBe("m-off");
    expect(await findSavedMealByBarcode("0000000000000")).toBeNull();
  });
});

describe("his copy comes first", () => {
  it("a saved meal with a barcode is found offline, his most recent first, never a put-away one", async () => {
    const first = await createSavedMeal({ ...OAT, barcode: "012345678905" });
    expect(first.barcode).toBe("012345678905");
    expect((await findSavedMealByBarcode("0123 4567 8905"))?.id).toBe(first.id);
    expect(await findSavedMealByBarcode("12")).toBeNull();
    await db.savedMeals.update(first.id, { archivedAt: "2026-12-20T00:00:00.000Z" });
    expect(await findSavedMealByBarcode("012345678905")).toBeNull();
  });

  it("review notes: UPC-A and its EAN-13 form are one barcode; a label meal's carried id counts; a USDA id never does", async () => {
    expect(barcodeForms("012345678905")).toEqual(["012345678905", "0012345678905"]);
    expect(barcodeForms("0012345678905")).toEqual(["0012345678905", "012345678905"]);
    expect(barcodeForms("abc")).toEqual([]);
    const upc = await createSavedMeal({ ...OAT, barcode: "012345678905" });
    expect((await findSavedMealByBarcode("0012345678905"))?.id).toBe(upc.id);
    const label = await createSavedMeal({ ...OAT, name: "Saved from a log", sourceId: "96385074" });
    expect((await findSavedMealByBarcode("96385074"))?.id).toBe(label.id);
    await createSavedMeal({ ...OAT, name: "USDA egg", source: "usda", sourceId: "171287" });
    expect(await findSavedMealByBarcode("171287")).toBeNull();
  });

  it("refuses a barcode that isn't 6 to 14 digits", async () => {
    await expect(createSavedMeal({ ...OAT, barcode: "12ab" })).rejects.toThrow();
    expect(parseSavedMeal({ id: "x", ...OAT, barcode: "123", createdAt: "2026-12-01T00:00:00.000Z" })).toBeNull();
  });

  it("NEW MEAL saved after a miss keeps the barcode on the meal, not on the log", async () => {
    const day = await startDay();
    await logManualMeal(day.id, { ...OAT, barcode: "4006381333931" }, true);
    const [meal] = await getSavedMeals();
    expect(meal?.barcode).toBe("4006381333931");
    const logged = await db.events.where("type").equals("MEAL_LOGGED").first();
    expect((logged?.payload as Record<string, unknown>).barcode).toBeUndefined();
  });
});

describe("the editor: add, change, remove", () => {
  it("adds, changes and removes it, and keeps it when only the numbers change", async () => {
    const meal = await createSavedMeal(OAT);
    expect((await updateSavedMeal(meal.id, { barcode: "4006381333931" })).barcode).toBe("4006381333931");
    expect((await updateSavedMeal(meal.id, { barcode: "96385074" })).barcode).toBe("96385074");
    const renumbered = await updateSavedMeal(meal.id, { calories: 200 });
    expect(renumbered.barcode).toBe("96385074");
    expect(renumbered.source).toBeUndefined(); // his own numbers now (default 11), barcode kept
    const removed = await updateSavedMeal(meal.id, { barcode: null });
    expect("barcode" in removed).toBe(false);
    expect(await findSavedMealByBarcode("96385074")).toBeNull();
  });
});

describe("#1024 review note 1: removing an older meal's barcode", () => {
  it("drops a record id that is a barcode, so no scan finds it; a USDA id stays", async () => {
    const off = await createSavedMeal({ ...OAT, name: "Power Cup", source: "off", sourceId: "0850015717023" });
    expect((await findSavedMealByBarcode("0850015717023"))?.id).toBe(off.id);
    const removed = await updateSavedMeal(off.id, { barcode: null });
    expect(removed.source).toBe("off");
    expect("sourceId" in removed).toBe(false);
    expect(await findSavedMealByBarcode("0850015717023")).toBeNull();
    // #1028 review note 3: UNDO of that edit brings the record id back, and a scan finds it again.
    expect(await undoSavedMealEdit(off, removed)).toBe(true);
    expect((await findSavedMealByBarcode("0850015717023"))?.id).toBe(off.id);
    // #1028 review note 1: a digit id on a meal with no source isn't a barcode record; it stays.
    const bare = await createSavedMeal({ name: "No source", calories: 1, proteinG: 1, carbsG: 0, fatG: 0, sourceId: "96385074" });
    expect((await updateSavedMeal(bare.id, { barcode: null })).sourceId).toBe("96385074");
    const usda = await createSavedMeal({ ...OAT, name: "USDA egg", source: "usda", sourceId: "171287" });
    expect((await updateSavedMeal(usda.id, { barcode: null })).sourceId).toBe("171287");
  });
});

describe("CSV and backups carry it", () => {
  it("a log of a label meal with a barcode has it as the record id", async () => {
    const day = await startDay();
    const meal = await createSavedMeal({ ...OAT, barcode: "4006381333931" });
    await logMeal(day.id, meal.id);
    const out = await getRecordsExport("meals");
    const line = toCsv(out.header, out.rows).split("\r\n").find((l) => l.includes("Oat bar"));
    expect(line).toContain("label,4006381333931");
  });

  it("round-trips through a backup, and an older backup without it loads", async () => {
    const meal = await createSavedMeal({ ...OAT, barcode: "4006381333931" });
    const file = new File([await exportNativeBackup(false)], "beyond.json");
    await db.savedMeals.clear();
    await applyRestore(file);
    expect((await db.savedMeals.get(meal.id))?.barcode).toBe("4006381333931");
    expect((await findSavedMealByBarcode("4006381333931"))?.id).toBe(meal.id);

    await db.savedMeals.put({ id: "old", name: "Old meal", calories: 100, proteinG: 5, carbsG: 10, fatG: 2, createdAt: "2026-01-01T00:00:00.000Z" });
    await applyRestore(new File([await exportNativeBackup(false)], "older.json"));
    expect(parseSavedMeal(await db.savedMeals.get("old"))?.name).toBe("Old meal");
  });
});

describe("FOOD LOOKUP card: the barcode switches", () => {
  it("both on by default, saved, and RESET puts them back", () => {
    expect(FOOD_LOOKUP_DEFAULTS.barcodeKeep).toBe(true);
    expect(FOOD_LOOKUP_DEFAULTS.barcodeSavedFirst).toBe(true);
    writeFoodLookupSettings({ ...readFoodLookupSettings(), barcodeKeep: false, barcodeSavedFirst: false });
    expect(readFoodLookupSettings()).toMatchObject({ barcodeKeep: false, barcodeSavedFirst: false });
    expect(resetFoodLookupSettings()).toMatchObject({ barcodeKeep: true, barcodeSavedFirst: true });
  });
});

describe("#975 note: a thousands group never starts with 0", () => {
  it("leaves 0,125 g blank, still reads 1,580 mg and 2,5 g", () => {
    const read = readLabelAnswer({ fatG: "0,125 g", sodiumMg: "1,580 mg", carbsG: "2,5 g" });
    expect(read.fatG).toBeNull();
    expect(read).toMatchObject({ sodiumMg: 1580, carbsG: 2.5 });
  });
});
