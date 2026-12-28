import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { endDay, startDay, submitCheckIn } from "../../src/application/commands";
import { completeWorkout, logSet, startWorkout } from "../../src/application/trainCommands";
import { getPerformedSets } from "../../src/application/trainQueries";
import { getLiftEstimatedMax, getLiftRecentSessions } from "../../src/application/trainHistoryQueries";
import { db } from "../../src/persistence/db";
import { compareSetOrder } from "../../src/domain/workout/types";
import { bestEstimate } from "../../src/ui/screens/train/plates";
import { describeBestEstimate, describeEstimatedMax } from "../../src/ui/screens/train/StrengthCurve";

/**
 * GRAYSON-LIFT-PROGRESS-001: a lift's estimated max per session from counted sets of 1 to 12 reps, his best ever,
 * and LiftHistory's recent estimate skipping drop sets while RECENT SESSIONS still lists them. Synthetic data only.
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

describe("GRAYSON-LIFT-PROGRESS-001", () => {
  it("plots each session's best estimate from counted sets of 1 to 12 reps; warm-ups, drops and 13+ reps add nothing", async () => {
    await workout(3, [[100, 10], [110, 8]]);                    // 133, 139 → 139
    await workout(5, [[200, 5, { warmup: true }], [120, 6], [150, 12, { drop: true }]]); // warm-up and drop ignored → 144
    await workout(7, [[90, 15], [90, 14]]);                     // only 13+ reps → no point
    const { points, best } = await getLiftEstimatedMax(CHEST);
    expect(points.map((p) => [p.value, p.weight, p.reps])).toEqual([[139, 110, 8], [144, 120, 6]]);
    expect(best).toMatchObject({ value: 144, weight: 120, reps: 6 });
    expect(describeEstimatedMax(points)).toMatch(/^Estimated max 139 lb \(.+\) → 144 lb \(.+\) over 2 sessions · \d PR sessions?$/);
    expect(describeBestEstimate(best!)).toMatch(/^Best estimated max ever: 144 lb \(120 × 6, .+\)$/);
  });

  it("the latest session wins a tie for his best", async () => {
    await workout(3, [[120, 6]]);
    const later = await workout(5, [[120, 6]]);
    expect((await getLiftEstimatedMax(CHEST)).best?.sessionId).toBe(later.id);
  });

  it("no counted set of 1 to 12 reps means no point and no best", async () => {
    await workout(3, [[90, 15]]);
    expect(await getLiftEstimatedMax(CHEST)).toEqual({ points: [], best: null });
  });

  it("LiftHistory's recent estimate skips a drop set that RECENT SESSIONS still lists", async () => {
    await workout(3, [[100, 8], [140, 6, { drop: true }]]);
    const recent = await getLiftRecentSessions(CHEST);
    // The list keeps its order rule (by set number); only what's in it matters here.
    expect(recent[0]!.sets.map((s) => [s.weight, s.reps, s.setKind ?? "WORKING"]).sort()).toEqual([[100, 8, "WORKING"], [140, 6, "DROP"]]);
    expect(bestEstimate(recent)).toMatchObject({ value: 127, weight: 100, reps: 8 });
    // The recent estimate never beats his best ever.
    expect((await getLiftEstimatedMax(CHEST)).best?.value).toBe(127);
  });

  it("reading writes nothing", async () => {
    await workout(3, [[100, 10]]);
    const before = await db.performedSets.count();
    await getLiftEstimatedMax(CHEST);
    expect(await db.performedSets.count()).toBe(before);
  });
});
