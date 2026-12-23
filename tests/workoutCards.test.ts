import { describe, expect, it } from "vitest";
import {
  cardsThatFit, describeCardMinutes, describeLastDone, describeWorkedGroups, fitsChip, nothingFitsLine, wholeMinutes,
} from "../src/domain/workout/workoutCards";
import type { MuscleGroup } from "../src/domain/workout/exerciseLibrary";
import { estimateWorkoutMinutes } from "../src/domain/workout/workoutTime";
import { stretchRoutineSeconds, type StretchRoutine } from "../src/domain/workout/stretchLibrary";
import { runningTotalSeconds } from "../src/domain/workout/runningPlan";

const groups: Record<string, MuscleGroup> = { press: "Chest", fly: "Chest", row: "Back", curl: "Arms", squat: "Legs", plank: "Core" };
const groupOf = (id: string) => groups[id] ?? null;

describe("GRAYSON-WORKOUT-CARDS-001 card minutes", () => {
  it("strength uses the workout estimate (5-minute steps); stretch and run round to whole minutes", () => {
    const routine = [{ exerciseId: "press", name: "Press", sets: 3, repRangeLow: 8, repRangeHigh: 12, incrementLbs: 5 }];
    expect(estimateWorkoutMinutes(routine, () => 90)).toBe(5);
    const stretch: StretchRoutine = { id: "s", name: "Stretch", steps: [{ stretchId: "neck-side", holdSeconds: 45, bothSides: true, rounds: 2 }] };
    expect(stretchRoutineSeconds(stretch)).toBe(90);
    expect(wholeMinutes(stretchRoutineSeconds(stretch))).toBe(2);
    expect(wholeMinutes(runningTotalSeconds([{ kind: "RUN", seconds: 600 }, { kind: "WALK", seconds: 290 }] as never))).toBe(15);
    expect(wholeMinutes(20)).toBe(1);
    expect(wholeMinutes(0)).toBeNull();
  });

  it("says Time unknown when the estimate is null (an empty routine)", () => {
    expect(describeCardMinutes(estimateWorkoutMinutes([], () => 90))).toBe("Time unknown");
    expect(describeCardMinutes(45)).toBe("about 45 min");
  });
});

describe("GRAYSON-WORKOUT-CARDS-001 what it works", () => {
  const ex = (exerciseId: string, sets: number) => ({ exerciseId, sets });

  it("lists up to three groups by set count, most first, in sentence case", () => {
    expect(describeWorkedGroups([ex("row", 3), ex("press", 3), ex("fly", 3), ex("curl", 2), ex("squat", 1)], groupOf)).toBe("Chest, back, arms");
  });

  it("keeps the routine's order on a tie and leaves ungrouped exercises out of the count", () => {
    expect(describeWorkedGroups([ex("squat", 3), ex("mystery", 9), ex("plank", 3)], groupOf)).toBe("Legs, core");
  });

  it("says Strength when no exercise has a group", () => {
    expect(describeWorkedGroups([ex("mystery", 3)], groupOf)).toBe("Strength");
    expect(describeWorkedGroups([], groupOf)).toBe("Strength");
  });
});

describe("GRAYSON-WORKOUT-CARDS-001 the I have chips", () => {
  const cards = [
    { name: "Workout A", minutes: 45 },
    { name: "Workout B", minutes: 25 },
    { name: "After shift", minutes: 12 },
    { name: "Empty routine", minutes: null },
  ];

  it("Any shows every card; a chip shows only cards whose minutes fit, never Time unknown", () => {
    expect(cardsThatFit(cards, null)).toHaveLength(4);
    expect(cardsThatFit(cards, 25).map((c) => c.name)).toEqual(["Workout B", "After shift"]);
    expect(cardsThatFit(cards, 15).map((c) => c.name)).toEqual(["After shift"]);
    expect(fitsChip(null, 60)).toBe(false);
    expect(fitsChip(null, null)).toBe(true);
  });

  it("names the shortest workout when nothing fits", () => {
    expect(nothingFitsLine([{ name: "Workout A", minutes: 45 }, { name: "Stretch", minutes: 20 }], 15))
      .toBe("Nothing fits in 15 minutes. The shortest is Stretch, about 20 min.");
    expect(nothingFitsLine([{ name: "Empty", minutes: null }], 15)).toBe("Nothing fits in 15 minutes.");
    expect(nothingFitsLine(cards, 15)).toBeNull();
    expect(nothingFitsLine(cards, null)).toBeNull();
    expect(nothingFitsLine([], 15)).toBeNull();
  });
});

describe("GRAYSON-WORKOUT-CARDS-001 last done", () => {
  it("reads Done tonight, a weekday within the week, a date before that, or Not done yet", () => {
    expect(describeLastDone("2026-12-13", "2026-12-13")).toEqual({ text: "Done tonight", today: true });
    expect(describeLastDone("2026-12-10", "2026-12-13")).toEqual({ text: "Last done Thu", today: false });
    expect(describeLastDone("2026-12-07", "2026-12-13")).toEqual({ text: "Last done Mon", today: false });
    expect(describeLastDone("2026-12-02", "2026-12-13")).toEqual({ text: "Last done Dec 2", today: false });
    expect(describeLastDone(null, "2026-12-13")).toEqual({ text: "Not done yet", today: false });
  });
});
