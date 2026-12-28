import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { setWorkContext, startDay, updateSchedulePattern } from "../../src/application/commands";
import { commitNightPlan, draftNightPlan } from "../../src/application/nightPlan";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";

/**
 * GRAYSON-NIGHTPLAN-001 L7a review B1: on a night off, the shift plan looks up to 24 h ahead, so after 18:00 it offers
 * the sleep after TOMORROW's shift. Tonight's sleep must stay this lived day's, and the lock must guard it.
 */
const at = (d: number, h: number, m = 0) => new Date(2026, 9, d, h, m);
let windows: { kind: "SLEEP" | "NAP"; start: string; end: string; basis: "RHYTHM" }[] = [];
let trainWindow: { start: string; end: string } | null = null;
let planned: { templateId: string; restDay: boolean } | null = null;
vi.mock("../../src/application/weekPlan", async (load) => ({
  ...(await load<typeof import("../../src/application/weekPlan")>()),
  getTodayPlannedTemplate: async () => planned,
}));
vi.mock("../../src/application/trainQueries", async (load) => ({
  ...(await load<typeof import("../../src/application/trainQueries")>()),
  getSessionMinutesEstimate: async () => 60,
}));
vi.mock("../../src/application/shiftSleepPlan", async (load) => ({
  ...(await load<typeof import("../../src/application/shiftSleepPlan")>()),
  getShiftSleepPlan: async () => ({ windows, caffeineAt: at(21, 0, 45).toISOString(), trainWindow }),
}));

beforeEach(async () => {
  await db.open(); localStorage.clear(); vi.useFakeTimers({ toFake: ["Date"] });
  const { id: _i, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  vi.setSystemTime(at(20, 16, 30));
  await updateSchedulePattern(schedule);
});
afterEach(async () => { trainWindow = null; planned = null; windows = []; vi.useRealTimers(); await db.delete(); });

it("a night off at 19:00 never takes the sleep after tomorrow's shift, and the lock guards tomorrow morning", async () => {
  vi.setSystemTime(at(20, 16, 31));
  const day = await startDay(at(20, 16, 30).toISOString());
  await setWorkContext(day.id, "OFF", "MANUAL");
  // What the shift plan offers at 19:00 on Oct 20: the sleep after the Oct 21 shift (Oct 22 06:45).
  windows = [{ kind: "SLEEP", start: at(22, 6, 45).toISOString(), end: at(22, 14, 45).toISOString(), basis: "RHYTHM" }];
  vi.setSystemTime(at(20, 19, 0));
  const { plan } = (await draftNightPlan())!;
  const sleep = plan.blocks.find((b) => b.kind === "SLEEP")!;
  expect(sleep.start).toBe(at(21, 6, 45).toISOString());
  await expect(commitNightPlan({ ...plan, blocks: [...plan.blocks, { id: "x", kind: "TASK", name: "Errand", start: at(21, 9).toISOString(), minutes: 30, fixed: false, source: "your edit" }] }))
    .rejects.toThrow(/inside your sleep/);
  // A window inside this lived day is used, with its source.
  windows = [{ kind: "SLEEP", start: at(21, 7, 0).toISOString(), end: at(21, 15, 0).toISOString(), basis: "RHYTHM" }];
  const again = (await draftNightPlan())!.plan.blocks.find((b) => b.kind === "SLEEP")!;
  expect([again.start, again.minutes, again.source]).toEqual([at(21, 7).toISOString(), 480, "your usual sleep (Garmin)"]);
});

it("a night off never takes tomorrow's train window: the workout sits before tonight's sleep, or is left off", async () => {
  vi.setSystemTime(at(20, 16, 31));
  const day = await startDay(at(20, 16, 30).toISOString());
  await setWorkContext(day.id, "OFF", "MANUAL");
  planned = { templateId: "A", restDay: false };
  // What the shift plan offers at 19:00 on Oct 20: the train window before the Oct 21 shift.
  trainWindow = { start: at(21, 15).toISOString(), end: at(21, 16, 30).toISOString() };
  vi.setSystemTime(at(20, 19, 0));
  const { plan } = (await draftNightPlan())!;
  const workout = plan.blocks.find((b) => b.kind === "WORKOUT")!;
  const sleep = plan.blocks.find((b) => b.kind === "SLEEP")!;
  expect(Date.parse(workout.start) + workout.minutes * 60_000).toBeLessThanOrEqual(Date.parse(sleep.start));
  expect(workout.source).toBe("default, change it");
  // Too late for a workout before sleep: it is left off, and the rest of the draft stays.
  vi.setSystemTime(at(21, 6, 0));
  expect((await draftNightPlan())!.plan.blocks.some((b) => b.kind === "WORKOUT")).toBe(false);
});
