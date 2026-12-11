import "dexie-export-import";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startDay } from "../../src/application/commands";
import { answerCheck, getDailyChecks, setUpDailyChecks } from "../../src/application/dailyChecks";
import { getMovedTogether } from "../../src/application/movedTogether";
import { createSavedMeal, logMeal } from "../../src/application/nutritionCommands";
import { logShot, saveShotPlan } from "../../src/application/shotLogCommands";
import { defaultShotPlan } from "../../src/domain/body/shotLog";
import { db } from "../../src/persistence/db";

/**
 * GRAYSON-DAILY-CHECKS-001 (L16i): the moved-together lines read from his own records: Daily checks' answers and the
 * protein he logged on each lived day. 24 lived days in Oct 2026 (16:30 to 16:30), no schedule set. Invented data.
 */
const at = (day: number, hour = 17) => new Date(2026, 9, day, hour);
const ymd = (day: number) => `2026-10-${String(day).padStart(2, "0")}`;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(1));
  await db.open(); await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
});
afterEach(() => vi.useRealTimers());

async function seed(days: number) {
  await setUpDailyChecks();
  const habit = (await getDailyChecks()).rows.find((r) => r.kind === "HABIT")!;
  const big = await createSavedMeal({ name: "Big bowl", calories: 900, proteinG: 70, carbsG: 80, fatG: 25 });
  const small = await createSavedMeal({ name: "Small bowl", calories: 500, proteinG: 30, carbsG: 50, fatG: 15 });
  for (let d = 1; d <= days; d++) {
    vi.setSystemTime(at(d));
    const day = await startDay(at(d).toISOString());
    const done = d % 2 === 0;
    await logMeal(day.id, (done ? big : small).id, 2, at(d, 19).toISOString());
    if (d % 7 !== 3) await answerCheck((habit as { habitId: string }).habitId, done ? "DONE" : "NOT_DONE", day.id);
  }
  return habit;
}

describe("L16i · moved together, from his records", () => {
  it("a check against protein: a line with counts once each side has 8 days, none before; today is left out", async () => {
    const habit = await seed(24);
    vi.setSystemTime(at(24, 18));
    const moved = await getMovedTogether(ymd(1), ymd(24));
    const line = moved.lines.find((l) => l.text.includes("protein"))!;
    expect(line.text).toMatch(new RegExp(`^On \\d+ (work days|days off|days) with ${habit.name}, you ate 80 g more protein than on \\d+ (work days|days off|days) without \\(could be chance\\)\\.$`));
    // Day 24 is today (under way): not counted.
    expect(line.nWith + line.nWithout).toBeLessThanOrEqual(23 - 3);
    expect(moved.shot).toBeNull();

    // Ten days: fewer than 8 a side.
    const short = await getMovedTogether(ymd(1), ymd(10));
    expect(short.lines).toEqual([]);
  });

  it("the shot line: only with the shot log on and 4 shots in range, and only where asked", async () => {
    await seed(24);
    vi.setSystemTime(at(24, 18));
    await saveShotPlan({ ...defaultShotPlan(), on: true });
    for (const d of [2, 8, 14]) await logShot({ takenAt: at(d, 20).toISOString(), dose: 5, unit: "mg", siteId: "belly-left", note: "" }, at(24, 18));
    expect((await getMovedTogether(ymd(1), ymd(24), { withShot: true })).shot).toBeNull(); // three shots
    await logShot({ takenAt: at(20, 20).toISOString(), dose: 5, unit: "mg", siteId: "belly-left", note: "" }, at(24, 18));
    const four = await getMovedTogether(ymd(1), ymd(24), { withShot: true });
    expect(four.shot?.text).toMatch(/^On \d+ days 1 to 3 after a shot, you logged \d+ g of protein on average, against \d+ g on \d+ other days\. From the shot log and your food logs \(could be chance\)\.$/);
    expect((await getMovedTogether(ymd(1), ymd(24))).shot).toBeNull(); // not asked (the 4w view)
    await saveShotPlan({ ...defaultShotPlan(), on: false });
    expect((await getMovedTogether(ymd(1), ymd(24), { withShot: true })).shot).toBeNull(); // shot log off
  });

  it("no checks set up, or a range not yet lived: no lines", async () => {
    vi.setSystemTime(at(24, 18));
    expect(await getMovedTogether(ymd(1), ymd(24), { withShot: true })).toEqual({ lines: [], shot: null });
    expect(await getMovedTogether(ymd(24), ymd(30))).toEqual({ lines: [], shot: null });
  });
});
