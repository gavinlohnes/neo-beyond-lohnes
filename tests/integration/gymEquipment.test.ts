import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "../../src/persistence/db";
import { startDay } from "../../src/application/commands";
import { startWorkout } from "../../src/application/trainCommands";
import { createCustomExercise } from "../../src/application/exerciseLibraryCommands";
import { getOneOffRoutineDraft, getRoutineSwapOptions, getSwapSuggestions } from "../../src/application/workoutChanges";
import { describeMissingEquipment, getMissingEquipment, GYM_EQUIPMENT_KEY, setMissingEquipment } from "../../src/application/gymEquipment";
import { readTravellingSettings } from "../../src/persistence/settingsTransfer";

/** GRAYSON-GYM-EQUIPMENT-001: SWAP leaves out library moves using equipment his gym doesn't have. Synthetic data only. */
beforeEach(async () => {
  localStorage.clear();
  await db.open();
  await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
});
afterEach(() => localStorage.clear());

async function liveA() {
  const day = await startDay();
  return startWorkout(day.id, "A", "STANDARD", { overrideConfirmed: true });
}
const equipmentOf = (list: readonly { equipment: string }[]) => list.map((s) => s.equipment);

describe("GRAYSON-GYM-EQUIPMENT-001", () => {
  it("with nothing marked, SWAP's suggestions are exactly today's; marking Barbell drops library barbell moves", async () => {
    const session = await liveA();
    const before = await getSwapSuggestions(session.id, "machine-chest-press");
    setMissingEquipment([]);
    expect(await getSwapSuggestions(session.id, "machine-chest-press")).toEqual(before);
    expect(equipmentOf(before.suggestions)).toContain("Barbell");
    setMissingEquipment(["Barbell"]);
    const after = await getSwapSuggestions(session.id, "machine-chest-press");
    expect(after.suggestions.length).toBeGreaterThan(0);
    expect(equipmentOf(after.suggestions)).not.toContain("Barbell");
    expect((await getRoutineSwapOptions("machine-chest-press", new Set())).map((s) => s.equipment)).not.toContain("Barbell");
  });

  it("his own barbell exercise stays", async () => {
    const mine = await createCustomExercise({ name: "Smith Incline Press", muscleGroup: "Chest", equipment: "Barbell", repRangeLow: 8, repRangeHigh: 12 });
    setMissingEquipment(["Barbell", "Dumbbell", "Cable", "Machine"]);
    const options = await getRoutineSwapOptions("machine-chest-press", new Set());
    expect(options.map((s) => s.exerciseId)).toContain(mine.id);
  });

  it("a muscle group and a one-off routine's name don't change when Barbell is marked", async () => {
    const session = await liveA();
    const draftBefore = await getOneOffRoutineDraft(session.id);
    const groupBefore = (await getSwapSuggestions(session.id, "lib-barbell-bench-press")).muscleGroup;
    setMissingEquipment(["Barbell"]);
    expect(await getOneOffRoutineDraft(session.id)).toEqual(draftBefore);
    expect((await getSwapSuggestions(session.id, "lib-barbell-bench-press")).muscleGroup).toBe(groupBefore);
  });

  it("reads safely, in words, and stays on this phone (not in backups)", () => {
    localStorage.setItem(GYM_EQUIPMENT_KEY, "not json");
    expect(getMissingEquipment()).toEqual([]);
    localStorage.setItem(GYM_EQUIPMENT_KEY, JSON.stringify({ missing: ["Barbell", "Rocket", 7] }));
    expect(getMissingEquipment()).toEqual(["Barbell"]);
    expect(describeMissingEquipment([])).toBe("none");
    expect(describeMissingEquipment(["Barbell", "Kettlebell"])).toBe("Barbell, Kettlebell");
    setMissingEquipment([]);
    expect(localStorage.getItem(GYM_EQUIPMENT_KEY)).toBeNull();
    setMissingEquipment(["Barbell"]);
    expect(JSON.stringify(readTravellingSettings())).not.toContain(GYM_EQUIPMENT_KEY);
  });
});
