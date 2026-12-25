import { describe, expect, it } from "vitest";
import { evaluateProgression, RE_ENTRY_DAYS } from "../../src/engine/progression";
import { deloadStall, type ExerciseSession } from "../../src/engine/stall";
import type { ExercisePrescription, PerformedSet } from "../../src/domain/workout/types";

/**
 * GRAYSON-PROGRESSION-RULE-001 (Gavin, 2026-12-25: "All your picks"): his own step and "two sessions in a row".
 * With no rule every result is exactly today's.
 */
const LEG_PRESS: ExercisePrescription = { exerciseId: "leg-press", name: "Leg Press", sets: 3, repRangeLow: 8, repRangeHigh: 12, incrementLbs: 10 };
const now = new Date(2026, 10, 15, 9);
const DAY = 86_400_000;
function sets(entries: [weight: number, reps: number][]): PerformedSet[] {
  return entries.map(([weight, reps], i) => ({
    id: `s${i}`, beyondDayId: "d", sessionId: "x", exerciseId: "leg-press", setNumber: i + 1, weight, reps, skipped: false,
    recordedAt: new Date(2026, 10, 14, 7, i).toISOString(),
  }));
}
const TOP = sets([[270, 12], [270, 12], [270, 12]]);
const MID = sets([[270, 10], [270, 10], [270, 10]]);
const LOW = sets([[270, 6], [270, 6], [270, 6]]);
const TOP_LIGHTER = sets([[260, 12], [260, 12], [260, 12]]);
const run = (tops: number[]): ExerciseSession[] => tops.map((topWeight, i) => ({ t: now.getTime() - (tops.length - i) * 3 * DAY, topWeight, record: false }));
const STALL = deloadStall(run([260, 270, 270, 270, 270]), now)!;

describe("no rule: exactly today's results", () => {
  it.each([["TOP", TOP], ["MID", MID], ["LOW", LOW]] as const)("%s", (_, last) => {
    for (const context of [{}, { stall: STALL }, { daysSinceLastPerformed: RE_ENTRY_DAYS + 2 }, { rule: {} }, { rule: { sessionsAtTop: 1 as const } }]) {
      const { rule: _rule, ...plain } = context as { rule?: unknown };
      expect(evaluateProgression(LEG_PRESS, last, context)).toEqual(evaluateProgression(LEG_PRESS, last, plain));
    }
  });
});

describe("his step", () => {
  it("INCREASE and REDUCE move by his step, and the WHY names his rule", () => {
    const up = evaluateProgression(LEG_PRESS, TOP, { rule: { stepLbs: 2.5 } });
    expect(up).toMatchObject({ recommendation: "INCREASE", suggestedNextWeight: 272.5 });
    expect(up.reason).toMatch(/\(your rule for Leg Press\)$/);
    expect(evaluateProgression(LEG_PRESS, LOW, { rule: { stepLbs: 5 } })).toMatchObject({ recommendation: "REDUCE", suggestedNextWeight: 265 });
  });

  it("DELOAD and RE-ENTRY round to his step", () => {
    // 90% of 270 is 243: down to 240 with the 10 lb step, 242.5 with 2.5 lb.
    expect(evaluateProgression(LEG_PRESS, MID, { stall: STALL }).suggestedNextWeight).toBe(240);
    expect(evaluateProgression(LEG_PRESS, MID, { stall: STALL, rule: { stepLbs: 2.5 } })).toMatchObject({ recommendation: "DELOAD", suggestedNextWeight: 242.5 });
    expect(evaluateProgression(LEG_PRESS, TOP, { daysSinceLastPerformed: 20, rule: { stepLbs: 2.5 } })).toMatchObject({ recommendation: "RE_ENTRY", suggestedNextWeight: 242.5 });
  });

  it("a HOLD keeps today's words: nothing of his rule to name", () => {
    expect(evaluateProgression(LEG_PRESS, MID, { rule: { stepLbs: 5 } })).toEqual(evaluateProgression(LEG_PRESS, MID));
  });
});

describe("two sessions in a row", () => {
  it("one session at the top waits; two at the same weight go up", () => {
    const wait = evaluateProgression(LEG_PRESS, TOP, { rule: { sessionsAtTop: 2 }, priorSessionSets: MID });
    expect(wait).toMatchObject({ recommendation: "HOLD", lastWeight: 270 });
    expect(wait.reason).toBe("All 3 sets reached the top at 270lb. One more session at the top, then up 10lb. (your rule for Leg Press)");
    const up = evaluateProgression(LEG_PRESS, TOP, { rule: { sessionsAtTop: 2 }, priorSessionSets: TOP });
    expect(up).toMatchObject({ recommendation: "INCREASE", suggestedNextWeight: 280 });
    expect(up.reason).toMatch(/two sessions in a row\. \(your rule for Leg Press\)$/);
  });

  it("two at the top but at different weights wait; with no older session it waits", () => {
    expect(evaluateProgression(LEG_PRESS, TOP, { rule: { sessionsAtTop: 2 }, priorSessionSets: TOP_LIGHTER }).recommendation).toBe("HOLD");
    expect(evaluateProgression(LEG_PRESS, TOP, { rule: { sessionsAtTop: 2 } }).recommendation).toBe("HOLD");
  });

  it("the waiting HOLD never becomes DELOAD, but RE-ENTRY still wins after 14 days off", () => {
    expect(evaluateProgression(LEG_PRESS, TOP, { rule: { sessionsAtTop: 2 }, priorSessionSets: MID, stall: STALL }).recommendation).toBe("HOLD");
    expect(evaluateProgression(LEG_PRESS, TOP, { rule: { sessionsAtTop: 2 }, priorSessionSets: MID, daysSinceLastPerformed: 20 }).recommendation).toBe("RE_ENTRY");
  });

  it("both together: two in a row, then up by his step", () => {
    expect(evaluateProgression(LEG_PRESS, TOP, { rule: { sessionsAtTop: 2, stepLbs: 5 }, priorSessionSets: TOP })).toMatchObject({ recommendation: "INCREASE", suggestedNextWeight: 275 });
  });

  it("timed lifts keep their own rule", () => {
    const PLANK: ExercisePrescription = { exerciseId: "plank", name: "Plank", sets: 2, repRangeLow: 0, repRangeHigh: 0, incrementLbs: 0, measure: "TIME", targetSec: 30 } as ExercisePrescription;
    const held = [0, 1].map((i) => ({ ...TOP[0]!, id: `p${i}`, exerciseId: "plank", weight: 0, reps: 0, durationSec: 30 }));
    expect(evaluateProgression(PLANK, held, { rule: { sessionsAtTop: 2, stepLbs: 5 } })).toEqual(evaluateProgression(PLANK, held));
  });
});
