import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { setWorkContext, startDay, updateSchedulePattern } from "../../src/application/commands";
import { draftNightPlan } from "../../src/application/nightPlan";
import { getMemoryFacts, projectMemory, recordMemory } from "../../src/application/memory";
import { readPersonalSources } from "../../src/application/operatorContext";
import { applyStandingOrders, orderMark, readClock, readOrderRule, standingOrders, type StandingOrder } from "../../src/application/standingOrders";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { nightPlanProblem, type NightBlock } from "../../src/domain/nightPlan";
import type { StandingOrderScope } from "../../src/domain/memory";
import { REGISTRY } from "../../src/application/alfred/alfredTools";

/**
 * GRAYSON-STANDING-ORDERS-001 (DN-3): his standing orders shape tonight's draft. Made-up orders only. Tue Oct 27 2026 is
 * a Week A work day in the default rotation (18:00–06:00); the lived day starts 16:30.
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
async function day(work: "WORK" | "OFF" = "WORK") {
  vi.setSystemTime(at(27, 16, 31));
  const d = await startDay(at(27, 16, 30).toISOString());
  await setWorkContext(d.id, work, "MANUAL");
  return d;
}
async function order(dayId: string, statement: string, extra: { scope?: StandingOrderScope; until?: string } = {}) {
  return recordMemory({ dayId, factId: crypto.randomUUID(), expectedPreviousId: null, action: "CREATED", kind: "CONSTRAINT", statement, ...extra });
}

describe("reading his words as a time rule", () => {
  it("reads a kind and a clock time, and leaves anything else alone", () => {
    expect(readClock("04:00")).toBe(240);
    expect(readClock("4am")).toBe(240);
    expect(readClock("4:30 pm")).toBe(16 * 60 + 30);
    expect(readClock("midnight")).toBe(0);
    expect(readClock("4")).toBeNull();
    expect(readOrderRule("No lifting after 04:00")).toEqual({ kinds: ["WORKOUT"], type: "after", at: 240 });
    expect(readOrderRule("no meals before 5pm.")).toEqual({ kinds: ["MEAL"], type: "before", at: 17 * 60 });
    expect(readOrderRule("Nothing between 01:00 and 02:00")).toMatchObject({ type: "between", at: 60, to: 120 });
    expect(readOrderRule("No naps between 23:00 and 01:00")).toEqual({ kinds: ["NAP"], type: "between", at: 23 * 60, to: 60 });
    // Not a time rule: kept as words for Delta.
    expect(readOrderRule("Keep my first morning after nights quiet.")).toBeNull();
    expect(readOrderRule("No caffeine after 02:00")).toBeNull();
    expect(readOrderRule("No lifting after 4")).toBeNull();
  });

  it("a mark fits the block's source line", () => {
    expect(orderMark("No lifting after 04:00")).toBe("per your order: No lifting after 04:00");
    expect(orderMark("x".repeat(200)).length).toBe(80);
  });
});

describe("applying orders to a draft (pure)", () => {
  // A night off: the lived day starts Tue 16:30, sleep 08:00–15:00 Wed, a workout drafted at 04:30.
  const dayStart = at(27, 16, 30).getTime();
  const clockMs = (min: number) => { const d = new Date(dayStart); d.setHours(Math.floor(min / 60), min % 60, 0, 0); if (d.getTime() < dayStart) d.setDate(d.getDate() + 1); return d.getTime(); };
  const b = (kind: NightBlock["kind"], start: Date, minutes: number, extra: Partial<NightBlock> = {}): NightBlock =>
    ({ id: kind, kind, name: kind === "WORKOUT" ? "Lift" : kind, start: start.toISOString(), minutes, fixed: kind === "SLEEP", source: "default", ...extra });
  const blocks = [b("WORKOUT", at(28, 4, 30), 60), b("SLEEP", at(28, 8), 420)];
  const lift = (scope: StandingOrderScope): StandingOrder => ({ factId: "o1", words: "No lifting after 04:00", scope, until: null, rule: readOrderRule("No lifting after 04:00") });
  const ctx = (work: boolean) => ({ work, dayStartMs: dayStart, earliestMs: dayStart, clockMs });

  it("\"no lifting after 04:00\" on work nights keeps the workout before 04:00 on a work night only", () => {
    const onWork = applyStandingOrders(blocks, [lift("WORK_NIGHTS")], ctx(true));
    const w = onWork.blocks.find((x) => x.kind === "WORKOUT")!;
    expect(hm(w.start)).toBe("03:00"); // the nearest start that ends by 04:00
    expect(w.source).toBe("per your order: No lifting after 04:00");
    const offNight = applyStandingOrders(blocks, [lift("WORK_NIGHTS")], ctx(false));
    expect(offNight.blocks.find((x) => x.kind === "WORKOUT")).toEqual(blocks[0]);
  });

  it("a block that must move never lands on a block that keeps its orders, wherever it sits in the night", () => {
    const window: StandingOrder = { factId: "o3", words: "Nothing between 18:00 and 19:30", scope: "ALL", until: null, rule: readOrderRule("Nothing between 18:00 and 19:30") };
    const night = [b("WORKOUT", at(27, 18, 30), 60), b("MEAL", at(27, 20), 30), b("SLEEP", at(28, 8), 420)];
    const out = applyStandingOrders(night, [window], ctx(false));
    const w = out.blocks.find((x) => x.kind === "WORKOUT")!, m = out.blocks.find((x) => x.kind === "MEAL")!;
    expect(hm(m.start)).toBe("20:00");
    // 19:30 would end on the meal; 17:00 (ending 18:00) is the nearest start that keeps the order and overlaps nothing.
    expect(hm(w.start)).toBe("17:00");
    expect(Date.parse(w.start) >= Date.parse(m.start) + 30 * 60_000 || Date.parse(w.start) + 60 * 60_000 <= Date.parse(m.start)).toBe(true);
  });

  it("never moves into sleep, never moves his own edit, and leaves off a block with nowhere to go", () => {
    const noAfter = (w: string): StandingOrder => ({ factId: "o2", words: w, scope: "ALL", until: null, rule: readOrderRule(w) });
    // Sleep 08:00–15:00; "nothing before 09:00" would land on sleep; the nearest free start is 15:00.
    const moved = applyStandingOrders([b("WORKOUT", at(28, 4, 30), 60), b("SLEEP", at(28, 8), 420)], [noAfter("No lifting before 09:00")], ctx(false));
    const w = moved.blocks.find((x) => x.kind === "WORKOUT")!;
    expect(hm(w.start)).toBe("15:00");
    expect(nightPlanProblem({ beyondDayId: "d", blocks: moved.blocks, contextKey: "" })).toBeNull();
    // His own edit stays where he put it.
    const mine = applyStandingOrders([b("WORKOUT", at(28, 4, 30), 60, { byHand: true, source: "your edit" }), b("SLEEP", at(28, 8), 420)], [lift("ALL")], ctx(true));
    expect(hm(mine.blocks.find((x) => x.kind === "WORKOUT")!.start)).toBe("04:30");
    // A 60-minute lift that must end by 16:45 can't start before 16:30 (the day's start): left off, with one line.
    const none = applyStandingOrders([b("WORKOUT", at(28, 4, 30), 60), b("SLEEP", at(28, 8), 420)], [noAfter("No lifting after 16:45")], ctx(true));
    expect(none.blocks.some((x) => x.kind === "WORKOUT")).toBe(false);
    expect(none.leftOff).toEqual(['Lift is off tonight\'s draft: it doesn\'t fit your order "No lifting after 16:45".']);
  });
});

describe("standing orders in tonight's draft, memory and Delta's context", () => {
  it("an order moves tonight's meal and marks it; a night it doesn't cover keeps the default", async () => {
    const d = await day();
    vi.setSystemTime(at(27, 16, 32));
    expect(hm((await draftNightPlan())!.plan.blocks.find((x) => x.kind === "MEAL")!.start)).toBe("16:35");
    await order(d.id, "No meals before 06:00", { scope: "WORK_NIGHTS" });
    const draft = (await draftNightPlan())!;
    const meal = draft.plan.blocks.find((x) => x.kind === "MEAL")!;
    expect(hm(meal.start)).toBe("06:00"); // after the shift, before his sleep
    expect(meal.source).toBe("per your order: No meals before 06:00");
    expect(meal.name).toBe("Meal"); // no longer "Pre-shift meal" once it sits after the shift's start
    expect(nightPlanProblem(draft.plan)).toBeNull();
    // Drafting stores nothing.
    expect(await db.events.where("type").equals("NIGHT_PLAN_SET").count()).toBe(0);
  });

  it("an order on nights off leaves a work night's draft as it was", async () => {
    const d = await day();
    vi.setSystemTime(at(27, 16, 32));
    await order(d.id, "No meals before 06:00", { scope: "NIGHTS_OFF" });
    expect(hm((await draftNightPlan())!.plan.blocks.find((x) => x.kind === "MEAL")!.start)).toBe("16:35");
  });

  it("an order whose last day has passed leaves the draft and Delta's context, and is announced", async () => {
    const d = await day();
    vi.setSystemTime(at(27, 16, 32));
    await order(d.id, "No meals before 06:00", { until: "2026-10-26" });
    await order(d.id, "No meals after 05:00", { until: "2026-10-27" }); // still in force today: the last day it applies
    const draft = (await draftNightPlan())!;
    expect(draft.ended).toEqual([expect.objectContaining({ until: "2026-10-26", line: 'Your order "No meals before 06:00" ended Oct 26.' })]);
    expect(hm(draft.plan.blocks.find((x) => x.kind === "MEAL")!.start)).toBe("16:35");
    const context = (await readPersonalSources()).map((s) => s.text).join("\n");
    expect(context).not.toContain("No meals before 06:00");
    expect(context).toContain("No meals after 05:00");
    expect(context).toContain("until Oct 27");
  });

  it("an order the draft can't read is kept as Delta's context and said so", async () => {
    const d = await day();
    await order(d.id, "Keep my first morning after nights quiet.", { scope: "WORK_NIGHTS" });
    const { inForce } = standingOrders(await getMemoryFacts(), "2026-10-27");
    expect(inForce).toEqual([expect.objectContaining({ words: "Keep my first morning after nights quiet.", rule: null })]);
    const context = (await readPersonalSources()).map((s) => s.text).join("\n");
    expect(context).toContain("Keep my first morning after nights quiet.");
    expect(context).toContain("on work nights only");
    expect(context).toContain("the plan draft can't apply it");
    // A plain constraint with no nights, no last day and no time rule reads as it always has.
    await order(d.id, "Placeholder plain constraint");
    const plain = (await readPersonalSources()).map((s) => s.text).find((t) => t.includes("Placeholder plain constraint"))!;
    expect(plain).not.toContain("standing order");
  });

  it("old events without the new fields parse; a correction keeps, changes or clears them; other kinds can't carry them", async () => {
    const d = await day();
    const plain = await recordMemory({ dayId: d.id, factId: "c1", expectedPreviousId: null, action: "CREATED", kind: "CONSTRAINT", statement: "No lifting after 04:00" });
    const events = await db.events.where("type").equals("MEMORY_RECORDED").toArray();
    expect(JSON.stringify(events[0]!.payload)).not.toMatch(/until|scope/);
    expect(projectMemory(events)[0]).toMatchObject({ statement: "No lifting after 04:00", status: "ACTIVE" });
    expect(plain.until).toBeUndefined();
    const dated = await recordMemory({ dayId: d.id, factId: "c1", expectedPreviousId: plain.id, action: "CORRECTED", until: "2027-01-10", scope: "WORK_NIGHTS" });
    expect(dated).toMatchObject({ until: "2027-01-10", scope: "WORK_NIGHTS" });
    const reworded = await recordMemory({ dayId: d.id, factId: "c1", expectedPreviousId: dated.id, action: "CORRECTED", statement: "No lifting after 03:30" });
    expect(reworded).toMatchObject({ statement: "No lifting after 03:30", until: "2027-01-10", scope: "WORK_NIGHTS" });
    const stopped = await recordMemory({ dayId: d.id, factId: "c1", expectedPreviousId: reworded.id, action: "IRRELEVANT" });
    const restored = await recordMemory({ dayId: d.id, factId: "c1", expectedPreviousId: stopped.id, action: "RESTORED" });
    expect(restored).toMatchObject({ until: "2027-01-10", scope: "WORK_NIGHTS" });
    const cleared = await recordMemory({ dayId: d.id, factId: "c1", expectedPreviousId: restored.id, action: "CORRECTED", until: null, scope: null });
    expect(cleared.until).toBeUndefined(); expect(cleared.scope).toBeUndefined();
    // Saving the same thing again changes nothing.
    expect((await recordMemory({ dayId: d.id, factId: "c1", expectedPreviousId: cleared.id, action: "CORRECTED", until: null })).id).toBe(cleared.id);
    // A prep memory takes no order fields; a stored one would be refused on read.
    const prep = await recordMemory({ dayId: d.id, factId: "p1", expectedPreviousId: null, action: "CREATED", kind: "PREP_FOOD", statement: "Frozen meals", until: "2027-01-10" });
    expect(prep.until).toBeUndefined();
    const bad = { ...events[0]!, id: "bad", payload: { ...(events[0]!.payload as object), factId: "x", kind: "PREP_FOOD", until: "2027-01-10" } };
    expect(() => projectMemory([bad])).toThrow(/incomplete or conflicting/);
  });

  it("Delta's card never keeps a last day that has already passed", () => {
    vi.setSystemTime(at(27, 17));
    const parse = (i: Record<string, unknown>) => REGISTRY.standing_order.parse!(i);
    expect(parse({ text: "No lifting after 04:00", until: "2026-10-26" })).toEqual({ kind: "standing_order", text: "No lifting after 04:00" });
    expect(parse({ text: "No lifting after 04:00", until: "2026-10-27", scope: "WORK_NIGHTS" })).toEqual({ kind: "standing_order", text: "No lifting after 04:00", until: "2026-10-27", scope: "WORK_NIGHTS" });
  });
});
