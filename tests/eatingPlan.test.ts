import { describe, expect, it } from "vitest";
import {
  overlapsSleep, applyTemplate, currentPause, endPauses, fromLivedMinutes, hoursFor, insideSleep, isAllowedItem, isPausedOn, liftWindow, oneLength, opensFor,
  pauseLine, sleepClash, toLivedMinutes, withPause, withPauseRange, BREAKS_FAST_LINES, MEDICATION_FIRST, NIGHT_SHIFT_PLAN, TEMPLATES,
  type SleepBlock,
} from "../src/domain/body/eatingPlan";
import { parseDayAdjusted, parseEatingWindowSettings } from "../src/persistence/eatingWindowValidation";
import { dayKindFor, plannedOpening, planForDay, readDayAdjustment, windowKindFor } from "../src/application/eatingWindow";
import { sleepBlocksFrom } from "../src/application/eatingPlanQueries";
import { parseDailyChecksSettings } from "../src/persistence/dailyChecksValidation";
import type { DomainEvent, EatingWindowSettings } from "../src/domain/common/types";

/** GRAYSON-DAILY-CHECKS-001 L16d · the fasting plan's pure rules. Lived days run 16:30 to 16:30. */
const at = (m: number, d: number, h: number, min = 0) => new Date(2026, m, d, h, min);
const OLD: EatingWindowSettings = { enabled: true, eatingHours: 10, opensAt: { WORK: "14:00", RECOVERY: "14:00", OFF: "10:00" }, safetyCheckedAt: "2026-11-01T00:00:00.000Z", setAt: "2026-11-01T00:00:00.000Z" };

describe("settings parse, with and without L16d fields (old backups)", () => {
  it("a row saved before L16d reads exactly as it did: one length for every kind, flip as a day off", () => {
    const s = parseEatingWindowSettings(OLD)!;
    expect(s).toEqual(OLD);
    expect(hoursFor(s, "FLIP")).toBe(10);
    expect(opensFor(s, "FLIP")).toBe("10:00");
    expect(oneLength(s)).toBe(10);
  });
  it("new fields round-trip; a malformed one is dropped alone and the plan still reads", () => {
    const full = { ...OLD, opensAt: { ...OLD.opensAt, FLIP: "12:00" }, hoursByKind: { WORK: 10, RECOVERY: 8, OFF: 10, FLIP: 9 },
      liftDay: { on: true, beforeHours: 2, afterHours: 2.5 }, breaksFast: { mode: "CUSTOM", allowed: ["Energy shot"] },
      pauses: [{ from: "2026-12-01", until: null, setAt: "2026-12-01T17:00:00.000Z" }] };
    expect(parseEatingWindowSettings(full)).toEqual(full);
    const bad = parseEatingWindowSettings({ ...full, hoursByKind: { WORK: 30 }, liftDay: "yes", pauses: [{ from: "x" }], opensAt: { ...full.opensAt, FLIP: "25:00" } })!;
    expect(bad).toEqual({ ...OLD, breaksFast: full.breaksFast }); // the valid field stays
    expect(parseEatingWindowSettings({ ...OLD, eatingHours: 30 })).toBeNull();
  });
  it("the checks list keeps its pauses and drops malformed ones alone", () => {
    const list = { checks: ["quit"], records: {}, notes: {}, asked: [], setAt: "2026-12-01T17:00:00.000Z" };
    expect(parseDailyChecksSettings({ ...list, pauses: [{ from: "2026-12-02", until: "2026-12-03", setAt: list.setAt }] })!.pauses).toHaveLength(1);
    expect(parseDailyChecksSettings({ ...list, pauses: [{ from: "2026-12-05", until: "2026-12-03", setAt: list.setAt }] })).toEqual(list);
  });
  it("a one-day adjustment must change something", () => {
    expect(parseDayAdjusted({ commandId: "c" })).toBeNull();
    expect(parseDayAdjusted({ commandId: "c", opensAt: "11:00" })).toEqual({ commandId: "c", opensAt: "11:00" });
    expect(parseDayAdjusted({ commandId: "c", opensAt: "11:60" })).toBeNull();
  });
});

describe("flip day is its own kind", () => {
  it("only the window's reader names it; nutrition and nudges still read it as a day off", () => {
    expect(windowKindFor("FLIP")).toBe("FLIP");
    expect(dayKindFor("FLIP")).toBe("OFF");
    expect(windowKindFor("WORK_RUN")).toBe("WORK");
    expect(windowKindFor(null)).toBeNull();
  });
});

describe("templates", () => {
  it("14:10, 16:8 and 18:6 set every kind's length and keep the opening times", () => {
    const flip = { ...OLD, opensAt: { ...OLD.opensAt, FLIP: "11:00" } };
    expect(applyTemplate(flip, "16:8")).toEqual({ eatingHours: 8, opensAt: { WORK: "14:00", RECOVERY: "14:00", OFF: "10:00", FLIP: "11:00" }, hoursByKind: { WORK: 8, RECOVERY: 8, OFF: 8, FLIP: 8 } });
    expect(applyTemplate(OLD, "18:6").hoursByKind.FLIP).toBe(6);
    expect(applyTemplate(OLD, "14:10").opensAt.FLIP).toBe("10:00");
    expect(TEMPLATES.map((t) => t.label)).toEqual(["14:10", "16:8", "18:6", "Night shift"]);
  });
  it("Night shift's times land in the lived day across 16:30 and midnight", () => {
    const t = applyTemplate(OLD, "NIGHT_SHIFT");
    expect(t.opensAt).toEqual({ WORK: "16:00", RECOVERY: "14:00", OFF: "10:00", FLIP: "12:00" });
    const work = at(11, 7, 16, 30); // a Monday night's lived day
    // 16:00 is before the 16:30 start, so a work night's window opens the next afternoon, before the next shift.
    expect(plannedOpening(work, t.opensAt.WORK)).toEqual(at(11, 8, 16));
    expect(new Date(plannedOpening(work, t.opensAt.WORK).getTime() + t.hoursByKind.WORK * 3_600_000)).toEqual(at(11, 9, 2));
    expect(plannedOpening(work, "17:00")).toEqual(at(11, 7, 17));
    expect(plannedOpening(work, "00:30")).toEqual(at(11, 8, 0, 30));
    expect(Object.values(NIGHT_SHIFT_PLAN).every((p) => p.hours === 10)).toBe(true);
  });
  it("keeps a DST change: a 10:00 opening the morning clocks go back is 10:00 on the clock", () => {
    const o = plannedOpening(at(9, 31, 16, 30), "10:00");
    expect([o.getDate(), o.getHours(), o.getMinutes()]).toEqual([1, 10, 0]);
  });
});

describe("never over his sleep", () => {
  // Minutes after the 16:30 start: a work night's sleep after the shift 07:00 to 14:00; a recovery day's 23:00 to 08:00;
  // a day off's 00:00 to 08:30.
  const WORK: SleepBlock = { start: toLivedMinutes("07:00") , end: toLivedMinutes("14:00"), basis: "" };
  const RECOVERY: SleepBlock = { start: toLivedMinutes("23:00"), end: toLivedMinutes("08:00") + 1440 * 0 + (toLivedMinutes("08:00") < toLivedMinutes("23:00") ? 1440 : 0), basis: "" };
  const OFF: SleepBlock = { start: toLivedMinutes("00:00"), end: toLivedMinutes("08:30"), basis: "" };
  it("a window over sleep is caught even when neither end is inside it", () => {
    expect(overlapsSleep(toLivedMinutes("06:00"), toLivedMinutes("06:00") + 600, WORK)).toBe(true);
    expect(overlapsSleep(toLivedMinutes("14:00"), toLivedMinutes("14:00") + 600, WORK)).toBe(false);
  });
  it("lived-day minutes round-trip", () => {
    expect(toLivedMinutes("16:30")).toBe(0);
    expect(toLivedMinutes("16:29")).toBe(1439);
    expect(fromLivedMinutes(toLivedMinutes("07:15"))).toBe("07:15");
  });
  it("a work night: opening inside the sleep after the shift is refused with the nearest time that fits", () => {
    expect(sleepClash("16:00", 10, WORK)).toBeNull();
    // Opening as he goes to sleep would run the window over all of it: refused too, never a "fit".
    expect(sleepClash("07:00", 10, WORK)).toMatchObject({ at: "OPENS", fit: "14:00" });
    expect(sleepClash("02:00", 10, WORK)).toMatchObject({ at: "CLOSES", time: "12:00" });
    expect(sleepClash("05:00", 10, WORK)).toMatchObject({ at: "SPANS", fit: "21:00" });
    const c = sleepClash("10:00", 10, WORK)!;
    expect(c).toMatchObject({ at: "OPENS", time: "10:00" });
    expect(c.fit).toBe("14:00");
    expect(sleepClash(c.fit!, 10, WORK)).toBeNull();
  });
  it("a recovery day: a window that would close inside the night's sleep is refused", () => {
    expect(insideSleep(toLivedMinutes("02:00") + 1440 * 0, RECOVERY) || insideSleep(toLivedMinutes("02:00"), RECOVERY)).toBe(true);
    const c = sleepClash("14:00", 12, RECOVERY)!;
    expect(c).toMatchObject({ at: "CLOSES", time: "02:00" });
    expect(sleepClash(c.fit!, 12, RECOVERY)).toBeNull();
  });
  it("a day off: touching sleep's edge is fine; no sleep times means nothing is checked", () => {
    expect(sleepClash("08:30", 10, OFF)).toBeNull();
    expect(sleepClash("14:00", 10, OFF)).toBeNull(); // closes at 00:00, the edge
    expect(sleepClash("03:00", 10, null)).toBeNull();
  });
  it("his own sleep comes from Garmin-timed days of that kind, only with enough of them", () => {
    const work = { context: "WORK" as const, sleepWindow: { start: 870, end: 1290 } };
    const off = { context: "OFF" as const, sleepWindow: { start: 450, end: 960 } };
    const rows = [work, off, work, work, off, { ...off }, { context: "OFF" as const, sleepWindow: undefined }, off];
    const b = sleepBlocksFrom(rows);
    expect(b.WORK).toMatchObject({ start: 870, end: 1290 });
    expect(b.RECOVERY).toBeNull(); // only two days off right after work
    expect(b.OFF).toBeNull();
    expect(b.FLIP).toBe(b.OFF);
  });
});

describe("lift days", () => {
  const settings: EatingWindowSettings = { ...OLD, liftDay: { on: true, beforeHours: 2, afterHours: 2 } };
  const livedStart = at(11, 7, 16, 30);
  const lift = { at: at(11, 8, 13), name: "Workout A" };
  const base = { livedStart, settings, kind: "WORK" as const, adjustment: null, lift, sleep: null };
  it("opens N hours before the workout and stays open at least M after", () => {
    expect(liftWindow({ on: true, beforeHours: 2, afterHours: 2 }, at(11, 8, 13), 10)).toEqual({ open: at(11, 8, 11), close: at(11, 8, 21) });
    expect(liftWindow({ on: true, beforeHours: 1, afterHours: 6 }, at(11, 8, 13), 6)).toEqual({ open: at(11, 8, 12), close: at(11, 8, 19) });
    const p = planForDay(base);
    expect(p).toMatchObject({ source: "LIFT", open: at(11, 8, 11), hours: 10, liftLine: "Lift day: opens 11:00.", liftApplied: true });
  });
  it("with no lift planned, or the rule off, the plan stays", () => {
    expect(planForDay({ ...base, lift: null })).toMatchObject({ source: "PLAN", open: at(11, 8, 14), liftLine: null });
    expect(planForDay({ ...base, settings: OLD })).toMatchObject({ source: "PLAN", liftLine: null });
  });
  it("a moved plan wins over the lift; a one-day off keeps the plan and says so", () => {
    expect(planForDay({ ...base, adjustment: { opensAt: "12:30", ids: ["m"] } })).toMatchObject({ source: "MOVED", open: at(11, 8, 12, 30), hours: 10 });
    expect(planForDay({ ...base, adjustment: { liftOff: true, ids: ["o"] } })).toMatchObject({ source: "PLAN", liftLine: "Lift day rule off for today.", liftApplied: false });
  });
  it("never opens inside his planned sleep", () => {
    const p = planForDay({ ...base, sleep: { start: toLivedMinutes("07:00"), end: toLivedMinutes("12:00"), basis: "" } });
    expect(p.source).toBe("PLAN");
    expect(p.liftLine).toMatch(/would run over your planned sleep, so today keeps the plan/);
  });
});

describe("MOVE TODAY is one day only", () => {
  const ev = (id: string, dayId: string, payload: object, seq: number, type: DomainEvent["type"] = "EATING_WINDOW_DAY_ADJUSTED"): DomainEvent =>
    ({ id, type, beyondDayId: dayId, payload, seq, occurredAt: "x", recordedAt: "x", source: "USER", correlationId: id } as DomainEvent);
  it("adjustments are read per lived day, later ones win, and an undone one is gone", () => {
    const events = [ev("a", "d1", { commandId: "a", opensAt: "11:00" }, 1), ev("b", "d1", { commandId: "b", liftOff: true }, 2),
      ev("c", "d1", { commandId: "c", opensAt: "12:00", eatingHours: 9 }, 3), ev("v", "d1", { voidsEventId: "c" }, 4, "EATING_WINDOW_MARK_VOIDED"),
      ev("x", "d1", { commandId: "x" }, 5)];
    expect(readDayAdjustment(events, "d1")).toEqual({ opensAt: "11:00", liftOff: true, ids: ["a", "b"] });
    expect(readDayAdjustment(events, "d2")).toBeNull();
  });
});

describe("what breaks a fast", () => {
  it("Practical: water, black coffee, plain tea and diet drinks are allowed; anything with something added is not", () => {
    for (const n of ["Water", "Sparkling water", "Black coffee", "Coffee, black", "Espresso", "Green tea", "Plain tea", "Diet Coke", "Coke Zero"]) expect(isAllowedItem(n, undefined), n).toBe(true);
    for (const n of ["Coffee with milk", "Latte", "Tea with honey", "Sweetened tea", "Chicken bowl", "Orange juice", "Coconut water with sugar"]) expect(isAllowedItem(n, undefined), n).toBe(false);
  });
  it("Strict: only water; Custom: water and his own list by name", () => {
    expect(isAllowedItem("Black coffee", { mode: "STRICT", allowed: [] })).toBe(false);
    expect(isAllowedItem("Water", { mode: "STRICT", allowed: [] })).toBe(true);
    const mine = { mode: "CUSTOM" as const, allowed: ["Energy shot"] };
    expect(isAllowedItem("energy  shot", mine)).toBe(true);
    expect(isAllowedItem("Black coffee", mine)).toBe(false);
    expect(isAllowedItem("Water", mine)).toBe(true);
  });
  it("the setting's words decide nothing about medication", () => {
    expect(MEDICATION_FIRST).toBe("Follow any medication directions first.");
    expect(Object.values(BREAKS_FAST_LINES).join(" ")).not.toMatch(/broke|cheat|fail|success/i);
  });
});

describe("pause keeps the plan and the record", () => {
  it("for today, N days, or until he resumes; RESUME keeps days already paused", () => {
    const p1 = withPause(undefined, "2026-12-05", 3, "s");
    expect(p1).toEqual([{ from: "2026-12-05", until: "2026-12-07", setAt: "s" }]);
    expect(isPausedOn(p1, "2026-12-07")).toBe(true);
    expect(isPausedOn(p1, "2026-12-08")).toBe(false);
    const resumed = endPauses(p1, "2026-12-06");
    expect(resumed).toEqual([{ from: "2026-12-05", until: "2026-12-05", setAt: "s" }]);
    expect(isPausedOn(resumed, "2026-12-05")).toBe(true);
    expect(currentPause(resumed, "2026-12-06")).toBeNull();
    expect(endPauses(withPause(undefined, "2026-12-05", null, "s"), "2026-12-05")).toEqual([]);
    expect(() => withPause(undefined, "2026-12-05", 15, "s")).toThrow(/PAUSE_DAYS/);
  });
  it("PAUSE and RESUME today never take away a pause he set for later days (a rough week's)", () => {
    const rough = { from: "2026-12-14", until: "2026-12-20", setAt: "r" };
    // PAUSE today: the later rough week stays.
    const paused = withPause([rough], "2026-12-09", 1, "s");
    expect(paused).toEqual([rough, { from: "2026-12-09", until: "2026-12-09", setAt: "s" }]);
    expect(isPausedOn(paused, "2026-12-16")).toBe(true);
    // The pause covering today is the one shown and the one RESUME ends; the rough week stays.
    expect(currentPause(paused, "2026-12-09")).toEqual({ from: "2026-12-09", until: "2026-12-09", setAt: "s" });
    expect(endPauses(paused, "2026-12-09")).toEqual([rough]);
    // Until he resumes, over the rough week: RESUME ends it and keeps the days before today.
    const open = withPause([rough], "2026-12-09", null, "u");
    expect(endPauses(open, "2026-12-12")).toEqual([rough, { from: "2026-12-09", until: "2026-12-11", setAt: "u" }]);
    // Nothing covers today: RESUME takes away only the next pause, not every later one.
    const later = { from: "2026-12-28", until: "2026-12-29", setAt: "l" };
    expect(currentPause([later, rough], "2026-12-09")).toEqual(rough);
    expect(endPauses([later, rough], "2026-12-09")).toEqual([later]);
  });
  it("a rough week's span sits beside other pauses; its words are plain", () => {
    const p = withPauseRange([{ from: "2026-12-01", until: "2026-12-01", setAt: "s" }], "2026-12-10", "2026-12-14", "t");
    expect(p).toHaveLength(2);
    expect(pauseLine(p[1]!, "2026-12-05")).toBe("Paused from Thu, Dec 10 to Mon, Dec 14.");
    expect(pauseLine({ from: "2026-12-05", until: "2026-12-05", setAt: "s" }, "2026-12-05")).toBe("Paused for today.");
    expect(pauseLine({ from: "2026-12-05", until: null, setAt: "s" }, "2026-12-06")).toBe("Paused until you resume.");
  });
});
