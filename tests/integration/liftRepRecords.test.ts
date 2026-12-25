import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { endDay, startDay, submitCheckIn } from "../../src/application/commands";
import { completeWorkout, logSet, startWorkout } from "../../src/application/trainCommands";
import { getPerformedSets } from "../../src/application/trainQueries";
import { getLiftRepRecords } from "../../src/application/trainHistoryQueries";
import { undoLastSet } from "../../src/application/trainCommands";
import { db } from "../../src/persistence/db";
import { compareSetOrder } from "../../src/domain/workout/types";
import { describeRepRecord } from "../../src/ui/screens/train/LiftHistory";

/**
 * GRAYSON-REP-RECORDS-001: his best weight at each rep count he has logged (1 to 15), for that many reps or more,
 * from counted sets only; the later set wins a tie. Synthetic data only.
 */
const CHEST = "machine-chest-press";
const at = (day: number, hour: number, minute = 0) => new Date(2026, 10, day, hour, minute);
const go = (d: Date) => vi.setSystemTime(d);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  go(at(2, 17));
  localStorage.clear();
  await db.open();
  await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
});
afterEach(() => vi.useRealTimers());

type Logged = [weight: number, reps: number, opts?: { warmup?: boolean; drop?: boolean }];

async function workout(day: number, sets: Logged[]) {
  go(at(day, 16, 30));
  const d = await startDay(at(day, 16, 30).toISOString());
  await submitCheckIn(d.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
  go(at(day, 18));
  const s = await startWorkout(d.id, "A", "STANDARD");
  let n = 0;
  for (const [i, [w, r, opts]] of sets.entries()) {
    go(at(day, 18, i + 1));
    if (opts?.drop) {
      const parent = (await getPerformedSets(s.id)).filter((x) => x.exerciseId === CHEST && x.setKind !== "DROP" && x.setKind !== "WARMUP").sort(compareSetOrder).at(-1)!;
      await logSet(d.id, s.id, CHEST, parent.setNumber, w, r, undefined, { setKind: "DROP", dropOf: parent.id });
    } else if (opts?.warmup) {
      await logSet(d.id, s.id, CHEST, n + 1, w, r, undefined, { setKind: "WARMUP" });
    } else {
      n += 1;
      await logSet(d.id, s.id, CHEST, n, w, r);
    }
  }
  go(at(day, 18, 40));
  await completeWorkout(d.id, s.id, "STANDARD", "COMPLETED");
  go(at(day + 1, 16, 29));
  await endDay(d.id);
  return s;
}

describe("GRAYSON-REP-RECORDS-001", () => {
  it("one row per logged rep count, each the heaviest weight for that many reps or more", async () => {
    await workout(3, [[130, 8], [145, 10]]);     // 145 × 10 beats 130 × 8 at 8 reps
    await workout(5, [[160, 5], [100, 12]]);
    const rows = await getLiftRepRecords(CHEST);
    expect(rows.map((r) => [r.reps, r.weight, r.setReps])).toEqual([[5, 160, 5], [8, 145, 10], [10, 145, 10], [12, 100, 12]]);
    expect(describeRepRecord(rows[1]!)).toMatch(/^8 reps: 145 lb \(10 reps, Nov 3\)$/);
    expect(describeRepRecord(rows[0]!)).toMatch(/^5 reps: 160 lb \(Nov 5\)$/);
  });

  it("warm-ups, drops, 16+ reps and unfinished workouts add nothing", async () => {
    await workout(3, [[200, 3, { warmup: true }], [120, 8], [150, 6, { drop: true }], [90, 20]]);
    const rows = await getLiftRepRecords(CHEST);
    expect(rows.map((r) => [r.reps, r.weight])).toEqual([[8, 120]]);
  });

  it("an undone set adds nothing", async () => {
    go(at(3, 16, 30));
    const d = await startDay(at(3, 16, 30).toISOString());
    await submitCheckIn(d.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
    go(at(3, 18));
    const s = await startWorkout(d.id, "A", "STANDARD");
    go(at(3, 18, 1));
    await logSet(d.id, s.id, CHEST, 1, 100, 10);
    go(at(3, 18, 2));
    await logSet(d.id, s.id, CHEST, 2, 300, 10);
    go(at(3, 18, 3));
    await undoLastSet(d.id, s.id);
    go(at(3, 18, 40));
    await completeWorkout(d.id, s.id, "STANDARD", "COMPLETED");
    expect((await getLiftRepRecords(CHEST)).map((r) => [r.reps, r.weight])).toEqual([[10, 100]]);
  });

  it("the later set wins a tie", async () => {
    await workout(3, [[120, 8]]);
    const later = await workout(10, [[120, 8]]);
    expect((await getLiftRepRecords(CHEST))[0]).toMatchObject({ weight: 120, at: later.startedAt });
  });
});
