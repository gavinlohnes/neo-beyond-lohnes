import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { markWorkEnded, noteShiftHandoff, setWorkContext, startDay } from "../../src/application/commands";
import { sealTimeCapsule } from "../../src/application/timeCapsuleCommands";
import { searchRecords } from "../../src/application/alfred/alfredSearch";
import { setDeltaRead } from "../../src/application/deltaReadsSettings";
import { requestPersistentStorage } from "../../src/application/storagePersistence";

/** RELIABILITY-001 (EVOLUTION-BACKLOG R2, R3). Invented placeholder data only. */
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 10, 1, 17)); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); localStorage.clear(); });

it("never puts a time-capsule letter in Delta's search, sealed or with personal on", async () => {
  await sealTimeCapsule("Placeholder letter about the lighthouse", 3);
  expect(await searchRecords("lighthouse", 30, false)).toContain("No records match");
  expect(await searchRecords("lighthouse", 30, true)).toContain("No records match");
});

it("lets his Shift handoff notes row decide whether Delta's search reads a handoff note", async () => {
  const day = await startDay();
  await setWorkContext(day.id, "WORK", "MANUAL");
  await markWorkEnded(day.id);
  await noteShiftHandoff(day.id, "Placeholder handoff about the blue binder");
  // Pick B3: by default only with personal on.
  expect(await searchRecords("binder", 30, false)).toContain("No records match");
  expect(await searchRecords("binder", 30, true)).toContain("SHIFT_HANDOFF_NOTED");
  setDeltaRead("handoff_notes", "NEVER");
  expect(await searchRecords("binder", 30, true)).toContain("No records match");
  setDeltaRead("handoff_notes", "ALWAYS");
  expect(await searchRecords("binder", 30, false)).toContain("SHIFT_HANDOFF_NOTED");
});

it("asks the browser to keep storage, skips the ask once kept, and never throws", async () => {
  const persist = vi.fn(async () => true);
  expect(await requestPersistentStorage({ persist, persisted: async () => false } as unknown as StorageManager)).toBe(true);
  expect(persist).toHaveBeenCalledTimes(1);
  const again = vi.fn(async () => true);
  expect(await requestPersistentStorage({ persist: again, persisted: async () => true } as unknown as StorageManager)).toBe(true);
  expect(again).not.toHaveBeenCalled();
  expect(await requestPersistentStorage(undefined)).toBe(false);
  expect(await requestPersistentStorage({ persist: async () => { throw new Error("blocked"); } } as unknown as StorageManager)).toBe(false);
});
