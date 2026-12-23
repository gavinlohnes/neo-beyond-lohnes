import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { readOperatorContext } from "../../src/application/operatorContext";
import { buildAlfredContext } from "../../src/application/alfred/alfredContext";
import { getDays, searchRecords } from "../../src/application/alfred/alfredSearch";
import { setDeltaRead } from "../../src/application/deltaReadsSettings";

/**
 * GRAYSON-DELTA-READS-001 addendum: no sensitive row ships yet, so this file marks an existing row (Check-ins) as a
 * test-only sensitive row and proves the rule end to end, through the same automatic context that writes the TODAY
 * brief (and so the widget text). Invented placeholder data only.
 */
vi.mock("../../src/domain/deltaReads", async (original) => {
  const real = await original<typeof import("../../src/domain/deltaReads")>();
  return { ...real, DELTA_READS: real.DELTA_READS.map((r) => r.id === "check_in" ? { ...r, sensitive: true, default: "NEVER", states: ["PERSONAL", "NEVER"] } : r),
    findRow: (id: string) => real.DELTA_READS.map((r) => r.id === "check_in" ? { ...r, sensitive: true, default: "NEVER" as const, states: ["PERSONAL", "NEVER"] as const } : r).find((r) => r.id === id) };
});

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 10, 1, 17)); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

it("a sensitive row is off by default, opens only to personal, and never reaches automatic runs or the brief", async () => {
  const day = await startDay();
  await submitCheckIn(day.id, { energy: 3, stress: 3, mood: 3, soreness: 1, alcoholUrge: 1 });
  const text = async (includePersonal: boolean) => (await readOperatorContext({ purpose: "conversation", includePersonal })).text;
  expect(await text(true)).not.toContain("CHECK-IN TODAY");
  expect(await searchRecords("STATE_CHECKED_IN", 30, true)).toContain("No records match");
  expect(() => setDeltaRead("check_in", "ALWAYS")).toThrow("DELTA_READ_STATE_NOT_OFFERED");
  setDeltaRead("check_in", "PERSONAL");
  expect(await text(false)).not.toContain("CHECK-IN TODAY");
  expect(await text(true)).toContain("CHECK-IN TODAY");
  expect(await buildAlfredContext()).not.toContain("CHECK-IN TODAY");
  expect(await buildAlfredContext()).toContain("check-in not shared");
  expect(await searchRecords("STATE_CHECKED_IN", 30, false)).toContain("No records match");
  expect(await searchRecords("STATE_CHECKED_IN", 30, true)).toContain("STATE_CHECKED_IN");
  expect(await getDays("2026-11-01", "2026-11-01", false)).toContain("check-in not shared");
});
