import { describe, expect, it } from "vitest";
import { projectWorkoutPlan, routineToKeep, supersetGroups, type WorkoutPlanChange } from "../src/domain/workout/workoutChanges";
import type { ExercisePrescription } from "../src/domain/workout/types";

/**
 * GRAYSON-SUPERSETS-001 (PR K): KEEP FOR NEXT TIME never saves a superset pair he didn't make. Bench press is paired
 * with seated row in every routine here unless a test says otherwise.
 */
const ex = (exerciseId: string, supersetWithNext?: boolean): ExercisePrescription =>
  ({ exerciseId, name: exerciseId, sets: 3, repRangeLow: 8, repRangeHigh: 12, incrementLbs: 5, ...(supersetWithNext ? { supersetWithNext: true } : {}) });
const routine = [ex("bench", true), ex("row"), ex("press"), ex("curl")];
/** One working set each, in the order given. */
const did = (...ids: string[]) => ids.map((exerciseId, i) => ({ exerciseId, recordedAt: `2026-12-13T02:${String(10 + i).padStart(2, "0")}:00.000Z` }));
const keep = (changes: WorkoutPlanChange[], sets: ReturnType<typeof did>, base = routine) =>
  routineToKeep(base, projectWorkoutPlan(base, base, changes), sets);
const shape = (list: ExercisePrescription[] | null) => list?.map((e) => `${e.exerciseId}${e.supersetWithNext ? "+" : ""}`) ?? null;

describe("supersetGroups", () => {
  it("cuts pairs and circuits out of the list, and a flag on the last exercise pairs nothing", () => {
    const groups = supersetGroups([ex("a", true), ex("b", true), ex("c"), ex("d"), ex("e", true)]);
    expect(groups.map((g) => g.map((e) => e.exerciseId))).toEqual([["a", "b", "c"], ["d"], ["e"]]);
  });
});

describe("KEEP keeps a superset whole", () => {
  it("skipping the partner and doing the rest in order asks nothing (before: bench paired with press)", () => {
    expect(keep([], did("bench", "press", "curl"))).toBeNull();
  });

  it("skipping the partner and doing the next two the other way round keeps bench with the seated row", () => {
    expect(shape(keep([], did("bench", "curl", "press")))).toEqual(["bench+", "row", "curl", "press"]);
  });

  it("a group done around a jump stays in its own order, where its first done exercise fell", () => {
    expect(keep([], did("row", "press", "bench", "curl"))).toBeNull();
    expect(shape(keep([], did("press", "row", "bench", "curl")))).toEqual(["press", "bench+", "row", "curl"]);
  });

  it("a group not done at all goes after the ones done, still paired", () => {
    expect(shape(keep([], did("curl", "press")))).toEqual(["curl", "press", "bench+", "row"]);
  });

  it("a circuit of three moves as one", () => {
    const circuit = [ex("bench", true), ex("row", true), ex("press"), ex("curl")];
    expect(shape(keep([], did("curl", "press", "bench"), circuit))).toEqual(["curl", "bench+", "row+", "press"]);
  });

  it("a flag whose partner was removed drops, and an exercise added after it doesn't pair", () => {
    const removed: WorkoutPlanChange = { kind: "REMOVE", exerciseId: "row", keptSets: 0 };
    expect(shape(keep([removed], did("bench", "press", "curl")))).toEqual(["bench", "press", "curl"]);
    const plan = projectWorkoutPlan(routine, routine, [removed]);
    expect(shape(plan.today)).toEqual(["bench", "press", "curl"]);
    const added: WorkoutPlanChange = { kind: "ADD", exercise: ex("fly") };
    const last = [ex("bench"), ex("press", true), ex("row")];
    expect(shape(projectWorkoutPlan(last, last, [{ kind: "REMOVE", exerciseId: "row", keptSets: 0 }, added]).routine)).toEqual(["bench", "press", "fly"]);
  });

  it("a partner removed after its sets keeps the pair today, and leaves the routine unpaired", () => {
    const plan = projectWorkoutPlan(routine, routine, [{ kind: "REMOVE", exerciseId: "row", keptSets: 1 }]);
    expect(shape(plan.today)).toEqual(["bench+", "row", "press", "curl"]);
    expect(shape(plan.routine)).toEqual(["bench", "press", "curl"]);
  });

  it("a swapped partner still saves as a pair", () => {
    const swap: WorkoutPlanChange = { kind: "SWAP", fromExerciseId: "row", exercise: ex("cable-row"), keptSets: 0 };
    expect(shape(keep([swap], did("press", "cable-row", "bench", "curl")))).toEqual(["press", "bench+", "cable-row", "curl"]);
  });

  it("with no pairs, KEEP saves the order done as before", () => {
    const plain = [ex("bench"), ex("row"), ex("press"), ex("curl")];
    expect(shape(keep([], did("press", "bench"), plain))).toEqual(["press", "bench", "row", "curl"]);
  });
});
