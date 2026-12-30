import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { setWorkContext, startDay, updateSchedulePattern } from "../../src/application/commands";
import { commitNightPlan, draftNightPlan, offerNightPlan, proposeNightPlan, takeOfferedNightPlan } from "../../src/application/nightPlan";
import { REGISTRY } from "../../src/application/alfred/alfredTools";
import { nightPlanMarks } from "../../src/application/livedDayMap";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import type { NightPlan } from "../../src/domain/nightPlan";

/**
 * GRAYSON-NIGHTPLAN-001 L7a part 2 (Night Loop piece 1b, Gavin 2026-12-28 "Build the Night Loop"): Delta reads tonight
 * from his words into one card. BEYOND puts his shift, travel, get ready and sleep around it from his own data, never
 * Delta's; the card only opens tonight's plan, and nothing is stored until his ADD TO MY NIGHT. Tue Oct 27 2026 is a
 * Week A work day in the default rotation (18:00–06:00).
 */
beforeEach(async () => {
  await db.open(); localStorage.clear(); vi.useFakeTimers({ toFake: ["Date"] });
  const { id: _i, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  vi.setSystemTime(at(27, 16, 30));
  await updateSchedulePattern(schedule);
  takeOfferedNightPlan();
});
afterEach(async () => { vi.useRealTimers(); await db.delete(); });

const at = (d: number, h: number, m = 0) => new Date(2026, 9, d, h, m);
const hm = (iso: string) => new Date(iso).toTimeString().slice(0, 5);
const rows = (plan: NightPlan) => plan.blocks.map((b) => `${hm(b.start)} ${b.kind} ${b.name} ${b.minutes}${b.fixed ? " fixed" : ""}`);
async function workDay() {
  vi.setSystemTime(at(27, 16, 31));
  const day = await startDay(at(27, 16, 30).toISOString());
  await setWorkContext(day.id, "WORK", "MANUAL");
  vi.setSystemTime(at(27, 16, 40));
  return day;
}

describe("Delta's night_plan card", () => {
  it("puts his shift and sleep around what he said, from BEYOND's own data", async () => {
    await workDay();
    const plan = await proposeNightPlan([
      { kind: "WORKOUT", name: "Lift", time: "16:45", minutes: 45 },
      { kind: "OTHER", name: "Call mom", time: "17:00", minutes: 10 },
      { kind: "MEAL", name: "Lunch", time: "02:00", minutes: 30 },
    ]);
    if (typeof plan === "string") throw new Error(plan);
    expect(rows(plan)).toEqual([
      "16:45 WORKOUT Lift 45",
      "17:00 OTHER Call mom 10",
      "17:10 GET_READY Get ready 20 fixed",
      "17:30 TRAVEL Travel to work 30 fixed",
      "18:00 SHIFT Shift 720 fixed",
      "02:00 MEAL Lunch 30",
      "06:45 SLEEP Sleep 420 fixed",
    ]);
    expect(plan.blocks.filter((b) => !b.fixed).every((b) => b.source === "from Delta")).toBe(true);
    // Proposing stores nothing.
    expect(await db.events.where("type").equals("NIGHT_PLAN_SET").count()).toBe(0);
  });

  it("never takes a shift or sleep from Delta's words, and sends back a block inside his sleep instead of a card", async () => {
    await workDay();
    const plan = await proposeNightPlan([{ kind: "SLEEP" as never, name: "Sleep", time: "08:00", minutes: 60 }, { kind: "MEAL", name: "Snack", time: "17:00", minutes: 15 }]);
    if (typeof plan === "string") throw new Error(plan);
    expect(plan.blocks.filter((b) => b.kind === "SLEEP").map((b) => hm(b.start))).toEqual(["06:45"]);
    const inside = await proposeNightPlan([{ kind: "TASK", name: "Laundry", time: "09:00", minutes: 30 }]);
    expect(typeof inside).toBe("string");
    expect(inside).toContain("06:45 for 420 minutes");
    expect(inside).toContain("Propose again");
    expect(await proposeNightPlan([{ kind: "TASK", name: "Laundry", time: "9pm", minutes: 30 }])).toContain("HH:MM");
  });

  it("keeps what he set by hand: his blocks stay, and Delta's block of the same name doesn't replace it", async () => {
    await workDay();
    const { plan: draft } = (await draftNightPlan())!;
    const meal = draft.blocks.find((b) => b.kind === "MEAL")!;
    await commitNightPlan({ ...draft, blocks: draft.blocks.map((b) => (b.id === meal.id ? { ...b, name: "Dinner", byHand: true, source: "your edit" } : b)) });
    const plan = await proposeNightPlan([{ kind: "MEAL", name: "Dinner", time: "17:05", minutes: 30 }, { kind: "OTHER", name: "Dogs", time: "17:00", minutes: 10 }]);
    if (typeof plan === "string") throw new Error(plan);
    expect(plan.blocks.filter((b) => b.name === "Dinner")).toHaveLength(1);
    expect(plan.blocks.find((b) => b.name === "Dinner")!.source).toBe("your edit");
    expect(plan.blocks.some((b) => b.name === "Dogs")).toBe(true);
  });

  it("the registry entry: parse keeps only flexible blocks, resolve fills the plan, confirm only offers it", async () => {
    await workDay();
    const spec = REGISTRY.night_plan;
    expect(spec.autonomy).toBe("confirm");
    expect(spec.label).toBe("OPEN");
    expect(spec.parse!({ blocks: [{ kind: "SHIFT", name: "Shift", time: "18:00", minutes: 720 }] })).toBeNull();
    expect(spec.parse!({ blocks: [{ kind: "MEAL", name: "Dinner", time: "17:00", minutes: 1 }] })).toBeNull();
    const proposal = spec.parse!({ blocks: [{ kind: "WORKOUT", name: "Lift", time: "16:45", minutes: 45 }, { kind: "SLEEP", name: "x", time: "1:00", minutes: 60 }] })!;
    expect(proposal).toEqual({ kind: "night_plan", blocks: [{ kind: "WORKOUT", name: "Lift", time: "16:45", minutes: 45 }] });
    const resolved = await spec.resolve!(proposal, new Date());
    if (typeof resolved === "string") throw new Error(resolved);
    expect(spec.describe(resolved)).toBe("Tonight's plan: Lift 16:45");
    expect(await spec.confirm(resolved)).toEqual({ open: "TONIGHT" });
    expect(await db.events.where("type").equals("NIGHT_PLAN_SET").count()).toBe(0);
    expect(takeOfferedNightPlan()).toEqual(resolved.plan);
    expect(takeOfferedNightPlan()).toBeNull();
    offerNightPlan(resolved.plan!);
    expect(takeOfferedNightPlan()).toEqual(resolved.plan);
  });

  it("a card made before his shift changed can't be added: the save says tonight changed", async () => {
    const day = await workDay();
    const plan = await proposeNightPlan([{ kind: "MEAL", name: "Dinner", time: "17:00", minutes: 30 }]);
    if (typeof plan === "string") throw new Error(plan);
    await setWorkContext(day.id, "OFF", "MANUAL");
    await expect(commitNightPlan(plan)).rejects.toThrow(/Tonight changed/);
  });
});

describe("tonight's plan on the lived-day bar", () => {
  it("draws his own blocks still ahead, outlined and labelled; the shift and sleep are already on the bar", () => {
    const now = at(27, 17, 0);
    const marks = nightPlanMarks([
      { kind: "MEAL", name: "Dinner", start: at(27, 16, 35).toISOString(), minutes: 20, fixed: false },
      { kind: "WORKOUT", name: "Lift", start: at(27, 16, 50).toISOString(), minutes: 45, fixed: false },
      { kind: "SHIFT", name: "Shift", start: at(27, 18).toISOString(), minutes: 720, fixed: true },
    ], now);
    expect(marks).toEqual([{ kind: "TONIGHT_PLAN", at: at(27, 16, 50).toISOString(), until: at(27, 17, 35).toISOString(), planned: true, label: "Lift 16:50–17:35 (tonight's plan)" }]);
  });
});

describe("follow-ups from the review of Delta's card", () => {
  it("keeps every flexible block already on tonight's plan unless the card renames it", async () => {
    await workDay();
    const first = await proposeNightPlan([{ kind: "MEAL", name: "Pre-shift meal", time: "16:50", minutes: 20 }]);
    if (typeof first === "string") throw new Error(first);
    expect(await commitNightPlan(first)).toBeTruthy();
    const next = await proposeNightPlan([{ kind: "OTHER", name: "Call", time: "19:00", minutes: 10 }]);
    if (typeof next === "string") throw new Error(next);
    expect(rows(next).filter((r) => !r.endsWith("fixed"))).toEqual(["16:50 MEAL Pre-shift meal 20", "19:00 OTHER Call 10"]);
    // Renaming the same block moves it instead of doubling it.
    const moved = await proposeNightPlan([{ kind: "MEAL", name: "pre-shift meal", time: "16:55", minutes: 15 }]);
    if (typeof moved === "string") throw new Error(moved);
    expect(rows(moved).filter((r) => !r.endsWith("fixed"))).toEqual(["16:55 MEAL pre-shift meal 15"]);
  });

  it("tells Delta when the only change asked for is to a block he set by hand", async () => {
    await workDay();
    const first = await proposeNightPlan([{ kind: "WORKOUT", name: "Lift", time: "16:45", minutes: 45 }]);
    if (typeof first === "string") throw new Error(first);
    const mine: NightPlan = { ...first, blocks: first.blocks.map((b) => (b.name === "Lift" ? { ...b, byHand: true } : b)) };
    expect(await commitNightPlan(mine)).toBeTruthy();
    const answer = await proposeNightPlan([{ kind: "WORKOUT", name: "Lift", time: "17:00", minutes: 30 }]);
    expect(answer).toMatch(/^Lift is his own edit; he changes it on the sheet/);
  });

  it("drops an offer TODAY couldn't show after a few minutes", async () => {
    await workDay();
    const plan = await proposeNightPlan([{ kind: "OTHER", name: "Call", time: "19:00", minutes: 10 }]);
    if (typeof plan === "string") throw new Error(plan);
    offerNightPlan(plan, 1_000);
    expect(takeOfferedNightPlan(1_000 + 4 * 60_000)).toEqual(plan);
    offerNightPlan(plan, 1_000);
    expect(takeOfferedNightPlan(1_000 + 6 * 60_000)).toBeNull();
    // Taken either way: it doesn't wait for later.
    expect(takeOfferedNightPlan(1_000)).toBeNull();
  });
});
