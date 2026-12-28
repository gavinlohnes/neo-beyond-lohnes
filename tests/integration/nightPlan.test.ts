import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { setWorkContext, startDay, updateSchedulePattern } from "../../src/application/commands";
import { clearNightPlan, commitNightPlan, draftNightPlan, getNightPlan, nextNightBlock, undoNightPlan } from "../../src/application/nightPlan";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { nightPlanProblem, nightRoom, type NightBlock, type NightPlan } from "../../src/domain/nightPlan";

/**
 * GRAYSON-NIGHTPLAN-001 L7a (Night Loop piece 1, Gavin 2026-12-28): the app drafts tonight from his own data, only his
 * ADD TO MY NIGHT stores it, UNDO takes it back, and nothing is ever stored inside his sleep. Tue Oct 27 2026 is a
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
const hm = (iso: string) => new Date(iso).toTimeString().slice(0, 5);
const rows = (plan: NightPlan) => plan.blocks.map((b) => `${hm(b.start)} ${b.kind} ${b.minutes}${b.fixed ? " fixed" : ""}`);
async function workDay(work: "WORK" | "OFF" = "WORK") {
  vi.setSystemTime(at(27, 16, 31));
  const day = await startDay(at(27, 16, 30).toISOString());
  await setWorkContext(day.id, work, "MANUAL");
  return day;
}
const flexible = (plan: NightPlan, kind: NightBlock["kind"]) => plan.blocks.find((b) => b.kind === kind)!;

describe("the 16:30 briefing (tonight's plan)", () => {
  it("drafts the shift, travel and get ready from his schedule, a meal before leaving and the locked sleep after", async () => {
    await workDay();
    vi.setSystemTime(at(27, 16, 32));
    const draft = (await draftNightPlan())!;
    expect(rows(draft.plan).filter((r) => !r.includes("WORKOUT"))).toEqual([
      // 16:00 has passed: the meal goes at the next five minutes.
      "16:35 MEAL 30",
      "17:10 GET_READY 20 fixed",
      "17:30 TRAVEL 30 fixed",
      "18:00 SHIFT 720 fixed",
      "06:45 SLEEP 420 fixed",
    ]);
    expect(nightPlanProblem(draft.plan)).toBeNull();
    // Drafting stores nothing.
    expect(await db.events.where("type").equals("NIGHT_PLAN_SET").count()).toBe(0);
  });

  it("a night off has no shift block; the sleep block still anchors it", async () => {
    await workDay("OFF");
    const draft = (await draftNightPlan())!;
    expect(draft.plan.blocks.some((b) => b.kind === "SHIFT" || b.kind === "TRAVEL" || b.kind === "GET_READY")).toBe(false);
    expect(draft.plan.blocks.filter((b) => b.kind === "SLEEP")).toHaveLength(1);
  });

  it("ADD TO MY NIGHT stores his edits; UNDO leaves no plan; a second add and a clear work the same way", async () => {
    const day = await workDay();
    const { plan } = (await draftNightPlan())!;
    const meal = flexible(plan, "MEAL");
    const edited: NightPlan = { ...plan, blocks: [...plan.blocks.filter((b) => b !== meal), { ...meal, start: at(27, 16, 45).toISOString(), minutes: 25, byHand: true, source: "your edit" },
      { id: "dogs", kind: "OTHER", name: "Dogs", start: at(27, 17, 0).toISOString(), minutes: 10, fixed: false, source: "your edit", byHand: true }] };
    const { eventId } = await commitNightPlan(edited);
    const saved = (await getNightPlan(day.id)).plan!;
    expect(rows(saved).filter((r) => !r.includes("WORKOUT"))).toEqual(["16:45 MEAL 25", "17:00 OTHER 10", "17:10 GET_READY 20 fixed", "17:30 TRAVEL 30 fixed", "18:00 SHIFT 720 fixed", "06:45 SLEEP 420 fixed"]);
    expect(nextNightBlock(saved, at(27, 16, 50))!.name).toBe("Pre-shift meal");
    expect(await undoNightPlan(day.id, eventId)).toBe(true);
    expect((await getNightPlan(day.id)).plan).toBeNull();
    await commitNightPlan(edited);
    expect((await getNightPlan(day.id)).plan).not.toBeNull();
    expect(await clearNightPlan(day.id)).not.toBeNull();
    expect((await getNightPlan(day.id)).plan).toBeNull();
    const actions = (await db.events.where("type").equals("NIGHT_PLAN_SET").toArray()).sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0)).map((e) => (e.payload as { action: string }).action);
    expect(actions).toEqual(["COMMIT", "UNDO", "COMMIT", "CLEAR"]);
  });

  it("refuses anything inside his sleep, and a fixed block he didn't set comes from the app, not the card", async () => {
    await workDay();
    const { plan } = (await draftNightPlan())!;
    const inSleep: NightPlan = { ...plan, blocks: [...plan.blocks, { id: "x", kind: "TASK", name: "Errand", start: at(28, 9).toISOString(), minutes: 30, fixed: false, source: "your edit" }] };
    await expect(commitNightPlan(inSleep)).rejects.toThrow(/inside your sleep/);
    // A card that moved the shift itself: the stored shift is still his schedule's.
    const moved: NightPlan = { ...plan, blocks: plan.blocks.map((b) => (b.kind === "SHIFT" ? { ...b, start: at(27, 20).toISOString() } : b)) };
    await commitNightPlan(moved);
    const saved = (await getNightPlan(plan.beyondDayId)).plan!;
    expect(hm(flexible(saved, "SHIFT").start)).toBe("18:00");
  });

  it("his own sleep and travel lengths are kept; travel and get ready stay against the shift", async () => {
    await workDay();
    const { plan } = (await draftNightPlan())!;
    const blocks = plan.blocks.map((b) => (b.kind === "SLEEP" ? { ...b, start: at(28, 7).toISOString(), minutes: 480, byHand: true as const, source: "your edit" }
      : b.kind === "TRAVEL" ? { ...b, minutes: 45, byHand: true as const, source: "your edit" } : b));
    await commitNightPlan({ ...plan, blocks });
    const saved = (await getNightPlan(plan.beyondDayId)).plan!;
    expect(rows(saved).filter((r) => r.includes("fixed"))).toEqual(["16:55 GET_READY 20 fixed", "17:15 TRAVEL 45 fixed", "18:00 SHIFT 720 fixed", "07:00 SLEEP 480 fixed"]);
  });

  it("a draft made before the shift changed can't be added", async () => {
    const day = await workDay();
    const { plan } = (await draftNightPlan())!;
    await setWorkContext(day.id, "OFF", "MANUAL");
    await expect(commitNightPlan(plan)).rejects.toThrow(/Tonight changed/);
    expect((await getNightPlan(day.id)).plan).toBeNull();
  });

  it("the room line: padded 20% with 10-min buffers against the time before leaving", () => {
    const blocks: NightBlock[] = [
      { id: "a", kind: "WORKOUT", name: "Lift", start: at(27, 16, 40).toISOString(), minutes: 60, fixed: false, source: "" },
      { id: "b", kind: "MEAL", name: "Meal", start: at(27, 16, 50).toISOString(), minutes: 30, fixed: false, source: "" },
      { id: "r", kind: "GET_READY", name: "Get ready", start: at(27, 17, 10).toISOString(), minutes: 20, fixed: true, source: "" },
      { id: "s", kind: "SLEEP", name: "Sleep", start: at(28, 6, 45).toISOString(), minutes: 420, fixed: true, source: "" },
    ];
    const room = nightRoom({ beyondDayId: "d", blocks, contextKey: "" }, at(27, 16, 30))!;
    // (60 + 30) × 1.2 + 2 × 10 = 128 needed; 16:30 → 17:10 = 40 free.
    expect(room).toEqual({ needMinutes: 128, freeMinutes: 40, overMinutes: 88 });
    expect(nightRoom({ beyondDayId: "d", blocks: blocks.slice(2), contextKey: "" }, at(27, 16, 30))).toBeNull();
  });
});
