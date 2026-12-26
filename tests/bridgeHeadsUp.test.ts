import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SleepBlock } from "../src/domain/body/eatingPlan";

/**
 * GRAYSON-DAILY-CHECKS-001 L16e · the eating window heads-up: an editable lead time (0 to 120 minutes, default 30), the
 * protein still to go, a tap that opens FUEL's meals, inside the cap and quiet hours, never in his planned sleep.
 * Run in TZ=UTC and TZ=America/Chicago. Invented settings and numbers.
 */
const sleep = vi.hoisted(() => ({ OFF: null as SleepBlock | null, WORK: null as SleepBlock | null }));
vi.mock("../src/application/eatingPlanQueries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/application/eatingPlanQueries")>();
  return { ...actual, getSleepBlocks: async () => ({ WORK: sleep.WORK, RECOVERY: null, OFF: sleep.OFF, FLIP: sleep.OFF }) };
});

import { applyAlertContract, buildBridgePlan, planBehind, sentStateOf, type BridgeMoment } from "../src/application/bridgePlan";
import { saveEatingWindowSettings, widenToday } from "../src/application/eatingWindow";
import { getKeyMomentAlerts, setKeyMomentAlerts } from "../src/application/keyMomentAlerts";
import { ensureActiveDay, logBodyweight, logProtein, startDay, updateSchedulePattern } from "../src/application/commands";
import { getEffectiveProteinTargetG } from "../src/application/nutritionTargetQueries";
import { parseKeyMomentAlerts, WINDOW_LEAD_DEFAULT } from "../src/persistence/keyMomentAlertsValidation";
import { DEFAULT_SCHEDULE_PATTERN } from "../src/engine/scheduledContext";
import { mostRecentBoundaryAtOrBefore } from "../src/engine/dayRollover";
import { db } from "../src/persistence/db";

const { id: _id, createdAt: _c, updatedAt: _u, ...ROTATION } = DEFAULT_SCHEDULE_PATTERN;
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
const HOME = "https://example.test/beyond/";
const WINDOW = { enabled: true, eatingHours: 10, opensAt: { WORK: "13:00", RECOVERY: "12:00", OFF: "14:00" }, safetyCheckedAt: at(14, 15).toISOString() };
const NOW = at(14, 16, 31);
const windowMoments = async () => (await buildBridgePlan(HOME, "", NOW)).moments.filter((m) => m.kind === "WINDOW_OPEN");
const clock = (t: number) => { const d = new Date(t); return d.getHours() * 60 + d.getMinutes(); };
const lead = (minutes: number | undefined) => setKeyMomentAlerts({ off: [], quietFrom: null, quietTo: null, ...(minutes === undefined ? {} : { windowLeadMinutes: minutes }) });
/** Lived minute (from 16:30) of a clock time, for the invented sleep block. */
const lived = (h: number, m = 0) => ((h * 60 + m) - (16 * 60 + 30) + 1440) % 1440;

beforeEach(async () => {
  await db.open();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  sleep.OFF = null; sleep.WORK = null;
  await updateSchedulePattern(ROTATION);
  await saveEatingWindowSettings(WINDOW, NOW);
});
afterEach(async () => { vi.useRealTimers(); await db.delete(); });

describe("L16e · the heads-up's lead time", () => {
  it("defaults to 30 minutes; a bad stored value drops alone and the rest still parses", async () => {
    expect((await getKeyMomentAlerts()).windowLeadMinutes).toBeUndefined();
    expect(WINDOW_LEAD_DEFAULT).toBe(30);
    expect(parseKeyMomentAlerts({ off: ["WAKE"], quietFrom: "08:00", quietTo: "14:00", windowLeadMinutes: 500 }))
      .toEqual({ off: ["WAKE"], quietFrom: "08:00", quietTo: "14:00" });
    expect(parseKeyMomentAlerts({ off: [], quietFrom: null, quietTo: null, windowLeadMinutes: 45 }).windowLeadMinutes).toBe(45);
    await expect(lead(121)).rejects.toThrow();
    await expect(lead(-1)).rejects.toThrow();
  });

  it("lead 0 is the alert at the opening, worded as before", async () => {
    await lead(0);
    const moments = await windowMoments();
    expect(moments.length).toBeGreaterThan(10);
    for (const m of moments) {
      expect(m).toMatchObject({ title: "Eating window open", go: "?alfred=meal" });
      expect([12 * 60, 13 * 60, 14 * 60]).toContain(clock(m.at));
    }
  });

  it.each([[undefined, 30], [30, 30], [120, 120]])("lead %s: the heads-up comes %i minutes before, says when it opens and opens FUEL's meals", async (setting, minutes) => {
    await lead(setting);
    const moments = await windowMoments();
    expect(moments.length).toBeGreaterThan(10);
    for (const m of moments) {
      expect(m).toMatchObject({ title: "Eating window soon", go: "?go=meal" });
      const opensAt = clock(m.at) + minutes;
      expect([12 * 60, 13 * 60, 14 * 60]).toContain(opensAt);
      // No protein target yet (no weigh-in): the protein part is left out, never guessed.
      expect(m.text).toBe(`Window opens at ${String(opensAt / 60).padStart(2, "0")}:00.`);
    }
  });
});

/** The shift alerts off, so today's lived day (a work day here) has room under the cap for its heads-up. */
const roomToday = () => setKeyMomentAlerts({ off: ["WAKE", "BEFORE_SHIFT", "SHIFT_DONE"], quietFrom: null, quietTo: null, windowLeadMinutes: 30 });

describe("L16e · protein to go", () => {
  it("today's says the target less what's logged; a later day's the whole target", async () => {
    await roomToday();
    const day = await ensureActiveDay();
    await logBodyweight(day.id, 200);
    await logProtein(day.id, 40);
    const target = (await getEffectiveProteinTargetG())!;
    expect(target).toBeGreaterThan(40);
    const moments = await windowMoments();
    const today = mostRecentBoundaryAtOrBefore(NOW).getTime();
    const [first, ...rest] = moments;
    expect(mostRecentBoundaryAtOrBefore(new Date(first!.at)).getTime()).toBe(today);
    expect(first!.text).toMatch(new RegExp(`^Window opens at \\d\\d:00\\. ${target - 40} g protein to go\\.$`));
    for (const m of rest) expect(m.text).toMatch(new RegExp(`\\. ${target} g protein to go\\.$`));
  });

  it("a met target leaves the protein part out", async () => {
    await roomToday();
    const day = await ensureActiveDay();
    await logBodyweight(day.id, 100);
    await logProtein(day.id, 500);
    expect((await windowMoments())[0]!.text).toMatch(/^Window opens at \d\d:00\.$/);
  });
});

describe("L16e · the protein figure isn't a plan change (review B1)", () => {
  it("a weigh-in or a protein log alone doesn't put the phone's plan behind; a new lead time does", async () => {
    await roomToday();
    const day = await ensureActiveDay();
    await logBodyweight(day.id, 200);
    const sent = sentStateOf(await buildBridgePlan(HOME, "", NOW), NOW.getTime());
    await logBodyweight(day.id, 199);
    await logProtein(day.id, 30);
    const after = await buildBridgePlan(HOME, "", NOW);
    expect(after.moments.find((m) => m.kind === "WINDOW_OPEN")!.text).toMatch(/ 169 g protein to go\.$/);
    expect(planBehind(after, sent, NOW.getTime())).toBe(false);
    await setKeyMomentAlerts({ off: ["WAKE", "BEFORE_SHIFT", "SHIFT_DONE"], quietFrom: null, quietTo: null, windowLeadMinutes: 60 });
    expect(planBehind(await buildBridgePlan(HOME, "", NOW), sent, NOW.getTime())).toBe(true);
  });

  it("today's figure counts only today's own record, not yesterday's still open (review N1)", async () => {
    await roomToday();
    vi.setSystemTime(at(13, 17));
    const yesterday = await startDay(at(13, 16, 30).toISOString());
    await logBodyweight(yesterday.id, 200);
    await logProtein(yesterday.id, 150);
    vi.setSystemTime(NOW);
    const first = (await windowMoments())[0]!;
    expect(mostRecentBoundaryAtOrBefore(new Date(first.at)).getTime()).toBe(mostRecentBoundaryAtOrBefore(NOW).getTime());
    expect(first.text).toMatch(/ 200 g protein to go\.$/);
  });
});

describe("L16e · inside the cap, quiet hours and his sleep", () => {
  it("quiet hours drop a heads-up that falls in them (it isn't moved); lead 0 can then land outside", async () => {
    await setKeyMomentAlerts({ off: [], quietFrom: "13:30", quietTo: "14:00", windowLeadMinutes: 30 });
    const moments = await windowMoments();
    expect(moments.some((m) => clock(m.at) === 13 * 60 + 30)).toBe(false);
    await setKeyMomentAlerts({ off: [], quietFrom: "13:30", quietTo: "14:00", windowLeadMinutes: 0 });
    expect((await windowMoments()).some((m) => clock(m.at) === 14 * 60)).toBe(true);
  });

  it("the cap: on a lived day with four others, the heads-up waits (lowest priority)", () => {
    const base = at(16, 10).getTime();
    const m = (kind: BridgeMoment["kind"], offset: number): BridgeMoment => ({ at: base + offset * 60_000, kind, title: "", text: "", go: "" });
    // GRAYSON-SHIFT-PLAN-001: the cap is 4, so a fourth higher kind fills the day.
    const kept = applyAlertContract([m("WINDOW_OPEN", 0), m("TASK_DUE", 30), m("SHOT_DAY", 60), m("WAKE", 90), m("CAFFEINE_CUTOFF", 100)], { off: [], quietFrom: null, quietTo: null });
    expect(kept.map((k) => k.kind)).toEqual(["TASK_DUE", "SHOT_DAY", "WAKE", "CAFFEINE_CUTOFF"]);
    const room = applyAlertContract([m("WINDOW_OPEN", 0), m("TASK_DUE", 30)], { off: [], quietFrom: null, quietTo: null });
    expect(room.map((k) => k.kind)).toEqual(["WINDOW_OPEN", "TASK_DUE"]);
  });

  it("WIDEN TODAY never runs into his planned sleep", async () => {
    // Work nights: asleep 11:00 to 12:45; the 13:00 window clears it, an hour earlier doesn't.
    sleep.WORK = { start: lived(11), end: lived(12, 45), basis: "invented" };
    await startDay(at(14, 16, 30).toISOString());
    vi.setSystemTime(at(15, 10));
    await expect(widenToday(1, at(15, 10))).rejects.toThrow(/SLEEP_CLASH/);
    await expect(widenToday(2, at(15, 10))).rejects.toThrow(/SLEEP_CLASH/);
    sleep.WORK = null;
    await expect(widenToday(1, at(15, 10))).resolves.toEqual(expect.any(String));
  });

  it("never in his sleep: a heads-up inside his planned sleep comes at the opening instead", async () => {
    // Days off: asleep 12:30 to 13:40, the window 14:00 to 24:00 clear of it.
    sleep.OFF = { start: lived(12, 30), end: lived(13, 40), basis: "invented" };
    await lead(30);
    const offDays = (await windowMoments()).filter((m) => [13 * 60 + 30, 14 * 60].includes(clock(m.at)));
    expect(offDays.length).toBeGreaterThan(0);
    for (const m of offDays) expect(m).toMatchObject({ title: "Eating window open", go: "?alfred=meal" });
    expect(offDays.every((m) => clock(m.at) === 14 * 60)).toBe(true);
    // 120 minutes ahead (12:00) is before he sleeps, so it stays a heads-up.
    await lead(120);
    const early = (await windowMoments()).filter((m) => clock(m.at) === 12 * 60);
    expect(early.length).toBeGreaterThan(0);
    for (const m of early) expect(m.title).toBe("Eating window soon");
  });
});
