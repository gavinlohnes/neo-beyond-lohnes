import "dexie-export-import";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startDay } from "../../src/application/commands";
import { logBreathing, logUrge, removeBreathing, saveQuitHabit } from "../../src/application/quitCommands";
import { getQuitSummary, getStandingBreathingEvents, weekStartOf } from "../../src/application/quitQueries";
import { putBackLogEntry } from "../../src/application/logVoidCommands";
import { searchRecords } from "../../src/application/alfred/alfredSearch";
import { applyRestore } from "../../src/persistence/backup";
import { db } from "../../src/persistence/db";
import { TRAVELLING_SETTINGS } from "../../src/persistence/settingsTransfer";
import { describeEvent } from "../../src/ui/screens/history/historyCopy";
import { BREATHING_KEY, breathingAt, circleScale, doneLine, NHS_PACE, readBreathingSettings, timeLeft, writeBreathingSettings } from "../../src/ui/screens/body/breathingPace";
import type { DomainEvent } from "../../src/domain/common/types";

/**
 * GRAYSON-QUIT-BREATHE-001: BREATHE in the quit tracker. December 2026: Monday the 7th to Sunday the 13th is one week;
 * lived days start at 16:30 local.
 */
const at = (day: number, hour = 17) => new Date(2026, 11, day, hour).toISOString();
const clock = (day: number, hour = 20) => vi.setSystemTime(new Date(2026, 11, day, hour));

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] }); clock(1);
  await db.open(); await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
  localStorage.removeItem(BREATHING_KEY);
});
afterEach(() => vi.useRealTimers());

describe("the pace (pure)", () => {
  it("counts 1 to 5 in, then 1 to 5 out, and ends at 5 minutes", () => {
    expect(breathingAt(0, NHS_PACE)).toMatchObject({ phase: "IN", count: 1, secondsLeft: 300, done: false });
    expect(breathingAt(4_200, NHS_PACE)).toMatchObject({ phase: "IN", count: 5 });
    expect(breathingAt(5_000, NHS_PACE)).toMatchObject({ phase: "OUT", count: 1 });
    expect(breathingAt(9_999, NHS_PACE)).toMatchObject({ phase: "OUT", count: 5 });
    expect(breathingAt(10_000, NHS_PACE)).toMatchObject({ phase: "IN", count: 1 });
    expect(breathingAt(299_500, NHS_PACE)).toMatchObject({ secondsLeft: 1, done: false });
    expect(breathingAt(300_000, NHS_PACE)).toMatchObject({ secondsLeft: 0, done: true });
    expect(breathingAt(-5, NHS_PACE)).toMatchObject({ phase: "IN", count: 1 });
    expect(breathingAt(Number.NaN, NHS_PACE).done).toBe(false);
  });
  it("follows his own pace: 4 in, 6 out, for 2 minutes", () => {
    const pace = { inSeconds: 4, outSeconds: 6, minutes: 2 };
    expect(breathingAt(3_900, pace)).toMatchObject({ phase: "IN", count: 4 });
    expect(breathingAt(4_000, pace)).toMatchObject({ phase: "OUT", count: 1 });
    expect(breathingAt(9_500, pace)).toMatchObject({ phase: "OUT", count: 6 });
    expect(breathingAt(120_000, pace).done).toBe(true);
    expect(doneLine(2)).toBe("2 minutes done.");
    expect(doneLine(1)).toBe("1 minute done.");
    expect(timeLeft(245)).toBe("4:05 left");
  });
  it("the circle grows breathing in and shrinks breathing out", () => {
    expect(circleScale({ phase: "IN", progress: 0 })).toBeLessThan(circleScale({ phase: "IN", progress: 1 }));
    expect(circleScale({ phase: "OUT", progress: 1 })).toBeLessThan(circleScale({ phase: "OUT", progress: 0 }));
  });
  it("his settings keep within 3 to 8 seconds and 1 to 10 minutes; unreadable reads as the NHS pace; they travel", () => {
    expect(readBreathingSettings()).toEqual({ inSeconds: 5, outSeconds: 5, minutes: 5, buzz: false, showFirst: true });
    writeBreathingSettings({ inSeconds: 4, outSeconds: 6, minutes: 2, buzz: true, showFirst: false });
    expect(readBreathingSettings()).toEqual({ inSeconds: 4, outSeconds: 6, minutes: 2, buzz: true, showFirst: false });
    localStorage.setItem(BREATHING_KEY, JSON.stringify({ inSeconds: 20, outSeconds: 2, minutes: 0 }));
    expect(readBreathingSettings()).toMatchObject({ inSeconds: 5, outSeconds: 5, minutes: 5 });
    localStorage.setItem(BREATHING_KEY, "{not json");
    expect(readBreathingSettings().minutes).toBe(5);
    expect(TRAVELLING_SETTINGS[BREATHING_KEY]).toBe("Breathing pace");
  });
});

describe("the breathing note", () => {
  it("under 30 seconds keeps nothing; 30 or more keeps one note with its seconds and the urge it came from", async () => {
    await saveQuitHabit({ name: "Smoking" });
    clock(9); const day = await startDay(at(9));
    expect(await logBreathing(day.id, 29)).toBeNull();
    expect(await db.events.where("type").equals("URGE_BREATHING_DONE").count()).toBe(0);
    const urge = await logUrge(day.id, "STRESS");
    const id = (await logBreathing(day.id, 61.4, urge))!;
    const saved = (await db.events.get(id)) as DomainEvent;
    expect(saved).toMatchObject({ type: "URGE_BREATHING_DONE", beyondDayId: day.id, source: "USER" });
    expect(saved.payload).toMatchObject({ seconds: 61, urgeEventId: urge });
    const plain = (await db.events.get((await logBreathing(day.id, 300))!)) as DomainEvent;
    expect(plain.payload).not.toHaveProperty("urgeEventId");
    expect(describeEvent(saved)).toBe("Breathing guide used (1 min 1 s).");
    expect(describeEvent(plain)).toBe("Breathing guide used (5 min).");
  });

  it("the tracker counts this week's notes, Monday to Sunday, and leaves a removed one out until it's put back", async () => {
    await saveQuitHabit({ name: "Smoking" });
    clock(6); const sunday = await startDay(at(6));
    await logBreathing(sunday.id, 120);
    clock(8); const tuesday = await startDay(at(8));
    const first = (await logBreathing(tuesday.id, 60))!;
    clock(9); const today = await startDay(at(9));
    await logBreathing(today.id, 300);
    expect(weekStartOf(new Date(2026, 11, 9, 20))).toEqual(new Date(2026, 11, 7));
    expect((await getQuitSummary(today.id))!.breathingThisWeek).toBe(2);

    const removal = await removeBreathing(first);
    expect(describeEvent((await db.events.get(removal)) as DomainEvent)).toBe("Breathing note removed.");
    expect((await getQuitSummary(today.id))!.breathingThisWeek).toBe(1);
    await expect(removeBreathing(first)).rejects.toThrow(/BREATHING_REMOVED/);
    expect(await putBackLogEntry(first)).toBe("PUT_BACK");
    expect((await getQuitSummary(today.id))!.breathingThisWeek).toBe(2);
    expect((await getStandingBreathingEvents()).length).toBe(3);
    await expect(removeBreathing("nope")).rejects.toThrow(/BREATHING_NOT_FOUND/);
  });

  it("round-trips through a native backup, removals included", async () => {
    await saveQuitHabit({ name: "Smoking" });
    clock(9); const day = await startDay(at(9));
    await logBreathing(day.id, 90);
    await removeBreathing((await logBreathing(day.id, 45))!);
    const backup = new File([await db.export()], "breathe.json");
    await db.events.clear();
    await applyRestore(backup);
    expect((await getQuitSummary(day.id))!.breathingThisWeek).toBe(1);
  });

  it("Delta's record search never reads a breathing note", async () => {
    await saveQuitHabit({ name: "Smoking" });
    clock(9); const day = await startDay(at(9));
    await logBreathing(day.id, 90);
    expect(await searchRecords("URGE_BREATHING_DONE")).toBe('No records match "URGE_BREATHING_DONE".');
  });
});
