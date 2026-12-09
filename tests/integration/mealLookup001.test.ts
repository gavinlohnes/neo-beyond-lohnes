import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import "dexie-export-import";
import { startDay } from "../../src/application/commands";
import { correctMealLog, createSavedMeal, logManualMeal, logMeal, updateSavedMeal } from "../../src/application/nutritionCommands";
import { getMealEntries, getSavedMeals } from "../../src/application/nutritionQueries";
import { getDayLogEntries } from "../../src/application/logEntries";
import { lookupFood, resetFoodLookupCache, usualSavedMeal, FOOD_LOOKUP_DEFAULTS } from "../../src/application/foodLookup";
import { resetOffSearchSlots, takeOffSearchSlot, OFF_SEARCHES_PER_MINUTE } from "../../src/application/barcodeLookup";
import { describeFoodLookup, sumLines, switchMatch, withLines, withServings } from "../../src/application/alfred/mealLookupCards";
import { parseTool, resolveProposal, confirmKind, labelKind, noteKind } from "../../src/application/alfred/alfredTools";
import { resolveFix, confirmFix } from "../../src/application/alfred/fixEntries";
import { describeSourceLine, entrySourceLabel } from "../../src/application/mealSourceCopy";
import { getRecordsExport, toCsv } from "../../src/application/recordsExport";
import { voidMealLog } from "../../src/application/nutritionCommands";
import { undoLogVoid } from "../../src/application/logVoidCommands";
import { getFoodDiary } from "../../src/application/foodDiaryQueries";
import type { AlfredProposal, MealLine } from "../../src/application/alfred/alfredActions";
import type { MealLogCorrectedPayload, MealLoggedPayload } from "../../src/domain/common/types";

/**
 * GRAYSON-MEAL-LOOKUP-001 slices B and C (L1, Gavin 2026-11-27 and the 2026-11-29 add-ons): Delta looks a food up
 * before it guesses, BEYOND fills the numbers from the record, every entry keeps its source, "the usual", Open Food
 * Facts' community line, an estimate's assumed lines, and renaming a logged meal. USDA and Open Food Facts aren't
 * reachable from the test network, so their responses are recorded shapes passed through `fetch`.
 */
type Meal = Extract<AlfredProposal, { kind: "log_meal" }>;
const nutrient = (id: number, unit: string, value: number) => ({ nutrientId: id, unitName: unit, value });
const usdaFood = (fdcId: number, description: string, kcal: number, p: number, c: number, f: number) => ({
  fdcId, description, dataType: "Foundation", foodNutrients: [nutrient(1008, "KCAL", kcal), nutrient(1003, "G", p), nutrient(1005, "G", c), nutrient(1004, "G", f)],
});
const EGG = usdaFood(171287, "Egg, whole, cooked, hard-boiled", 155, 12.6, 1.1, 10.6);
const EGG_FRIED = usdaFood(173424, "Egg, whole, cooked, fried", 196, 13.6, 0.8, 14.8);
const OFF_CUP = { code: "0850015717023", product_name: "Power Cup Oatmeal", brands: "Kodiak", serving_size: "1 cup (60 g)",
  nutriments: { "energy-kcal_serving": 230, proteins_serving: 14, carbohydrates_serving: 34, fat_serving: 4 } };

/** A fetch that answers USDA with `usda` and Open Food Facts with `off`, counting each host's calls. */
function databases(usda: unknown[], off: unknown[] = [], fail = false) {
  const calls = { usda: 0, off: 0, bodies: [] as unknown[] };
  const impl = vi.fn(async (url: string, init?: RequestInit) => {
    if (fail) throw new TypeError("Failed to fetch");
    if (url.includes("api.nal.usda.gov")) { calls.usda += 1; calls.bodies.push(JSON.parse(String(init?.body))); return { ok: true, json: async () => ({ foods: usda }) }; }
    calls.off += 1;
    return { ok: true, json: async () => ({ products: off }) };
  }) as unknown as typeof fetch;
  return { impl, calls };
}

beforeEach(async () => {
  await db.delete(); await db.open();
  resetFoodLookupCache(); resetOffSearchSlots();
  try { localStorage.clear(); } catch { /* node */ }
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("food_lookup: the order and the matches", () => {
  it("his saved meals first, then USDA; Open Food Facts only when USDA has no good match", async () => {
    await createSavedMeal({ name: "Egg scramble", calories: 300, proteinG: 20, carbsG: 2, fatG: 22 });
    const { impl, calls } = databases([EGG, EGG_FRIED], [OFF_CUP]);
    const found = await lookupFood("egg", { fetchImpl: impl, online: true });
    expect(found.matches.map((m) => m.source)).toEqual(["saved", "usda", "usda"]);
    expect(found.matches[0]!.name).toBe("Egg scramble");
    expect(found.matches[1]).toMatchObject({ source: "usda", sourceId: "171287", serving: "100 g", calories: 155 });
    expect(calls.off).toBe(0); // USDA named every word: Open Food Facts isn't asked

    resetFoodLookupCache();
    const none = databases([EGG], [OFF_CUP]);
    const cup = await lookupFood("kodiak power cup", { fetchImpl: none.impl, online: true });
    expect(none.calls.off).toBe(1);
    expect(cup.matches[0]).toMatchObject({ source: "off", sourceId: "0850015717023", name: "Power Cup Oatmeal (Kodiak)", serving: "1 cup (60 g)", calories: 230 });
  });

  it("a lookup is cached for the session; the read tool gives Delta source, id and per-serving numbers", async () => {
    const { impl, calls } = databases([EGG, EGG_FRIED]);
    vi.stubGlobal("fetch", impl);
    const text = await describeFoodLookup("egg", "2 large");
    expect(text).toContain("source=usda source_id=171287");
    expect(text).toContain("per 100 g: 155 kcal, 12.6 g protein");
    expect(text).toContain("BEYOND fills the numbers from the record");
    await describeFoodLookup("egg");
    expect(calls.usda).toBe(1);
  });

  it("FOOD LOOKUP's settings: branded foods can be left out, and a step can be turned off", async () => {
    const { impl, calls } = databases([EGG]);
    await lookupFood("egg", { fetchImpl: impl, online: true, settings: { ...FOOD_LOOKUP_DEFAULTS, branded: false } });
    expect((calls.bodies[0] as { dataType: string[] }).dataType).not.toContain("Branded");
    resetFoodLookupCache();
    const off = databases([EGG]);
    const r = await lookupFood("egg", { fetchImpl: off.impl, online: true, settings: { ...FOOD_LOOKUP_DEFAULTS, usda: false, off: false } });
    expect(r.matches).toEqual([]);
    expect(off.calls.usda + off.calls.off).toBe(0);
  });

  it("offline: only his saved meals; a failed lookup falls back to an estimate marked as one", async () => {
    await createSavedMeal({ name: "Protein oats", calories: 400, proteinG: 30, carbsG: 50, fatG: 8 });
    const offline = await lookupFood("protein oats", { fetchImpl: databases([EGG]).impl, online: false });
    expect(offline).toMatchObject({ offline: true });
    expect(offline.matches.map((m) => m.source)).toEqual(["saved"]);

    vi.stubGlobal("fetch", databases([], [], true).impl);
    expect(await describeFoodLookup("fried rice")).toContain('Give your own estimate with log_meal source "estimate"');
    const estimate = await resolveProposal(parseTool("log_meal", { name: "Fried rice", source: "estimate", calories: 600, protein_g: 15, carbs_g: 80, fat_g: 22 })!) as Meal;
    expect(estimate.source).toBe("estimate");
    expect(noteKind(estimate)).toBe("Delta's estimate");
    expect(labelKind(estimate)).toBe("LOG");
  });

  it("Open Food Facts is asked at most 10 times a minute (its published search limit)", () => {
    const t = 1_700_000_000_000;
    for (let n = 0; n < OFF_SEARCHES_PER_MINUTE; n++) expect(takeOffSearchSlot(t + n)).toBe(true);
    expect(takeOffSearchSlot(t + 30_000)).toBe(false);
    expect(takeOffSearchSlot(t + 60_001)).toBe(true);
  });
});

describe("BEYOND fills the numbers, not Delta", () => {
  it("a looked-up proposal is refilled from its record at the amount, whatever numbers it carried", async () => {
    vi.stubGlobal("fetch", databases([EGG, EGG_FRIED]).impl);
    await describeFoodLookup("egg");
    const raw = parseTool("log_meal", { name: "two eggs", source: "usda", source_id: "171287", servings: 1, calories: 9999, protein_g: 999 })!;
    const card = await resolveProposal(raw) as Meal;
    expect(card).toMatchObject({ calories: 155, protein_g: 12.6, carbs_g: 1.1, fat_g: 10.6, source_name: "Egg, whole, cooked, hard-boiled", serving: "100 g" });
    expect(card.others?.map((o) => o.source_id)).toEqual(["173424"]);
    expect(noteKind(card)).toBe("USDA · Egg, whole, cooked, hard-boiled · 100 g");
    // Tap to fix: the amount in place, and another match.
    const two = withServings(card, 2);
    expect(two).toMatchObject({ calories: 310, protein_g: 25.2 });
    expect(noteKind(two)).toBe("USDA · Egg, whole, cooked, hard-boiled · 2 × 100 g");
    const fried = switchMatch(two, card.others![0]!);
    expect(fried).toMatchObject({ source_id: "173424", calories: 392, protein_g: 27.2 });
    expect(fried.others?.map((o) => o.source_id)).toEqual(["171287"]);
  });

  it("a match food_lookup never found is refused; LOG writes the record's numbers with its source", async () => {
    const refused = await resolveProposal(parseTool("log_meal", { name: "mystery", source: "usda", source_id: "1" })!);
    expect(typeof refused).toBe("string");
    vi.stubGlobal("fetch", databases([EGG]).impl);
    await describeFoodLookup("egg");
    const day = await startDay();
    const card = withServings(await resolveProposal(parseTool("log_meal", { name: "Eggs", source: "usda", source_id: "171287", amount_guessed: true })!) as Meal, 1.5);
    await confirmKind({ ...card, calories: 1 });
    const [entry] = await getMealEntries(day.id);
    expect(entry).toMatchObject({ name: "Eggs", source: "usda", sourceId: "171287", effectiveCalories: 233, effectiveProteinG: 18.9 });
  });
});

describe("Delta's estimate shows what it assumed (add-on, default 10)", () => {
  it("lists each food with its amount and a cooking-fat line; removing a line lowers the totals before LOG", async () => {
    const items = [
      { name: "Cooked rice", amount: "1.5 cups", calories: 300, protein_g: 6, carbs_g: 66, fat_g: 0.6, assumed: true },
      { name: "Egg", amount: "1 large", calories: 78, protein_g: 6.3, carbs_g: 0.6, fat_g: 5.3, assumed: true },
      { name: "Cooking oil", amount: "1 tbsp", calories: 120, protein_g: 0, carbs_g: 0, fat_g: 14, cooking_fat: true },
    ];
    const card = await resolveProposal(parseTool("log_meal", { name: "Fried rice", source: "estimate", items })!) as Meal;
    expect(card.items).toHaveLength(3);
    expect(card).toMatchObject({ calories: 498, fat_g: 19.9 });
    const noOil = withLines(card, card.items!.filter((l: MealLine) => !l.cooking_fat));
    expect(noOil).toMatchObject({ calories: 378, fat_g: 5.9 });
    expect(sumLines(noOil.items!)).toMatchObject({ calories: 378 });
    const day = await startDay();
    await confirmKind(noOil);
    expect((await getMealEntries(day.id))[0]).toMatchObject({ source: "estimate", effectiveCalories: 378, effectiveFatG: 5.9 });
  });
});

describe("every entry keeps its source (slice C)", () => {
  it("in FUEL, HISTORY's entry and the CSV; a kept food logs with its source until he changes its numbers", async () => {
    const day = await startDay();
    const kept = await createSavedMeal({ name: "Oats", calories: 379, proteinG: 13, carbsG: 68, fatG: 6.5, source: "usda", sourceId: "173904" });
    await logMeal(day.id, kept.id);
    await logManualMeal(day.id, { name: "Bar", calories: 200, proteinG: 20, carbsG: 20, fatG: 7, source: "off", sourceId: "0012345678905" });
    await updateSavedMeal(kept.id, { calories: 350 });
    await logMeal(day.id, kept.id);
    const entries = await getMealEntries(day.id);
    expect(entries.map((e) => [e.name, e.source, e.sourceId])).toEqual([["Oats", "usda", "173904"], ["Bar", "off", "0012345678905"], ["Oats", "saved", undefined]]);
    expect((await getFoodDiary(day.id)).entries.map((e) => e.source)).toEqual(["usda", "off", "saved"]);
    expect(entrySourceLabel("usda")).toBe("from USDA");
    const csv = toCsv((await getRecordsExport("meals")).header, (await getRecordsExport("meals")).rows).split("\r\n");
    expect(csv[0]).toMatch(/,source,numbers_from,record_id,edited$/);
    expect(csv[2]).toMatch(/,you,off,0012345678905,$/);
  });

  it("Open Food Facts results say they're community data", () => {
    expect(describeSourceLine("off", { recordName: "Power Cup Oatmeal (Kodiak)", amount: "1 cup (60 g)" }))
      .toBe("Open Food Facts · Power Cup Oatmeal (Kodiak) · 1 cup (60 g) · entered by other users · check the label");
    expect(describeSourceLine("saved", { usual: true })).toBe("Your usual");
    expect(describeSourceLine("usda", { recordName: "Egg", amount: "100 g", amountGuessed: true })).toBe("USDA · Egg · 100 g · amount guessed");
  });

  it("a correction keeps the source, marks it edited, and survives a backup round trip; old records read as not recorded", async () => {
    const day = await startDay();
    await logManualMeal(day.id, { name: "Bar", calories: 200, proteinG: 20, carbsG: 20, fatG: 7, source: "off", sourceId: "0012345678905" });
    const [logged] = await getMealEntries(day.id);
    await correctMealLog(day.id, logged!.headEventId, { calories: 190, proteinG: 20, carbsG: 20, fatG: 7 });
    // An old MEAL_LOGGED without a source, from before this build.
    const now = new Date().toISOString();
    await db.events.add({ id: "old-meal", beyondDayId: day.id, type: "MEAL_LOGGED", occurredAt: now, recordedAt: now, actor: "USER", correlationId: "old", seq: 999,
      payload: { commandId: "old", savedMealId: null, name: "Old soup", calories: 150, proteinG: 8, carbsG: 20, fatG: 4 } satisfies MealLoggedPayload } as never);
    const blob = await db.export({ prettyJson: true });
    await db.import(new File([blob], "native-backup.json", { type: "application/json" }), { clearTablesBeforeImport: true });
    const entries = await getMealEntries(day.id);
    expect(entries.find((e) => e.name === "Bar")).toMatchObject({ source: "off", sourceId: "0012345678905", correctionCount: 1, effectiveCalories: 190 });
    const old = entries.find((e) => e.name === "Old soup")!;
    expect(old).not.toHaveProperty("source");
    expect(entrySourceLabel(old.source)).toBeNull();
  });
});

describe("rename a logged meal (add-on, default 12)", () => {
  it("through the fix sheet's path and fix_entry; source, saved-meal link and the saved meal's own name stay", async () => {
    const day = await startDay();
    const meal = await createSavedMeal({ name: "Chicken bowl", calories: 600, proteinG: 45, carbsG: 60, fatG: 18 });
    await logMeal(day.id, meal.id);
    const entry = (await getDayLogEntries(day.id))[0]!;
    // fix_entry, as Delta proposes it: BEYOND fills the card from the record and confirms through correctLogEntry.
    const card = await resolveFix({ kind: "fix_entry", action: "correct", entry_id: entry.rootEventId, values: { name: "Chicken bowl, extra rice" } });
    expect(typeof card).not.toBe("string");
    await confirmFix(card as Exclude<typeof card, string>);
    const [renamed] = await getMealEntries(day.id);
    expect(renamed).toMatchObject({ name: "Chicken bowl, extra rice", originalName: "Chicken bowl", source: "saved", savedMealId: meal.id, effectiveCalories: 600, correctionCount: 1 });
    expect((await getSavedMeals())[0]!.name).toBe("Chicken bowl");
    const csv = toCsv((await getRecordsExport("meals")).header, (await getRecordsExport("meals")).rows).split("\r\n");
    expect(csv[1]).toContain("Chicken bowl, extra rice");
    expect(csv[1]).toMatch(/,you,saved,,yes$/);
    // A later correction without a name keeps the earlier one (old corrections and backups read as before).
    await correctMealLog(day.id, renamed!.headEventId, { calories: 650, proteinG: 45, carbsG: 60, fatG: 18 });
    const [again] = await getMealEntries(day.id);
    expect(again).toMatchObject({ name: "Chicken bowl, extra rice", effectiveCalories: 650, correctionCount: 2 });
    // In write order (seq): the type index returns events by their random id, not by when they were written.
    const corrections = (await db.events.where("type").equals("MEAL_LOG_CORRECTED").toArray()).sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0)).map((e) => e.payload as MealLogCorrectedPayload);
    expect(corrections.map((c) => c.name)).toEqual(["Chicken bowl, extra rice", undefined]);
  });

  it("a rename alone is a correction; the same name is a no-op", async () => {
    const day = await startDay();
    await logManualMeal(day.id, { name: "Toast", calories: 150, proteinG: 5, carbsG: 25, fatG: 3 });
    const [e] = await getMealEntries(day.id);
    await expect(correctMealLog(day.id, e!.headEventId, { calories: 150, proteinG: 5, carbsG: 25, fatG: 3, name: "Toast" })).rejects.toThrow(/NO_OP_CORRECTION/);
    await correctMealLog(day.id, e!.headEventId, { calories: 150, proteinG: 5, carbsG: 25, fatG: 3, name: "Sourdough toast" });
    expect((await getMealEntries(day.id))[0]!.name).toBe("Sourdough toast");
  });
});

describe('"the usual" (default 8)', () => {
  it("picks the saved meal he logs most at this time of day in the window, and names it", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const at = (day: number, h: number) => new Date(2026, 10, day, h, 0);
    vi.setSystemTime(at(1, 8));
    const day = await startDay();
    const oats = await createSavedMeal({ name: "Oats", calories: 400, proteinG: 25, carbsG: 60, fatG: 8 });
    const eggs = await createSavedMeal({ name: "Eggs and toast", calories: 450, proteinG: 28, carbsG: 30, fatG: 22 });
    const steak = await createSavedMeal({ name: "Steak", calories: 800, proteinG: 60, carbsG: 0, fatG: 50 });
    for (const [d, h, id] of [[2, 8, eggs.id], [3, 7, oats.id], [4, 9, oats.id], [5, 19, steak.id], [6, 19, steak.id], [7, 20, steak.id]] as const) {
      vi.setSystemTime(at(d, h)); await logMeal(day.id, id);
    }
    expect((await usualSavedMeal(at(10, 8), 30))?.name).toBe("Oats");
    expect((await usualSavedMeal(at(10, 19), 30))?.name).toBe("Steak");
    expect(await usualSavedMeal(at(30, 8), 14)).toBeNull();
    vi.setSystemTime(at(10, 8));
    const found = await lookupFood("my usual breakfast", { online: false });
    expect(found.matches[0]).toMatchObject({ source: "saved", name: "Oats", usual: true });
  });
});

describe("#828 review follow-ups", () => {
  it("a meal he typed into the free helper (no Delta, no lookup) is never called Delta's estimate", async () => {
    const day = await startDay();
    // The free helper's typed-numbers card carries no source.
    await confirmKind({ kind: "log_meal", name: "burrito", calories: 500, protein_g: 30 } as Meal);
    const [entry] = await getMealEntries(day.id);
    expect(entry).toMatchObject({ name: "burrito", effectiveCalories: 500 });
    expect(entry!.source).toBeUndefined();
    const logged = (await db.events.where("type").equals("MEAL_LOGGED").toArray()).map((e) => e.payload as MealLoggedPayload);
    expect(logged[0]!.source).toBeUndefined();
    expect(entrySourceLabel(entry!.source) ?? "").not.toMatch(/estimate/i);
  });

  it("\"the usual\" counts a meal again once its removal is put back", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const at = (d: number, h: number) => new Date(2026, 10, d, h, 0);
    vi.setSystemTime(at(1, 8));
    const day = await startDay();
    const oats = await createSavedMeal({ name: "Oats", calories: 400, proteinG: 25, carbsG: 60, fatG: 8 });
    const eggs = await createSavedMeal({ name: "Eggs", calories: 450, proteinG: 28, carbsG: 30, fatG: 22 });
    vi.setSystemTime(at(2, 8)); const first = await logMeal(day.id, oats.id);
    vi.setSystemTime(at(3, 8)); await logMeal(day.id, oats.id);
    vi.setSystemTime(at(4, 8)); await logMeal(day.id, eggs.id);
    expect((await usualSavedMeal(at(10, 8), 30))?.name).toBe("Oats"); // 2 to 1
    await voidMealLog(day.id, first.eventId);
    expect((await usualSavedMeal(at(10, 8), 30))?.name).toBe("Eggs"); // 1 to 1: the most recent wins
    const removal = (await db.events.where("type").equals("MEAL_LOG_VOIDED").toArray())[0]!;
    await undoLogVoid(day.id, removal.id);
    expect((await usualSavedMeal(at(10, 8), 30))?.name).toBe("Oats"); // put back: 2 to 1 again
  });

  it("a failed or empty lookup isn't kept for the session: the next ask tries again", async () => {
    const failing = databases([], [], true);
    const first = await lookupFood("protein oats", { fetchImpl: failing.impl, online: true });
    expect(first.matches.filter((m) => m.source !== "saved")).toEqual([]);
    const working = databases([EGG]);
    await lookupFood("protein oats", { fetchImpl: working.impl, online: true });
    expect(working.calls.usda).toBe(1);
  });
});
