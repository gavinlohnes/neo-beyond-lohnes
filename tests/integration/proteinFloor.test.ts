import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { logBodyweight, logEvent, logProtein, newId, startDay, updateSchedulePattern } from "../../src/application/commands";
import {
  getEatingWindowSettings, getEatingWindowView, markEatingWindow, saveEatingWindowSettings, voidEatingWindowEvent, widenToday,
} from "../../src/application/eatingWindow";
import { getProteinDays, getProteinFloor, usualProteinRate } from "../../src/application/proteinFloor";
import { createSavedMeal } from "../../src/application/nutritionCommands";
import { updateNutritionTargets } from "../../src/application/nutritionTargetCommands";
import { getFitsNow } from "../../src/application/fitsNowQueries";
import { setKeyMomentAlerts } from "../../src/application/keyMomentAlerts";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import type { EatingWindowSettings } from "../../src/domain/common/types";

/**
 * GRAYSON-DAILY-CHECKS-001 L16e against real records. Sat Nov 14 2026 is a Week A work night; its window opens 14:00
 * on Nov 15 for 10 hours. Lived days 16:30 to 16:30. Run under TZ=UTC and TZ=America/Chicago. Invented numbers.
 */
const { id: _id, createdAt: _c, updatedAt: _u, ...ROTATION } = DEFAULT_SCHEDULE_PATTERN;
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
const on: Omit<EatingWindowSettings, "setAt"> = {
  enabled: true, eatingHours: 10, opensAt: { WORK: "14:00", RECOVERY: "14:00", OFF: "14:00" }, safetyCheckedAt: at(1, 15).toISOString(),
};

beforeEach(async () => {
  await db.open(); localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(1, 12));
  await updateSchedulePattern(ROTATION);
  await saveEatingWindowSettings(on, at(1, 12));
});
afterEach(async () => { vi.useRealTimers(); await db.delete(); });

/** `n` finished lived days before Nov 14, each with `proteinG` logged, then Nov 14 started with a weigh-in (target 200 g). */
async function history(n: number, proteinG: number) {
  for (let i = n; i >= 1; i--) {
    vi.setSystemTime(at(14 - i, 17));
    const day = await startDay(at(14 - i, 16, 30).toISOString());
    if (proteinG > 0) await logProtein(day.id, proteinG);
  }
  vi.setSystemTime(at(14, 17));
  const today = await startDay(at(14, 16, 30).toISOString());
  await logBodyweight(today.id, 200);
  await updateNutritionTargets({ proteinMultiplierGPerLb: 1 });
  return today;
}

describe("L16e · his own usual, from real days", () => {
  it("0, 6 and 28 days of data", async () => {
    await history(28, 60);
    const settings = (await getEatingWindowSettings())!;
    const all = await getProteinDays(settings, at(15, 13));
    expect(all).toHaveLength(28);
    expect(usualProteinRate(all)).toEqual({ gPerHour: 6, days: 28, own: true });
    expect(usualProteinRate(all.slice(0, 6))).toMatchObject({ gPerHour: 50, own: false });
    expect(usualProteinRate([])).toMatchObject({ gPerHour: 50, own: false });
  });

  it("a day's own MOVE TODAY / WIDEN length counts, and skipped days don't", async () => {
    await history(8, 60);
    const past = (await db.beyondDays.orderBy("startedAt").toArray()).slice(0, 8);
    const widened = newId(), skipped = newId();
    await logEvent(past[0]!.id, "EATING_WINDOW_DAY_ADJUSTED", { commandId: widened, opensAt: "14:00", eatingHours: 6 }, "USER", widened);
    await logEvent(past[1]!.id, "EATING_WINDOW_DAY_SKIPPED", { commandId: skipped }, "USER", skipped);
    const days = await getProteinDays((await getEatingWindowSettings())!, at(15, 13));
    expect(days).toHaveLength(7);
    expect(days.filter((d) => d.hours === 6)).toEqual([{ proteinG: 60, hours: 6 }]);
    expect(usualProteinRate(days).gPerHour).toBe(6); // median of 10 and six 6s
  });
});

describe("L16e · TODAY's lead-in and the floor rule", () => {
  it("nothing more than an hour before opening; in the hour: the protein to go; short of his usual: the facts and WIDEN offers", async () => {
    await history(10, 60); // his usual: 6 g an hour; target 200 g
    expect(await getProteinFloor(at(15, 12, 59))).toBeNull();
    const floor = (await getProteinFloor(at(15, 13, 10)))!;
    expect(floor).toMatchObject({ phase: "BEFORE", opensLine: "Window opens at 14:00.", leadIn: 60 });
    expect(floor.short).toEqual({ line: "200 g protein left and 10 hours of window.", widen: [{ extra: 1, hours: 11 }, { extra: 2, hours: 12 }] });
  });

  it("enough room at his usual: no floor line, and the opening line says the protein to go", async () => {
    await history(0, 0); // 50 g an hour (fewer than 7 days): 500 g fits in 10 hours
    expect(await getProteinFloor(at(15, 13, 10))).toMatchObject({ short: null, opensLine: "Window opens at 14:00. 200 g protein to go." });
  });

  it("met: nothing to say", async () => {
    const today = await history(10, 60);
    await logProtein(today.id, 250);
    expect(await getProteinFloor(at(15, 13, 10))).toBeNull();
  });

  it("open: the hours left, no lead-in line", async () => {
    const today = await history(10, 60);
    await logProtein(today.id, 100);
    expect(await getProteinFloor(at(15, 22))).toMatchObject({ phase: "OPEN", opensLine: null, short: { line: "100 g protein left and 2 hours of window." } });
  });
});

describe("L16e · WIDEN TODAY writes today only", () => {
  it("before opening: earlier and longer, the plan untouched, the next day on the plan, UNDO puts today back", async () => {
    await history(10, 60);
    vi.setSystemTime(at(15, 11));
    const id = await widenToday(2, at(15, 11));
    const v = (await getEatingWindowView(at(15, 11)))!;
    expect(v.plan).toMatchObject({ opensAt: "12:00", hours: 12, source: "MOVED", adjustmentIds: [id] });
    expect(v.state).toMatchObject({ kind: "PLANNED", opensAt: "12:00", closesAt: "00:00" });
    expect((await getEatingWindowSettings())!).toMatchObject({ opensAt: { WORK: "14:00" }, eatingHours: 10 });
    await voidEatingWindowEvent(id);
    expect((await getEatingWindowView(at(15, 11)))!.plan).toMatchObject({ opensAt: "14:00", hours: 10, source: "PLAN" });
    vi.setSystemTime(at(15, 17));
    await widenToday(1, at(15, 13, 30));
    await startDay(at(15, 16, 30).toISOString());
    expect((await getEatingWindowView(at(15, 17)))!.plan).toMatchObject({ opensAt: "14:00", hours: 10, source: "PLAN" });
  });

  it("once open: only longer", async () => {
    await history(10, 60);
    vi.setSystemTime(at(15, 15));
    await markEatingWindow("OPENED", at(15, 14, 30).toISOString(), at(15, 15));
    await widenToday(1, at(15, 15));
    const v = (await getEatingWindowView(at(15, 15)))!;
    expect(v.plan).toMatchObject({ opensAt: "14:00", hours: 11 });
    expect(v.state).toMatchObject({ kind: "OPEN", closesAt: "01:30" });
  });

  it("never past 16 hours", async () => {
    await saveEatingWindowSettings({ ...on, eatingHours: 15 }, at(1, 12));
    await history(1, 60);
    vi.setSystemTime(at(15, 11));
    await expect(widenToday(2, at(15, 11))).rejects.toThrow(/WIDEN_TOO_LONG/);
    await expect(widenToday(1, at(15, 11))).resolves.toEqual(expect.any(String));
  });
});

describe("L16e · FITS-NOW in the lead-in", () => {
  it("a fast hides the meals until the lead-in, then shows them; PROTEIN FIRST sorts by protein", async () => {
    await history(10, 60);
    await updateNutritionTargets({ calorieTargetKcal: 2400 });
    await createSavedMeal({ name: "Rice bowl", calories: 600, proteinG: 20, carbsG: 90, fatG: 10 });
    await createSavedMeal({ name: "Steak plate", calories: 700, proteinG: 60, carbsG: 20, fatG: 30 });
    await createSavedMeal({ name: "Shake", calories: 300, proteinG: 45, carbsG: 10, fatG: 5 });
    await createSavedMeal({ name: "Toast", calories: 250, proteinG: 8, carbsG: 40, fatG: 6 });
    vi.setSystemTime(at(14, 23));
    await markEatingWindow("CLOSED", at(14, 23).toISOString(), at(14, 23));
    await setKeyMomentAlerts({ off: [], quietFrom: null, quietTo: null, windowLeadMinutes: 90 });
    expect(await getFitsNow(at(15, 12))).toBeNull(); // 120 minutes out: still the fast
    const lead = await getFitsNow(at(15, 12, 45)); // inside the 90-minute lead
    expect(lead?.kind).toBe("LIST");
    expect(await getFitsNow(at(15, 12), { beforeOpeningMinutes: 180 })).not.toBeNull(); // TODAY's 3-hour lead-in
    const first = await getFitsNow(at(15, 12, 45), { proteinFirst: true });
    expect(first?.kind === "LIST" && first.rows.map((r) => r.meal.name)).toEqual(["Steak plate", "Shake", "Rice bowl"]);
    expect(first?.kind === "LIST" && first.rows[0]!.leaves).toMatch(/g protein to go$/);
  });
});
