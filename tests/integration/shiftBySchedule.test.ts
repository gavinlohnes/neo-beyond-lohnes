import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { markWorkEnded, markWorkStarted, retimeWorkMark, setWorkContext, startDay, voidWorkMark } from "../../src/application/commands";
import { getWorkMarks } from "../../src/application/queries";
import { nextShiftEdge, setStayingLate, settleShiftBySchedule, STAYING_LATE_HOLD_HOURS } from "../../src/application/shiftBySchedule";

/**
 * GRAYSON-SHIFT-TIMELINE-001 (Gavin, 2026-12-28): the shift starts and ends on its own from his schedule when nothing
 * was tapped. Tue Oct 27 2026 is a Week A work day in the default rotation (18:00–06:00).
 */
beforeEach(async () => { await db.open(); localStorage.clear(); vi.useFakeTimers({ toFake: ["Date"] }); });
afterEach(async () => { vi.useRealTimers(); await db.delete(); });

const at = (d: number, h: number, m = 0) => new Date(2026, 9, d, h, m);
async function workDay() {
  vi.setSystemTime(at(27, 16, 35));
  const day = await startDay();
  await setWorkContext(day.id, "WORK", "MANUAL");
  return day;
}
const typed = async (dayId: string) => (await db.events.where("beyondDayId").equals(dayId).toArray()).filter((e) => e.type.startsWith("WORK_PERIOD")).sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));

describe("the shift by schedule", () => {
  it("writes nothing before the start, the start at 18:00 once it has passed, and the end at 06:00 once that has", async () => {
    const day = await workDay();
    vi.setSystemTime(at(27, 17, 59));
    expect(await settleShiftBySchedule()).toBeNull();
    expect(await nextShiftEdge()).toEqual(at(27, 18));
    vi.setSystemTime(at(27, 19, 11));
    expect(await settleShiftBySchedule()).toEqual({ dayId: day.id, started: true, ended: false });
    expect(await settleShiftBySchedule()).toBeNull();
    const marks = await getWorkMarks(day.id);
    expect(marks.started).toMatchObject({ occurredAt: at(27, 18).toISOString(), bySchedule: true });
    expect(marks.ended).toBeUndefined();
    expect(await nextShiftEdge()).toEqual(at(28, 6));
    vi.setSystemTime(at(28, 9));
    expect(await settleShiftBySchedule()).toEqual({ dayId: day.id, started: false, ended: true });
    expect((await getWorkMarks(day.id)).ended).toMatchObject({ occurredAt: at(28, 6).toISOString(), bySchedule: true });
    const events = await typed(day.id);
    expect(events.map((e) => [e.type, e.source])).toEqual([["WORK_PERIOD_STARTED", "SYSTEM"], ["WORK_PERIOD_ENDED", "SYSTEM"]]);
  });

  it("opened first after the end, it records both edges at their scheduled times", async () => {
    const day = await workDay();
    vi.setSystemTime(at(28, 7));
    expect(await settleShiftBySchedule()).toEqual({ dayId: day.id, started: true, ended: true });
    const marks = await getWorkMarks(day.id);
    expect([marks.started?.occurredAt, marks.ended?.occurredAt]).toEqual([at(27, 18).toISOString(), at(28, 6).toISOString()]);
  });

  it("keeps a tapped start and a tapped end as tapped", async () => {
    const day = await workDay();
    vi.setSystemTime(at(27, 17, 50)); await markWorkStarted(day.id);
    vi.setSystemTime(at(27, 19)); expect(await settleShiftBySchedule()).toBeNull();
    expect((await getWorkMarks(day.id)).started).toMatchObject({ occurredAt: at(27, 17, 50).toISOString() });
    expect((await getWorkMarks(day.id)).started?.bySchedule).toBeUndefined();
    vi.setSystemTime(at(28, 6, 20)); await markWorkEnded(day.id);
    vi.setSystemTime(at(28, 8)); expect(await settleShiftBySchedule()).toBeNull();
    expect((await getWorkMarks(day.id)).ended).toMatchObject({ occurredAt: at(28, 6, 20).toISOString() });
  });

  it("records nothing on a day set OFF, or with no shift in the schedule", async () => {
    vi.setSystemTime(at(27, 16, 35));
    const day = await startDay(); await setWorkContext(day.id, "OFF", "MANUAL");
    vi.setSystemTime(at(28, 7));
    expect(await settleShiftBySchedule()).toBeNull();
    expect(await typed(day.id)).toEqual([]);
    expect(await nextShiftEdge()).toBeNull();
  });

  it("STAYING LATE holds the end until WORK ENDED, and a forgotten hold lapses", async () => {
    const day = await workDay();
    vi.setSystemTime(at(27, 19)); await settleShiftBySchedule();
    setStayingLate(day.id, true);
    vi.setSystemTime(at(28, 6, 30)); expect(await settleShiftBySchedule()).toBeNull();
    vi.setSystemTime(at(28, 6 + STAYING_LATE_HOLD_HOURS, 1));
    expect(await settleShiftBySchedule()).toEqual({ dayId: day.id, started: false, ended: true });
    expect((await getWorkMarks(day.id)).ended?.occurredAt).toBe(at(28, 6).toISOString());
  });

  it("STAYING LATE, then the real tap: the tapped time stands", async () => {
    const day = await workDay();
    vi.setSystemTime(at(27, 19)); await settleShiftBySchedule();
    setStayingLate(day.id, true);
    vi.setSystemTime(at(28, 6, 40)); await markWorkEnded(day.id);
    vi.setSystemTime(at(28, 8)); expect(await settleShiftBySchedule()).toBeNull();
    expect((await getWorkMarks(day.id)).ended).toMatchObject({ occurredAt: at(28, 6, 40).toISOString() });
  });

  it("never re-adds a mark he removed, and a fix to a schedule mark stands", async () => {
    const day = await workDay();
    vi.setSystemTime(at(28, 7)); await settleShiftBySchedule();
    expect(await retimeWorkMark(day.id, "ENDED", at(28, 6, 25).toISOString())).toBe(true);
    expect((await getWorkMarks(day.id)).ended).toMatchObject({ occurredAt: at(28, 6, 25).toISOString(), retimed: true, bySchedule: true });
    expect(await voidWorkMark(day.id, "ENDED")).toBe(true);
    vi.setSystemTime(at(28, 8)); expect(await settleShiftBySchedule()).toBeNull();
    expect((await getWorkMarks(day.id)).ended).toBeUndefined();
  });

  it("a start tapped after the scheduled end gets no end before it", async () => {
    const day = await workDay();
    vi.setSystemTime(at(28, 6, 30)); expect(await markWorkStarted(day.id)).toBe(true);
    vi.setSystemTime(at(28, 7)); expect(await settleShiftBySchedule()).toBeNull();
    expect((await getWorkMarks(day.id)).ended).toBeUndefined();
  });
});

describe("in history", () => {
  it("a schedule mark says so", async () => {
    const { describeEvent } = await import("../../src/ui/screens/history/historyCopy");
    expect(describeEvent({ type: "WORK_PERIOD_STARTED", payload: { bySchedule: true } } as never)).toBe("Shift started by schedule (nothing was tapped).");
    expect(describeEvent({ type: "WORK_PERIOD_ENDED", payload: { bySchedule: true } } as never)).toBe("Shift ended by schedule (nothing was tapped).");
    expect(describeEvent({ type: "WORK_PERIOD_ENDED", payload: {} } as never)).toBe("Work marked ended.");
  });
});
