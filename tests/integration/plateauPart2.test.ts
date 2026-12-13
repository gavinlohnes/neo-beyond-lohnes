import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { logBodyweight, setWorkContext, startDay } from "../../src/application/commands";
import { logManualMeal } from "../../src/application/nutritionCommands";
import { getNutritionTargets } from "../../src/application/nutritionTargetQueries";
import { saveNutritionTargets } from "../../src/application/nutritionTargetCommands";
import { getWeeklySummary } from "../../src/application/weeklyQueries";
import { setWeighInExcluded } from "../../src/application/weighInExclusion";
import { lastFinishedWeek, reviewContext } from "../../src/application/alfred/alfredReview";
import { applyRestore, exportNativeBackup } from "../../src/persistence/backup";
import { DEFAULT_PLATEAU, plateauFact } from "../../src/engine/plateau";
import { saveRoughWeek } from "../../src/application/roughWeekCommands";
import { defaultRoughWeek } from "../../src/domain/workout/roughWeek";

/**
 * GRAYSON-PLATEAU-001 L6b (Part 2) through the real queries: a month of full logging with the trend barely moving is a
 * stall, and THIS WEEK, the settings and Delta's weekly review all read the same check. Synthetic data only.
 */
const clock = (day: number, hour = 19) => { const at = new Date(2026, 11, day, hour); vi.setSystemTime(at); return at; };
beforeEach(() => vi.useFakeTimers({ toFake: ["Date"] }));
afterEach(() => vi.useRealTimers());

const L6A = { strengthGuardrailOn: true, fallingSessions: 2, slowByPoints: 0.25, minimumPacePercent: 0.5 };

/** Dec 1–30: one lived day each, 2,100 kcal and plenty of protein, a weigh-in a day easing down 0.1 lb a week. */
async function seedFlatMonth({ protein = 260, work = false, pace = 0.75 as number | null }: { protein?: number; work?: boolean; pace?: number | null } = {}) {
  const weighIns: string[] = [];
  for (let n = 1; n <= 30; n++) {
    clock(n); const day = await startDay();
    if (work && n % 7 < 4) await setWorkContext(day.id, "WORK", "MANUAL");
    await logManualMeal(day.id, { name: "Dinner", calories: 2100, carbsG: 220, proteinG: protein, fatG: 60 });
    clock(n, 20); weighIns.push(await logBodyweight(day.id, Math.round((200 - n * 0.015 + (n % 2 ? 0.2 : -0.2)) * 100) / 100));
  }
  await saveNutritionTargets({ calorieTargetKcal: 2100, goalWeightLbs: 180, ...(pace !== null ? { weightChangeTargetPercentPerWeek: pace } : {}) });
  return weighIns;
}

describe("GRAYSON-PLATEAU-001 L6b", () => {
  it("three full weeks under half the pace are a stall, and the fix is the calorie update", async () => {
    await seedFlatMonth();
    const summary = await getWeeklySummary(clock(31));
    expect(summary.plateau.state).toMatchObject({ kind: "STALL", weeksUnder: 3 });
    expect(summary.calorieProposal).toMatchObject({ kind: "PROPOSAL", currentKcal: 2100, stepCapKcal: 150 });
    expect(summary.plateau.fix).toEqual({ kind: "CALORIES" });
  });

  it("a rough week never counts as a stalled week (COMEBACK-001 section 8)", async () => {
    await seedFlatMonth();
    clock(12); await saveRoughWeek(defaultRoughWeek("sick", "SICK", "2026-12-12"));
    expect((await getWeeklySummary(clock(31))).plateau.state).toMatchObject({ kind: "WATCHING", weeksUnder: 2, weeksLeft: 1 });
    clock(27); await saveRoughWeek(defaultRoughWeek("slammed", "SLAMMED", "2026-12-27"));
    const summary = await getWeeklySummary(clock(31));
    expect(summary.plateau.state.kind).toBe("ROUGH");
    expect(summary.plateau.fix).toEqual({ kind: "NONE" });
  });

  it("more than one weigh-in marked doesn't count this week opens the data fix first", async () => {
    const ids = await seedFlatMonth();
    await setWeighInExcluded(ids[27]!, true);
    await setWeighInExcluded(ids[28]!, true);
    expect((await getWeeklySummary(clock(31))).plateau.fix).toEqual({ kind: "DATA", shortLogging: false, excludedWeighIns: 2 });
  });

  it("protein under 90% of target comes before a cut", async () => {
    await seedFlatMonth({ protein: 60 });
    const summary = await getWeeklySummary(clock(31));
    expect(summary.plateau.state.kind).toBe("STALL");
    expect(summary.plateau.fix).toMatchObject({ kind: "PROTEIN", avgGrams: 60 });
  });

  it("the calorie step cap is his setting, and the fix order and every value survive a backup", async () => {
    await seedFlatMonth();
    expect((await getNutritionTargets()).plateau).toBeUndefined();
    const plateau = { ...L6A, stallWeeks: 4, stepCapKcal: 100, fixOrder: "SLEEP_STEPS_FIRST" as const, sleepFloorHours: 7 };
    await expect(saveNutritionTargets({ plateau: { ...plateau, stallWeeks: 6 } })).rejects.toThrow();
    await expect(saveNutritionTargets({ plateau: { ...plateau, stepCapKcal: 120 } })).rejects.toThrow();
    await expect(saveNutritionTargets({ plateau: { ...plateau, underShare: 0.4 } })).rejects.toThrow();
    await saveNutritionTargets({ plateau });
    const summary = await getWeeklySummary(clock(31));
    expect(summary.calorieProposal).toMatchObject({ kind: "PROPOSAL", kcal: 2000, stepCapKcal: 100 });
    expect(summary.plateau.settings).toMatchObject({ ...plateau, underShare: DEFAULT_PLATEAU.underShare });
    const backup = new File([await exportNativeBackup(false)], "beyond.json");
    await saveNutritionTargets({ plateau: L6A });
    await applyRestore(backup);
    expect((await getNutritionTargets()).plateau).toEqual(plateau);
  });

  it("with no pace and an aim to lose, the first fix is setting one, in place of the proposal's wait", async () => {
    await seedFlatMonth({ pace: null });
    const summary = await getWeeklySummary(clock(31));
    expect(summary.calorieProposal).toEqual({ kind: "WAITING", reason: "NO_RATE" });
    expect(summary.plateau).toMatchObject({ state: { kind: "NO_PACE" }, fix: { kind: "SET_PACE", pacePercent: 0.75 } });
    // A goal above his weight is not an aim to lose: no pace is suggested.
    await saveNutritionTargets({ goalWeightLbs: 220 });
    expect((await getWeeklySummary(clock(31))).plateau.fix).toEqual({ kind: "NONE" });
  });

  it("work nights lower the target change by the shift allowance", async () => {
    await seedFlatMonth({ work: true });
    const summary = await getWeeklySummary(clock(31));
    const off = (await (async () => { await saveNutritionTargets({ plateau: { ...L6A, shiftAllowancePercent: 0 } }); return getWeeklySummary(clock(31)); })()).plateau.state;
    if (summary.plateau.state.kind === "STALL" && off.kind === "STALL") expect(summary.plateau.state.week.targetLbs).toBeLessThan(off.week.targetLbs);
    else throw new Error(`expected stalls, got ${summary.plateau.state.kind} and ${off.kind}`);
  });

  it("Delta's weekly review reads the same state and fix as one fact line", async () => {
    await seedFlatMonth();
    const now = clock(31);
    const context = await reviewContext(lastFinishedWeek(now));
    // The same line THIS WEEK's check builds, as of Monday 16:30 after that week.
    const sunday = new Date(`${lastFinishedWeek(now).end}T12:00:00`);
    const monday = new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + 1, 16, 30);
    const asOf = await getWeeklySummary(monday);
    expect(context).toContain(plateauFact(asOf.plateau.state, asOf.plateau.fix, asOf.plateau.settings));
    expect(context).toContain("PLATEAU CHECK (the Weekly check-in's THIS WEEK, same rule)");
    expect(context).toMatch(/never suggest a different fix, a bigger cut, a fast or a maintenance week/);
  });
});
