import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { applyAlertContract, buildBridgePlan, defaultTitleOf, KIND_PRIORITY, MAX_PER_DAY, type BridgeMoment } from "../../src/application/bridgePlan";
import { getKeyMomentAlerts, setKeyMomentAlerts } from "../../src/application/keyMomentAlerts";
import { parseKeyMomentAlerts } from "../../src/persistence/keyMomentAlertsValidation";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import type { KeyMomentAlertSettings } from "../../src/domain/common/types";

/**
 * GRAYSON-SHIFT-ENDING-ALERT-001 (Gavin, 2026-12-28 "Build the Night Loop"): the heads-up before the shift ends, WORK ENDED or
 * STAYING LATE. Off until he turns it on, so a work night's four (Nov 29 "Raise cap to 4") stay as they were. Week A
 * from Mon Oct 26 2026: Mon, Tue, Fri–Sun nights 18:00–06:00.
 */
const saved = { ...DEFAULT_SCHEDULE_PATTERN, updatedAt: "2026-10-01T00:00:00.000Z" };
const ON: KeyMomentAlertSettings = { off: [], quietFrom: null, quietTo: null };
const HOME = "https://example.test/";
const at = (d: number, h: number, m = 0) => new Date(2026, 9, d, h, m);
const endings = (moments: readonly BridgeMoment[]) => moments.filter((m) => m.kind === "SHIFT_ENDING");

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(26, 9));
  await db.schedulePatterns.put(saved);
});
afterEach(async () => { vi.useRealTimers(); localStorage.clear(); await db.delete(); await db.open(); });

describe("Shift ending", () => {
  it("is off until he picks a time; an older settings row reads as off", async () => {
    expect((await getKeyMomentAlerts()).shiftEndingMinutes).toBeUndefined();
    expect(endings((await buildBridgePlan(HOME, "", new Date())).moments)).toEqual([]);
    expect(parseKeyMomentAlerts({ off: ["WAKE"], quietFrom: null, quietTo: null }).shiftEndingMinutes).toBeUndefined();
  });

  it("on, it comes that many minutes before each shift ends, with the end time and both choices; tap opens TODAY", async () => {
    await setKeyMomentAlerts({ ...ON, shiftEndingMinutes: 15 });
    const plan = (await buildBridgePlan(HOME, "", new Date())).moments;
    const mine = endings(plan);
    expect(mine.length).toBeGreaterThan(0);
    const first = mine[0]!;
    expect(new Date(first.at)).toEqual(at(27, 5, 45));
    expect(first.title).toBe("Shift ends in 15 minutes");
    // The tap opens TODAY, like the wake prompt's.
    expect(first.go).toBe(plan.find((m) => m.kind === "BEFORE_SHIFT")!.go);
    expect(first.text).toBe("At 06:00. Tap for WORK ENDED, or STAYING LATE if you're held over.");
    expect(defaultTitleOf("SHIFT_ENDING", { shiftEndingMinutes: 30 })).toBe("Shift ends in 30 minutes");
  });

  it("its time stays inside 5 to 60 minutes; a bad stored value reads as off; his own name and line apply", async () => {
    await expect(setKeyMomentAlerts({ ...ON, shiftEndingMinutes: 90 })).rejects.toThrow();
    await expect(setKeyMomentAlerts({ ...ON, shiftEndingMinutes: 2 })).rejects.toThrow();
    expect(parseKeyMomentAlerts({ ...ON, shiftEndingMinutes: "15" }).shiftEndingMinutes).toBeUndefined();
    expect(parseKeyMomentAlerts({ ...ON, shiftEndingMinutes: 30 }).shiftEndingMinutes).toBe(30);
    await setKeyMomentAlerts({ ...ON, shiftEndingMinutes: 10, custom: { SHIFT_ENDING: { title: "Wrap up", text: "Hand off the radio." } } });
    const first = endings((await buildBridgePlan(HOME, "", new Date())).moments)[0]!;
    expect(first).toMatchObject({ title: "Wrap up", text: "Hand off the radio." });
    expect(new Date(first.at)).toEqual(at(27, 5, 50));
  });

  it("the cutoff still ranks right after the end; with it on, a full work night keeps it and the wake prompt waits; a task or shot is never pushed out", () => {
    expect(MAX_PER_DAY).toBe(4);
    expect(KIND_PRIORITY.indexOf("CAFFEINE_CUTOFF")).toBe(KIND_PRIORITY.indexOf("SHIFT_DONE") + 1);
    expect(KIND_PRIORITY.indexOf("SHIFT_ENDING")).toBe(KIND_PRIORITY.indexOf("TASK_DUE") + 1);
    expect(KIND_PRIORITY.indexOf("WAKE")).toBe(KIND_PRIORITY.indexOf("SHIFT_ENDING") + 1);
    const m = (kind: BridgeMoment["kind"], d: number, h: number, min = 0): BridgeMoment => ({ at: at(d, h, min).getTime(), kind, title: kind, text: "", go: "" });
    const night = [m("BEFORE_SHIFT", 26, 17, 30), m("CAFFEINE_CUTOFF", 27, 0), m("SHIFT_ENDING", 27, 5, 45), m("SHIFT_DONE", 27, 6), m("WAKE", 27, 15)];
    const shift = [{ start: at(26, 18), end: at(27, 6) }];
    expect(applyAlertContract(night, ON, shift).map((x) => x.kind)).toEqual(["BEFORE_SHIFT", "CAFFEINE_CUTOFF", "SHIFT_ENDING", "SHIFT_DONE"]);
    // Review of #1107: a 16:00 task (or a shot) on the same lived day keeps its place; the heads-up is the one that waits.
    for (const other of [m("TASK_DUE", 27, 16), m("SHOT_DAY", 26, 17)]) {
      const kept = applyAlertContract([...night, other], ON, shift).map((x) => x.kind);
      expect(kept).toContain(other.kind);
      expect(kept).not.toContain("SHIFT_ENDING");
      expect(kept).toHaveLength(4);
    }
  });
});
