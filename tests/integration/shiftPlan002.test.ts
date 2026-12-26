import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { buildBridgePlan, defaultTitleOf, describeNextAlert, nextAlerts, reminderAlert, taskAlertAt, withHisWords } from "../../src/application/bridgePlan";
import { getKeyMomentAlerts, setKeyMomentAlerts } from "../../src/application/keyMomentAlerts";
import { createObligation } from "../../src/application/intentCommands";
import { parseKeyMomentAlerts } from "../../src/persistence/keyMomentAlertsValidation";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import type { KeyMomentAlertSettings } from "../../src/domain/common/types";

/**
 * GRAYSON-SHIFT-PLAN-001 Part C (L4b): every alert's name, line and time are his. Gavin's rotation (Week A from Mon
 * Oct 26 2026: Mon, Tue, Fri–Sun nights 18:00–06:00). Invented data.
 */
const saved = { ...DEFAULT_SCHEDULE_PATTERN, updatedAt: "2026-10-01T00:00:00.000Z" };
const ON: KeyMomentAlertSettings = { off: [], quietFrom: null, quietTo: null };
const HOME = "https://example.test/";
const at = (d: number, h: number, m = 0) => new Date(2026, 9, d, h, m);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(26, 9));
  await db.schedulePatterns.put(saved);
});
afterEach(() => { vi.useRealTimers(); localStorage.clear(); });

const monday = async () => (await buildBridgePlan(HOME, "")).moments.filter((m) => m.at < at(27, 16, 30).getTime());

describe("Part C · his names, lines and times reach the plan", () => {
  it("BEYOND's defaults when he hasn't set any", async () => {
    await setKeyMomentAlerts(ON);
    const m = await monday();
    expect(m.find((x) => x.kind === "WAKE")).toMatchObject({ at: at(26, 15).getTime(), title: "Up for the shift?" });
    expect(m.find((x) => x.kind === "BEFORE_SHIFT")).toMatchObject({ at: at(26, 17, 30).getTime(), title: "Shift in 30 minutes" });
    expect(m.find((x) => x.kind === "SHIFT_DONE")).toMatchObject({ at: at(27, 6).getTime(), title: "Shift's done" });
  });

  it("each shift alert's own name, line and time", async () => {
    await setKeyMomentAlerts({ ...ON, custom: {
      WAKE: { title: "Wake up", text: "Coffee and kit", minutes: 240 },
      BEFORE_SHIFT: { minutes: 60 },
      SHIFT_DONE: { title: "Off the clock", minutes: 15 },
      CAFFEINE_CUTOFF: { title: "Last coffee", text: "That's it for tonight", minutes: 30 },
    } });
    const m = await monday();
    expect(m.find((x) => x.kind === "WAKE")).toMatchObject({ at: at(26, 14).getTime(), title: "Wake up", text: "Coffee and kit" });
    // His time alone: the default title follows it.
    expect(m.find((x) => x.kind === "BEFORE_SHIFT")).toMatchObject({ at: at(26, 17).getTime(), title: "Shift in 1 h", text: "Eat, water, and mark STARTED WORK when you're in." });
    expect(m.find((x) => x.kind === "SHIFT_DONE")).toMatchObject({ at: at(27, 6, 15).getTime(), title: "Off the clock", text: "Tap to debrief with Delta: say how it went.", go: "?alfred=debrief" });
    // No Garmin rhythm here: the cutoff is 6 h before the 06:00 end, 00:00; his 30 minutes before it is 23:30.
    expect(m.find((x) => x.kind === "CAFFEINE_CUTOFF")).toMatchObject({ at: at(26, 23, 30).getTime(), title: "Last coffee", text: "That's it for tonight" });
  });

  it("RESET (no entry) restores BEYOND's", async () => {
    await setKeyMomentAlerts({ ...ON, custom: { WAKE: { title: "Wake up", minutes: 240 } } });
    await setKeyMomentAlerts({ ...(await getKeyMomentAlerts()), custom: {} });
    expect(await getKeyMomentAlerts()).toEqual(ON);
    expect((await monday()).find((x) => x.kind === "WAKE")).toMatchObject({ at: at(26, 15).getTime(), title: "Up for the shift?" });
  });

  it("a task's default clock is his, and a task's own reminder time still wins; its line stays the task's name", async () => {
    await setKeyMomentAlerts({ ...ON, custom: { TASK_DUE: { title: "To do", text: "ignored", clock: "11:15" } } });
    await createObligation({ title: "Renew card", dueAt: "2026-10-29" });
    await createObligation({ title: "Call the bank", dueAt: "2026-10-29", remindAt: "13:40" });
    const tasks = (await buildBridgePlan(HOME, "")).moments.filter((m) => m.kind === "TASK_DUE");
    expect(tasks).toEqual(expect.arrayContaining([
      expect.objectContaining({ at: at(29, 11, 15).getTime(), title: "To do", text: "Renew card" }),
      expect.objectContaining({ at: at(29, 13, 40).getTime(), title: "To do", text: "Call the bank" }),
    ]));
    expect(taskAlertAt("2026-10-29", undefined, "11:15")).toBe(at(29, 11, 15).getTime());
    expect(taskAlertAt("2026-10-29", "13:40", "11:15")).toBe(at(29, 13, 40).getTime());
    expect((await reminderAlert({ dueAt: "2026-10-29", remindAt: "13:40" })).at).toBe(at(29, 13, 40).getTime());
  });

  it("quiet hours, the cap and the switches still apply to his times", async () => {
    // His wake alert moved to 14:30 lands in quiet hours (start inclusive): it drops, as BEYOND's own would.
    await setKeyMomentAlerts({ ...ON, quietFrom: "14:30", quietTo: "15:30", custom: { WAKE: { minutes: 210 } } });
    expect((await monday()).some((x) => x.kind === "WAKE")).toBe(false);
    // Switched off, his own name doesn't bring it back.
    await setKeyMomentAlerts({ ...ON, off: ["SHIFT_DONE"], custom: { SHIFT_DONE: { title: "Off the clock" } } });
    expect((await monday()).some((x) => x.kind === "SHIFT_DONE")).toBe(false);
    // At most four a lived day across the horizon.
    await setKeyMomentAlerts({ ...ON, custom: { WAKE: { minutes: 480 }, BEFORE_SHIFT: { minutes: 0 } } });
    const plan = await buildBridgePlan(HOME, "");
    const perDay = new Map<number, number>();
    for (const m of plan.moments) { const d = new Date(m.at); const k = new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getHours() * 60 + d.getMinutes() < 990 ? 1 : 0)).getTime(); perDay.set(k, (perDay.get(k) ?? 0) + 1); }
    expect(Math.max(...perDay.values())).toBeLessThanOrEqual(4);
    // At the start itself isn't "on the clock" (the shift starts after it), so it still comes.
    expect((await monday()).find((x) => x.kind === "BEFORE_SHIFT")).toMatchObject({ at: at(26, 18).getTime(), title: "Shift starting" });
  });
});

describe("#1017 review notes", () => {
  it("BEYOND's default names follow his times", () => {
    expect(defaultTitleOf("BEFORE_SHIFT", {})).toBe("Shift in 30 minutes");
    expect(defaultTitleOf("BEFORE_SHIFT", { custom: { BEFORE_SHIFT: { minutes: 60 } } })).toBe("Shift in 1 h");
    expect(defaultTitleOf("BEFORE_SHIFT", { custom: { BEFORE_SHIFT: { minutes: 0 } } })).toBe("Shift starting");
    expect(defaultTitleOf("WINDOW_CLOSE", { windowCloseMinutes: 45 })).toBe("Window closes in 45 minutes");
    expect(defaultTitleOf("WINDOW_OPEN", { windowLeadMinutes: 0 })).toBe("Eating window open");
  });
  it("an empty stored name or line means BEYOND's, and an empty line isn't kept", () => {
    const m = { at: 0, kind: "WAKE" as const, title: "Up for the shift?", text: "BEYOND's line", go: "" };
    expect(withHisWords(m, { custom: { WAKE: { title: "", text: "" } } })).toEqual(m);
    expect(parseKeyMomentAlerts({ custom: { WAKE: { text: "  " } } }).custom).toBeUndefined();
  });
});

describe("Part C · stored safely", () => {
  it("out-of-range or malformed entries read as the default, field by field; an old row with no custom still parses", () => {
    expect(parseKeyMomentAlerts({ off: [], quietFrom: null, quietTo: null })).toEqual(ON);
    const p = parseKeyMomentAlerts({ ...ON, custom: {
      WAKE: { title: "", text: "x".repeat(121), minutes: 7 },
      BEFORE_SHIFT: { title: "A".repeat(41), minutes: 485 },
      SHIFT_DONE: { title: "  Done  ", minutes: 65 },
      TASK_DUE: { title: "T", text: "no", clock: "25:00" },
      CAFFEINE_CUTOFF: { minutes: 60, clock: "10:00" },
      SHOT_DAY: { title: "Jab", minutes: 30 },
      NOPE: { title: "x" },
    } });
    expect(p.custom).toEqual({ SHIFT_DONE: { title: "Done" }, TASK_DUE: { title: "T" }, CAFFEINE_CUTOFF: { minutes: 60 }, SHOT_DAY: { title: "Jab" } });
    expect(parseKeyMomentAlerts({ ...ON, custom: "nope" }).custom).toBeUndefined();
    expect(parseKeyMomentAlerts({ ...ON, custom: { WAKE: { minutes: 300 } } }).custom).toEqual({ WAKE: { minutes: 300 } });
  });

  it("a write keeps only what's valid", async () => {
    const out = await setKeyMomentAlerts({ ...ON, custom: { WAKE: { title: "Wake", minutes: 3 } } });
    expect(out.custom).toEqual({ WAKE: { title: "Wake" } });
    expect((await db.schedulePatterns.get("current"))?.keyMomentAlerts).toEqual(out);
  });
});

describe("Part C · the Next: line matches the plan", () => {
  it("each row's next time is the plan's, and says when it won't come", async () => {
    await setKeyMomentAlerts({ ...ON, quietFrom: "14:00", quietTo: "14:30", custom: { WAKE: { minutes: 225 } } });
    const plan = await buildBridgePlan(HOME, "");
    const next = await nextAlerts();
    const firstOf = (k: string) => plan.moments.filter((m) => m.kind === k).sort((a, b) => a.at - b.at)[0]!.at;
    expect(next.BEFORE_SHIFT).toEqual({ state: "ALERTS", at: firstOf("BEFORE_SHIFT") });
    expect(next.SHIFT_DONE).toEqual({ state: "ALERTS", at: firstOf("SHIFT_DONE") });
    // 18:00 − 3 h 45 = 14:15, in his quiet hours.
    expect(next.WAKE).toEqual({ state: "SILENT", at: at(26, 14, 15).getTime(), reason: "QUIET_HOURS" });
    expect(describeNextAlert(next.WAKE)).toBe("Next: Mon 14:15, but that's in your quiet hours, so it won't come.");
    expect(describeNextAlert(next.BEFORE_SHIFT)).toBe("Next: Mon 17:30.");
    expect(describeNextAlert(null)).toBe("Next: none in the next four weeks.");
  });
});
