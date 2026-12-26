import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SleepBlock } from "../src/domain/body/eatingPlan";

/**
 * GRAYSON-DAILY-CHECKS-001 L16f · the window-closing alert, the lock screen timer's payload, and lock screen taps coming
 * back into BEYOND. Run in TZ=UTC and TZ=America/Chicago. Invented settings and times.
 */
const sleep = vi.hoisted(() => ({ OFF: null as SleepBlock | null, WORK: null as SleepBlock | null, RECOVERY: null as SleepBlock | null }));
vi.mock("../src/application/eatingPlanQueries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/application/eatingPlanQueries")>();
  return { ...actual, getSleepBlocks: async () => ({ WORK: sleep.WORK, RECOVERY: sleep.RECOVERY, OFF: sleep.OFF, FLIP: sleep.OFF }) };
});

import { applyAlertContract, buildBridgePlan, planBehind, sentStateOf, timerBehind, timerFingerprint, type BridgeMoment } from "../src/application/bridgePlan";
import { applyBridgeTaps, bridgeTapsLine, parseBridgeTaps } from "../src/application/bridgeMarks";
import { getDayMarks, getEatingWindowView, markEatingWindow, saveEatingWindowSettings, skipEatingWindowToday, voidEatingWindowEvent } from "../src/application/eatingWindow";
import { getKeyMomentAlerts, setKeyMomentAlerts } from "../src/application/keyMomentAlerts";
import { ensureActiveDay, updateSchedulePattern } from "../src/application/commands";
import { parseKeyMomentAlerts } from "../src/persistence/keyMomentAlertsValidation";
import { DEFAULT_SCHEDULE_PATTERN } from "../src/engine/scheduledContext";
import { db } from "../src/persistence/db";

const { id: _id, createdAt: _c, updatedAt: _u, ...ROTATION } = DEFAULT_SCHEDULE_PATTERN;
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
const HOME = "https://example.test/beyond/";
const HOURS = 10;
const WINDOW = { enabled: true, eatingHours: HOURS, opensAt: { WORK: "13:00", RECOVERY: "12:00", OFF: "14:00" }, safetyCheckedAt: at(14, 15).toISOString() };
const NOW = at(14, 16, 31);
const H = 3_600_000;
const clock = (t: number) => { const d = new Date(t); return d.getHours() * 60 + d.getMinutes(); };
const alerts = (extra: Partial<Parameters<typeof setKeyMomentAlerts>[0]> = {}) => setKeyMomentAlerts({ off: [], quietFrom: null, quietTo: null, windowLeadMinutes: 0, ...extra });
const kind = (k: BridgeMoment["kind"]) => async (now = NOW) => (await buildBridgePlan(HOME, "", now)).moments.filter((m) => m.kind === k);
const closes = kind("WINDOW_CLOSE");
const opens = kind("WINDOW_OPEN");

beforeEach(async () => {
  await db.open();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  sleep.OFF = null; sleep.WORK = null; sleep.RECOVERY = null;
  await updateSchedulePattern(ROTATION);
  await saveEatingWindowSettings(WINDOW, NOW);
});
afterEach(async () => { vi.useRealTimers(); localStorage.clear(); await db.delete(); });

describe("L16f · the settings", () => {
  it("the closing alert is off until he picks a lead (15 to 120); the timer is on unless turned off; bad values drop alone", async () => {
    const s = await getKeyMomentAlerts();
    expect(s.windowCloseMinutes).toBeUndefined();
    expect(s.lockScreenTimer).toBeUndefined();
    expect(parseKeyMomentAlerts({ off: ["WAKE"], quietFrom: null, quietTo: null, windowCloseMinutes: 5, lockScreenTimer: "no" }))
      .toEqual({ off: ["WAKE"], quietFrom: null, quietTo: null });
    expect(parseKeyMomentAlerts({ off: [], quietFrom: null, quietTo: null, windowCloseMinutes: 45, lockScreenTimer: false }))
      .toEqual({ off: [], quietFrom: null, quietTo: null, windowCloseMinutes: 45, lockScreenTimer: false });
    await expect(alerts({ windowCloseMinutes: 10 })).rejects.toThrow();
    await expect(alerts({ windowCloseMinutes: 121 })).rejects.toThrow();
    expect(await alerts({ windowCloseMinutes: 30, lockScreenTimer: false })).toMatchObject({ windowCloseMinutes: 30, lockScreenTimer: false });
    // Only "off" is stored for the timer.
    expect(await alerts({ lockScreenTimer: true })).not.toHaveProperty("lockScreenTimer");
  });
});

describe("L16f · WINDOW_CLOSE", () => {
  it("is off by default: no closing alert at all", async () => {
    await alerts();
    expect(await closes()).toEqual([]);
  });

  it.each([15, 30, 120])("lead %i: one a planned day, that long before the planned close, worded with the close", async (lead) => {
    await alerts({ windowCloseMinutes: lead });
    const ups = await opens(), downs = await closes();
    expect(downs.length).toBeGreaterThan(10);
    for (const m of downs) {
      expect(m.title).toBe(`Window closes in ${lead} minutes`);
      const close = clock(m.at) + lead;
      expect([12 * 60 + HOURS * 60, 13 * 60 + HOURS * 60, 14 * 60 + HOURS * 60].map((x) => x % 1440)).toContain(close % 1440);
      expect(m.text).toBe(`Last bite by ${String(Math.floor((close % 1440) / 60)).padStart(2, "0")}:00.`);
      // Every close belongs to an opening of the same plan.
      expect(ups.some((u) => m.at + lead * 60_000 - u.at === HOURS * H)).toBe(true);
    }
  });

  it("comes last: on a day already full it's the one that waits; quiet hours drop it", async () => {
    const day = (h: number) => at(15, h).getTime();
    const ms = (k: BridgeMoment["kind"], h: number): BridgeMoment => ({ at: day(h), kind: k, title: k, text: "", go: "" });
    // GRAYSON-SHIFT-PLAN-001: the cap is 4, so a fourth higher kind fills the day.
    const kept = applyAlertContract([ms("WINDOW_CLOSE", 1), ms("WINDOW_OPEN", 2), ms("WAKE", 3), ms("TASK_DUE", 4), ms("SHOT_DAY", 5)], { off: [], quietFrom: null, quietTo: null });
    expect(kept.map((m) => m.kind)).toEqual(["WINDOW_OPEN", "WAKE", "TASK_DUE", "SHOT_DAY"]);
    await alerts({ windowCloseMinutes: 30, quietFrom: "20:00", quietTo: "06:00" });
    for (const m of await closes()) expect(clock(m.at) >= 20 * 60 || clock(m.at) < 6 * 60).toBe(false);
  });

  it("never lands in his planned sleep", async () => {
    await alerts({ windowCloseMinutes: 120 });
    expect((await closes()).length).toBeGreaterThan(0);
    // Invented: sleep 22:30 to 06:30 on a day off clashes with its 14:00 to 00:00 window, so that day gets no window
    // and no closing alert; no closing alert of any kind of day falls inside a sleep block.
    const lived = (h: number, m = 0) => ((h * 60 + m) - (16 * 60 + 30) + 1440) % 1440;
    sleep.OFF = { start: lived(22, 30), end: lived(6, 30), basis: "invented" };
    for (const m of await closes()) expect(clock(m.at) >= 22 * 60 + 30 || clock(m.at) < 6 * 60 + 30).toBe(false);
  });

  it("today's follows TODAY: an early OPENED mark moves it, and once he's closed the window today has none", async () => {
    await alerts({ windowCloseMinutes: 30 });
    await ensureActiveDay();
    // A work day in this rotation (shift 18:00 to 06:00; the plan's 13:00 to 23:00 window closes on the clock, so its
    // closing alert is dropped). Opened at 06:30 instead, it closes at 16:30, so the alert at 16:00 sounds.
    const morning = at(15, 6, 30);
    vi.setSystemTime(morning);
    const view = await getEatingWindowView(morning);
    expect(view?.state.kind).toBe("PLANNED");
    expect((await closes(morning)).filter((m) => m.at < at(16, 4).getTime())).toHaveLength(0);
    await markEatingWindow("OPENED", morning.toISOString(), morning);
    const today = (await closes(morning)).filter((m) => m.at < at(16, 4).getTime());
    expect(today).toHaveLength(1);
    expect(today[0]!.at).toBe(morning.getTime() + HOURS * H - 30 * 60_000);
    const noon = at(15, 9);
    vi.setSystemTime(noon);
    await markEatingWindow("CLOSED", noon.toISOString(), noon);
    expect((await closes(noon)).filter((m) => m.at < at(16, 4).getTime())).toHaveLength(0);
  });
});

describe("L16f · the lock screen timer's payload", () => {
  it("nothing live, nothing sent: no mark yet, or skipped", async () => {
    await alerts();
    expect((await buildBridgePlan(HOME, "", NOW)).timer).toBeUndefined();
    await ensureActiveDay();
    expect(await getEatingWindowView(NOW)).not.toBeNull();
    await skipEatingWindowToday();
    expect((await buildBridgePlan(HOME, "", NOW)).timer).toBeUndefined();
  });

  it("a fast since his mark counts to the next opening; an open window to its close; off sends none", async () => {
    await alerts();
    await ensureActiveDay();
    const view = (await getEatingWindowView(NOW))!;
    await markEatingWindow("CLOSED", NOW.toISOString(), NOW);
    const fast = (await buildBridgePlan(HOME, "", NOW)).timer!;
    expect(fast).toMatchObject({ state: "FASTING", since: NOW.getTime(), until: Date.parse(view.plan.opensAtIso), hoursMs: HOURS * H });
    expect(fast.marks).toEqual([{ boundary: "CLOSED", at: NOW.getTime() }]);
    expect(fast.opens[0]).toBe(Date.parse(view.plan.opensAtIso));
    expect(fast.opens.length).toBeLessThanOrEqual(3);
    const later = new Date(Date.parse(view.plan.opensAtIso) - 2 * H);
    vi.setSystemTime(later);
    await markEatingWindow("OPENED", later.toISOString(), later);
    const open = (await buildBridgePlan(HOME, "", later)).timer!;
    expect(open).toMatchObject({ state: "OPEN", since: later.getTime(), until: later.getTime() + HOURS * H });
    await alerts({ lockScreenTimer: false });
    expect((await buildBridgePlan(HOME, "", later)).timer).toBeUndefined();
  });

  it("a mark hands over (timer behind) without bringing back the alerts-behind line", async () => {
    await alerts();
    await ensureActiveDay();
    expect(await getEatingWindowView(NOW)).not.toBeNull();
    const before = await buildBridgePlan(HOME, "", NOW);
    const sent = sentStateOf(before, NOW.getTime());
    await markEatingWindow("CLOSED", NOW.toISOString(), NOW);
    const after = await buildBridgePlan(HOME, "", NOW);
    expect(timerBehind(after, sent)).toBe(true);
    expect(planBehind(after, sent, NOW.getTime())).toBe(false);
    expect(timerBehind(after, sentStateOf(after, NOW.getTime()))).toBe(false);
    expect(timerFingerprint(undefined)).toBe("");
  });
});

describe("L16f · lock screen taps into BEYOND", () => {
  it("reads only well-formed taps, oldest first, at most eight", () => {
    expect(parseBridgeTaps("C1765400000000.O1765380000000.X1.O12")).toEqual([
      { boundary: "OPENED", at: 1765380000000 }, { boundary: "CLOSED", at: 1765400000000 },
    ]);
    expect(parseBridgeTaps(Array.from({ length: 12 }, (_, i) => `O17653800${String(i).padStart(5, "0")}`).join("."))).toHaveLength(8);
    expect(parseBridgeTaps(null)).toEqual([]);
  });

  it("writes each tap once at its own time, as TODAY's buttons would; a repeat writes nothing", async () => {
    const day = await ensureActiveDay();
    const tap = at(14, 18, 5).getTime(), now = at(14, 19);
    vi.setSystemTime(now);
    const first = await applyBridgeTaps([{ boundary: "CLOSED", at: tap }], now);
    expect(first.map((r) => r.outcome)).toEqual(["SAVED"]);
    expect(bridgeTapsLine(first)).toBe(`From your lock screen: window closed at 18:05.`);
    const again = await applyBridgeTaps([{ boundary: "CLOSED", at: tap + 20_000 }], now);
    expect(again.map((r) => r.outcome)).toEqual(["ALREADY"]);
    expect(bridgeTapsLine(again)).toBeNull();
    const marks = await getDayMarks(day.id);
    expect(marks.map((m) => [m.boundary, Date.parse(m.at)])).toEqual([["CLOSED", tap]]);
  });

  it("a mark he undid doesn't come back when the Bridge sends the same tap again", async () => {
    const day = await ensureActiveDay();
    const tap = at(14, 18, 5).getTime(), now = at(14, 19);
    vi.setSystemTime(now);
    await applyBridgeTaps([{ boundary: "OPENED", at: tap }], now);
    const [mark] = await getDayMarks(day.id);
    await voidEatingWindowEvent(mark!.id);
    expect(await getDayMarks(day.id)).toEqual([]);
    expect((await applyBridgeTaps([{ boundary: "OPENED", at: tap }], now)).map((r) => r.outcome)).toEqual(["ALREADY"]);
    expect(await getDayMarks(day.id)).toEqual([]);
  });

  it("#827 review B1: the plan tells the phone about an undone tap, so the lock screen drops it", async () => {
    await alerts();
    const day = await ensureActiveDay();
    const closed = at(14, 16, 40).getTime(), tap = at(14, 18, 5).getTime(), now = at(14, 19);
    vi.setSystemTime(now);
    await markEatingWindow("CLOSED", new Date(closed).toISOString(), now);
    await applyBridgeTaps([{ boundary: "OPENED", at: tap }], now);
    const opened = (await getDayMarks(day.id)).find((m) => m.boundary === "OPENED")!;
    await voidEatingWindowEvent(opened.id);
    // TODAY is back to the fast he started at 16:40; the plan's marks still name the undone tap.
    const timer = (await buildBridgePlan(HOME, "", now)).timer!;
    expect(timer).toMatchObject({ state: "FASTING", since: closed });
    expect(timer.marks).toContainEqual({ boundary: "OPENED", at: tap });
  });

  it("#827 review N3: a tap that couldn't be saved is said once, and the phone is told it was seen", async () => {
    await alerts();
    await ensureActiveDay();
    // A phone clock ahead of BEYOND's: the tap is in the future here, so it isn't saved.
    const now = at(14, 19), ahead = now.getTime() + 10 * 60_000;
    vi.setSystemTime(now);
    expect((await applyBridgeTaps([{ boundary: "CLOSED", at: ahead }], now)).map((r) => r.outcome)).toEqual(["NOT_SAVED"]);
    const again = await applyBridgeTaps([{ boundary: "CLOSED", at: ahead }], now);
    expect(again.map((r) => r.outcome)).toEqual(["ALREADY"]);
    expect(bridgeTapsLine(again)).toBeNull();
  });

  it("a tap from the future or older than two days isn't saved, and the line says so", async () => {
    await ensureActiveDay();
    const now = at(14, 19);
    const out = await applyBridgeTaps([{ boundary: "OPENED", at: now.getTime() + 5 * 60_000 }, { boundary: "OPENED", at: now.getTime() - 49 * H }], now);
    expect(out.map((r) => r.outcome)).toEqual(["NOT_SAVED", "NOT_SAVED"]);
    expect(bridgeTapsLine(out)).toMatch(/^Not saved: END FAST at \d\d:\d\d, END FAST at \d\d:\d\d\. Set it on the day under Daily checks\.$/);
  });
});
