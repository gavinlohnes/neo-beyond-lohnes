import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { endDay, startDay } from "../../src/application/commands";
import { completeWorkout, logSet, skipSet, startWorkout } from "../../src/application/trainCommands";
import { getPerformedSets } from "../../src/application/trainQueries";
import { getTrainHome } from "../../src/application/trainHomeQueries";
import { describeWeekSets } from "../../src/ui/screens/train/MuscleHistory";
import { describeFineParts, FINE_PART_IDS, finePartOf } from "../../src/domain/workout/fineMuscle";
import { EXERCISE_LIBRARY } from "../../src/domain/workout/exerciseLibrary";

/**
 * GRAYSON-WEEKLY-SETS-001: working sets per muscle group, this lived week and last. Synthetic data only.
 * Oct 12 2026 is a Monday; a lived day turns at 16:30.
 */
const at = (day: number, hour: number, minute = 0) => new Date(2026, 9, day, hour, minute);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(5, 12));
  await db.open();
  await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
});
afterEach(() => {
  db.close();
  vi.useRealTimers();
});

type Step = (dayId: string, sessionId: string) => Promise<unknown>;
async function workout(start: Date, steps: Step[], status: "COMPLETED" | "PARTIAL" | null = "COMPLETED") {
  vi.setSystemTime(new Date(start.getTime() - 30 * 60000));
  const day = await startDay(new Date(start.getTime() - 30 * 60000).toISOString());
  vi.setSystemTime(start);
  const s = await startWorkout(day.id, "A", "STANDARD");
  for (const [i, step] of steps.entries()) {
    vi.setSystemTime(new Date(start.getTime() + (i + 1) * 60000));
    await step(day.id, s.id);
  }
  vi.setSystemTime(new Date(start.getTime() + 40 * 60000));
  if (status) await completeWorkout(day.id, s.id, "STANDARD", status);
  vi.setSystemTime(new Date(start.getTime() + 45 * 60000));
  if (status) await endDay(day.id);
  return s;
}
const set = (exerciseId: string, n: number, weight: number, reps: number, opts?: Parameters<typeof logSet>[7], sub?: string): Step =>
  (d, s) => logSet(d, s, exerciseId, n, weight, reps, sub, opts);

describe("GRAYSON-WEEKLY-SETS-001", () => {
  it("counts this week and last by the workout's lived week; a 01:00 Monday start after a Sunday night is last week", async () => {
    // Sunday night's workout starting 01:00 Monday Oct 12 belongs to lived Sunday Oct 11: last week.
    await workout(at(12, 1), [set("leg-press", 1, 90, 10), set("leg-press", 2, 90, 10)]);
    // This week: Tuesday.
    await workout(at(13, 18), [set("leg-press", 1, 95, 10), set("machine-chest-press", 1, 45, 10)]);
    const home = await getTrainHome(at(14, 17));
    expect(home.muscleSets?.get("Legs")).toEqual({ thisWeek: 1, lastWeek: 2 });
    expect(home.muscleSets?.get("Chest")).toEqual({ thisWeek: 1, lastWeek: 0 });
  });

  it("leaves out warm-ups, skipped sets, free-text substitutes and unfinished workouts; drop sets count", async () => {
    await workout(at(13, 18), [
      set("leg-press", 1, 40, 10, { setKind: "WARMUP" }),
      set("leg-press", 1, 90, 10),
      async (d, s) => {
        const parent = (await getPerformedSets(s)).find((x) => x.exerciseId === "leg-press" && x.setKind !== "WARMUP")!;
        return logSet(d, s, "leg-press", 1, 70, 12, undefined, { setKind: "DROP", dropOf: parent.id });
      },
      (d, s) => skipSet(d, s, "pec-deck", 1),
      set("machine-chest-press", 1, 45, 8, undefined, "Something else"),
    ]);
    await workout(at(14, 18), [set("lat-pulldown", 1, 60, 8)], null); // never finished
    const home = await getTrainHome(at(14, 19));
    expect(home.muscleSets?.get("Legs")).toEqual({ thisWeek: 2, lastWeek: 0 });
    expect(home.muscleSets?.has("Chest")).toBe(false);
    expect(home.muscleSets?.has("Back")).toBe(false);
  });

  it("with no substitutes and every exercise in a group, the groups add up to the week bar's sets", async () => {
    await workout(at(13, 18), [set("leg-press", 1, 90, 10), set("machine-chest-press", 1, 45, 10), set("lat-pulldown", 1, 60, 10)]);
    const home = await getTrainHome(at(14, 17));
    const total = [...home.muscleSets!.values()].reduce((n, s) => n + s.thisWeek, 0);
    expect(total).toBe(home.weeks!.at(-1)!.sets);
    expect(total).toBe(3);
  });

  it("a workout that starts after now is left out", async () => {
    await workout(at(13, 18), [set("leg-press", 1, 90, 10)]);
    expect((await getTrainHome(at(13, 17))).muscleSets?.get("Legs")).toBeUndefined();
  });

  it("reads in words, never a bare 0", () => {
    expect(describeWeekSets({ thisWeek: 9, lastWeek: 12 })).toBe("9 sets · last week 12");
    expect(describeWeekSets({ thisWeek: 1, lastWeek: 0 })).toBe("1 set · none last week");
    expect(describeWeekSets({ thisWeek: 0, lastWeek: 12 })).toBe("No sets yet · last week 12");
    expect(describeWeekSets(undefined)).toBe("No sets this week or last");
  });

  it("Arms and Legs split this week's sets by part once two parts were worked; last week and one part show no split", async () => {
    // Last week: two leg parts (press and curl); last week never counts toward the split.
    await workout(at(6, 18), [set("leg-press", 1, 90, 10), set("leg-curl", 1, 40, 10)]);
    // This week: two arm parts and one leg part.
    await workout(at(13, 18), [set("preacher-curl", 1, 30, 10), set("preacher-curl", 2, 30, 10), set("triceps-pressdown", 1, 40, 10), set("leg-press", 1, 95, 10)]);
    const home = await getTrainHome(at(14, 17));
    expect(home.muscleParts?.get("Arms")).toEqual([{ part: "Biceps", sets: 2 }, { part: "Triceps", sets: 1 }]);
    expect(home.muscleParts?.has("Legs")).toBe(false);
    expect(describeFineParts(home.muscleParts!.get("Arms")!)).toBe("Biceps 2 · Triceps 1");
  });

  it("the part map names only real moves and leaves his own and other groups out", () => {
    const ids = new Set(EXERCISE_LIBRARY.map((e) => e.id));
    for (const id of FINE_PART_IDS) expect(ids.has(id), id).toBe(true);
    expect(finePartOf("leg-curl")).toBe("Hamstrings");
    expect(finePartOf("machine-chest-press")).toBeNull();
    expect(finePartOf("custom-1")).toBeNull();
  });
});

