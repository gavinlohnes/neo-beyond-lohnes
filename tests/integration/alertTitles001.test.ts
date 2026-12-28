import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startDay, updateSchedulePattern } from "../../src/application/commands";
import { saveEatingWindowSettings } from "../../src/application/eatingWindow";
import { buildBridgePlan, defaultTitleOf } from "../../src/application/bridgePlan";
import { setKeyMomentAlerts } from "../../src/application/keyMomentAlerts";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { db } from "../../src/persistence/db";
import type { KeyMomentAlertSettings } from "../../src/domain/common/types";

/**
 * #1034 review note 3 (build order row 5): the screen's default names (defaultTitleOf) are the titles the plan sends,
 * so the two can't drift. Sat Nov 14 2026 is a Week A work night; invented data.
 */
const { id: _id, createdAt: _c, updatedAt: _u, ...ROTATION } = DEFAULT_SCHEDULE_PATTERN;
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);

beforeEach(async () => {
  await db.open();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(14, 16, 31));
  await updateSchedulePattern(ROTATION);
  await startDay(at(14, 16, 30).toISOString());
  await saveEatingWindowSettings({
    enabled: true, eatingHours: 10, opensAt: { WORK: "14:00", RECOVERY: "14:00", OFF: "10:00" }, safetyCheckedAt: at(14, 15).toISOString(),
  }, at(14, 17));
});
afterEach(() => { vi.useRealTimers(); db.close(); });

describe("defaultTitleOf matches buildBridgePlan", () => {
  it("lead 60, close 45, Before the shift at 1 h: every planned title is the screen's default name", async () => {
    const settings: KeyMomentAlertSettings = {
      off: [], quietFrom: null, quietTo: null, windowLeadMinutes: 60, windowCloseMinutes: 45, custom: { BEFORE_SHIFT: { minutes: 60 } },
    };
    await setKeyMomentAlerts(settings);
    const moments = (await buildBridgePlan("https://example.test/", "", at(14, 16, 31))).moments;
    const kinds = new Set(moments.map((m) => m.kind));
    for (const k of ["WAKE", "BEFORE_SHIFT", "SHIFT_DONE", "WINDOW_OPEN", "WINDOW_CLOSE"] as const) expect(kinds.has(k)).toBe(true);
    for (const m of moments) {
      if (m.kind === "TASK_DUE") continue; // its screen name covers both "Due today" and "Reminder"
      // A heads-up that would land in his sleep comes at the opening as "Eating window open" (the screen says so).
      if (m.kind === "WINDOW_OPEN" && m.title === "Eating window open") continue;
      expect(m.title, m.kind).toBe(defaultTitleOf(m.kind, settings));
    }
    expect(moments.some((m) => m.kind === "WINDOW_OPEN" && m.title === "Eating window soon")).toBe(true);
    expect(defaultTitleOf("BEFORE_SHIFT", settings)).toBe("Shift in 1 h");
    expect(defaultTitleOf("WINDOW_CLOSE", settings)).toBe("Window closes in 45 minutes");
  });
});
