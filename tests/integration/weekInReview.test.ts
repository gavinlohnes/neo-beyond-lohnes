import { describe, expect, it } from "vitest";
import { goalRow, nightsRow, weekHeadlineLine, type WeekCell } from "../../src/application/weekInReview";
import type { WeeklyDashboard } from "../../src/application/weeklyDashboardQueries";
import type { NightFacts } from "../../src/application/nightNotices";

/** GRAYSON-WEEKLY-REVIEW-V2-001 (Gavin, 2026-12-28 "Build v2"): the WEEK IN REVIEW rows, facts only. */
const dash = (lbs: number[][]): WeeklyDashboard => ({
  rows: lbs.map((ws, i) => ({ start: `2026-10-${12 + i}T21:30:00.000Z`, dayIds: [`d${i}`], context: "WORK", weights: ws.map((x) => ({ dayId: `d${i}`, lbs: x, at: "", rootId: "" })), ambiguousSleep: false, sessions: 0 })),
} as unknown as WeeklyDashboard);
const NEVER = /on track|score|grade|streak|should|great|good|bad|poor/i;

describe("GOAL", () => {
  it("gives the week average, weigh-ins above the goal, the change on last week and the pace range", () => {
    const g = goalRow(170, dash([[172.4], [], [171.0], [169.6]]), dash([[174], [173]]))!;
    expect(g).toMatchObject({ goalLbs: 170, weekAvg: 171, lastWeekAvg: 173.5, weighIns: 3, above: 2, downBy: 2.5, pace: { low: 0.9, high: 1.7 } });
  });
  it("says nothing without a goal, and leaves the change out without last week's weigh-ins", () => {
    expect(goalRow(undefined, dash([[172]]), null)).toBeNull();
    expect(goalRow(170, dash([[172]]), dash([[]]))).toMatchObject({ weekAvg: 172, downBy: undefined });
    expect(goalRow(170, dash([[]]), null)).toMatchObject({ weekAvg: undefined, weighIns: 0, pace: undefined });
  });
});

describe("NIGHTS", () => {
  const n = (o: Partial<NightFacts>): NightFacts => ({ dayId: "d", scheduledEnd: null, endedAt: null, tag: null, sleepHours: undefined, protein: undefined, ...o });
  it("counts worked, busy, out on time of the marked ones, and the latest out", () => {
    const end = (d: number) => new Date(2026, 9, d, 6).toISOString();
    const out = (d: number, m: number) => new Date(2026, 9, d, 6, m).toISOString();
    expect(nightsRow([
      n({ tag: "BUSY", scheduledEnd: end(13), endedAt: out(13, 40) }),
      n({ scheduledEnd: end(14), endedAt: out(14, 3) }),
      n({ tag: "BUSY" }),
    ])).toEqual({ worked: 3, busy: 2, withEnd: 2, onTime: 1, latestOut: "06:40" });
    expect(nightsRow([])).toEqual({ worked: 0, busy: 0, withEnd: 0, onTime: 0, latestOut: undefined });
  });
});

describe("the headline", () => {
  const c = (o: Partial<WeekCell>): WeekCell => ({ date: "2026-10-12", context: "WORK", dayId: "d", busy: false, lifts: 0, runs: 0, ...o });
  it("is plain counts", () => {
    expect(weekHeadlineLine([c({ lifts: 2 }), c({ runs: 1 }), c({ lifts: 1 })], 6.44)).toBe("Slept 6.4 h on average · 3 lifts, 1 run.");
    expect(weekHeadlineLine([c({})], undefined)).toBe("No sleep recorded · no workouts recorded.");
    expect(weekHeadlineLine([c({ lifts: 2 })], 7)).not.toMatch(NEVER);
  });
});
