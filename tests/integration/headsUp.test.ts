import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { updateSchedulePattern } from "../../src/application/commands";
import { createObligation } from "../../src/application/intentCommands";
import { closeHeadsUp, getHeadsUp } from "../../src/application/headsUpQueries";
import { getWeekAhead } from "../../src/application/weekAheadQueries";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";

/** GRAYSON-HEADS-UP-001 (DN-4): the heads-up read from real records, on the default 2-2-3 rotation. */
describe("getHeadsUp", () => {
  beforeEach(async () => {
    await db.delete(); await db.open();
    try { localStorage.clear(); } catch { /* node without storage */ }
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 9, 27, 17));
    const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
    await updateSchedulePattern(schedule);
  });
  afterEach(() => { vi.useRealTimers(); });

  it("a clean week shows nothing; an item due at 02:00 on a work night shows one line, and GOT IT closes it", async () => {
    expect(await getHeadsUp()).toBeNull();
    const ahead = await getWeekAhead();
    const night = ahead.days.find((d, i) => i > 0 && d.work === "WORK")!;
    const [y, m, d] = night.date.split("-").map(Number) as [number, number, number];
    const next = new Date(y, m - 1, d + 1);
    const due = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`;
    await createObligation({ title: "Call the bank", dueAt: due, remindAt: "02:00" });
    const h = (await getHeadsUp())!;
    expect(h.kind).toBe("DUE_ON_WORK");
    expect(h.line).toMatch(/^"Call the bank" is due during \w+day's shift\.$/);
    expect(h.records[1]).toBe("Shift 18:00–06:00.");
    if (typeof localStorage !== "undefined") {
      closeHeadsUp(h.key);
      expect(await getHeadsUp()).toBeNull();
    }
  });
});
