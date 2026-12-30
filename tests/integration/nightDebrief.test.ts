import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { markWorkEnded, markWorkStarted, setWorkContext, startDay, updateSchedulePattern } from "../../src/application/commands";
import { logManualMeal } from "../../src/application/nutritionCommands";
import { commitNightPlan, draftNightPlan } from "../../src/application/nightPlan";
import { debriefFact, getNightDebrief, getNightTag, onNightDebriefRequest, requestNightDebrief, setNightTag, shiftFact, takeNightDebriefRequest, undoNightTag } from "../../src/application/nightDebrief";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import type { NightBlock } from "../../src/domain/nightPlan";

/**
 * GRAYSON-NIGHT-DEBRIEF-001 (Night Loop piece 2, Gavin 2026-12-28 "Build the Night Loop"): after WORK ENDED, the night
 * against the plan in plain facts, his own CALM / NORMAL / BUSY with UNDO, and the sleep ahead. Tue Oct 27 2026 is a
 * Week A work day in the default rotation (18:00–06:00).
 */
beforeEach(async () => {
  await db.open(); localStorage.clear(); vi.useFakeTimers({ toFake: ["Date"] });
  const { id: _i, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  vi.setSystemTime(at(27, 16, 30));
  await updateSchedulePattern(schedule);
});
afterEach(async () => { vi.useRealTimers(); await db.delete(); });

const at = (d: number, h: number, m = 0) => new Date(2026, 9, d, h, m);
async function workDay() {
  vi.setSystemTime(at(27, 16, 31));
  const day = await startDay(at(27, 16, 30).toISOString());
  await setWorkContext(day.id, "WORK", "MANUAL");
  return day;
}
const block = (kind: NightBlock["kind"], name: string, start: Date, minutes: number): NightBlock => ({ id: name, kind, name, start: start.toISOString(), minutes, fixed: false, source: "test" });

describe("the night's facts", () => {
  it("a planned meal or workout sits beside what was recorded near it; other blocks just say how long", () => {
    const lunch = block("MEAL", "Lunch", at(28, 1, 30), 30);
    expect(debriefFact(lunch, [{ at: at(28, 1, 55).toISOString(), name: "Chicken bowl" }], [])).toBe("Logged 01:55: Chicken bowl");
    expect(debriefFact(lunch, [{ at: at(28, 4, 0).toISOString(), name: "Snack" }], [])).toBe("No meal logged near it");
    const lift = block("WORKOUT", "Lift", at(27, 16, 45), 45);
    expect(debriefFact(lift, [], [{ startedAt: at(27, 17, 0).toISOString(), endedAt: at(27, 17, 40).toISOString() }])).toBe("Workout 17:00–17:40");
    expect(debriefFact(lift, [], [])).toBe("No workout recorded near it");
    expect(debriefFact(block("OTHER", "Dogs", at(27, 17, 0), 10), [], [])).toBe("10 min planned");
  });

  it("the shift line says in and out, and the end against the schedule in minutes", () => {
    expect(shiftFact(at(27, 18, 2).toISOString(), at(28, 6, 14).toISOString(), at(28, 6).toISOString())).toBe("In 18:02 · out 06:14, 14 min after 06:00");
    expect(shiftFact(at(27, 18).toISOString(), at(28, 5, 50).toISOString(), at(28, 6).toISOString())).toBe("In 18:00 · out 05:50, 10 min before 06:00");
    expect(shiftFact(null, at(28, 6).toISOString(), at(28, 6).toISOString())).toBe("Out 06:00, as scheduled");
    expect(shiftFact(null, null, null)).toBeNull();
  });
});

describe("THE NIGHT after WORK ENDED", () => {
  it("reads the plan against the night, the shift and the sleep ahead; it writes nothing", async () => {
    const day = await workDay();
    vi.setSystemTime(at(27, 16, 40));
    const { plan } = (await draftNightPlan())!;
    await commitNightPlan({ ...plan, blocks: [...plan.blocks, block("MEAL", "Lunch", at(28, 1, 30), 30)] });
    vi.setSystemTime(at(27, 18, 2)); await markWorkStarted(day.id);
    vi.setSystemTime(at(28, 1, 50)); await logManualMeal(day.id, { name: "Chicken bowl", calories: 500, proteinG: 40, carbsG: 40, fatG: 15 });
    vi.setSystemTime(at(28, 6, 14)); await markWorkEnded(day.id);
    const before = await db.events.count();
    const d = await getNightDebrief(day.id, new Date());
    expect(d.shift).toBe("In 18:02 · out 06:14, 14 min after 06:00");
    expect(d.planned).toBe(true);
    expect(d.rows.find((r) => r.name === "Lunch")).toMatchObject({ planned: "01:30–02:00", fact: "Logged 01:50: Chicken bowl" });
    expect(d.rows.every((r) => !["Shift", "Sleep", "Travel to work", "Get ready"].includes(r.name))).toBe(true);
    expect(d.sleep).toMatchObject({ source: "your plan", minutes: 420 });
    expect(new Date(d.sleep!.start).toTimeString().slice(0, 5)).toBe("06:45");
    expect(d.tag).toEqual({ tag: null, eventId: null });
    expect(await db.events.count()).toBe(before);
  });

  it("one logged meal answers one planned block only, the earliest near it (review of #1105, 3)", async () => {
    const day = await workDay();
    vi.setSystemTime(at(27, 16, 40));
    const { plan } = (await draftNightPlan())!;
    await commitNightPlan({ ...plan, blocks: [...plan.blocks, block("MEAL", "Lunch", at(28, 1, 30), 30), block("MEAL", "Snack", at(28, 2, 15), 15)] });
    vi.setSystemTime(at(28, 1, 50)); await logManualMeal(day.id, { name: "Chicken bowl", calories: 500, proteinG: 40, carbsG: 40, fatG: 15 });
    const d = await getNightDebrief(day.id, new Date());
    expect(d.rows.find((r) => r.name === "Lunch")?.fact).toBe("Logged 01:50: Chicken bowl");
    expect(d.rows.find((r) => r.name === "Snack")?.fact).toBe("No meal logged near it");
  });

  it("with no plan it says so plainly, and the sleep comes from his sleep plan", async () => {
    const day = await workDay();
    vi.setSystemTime(at(28, 6, 0)); await markWorkEnded(day.id);
    const d = await getNightDebrief(day.id, new Date());
    expect(d.planned).toBe(false);
    expect(d.rows).toEqual([]);
    expect(d.sleep?.source).not.toBe("your plan");
  });

  it("his word for the night: only his tap saves it, the same word again writes nothing, null takes it off, UNDO puts the last back", async () => {
    const day = await workDay();
    const busy = (await setNightTag(day.id, "BUSY"))!;
    expect((await getNightTag(day.id)).tag).toBe("BUSY");
    expect(await setNightTag(day.id, "BUSY")).toBeNull();
    const calm = (await setNightTag(day.id, "CALM"))!;
    expect(await undoNightTag(day.id, busy.eventId)).toBe(false);
    expect(await undoNightTag(day.id, calm.eventId)).toBe(true);
    expect((await getNightTag(day.id)).tag).toBe("BUSY");
    await setNightTag(day.id, null);
    expect((await getNightTag(day.id)).tag).toBeNull();
    await expect(setNightTag(day.id, "WILD" as never)).rejects.toThrow(/NIGHT_TAG_INVALID/);
    const events = await db.events.where("type").equals("NIGHT_TAG_SET").toArray();
    expect(events.every((e) => e.beyondDayId === day.id && e.source === "USER")).toBe(true);
  });

  it("a closed lived day can't be tagged", async () => {
    await expect(setNightTag("no-such-day", "CALM")).rejects.toThrow(/NIGHT_TAG_OTHER_DAY/);
  });

  it("WORK ENDED's request opens the debrief once, for that lived day only, and only for a few minutes", () => {
    const heard = vi.fn();
    const off = onNightDebriefRequest(heard);
    requestNightDebrief("day-1");
    expect(heard).toHaveBeenCalledTimes(1);
    expect(takeNightDebriefRequest("day-2")).toBe(false);
    expect(takeNightDebriefRequest("day-1")).toBe(true);
    expect(takeNightDebriefRequest("day-1")).toBe(false);
    // A tap made where it can't show never opens it later by surprise: the ask lasts five minutes.
    requestNightDebrief("day-1", 1_000);
    expect(takeNightDebriefRequest("day-1", 1_000 + 5 * 60_000 + 1)).toBe(false);
    expect(takeNightDebriefRequest("day-1", 1_000 + 5 * 60_000 + 2)).toBe(false);
    off();
  });
});
