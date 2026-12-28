import { describe, expect, it } from "vitest";
import { buildTonightNext, TONIGHT_LINE_MAX, tonightLineText } from "../../src/ui/screens/today/TonightNext";
import type { DayLinePoint } from "../../src/application/dayLine";
import type { ShiftSleepPlan } from "../../src/application/shiftSleepPlan";

/** Sweep #1 (Gavin, 2026-12-25, "All your picks"): the tonight line under the shift header (pure). Invented times. */
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
const iso = (d: number, h: number, m = 0) => at(d, h, m).toISOString();
const END = at(19, 16, 30);
const point = (kind: DayLinePoint["kind"], when: string, label: string): DayLinePoint => ({ kind, at: when, label, why: "", recorded: false, passed: false });
const plan: ShiftSleepPlan = {
  shift: { date: "2026-11-18", start: iso(18, 18), end: iso(19, 6), overnight: true, firstOfRun: true, lastOfRun: false },
  cards: [], windows: [{ kind: "SLEEP", start: iso(19, 7, 30), end: iso(19, 14, 15), basis: "RHYTHM" }],
  caffeine: { hours: 6, setBy: "DEFAULT" }, caffeineAt: iso(19, 1, 30), trainWindow: null,
};

describe("the tonight line (pure)", () => {
  it("16:45 on a work night: the next few times in short words, sleep kept as the last of them", () => {
    const points = [point("WINDOW_OPENS", iso(18, 17), "WINDOW OPENS"), point("WINDOW_CLOSES", iso(19, 3), "WINDOW CLOSES")];
    const now = at(18, 16, 45);
    const text = tonightLineText(buildTonightNext(points, plan, now, END), now);
    expect(text).toBe("17:00 eating window opens · 18:00 shift · 01:30 last caffeine · 07:30–14:15 sleep");
    expect(text!.split(" · ")).toHaveLength(TONIGHT_LINE_MAX);
  });

  it("on shift: the started shift is gone, and the line starts at what comes next", () => {
    const now = at(18, 22);
    expect(tonightLineText(buildTonightNext([], plan, now, END, { date: "2026-11-18", work: true, workStarted: true, workEnded: false }), now))
      .toBe("01:30 last caffeine · 06:00 shift ends · 07:30–14:15 sleep");
  });

  it("sleep under way reads now, a planned workout keeps its own name, and nothing left means no line", () => {
    const now = at(19, 9);
    expect(tonightLineText(buildTonightNext([point("WORKOUT", iso(19, 15), "WORKOUT B")], plan, now, END), now)).toBe("now–14:15 sleep · 15:00 Workout B");
    expect(tonightLineText([], now)).toBeNull();
  });
});
