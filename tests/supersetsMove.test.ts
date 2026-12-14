import { describe, expect, it } from "vitest";
import { moveGroup, projectWorkoutPlan, routineStillToAsk, type WorkoutPlanChange } from "../src/domain/workout/workoutChanges";
import { parseWorkoutPlanChangedPayload } from "../src/persistence/workoutTemplateValidation";
import { describeEvent } from "../src/ui/screens/history/historyCopy";
import type { ExercisePrescription } from "../src/domain/workout/types";

/**
 * GRAYSON-SUPERSETS-001 (PR B): DO NEXT and DO LAST move an exercise (its whole superset group) in today's workout.
 * Bench press is paired with seated row in every routine here unless a test says otherwise.
 */
const ex = (exerciseId: string, supersetWithNext?: boolean): ExercisePrescription =>
  ({ exerciseId, name: exerciseId, sets: 3, repRangeLow: 8, repRangeHigh: 12, incrementLbs: 5, ...(supersetWithNext ? { supersetWithNext: true } : {}) });
const routine = [ex("bench", true), ex("row"), ex("press"), ex("curl")];
const move = (exerciseId: string, afterExerciseId: string | null): WorkoutPlanChange => ({ kind: "MOVE", exerciseId, afterExerciseId });
const shape = (list: readonly ExercisePrescription[]) => list.map((e) => `${e.exerciseId}${e.supersetWithNext ? "+" : ""}`);
const today = (changes: WorkoutPlanChange[], base = routine) => shape(projectWorkoutPlan(base, routine, changes).today);
const did = (...ids: string[]) => ids.map((exerciseId, i) => ({ exerciseId, recordedAt: `2026-12-13T02:${String(10 + i).padStart(2, "0")}:00.000Z` }));

describe("MOVE in today's plan", () => {
  it("DO LAST puts curl at the end, DO NEXT puts it after the group he's on", () => {
    expect(today([move("press", "curl")])).toEqual(["bench+", "row", "curl", "press"]);
    expect(today([move("curl", "row")])).toEqual(["bench+", "row", "curl", "press"]);
    expect(today([move("curl", null)])).toEqual(["curl", "bench+", "row", "press"]);
  });

  it("a superset group moves together, whichever of its exercises is named", () => {
    expect(today([move("row", "curl")])).toEqual(["press", "curl", "bench+", "row"]);
    expect(today([move("bench", "curl")])).toEqual(["press", "curl", "bench+", "row"]);
  });

  it("nothing lands inside a group: after bench means after the seated row", () => {
    expect(today([move("curl", "bench")])).toEqual(["bench+", "row", "curl", "press"]);
  });

  it("an unknown id, or a move inside its own group, changes nothing", () => {
    expect(today([move("gone", "curl")])).toEqual(shape(routine));
    expect(today([move("press", "gone")])).toEqual(shape(routine));
    expect(today([move("bench", "row")])).toEqual(shape(routine));
  });

  it("a REDUCED day's cut flag pairs nothing new after a move", () => {
    // The cut left bench last, still flagged in today's base.
    expect(today([move("press", null)], [ex("press"), ex("bench", true)])).toEqual(["press", "bench"]);
    expect(today([move("bench", null)], [ex("press"), ex("bench", true)])).toEqual(["bench", "press"]);
  });

  it("the routine doesn't change", () => {
    expect(shape(projectWorkoutPlan(routine, routine, [move("press", "curl")]).routine)).toEqual(shape(routine));
  });

  it("moveGroup keeps the list as it was when nothing moves", () => {
    expect(moveGroup([ex("a"), ex("b")], "a", "b").map((e) => e.exerciseId)).toEqual(["b", "a"]);
    expect(moveGroup([ex("a"), ex("b")], "c", "b").map((e) => e.exerciseId)).toEqual(["a", "b"]);
  });
});

describe("the end card after a move", () => {
  const ask = (changes: WorkoutPlanChange[], sets: ReturnType<typeof did>) => routineStillToAsk(routine, changes, sets, () => true);

  it("a move he didn't follow asks nothing", () => {
    expect(ask([move("press", "curl")], did("bench", "row", "press", "curl"))).toBeNull();
  });

  it("a move he followed saves the order done, the pair kept", () => {
    expect(shape(ask([move("press", "curl")], did("bench", "row", "curl", "press"))!)).toEqual(["bench+", "row", "curl", "press"]);
    expect(shape(ask([move("bench", "curl")], did("press", "curl", "bench", "row"))!)).toEqual(["press", "curl", "bench+", "row"]);
  });
});

describe("what's stored and shown", () => {
  it("a MOVE parses, first included; a bad one is skipped", () => {
    expect(parseWorkoutPlanChangedPayload({ commandId: "c", sessionId: "s", change: move("press", "curl") })?.change).toEqual(move("press", "curl"));
    expect(parseWorkoutPlanChangedPayload({ commandId: "c", sessionId: "s", change: move("press", null) })?.change).toEqual(move("press", null));
    expect(parseWorkoutPlanChangedPayload({ commandId: "c", sessionId: "s", change: { kind: "MOVE", exerciseId: "press" } })).toBeNull();
  });

  it("History names the move", () => {
    const event = (change: WorkoutPlanChange) => ({ type: "WORKOUT_PLAN_CHANGED", payload: { commandId: "c", sessionId: "s", change } }) as unknown as Parameters<typeof describeEvent>[0];
    const names = { press: "Leg Press", curl: "Triceps Pressdown" };
    expect(describeEvent(event(move("press", "curl")), names)).toBe("Moved Leg Press after Triceps Pressdown.");
    expect(describeEvent(event(move("press", null)), names)).toBe("Moved Leg Press to the start.");
  });
});
