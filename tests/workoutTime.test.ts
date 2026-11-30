import { describe, expect, it } from "vitest";
import { estimateWorkoutMinutes, plausibleWorkoutMinutes } from "../src/domain/workout/workoutTime";
import type { ExercisePrescription } from "../src/domain/workout/types";

const exercise: ExercisePrescription = {
  exerciseId: "press", name: "Press", sets: 3, repRangeLow: 8, repRangeHigh: 12, incrementLbs: 5,
};

describe("workout display time", () => {
  it("includes setup and rest between sets, using routine rests ahead of remembered rests", () => {
    expect(estimateWorkoutMinutes([], () => 90)).toBeNull();
    expect(estimateWorkoutMinutes([exercise], () => 90)).toBe(5);
    expect(estimateWorkoutMinutes([{ ...exercise, sets: 6 }], () => 90)).toBe(15);
    expect(estimateWorkoutMinutes([{ ...exercise, restSeconds: 300 }], () => 90)).toBe(15);
  });

  it("uses timed targets and skips the rest after the final set", () => {
    expect(estimateWorkoutMinutes([{ ...exercise, sets: 2, measure: "TIME", targetSec: 240 }], () => 90)).toBe(10);
  });

  it("rejects implausible and missing times and keeps a measured duration", () => {
    const start = "2026-09-01T16:00:00Z";
    expect(plausibleWorkoutMinutes(start, "2026-09-01T16:01:00Z", 11)).toBeNull();
    expect(plausibleWorkoutMinutes(start, null, 11)).toBeNull();
    expect(plausibleWorkoutMinutes(start, "2026-09-01T16:45:10Z", 11)).toBe(45);
  });
});
