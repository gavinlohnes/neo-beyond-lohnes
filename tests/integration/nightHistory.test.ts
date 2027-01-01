import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { endDay, startDay, updateSchedulePattern } from "../../src/application/commands";
import { commitNightPlan, draftNightPlan } from "../../src/application/nightPlan";
import { historyLine, livedBlocks, nightHistory, type PastNight } from "../../src/application/nightHistory";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import type { NightBlock, NightPlan } from "../../src/domain/nightPlan";

/**
 * GRAYSON-NIGHT-HISTORY-001 (DN-1): tonight's draft from his own nights like tonight. A like night is the same kind at
 * the same place in its run; 3 or more saved ones give medians, fewer keep the defaults.
 */
const at = (d: number, h: number, m = 0) => new Date(2026, 9, d, h, m);
const hm = (iso: string) => new Date(iso).toTimeString().slice(0, 5);
const blk = (kind: NightBlock["kind"], name: string, start: Date, minutes: number): NightBlock =>
  ({ id: `${kind}-${start.getTime()}`, kind, name, start: start.toISOString(), minutes, fixed: ["SHIFT", "TRAVEL", "GET_READY", "SLEEP"].includes(kind), source: "" });
function night(d: number, work: boolean, position: number, extra: NightBlock[] = [], recorded: Partial<Pick<PastNight, "meals" | "workouts">> = {}): PastNight {
  const blocks = work ? [blk("TRAVEL", "Travel to work", at(d, 17, 30), 30), blk("SHIFT", "Shift", at(d, 18), 720), blk("SLEEP", "Sleep", at(d + 1, 6, 45), 420)]
    : [blk("SLEEP", "Sleep", at(d, 23), 480)];
  const plan: NightPlan = { beyondDayId: `day-${d}`, blocks: [...blocks, ...extra], contextKey: "k" };
  return { dayId: `day-${d}`, start: at(d, 16, 30).toISOString(), work, position, plan, meals: recorded.meals ?? [], workouts: recorded.workouts ?? [] };
}

describe("nightHistory (pure)", () => {
  it("4 like nights give the median start offset and length, the name used most, and his travel length", () => {
    const nights = [
      night(24, true, 2, [blk("MEAL", "Rice bowl", at(24, 16, 45), 30)]),
      night(21, true, 2, [blk("MEAL", "Rice bowl", at(21, 17), 40)]),
      night(18, true, 2, [blk("MEAL", "Eggs", at(18, 17), 30)]),
      night(15, true, 2, [blk("MEAL", "Rice bowl", at(15, 17, 15), 20)]),
      // Not like tonight: a first night and a night off.
      night(23, true, 1, [blk("MEAL", "Toast", at(23, 15), 30)]),
      night(22, false, 1, [blk("MEAL", "Toast", at(22, 19), 30)]),
    ];
    const h = nightHistory(nights, { work: true, position: 2 });
    expect(h.used).toBe(true);
    expect(h.saved).toBe(4);
    expect(h.blocks).toEqual([{ kind: "MEAL", name: "Rice bowl", offsetMinutes: -60, minutes: 30 }]);
    expect(h.travelMinutes).toBe(30);
    expect(historyLine(h, { work: true, position: 2 })).toBe("Drafted from your last 4 second nights.");
    expect(h.like.map((n) => hm(n.start))).toEqual(["16:30", "16:30", "16:30", "16:30"]);
  });

  it("2 like nights keep the defaults and say how many are saved", () => {
    const h = nightHistory([night(24, true, 2, [blk("MEAL", "Rice bowl", at(24, 17), 30)]), night(21, true, 2)], { work: true, position: 2 });
    expect(h.used).toBe(false);
    expect(h.blocks).toEqual([]);
    expect(historyLine(h, { work: true, position: 2 })).toBe("Defaults: 2 of 3 second nights saved so far.");
  });

  it("what he recorded beats what he planned: a meal logged near its block moves it, a workout takes its real length", () => {
    const n = night(24, true, 2, [blk("MEAL", "Rice bowl", at(24, 17), 30), blk("WORKOUT", "Lift A", at(24, 15), 60)],
      { meals: [{ at: at(24, 17, 40).toISOString() }], workouts: [{ startedAt: at(24, 15, 30).toISOString(), endedAt: at(24, 16, 50).toISOString() }] });
    const lived = livedBlocks(n);
    expect(hm(lived.find((b) => b.kind === "MEAL")!.start)).toBe("17:40");
    const w = lived.find((b) => b.kind === "WORKOUT")!;
    expect([hm(w.start), w.minutes]).toEqual(["15:30", 80]);
    // A meal logged far from the block (03:00 on shift) leaves the planned time.
    const far = livedBlocks(night(21, true, 2, [blk("MEAL", "Rice bowl", at(21, 17), 30)], { meals: [{ at: at(22, 3).toISOString() }] }));
    expect(hm(far.find((b) => b.kind === "MEAL")!.start)).toBe("17:00");
    // Three nights with actuals give the actual's median.
    const h = nightHistory([n, night(21, true, 2, [blk("MEAL", "Rice bowl", at(21, 17), 30)], { meals: [{ at: at(21, 17, 30).toISOString() }] }),
      night(18, true, 2, [blk("MEAL", "Rice bowl", at(18, 17), 30)], { meals: [{ at: at(18, 17, 35).toISOString() }] })], { work: true, position: 2 });
    expect(h.blocks.find((b) => b.kind === "MEAL")!.offsetMinutes).toBe(-25);
  });

  it("a night off never borrows a work night, and a kind used on under half the nights is left out", () => {
    const work = [24, 21, 18, 15].map((d) => night(d, true, 1, [blk("MEAL", "Rice bowl", at(d, 17), 30)]));
    const off = [25, 22, 19].map((d, i) => night(d, false, 1, i === 0 ? [blk("NAP", "Nap", at(d, 18), 30)] : [blk("TASK", "Laundry", at(d, 20), 45)]));
    const h = nightHistory([...work, ...off], { work: false, position: 1 });
    expect(h.saved).toBe(3);
    expect(h.blocks.map((b) => b.kind)).toEqual(["TASK"]);
    expect(h.blocks[0]).toEqual({ kind: "TASK", name: "Laundry", offsetMinutes: -180, minutes: 45 });
    expect(h.travelMinutes).toBeUndefined();
    expect(historyLine(h, { work: false, position: 1 })).toBe("Drafted from your last 3 first nights off.");
    // Third and later nights are one place.
    expect(nightHistory([night(24, true, 3), night(21, true, 4), night(18, true, 5)], { work: true, position: 6 }).used).toBe(true);
    expect(nightHistory([], { work: true, position: 6 }).like).toEqual([]);
  });
});

describe("the draft from his like nights", () => {
  beforeEach(async () => {
    await db.open(); localStorage.clear(); vi.useFakeTimers({ toFake: ["Date"] });
    const { id: _i, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
    vi.setSystemTime(at(1, 16, 0));
    await updateSchedulePattern(schedule);
  });
  afterEach(async () => { vi.useRealTimers(); await db.delete(); });

  /** Oct 1–26 of the default 2-2-3 rotation: Oct 27 is a second work night, as are Oct 3, 8, 17 and 22. `meals` saves a plan. */
  async function seed(meals: Record<number, [number, number]>, travel = 40) {
    for (let d = 1; d <= 26; d++) {
      vi.setSystemTime(at(d, 16, 31));
      const day = await startDay(at(d, 16, 30).toISOString());
      const meal = meals[d];
      if (meal) {
        vi.setSystemTime(at(d, 16, 32));
        const { plan } = (await draftNightPlan())!;
        const blocks = plan.blocks.flatMap((b) => b.kind === "WORKOUT" ? []
          : b.kind === "MEAL" ? [{ ...b, name: "Rice bowl", start: at(d, ...meal).toISOString(), minutes: 20 }]
          : b.kind === "TRAVEL" ? [{ ...b, minutes: travel, byHand: true as const }] : [b]);
        await commitNightPlan({ ...plan, blocks });
      }
      vi.setSystemTime(at(d + 1, 16, 25));
      await endDay(day.id);
    }
    vi.setSystemTime(at(27, 16, 31));
    await startDay(at(27, 16, 30).toISOString());
    vi.setSystemTime(at(27, 16, 32));
  }

  it("4 saved second nights draft the meal at their median and travel at his length, and say so", async () => {
    await seed({ 3: [16, 30], 8: [16, 40], 17: [16, 40], 22: [16, 50] });
    const draft = (await draftNightPlan())!;
    const meal = draft.plan.blocks.find((b) => b.kind === "MEAL")!;
    expect([hm(meal.start), meal.minutes, meal.name, meal.source]).toEqual(["16:40", 20, "Rice bowl", "your last 4 second nights"]);
    const travel = draft.plan.blocks.find((b) => b.kind === "TRAVEL")!;
    expect([hm(travel.start), travel.minutes, travel.byHand ?? false, travel.source]).toEqual(["17:20", 40, false, "your last 4 second nights"]);
    expect(draft.history?.line).toBe("Drafted from your last 4 second nights.");
    expect(draft.history?.nights.map((n) => [new Date(n.start).getDate(), n.position])).toEqual([[22, 2], [17, 2], [8, 2], [3, 2]]);
    // The history lengths survive the save; the meal can't sit on his travel.
    const saved = await commitNightPlan(draft.plan).then(() => db.events.where("type").equals("NIGHT_PLAN_SET").last());
    const kept = (saved!.payload as { plan: NightPlan }).plan.blocks.find((b) => b.kind === "TRAVEL")!;
    expect(kept.minutes).toBe(40);
  });

  it("2 saved second nights keep the defaults and say 2 of 3", async () => {
    await seed({ 17: [17, 0], 22: [17, 15] });
    const draft = (await draftNightPlan())!;
    const meal = draft.plan.blocks.find((b) => b.kind === "MEAL")!;
    expect([meal.name, meal.minutes]).toEqual(["Pre-shift meal", 30]);
    expect(draft.plan.blocks.find((b) => b.kind === "TRAVEL")!.minutes).toBe(30);
    expect(draft.history?.line).toBe("Defaults: 2 of 3 second nights saved so far.");
  });
});
