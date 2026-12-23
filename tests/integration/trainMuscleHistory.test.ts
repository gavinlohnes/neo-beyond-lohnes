import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { startDay } from "../../src/application/commands";
import { startWorkout, logSet, skipSet, undoLastSet, completeWorkout } from "../../src/application/trainCommands";
import { getTrainHome } from "../../src/application/trainHomeQueries";

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 12, 18));
  await db.open();
});
afterEach(() => {
  db.close();
  vi.useRealTimers();
});

it("counts partial workouts across the shift boundary without crediting swaps, skips or undo", async () => {
  const { id } = await startDay();
  const s = await startWorkout(id, "A", "STANDARD");
  await logSet(id, s.id, "leg-press", 1, 90, 10);
  await logSet(id, s.id, "pec-deck", 1, 20, 8, undefined, { setKind: "WARMUP" });
  await skipSet(id, s.id, "pec-deck", 1);
  await logSet(id, s.id, "machine-chest-press", 1, 45, 8, "Something else");
  vi.advanceTimersByTime(60000);
  await logSet(id, s.id, "lat-pulldown", 1, 60, 8);
  await undoLastSet(id, s.id);
  expect((await getTrainHome()).muscles).toEqual(new Map());
  await completeWorkout(id, s.id, "STANDARD", "PARTIAL");
  for (const [date, age] of [[new Date(2026, 9, 13, 2), 0], [new Date(2026, 9, 13, 17), 1], [new Date(2026, 9, 14, 17), 2]] as const) {
    expect((await getTrainHome(date)).muscles).toEqual(new Map([["Legs", age]]));
  }
});
