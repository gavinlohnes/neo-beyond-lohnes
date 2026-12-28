import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { getInsideEntries, recordInside, undoVoidInside, voidInside } from "../../src/application/insideCommands";
import { getInsideRowsOn, setInsideRowOn, INSIDE_ROWS_KEY } from "../../src/application/insideSettings";
import { readOperatorContext } from "../../src/application/operatorContext";
import { buildAlfredContext } from "../../src/application/alfred/alfredContext";
import { getDays, searchRecords } from "../../src/application/alfred/alfredSearch";
import { cleanRatings, answerWords } from "../../src/domain/inside";
import { TRAVELLING_SETTINGS } from "../../src/persistence/settingsTransfer";
import { exportNativeBackup, applyRestore } from "../../src/persistence/backup";
import { applyAnyRestore } from "../../src/persistence/restore";

/** INSIDE-001: rows kept apart from the check-in. Invented placeholder data only. */
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 10, 1, 17)); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

it("saves only what he tapped, as its own record with an id-only event, and UNDO puts a taken-out entry back", async () => {
  const day = await startDay();
  expect(await recordInside("START", {})).toBeNull();
  const entry = (await recordInside("START", { anxiety: 2 }))!;
  expect(entry).toMatchObject({ beyondDayId: day.id, moment: "START", schemaVersion: 1, ratings: { anxiety: 2 } });
  const events = await db.events.where("type").equals("INSIDE_RECORDED").toArray();
  expect(events).toHaveLength(1);
  expect(JSON.stringify(events[0]!.payload)).not.toContain("anxiety");
  vi.setSystemTime(new Date(2026, 10, 2, 5));
  await recordInside("CLOSE", { selfTalk: "UNSURE", enjoyment: 3 }, day.id);
  expect((await getInsideEntries()).map((e) => e.moment)).toEqual(["CLOSE", "START"]);
  await voidInside(entry.id);
  expect((await getInsideEntries()).map((e) => e.moment)).toEqual(["CLOSE"]);
  expect(await db.insideEntries.count()).toBe(2);
  await undoVoidInside(entry.id);
  expect(await getInsideEntries()).toHaveLength(2);
});

it("never touches the check-in, the Engine's recommendation, Delta's context, search or day reads", async () => {
  const day = await startDay();
  const before = await submitCheckIn(day.id, { energy: 3, stress: 3, mood: 4, soreness: 1, alcoholUrge: 1 });
  const contextBefore = (await readOperatorContext({ purpose: "conversation", includePersonal: true })).text;
  const autoBefore = await buildAlfredContext();
  const daysBefore = await getDays("2026-11-01", "2026-11-01", true);
  await recordInside("START", { anxiety: 4 });
  await recordInside("CLOSE", { selfTalk: 0, enjoyment: 0, grip: 4, functioning: 4 }, day.id);
  expect(await db.checkIns.count()).toBe(1);
  expect((await db.checkIns.toArray())[0]).toEqual((await db.checkIns.get(before.checkIn.id)));
  expect((await readOperatorContext({ purpose: "conversation", includePersonal: true })).text).toBe(contextBefore);
  expect((await readOperatorContext({ purpose: "local", includePersonal: true })).text).not.toMatch(/inside|anxiety|self-talk/i);
  expect(await buildAlfredContext()).toBe(autoBefore);
  expect(await getDays("2026-11-01", "2026-11-01", true)).toBe(daysBefore);
  expect(await searchRecords("INSIDE", 30, true)).toContain("No records match");
  // A second check-in's recommendation is unaffected by any Inside answer (the Engine never reads them).
  const again = await submitCheckIn(day.id, { energy: 3, stress: 3, mood: 4, soreness: 1, alcoholUrge: 1 });
  expect(again.recommendation.kind).toBe(before.recommendation.kind);
});

it("cleans what it's given, words every answer, and his row choices travel with backups", () => {
  expect(cleanRatings({ anxiety: 5, selfTalk: "UNSURE", enjoyment: 2.5, other: 1, grip: 0 })).toEqual({ selfTalk: "UNSURE", grip: 0 });
  expect(answerWords("selfTalk", 0)).toBe("Harsh");
  expect(answerWords("anxiety", "UNSURE")).toBe("Not sure");
  expect([...getInsideRowsOn()].sort()).toEqual(["anxiety", "enjoyment", "selfTalk"]);
  setInsideRowOn("grip", true); setInsideRowOn("anxiety", false);
  expect([...getInsideRowsOn()].sort()).toEqual(["enjoyment", "grip", "selfTalk"]);
  setInsideRowOn("grip", false); setInsideRowOn("anxiety", true);
  expect(localStorage.getItem(INSIDE_ROWS_KEY)).toBeNull();
  expect(TRAVELLING_SETTINGS[INSIDE_ROWS_KEY]).toBe("Inside rows");
});

it("round-trips through the phone's own backup", async () => {
  await startDay();
  await recordInside("START", { anxiety: 1 });
  const blob = await exportNativeBackup(false);
  await db.insideEntries.clear();
  await applyRestore(new File([await blob.text()], "backup.json", { type: "application/json" }));
  expect((await getInsideEntries()).map((e) => e.ratings)).toEqual([{ anxiety: 1 }]);
});

it("a legacy restore stays replace-only: Inside entries don't survive it", async () => {
  await startDay();
  await recordInside("START", { anxiety: 1 });
  const legacy = { format: "BEYOND_BACKUP", formatVersion: 1, exportedAt: "2026-10-19T00:00:00Z", appVersion: "synthetic", dataSchemaVersion: 3,
    payload: { meta: [], beyondDays: [], events: [], recommendations: [], outcomes: [], workoutSessions: [], performedSets: [] } };
  await applyAnyRestore(new File([JSON.stringify(legacy)], "synthetic-legacy.json"));
  expect(await db.insideEntries.count()).toBe(0);
});
