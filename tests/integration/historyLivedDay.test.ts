import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { endDay, setWorkContext, startDay, submitCheckIn } from "../../src/application/commands";
import { completeWorkout, logSet, startWorkout } from "../../src/application/trainCommands";
import { getRemovedWorkouts, getTrainingHistory, getWorkoutSessionRecord } from "../../src/application/trainHistoryQueries";
import { removeWorkout, retimeWorkout } from "../../src/application/workoutFixCommands";
import { describeWorkoutWhen } from "../../src/ui/screens/train/trainCopy";
import { db } from "../../src/persistence/db";

/**
 * TRAIN History labels a workout by the night it belongs to, with its clock time (Gavin, 2026-12-13, "Go with that"):
 * the History list, the workout's own record and the Removed workouts list all read the workout's lived day. Every time
 * here is local, so the file runs the same in both test zones. December 2026: the 13th is a Sunday, the 14th a Monday.
 */
const CHEST = "machine-chest-press";
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute);
const go = (d: Date) => vi.setSystemTime(d);
const iso = (d: Date) => d.toISOString();

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  go(at(13, 16, 30));
  localStorage.clear();
  await db.open();
  await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
});
afterEach(() => vi.useRealTimers());

/** Sunday's work night from 16:30, with an A workout at 02:10 Monday by the calendar. */
async function afterMidnightWorkout() {
  const sun = await startDay(iso(at(13, 16, 30)));
  await setWorkContext(sun.id, "WORK", "MANUAL");
  await submitCheckIn(sun.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
  go(at(14, 2, 10));
  const s = await startWorkout(sun.id, "A", "STANDARD");
  go(at(14, 2, 11)); await logSet(sun.id, s.id, CHEST, 1, 135, 10);
  go(at(14, 2, 40)); await completeWorkout(sun.id, s.id, "STANDARD", "COMPLETED");
  go(at(14, 16, 29)); await endDay(sun.id);
  return { sun, session: s };
}

describe("History's lived-day label", () => {
  it("labels a 02:10 workout by Sunday's work night in the list and on its record", async () => {
    const { session } = await afterMidnightWorkout();
    const entry = (await getTrainingHistory()).find((e) => e.id === session.id)!;
    expect(entry.livedDay).toEqual({ startedAt: iso(at(13, 16, 30)), workContext: "WORK" });
    expect(describeWorkoutWhen(entry, at(14, 17))).toBe("Work night Sun, Dec 13 · 02:10");
    const record = await getWorkoutSessionRecord(session.id);
    expect(describeWorkoutWhen(record!.entry, at(14, 17))).toBe("Work night Sun, Dec 13 · 02:10");
  });

  it("follows the workout when EDIT WORKOUT moves it to another night", async () => {
    const { session } = await afterMidnightWorkout();
    go(at(14, 16, 30));
    const mon = await startDay(iso(at(14, 16, 30)));
    await setWorkContext(mon.id, "OFF", "MANUAL");
    go(at(14, 22));
    await retimeWorkout(session.id, { beyondDayId: mon.id, startedAt: iso(at(14, 19)), endedAt: iso(at(14, 19, 30)) });
    const entry = (await getTrainingHistory()).find((e) => e.id === session.id)!;
    expect(describeWorkoutWhen(entry, at(14, 22))).toBe("Day off Mon, Dec 14 · 19:00");
  });

  it("labels a removed workout by its night too", async () => {
    const { session } = await afterMidnightWorkout();
    await removeWorkout(session.id);
    const [removed] = await getRemovedWorkouts();
    expect(removed!.id).toBe(session.id);
    expect(describeWorkoutWhen(removed!, at(14, 17))).toBe("Work night Sun, Dec 13 · 02:10");
  });

  it("labels a workout moved and then removed by the night it would come back to", async () => {
    const { session } = await afterMidnightWorkout();
    go(at(14, 16, 30));
    const mon = await startDay(iso(at(14, 16, 30)));
    await setWorkContext(mon.id, "OFF", "MANUAL");
    go(at(14, 22));
    await retimeWorkout(session.id, { beyondDayId: mon.id, startedAt: iso(at(14, 19)), endedAt: iso(at(14, 19, 30)) });
    await removeWorkout(session.id);
    const [removed] = await getRemovedWorkouts();
    expect(describeWorkoutWhen(removed!, at(14, 22))).toBe("Day off Mon, Dec 14 · 19:00");
  });
});
