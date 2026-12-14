import { describe, expect, it } from "vitest";
import {
  DEFAULT_PLATEAU, firstFix, fixLine, hoursAndMinutes, plateauFact, plateauSettings, stallLine, stallState, weekVerdict,
  type FixInput, type PlateauSettings, type PlateauWeekInput, type StallState,
} from "../src/engine/plateau";
import { DEFAULT_STRENGTH_GUARDRAIL } from "../src/engine/strengthGuardrail";

/** GRAYSON-PLATEAU-001 L6b (Part 2): the stall rule and the one fix a week. Pure; synthetic numbers only. */
const settings = plateauSettings(undefined);
// 200 lb at 0.75%: a 1.5 lb target, so under means less than 0.75 lb.
const week = (lossLbs: number, extra: Partial<PlateauWeekInput> = {}): PlateauWeekInput => ({ trend: { startLbs: 200, endLbs: 200 - lossLbs }, workNights: 0, loggingOk: true, ...extra });
const stall = (weeks = [0.2, 0.3, 0.1]) => stallState(weeks.map((loss) => week(loss)), 0.75, undefined, settings);
const FORBIDDEN = /deficit|missed|failed|behind|streak|back on track|!/i;

function fixInput(over: Partial<FixInput> = {}): FixInput {
  return {
    state: stall(), settings, guardrail: false, paceWanted: false, loggingOk: true, excludedWeighIns: 0,
    protein: { avgGrams: 175, targetGrams: 180 }, proposal: { applies: true, cuts: true },
    resting: { week: [], before: [] }, steps: { recent: [], before: [] }, sleepMinutes: [], ...over,
  };
}
const usualResting = Array.from({ length: 28 }, (_, i) => 55 + (i % 5)); // usual 55 to 59 or so
const highWeek = [63, 64, 62, 63];

describe("settings", () => {
  it("a row or backup from before L6b reads as the defaults, and L6a's values carry through", () => {
    expect(plateauSettings(undefined)).toEqual({ ...DEFAULT_STRENGTH_GUARDRAIL, ...DEFAULT_PLATEAU });
    const l6a = { strengthGuardrailOn: false, fallingSessions: 3, slowByPoints: 0.3, minimumPacePercent: 0.65 };
    expect(plateauSettings(l6a)).toMatchObject({ ...l6a, stallWeeks: 3, underShare: 0.5, fixOrder: "CALORIES_FIRST" });
    expect(plateauSettings({ ...l6a, stallWeeks: 4, stepCapKcal: undefined })).toMatchObject({ stallWeeks: 4, stepCapKcal: 150 });
  });
});

describe("6. the stall rule", () => {
  it("compares each week's trend change with half of pace × trend weight", () => {
    expect(weekVerdict(week(0.8), 0.75, undefined, settings)).toEqual({ lossLbs: expect.closeTo(0.8, 5), targetLbs: 1.5, under: false });
    expect(weekVerdict(week(0.7), 0.75, undefined, settings)?.under).toBe(true);
    expect(weekVerdict(week(0.7), 0.75, undefined, { ...settings, underShare: 0.25 })?.under).toBe(false);
    expect(weekVerdict({ trend: null, workNights: 0, loggingOk: true }, 0.75, undefined, settings)).toBeNull();
  });

  it("the shift allowance lowers only the target change: 3% of maintenance per work night", () => {
    // 4 nights × 3% × 2,500 kcal = 300 kcal ≈ 0.086 lb off the 1.5 lb target.
    const v = weekVerdict(week(0.72, { workNights: 4 }), 0.75, 2500, settings)!;
    expect(v.targetLbs).toBeCloseTo(1.5 - 300 / 3500, 5);
    expect(v.under).toBe(false); // 0.72 ≥ half of 1.414
    expect(weekVerdict(week(0.72, { workNights: 4 }), 0.75, 2500, { ...settings, shiftAllowancePercent: 0 })!.under).toBe(true);
    expect(weekVerdict(week(0.72, { workNights: 4 }), 0.75, undefined, settings)!.targetLbs).toBe(1.5);
  });

  it("1 week under is likely water, 2 is watching, 3 in a row is a stall", () => {
    expect(stall([1.2, 0.1, 0.1]).kind).toBe("ON_PACE");
    expect(stall([0.1, 1.2, 0.1]).kind).toBe("WATER");
    expect(stall([0.1, 0.2, 1.2])).toMatchObject({ kind: "WATCHING", weeksUnder: 2, weeksLeft: 1 });
    expect(stall()).toMatchObject({ kind: "STALL", weeksUnder: 3 });
    expect(stallState([week(0.1), week(0.1)], 0.75, undefined, { ...settings, stallWeeks: 2 }).kind).toBe("STALL");
    expect(stallState([week(0.1), week(0.1), week(0.1)], 0.75, undefined, { ...settings, stallWeeks: 5 })).toMatchObject({ kind: "WATCHING", weeksLeft: 2 });
  });

  it("a week before this one with failing logging ends the run; this week's own logging opens the data fix instead", () => {
    expect(stallState([week(0.1), week(0.1, { loggingOk: false }), week(0.1)], 0.75, undefined, settings).kind).toBe("WATER");
    // COMEBACK-001 section 8: a rough week ends the run, and a rough newest week says so rather than counting.
    expect(stallState([week(0.1), week(0.1), week(0.1, { rough: true })], 0.75, undefined, settings)).toMatchObject({ kind: "WATCHING", weeksUnder: 2 });
    const rough = stallState([week(0.1, { rough: true }), week(0.1), week(0.1)], 0.75, undefined, settings);
    expect(rough.kind).toBe("ROUGH");
    expect(stallLine(rough, settings)).toBe("A rough week, so it doesn't count toward a stall.");
    expect(stallState([week(0.1, { loggingOk: false }), week(0.1), week(0.1)], 0.75, undefined, settings).kind).toBe("STALL");
    expect(stallState([week(0.1), { trend: null, workNights: 0, loggingOk: true }, week(0.1)], 0.75, undefined, settings).kind).toBe("WATER");
  });

  it("waits without a pace or a trend", () => {
    expect(stallState([week(0.1)], undefined, undefined, settings).kind).toBe("NO_PACE");
    expect(stallState([{ trend: null, workNights: 0, loggingOk: true }], 0.75, undefined, settings).kind).toBe("WAITING");
    expect(stallState([], 0.75, undefined, settings).kind).toBe("WAITING");
  });
});

describe("7. one fix a week, in a fixed order", () => {
  it("no stall: no fix, and the proposal shows as today", () => {
    for (const state of [stall([1, 1, 1]), stall([0.1, 1, 1]), stall([0.1, 0.1, 1])]) {
      expect(firstFix(fixInput({ state, loggingOk: false, protein: { avgGrams: 100, targetGrams: 180 } }))).toEqual({ kind: "NONE" });
    }
  });

  it("the strength guardrail comes first, any week", () => {
    expect(firstFix(fixInput({ guardrail: true, state: stall([1, 1, 1]) }))).toEqual({ kind: "GUARDRAIL" });
    expect(firstFix(fixInput({ guardrail: true, loggingOk: false }))).toEqual({ kind: "GUARDRAIL" });
  });

  it("no pace: the first fix is setting one, at 0.75% unless changed", () => {
    expect(firstFix(fixInput({ state: { kind: "NO_PACE" }, paceWanted: true }))).toEqual({ kind: "SET_PACE", pacePercent: 0.75 });
    expect(firstFix(fixInput({ state: { kind: "NO_PACE" }, paceWanted: true, settings: { ...settings, startPacePercent: 1 } }))).toEqual({ kind: "SET_PACE", pacePercent: 1 });
    expect(firstFix(fixInput({ state: { kind: "NO_PACE" }, paceWanted: false }))).toEqual({ kind: "NONE" });
    // Never a suggestion outside his slowest and fastest pace.
    expect(firstFix(fixInput({ state: { kind: "NO_PACE" }, paceWanted: true, settings: { ...settings, startPacePercent: 1, maximumPacePercent: 0.75 } }))).toEqual({ kind: "SET_PACE", pacePercent: 0.75 });
    expect(firstFix(fixInput({ state: { kind: "NO_PACE" }, paceWanted: true, settings: { ...settings, startPacePercent: 0.5, minimumPacePercent: 0.75 } }))).toEqual({ kind: "SET_PACE", pacePercent: 0.75 });
  });

  it("1 data: short logging or more than one weigh-in marked doesn't count", () => {
    expect(firstFix(fixInput({ loggingOk: false }))).toMatchObject({ kind: "DATA", shortLogging: true });
    expect(firstFix(fixInput({ excludedWeighIns: 2 }))).toMatchObject({ kind: "DATA", shortLogging: false, excludedWeighIns: 2 });
    expect(firstFix(fixInput({ excludedWeighIns: 1 })).kind).toBe("CALORIES");
  });

  it("2b protein under 90% of target comes before a cut", () => {
    expect(firstFix(fixInput({ protein: { avgGrams: 152, targetGrams: 180 } }))).toEqual({ kind: "PROTEIN", avgGrams: 152, targetGrams: 180 });
    expect(firstFix(fixInput({ protein: { avgGrams: 162, targetGrams: 180 } })).kind).toBe("CALORIES");
    expect(firstFix(fixInput({ protein: { avgGrams: 162, targetGrams: 180 }, settings: { ...settings, proteinFirstPercent: 95 } })).kind).toBe("PROTEIN");
    expect(firstFix(fixInput({ protein: {} })).kind).toBe("CALORIES");
  });

  it("2c a high resting heart rate holds a cut, and only a cut", () => {
    const resting = { week: highWeek, before: usualResting };
    expect(firstFix(fixInput({ resting }))).toMatchObject({ kind: "RECOVERY", medianBpm: 63 });
    // Never when the proposal wouldn't lower calories, never with no stall, never when turned off.
    expect(firstFix(fixInput({ resting, proposal: { applies: true, cuts: false } })).kind).toBe("CALORIES");
    expect(firstFix(fixInput({ resting, state: stall([0.1, 0.1, 1]) })).kind).toBe("NONE");
    expect(firstFix(fixInput({ resting, settings: { ...settings, restingHoldOn: false } })).kind).toBe("CALORIES");
    // A usual or low week, too few measured days, or a short baseline changes nothing.
    expect(firstFix(fixInput({ resting: { week: [56, 57, 55, 58], before: usualResting } })).kind).toBe("CALORIES");
    expect(firstFix(fixInput({ resting: { week: [50, 49, 51, 50], before: usualResting } })).kind).toBe("CALORIES");
    expect(firstFix(fixInput({ resting: { week: [63, 64, 62], before: usualResting } })).kind).toBe("CALORIES");
    expect(firstFix(fixInput({ resting: { week: highWeek, before: usualResting.slice(0, 13) } })).kind).toBe("CALORIES");
    // When it holds the cut, steps and sleep still don't show.
    expect(firstFix(fixInput({ resting, steps: { recent: Array(14).fill(6000), before: Array(28).fill(9000) }, sleepMinutes: Array(14).fill(300) })).kind).toBe("RECOVERY");
  });

  it("3 steps and 4 sleep show only when the calorie fix doesn't apply", () => {
    const steps = { recent: Array(14).fill(6900), before: Array(28).fill(8400) };
    const sleepMinutes = Array(14).fill(340);
    expect(firstFix(fixInput({ steps, sleepMinutes })).kind).toBe("CALORIES");
    expect(firstFix(fixInput({ steps, sleepMinutes, proposal: { applies: false, cuts: false } }))).toEqual({ kind: "STEPS", dropPercent: 18, usualSteps: 8400 });
    expect(firstFix(fixInput({ sleepMinutes, proposal: { applies: false, cuts: false } }))).toEqual({ kind: "SLEEP", avgMinutes: 340 });
    // Too few days on either side, or a drop under 15%, is no steps fix.
    expect(firstFix(fixInput({ steps: { recent: Array(9).fill(6900), before: Array(28).fill(8400) }, proposal: { applies: false, cuts: false } })).kind).toBe("NONE");
    expect(firstFix(fixInput({ steps: { recent: Array(14).fill(7400), before: Array(28).fill(8400) }, proposal: { applies: false, cuts: false } })).kind).toBe("NONE");
    expect(firstFix(fixInput({ sleepMinutes: Array(6).fill(300), proposal: { applies: false, cuts: false } })).kind).toBe("NONE");
    expect(firstFix(fixInput({ sleepMinutes: Array(14).fill(400), proposal: { applies: false, cuts: false } })).kind).toBe("NONE");
  });

  it("Sleep and steps first puts them ahead of the calorie group", () => {
    const sleepFirst: PlateauSettings = { ...settings, fixOrder: "SLEEP_STEPS_FIRST" };
    const steps = { recent: Array(14).fill(6900), before: Array(28).fill(8400) };
    expect(firstFix(fixInput({ settings: sleepFirst, steps, protein: { avgGrams: 100, targetGrams: 180 } })).kind).toBe("STEPS");
    expect(firstFix(fixInput({ settings: sleepFirst, sleepMinutes: Array(14).fill(340) })).kind).toBe("SLEEP");
    expect(firstFix(fixInput({ settings: sleepFirst, protein: { avgGrams: 100, targetGrams: 180 } })).kind).toBe("PROTEIN");
    expect(firstFix(fixInput({ settings: sleepFirst, loggingOk: false, steps })).kind).toBe("DATA");
  });
});

describe("words", () => {
  it("uses his own numbers, calm words, and names no cause for resting heart rate", () => {
    const states: StallState[] = [stall([1, 1, 1]), stall([0.1, 1, 1]), stall([0.1, 0.1, 1]), stall()];
    expect(states.map((s) => stallLine(s, settings))).toEqual([
      "On pace. Nothing to change.", "Likely water, holding steady.", "Watching it. One more week tells.", "Three weeks in a row under half your pace.",
    ]);
    expect(fixLine({ kind: "PROTEIN", avgGrams: 152, targetGrams: 180 })).toBe("Protein averaged 152 g of your 180 g. Getting that up comes before eating less.");
    expect(fixLine({ kind: "RECOVERY", medianBpm: 63, low: 55, high: 59 })).toBe("Your resting heart rate averaged 63 this week, above your usual 55 to 59. Rest and sleep come before eating less, so calories stay where they are this week.");
    expect(fixLine({ kind: "STEPS", dropPercent: 18, usualSteps: 8400 })).toBe("Your steps are down about 18% from your usual. Getting back to about 8,400 a day comes before eating less.");
    expect(fixLine({ kind: "SLEEP", avgMinutes: 340 })).toBe("Your sleep averaged 5 h 40 m. Short sleep slows fat loss and raises hunger, so protecting sleep after your 06:00 finish comes first.");
    expect(fixLine({ kind: "DATA", shortLogging: true, excludedWeighIns: 0 })).toBe("Before changing anything, fill in the short days so the numbers are right.");
    expect(fixLine({ kind: "DATA", shortLogging: false, excludedWeighIns: 2 })).toBe("Two weigh-ins this week don't count, so before changing anything, a few more weigh-ins will make the trend right.");
    expect(fixLine({ kind: "SET_PACE", pacePercent: 0.75 })).toBe("Set your pace. Delta suggests 0.75% of your body weight a week.");
    expect(hoursAndMinutes(365)).toBe("6 h 05 m");
    const all = [...states.map((s) => stallLine(s, settings)), ...(["DATA", "CALORIES"] as const).map((kind) => fixLine(kind === "DATA" ? { kind, shortLogging: true, excludedWeighIns: 0 } : { kind }))];
    for (const line of all) expect(line).not.toMatch(FORBIDDEN);
  });

  it("Delta's fact line carries the same state and fix, and its limits", () => {
    const fact = plateauFact(stall(), { kind: "RECOVERY", medianBpm: 63, low: 55, high: 59 }, settings);
    expect(fact).toContain("Three weeks in a row under half your pace.");
    expect(fact).toContain("Your resting heart rate averaged 63 this week");
    expect(fact).toContain("never suggest a different fix, a bigger cut, a fast or a maintenance week");
    expect(fact).toContain("Name no cause for the resting heart rate");
    expect(plateauFact(stall([1, 1, 1]), { kind: "NONE" }, settings)).not.toContain("Name no cause");
    expect(plateauFact({ kind: "NO_PACE" }, { kind: "GUARDRAIL" }, settings)).toContain("strength guardrail");
  });
});
