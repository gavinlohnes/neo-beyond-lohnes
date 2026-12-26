import { describe, expect, it } from "vitest";
import { applyAlertContract, buildBridgePlan, comingUpMoments, KIND_PRIORITY, MAX_PER_DAY } from "../../src/application/bridgePlan";
import { createObligation } from "../../src/application/intentCommands";
import { addHomeItem } from "../../src/application/homeCommands";
import { keyMomentAlertSettingsSchema, KEY_MOMENT_KINDS, customTextAllowed } from "../../src/persistence/keyMomentAlertsValidation";
import type { KeyMomentKind } from "../../src/domain/common/types";

/**
 * GRAYSON-ALERT-KINDS-001: COMING_UP, one phone alert on the day an item enters its own lead time (COMING-UP-001), at
 * his task alert time, one a day at most, low in the priority order. The caffeine cut-off alert this brief also named
 * was built by GRAYSON-SHIFT-PLAN-001 and is unchanged here.
 */
const NOW = new Date(2026, 11, 1, 9, 0); // Tue Dec 1, 09:00
const at = (y: number, m: number, d: number, h = 16, min = 0) => new Date(y, m - 1, d, h, min).getTime();

describe("ALERT-KINDS-001: the Coming up moments", () => {
  it("fires once, at 16:00 on the day an item enters its lead time, and not the next day", () => {
    const moments = comingUpMoments([{ id: "a", title: "Elle's birthday", dueAt: "2026-12-09", leadDays: 7 }], NOW);
    expect(moments).toEqual([{ at: at(2026, 12, 2), kind: "COMING_UP", title: "Coming up", text: "Coming up: Elle's birthday on Dec 9.", go: "" }]);
    // Already inside its lead time when the plan is built: no alert (it fires once, on the day it enters).
    expect(comingUpMoments([{ id: "a", title: "Elle's birthday", dueAt: "2026-12-09", leadDays: 7 }], new Date(2026, 11, 2, 17))).toEqual([]);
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
    const m = comingUpMoments([{ id: "a", title: "Elle's birthday", dueAt: "2026-12-09", leadDays: 7 }], NOW);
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

  it("a home job with Show it early reaches the plan too (dates from today, since a past first due rolls forward)", async () => {
    const now = new Date();
    const due = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 20, 12);
    const iso = `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, "0")}-${String(due.getDate()).padStart(2, "0")}`;
    await addHomeItem({ item: "Furnace filter", repeat: { every: 3, unit: "MONTHS", firstDue: iso }, leadDays: 7 });
    const plan = await buildBridgePlan("https://example.test/", "", now);
    const entry = new Date(due.getFullYear(), due.getMonth(), due.getDate() - 7, 16, 0).getTime();
    expect(plan.moments.filter((m) => m.kind === "COMING_UP")).toEqual([expect.objectContaining({ at: entry, text: expect.stringMatching(/^Coming up: Furnace filter on /) })]);
  });
});
