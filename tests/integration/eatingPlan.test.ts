import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { logEvent, newId, startDay, updateSchedulePattern } from "../../src/application/commands";
import {
  getDayMarks, getEatingWindowSettings, getEatingWindowView, liftOffToday, markEatingWindow, moveToday, pauseEatingWindow, pauseEatingWindowDays,
  resumeEatingWindow, saveEatingWindowSettings, saveMoveAsPlan, setDayMark, undoDayMark, undoPauseChange, undoPlanChange, voidEatingWindowEvent,
} from "../../src/application/eatingWindow";
import { getDailyChecks, pauseDailyChecks, resumeDailyChecks, setUpDailyChecks, undoChecksPause, type CheckDay } from "../../src/application/dailyChecks";
import { buildBridgePlan } from "../../src/application/bridgePlan";
import { withoutPausedDays, type ActualDay } from "../../src/application/eatingWindowReview";
import { getActiveDay } from "../../src/application/queries";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { db } from "../../src/persistence/db";
import type { EatingWindowSettings } from "../../src/domain/common/types";

/** GRAYSON-DAILY-CHECKS-001 L16d against real records. Sat Nov 14 2026 is a Week A work night; lived days 16:30 to 16:30. */
const { id: _id, createdAt: _c, updatedAt: _u, ...ROTATION } = DEFAULT_SCHEDULE_PATTERN;
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
const on: Omit<EatingWindowSettings, "setAt"> = {
  enabled: true, eatingHours: 10, opensAt: { WORK: "14:00", RECOVERY: "14:00", OFF: "10:00" }, safetyCheckedAt: at(14, 15).toISOString(),
};

beforeEach(async () => {
  await db.open();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(14, 16, 31));
  await updateSchedulePattern(ROTATION);
  await startDay(at(14, 16, 30).toISOString());
});
afterEach(() => { vi.useRealTimers(); db.close(); });

describe("each kind of day has its own length", () => {
  it("a work night uses the work night's length; a setting without lengths keeps one for all", async () => {
    await saveEatingWindowSettings(on, at(14, 17));
    expect((await getEatingWindowView(at(14, 20)))!.state).toMatchObject({ kind: "PLANNED", opensAt: "14:00", closesAt: "00:00" });
    await saveEatingWindowSettings({ ...on, hoursByKind: { WORK: 8, RECOVERY: 10, OFF: 10, FLIP: 12 } }, at(14, 17));
    const v = (await getEatingWindowView(at(14, 20)))!;
    expect(v.kind).toBe("WORK");
    expect(v.state).toMatchObject({ kind: "PLANNED", opensAt: "14:00", closesAt: "22:00" });
    expect(v.plan).toMatchObject({ source: "PLAN", hours: 8 });
  });
  it("turning it off never checks anything, so it always turns off", async () => {
    await saveEatingWindowSettings(on, at(14, 17));
    await expect(saveEatingWindowSettings({ ...on, enabled: false })).resolves.toMatchObject({ enabled: false });
  });
});

describe("MOVE TODAY changes one day only", () => {
  it("today opens at the new time, the plan is untouched, UNDO puts it back, SAVE AS MY PLAN keeps it", async () => {
    await saveEatingWindowSettings(on, at(14, 17));
    const id = await moveToday("12:30", at(14, 20));
    const v = (await getEatingWindowView(at(14, 20)))!;
    expect(v.state).toMatchObject({ kind: "PLANNED", opensAt: "12:30", closesAt: "22:30" });
    expect(v.plan).toMatchObject({ source: "MOVED", adjustmentIds: [id] });
    expect((await getEatingWindowSettings())!.opensAt.WORK).toBe("14:00");
    // The next lived day reads the plan again.
    vi.setSystemTime(at(15, 16, 31));
    await startDay(at(15, 16, 30).toISOString());
    expect((await getEatingWindowView(at(15, 17)))!.plan.source).toBe("PLAN");
    // Back on the moved day: UNDO is an additive void.
    await voidEatingWindowEvent(id);
    expect(await db.events.where("type").equals("EATING_WINDOW_DAY_ADJUSTED").count()).toBe(1);
    const saved = await saveMoveAsPlan("WORK", "12:30", at(15, 17));
    expect((await getEatingWindowSettings())!.opensAt).toMatchObject({ WORK: "12:30", RECOVERY: "14:00", OFF: "10:00" });
    // UNDO puts the plan back and leaves a pause made since exactly as it is.
    await pauseEatingWindowDays("2026-11-20", "2026-11-21", at(15, 17));
    expect(await undoPlanChange(saved)).toBe(true);
    const back = (await getEatingWindowSettings())!;
    expect(back.opensAt.WORK).toBe("14:00");
    expect(back.pauses).toHaveLength(1);
    // Stale once the plan changed again.
    const again = await saveMoveAsPlan("WORK", "13:00", at(15, 17));
    await saveMoveAsPlan("WORK", "13:30", at(15, 17));
    expect(await undoPlanChange(again)).toBe(false);
    expect((await getEatingWindowSettings())!.opensAt.WORK).toBe("13:30");
  });
  it("a plan save keeps a pause set since the screen opened", async () => {
    await saveEatingWindowSettings(on, at(14, 17));
    await pauseEatingWindowDays("2026-11-20", "2026-11-22", at(14, 18));
    await saveEatingWindowSettings({ ...on, eatingHours: 9 }, at(14, 19));
    const s = (await getEatingWindowSettings())!;
    expect(s.eatingHours).toBe(9);
    expect(s.pauses).toEqual([{ from: "2026-11-20", until: "2026-11-22", setAt: at(14, 18).toISOString() }]);
  });
  it("a second move keeps the length the first one carried (a lift day's)", async () => {
    await saveEatingWindowSettings(on, at(14, 17));
    const day = (await getActiveDay())!;
    const c = newId();
    await logEvent(day.id, "EATING_WINDOW_DAY_ADJUSTED", { commandId: c, opensAt: "15:00", eatingHours: 7 }, "USER", c);
    expect((await getEatingWindowView(at(14, 20)))!.plan).toMatchObject({ source: "MOVED", hours: 7 });
    await moveToday("15:30", at(14, 20));
    expect((await getEatingWindowView(at(14, 20)))!.plan).toMatchObject({ source: "MOVED", opensAt: "15:30", hours: 7 });
  });
  it("is refused while paused or off, and the lift-day rule turns off for one day", async () => {
    await expect(moveToday("12:30", at(14, 20))).rejects.toThrow(/EATING_WINDOW_OFF/);
    await saveEatingWindowSettings({ ...on, liftDay: { on: true, beforeHours: 2, afterHours: 2 } }, at(14, 17));
    const off = await liftOffToday();
    expect((await db.events.get(off))!.payload).toMatchObject({ liftOff: true });
    await pauseEatingWindow(1, at(14, 20));
    await expect(moveToday("12:30", at(14, 20))).rejects.toThrow(/EATING_WINDOW_PAUSED/);
  });
});

describe("what breaks a fast", () => {
  it("an allowed item never offers END FAST; anything else still does", async () => {
    const { createSavedMeal, logMeal } = await import("../../src/application/nutritionCommands");
    await saveEatingWindowSettings(on, at(14, 17));
    vi.setSystemTime(at(15, 0));
    await markEatingWindow("CLOSED");
    const day = (await getActiveDay())!;
    const coffee = await createSavedMeal({ name: "Black coffee", calories: 5, proteinG: 0, carbsG: 0, fatG: 0 });
    vi.setSystemTime(at(15, 4));
    await logMeal(day.id, coffee.id, 1, at(15, 3).toISOString());
    const fasting = (await getEatingWindowView(at(15, 4)))!;
    expect(fasting.state.kind).toBe("FASTING");
    expect(fasting.prompt).toBeNull();
    // Strict: the same coffee now ends a fast, so it's offered.
    await saveEatingWindowSettings({ ...on, breaksFast: { mode: "STRICT", allowed: [] } }, at(15, 4));
    expect((await getEatingWindowView(at(15, 4)))!.prompt).toMatchObject({ kind: "END_AT", name: "Black coffee" });
    // Custom: his list, by name.
    await saveEatingWindowSettings({ ...on, breaksFast: { mode: "CUSTOM", allowed: ["black coffee"] } }, at(15, 4));
    expect((await getEatingWindowView(at(15, 4)))!.prompt).toBeNull();
  });
});

describe("pause", () => {
  it("paused days read Paused with no alerts; RESUME and UNDO put the plan back exactly", async () => {
    await saveEatingWindowSettings(on, at(14, 17));
    const before = await getEatingWindowSettings();
    const inPause = (t: number) => t >= at(14, 16, 30).getTime() && t < at(17, 16, 30).getTime();
    expect((await buildBridgePlan("https://example.test/", "", at(14, 16, 31))).moments.some((m) => m.kind === "WINDOW_OPEN" && inPause(m.at))).toBe(true);
    const undo = await pauseEatingWindow(3, at(14, 20));
    expect((await getEatingWindowView(at(14, 20)))!.state).toEqual({ kind: "PAUSED", line: "Paused through Mon, Nov 16." });
    const alerts = (await buildBridgePlan("https://example.test/", "", at(14, 16, 31))).moments.filter((m) => m.kind === "WINDOW_OPEN");
    expect(alerts.length).toBeGreaterThan(0);
    expect(alerts.some((m) => inPause(m.at))).toBe(false);
    expect(await undoPauseChange(undo)).toBe(true);
    expect(await getEatingWindowSettings()).toEqual(before);
    await pauseEatingWindow(null, at(14, 20));
    expect((await getEatingWindowView(at(14, 20)))!.state).toMatchObject({ kind: "PAUSED", line: "Paused until you resume." });
    await resumeEatingWindow(at(14, 20));
    const back = (await getEatingWindowSettings())!;
    expect({ ...back, pauses: undefined, setAt: undefined }).toEqual({ ...before, pauses: undefined, setAt: undefined });
    expect((await getEatingWindowView(at(14, 20)))!.state.kind).toBe("PLANNED");
  });
  it("a rough week's days pause on his yes, beside other pauses", async () => {
    await saveEatingWindowSettings(on, at(14, 17));
    await pauseEatingWindowDays("2026-11-20", "2026-11-22", at(14, 20));
    expect((await getEatingWindowView(at(14, 20)))!.state.kind).toBe("PLANNED");
    expect((await getEatingWindowSettings())!.pauses).toEqual([{ from: "2026-11-20", until: "2026-11-22", setAt: at(14, 20).toISOString() }]);
  });
  it("paused days are left out of the window review", () => {
    const day = (start: Date): ActualDay => ({ start: start.toISOString(), kind: "WORK", planned: 0, source: "UNKNOWN" });
    const days = [day(at(13, 16, 30)), day(at(14, 16, 30)), day(at(15, 16, 30))];
    expect(withoutPausedDays(days, [{ from: "2026-11-14", until: "2026-11-14", setAt: "s" }]).map((d) => d.start)).toEqual([days[0]!.start, days[2]!.start]);
    expect(withoutPausedDays(days, undefined)).toHaveLength(3);
  });
  it("Daily checks' PAUSE pauses the checks and the window together; UNDO takes both back", async () => {
    await saveEatingWindowSettings(on, at(14, 17));
    await setUpDailyChecks();
    const undo = await pauseDailyChecks(2, at(14, 20));
    const view = await getDailyChecks(at(14, 20));
    const habit = view.rows.find((r) => r.kind === "HABIT") as { days: CheckDay[] };
    expect(habit.days.at(-1)).toMatchObject({ applies: false, paused: true });
    expect(view.pause).toMatchObject({ from: "2026-11-14", until: "2026-11-15" });
    expect((await getEatingWindowView(at(14, 20)))!.state.kind).toBe("PAUSED");
    expect(await undoChecksPause(undo)).toBe(true);
    expect((await getDailyChecks(at(14, 20))).pause).toBeNull();
    expect((await getEatingWindowView(at(14, 20)))!.state.kind).toBe("PLANNED");
    await pauseDailyChecks(null, at(14, 20));
    await resumeDailyChecks(at(14, 20));
    expect((await getEatingWindowView(at(14, 20)))!.state.kind).toBe("PLANNED");
  });
});

describe("fix a past day's fast", () => {
  it("adds a start on a past lived day, fixes it, and UNDO puts the day back", async () => {
    const first = (await getActiveDay())!;
    await saveEatingWindowSettings(on, at(14, 17));
    vi.setSystemTime(at(15, 16, 31));
    await startDay(at(15, 16, 30).toISOString());
    // 23:10 lands on the evening the lived day starts; 01:00 after midnight.
    const added = await setDayMark(first.id, "CLOSED", "23:10", null, at(15, 17));
    expect((await getDayMarks(first.id)).map((m) => [m.boundary, m.at])).toEqual([["CLOSED", at(14, 23, 10).toISOString()]]);
    const fixed = await setDayMark(first.id, "CLOSED", "01:00", added.addedId, at(15, 17));
    expect((await getDayMarks(first.id)).map((m) => m.at)).toEqual([at(15, 1).toISOString()]);
    await undoDayMark(fixed);
    expect((await getDayMarks(first.id)).map((m) => m.at)).toEqual([at(14, 23, 10).toISOString()]);
    // UNDO of a plain add leaves the day with nothing.
    const other = await setDayMark(first.id, "OPENED", "14:00", null, at(15, 17));
    await undoDayMark(other);
    expect((await getDayMarks(first.id)).map((m) => m.boundary)).toEqual(["CLOSED"]);
  });
  it("never ahead of now, and only a real time", async () => {
    const day = (await getActiveDay())!;
    await expect(setDayMark(day.id, "OPENED", "20:00", null, at(14, 18))).rejects.toThrow(/EATING_MARK_AHEAD/);
    await expect(setDayMark(day.id, "OPENED", "8 pm", null, at(14, 21))).rejects.toThrow(/EATING_MARK_TIME/);
    await expect(setDayMark("nope", "OPENED", "20:00", null, at(14, 21))).rejects.toThrow(/DAY_NOT_FOUND/);
  });
});
