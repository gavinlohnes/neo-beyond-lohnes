import { describe, expect, it } from "vitest";
import { usualWorkoutTimes } from "../src/application/pastWorkoutQueries";

/** GRAYSON-POLISH-001 FP-T2: LOG A PAST WORKOUT starts at his usual training hour, not 18:00. Local times. */
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).toISOString();
const done = (day: number, hour: number, minute: number, lengthMin: number, status = "COMPLETED") => {
  const startedAt = at(day, hour, minute);
  return { status, startedAt, endedAt: new Date(Date.parse(startedAt) + lengthMin * 60000).toISOString() };
};
const now = new Date(2026, 11, 13, 12);

describe("usualWorkoutTimes (FP-T2)", () => {
  it("with no finished workouts, 18:00 to 19:00 as before", () => {
    expect(usualWorkoutTimes([], now)).toEqual({ startHHMM: "18:00", endHHMM: "19:00" });
    expect(usualWorkoutTimes([{ status: "ACTIVE", startedAt: at(12, 6) }], now)).toEqual({ startHHMM: "18:00", endHHMM: "19:00" });
  });

  it("takes the half hour he starts at most often and his middle length", () => {
    const sessions = [done(12, 6, 40, 52), done(10, 6, 35, 48), done(9, 6, 50, 61), done(8, 17, 5, 30)];
    // 06:40, 06:35 and 06:50 round to 06:30, 06:30 and 07:00; 06:30 wins. Lengths 30, 48, 52, 61: the middle is 48, so 50.
    expect(usualWorkoutTimes(sessions, now)).toEqual({ startHHMM: "06:30", endHHMM: "07:20" });
  });

  it("the newest wins a tie, a long one is capped at 3 hours, and it may end past midnight", () => {
    expect(usualWorkoutTimes([done(12, 23, 30, 600), done(11, 7, 0, 600)], now)).toEqual({ startHHMM: "23:30", endHHMM: "02:30" });
  });

  it("counts PARTIAL, leaves out stopped workouts and anything older than 60 days", () => {
    const old = { status: "COMPLETED", startedAt: new Date(2026, 8, 1, 9).toISOString(), endedAt: new Date(2026, 8, 1, 10).toISOString() };
    expect(usualWorkoutTimes([done(12, 7, 0, 45, "PARTIAL"), done(11, 19, 0, 45, "ABANDONED"), old, old], now)).toEqual({ startHHMM: "07:00", endHHMM: "07:45" });
  });
});
