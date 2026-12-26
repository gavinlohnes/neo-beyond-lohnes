import { afterEach, describe, expect, it, vi } from "vitest";
import { applyAlertContract, buildBridgePlan, comingUpMoments, KIND_PRIORITY, MAX_PER_DAY, roomFor } from "../../src/application/bridgePlan";
import { createObligation } from "../../src/application/intentCommands";
import { addHomeItem } from "../../src/application/homeCommands";
import { saveShotPlan } from "../../src/application/shotLogCommands";
import { defaultShotPlan } from "../../src/domain/body/shotLog";
import { keyMomentAlertSettingsSchema, KEY_MOMENT_KINDS, customTextAllowed } from "../../src/persistence/keyMomentAlertsValidation";
import type { KeyMomentKind } from "../../src/domain/common/types";

/**
 * GRAYSON-ALERT-KINDS-001: COMING_UP, one phone alert on the day an item enters its own lead time (COMING-UP-001), at
 * his task alert time, one a day at most, low in the priority order. The caffeine cut-off alert this brief also named
 * was built by GRAYSON-SHIFT-PLAN-001 and is unchanged here.
 */
const NOW = new Date(2026, 11, 1, 9, 0); // Tue Dec 1, 09:00
afterEach(() => { vi.useRealTimers(); });
const at = (y: number, m: number, d: number, h = 16, min = 0) => new Date(y, m - 1, d, h, min).getTime();

describe("ALERT-KINDS-001: the Coming up moments", () => {
  it("fires once, at 16:00 on the day an item enters its lead time, and not the next day", () => {
    const moments = comingUpMoments([{ id: "a", title: "Sam's birthday", dueAt: "2026-12-09", leadDays: 7 }], NOW);
    expect(moments).toEqual([{ at: at(2026, 12, 2), kind: "COMING_UP", title: "Coming up", text: "Coming up: Sam's birthday on Dec 9.", go: "" }]);
    // Already inside its lead time when the plan is built: no alert (it fires once, on the day it enters).
    expect(comingUpMoments([{ id: "a", title: "Sam's birthday", dueAt: "2026-12-09", leadDays: 7 }], new Date(2026, 11, 2, 17))).toEqual([]);
  });

  it("follows his task alert time; items without a lead time, or a malformed one, make none", () => {
    expect(comingUpMoments([{ id: "a", title: "Passport", dueAt: "2026-12-20", leadDays: 14 }], NOW, "09:30")[0]!.at).toBe(at(2026, 12, 6, 9, 30));
    for (const leadDays of [undefined, 2, 61, 4.5]) {
      expect(comingUpMoments([{ id: "a", title: "x", dueAt: "2026-12-20", ...(leadDays !== undefined ? { leadDays } : {}) }], NOW)).toEqual([]);
    }
    expect(comingUpMoments([{ id: "a", title: "x", leadDays: 7 }], NOW)).toEqual([]);
  });

  it("two items entering the same day share one alert that names the soonest; home jobs drop their prefix", () => {
    const moments = comingUpMoments([
      { id: "a", title: "Home: Gutters", dueAt: "2026-12-17", leadDays: 14 },
      { id: "b", title: "Sam's birthday", dueAt: "2026-12-10", leadDays: 7 },
    ], NOW);
    expect(moments).toEqual([{ at: at(2026, 12, 3), kind: "COMING_UP", title: "2 things coming up", text: "Soonest: Sam's birthday on Dec 10.", go: "" }]);
  });

  it("stays inside the planning horizon", () => {
    expect(comingUpMoments([{ id: "a", title: "Far", dueAt: "2027-03-01", leadDays: 7 }], NOW)).toEqual([]);
  });
});

describe("ALERT-KINDS-001: the contract", () => {
  const settings = { off: [] as KeyMomentKind[], quietFrom: null, quietTo: null };
  it("sits after the wake prompt and before the eating window", () => {
    expect(KIND_PRIORITY.indexOf("COMING_UP")).toBe(KIND_PRIORITY.indexOf("WAKE") + 1);
    expect(KIND_PRIORITY.indexOf("COMING_UP")).toBeLessThan(KIND_PRIORITY.indexOf("WINDOW_OPEN"));
  });

  it("is dropped when off, inside quiet hours, or past the cap by priority", () => {
    const m = comingUpMoments([{ id: "a", title: "Sam's birthday", dueAt: "2026-12-09", leadDays: 7 }], NOW);
    expect(applyAlertContract(m, settings)).toHaveLength(1);
    expect(applyAlertContract(m, { ...settings, off: ["COMING_UP"] })).toEqual([]);
    expect(applyAlertContract(m, { ...settings, quietFrom: "15:00", quietTo: "17:00" })).toEqual([]);
    const day = new Date(2026, 11, 2);
    const higher = (["BEFORE_SHIFT", "SHIFT_DONE", "TASK_DUE", "WAKE"] as const).map((kind, i) => ({ at: day.getTime() + (10 * 60 + i) * 60_000, kind, title: kind, text: kind, go: "" }));
    const kept = applyAlertContract([...higher, ...m], settings);
    expect(kept).toHaveLength(MAX_PER_DAY);
    expect(kept.map((k) => k.kind)).not.toContain("COMING_UP");
  });

  it("an older saved settings row still parses, with Coming up on; its line stays the item's own", () => {
    expect(KEY_MOMENT_KINDS).toContain("COMING_UP");
    expect(keyMomentAlertSettingsSchema.safeParse({ off: ["TASK_DUE"], quietFrom: null, quietTo: null }).success).toBe(true);
    expect(keyMomentAlertSettingsSchema.safeParse({ off: ["COMING_UP"], quietFrom: null, quietTo: null }).success).toBe(true);
    expect(customTextAllowed("COMING_UP")).toBe(false);
  });
});

describe("ALERT-KINDS-001: end to end, from saved items to the phone's plan", () => {
  it("a saved task with Show it early reaches the plan; one without makes none", async () => {
    await createObligation({ title: "Gift for Sam", dueAt: "2026-12-20", leadDays: 14 });
    await createObligation({ title: "Plain task", dueAt: "2026-12-21" });
    const plan = await buildBridgePlan("https://example.test/", "", NOW);
    expect(plan.moments.filter((m) => m.kind === "COMING_UP")).toEqual([
      { at: at(2026, 12, 6), kind: "COMING_UP", title: "Coming up", text: "Coming up: Gift for Sam on Dec 20.", go: "" },
    ]);
  });

  it("a home job with Show it early reaches the plan too", async () => {
    // A frozen clock, so a first due in the past can't roll forward and the alert's day is fixed (review note #1056).
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    await addHomeItem({ item: "Furnace filter", repeat: { every: 3, unit: "MONTHS", firstDue: "2026-12-22" }, leadDays: 7 });
    const plan = await buildBridgePlan("https://example.test/", "", NOW);
    const mine = plan.moments.filter((m) => m.kind === "COMING_UP");
    expect(mine).toHaveLength(1);
    expect(mine[0]!.text).toBe("Coming up: Furnace filter on Dec 22.");
    // Normally Dec 15 to 19 (the first day with room); the due-soon days only as a last resort.
    expect(mine[0]!.at).toBeGreaterThanOrEqual(at(2026, 12, 15));
    expect(mine[0]!.at).toBeLessThanOrEqual(at(2026, 12, 19));
  });

  it("over a month of daily items, every one reaches the phone after the cap: full work days push it to a day with room", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    for (let i = 10; i < 30; i++) await createObligation({ title: `Item ${i}`, dueAt: `2026-12-${String(i).padStart(2, "0")}`, leadDays: 7 });
    const plan = await buildBridgePlan("https://example.test/", "", NOW);
    const counted = plan.moments.filter((m) => m.kind === "COMING_UP").reduce((n, m) => n + (m.title === "Coming up" ? 1 : Number(m.title.split(" ")[0])), 0);
    expect(counted).toBe(20);
  });

  it("a shot day counts too: whichever weekday his shot is on, all 20 still reach the phone (review note #1056)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    for (let i = 10; i < 30; i++) await createObligation({ title: `Item ${i}`, dueAt: `2026-12-${String(i).padStart(2, "0")}`, leadDays: 7 });
    for (let weekday = 0; weekday < 7; weekday++) {
      await saveShotPlan({ ...defaultShotPlan(), on: true, reminderOn: true, usualWeekday: weekday });
      const plan = await buildBridgePlan("https://example.test/", "", NOW);
      expect(plan.moments.some((m) => m.kind === "SHOT_DAY")).toBe(true);
      const counted = plan.moments.filter((m) => m.kind === "COMING_UP").reduce((n, m) => n + (m.title === "Coming up" ? 1 : Number(m.title.split(" ")[0])), 0);
      expect(counted, `shot on weekday ${weekday}`).toBe(20);
    }
  }, 30_000);
});

describe("ALERT-KINDS-001: rebuilds keep the same day (review note #1056)", () => {
  it("rebuilt every 3 hours for a month, no Coming up alert moves or vanishes before it fires, and none comes twice", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    for (let i = 10; i < 30; i++) await createObligation({ title: `Item ${i}`, dueAt: `2026-12-${String(i).padStart(2, "0")}`, leadDays: 7 });
    const key = (m: { at: number; title: string; text: string }) => `${m.at}|${m.title}|${m.text}`;
    const first = (await buildBridgePlan("x", "", NOW)).moments.filter((m) => m.kind === "COMING_UP").map(key);
    expect(first.length).toBeGreaterThan(10);
    const seen = new Set(first);
    for (let h = 3; h <= 31 * 24; h += 3) {
      const t = new Date(NOW.getTime() + h * 3_600_000);
      vi.setSystemTime(t);
      const again = (await buildBridgePlan("x", "", t)).moments.filter((m) => m.kind === "COMING_UP").map(key);
      // Nothing planned at first goes missing before its time. (One the cap dropped at first may still come once at
      // its own fixed time, when the day's earlier alerts have passed: the contract counts what's still ahead.)
      for (const k of first) if (Number(k.split("|")[0]) > t.getTime()) expect(again, t.toString()).toContain(k);
      for (const k of again) seen.add(k);
    }
    const times = [...seen].map((k) => k.split("|")[0]);
    expect(new Set(times).size).toBe(times.length); // one alert per time, never re-worded or split
    const items = [...seen].reduce((n, k) => n + (k.split("|")[1] === "Coming up" ? 1 : Number(k.split("|")[1]!.split(" ")[0])), 0);
    expect(items).toBe(20); // every item alerts, and none in two alerts
  }, 60_000); // about 250 rebuilds: CI machines are slower than the 5 s default
});

describe("ALERT-KINDS-001: a day with no room", () => {
  const task = { id: "a", title: "Sam's birthday", dueAt: "2026-12-12", leadDays: 7 };
  it("moves to the next day of the lead time with room; only when none has room, into the due-soon days", () => {
    const fullDec5 = (a: number) => a !== at(2026, 12, 5);
    expect(comingUpMoments([task], NOW, "16:00", fullDec5)[0]!.at).toBe(at(2026, 12, 6));
    const roomFrom10 = (a: number) => a >= at(2026, 12, 10);
    expect(comingUpMoments([task], NOW, "16:00", roomFrom10)[0]!.at).toBe(at(2026, 12, 10)); // a due-soon day, as a last resort
    expect(comingUpMoments([task], NOW, "16:00", (a) => a === at(2026, 12, 12))[0]!.at).toBe(at(2026, 12, 5)); // never the due day: keeps its first day
    const three = { ...task, leadDays: 3 };
    expect(comingUpMoments([three], NOW, "16:00", (a) => a !== at(2026, 12, 9))[0]!.at).toBe(at(2026, 12, 10)); // a 3-day lead on a full day still arrives
  });

  it("a chosen day that has passed counts as sent, wherever it landed", () => {
    expect(comingUpMoments([task], new Date(2026, 11, 7, 9), "16:00", () => true)).toEqual([]);
    expect(comingUpMoments([task], new Date(2026, 11, 6, 17), "16:00", (a) => a !== at(2026, 12, 5))).toEqual([]);
    expect(comingUpMoments([task], new Date(2026, 11, 6, 9), "16:00", (a) => a !== at(2026, 12, 5))[0]!.at).toBe(at(2026, 12, 6));
  });

  it("roomFor counts only higher kinds, and quiet hours", () => {
    const s = { off: [] as KeyMomentKind[], quietFrom: null, quietTo: null };
    const base = new Date(2026, 11, 5).getTime();
    const planned = (["BEFORE_SHIFT", "SHIFT_DONE", "TASK_DUE"] as const).map((kind, i) => ({ at: base + (10 * 60 + i) * 60_000, kind, title: kind, text: kind, go: "" }));
    expect(roomFor("COMING_UP", planned, s)(at(2026, 12, 5))).toBe(true);
    const four = [...planned, { at: base + 11 * 3_600_000, kind: "WAKE" as const, title: "", text: "", go: "" }];
    expect(roomFor("COMING_UP", four, s)(at(2026, 12, 5))).toBe(false);
    expect(roomFor("COMING_UP", [...planned, { at: base + 11 * 3_600_000, kind: "WINDOW_OPEN" as const, title: "", text: "", go: "" }], s)(at(2026, 12, 5))).toBe(true);
    expect(roomFor("COMING_UP", [], { ...s, quietFrom: "15:00", quietTo: "17:00" })(at(2026, 12, 5))).toBe(false);
  });
});
