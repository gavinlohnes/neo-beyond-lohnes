import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "../../src/persistence/db";
import { startDay } from "../../src/application/commands";
import { startWorkout } from "../../src/application/trainCommands";
import { createCustomExercise } from "../../src/application/exerciseLibraryCommands";
import { getRoutineSwapOptions, getSwapSuggestions } from "../../src/application/workoutChanges";
import { describeEasyOnJoints, EASY_ON_KEY, getEasyOnJoints, setEasyOnJoints } from "../../src/application/easyOn";
import { describeEasyOnHits, easyOnHits, JOINT_MAP_IDS, jointsLoadedBy } from "../../src/domain/workout/jointLoad";
import { rankSwapSuggestions, type SwapCandidate } from "../../src/domain/workout/workoutChanges";
import { EXERCISE_LIBRARY } from "../../src/domain/workout/exerciseLibrary";
import { buildHomeTwin } from "../../src/domain/workout/homeTwin";
import { proposeHomeTwin } from "../../src/application/homeTwin";
import { readTravellingSettings } from "../../src/persistence/settingsTransfer";

/** GRAYSON-EASY-ON-001: SWAP ranks moves that ask a lot of a marked joint last, tagged. Synthetic data only. */
beforeEach(async () => {
  localStorage.clear();
  await db.open();
  await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
});
afterEach(() => localStorage.clear());

const candidate = (exerciseId: string, equipment = "Machine", mine = false): SwapCandidate =>
  ({ exerciseId, name: exerciseId, muscleGroup: "Legs", equipment, repRangeLow: 8, repRangeHigh: 12, incrementLbs: 5, mine });

describe("the joint map", () => {
  it("names library and HOME moves, maps template ids, and every id is a real move", () => {
    expect(jointsLoadedBy("leg-press")).toEqual(["Knees"]);
    expect(jointsLoadedBy("lib-leg-curl")).toEqual([]);
    expect(jointsLoadedBy("custom-123")).toEqual([]);
    expect(jointsLoadedBy("home-diamond-push-up")).toEqual(["Wrists", "Elbows"]);
    const ids = new Set(EXERCISE_LIBRARY.map((e) => e.id));
    for (const id of JOINT_MAP_IDS) expect(ids.has(id), id).toBe(true);
    expect(easyOnHits("lib-back-squat", new Set(["Lower back"]))).toEqual(["Lower back"]);
    expect(easyOnHits("lib-back-squat", new Set())).toEqual([]);
    expect(describeEasyOnHits(["Knees"])).toBe("Asks a lot of your knees");
    expect(describeEasyOnHits(["Shoulders", "Elbows", "Wrists"])).toBe("Asks a lot of your shoulders, elbows and wrists");
  });
});

describe("the ranker", () => {
  it("without marks the order is exactly as before; with one, the move that loads it comes last and is tagged", () => {
    const candidates = [candidate("lib-leg-press"), candidate("lib-leg-curl"), candidate("lib-leg-extension"), candidate("lib-calf-raise", "Cable")];
    const base = { muscleGroup: "Legs", candidates, exclude: new Set<string>(), recentEquipment: new Set(["Machine"]), lastByExercise: new Map() };
    const before = rankSwapSuggestions(base);
    expect(rankSwapSuggestions({ ...base, easyOn: undefined })).toEqual(before);
    const marked = new Set(["Knees"]);
    const after = rankSwapSuggestions({ ...base, easyOn: (id) => easyOnHits(id, marked), limit: 4 });
    expect(after.map((s) => s.exerciseId)).toEqual(["lib-leg-curl", "lib-calf-raise", "lib-leg-extension", "lib-leg-press"]);
    expect(after.at(-1)?.easyOn).toEqual(["Knees"]);
    expect(after[0]!.easyOn).toBeUndefined();
  });
});

describe("the HOME twin", () => {
  it("picks a move that asks a lot of a marked joint only when nothing else fits; unmarked, it's as before", async () => {
    const homeMoves = [candidate("home-bodyweight-squat", "Bodyweight"), candidate("home-glute-step", "Bodyweight")];
    const input = { exercises: [{ exerciseId: "leg-press", name: "Leg Press", sets: 3, repRangeLow: 8, repRangeHigh: 12, incrementLbs: 10 }],
      groupOf: () => "Legs", homeMoves };
    expect(buildHomeTwin(input)[0]!.to!.exerciseId).toBe("home-bodyweight-squat");
    const marked = new Set(["Knees"]);
    expect(buildHomeTwin({ ...input, easyOn: (id) => easyOnHits(id, marked) })[0]!.to!.exerciseId).toBe("home-glute-step");
    // Every home leg move asks a lot of the knees, so Workout A's twin still gets one.
    setEasyOnJoints(["Knees"]);
    expect((await proposeHomeTwin("A")).map((r) => r.to?.name)).toEqual(["Incline Push-Up", "Incline Push-Up", "Bodyweight Squat", "Close-Grip Push-Up"]);
  });
});

describe("SWAP and the block review", () => {
  it("rank moves that ask a lot of a marked joint last; his own exercises are never tagged", async () => {
    const mine = await createCustomExercise({ name: "Belt Squat", muscleGroup: "Legs", equipment: "Machine", repRangeLow: 8, repRangeHigh: 12 });
    const day = await startDay();
    const session = await startWorkout(day.id, "A", "STANDARD", { overrideConfirmed: true });
    setEasyOnJoints(["Knees"]);
    const swap = await getSwapSuggestions(session.id, "leg-press");
    expect(swap.suggestions.length).toBeGreaterThan(0);
    // Knees marked: the knee-heavy moves fall behind the rest, so SWAP's three are all knee-friendly.
    expect(swap.suggestions.every((s) => !s.easyOn?.length)).toBe(true);
    expect(swap.suggestions.some((s) => jointsLoadedBy(s.exerciseId).includes("Knees"))).toBe(false);
    // With nothing marked, a knee-heavy move is among the block review's options; with Knees marked it falls to the end.
    setEasyOnJoints([]);
    const unmarked = await getRoutineSwapOptions("leg-press", new Set(), new Date());
    expect(unmarked.some((s) => jointsLoadedBy(s.exerciseId).includes("Knees"))).toBe(true);
    setEasyOnJoints(["Knees"]);
    const marked = await getRoutineSwapOptions("leg-press", new Set(), new Date());
    expect(marked.some((s) => s.easyOn?.length)).toBe(false);
    expect(marked.some((s) => jointsLoadedBy(s.exerciseId).includes("Knees"))).toBe(false);
    const options = await getRoutineSwapOptions("leg-press", new Set(), new Date());
    expect(options.find((s) => s.exerciseId === mine.id)?.easyOn).toBeUndefined();
    expect(options[0]?.easyOn).toBeUndefined();
  });

  it("the setting reads safely, says none, and stays on this phone", () => {
    localStorage.setItem(EASY_ON_KEY, "{bad");
    expect(getEasyOnJoints()).toEqual([]);
    localStorage.setItem(EASY_ON_KEY, JSON.stringify({ joints: ["Knees", "Ankles", 3] }));
    expect(getEasyOnJoints()).toEqual(["Knees"]);
    expect(describeEasyOnJoints([])).toBe("none");
    setEasyOnJoints([]);
    expect(localStorage.getItem(EASY_ON_KEY)).toBeNull();
    setEasyOnJoints(["Knees"]);
    expect(JSON.stringify(readTravellingSettings())).not.toContain(EASY_ON_KEY);
  });
});
