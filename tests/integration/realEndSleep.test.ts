import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { markWorkEnded, markWorkStarted, setWorkContext, startDay, updateSchedulePattern } from "../../src/application/commands";
import { commitNightPlan, draftNightPlan, getNightPlan, moveNightSleep, undoNightPlan } from "../../src/application/nightPlan";
import { getNightDebrief } from "../../src/application/nightDebrief";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import type { NightBlock } from "../../src/domain/nightPlan";

/**
 * GRAYSON-SHIFT-TIMELINE-001 slice C part 2: the real end time moves the sleep. Tue Oct 27 2026 is a work day in the
 * default rotation (18:00–06:00); the drafted sleep starts 06:45.
 */
const at = (d: number, h: number, m = 0) => new Date(2026, 9, d, h, m);
const hm = (iso: string) => new Date(iso).toTimeString().slice(0, 5);
beforeEach(async () => {
  await db.open(); localStorage.clear(); vi.useFakeTimers({ toFake: ["Date"] });
  const { id: _i, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  vi.setSystemTime(at(27, 16, 30));
  await updateSchedulePattern(schedule);
});
afterEach(async () => { vi.useRealTimers(); await db.delete(); });

async function workDay(plan: boolean) {
  vi.setSystemTime(at(27, 16, 31));
  const day = await startDay(at(27, 16, 30).toISOString());
  await setWorkContext(day.id, "WORK", "MANUAL");
  if (plan) { vi.setSystemTime(at(27, 16, 40)); await commitNightPlan((await draftNightPlan())!.plan); }
  vi.setSystemTime(at(27, 18)); await markWorkStarted(day.id);
  return day;
}

describe("the sleep after a late out", () => {
  it("with his plan: THE NIGHT offers MOVE SLEEP by the minutes he was late; only his tap moves it; UNDO puts it back", async () => {
    const day = await workDay(true);
    vi.setSystemTime(at(28, 6, 40)); await markWorkEnded(day.id);
    const before = await db.events.count();
    const d = await getNightDebrief(day.id, new Date());
    expect(hm(d.sleep!.start)).toBe("06:45");
    expect(d.sleepMove).toMatchObject({ minutes: 40 });
    expect(hm(d.sleepMove!.to)).toBe("07:25");
    expect(await db.events.count()).toBe(before);
    const moved = (await moveNightSleep(day.id, 40))!;
    const sleep = (await getNightPlan(day.id)).plan!.blocks.find((b: NightBlock) => b.kind === "SLEEP")!;
    expect(hm(sleep.start)).toBe("07:25");
    expect(sleep.minutes).toBe(420);
    // Review of #1122: the moved sleep is his, so a later save of the plan keeps it.
    expect(sleep).toMatchObject({ byHand: true, source: "your move" });
    // Moved once: nothing more is offered.
    expect((await getNightDebrief(day.id, new Date())).sleepMove).toBeNull();
    expect(await undoNightPlan(day.id, moved.eventId)).toBe(true);
    expect(hm((await getNightPlan(day.id)).plan!.blocks.find((b: NightBlock) => b.kind === "SLEEP")!.start)).toBe("06:45");
  });

  it("review of #1122: a later save of the plan keeps the moved sleep", async () => {
    const day = await workDay(true);
    vi.setSystemTime(at(28, 6, 40)); await markWorkEnded(day.id);
    await moveNightSleep(day.id, 40);
    await commitNightPlan((await getNightPlan(day.id)).plan!);
    expect(hm((await getNightPlan(day.id)).plan!.blocks.find((b: NightBlock) => b.kind === "SLEEP")!.start)).toBe("07:25");
  });

  it("review of #1122: past 6 hours late, no MOVE SLEEP button that can't work", async () => {
    const day = await workDay(true);
    vi.setSystemTime(at(28, 12, 10)); await markWorkEnded(day.id);
    expect((await getNightDebrief(day.id, new Date())).sleepMove).toBeNull();
    expect(await moveNightSleep(day.id, 370)).toBeNull();
  });

  it("without a plan, the sleep BEYOND worked out moves with the real end and says so", async () => {
    const day = await workDay(false);
    vi.setSystemTime(at(28, 6, 30)); await markWorkEnded(day.id);
    const d = await getNightDebrief(day.id, new Date());
    expect(d.sleepMove).toBeNull();
    expect(hm(d.sleep!.start)).toBe("07:15");
    expect(d.sleep!.source).toMatch(/moved 30 min for your 06:30 out$/);
  });

  it("out on time, or within 5 minutes, moves nothing", async () => {
    const day = await workDay(true);
    vi.setSystemTime(at(28, 6, 4)); await markWorkEnded(day.id);
    const d = await getNightDebrief(day.id, new Date());
    expect(d.sleepMove).toBeNull();
    expect(hm(d.sleep!.start)).toBe("06:45");
  });
});
