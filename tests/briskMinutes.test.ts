import { describe, expect, it } from "vitest";
import type { ActivityHour, Period } from "../src/domain/health/activityImport";
import { briskByPeriod, briskGoalDays, briskMinutesAt, coarsePercent, periodsBetween } from "../src/domain/health/briskMinutes";

const H = 3600_000;
const day0 = Date.parse("2026-12-07T22:30:00Z"); // a 16:30 Chicago lived-day start
const hour = (offsetHours: number, fields: Partial<ActivityHour> = {}): ActivityHour => {
  const start = day0 + offsetHours * H;
  return { startTime: new Date(start).toISOString().replace(".000Z", "Z"), endTime: new Date(start + H).toISOString().replace(".000Z", "Z"),
    zoneOffsetSeconds: -21600, steps: 1000, heartRateMinBpm: null, heartRateAvgBpm: null, heartRateMaxBpm: null, ...fields };
};
const periods: Period[] = [0, 1, 2].map((i) => ({ dayId: `day-${i}`, from: day0 + i * 24 * H, to: day0 + (i + 1) * 24 * H }));

describe("GRAYSON-BRISK-001 slice B: brisk minutes per lived day", () => {
  it("reads the minutes at his cadence from the five the Bridge sends", () => {
    const h = hour(0, { briskMinutesAt: [14, 12, 6, 2, 0], stepsTooCoarse: 0 });
    expect(briskMinutesAt(h, 90)).toBe(14);
    expect(briskMinutesAt(h, 100)).toBe(12);
    expect(briskMinutesAt(h, 130)).toBe(0);
    expect(briskMinutesAt(hour(0), 100)).toBeNull(); // schema 1 or 2 row
    expect(briskMinutesAt(hour(0, { briskMinutesAt: null, stepsTooCoarse: 300 }), 100)).toBeNull();
  });
  it("totals a lived day and keeps a day with no counted hour missing, not zero", () => {
    const hours = [
      hour(1, { briskMinutesAt: [8, 6, 0, 0, 0], stepsTooCoarse: 0 }),
      hour(5, { briskMinutesAt: [5, 5, 5, 0, 0], stepsTooCoarse: 200 }),
      hour(30, { briskMinutesAt: null, stepsTooCoarse: 1000 }),
      hour(50), // an older file's hour
    ];
    const [first, second, third] = briskByPeriod(periods, hours, day0 + 60 * H, 100);
    expect(first).toMatchObject({ minutes: 11, partial: false, readSteps: 2000, tooCoarse: 200 });
    expect(second).toMatchObject({ minutes: null, readSteps: 1000, tooCoarse: 1000 });
    expect(third).toMatchObject({ minutes: null, partial: true, readSteps: 0, tooCoarse: 0 });
    expect(coarsePercent(first!)).toBe(10);
    expect(coarsePercent(second!)).toBe(100);
    expect(coarsePercent(third!)).toBeNull();
  });
  it("an hour counted with no brisk minutes is zero, not missing", () => {
    expect(briskByPeriod(periods, [hour(2, { briskMinutesAt: [0, 0, 0, 0, 0], stepsTooCoarse: 0 })], day0, 100)[0]!.minutes).toBe(0);
  });
  it("changing the cadence changes the number", () => {
    const hours = [hour(1, { briskMinutesAt: [20, 12, 4, 0, 0], stepsTooCoarse: 0 })];
    expect(briskByPeriod(periods, hours, day0, 100)[0]!.minutes).toBe(12);
    expect(briskByPeriod(periods, hours, day0, 110)[0]!.minutes).toBe(4);
  });
  it("counts the days that reached the goal, out of measured and all days", () => {
    const hours = [hour(1, { briskMinutesAt: [12, 12, 0, 0, 0], stepsTooCoarse: 0 }), hour(25, { briskMinutesAt: [9, 9, 0, 0, 0], stepsTooCoarse: 0 })];
    expect(briskGoalDays(briskByPeriod(periods, hours, day0 + 80 * H, 100), 10)).toEqual({ reached: 1, measured: 2, days: 3 });
    expect(briskGoalDays(briskByPeriod(periods, hours, day0 + 80 * H, 100), 9)).toEqual({ reached: 2, measured: 2, days: 3 });
  });
  it("splits a span into lived days with their own 16:30 edges", () => {
    const days = [0, 1, 2, 3, 4, 5, 6].map((i) => ({ id: `day-${i}`, startedAt: new Date(day0 + i * 24 * H).toISOString() }));
    const week = periodsBetween(days, day0, day0 + 7 * 24 * H);
    expect(week).toHaveLength(7);
    expect(week[0]).toEqual({ dayId: "day-0", from: day0, to: day0 + 24 * H });
    expect(week.at(-1)!.to).toBe(day0 + 7 * 24 * H);
    // With no BEYOND days, a week still has 7 days, stepped from its own 16:30 start.
    const bare = periodsBetween([], day0, day0 + 7 * 24 * H);
    expect(bare).toHaveLength(7);
    expect(bare.every((p, i) => p.dayId === null && p.from === day0 + i * 24 * H)).toBe(true);
    // A day that starts mid-week (an early shift) keeps its own edge.
    const early = periodsBetween([{ id: "early", startedAt: new Date(day0 + 3 * 24 * H - 2 * H).toISOString() }], day0, day0 + 7 * 24 * H);
    expect(early.find((p) => p.dayId === "early")).toEqual({ dayId: "early", from: day0 + 3 * 24 * H - 2 * H, to: day0 + 4 * 24 * H - 2 * H });
  });
});
