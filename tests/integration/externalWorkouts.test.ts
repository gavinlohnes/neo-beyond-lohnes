import { getGarminTraining } from "../../src/application/garminTrainingQueries";
import { startDay } from "../../src/application/commands";
import { beforeEach, expect, it, vi } from "vitest";
import { importBridgeFiles } from "../../src/application/healthSync";
import { editExternalWorkout, importWorkoutSnapshot } from "../../src/application/externalWorkouts";
import { countGarminRun, endRunningSession, startRunningSession, undoCountGarminRun } from "../../src/application/runningCommands";
import { getRunningHome } from "../../src/application/runningQueries";
import { getMeasuredSnapshot } from "../../src/application/measuredQueries";
import { matchGarminWorkouts, parseWorkoutSnapshot } from "../../src/domain/health/workoutImport";
import { applyRestore, exportNativeBackup } from "../../src/persistence/backup";
import { db } from "../../src/persistence/db";
import { garminRun, garminWorkoutSnapshot } from "../helpers/syntheticGarminWorkouts";

const now = Date.parse("2026-11-29T12:00:00Z");
const run = garminRun("with-distance", "2026-11-28T23:45:00Z", "2026-11-29T00:15:00Z", 3000);
const missing = garminRun("no-distance", "2026-11-29T09:00:00Z", "2026-11-29T09:30:00Z", null);
const snapshot = garminWorkoutSnapshot([run, missing], now);

beforeEach(async () => {
  localStorage.clear();
  await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
});

it("imports schema 1 through SYNC GARMIN without affecting existing activity or the running plan", async () => {
  const before = await getMeasuredSnapshot(now);
  const file = new File([JSON.stringify(snapshot)], "workouts.json");
  expect(await importBridgeFiles([file], now)).toMatchObject({ workouts: 2, newestAt: missing.endTime });
  expect(await getMeasuredSnapshot(now)).toEqual(before);
  expect(await db.events.count()).toBe(0);
  expect((await db.externalWorkouts.get(missing.id))?.distanceMeters).toBeNull();
  expect((await getRunningHome()).next?.position).toEqual({ week: 1, run: 1 });
  const races = await Promise.allSettled([1, 2].map(() => countGarminRun(run.id, { week: 1, run: 1 })));
  expect(races.filter((result) => result.status === "fulfilled")).toHaveLength(1);
  const afterCount = await getRunningHome();
  expect(afterCount.next?.position).toEqual({ week: 1, run: 2 });
  expect(afterCount.list[0]?.[0]?.done).toBe(true);
  expect(await db.runningSessions.count()).toBe(0);
  await undoCountGarminRun(run.id, afterCount.latestPositionEventId!);
  const undone = await getRunningHome();
  expect(undone.next?.position).toEqual({ week: 1, run: 1 });
  expect(undone.list[0]?.[0]?.done).toBe(false);
});

it("rejects bad envelopes, non-Garmin origins, duplicate ids and reversed sessions", async () => {
  expect(() => parseWorkoutSnapshot({ ...snapshot, schemaVersion: 2 })).toThrow();
  expect(() => parseWorkoutSnapshot({ ...snapshot, workouts: [{ ...run, dataOriginPackage: "other" }] })).toThrow();
  expect(() => parseWorkoutSnapshot({ ...snapshot, workouts: [run, run] })).toThrow();
  expect(() => parseWorkoutSnapshot({ ...snapshot, workouts: [{ ...run, endTime: run.startTime }] })).toThrow();
  await expect(importWorkoutSnapshot({ ...snapshot, workouts: [run, run] })).rejects.toThrow();
  expect(await db.externalWorkouts.count()).toBe(0);
});

it("matches exactly half across midnight, and rejects less than half under the default", () => {
  const candidate = { ...run, exportedAt: snapshot.exportedAt };
  const native = { id: "native", startedAt: "2026-11-29T00:00:00Z", endedAt: "2026-11-29T00:30:00Z" };
  const short = { ...native, startedAt: "2026-11-29T00:01:00Z", endedAt: "2026-11-29T00:31:00Z" };
  expect(matchGarminWorkouts([candidate], [native], [], { overlap: "half" }).get(run.id)).toBe(native.id);
  expect(matchGarminWorkouts([candidate], [short], [], { overlap: "half" }).size).toBe(0);
  expect(matchGarminWorkouts([candidate], [short], [], { overlap: "any" }).size).toBe(1);
});

it("retains a tombstone, a correction and an Undo through export updates", async () => {
  await importWorkoutSnapshot(snapshot);
  const undo = await editExternalWorkout(run.id, { kind: "WALK" });
  await editExternalWorkout(missing.id, { removed: true });
  expect((await importWorkoutSnapshot(garminWorkoutSnapshot([run], now + 1000))).count).toBe(0);
  const newer = garminWorkoutSnapshot([{ ...run, distanceMeters: 3200 }, missing], now + 60000);
  expect((await importWorkoutSnapshot(newer)).count).toBe(1);
  expect((await importWorkoutSnapshot(snapshot)).count).toBe(0);
  expect(await db.externalWorkouts.get(run.id)).toMatchObject({ distanceMeters: 3200, edit: { kind: "WALK" } });
  expect(await db.externalWorkouts.get(missing.id)).toMatchObject({ edit: { removed: true } });
  await undo();
  expect(await db.externalWorkouts.get(run.id)).toMatchObject({ distanceMeters: 3200, edit: {} });
});

it("round-trips workout evidence and restores a pre-v29 backup without it", async () => {
  const old = JSON.parse(await (await exportNativeBackup(false)).text());
  old.data.databaseVersion = 28;
  old.data.tables = old.data.tables.filter((table: { name: string }) => table.name !== "externalWorkouts");
  old.data.data = old.data.data.filter((table: { tableName: string }) => table.tableName !== "externalWorkouts");
  await importWorkoutSnapshot(snapshot);
  const backup = await exportNativeBackup(false);
  await applyRestore(new File([JSON.stringify(old)], "old.json"));
  expect(await db.externalWorkouts.count()).toBe(0);
  await applyRestore(new File([backup], "new.json"));
  expect(await db.externalWorkouts.count()).toBe(2);
});


it("links persisted GRAYSON run and strength records and keeps their own times and status", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(new Date(run.startTime));
    const day = await startDay();
    const nativeRun = await startRunningSession(day.id);
    vi.setSystemTime(new Date(run.endTime));
    await endRunningSession(nativeRun.id, "FINISHED");
    const nativeStrength = {
      id: "native-strength", schemaVersion: 1 as const, beyondDayId: day.id, templateId: "A" as const,
      sessionType: "STANDARD" as const, status: "COMPLETED" as const, startedAt: missing.startTime, endedAt: missing.endTime,
    };
    await db.workoutSessions.add(nativeStrength);
    const storedRun = await db.runningSessions.get(nativeRun.id);
    await importWorkoutSnapshot(garminWorkoutSnapshot([run, { ...missing, kind: "STRENGTH" }], now));
    const { matches } = await getGarminTraining();
    expect(matches.get(run.id)).toBe(nativeRun.id);
    expect(matches.get(missing.id)).toBe(nativeStrength.id);
    await expect(countGarminRun(run.id, { week: 1, run: 1 })).rejects.toThrow();
    expect(await db.runningSessions.get(nativeRun.id)).toEqual(storedRun);
    expect(await db.workoutSessions.get(nativeStrength.id)).toEqual(nativeStrength);
  } finally { vi.useRealTimers(); }
});
