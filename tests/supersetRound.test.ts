import { describe, expect, it } from "vitest";
import { afterSupersetSet, nextSetDue, supersetCue, todaySupersetGroups, type RoundExercise } from "../src/ui/screens/train/supersetRound";
import { swapSlots } from "../src/application/workoutChanges";

/**
 * GRAYSON-SUPERSETS-001 (PR A): supersets come up by themselves. Bench press is paired with seated row in every routine
 * here unless a test says otherwise.
 */
const ex = (exerciseId: string, supersetWithNext?: boolean, sets = 3): RoundExercise =>
  ({ exerciseId, sets, ...(supersetWithNext ? { supersetWithNext: true } : {}) });
const routine = [ex("bench", true), ex("row"), ex("press"), ex("curl")];
/** Logged working set numbers per exercise. */
const logged = (done: Record<string, number[]>) => (id: string) => new Set(done[id] ?? []);

describe("todaySupersetGroups", () => {
  it("finds the routine's pair, and a circuit of three", () => {
    expect(todaySupersetGroups(routine, routine)).toEqual([["bench", "row"]]);
    const circuit = [ex("a", true), ex("b", true), ex("c"), ex("d")];
    expect(todaySupersetGroups(circuit, circuit)).toEqual([["a", "b", "c"]]);
  });

  it("a REDUCED cut that leaves bench last pairs it with nothing", () => {
    expect(todaySupersetGroups([ex("press"), ex("bench", true)], routine)).toEqual([]);
  });

  it("an exercise added after bench doesn't pair with it", () => {
    expect(todaySupersetGroups([ex("bench", true), ex("added"), ex("row"), ex("press")], routine)).toEqual([]);
  });

  it("removing the seated row leaves bench on its own", () => {
    expect(todaySupersetGroups([ex("bench", true), ex("press"), ex("curl")], routine)).toEqual([]);
  });

  it("swapping one of a pair keeps the pair, with or without its done sets kept", () => {
    const slotOf = swapSlots([{ kind: "SWAP", fromExerciseId: "row", exercise: { exerciseId: "cable", name: "Cable row", sets: 3, repRangeLow: 8, repRangeHigh: 12, incrementLbs: 5 } } as never]);
    expect(todaySupersetGroups([ex("bench", true), ex("cable"), ex("press")], routine, slotOf)).toEqual([["bench", "cable"]]);
    // The kept sets leave both: the seated row at its sets done, then the cable row.
    expect(todaySupersetGroups([ex("bench", true), ex("row", false, 1), ex("cable"), ex("press")], routine, slotOf)).toEqual([["bench", "row", "cable"]]);
  });

  it("a swap of a swap still maps back to the routine's slot", () => {
    const one = { kind: "SWAP", fromExerciseId: "row", exercise: { exerciseId: "cable" } };
    const two = { kind: "SWAP", fromExerciseId: "cable", exercise: { exerciseId: "db" } };
    expect(swapSlots([one, two] as never)).toEqual({ cable: "row", db: "row" });
  });
});

describe("afterSupersetSet", () => {
  const pair = [ex("bench", true), ex("row")];

  it("after bench, the seated row comes up; after the seated row, the round ends and bench is back", () => {
    expect(afterSupersetSet(pair, logged({ bench: [1] }), "bench", 1)).toEqual({ kind: "PARTNER", exerciseId: "row", setNumber: 1 });
    expect(afterSupersetSet(pair, logged({ bench: [1], row: [1] }), "row", 1)).toEqual({ kind: "ROUND_END", exerciseId: "bench", setNumber: 2 });
  });

  it("the last round ends the group: plan order again", () => {
    expect(afterSupersetSet(pair, logged({ bench: [1, 2, 3], row: [1, 2, 3] }), "row", 3)).toBeNull();
  });

  it("a circuit of three with 4/4/3 sets goes round, and the two left carry on", () => {
    const circuit = [ex("a", true, 4), ex("b", true, 4), ex("c", false, 3)];
    expect(afterSupersetSet(circuit, logged({ a: [1] }), "a", 1)?.exerciseId).toBe("b");
    expect(afterSupersetSet(circuit, logged({ a: [1], b: [1] }), "b", 1)?.exerciseId).toBe("c");
    expect(afterSupersetSet(circuit, logged({ a: [1], b: [1], c: [1] }), "c", 1)).toEqual({ kind: "ROUND_END", exerciseId: "a", setNumber: 2 });
    const r3 = { a: [1, 2, 3], b: [1, 2, 3], c: [1, 2, 3] };
    expect(afterSupersetSet(circuit, logged(r3), "c", 3)).toEqual({ kind: "ROUND_END", exerciseId: "a", setNumber: 4 });
    expect(afterSupersetSet(circuit, logged({ ...r3, a: [1, 2, 3, 4] }), "a", 4)).toEqual({ kind: "PARTNER", exerciseId: "b", setNumber: 4 });
    // b's fourth set ends the round, and the group with it.
    expect(afterSupersetSet(circuit, logged({ a: [1, 2, 3, 4], b: [1, 2, 3, 4], c: [1, 2, 3] }), "b", 4)).toBeNull();
  });

  it("once only one has sets left, it carries on alone", () => {
    const uneven = [ex("bench", true, 4), ex("row", false, 3)];
    expect(afterSupersetSet(uneven, logged({ bench: [1, 2, 3], row: [1, 2, 3] }), "row", 3)).toEqual({ kind: "ROUND_END", exerciseId: "bench", setNumber: 4 });
    expect(afterSupersetSet(uneven, logged({ bench: [1, 2, 3, 4], row: [1, 2, 3] }), "bench", 4)).toBeNull();
    expect(afterSupersetSet([ex("bench", true, 5), ex("row", false, 3)], logged({ bench: [1, 2, 3, 4], row: [1, 2, 3] }), "bench", 4)).toBeNull();
  });

  it("after a jump away and back, the group picks up at the next set due", () => {
    const circuit = [ex("a", true), ex("b", true), ex("c")];
    // He did a's first set, then jumped to c: b still owes round 1, so it comes up.
    expect(afterSupersetSet(circuit, logged({ a: [1], c: [1] }), "c", 1)).toEqual({ kind: "PARTNER", exerciseId: "b", setNumber: 1 });
  });

  it("a drop on bench after the seated row's set ends the round: bench's next set", () => {
    expect(afterSupersetSet(pair, logged({ bench: [1], row: [1] }), "bench", 1)).toEqual({ kind: "ROUND_END", exerciseId: "bench", setNumber: 2 });
  });

  it("an exercise outside the group gets nothing", () => {
    expect(afterSupersetSet(pair, logged({}), "press", 1)).toBeNull();
  });
});

describe("supersetCue and nextSetDue", () => {
  const pair = [ex("bench", true), ex("row")];

  it("then the seated row on bench, back to bench on the seated row, nothing once only one is left", () => {
    expect(supersetCue(pair, logged({}), "bench")).toEqual({ kind: "THEN", exerciseId: "row" });
    expect(supersetCue(pair, logged({ bench: [1] }), "row")).toEqual({ kind: "BACK_TO", exerciseId: "bench" });
    expect(supersetCue(pair, logged({ bench: [1, 2, 3] }), "row")).toBeNull();
  });

  it("the next set due skips the ones logged", () => {
    expect(nextSetDue(ex("bench"), new Set([1, 3]))).toBe(2);
    expect(nextSetDue(ex("bench"), new Set([1, 2, 3]))).toBeNull();
  });
});
