import "dexie-export-import";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startDay } from "../../src/application/commands";
import { logCleanDay, saveQuitHabit } from "../../src/application/quitCommands";
import { getQuitSummary } from "../../src/application/quitQueries";
import {
  dismissDrinkNote, getDailyChecks, getDailyChecksSettings, markNoAlcohol, recordDrink, removeDrink, setUpDailyChecks,
  undoDrinkChange, type CheckDay,
} from "../../src/application/dailyChecks";
import { getStandingDrinks } from "../../src/application/drinkQueries";
import { putBackLogEntry } from "../../src/application/logVoidCommands";
import { searchRecords } from "../../src/application/alfred/alfredSearch";
import { describeConfirmError } from "../../src/application/alfred/alfredActions";
import { applyRestore } from "../../src/persistence/backup";
import { db } from "../../src/persistence/db";
import { parseDrinkPayload } from "../../src/persistence/drinkValidation";
import { drinkDetailsOf, drinkLine, isDrinkCount, STANDARD_DRINK_LINE, timeInLivedDay, WITHDRAWAL_NOTE } from "../../src/domain/body/drinks";
import { dayMark } from "../../src/domain/dailyChecks";
import { describeEvent } from "../../src/ui/screens/history/historyCopy";

/**
 * GRAYSON-DAILY-CHECKS-001 (L16c): "Had a drink" on the quit row. One record per lived day, optional time and count, a
 * fix and an UNDO as additive removals; a day holds a clean day or a drink, never both. December 2026, 16:30 lived days.
 */
const at = (day: number, hour = 17) => new Date(2026, 11, day, hour).toISOString();
const clock = (day: number, hour = 20) => vi.setSystemTime(new Date(2026, 11, day, hour));

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] }); clock(1);
  await db.open(); await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
});
afterEach(() => vi.useRealTimers());

async function quitDay(date: string): Promise<CheckDay> {
  const row = (await getDailyChecks()).rows.find((r) => r.kind === "QUIT") as { days: CheckDay[] } | undefined;
  return row!.days.find((d) => d.date === date)!;
}

async function setUp(day = 5) {
  await saveQuitHabit({ name: "Alcohol" });
  clock(day); const d = await startDay(at(day));
  await setUpDailyChecks();
  return d;
}

describe("the record (pure)", () => {
  it("counts go in halves from 0.5 to 30", () => {
    expect([0.5, 1, 2.5, 30].every(isDrinkCount)).toBe(true);
    expect([0, 0.3, 31, -1, Number.NaN, "2"].some(isDrinkCount)).toBe(false);
  });
  it("a time belongs to the lived day that starts at 16:30: evening is that date, after midnight the next", () => {
    expect(timeInLivedDay("2026-12-05", "21:30")).toEqual(new Date(2026, 11, 5, 21, 30));
    expect(timeInLivedDay("2026-12-05", "16:30")).toEqual(new Date(2026, 11, 5, 16, 30));
    expect(timeInLivedDay("2026-12-05", "02:15")).toEqual(new Date(2026, 11, 6, 2, 15));
    expect(timeInLivedDay("2026-12-31", "01:00")).toEqual(new Date(2027, 0, 1, 1, 0));
    expect(timeInLivedDay("2026-12-05", "25:00")).toBeNull();
    expect(timeInLivedDay("Dec 5", "21:00")).toBeNull();
  });
  it("the line says what he recorded and nothing more", () => {
    expect(drinkLine({})).toBe("Had a drink.");
    expect(drinkLine({ drinks: 1 })).toBe("Had a drink: 1 standard drink.");
    expect(drinkLine({ drinks: 2.5, at: new Date(2026, 11, 5, 21, 30).toISOString() })).toBe("Had a drink: 2.5 standard drinks at 21:30.");
    expect(drinkDetailsOf({ drinks: 99, at: "soon" })).toEqual({});
  });
  it("a stored payload parses, and a malformed one is no record", () => {
    expect(parseDrinkPayload({ commandId: "c" })).toEqual({ commandId: "c" });
    expect(parseDrinkPayload({ commandId: "c", drinks: 2, at: at(5) })).toEqual({ commandId: "c", drinks: 2, at: at(5) });
    expect(parseDrinkPayload({ commandId: "c", drinks: 0 })).toBeNull();
    expect(parseDrinkPayload({ commandId: "c", at: "later" })).toBeNull();
    expect(parseDrinkPayload(null)).toBeNull();
  });
  it("no streak, score or verdict words in anything it says", () => {
    // What a person reads: the copy above, and every string and JSX text in the screen (not its variable names).
    const screen = readFileSync("src/ui/screens/more/DailyChecksScreen.tsx", "utf8");
    const words = [...screen.matchAll(/"[^"\n]*"|`[^`]*`|>[^<>{}\n]+</g)].map((m) => m[0]);
    const copy = [...WITHDRAWAL_NOTE, STANDARD_DRINK_LINE, drinkLine({ drinks: 3, at: at(5) }), ...words].join("\n").toLowerCase();
    for (const word of ["missed", "failed", "fail", "streak", "perfect", "great job", "relapse", "slip", "success"]) expect(copy).not.toContain(word);
  });
});

describe("recording a drink", () => {
  it("the check records a drink on the day; the week shows Had a drink; tapping it again clears it, each with UNDO", async () => {
    const five = await setUp();
    const undo = await recordDrink(five.id);
    let d = await quitDay("2026-12-05");
    expect(d).toMatchObject({ answer: "DONE", drink: { details: {} } });
    expect(d.cleanEventId).toBeUndefined();
    expect(dayMark(d.answer, d.applies, false)).toBe("YES");
    expect(await undoDrinkChange(undo)).toBe(true);
    expect((await quitDay("2026-12-05")).answer).toBe("UNRECORDED");

    await recordDrink(five.id);
    d = await quitDay("2026-12-05");
    const cleared = await removeDrink(d.drink!.eventId);
    expect((await quitDay("2026-12-05")).answer).toBe("UNRECORDED");
    expect(await undoDrinkChange(cleared)).toBe(true);
    expect((await quitDay("2026-12-05")).drink?.eventId).toBe(d.drink!.eventId);
  });

  it("details are a fix: one record per day, and UNDO puts the earlier details back", async () => {
    const five = await setUp();
    await recordDrink(five.id, { drinks: 1 });
    const fix = await recordDrink(five.id, { drinks: 3, at: new Date(2026, 11, 5, 18, 30).toISOString() });
    expect(await getStandingDrinks()).toHaveLength(1);
    expect((await quitDay("2026-12-05")).drink!.details).toEqual({ drinks: 3, at: new Date(2026, 11, 5, 18, 30).toISOString() });
    expect(await undoDrinkChange(fix)).toBe(true);
    expect(await getStandingDrinks()).toHaveLength(1);
    expect((await quitDay("2026-12-05")).drink!.details).toEqual({ drinks: 1 });
  });

  it("refuses a bad count, a future time and a day with no record", async () => {
    const five = await setUp();
    await expect(recordDrink(five.id, { drinks: 0.3 })).rejects.toThrow(/halves/);
    await expect(recordDrink(five.id, { at: new Date(2026, 11, 6, 3).toISOString() })).rejects.toThrow(/hasn't happened/);
    await expect(recordDrink("no-such-day")).rejects.toThrow(/DAY_NOT_FOUND/);
    expect(await getStandingDrinks()).toHaveLength(0);
  });

  it("works on a past day, which the screen reaches with the day arrows", async () => {
    const three = await (async () => { await saveQuitHabit({ name: "Alcohol" }); clock(3); return startDay(at(3)); })();
    clock(5); await startDay(at(5)); await setUpDailyChecks();
    await recordDrink(three.id, { drinks: 2 });
    expect((await quitDay("2026-12-03")).answer).toBe("DONE");
    expect((await quitDay("2026-12-05")).answer).toBe("UNRECORDED");
  });
});

describe("a day holds a clean day or a drink, never both", () => {
  it("a drink on a clean day is refused unless he says so; then the clean day goes, and one UNDO restores it", async () => {
    const five = await setUp();
    const clean = (await markNoAlcohol(five.id)).addedCleanId!;
    await expect(recordDrink(five.id)).rejects.toThrow(/CLEAN_DAY_STANDS/);
    const swap = await recordDrink(five.id, {}, { replaceClean: true });
    expect(await quitDay("2026-12-05")).toMatchObject({ answer: "DONE" });
    expect((await getQuitSummary(five.id))!.cleanToday).toBe(false);
    expect(await undoDrinkChange(swap)).toBe(true);
    const d = await quitDay("2026-12-05");
    expect(d).toMatchObject({ answer: "NOT_DONE", cleanEventId: clean });
    expect(d.drink).toBeUndefined();
  });

  it("No alcohol on a drink day is refused unless he says so; then the drink goes, and one UNDO restores it", async () => {
    const five = await setUp();
    await recordDrink(five.id, { drinks: 2 });
    await expect(markNoAlcohol(five.id)).rejects.toThrow(/DRINK_RECORDED/);
    const swap = await markNoAlcohol(five.id, { replaceDrink: true });
    expect((await quitDay("2026-12-05")).answer).toBe("NOT_DONE");
    expect(await undoDrinkChange(swap)).toBe(true);
    expect((await quitDay("2026-12-05")).drink!.details).toEqual({ drinks: 2 });
    expect((await getQuitSummary(five.id))!.cleanToday).toBe(false);
  });

  it("the quit tracker and Delta can't log a clean day over a drink, and say where to change it", async () => {
    const five = await setUp();
    await recordDrink(five.id);
    const error = await logCleanDay(five.id).catch((e: unknown) => e);
    expect(String(error)).toMatch(/Daily checks/);
    expect(describeConfirmError(error)).toMatch(/drink recorded.*Nothing changed/);
  });

  it("History's PUT IT BACK adds nothing to a day that holds the other one now, and a stale UNDO changes nothing", async () => {
    const five = await setUp();
    await recordDrink(five.id);
    const removed = await removeDrink((await quitDay("2026-12-05")).drink!.eventId);
    const clean = await markNoAlcohol(five.id);
    expect(await putBackLogEntry((await db.events.where("type").equals("DRINK_LOGGED").first())!.id)).toBe("DAY_TAKEN");
    expect(await undoDrinkChange(removed)).toBe(false);
    expect((await quitDay("2026-12-05")).cleanEventId).toBe(clean.addedCleanId);
    expect(await getStandingDrinks()).toHaveLength(0);
  });
});

describe("unknown stays unknown", () => {
  it("a day with nothing recorded, or an unreadable drink record, is Not recorded, never No alcohol", async () => {
    const five = await setUp();
    expect((await quitDay("2026-12-05")).answer).toBe("UNRECORDED");
    await db.events.add({ id: "bad", beyondDayId: five.id, type: "DRINK_LOGGED", payload: { commandId: "x", drinks: -4 }, source: "USER", occurredAt: at(5), recordedAt: at(5), seq: 9999 } as never);
    const d = await quitDay("2026-12-05");
    expect(d.answer).toBe("UNRECORDED");
    expect(d.cleanEventId).toBeUndefined();
  });
});

describe("history, Delta and backup", () => {
  it("History names the record and its removal; Delta's search never returns them", async () => {
    const five = await setUp();
    await recordDrink(five.id, { drinks: 2 });
    const logged = (await db.events.where("type").equals("DRINK_LOGGED").first())!;
    expect(describeEvent(logged)).toBe("Had a drink: 2 standard drinks.");
    await removeDrink(logged.id);
    expect(describeEvent((await db.events.where("type").equals("DRINK_LOG_VOIDED").first())!)).toBe("Drink record removed.");
    expect(await searchRecords("drinks")).not.toMatch(/DRINK_/);
    expect(await searchRecords("DRINK_LOGGED")).toMatch(/No records match/);
    // Review of #822: the shared put-back of a drink removal would say a drink was recorded that day.
    const removal = (await db.events.where("type").equals("DRINK_LOG_VOIDED").first())!;
    expect(await putBackLogEntry(logged.id)).toBe("PUT_BACK");
    expect(await db.events.where("type").equals("LOG_VOID_UNDONE").filter((e) => (e.payload as { voidEventId?: string }).voidEventId === removal.id).count()).toBe(1);
    expect(await searchRecords("drink")).toMatch(/No records match/);
    expect(await searchRecords("LOG_VOID_UNDONE")).toMatch(/No records match/);
  });

  it("a backup from before L16c restores as Not recorded; a backup with a drink round-trips it", async () => {
    const five = await setUp();
    const before = new File([await db.export()], "before.json");
    await recordDrink(five.id, { drinks: 1.5 });
    await dismissDrinkNote();
    const after = new File([await db.export()], "after.json");

    await applyRestore(before);
    expect((await quitDay("2026-12-05")).answer).toBe("UNRECORDED");
    expect((await getDailyChecksSettings())!.drinkNoteSeen).toBeUndefined();

    await applyRestore(after);
    expect((await quitDay("2026-12-05")).drink!.details).toEqual({ drinks: 1.5 });
    expect((await getDailyChecksSettings())!.drinkNoteSeen).toBe(true);
  });
});
