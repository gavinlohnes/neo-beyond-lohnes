import { describe, expect, it } from "vitest";
import {
  DEFAULT_PROTEIN_G_PER_HOUR, floorLine, opensLine, proteinShort, usualProteinRate, windowPhase, type ProteinDay,
} from "../src/application/proteinFloor";
import { widenChange, type EatingWindowState } from "../src/application/eatingWindow";
import { opensLine as alertLine } from "../src/application/proteinFloor";

/** GRAYSON-DAILY-CHECKS-001 L16e · the floor rule, pure. Invented numbers. */
const days = (n: number, proteinG = 150, hours = 10): ProteinDay[] => Array.from({ length: n }, () => ({ proteinG, hours }));

describe("L16e · his usual protein per window hour", () => {
  it("0 days: 50 g an hour", () => {
    expect(usualProteinRate([])).toEqual({ gPerHour: DEFAULT_PROTEIN_G_PER_HOUR, days: 0, own: false });
  });
  it("6 days with protein logged: still 50 g an hour (under 7)", () => {
    expect(usualProteinRate(days(6, 300))).toEqual({ gPerHour: 50, days: 6, own: false });
  });
  it("28 days: his own median, protein over that day's window hours", () => {
    const rate = usualProteinRate([...days(14, 150, 10), ...days(14, 180, 8)]);
    expect(rate).toEqual({ gPerHour: (15 + 22.5) / 2, days: 28, own: true });
  });
  it("days with nothing logged don't count toward the 7", () => {
    expect(usualProteinRate([...days(6, 120), ...days(10, 0)]).own).toBe(false);
    expect(usualProteinRate([...days(7, 120), ...days(10, 0)])).toEqual({ gPerHour: 12, days: 7, own: true });
  });
});

describe("L16e · the floor rule", () => {
  const own = { gPerHour: 15, days: 28, own: true };
  it("shows only when protein left is more than his usual intake fits in the window hours", () => {
    expect(proteinShort(120, 4, own)).toBe(true); // 60 g fits in 4 h
    expect(proteinShort(60, 4, own)).toBe(false); // exactly fits
    expect(proteinShort(0, 0, own)).toBe(false);
    expect(proteinShort(120, 4, usualProteinRate([]))).toBe(false); // 200 g fits at 50 g/h
    expect(proteinShort(220, 4, usualProteinRate([]))).toBe(true);
  });
  it("says it as fact: protein left and hours of window", () => {
    expect(floorLine(120, 4)).toBe("120 g protein left and 4 hours of window.");
    expect(floorLine(95.4, 1)).toBe("95 g protein left and 1 hour of window.");
    expect(floorLine(80, 2.5)).toBe("80 g protein left and 2.5 hours of window.");
  });
});

describe("L16e · WIDEN TODAY, pure", () => {
  const open = new Date(2026, 10, 15, 16, 0);
  it("before opening: opens earlier by the hours added and runs that much longer", () => {
    expect(widenChange({ open, hours: 8, extra: 1, now: new Date(2026, 10, 15, 14, 0), opened: false })).toEqual({ opensAt: "15:00", eatingHours: 9 });
    expect(widenChange({ open, hours: 8, extra: 2, now: new Date(2026, 10, 15, 13, 0), opened: false })).toEqual({ opensAt: "14:00", eatingHours: 10 });
  });
  it("never earlier than now: the rest of the hours go on the end", () => {
    expect(widenChange({ open, hours: 8, extra: 2, now: new Date(2026, 10, 15, 15, 30), opened: false })).toEqual({ opensAt: "15:30", eatingHours: 10 });
  });
  it("once open: only the length grows", () => {
    expect(widenChange({ open, hours: 8, extra: 2, now: new Date(2026, 10, 15, 18, 0), opened: true })).toEqual({ opensAt: "16:00", eatingHours: 10 });
    expect(widenChange({ open, hours: 8, extra: 1, now: new Date(2026, 10, 15, 15, 0), opened: true })).toEqual({ opensAt: "16:00", eatingHours: 9 });
  });
  it("never past 16 hours, and never narrower", () => {
    expect(widenChange({ open, hours: 15, extra: 2, now: new Date(2026, 10, 15, 14, 0), opened: false })).toBeNull();
    expect(widenChange({ open, hours: 15, extra: 1, now: new Date(2026, 10, 15, 14, 0), opened: false })!.eatingHours).toBe(16);
  });
});

describe("L16e · where today stands", () => {
  const plan = { opensAtIso: new Date(2026, 10, 15, 16, 0).toISOString(), closesAtIso: new Date(2026, 10, 16, 0, 0).toISOString(), hours: 8 } as const;
  const planned: EatingWindowState = { kind: "PLANNED", opensAt: "16:00", closesAt: "00:00" };
  const view = (state: EatingWindowState) => ({ state, plan: { ...plan, opensAt: "16:00", closesAt: "00:00", source: "PLAN" as const, liftLine: null, liftApplied: false, adjustmentIds: [] } });
  it("before opening: minutes to it and the whole window ahead", () => {
    expect(windowPhase(view(planned), new Date(2026, 10, 15, 15, 1))).toEqual({ phase: "BEFORE", minutesToOpen: 59, hours: 8 });
    const fasting: EatingWindowState = { kind: "FASTING", since: "x", elapsedMinutes: 900, opensAt: "16:00", context: "", markId: "m" };
    expect(windowPhase(view(fasting), new Date(2026, 10, 15, 14, 0))).toMatchObject({ phase: "BEFORE", minutesToOpen: 120 });
  });
  it("open: the hours left", () => {
    expect(windowPhase(view({ kind: "OPEN", since: "x", leftMinutes: 150, closesAt: "00:00", markId: "m" }), new Date())).toEqual({ phase: "OPEN", hours: 2.5 });
    expect(windowPhase(view(planned), new Date(2026, 10, 15, 20, 0))).toEqual({ phase: "OPEN", hours: 4 });
  });
  it("nothing when closed, skipped, paused or past", () => {
    expect(windowPhase(view({ kind: "OPEN", since: "x", leftMinutes: 0, closesAt: "00:00", markId: "m" }), new Date())).toBeNull();
    expect(windowPhase(view({ kind: "SKIPPED", skipId: "s" }), new Date())).toBeNull();
    expect(windowPhase(view({ kind: "PAUSED", line: "" }), new Date())).toBeNull();
    expect(windowPhase(view(planned), new Date(2026, 10, 16, 1, 0))).toBeNull();
  });
});

describe("L16e · copy", () => {
  it("facts only: no failure words, no blame, no physiology claims, never narrow or skip", () => {
    const text = [floorLine(120, 4), floorLine(10, 1), opensLine("16:00", 120), opensLine("16:00", null), alertLine("16:00", 0),
      "WIDEN TODAY +1 H", "WIDEN TODAY +2 H", "PROTEIN FIRST", "USUAL ORDER", "Today's window is 1 hour wider. Only today.",
      "Eating window soon"].join(" ");
    expect(text).not.toMatch(/fail|miss|behind|should|must|bad|cheat|guilt|blame|muscle|catabol|metaboli|insulin|ketosis|burn|anabolic|narrow|skip|shorter|instead of eating/i);
    expect(opensLine("16:00", 120)).toBe("Window opens at 16:00. 120 g protein to go.");
  });
});
