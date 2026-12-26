import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SleepBlock } from "../../src/domain/body/eatingPlan";

/**
 * GRAYSON-ALERT-QUIET-001: quiet hours that follow his sleep (after shifts and on days off, from his own Garmin nights,
 * with a margin), the wake prompt never silenced by it, a fallback to set hours for a kind of day without enough nights,
 * and one buzz for alerts that land within 15 minutes. Invented sleep blocks; the default rotation.
 */
const sleep = vi.hoisted(() => ({ WORK: null as SleepBlock | null, RECOVERY: null as SleepBlock | null, OFF: null as SleepBlock | null }));
vi.mock("../../src/application/eatingPlanQueries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/application/eatingPlanQueries")>();
  return { ...actual, getSleepBlocks: async () => ({ WORK: sleep.WORK, RECOVERY: sleep.RECOVERY, OFF: sleep.OFF, FLIP: sleep.OFF }) };
});

import { applyAlertContract, buildBridgePlan, getQuietView, isQuiet, keptAlerts, MAX_PER_DAY, nextAlerts, oneBuzzAtATime, reminderAlert, sleepQuietFrom, type BridgeMoment } from "../../src/application/bridgePlan";
import { createObligation } from "../../src/application/intentCommands";
import { getKeyMomentAlerts, setKeyMomentAlerts } from "../../src/application/keyMomentAlerts";
import { parseKeyMomentAlerts } from "../../src/persistence/keyMomentAlertsValidation";
import type { KeyMomentAlertSettings, KeyMomentKind } from "../../src/domain/common/types";
import { updateSchedulePattern } from "../../src/application/commands";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";

const { id: _id, createdAt: _c, updatedAt: _u, ...ROTATION } = DEFAULT_SCHEDULE_PATTERN;

const NOW = new Date(2026, 11, 1, 9, 0); // Tue Dec 1; shifts start Dec 2 and Dec 3 at 18:00, then days off Dec 4 to 6
const MIN = 60_000;
/** Lived-day minute (from 16:30) of a clock time. */
const lived = (h: number, m = 0) => ((h * 60 + m) - (16 * 60 + 30) + 1440) % 1440;
const t = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime();
const BASE: KeyMomentAlertSettings = { off: [], quietFrom: null, quietTo: null };
const SLEEP: KeyMomentAlertSettings = { ...BASE, quietMode: "SLEEP" };

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  // His saved rotation names each lived day's kind (an unsaved default names none, as for the eating window).
  await updateSchedulePattern(ROTATION);
  sleep.WORK = { start: lived(7, 40), end: lived(14, 20), basis: "" };
  sleep.RECOVERY = null;
  sleep.OFF = { start: lived(23, 0), end: lived(7, 0), basis: "" };
});
afterEach(() => { vi.useRealTimers(); });

describe("ALERT-QUIET-001: his sleep, by lived day", () => {
  const block = { start: lived(7, 40), end: lived(14, 20), basis: "" };
  const own = sleepQuietFrom(() => block, 30);
  it("is quiet inside his sleep with the margin, and not outside it; edges: the margin's start is in, its end is out", () => {
    expect(own(t(3, 10))).toBe(true);
    expect(own(t(3, 7, 10))).toBe(true);
    expect(own(t(3, 7, 9))).toBe(false);
    expect(own(t(3, 14, 49))).toBe(true);
    expect(own(t(3, 14, 50))).toBe(false);
    expect(sleepQuietFrom(() => block, 0)(t(3, 7, 30))).toBe(false);
  });
  it("a lived day without a reading is null, unless a neighbour's sleep covers the time", () => {
    expect(sleepQuietFrom(() => null, 30)(t(3, 10))).toBeNull();
  });
  it("sleep that runs past 16:30 into the next lived day is still quiet there (review note #1075)", () => {
    const late = { start: lived(14, 0), end: lived(14, 0) + 200, basis: "" }; // 14:00 to 17:20, across the turn
    const crossing = sleepQuietFrom(() => late, 0);
    expect(crossing(t(3, 17, 0))).toBe(true);
    expect(crossing(t(3, 17, 30))).toBe(false);
    const onlyYesterday = sleepQuietFrom((d) => (d.getDate() === 2 ? late : null), 0);
    expect(onlyYesterday(t(3, 17, 0))).toBe(true);
  });
});

describe("ALERT-QUIET-001: which quiet hours apply", () => {
  const asleep = () => true, awake = () => false, unknown = () => null;
  it("Follow my sleep silences in his sleep, never the wake prompt; set hours still do", () => {
    expect(isQuiet(t(3, 10), "TASK_DUE", SLEEP, asleep)).toBe(true);
    expect(isQuiet(t(3, 10), "WAKE", SLEEP, asleep)).toBe(false);
    expect(isQuiet(t(3, 10), "TASK_DUE", SLEEP, awake)).toBe(false);
    const setHours = { ...BASE, quietFrom: "08:00", quietTo: "14:00" };
    expect(isQuiet(t(3, 10), "WAKE", setHours, null)).toBe(true);
  });
  it("a day without a reading uses his set hours if he has them, otherwise isn't quiet", () => {
    expect(isQuiet(t(3, 10), "TASK_DUE", SLEEP, unknown)).toBe(false);
    expect(isQuiet(t(3, 10), "TASK_DUE", { ...SLEEP, quietFrom: "08:00", quietTo: "14:00" }, unknown)).toBe(true);
    expect(isQuiet(t(3, 10), "WAKE", { ...SLEEP, quietFrom: "08:00", quietTo: "14:00" }, unknown)).toBe(true);
  });
  it("Off is never quiet; Set hours is the window, as before", () => {
    expect(isQuiet(t(3, 10), "TASK_DUE", BASE, asleep)).toBe(false);
    expect(isQuiet(t(3, 10), "TASK_DUE", { ...BASE, quietFrom: "08:00", quietTo: "14:00" }, asleep)).toBe(true);
  });
});

describe("ALERT-QUIET-001: end to end, from his rotation and his sleep", () => {
  it("a reminder in his post-shift sleep is silent; on a day off his night sleep is quiet and his morning isn't", async () => {
    await setKeyMomentAlerts(SLEEP);
    expect(await reminderAlert({ dueAt: "2026-12-03", remindAt: "10:00" })).toMatchObject({ state: "SILENT", reason: "QUIET_HOURS" });
    expect(await reminderAlert({ dueAt: "2026-12-06", remindAt: "03:00" })).toMatchObject({ state: "SILENT", reason: "QUIET_HOURS" });
    expect(await reminderAlert({ dueAt: "2026-12-06", remindAt: "10:00" })).toMatchObject({ state: "ALERTS" });
    // The first day off has no reading of its own here: no set hours, so not quiet.
    expect(await reminderAlert({ dueAt: "2026-12-05", remindAt: "10:00" })).toMatchObject({ state: "ALERTS" });
  });
  it("the wake prompt still comes in Follow my sleep, even when his sleep runs past it", async () => {
    sleep.WORK = { start: lived(7, 0), end: lived(16, 0), basis: "" };
    await setKeyMomentAlerts(SLEEP);
    const { kept } = await keptAlerts(NOW);
    expect(kept.some((m) => m.kind === "WAKE" && m.at === t(3, 15))).toBe(true);
  });
  it("the screen says where each quiet time comes from, and the next one", async () => {
    await setKeyMomentAlerts({ ...SLEEP, quietFrom: "08:00", quietTo: "14:00" });
    const view = await getQuietView(NOW);
    expect(view.lines).toEqual([
      "After shifts: 07:10 to 14:50, from your sleep.",
      "First day off after a run: your set hours, until Garmin has more nights.",
      "Days off: 22:30 to 07:30, from your sleep.",
    ]);
    expect(view.next).toBe("Quiet next: Tuesday 22:30 to 07:30, on a day off.");
    expect((await getQuietView(new Date(2026, 11, 3, 9))).next).toBe("Quiet now, until 14:50, after the shift.");
    expect((await getQuietView(new Date(2026, 11, 2, 9))).next).toBe("Quiet next: Thursday 07:10 to 14:50, after the shift.");
  });
});

describe("ALERT-QUIET-001: one buzz at a time", () => {
  const m = (kind: KeyMomentKind, at: number, title: string, text: string): BridgeMoment => ({ at, kind, title, text, go: kind === "SHIFT_DONE" ? "?alfred=debrief" : "" });
  it("two within 15 minutes come as one, at the first time, with the higher title and tap, naming the other", () => {
    const out = oneBuzzAtATime([m("TASK_DUE", t(2, 17, 20), "Reminder", "Call the vet"), m("BEFORE_SHIFT", t(2, 17, 30), "Shift in 30 minutes", "Eat, water.")]);
    expect(out).toEqual([{ at: t(2, 17, 20), kind: "BEFORE_SHIFT", title: "Shift in 30 minutes", text: "Eat, water. · also: Reminder, Call the vet", go: "" }]);
  });
  it("the wake prompt always comes as itself; a cutoff or window line is named by its title alone", () => {
    expect(oneBuzzAtATime([m("WAKE", t(2, 15), "Up for the shift?", "Log your sleep."), m("TASK_DUE", t(2, 15, 5), "Reminder", "a")])).toHaveLength(2);
    const out = oneBuzzAtATime([m("BEFORE_SHIFT", t(2, 17, 30), "Shift in 30 minutes", "Eat."), m("CAFFEINE_CUTOFF", t(2, 17, 35), "Caffeine cutoff", "No more caffeine tonight, at 00:00.")]);
    expect(out[0]!.text).toBe("Eat. · also: Caffeine cutoff");
  });

  it("end to end: one buzz at the first time; a rebuild between the two doesn't bring the second back; the screen says the buzz's time", async () => {
    await setKeyMomentAlerts(BASE);
    await createObligation({ title: "Call the vet", dueAt: "2026-12-02", remindAt: "17:20" });
    const before = (await buildBridgePlan("x", "", new Date(2026, 11, 2, 17))).moments.filter((x) => x.at >= t(2, 17) && x.at <= t(2, 17, 45));
    expect(before).toEqual([expect.objectContaining({ at: t(2, 17, 20), kind: "BEFORE_SHIFT", text: expect.stringContaining("· also: Reminder, Call the vet") })]);
    vi.setSystemTime(new Date(2026, 11, 2, 17, 25));
    const between = (await buildBridgePlan("x", "", new Date(2026, 11, 2, 17, 25))).moments.filter((x) => x.at <= t(2, 17, 45));
    expect(between).toEqual([]);
    vi.setSystemTime(new Date(2026, 11, 2, 17));
    expect((await nextAlerts(new Date(2026, 11, 2, 17))).BEFORE_SHIFT).toEqual({ state: "ALERTS", at: t(2, 17, 20) });
  });

  it("20 minutes apart stay two", () => {
    expect(oneBuzzAtATime([m("TASK_DUE", t(2, 17, 10), "Reminder", "a"), m("BEFORE_SHIFT", t(2, 17, 30), "Shift", "b")])).toHaveLength(2);
  });
  it("the cap counts each moment first, so merging only ever means fewer buzzes", () => {
    const day = (["BEFORE_SHIFT", "SHIFT_DONE", "CAFFEINE_CUTOFF", "TASK_DUE", "WAKE"] as const).map((kind, i) => m(kind, t(3, 9) + i * 5 * MIN, kind, kind));
    const kept = applyAlertContract(day, BASE);
    expect(kept).toHaveLength(MAX_PER_DAY);
    const merged = oneBuzzAtATime(kept);
    expect(merged).toHaveLength(1);
    expect(merged[0]!.text).not.toContain("WAKE");
  });
  it("a long line is cut to the Bridge's 160 characters", () => {
    const out = oneBuzzAtATime([m("TASK_DUE", t(2, 17, 20), "Reminder", "x".repeat(120)), m("BEFORE_SHIFT", t(2, 17, 30), "Shift", "y".repeat(100))]);
    expect(out[0]!.text.length).toBe(160);
    expect(out[0]!.text.endsWith("…")).toBe(true);
  });
});

describe("ALERT-QUIET-001: saved settings", () => {
  it("an older row reads as it was: set hours stay set hours, none stays off", () => {
    expect(parseKeyMomentAlerts({ off: [], quietFrom: "08:00", quietTo: "14:00" })).toEqual({ off: [], quietFrom: "08:00", quietTo: "14:00" });
    expect(parseKeyMomentAlerts({ off: [], quietFrom: null, quietTo: null })).toEqual(BASE);
  });
  it("Follow my sleep and its margin save and read back; a bad margin or mode drops alone", async () => {
    await setKeyMomentAlerts({ ...SLEEP, sleepMarginMinutes: 45 });
    expect(await getKeyMomentAlerts()).toEqual({ ...SLEEP, sleepMarginMinutes: 45 });
    await expect(setKeyMomentAlerts({ ...SLEEP, sleepMarginMinutes: 91 })).rejects.toThrow();
    expect(parseKeyMomentAlerts({ ...BASE, quietMode: "NAP", sleepMarginMinutes: -5 })).toEqual(BASE);
  });
});
