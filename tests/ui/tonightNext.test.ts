import { describe, expect, it } from "vitest";
import { buildTonightNext, TONIGHT_NEXT_MAX } from "../../src/ui/screens/today/TonightNext";
import type { DayLinePoint } from "../../src/application/dayLine";
import type { ShiftSleepPlan } from "../../src/application/shiftSleepPlan";

/** P-TODAY Layout A item 6: WHAT'S NEXT TONIGHT's rows (pure). Invented times; the lived day is Nov 18 16:30 to Nov 19 16:30. */
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
const iso = (d: number, h: number, m = 0) => at(d, h, m).toISOString();
const END = at(19, 16, 30);
const point = (kind: DayLinePoint["kind"], when: string, label: string, passed = false): DayLinePoint => ({ kind, at: when, label, why: "", recorded: false, passed });
const plan = (windows: ShiftSleepPlan["windows"] = [{ kind: "SLEEP", start: iso(19, 7, 30), end: iso(19, 14, 15), basis: "RHYTHM" }]): ShiftSleepPlan => ({
  shift: { date: "2026-11-18", start: iso(18, 18), end: iso(19, 6), overnight: true, firstOfRun: true, lastOfRun: false },
  cards: [], windows, caffeine: { hours: 6, setBy: "DEFAULT" }, caffeineAt: iso(19, 1, 30), trainWindow: null,
});
const rows = (items: ReturnType<typeof buildTonightNext>) => items.map((i) => `${i.label}@${new Date(i.at).getHours()}:${String(new Date(i.at).getMinutes()).padStart(2, "0")}${i.locked ? " locked" : ""}`);

describe("WHAT'S NEXT TONIGHT (pure)", () => {
  it("a work night at 16:45: window, shift, caffeine, sleep locked, in time order, in plain words", () => {
    const points = [
      point("WINDOW_OPENS", iso(18, 17), "WINDOW OPENS"),
      point("CAFFEINE", iso(19, 1, 30), "CAFFEINE CUT-OFF"),
      point("WINDOW_CLOSES", iso(19, 3), "WINDOW CLOSES"),
    ];
    expect(rows(buildTonightNext(points, plan(), at(18, 16, 45), END))).toEqual([
      "Eating window opens@17:00", "Shift starts@18:00", "Last caffeine@1:30", "Eating window closes@3:00", "Shift ends@6:00", "Sleep@7:30 locked",
    ]);
  });

  it("leaves out what has passed, by the read's mark or by now, and what falls after the lived day", () => {
    const points = [
      point("WINDOW_OPENS", iso(18, 17), "WINDOW OPENS", true),
      point("CAFFEINE", iso(19, 1, 30), "CAFFEINE CUT-OFF"),
      point("SHOT_DAY", iso(19, 17), "SHOT DAY"),
    ];
    // 02:00 on shift: the shift has started and the caffeine cut-off has passed since the read.
    expect(rows(buildTonightNext(points, plan(), at(19, 2), END))).toEqual(["Shift ends@6:00", "Sleep@7:30 locked"]);
  });

  it("keeps sleep while it is under way, with its end, and drops it once it ends (the plan is read for the lived day, not for now)", () => {
    const under = buildTonightNext([], plan(), at(19, 9), END);
    expect(under).toEqual([{ key: `SLEEP-${iso(19, 7, 30)}`, at: at(19, 7, 30).getTime(), until: at(19, 14, 15).getTime(), label: "Sleep", locked: true }]);
    expect(buildTonightNext([], plan(), at(19, 14, 15), END)).toEqual([]);
  });

  it("names a planned workout in plain case, ignores a nap window, and shows at most the next few, keeping sleep", () => {
    const points = [
      point("WINDOW_OPENS", iso(18, 17), "WINDOW OPENS"),
      point("CAFFEINE", iso(19, 1, 30), "CAFFEINE CUT-OFF"),
      point("WINDOW_CLOSES", iso(19, 3), "WINDOW CLOSES"),
      point("WORKOUT", iso(19, 6, 30), "WORKOUT B"),
    ];
    const items = buildTonightNext(points, plan([
      { kind: "NAP", start: iso(18, 16, 50), end: iso(18, 17, 20), basis: "RHYTHM" },
      { kind: "SLEEP", start: iso(19, 7, 30), end: iso(19, 14, 15), basis: "RHYTHM" },
    ]), at(18, 16, 45), END);
    expect(items).toHaveLength(TONIGHT_NEXT_MAX);
    expect(rows(items)).toEqual([
      "Eating window opens@17:00", "Shift starts@18:00", "Last caffeine@1:30", "Eating window closes@3:00", "Shift ends@6:00", "Sleep@7:30 locked",
    ]);
    // At 18:30 the two passed rows leave, so the workout fits again.
    expect(rows(buildTonightNext(points, plan(), at(18, 18, 30), END))).toEqual([
      "Last caffeine@1:30", "Eating window closes@3:00", "Shift ends@6:00", "Workout B@6:30", "Sleep@7:30 locked",
    ]);
  });

  it("with no sleep plan and nothing ahead, there are no rows (the card hides)", () => {
    expect(buildTonightNext([], null, at(18, 16, 45), END)).toEqual([]);
    expect(rows(buildTonightNext([point("CAFFEINE", iso(19, 1, 30), "CAFFEINE CUT-OFF")], null, at(18, 16, 45), END))).toEqual(["Last caffeine@1:30"]);
  });

  it("on a day TODAY holds as off (a swap or leave), the standing schedule's shift, sleep and caffeine rows are left out", () => {
    const points = [point("WINDOW_OPENS", iso(18, 17), "WINDOW OPENS"), point("CAFFEINE", iso(19, 1, 30), "CAFFEINE CUT-OFF")];
    expect(rows(buildTonightNext(points, plan(), at(18, 16, 45), END, { date: "2026-11-18", work: false }))).toEqual(["Eating window opens@17:00"]);
    expect(rows(buildTonightNext(points, plan(), at(18, 16, 45), END, { date: "2026-11-18", work: true }))).toEqual([
      "Eating window opens@17:00", "Shift starts@18:00", "Last caffeine@1:30", "Shift ends@6:00", "Sleep@7:30 locked",
    ]);
  });

  it("a plan for another lived day gives no shift or sleep rows, and keeps a caffeine cut-off that falls tonight", () => {
    const points = [point("CAFFEINE", iso(19, 9), "CAFFEINE CUT-OFF")];
    expect(rows(buildTonightNext(points, plan(), at(18, 16, 45), END, { date: "2026-11-17", work: false }))).toEqual(["Last caffeine@9:00"]);
  });

  it("a planned workout keeps its own name, apostrophes included", () => {
    expect(rows(buildTonightNext([point("WORKOUT", iso(19, 6, 30), "MAX'S LEGS")], null, at(18, 16, 45), END))).toEqual(["Max's Legs@6:30"]);
  });

  it("with tonight's plan, its own caffeine cut-off is the row, not the day line's read for now", () => {
    // Read for now, the day line can carry a different cut-off (the rhythm moved overnight); the plan's wins.
    const points = [point("CAFFEINE", iso(19, 0), "CAFFEINE CUT-OFF")];
    expect(rows(buildTonightNext(points, plan(), at(18, 16, 45), END, { date: "2026-11-18", work: true }))).toEqual([
      "Shift starts@18:00", "Last caffeine@1:30", "Shift ends@6:00", "Sleep@7:30 locked",
    ]);
  });

  it("his own work marks win: a started shift has no starts row, an ended one no ends row", () => {
    expect(rows(buildTonightNext([], plan(), at(18, 17, 50), END, { date: "2026-11-18", work: true, workStarted: true }))).toEqual([
      "Last caffeine@1:30", "Shift ends@6:00", "Sleep@7:30 locked",
    ]);
    expect(rows(buildTonightNext([], plan(), at(19, 5), END, { date: "2026-11-18", work: true, workStarted: true, workEnded: true }))).toEqual([
      "Sleep@7:30 locked",
    ]);
  });
});

