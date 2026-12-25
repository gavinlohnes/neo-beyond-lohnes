import { describe, expect, it } from "vitest";
import { evaluateProgression } from "../../src/engine/progression";
import { describeProgressionAdvisory } from "../../src/ui/screens/train/trainCopy";
import type { ExercisePrescription, PerformedSet } from "../../src/domain/workout/types";

/** GRAYSON-PROGRESSION-RULE-001: TRAIN's ⋯ sheet line says when his rule shaped the advice; without one it's unchanged. */
const LP: ExercisePrescription = { exerciseId: "leg-press", name: "Leg Press", sets: 3, repRangeLow: 8, repRangeHigh: 12, incrementLbs: 10 };
const sets = (w: number, r: number): PerformedSet[] => [0, 1, 2].map((i) => ({
  id: `s${i}`, beyondDayId: "d", sessionId: "x", exerciseId: "leg-press", setNumber: i + 1, weight: w, reps: r, skipped: false,
  recordedAt: new Date(2026, 10, 14, 7, i).toISOString(),
}));
const line = (...args: Parameters<typeof evaluateProgression>) => describeProgressionAdvisory(evaluateProgression(...args));

describe("the sheet's line under his rule", () => {
  it("waiting for the second session says so, with his step", () => {
    expect(line(LP, sets(200, 12), { rule: { sessionsAtTop: 2, stepLbs: 5 }, priorSessionSets: sets(200, 10) }))
      .toBe("Every set hit the top at 200lb. One more session at the top, then up 5lb (your rule).");
  });
  it("two in a row, then up, names both", () => {
    expect(line(LP, sets(200, 12), { rule: { sessionsAtTop: 2 }, priorSessionSets: sets(200, 12) }))
      .toBe("Two sessions in a row at the top of the rep range — suggests increasing to 210lb (your rule).");
  });
  it("his step alone marks INCREASE and REDUCE", () => {
    expect(line(LP, sets(200, 12), { rule: { stepLbs: 2.5 } })).toBe("Last time hit the top of the rep range — suggests increasing to 202.5lb (your rule).");
    expect(line(LP, sets(200, 6), { rule: { stepLbs: 2.5 } })).toBe("Last time was below the rep-range minimum — suggests reducing to 197.5lb (your rule).");
  });
  it("without a rule every line is today's", () => {
    expect(line(LP, sets(200, 12))).toBe("Last time hit the top of the rep range — suggests increasing to 210lb.");
    expect(line(LP, sets(200, 6))).toBe("Last time was below the rep-range minimum — suggests reducing to 190lb.");
    expect(line(LP, sets(200, 10))).toBe("Suggests holding at 200lb.");
  });
});
