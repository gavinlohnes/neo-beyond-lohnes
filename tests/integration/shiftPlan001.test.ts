import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { startDay } from "../../src/application/commands";
import {
  applyAlertContract, buildBridgePlan, caffeineBuzz, caffeineMoment, describeCaffeineBuzz, KIND_PRIORITY, MAX_PER_DAY, planBehind, planMomentKey, sentStateOf, type BridgeMoment,
} from "../../src/application/bridgePlan";
import { caffeineCutoffAt, deriveShiftSleepPlan, getShiftSleepPlan } from "../../src/application/shiftSleepPlan";
import { setCaffeineCutoffHours } from "../../src/application/sleepPlanSettings";
import { setKeyMomentAlerts } from "../../src/application/keyMomentAlerts";
import { parseKeyMomentAlerts } from "../../src/persistence/keyMomentAlertsValidation";
import { readOperatorContext, shiftPlanSources } from "../../src/application/operatorContext";
import { setDeltaRead } from "../../src/application/deltaReadsSettings";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import type { SleepRhythm } from "../../src/engine/sleepRhythm";
import type { PictureRow } from "../../src/application/wholePictureProjection";
import type { KeyMomentAlertSettings } from "../../src/domain/common/types";

/**
 * GRAYSON-SHIFT-PLAN-001 L4a. Part A: Delta reads tonight's shift plan. Part B: a buzz at the caffeine cutoff, and the
 * daily cap raised to 4. Gavin's rotation (Week A from Mon Oct 26 2026: Mon, Tue, Fri–Sun nights 18:00–06:00).
 */
const group = (kind: "WORK" | "OFF", start: number, end: number) => ({ kind, nights: 5, start, end, midpoint: 0, spread: 0 });
const rhythm: SleepRhythm = { nights: [], groups: [group("WORK", 7 * 60 + 10, 14 * 60 + 15), group("OFF", 23 * 60, 8 * 60)], offMinusWork: null, axisStart: 0 };
const saved = { ...DEFAULT_SCHEDULE_PATTERN, updatedAt: "2026-10-01T00:00:00.000Z" };
const ON: KeyMomentAlertSettings = { off: [], quietFrom: null, quietTo: null };
const HOME = "https://example.test/";
const at = (d: number, h: number, m = 0) => new Date(2026, 9, d, h, m);
const MON_9 = at(26, 9);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(MON_9);
  await db.schedulePatterns.put(saved);
});
afterEach(() => { vi.useRealTimers(); localStorage.clear(); });

describe("Part B · one cutoff rule", () => {
  it("caffeineCutoffAt is the CAFFEINE card's cutoff, with and without his Garmin rhythm", () => {
    for (const r of [rhythm, null]) for (const hours of [6, 8, 3]) {
      const p = deriveShiftSleepPlan({ now: MON_9, pattern: saved, rhythm: r, rows: [], caffeineCutoff: hours === 6 ? undefined : { hours, setBy: "OWNER" } })!;
      expect(caffeineCutoffAt(new Date(p.shift.end), r, hours).toISOString()).toBe(p.caffeineAt);
    }
    // Usual sleep 07:10 after a 06:00 end: 01:10; no rhythm: 6 h before 06:00.
    expect(caffeineCutoffAt(at(27, 6), rhythm, 6)).toEqual(at(27, 1, 10));
    expect(caffeineCutoffAt(at(27, 6), null, 6)).toEqual(at(27, 0));
  });

  it("the moment says his usual sleep, or the shift's end without enough Garmin nights; tap opens TODAY", () => {
    expect(caffeineMoment(at(26, 18), at(27, 6), rhythm, 6)).toEqual({
      at: at(27, 1, 10).getTime(), kind: "CAFFEINE_CUTOFF", title: "Caffeine cutoff", text: "No more caffeine tonight. You usually sleep at 07:10.", go: "",
    });
    expect(caffeineMoment(at(26, 18), at(27, 6), null, 8).text).toBe("No more caffeine tonight, 8 h before the shift ends at 06:00.");
    expect(caffeineMoment(at(26, 7), at(26, 19), null, 6).text).toBe("No more caffeine today, 6 h before the shift ends at 19:00.");
  });
});

describe("Part B · the contract", () => {
  const m = (kind: BridgeMoment["kind"], d: number, h: number, min = 0): BridgeMoment => ({ at: at(d, h, min).getTime(), kind, title: kind, text: "", go: "" });
  const shift = [{ start: at(26, 18), end: at(27, 6) }];

  it("the cap is 4 and the cutoff ranks right after the end of the shift", () => {
    expect(MAX_PER_DAY).toBe(4);
    expect(KIND_PRIORITY.indexOf("CAFFEINE_CUTOFF")).toBe(KIND_PRIORITY.indexOf("SHIFT_DONE") + 1);
  });

  it("a work night keeps WAKE, BEFORE_SHIFT, SHIFT_DONE and the cutoff; with a fifth, the lowest-priority one waits", () => {
    // One lived day (Mon 16:30 to Tue 16:30) on consecutive nights: tonight's three and tomorrow's 15:00 wake prompt.
    const night = [m("BEFORE_SHIFT", 26, 17, 30), m("CAFFEINE_CUTOFF", 27, 0), m("SHIFT_DONE", 27, 6), m("WAKE", 27, 15)];
    expect(applyAlertContract(night, ON, shift).map((x) => x.kind)).toEqual(["BEFORE_SHIFT", "CAFFEINE_CUTOFF", "SHIFT_DONE", "WAKE"]);
    const five = applyAlertContract([...night, m("TASK_DUE", 27, 9)], ON, shift).map((x) => x.kind);
    expect(five).toEqual(["BEFORE_SHIFT", "CAFFEINE_CUTOFF", "SHIFT_DONE", "TASK_DUE"]); // WAKE waits
  });

  it("only the cutoff is exempt from quiet on the clock; quiet hours and its own switch still drop it", () => {
    const inside = [m("CAFFEINE_CUTOFF", 27, 0), m("TASK_DUE", 27, 0)];
    expect(applyAlertContract(inside, ON, shift).map((x) => x.kind)).toEqual(["CAFFEINE_CUTOFF"]);
    expect(applyAlertContract(inside, { ...ON, quietFrom: "23:00", quietTo: "05:00" }, shift)).toEqual([]);
    expect(applyAlertContract(inside, { ...ON, off: ["CAFFEINE_CUTOFF"] }, shift)).toEqual([]);
  });

  it("the settings accept the new kind, and an old stored row still parses with it on", () => {
    expect(parseKeyMomentAlerts({ off: ["CAFFEINE_CUTOFF", "WAKE"], quietFrom: null, quietTo: null }).off).toEqual(["CAFFEINE_CUTOFF", "WAKE"]);
    const old = { off: ["WAKE"], quietFrom: "08:00", quietTo: "14:00" };
    expect(parseKeyMomentAlerts(old)).toEqual(old);
  });
});

describe("Part B · the plan", () => {
  const cutoffs = async () => (await buildBridgePlan(HOME, "", MON_9)).moments.filter((x) => x.kind === "CAFFEINE_CUTOFF");

  it("one cutoff per work shift across the horizon, none on days off, each 6 h before the shift's end by default", async () => {
    const plan = await buildBridgePlan(HOME, "", MON_9);
    const done = plan.moments.filter((x) => x.kind === "SHIFT_DONE");
    const caffeine = plan.moments.filter((x) => x.kind === "CAFFEINE_CUTOFF");
    expect(caffeine.length).toBe(done.length);
    expect(caffeine.length).toBeGreaterThan(10);
    expect(caffeine.map((c) => c.at)).toEqual(done.map((d) => d.at - 6 * 3_600_000));
    // Wed Oct 28 and Thu Oct 29 are off: no cutoff in their lived days.
    expect(caffeine.some((c) => c.at > at(28, 16, 30).getTime() && c.at < at(30, 16, 30).getTime())).toBe(false);
    // A work night before another keeps all four of its alerts (the next shift's wake prompt is in the same lived day).
    expect(plan.moments.filter((x) => x.at > at(26, 16, 30).getTime() && x.at < at(27, 16, 30).getTime()).map((x) => x.kind))
      .toEqual(["BEFORE_SHIFT", "CAFFEINE_CUTOFF", "SHIFT_DONE", "WAKE"]);
  });

  it("changing his cutoff hours moves the moment; its switch and his quiet hours take it out", async () => {
    const before = await cutoffs();
    await setCaffeineCutoffHours(8, MON_9);
    expect((await cutoffs()).map((c) => c.at)).toEqual(before.map((c) => c.at - 2 * 3_600_000));
    await setKeyMomentAlerts({ ...ON, off: ["CAFFEINE_CUTOFF"] });
    expect(await cutoffs()).toEqual([]);
    await setKeyMomentAlerts({ ...ON, quietFrom: "21:00", quietTo: "23:00" });
    expect(await cutoffs()).toEqual([]); // 8 h before 06:00 is 22:00
  });

  it("#980 review B2: a few minutes' drift in his usual sleep doesn't make the phone's plan behind; a new cutoff hour does", () => {
    const a = caffeineMoment(at(26, 18), at(27, 6), rhythm, 6); // 01:10, "You usually sleep at 07:10."
    const drifted = { ...rhythm, groups: [group("WORK", 7 * 60 + 25, 14 * 60 + 15), rhythm.groups[1]!] };
    const b = caffeineMoment(at(26, 18), at(27, 6), drifted, 6); // 01:25, "07:25"
    expect(b.at - a.at).toBe(15 * 60_000);
    expect(planMomentKey(b)).toBe(planMomentKey(a));
    const plan = (m: BridgeMoment) => ({ home: HOME, brief: "", moments: [m] });
    expect(planBehind(plan(b), sentStateOf(plan(a), MON_9.getTime()), MON_9.getTime())).toBe(false);
    const later = caffeineMoment(at(26, 18), at(27, 6), rhythm, 8); // 23:10: his hours moved it
    expect(planBehind(plan(later), sentStateOf(plan(a), MON_9.getTime()), MON_9.getTime())).toBe(true);
    // #980 re-review F1: the fingerprints differ (a task gone by), and now sits inside the cutoff's hour.
    const task0: BridgeMoment = { at: at(26, 9).getTime(), kind: "TASK_DUE", title: "Reminder", text: "Call", go: "" };
    const sentPlan = { home: HOME, brief: "", moments: [task0, a] };
    const sentAt = at(26, 8).getTime();
    for (const t of [at(27, 0, 50), at(27, 1, 5), at(27, 1, 20)]) expect(planBehind(plan(b), sentStateOf(sentPlan, sentAt), t.getTime())).toBe(false);
    // The 28-day edge: handed over at 01:05 with a cutoff just past the window's far end, two days on with nothing changed.
    const edgeSent = at(27, 1, 5).getTime();
    const reachEnd = edgeSent + 28 * 86_400_000; // cutoff 01:10, 5 min past the reach; its key's hour, 01:00, is inside
    const edge = caffeineMoment(new Date(reachEnd - 6 * 3_600_000), new Date(reachEnd + 6 * 3_600_000 + 5 * 60_000), null, 6);
    expect(Math.floor(edge.at / 3_600_000) * 3_600_000).toBeLessThanOrEqual(reachEnd);
    expect(edge.at).toBeGreaterThan(reachEnd);
    const fresh = { home: HOME, brief: "", moments: [edge] }; // two days on: the task has gone by, the cutoff is still planned
    expect(planBehind(fresh, sentStateOf({ home: HOME, brief: "", moments: [task0, edge] }, edgeSent), edgeSent + 2 * 86_400_000)).toBe(false);
    // Other kinds still count every minute.
    const task = (min: number): BridgeMoment => ({ at: at(27, 9, min).getTime(), kind: "TASK_DUE", title: "Reminder", text: "Call", go: "" });
    expect(planMomentKey(task(0))).not.toBe(planMomentKey(task(5)));
  });

  it("the card line: on, off, quiet hours, and a full day", async () => {
    const on = (await caffeineBuzz(MON_9))!;
    expect(on).toEqual({ state: "ALERTS", at: at(27, 0).getTime() });
    expect(describeCaffeineBuzz(on)).toBe("Buzz: on, next at 00:00 Tue · reaches your phone at the next SYNC GARMIN.");
    await setKeyMomentAlerts({ ...ON, off: ["CAFFEINE_CUTOFF"] });
    expect(describeCaffeineBuzz((await caffeineBuzz(MON_9))!)).toBe("Buzz: off (MORE → Work Schedule → KEY-MOMENT ALERTS).");
    await setKeyMomentAlerts({ ...ON, quietFrom: "23:00", quietTo: "05:00" });
    expect(describeCaffeineBuzz((await caffeineBuzz(MON_9))!)).toBe("Buzz: won't come, 00:00 Tue is in your quiet hours.");
    expect(describeCaffeineBuzz({ state: "SILENT", at: at(27, 0).getTime(), reason: "CAP_FULL" })).toBe("Buzz: won't come at 00:00 Tue, the day's 4 alerts are full.");
  });
});

describe("Part A · Delta reads tonight's shift plan", () => {
  const read = async () => (await readOperatorContext({ purpose: "conversation", includePersonal: false }, new Date())).sources.filter((s) => s.key.includes("shift-plan"));

  it("with a saved schedule and a shift within 24 h: the plan's own times, the cutoff's hours and whose number it is", async () => {
    await startDay();
    const plan = (await getShiftSleepPlan(new Date()))!;
    const sources = await read();
    expect(sources).toHaveLength(1 + plan.cards.length);
    const [frame, ...cards] = sources;
    expect(frame!.text).toMatch(/^SHIFT PLAN for the shift Mon, Oct 26, 18:00 → 06:00 \(first of the run\): caffeine cutoff Tue, Oct 27, 00:00 \(6 h, BEYOND's default\)\./);
    expect(frame!.text).toContain("not medical advice");
    expect(frame!.text).toContain("ROUTE's caffeine card");
    expect(frame!.text).toContain("never say he did or didn't follow a card");
    expect(cards.map((c) => c.title)).toEqual(plan.cards.map((c) => c.title));
    expect(cards[0]!.text).toBe(`SHIFT PLAN: Caffeine cutoff: ${plan.cards[0]!.detail} Basis: ${plan.cards[0]!.basis} Source: ${plan.cards[0]!.source!.label}.`);
    await setCaffeineCutoffHours(8);
    expect((await read())[0]!.text).toContain("caffeine cutoff Mon, Oct 26, 22:00 (8 h, his setting)");
  });

  it("nothing with no shift within 24 h", async () => {
    vi.setSystemTime(at(28, 9)); // Wed off; the next shift is Fri
    await startDay();
    expect(await read()).toEqual([]);
  });

  it("nothing with the row set to Never, and the coverage says he kept it out", async () => {
    await startDay();
    setDeltaRead("shift_plan", "NEVER");
    const ctx = await readOperatorContext({ purpose: "conversation", includePersonal: false }, new Date());
    expect(ctx.sources.some((s) => s.key.includes("shift-plan"))).toBe(false);
    expect(ctx.coverage.find((c) => c.category === "Tonight's shift plan")).toMatchObject({ state: "excluded", reason: "OWNER" });
  });

  it("#980 review B1: inside the train window the plan's sources don't change from one read to the next", () => {
    // First night of the run, after his day-off wake (08:00 + 60 min): the window's start is clamped to now.
    const p1 = deriveShiftSleepPlan({ now: at(26, 13), pattern: saved, rhythm, rows: [] })!;
    const p2 = deriveShiftSleepPlan({ now: new Date(at(26, 13).getTime() + 5000), pattern: saved, rhythm, rows: [] })!;
    expect(p1.trainWindow!.start).not.toBe(p2.trainWindow!.start);
    const [s1, s2] = [shiftPlanSources(p1), shiftPlanSources(p2)];
    expect(s2.map((x) => [x.key, x.revision, x.text])).toEqual(s1.map((x) => [x.key, x.revision, x.text]));
    expect(s1[0]!.text).toContain("train window Mon, Oct 26, 09:00 → 16:00 (from his usual wake at 08:00, up to 2 h before the shift)");
  });

  it("a last-night plan carries the first-sleep card and its windows, in their own times", () => {
    const row = (context: "WORK" | "OFF", sleepWindow?: { start: number; end: number }) => ({ context, sleepWindow, start: "x", dayIds: ["d"], sessions: 0 }) as unknown as PictureRow;
    const run = () => [row("WORK"), row("WORK", { start: 900, end: 1305 }), row("OFF"), row("OFF")];
    const p = deriveShiftSleepPlan({ now: at(27, 9), pattern: saved, rhythm, rows: [row("OFF"), ...run(), ...run(), ...run()] })!;
    expect(p.shift.lastOfRun).toBe(true);
    const sources = shiftPlanSources(p);
    expect(sources.map((s) => s.title)).toContain("First sleep after the run");
    expect(sources[0]!.text).toContain("(last of the run)");
    expect(sources[0]!.text).toContain("his usual first sleep after a run (past runs) Wed, Oct 28, 07:30 → 14:15");
    expect(sources[0]!.text).toMatch(/nap window Tue, Oct 27, 14:15 → 17:00/);
  });
});
