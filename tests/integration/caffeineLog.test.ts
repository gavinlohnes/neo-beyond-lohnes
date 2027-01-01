import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { db } from "../../src/persistence/db";
import { startDay, updateSchedulePattern, logWater } from "../../src/application/commands";
import { getDaySummaries } from "../../src/application/dayLedgerQueries";
import { getSleepDraftEvidence } from "../../src/application/queries";
import { setDeltaRead } from "../../src/application/deltaReadsSettings";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import {
  CAFFEINE_DRINKS_KEY, changeCaffeineDrinks, getCaffeineDayView, getCaffeineDrinks, getCaffeineOnDay, getRecentCaffeine,
  logCaffeine, removeCaffeine, restoreCaffeineDrinks, retimeCaffeine, undoCaffeineRemoval,
} from "../../src/application/caffeine";
import { DEFAULT_CAFFEINE_DRINKS, drinksInOrder, parseCaffeineDrinks } from "../../src/domain/caffeine";
import { searchRecords } from "../../src/application/alfred/alfredSearch";
import { describeEvent } from "../../src/ui/screens/history/historyCopy";
import { TRAVELLING_SETTINGS } from "../../src/persistence/settingsTransfer";

/**
 * GRAYSON-CAFFEINE-LOG-001: a log only. Tue Oct 27 2026 is a Week A work night in the default rotation (18:00–06:00),
 * so with no sleep history the cut-off is BEYOND's 6 h before the shift's 06:00 end: 00:00.
 */
const at = (d: number, h: number, m = 0) => new Date(2026, 9, d, h, m).toISOString();
beforeEach(async () => {
  await db.open(); localStorage.clear(); vi.useFakeTimers({ toFake: ["Date"] });
  const { id: _i, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  vi.setSystemTime(new Date(at(27, 16, 35)));
  await updateSchedulePattern(schedule);
});
afterEach(async () => { vi.useRealTimers(); await db.delete(); });

describe("logging a drink", () => {
  it("logs now and at a chosen time, remembers the last drink, and says after-cut-off as a plain fact", async () => {
    const day = await startDay();
    vi.setSystemTime(new Date(at(27, 22, 15)));
    const coffee = await logCaffeine(day.id, "Coffee");
    await logCaffeine(day.id, " Energy shot ", at(28, 2, 10));
    expect(getCaffeineDrinks().last).toBe("Energy shot");
    expect(drinksInOrder(getCaffeineDrinks())[0]).toBe("Energy shot");
    const view = await getCaffeineDayView(day.id);
    expect(view.cutoff).toBe(at(28, 0));
    expect(view.drinks.map((d) => [d.drink, d.at, d.afterCutoff])).toEqual([["Coffee", at(27, 22, 15), false], ["Energy shot", at(28, 2, 10), true]]);
    // A time outside the lived day is refused; nothing is written.
    await expect(logCaffeine(day.id, "Tea", at(28, 17))).rejects.toThrow(/LOG_TIME_OUTSIDE_DAY/);
    await expect(logCaffeine(day.id, "   ")).rejects.toThrow();
    expect(await getCaffeineOnDay(day.id)).toHaveLength(2);
    // Moving it: the time changes and so does the fact.
    expect(await retimeCaffeine(day.id, coffee, at(28, 1))).toBe(true);
    expect(await retimeCaffeine(day.id, coffee, at(28, 1))).toBe(false);
    await expect(retimeCaffeine(day.id, coffee, at(28, 17))).rejects.toThrow(/LOG_TIME_OUTSIDE_DAY/);
    expect((await getCaffeineDayView(day.id)).drinks.map((d) => [d.drink, d.afterCutoff])).toEqual([["Coffee", true], ["Energy shot", true]]);
    const coffeeEvent = await db.events.get(coffee);
    expect(describeEvent(coffeeEvent!)).toBe("Caffeine: Coffee.");
  });

  it("removes a drink with UNDO, and a second removal is refused", async () => {
    const day = await startDay();
    const id = await logCaffeine(day.id, "Tea");
    const removed = await removeCaffeine(day.id, id);
    expect(await getCaffeineOnDay(day.id)).toEqual([]);
    await expect(removeCaffeine(day.id, id)).rejects.toThrow(/CAFFEINE_NOT_FOUND/);
    expect(describeEvent((await db.events.get(removed))!)).toBe("Caffeine drink removed.");
    expect(await undoCaffeineRemoval(day.id, removed)).toBe(true);
    expect(await undoCaffeineRemoval(day.id, removed)).toBe(false);
    expect((await getCaffeineOnDay(day.id)).map((d) => d.drink)).toEqual(["Tea"]);
    // Removed again later, the first UNDO can't put it back a second time; the new removal's UNDO can.
    const again = await removeCaffeine(day.id, id);
    expect(await undoCaffeineRemoval(day.id, removed)).toBe(false);
    expect(await undoCaffeineRemoval(day.id, again)).toBe(true);
    const types = (await db.events.toArray()).map((e) => e.type).filter((t) => t.startsWith("CAFFEINE_") || t === "LOG_VOID_UNDONE" || t === "LOG_RETIMED");
    expect(new Set(types)).toEqual(new Set(["CAFFEINE_LOGGED", "CAFFEINE_LOG_VOIDED", "CAFFEINE_PUT_BACK"]));
    expect(describeEvent((await db.events.where("type").equals("CAFFEINE_PUT_BACK").first())!)).toBe("Caffeine drink put back.");
  });

  it("has no cut-off on a night with no shift, so no drink is marked", async () => {
    vi.setSystemTime(new Date(at(29, 16, 35))); // Thu Oct 29: a Week A off day
    const day = await startDay();
    await logCaffeine(day.id, "Coffee", at(30, 3));
    const view = await getCaffeineDayView(day.id);
    expect(view.cutoff).toBeNull();
    expect(view.drinks[0]!.afterCutoff).toBe(false);
  });

  it("Delta finds the last coffee through record search, newest first", async () => {
    const day = await startDay();
    vi.setSystemTime(new Date(at(27, 21)));
    await logCaffeine(day.id, "Coffee");
    vi.setSystemTime(new Date(at(28, 1, 30)));
    await logCaffeine(day.id, "Coffee");
    expect((await getRecentCaffeine(1))[0]!.at).toBe(at(28, 1, 30));
    const found = await searchRecords("coffee");
    expect(found).toContain("CAFFEINE drink logged");
    expect(found).not.toContain("Historical CAFFEINE");
    // A moved drink reads at its new time; a removed one isn't found.
    const [last] = await getRecentCaffeine(1);
    await retimeCaffeine(day.id, last!.eventId, at(28, 2, 45));
    await removeCaffeine(day.id, (await getCaffeineOnDay(day.id))[0]!.eventId);
    const after = await searchRecords("coffee");
    expect(after.split("\n").filter((l) => l.includes("CAFFEINE"))).toHaveLength(1);
    expect(after).toContain("2026-10-28T07:45:00.000Z".slice(0, 0) + "02:45");
    // His What Delta reads row set to Never: search finds nothing.
    setDeltaRead("caffeine", "NEVER");
    expect(await searchRecords("coffee")).not.toContain("CAFFEINE");
  });

  it("the Engine's day ledger and the sleep draft's anchor never see a caffeine log, a move, a removal or a put-back", async () => {
    const day = await startDay();
    vi.setSystemTime(new Date(at(27, 21)));
    await logWater(day.id, 16);
    const before = JSON.stringify((await getDaySummaries()).find((s) => s.beyondDayId === day.id));
    const anchorBefore = (await getSleepDraftEvidence(day.id, new Date(at(28, 9)))).lastOperatorActionAt;
    vi.setSystemTime(new Date(at(28, 7, 40)));
    const id = await logCaffeine(day.id, "Coffee");
    await retimeCaffeine(day.id, id, at(28, 7));
    const removed = await removeCaffeine(day.id, id);
    await undoCaffeineRemoval(day.id, removed);
    expect(JSON.stringify((await getDaySummaries()).find((s) => s.beyondDayId === day.id))).toBe(before);
    expect((await getSleepDraftEvidence(day.id, new Date(at(28, 9)))).lastOperatorActionAt).toBe(anchorBefore);
  });
});

describe("his drinks list", () => {
  it("adds, renames, moves, removes and switches off, each undoable, and never over 40 characters or 20 drinks", () => {
    expect(getCaffeineDrinks()).toEqual(DEFAULT_CAFFEINE_DRINKS);
    const before = changeCaffeineDrinks({ add: "Cold brew" });
    expect(before).toEqual(DEFAULT_CAFFEINE_DRINKS);
    expect(getCaffeineDrinks().drinks.at(-1)).toBe("Cold brew");
    expect(() => changeCaffeineDrinks({ add: "cold BREW" })).toThrow();
    expect(() => changeCaffeineDrinks({ add: "x".repeat(41) })).toThrow();
    changeCaffeineDrinks({ rename: "Soda", to: "Cola" });
    changeCaffeineDrinks({ move: "Cola", by: -1 });
    changeCaffeineDrinks({ remove: "Tea" });
    changeCaffeineDrinks({ showInLog: false });
    const now = getCaffeineDrinks();
    expect(now.drinks).toEqual(["Coffee", "Energy drink", "Cola", "Energy shot", "Cold brew"]);
    expect(now.showInLog).toBe(false);
    restoreCaffeineDrinks(before);
    expect(getCaffeineDrinks()).toEqual(DEFAULT_CAFFEINE_DRINKS);
    for (let i = getCaffeineDrinks().drinks.length; i < 20; i++) changeCaffeineDrinks({ add: `Drink ${i}` });
    expect(() => changeCaffeineDrinks({ add: "One more" })).toThrow();
  });

  it("travels in the backup, and an older backup with no list or a broken one reads as the starting list", () => {
    expect(TRAVELLING_SETTINGS[CAFFEINE_DRINKS_KEY]).toBe("Caffeine drinks");
    expect(parseCaffeineDrinks(undefined)).toEqual(DEFAULT_CAFFEINE_DRINKS);
    localStorage.setItem(CAFFEINE_DRINKS_KEY, "{not json");
    expect(getCaffeineDrinks()).toEqual(DEFAULT_CAFFEINE_DRINKS);
  });
});

describe("log only", () => {
  it("nothing that plans, recommends or scores reads caffeine records", () => {
    const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]);
    const readers = [...files("src/engine"), "src/application/shiftSleepPlan.ts", "src/application/nightPlan.ts", "src/application/sleepPlanSettings.ts",
      "src/application/whatMoves.ts", "src/application/tagPatterns.ts", "src/application/monthRecap.ts", "src/application/yearReview.ts",
      "src/application/alertness.ts", "src/application/alertnessQueries.ts", "src/application/weekEnergyForecast.ts"]
      .filter((f) => /\.tsx?$/.test(f));
    for (const f of readers) expect(readFileSync(f, "utf8"), f).not.toMatch(/CAFFEINE_LOG|application\/caffeine|domain\/caffeine/);
  });
});
