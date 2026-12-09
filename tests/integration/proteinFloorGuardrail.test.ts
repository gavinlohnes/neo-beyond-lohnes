import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * GRAYSON-DAILY-CHECKS-001 L16e: while L6a's strength guardrail has an active slower-pace offer, TODAY's protein line
 * starts three hours before the window opens instead of one. The guardrail itself is L6a's (tested there); here it's
 * held on or off. Sat Nov 14 2026 is a Week A work night; its window opens 14:00 on Nov 15. Invented numbers.
 */
const guardrail = vi.hoisted(() => ({ on: false }));
vi.mock("../../src/application/strengthGuardrailQueries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/application/strengthGuardrailQueries")>();
  return { ...actual, getStrengthGuardrail: async () => (guardrail.on ? { kind: "SLOWER_PACE" } : null) };
});

import { db } from "../../src/persistence/db";
import { logBodyweight, startDay, updateSchedulePattern } from "../../src/application/commands";
import { saveEatingWindowSettings } from "../../src/application/eatingWindow";
import { getProteinFloor } from "../../src/application/proteinFloor";
import { updateNutritionTargets } from "../../src/application/nutritionTargetCommands";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";

const { id: _id, createdAt: _c, updatedAt: _u, ...ROTATION } = DEFAULT_SCHEDULE_PATTERN;
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);

beforeEach(async () => {
  await db.open(); localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(14, 17));
  await updateSchedulePattern(ROTATION);
  await saveEatingWindowSettings({ enabled: true, eatingHours: 10, opensAt: { WORK: "14:00", RECOVERY: "14:00", OFF: "14:00" }, safetyCheckedAt: at(1, 15).toISOString() }, at(14, 17));
  const today = await startDay(at(14, 16, 30).toISOString());
  await logBodyweight(today.id, 200);
  await updateNutritionTargets({ proteinMultiplierGPerLb: 1 });
});
afterEach(async () => { vi.useRealTimers(); guardrail.on = false; await db.delete(); });

describe("L16e · the strength guardrail's slower pace moves the line 2 h earlier", () => {
  it("off: nothing two hours out; on: the line two hours out, its lead-in 180", async () => {
    expect(await getProteinFloor(at(15, 12))).toBeNull();
    guardrail.on = true;
    expect(await getProteinFloor(at(15, 12))).toMatchObject({ phase: "BEFORE", leadIn: 180, opensLine: "Window opens at 14:00. 200 g protein to go." });
    expect(await getProteinFloor(at(15, 10, 59))).toBeNull(); // past three hours out
  });
});
