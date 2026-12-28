import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { endDay, startDay } from "../../src/application/commands";
import { completeWorkout, logSet, startWorkout } from "../../src/application/trainCommands";
import { getProgressionSuggestion } from "../../src/application/trainQueries";
import { describeProgressionRule, getProgressionRule, PROGRESSION_RULE_KEY, progressionRuleFor, setProgressionRule } from "../../src/application/progressionRule";
import { applySettingsBlock, readTravellingSettings } from "../../src/persistence/settingsTransfer";
import { comparableLiftSessions } from "../../src/engine/strengthGuardrail";
import { WORKOUT_TEMPLATES } from "../../src/domain/workout/types";
import type { WorkoutSession } from "../../src/domain/common/types";
import type { PerformedSet } from "../../src/domain/workout/types";

/**
 * GRAYSON-PROGRESSION-RULE-001 through the real TRAIN commands: his rule is read inside getProgressionSuggestion
 * (so TRAIN, TODAY's coach cards and the advisory agree), keyed by the library id, kept in backups, and used by the
 * strength guardrail too. Synthetic data only.
 */
const LP = WORKOUT_TEMPLATES.A!.exercises.find((e) => e.exerciseId === "leg-press")!;
const at = (d: number, h: number, min = 0) => new Date(2026, 8, d, h, min, 0, 0);

beforeEach(async () => {
  await db.open();
  await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
  localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
});
afterEach(() => { vi.useRealTimers(); db.close(); });

async function legPress(day: number, weight: number, reps: number) {
  vi.setSystemTime(at(day, 7));
  const d = await startDay();
  const s = await startWorkout(d.id, "A", "STANDARD");
  for (let n = 1; n <= LP.sets; n++) {
    vi.setSystemTime(at(day, 7, n));
    await logSet(d.id, s.id, "leg-press", n, weight, reps);
  }
  vi.setSystemTime(at(day, 7, 40));
  await completeWorkout(d.id, s.id, "STANDARD", "COMPLETED", 45);
  await endDay(d.id);
}

describe("GRAYSON-PROGRESSION-RULE-001", () => {
  it("with no rule saved TRAIN advises exactly as before", async () => {
    await legPress(1, 200, LP.repRangeHigh);
    expect(getProgressionRule("leg-press")).toBeNull();
    expect(await getProgressionSuggestion("A", "STANDARD", "leg-press", at(3, 7))).toMatchObject({ recommendation: "INCREASE", suggestedNextWeight: 200 + LP.incrementLbs });
  });

  it("his step and 'two in a row' change the suggestion; the older session comes from the same list", async () => {
    await legPress(1, 200, LP.repRangeLow);       // in range, not at the top
    await legPress(4, 200, LP.repRangeHigh);      // at the top
    setProgressionRule("leg-press", { stepLbs: 2.5, sessionsAtTop: 2 });
    const wait = await getProgressionSuggestion("A", "STANDARD", "leg-press", at(6, 7));
    expect(wait.recommendation).toBe("HOLD");
    expect(wait.reason).toMatch(/One more session at the top, then up 2\.5lb\. \(your rule for Leg Press\)$/);
    await legPress(7, 200, LP.repRangeHigh);      // two in a row at 200
    expect(await getProgressionSuggestion("A", "STANDARD", "leg-press", at(9, 7))).toMatchObject({ recommendation: "INCREASE", suggestedNextWeight: 202.5 });
  });

  it("'two in a row' skips an older workout of the same routine that didn't do this lift", async () => {
    await legPress(1, 200, LP.repRangeHigh);
    vi.setSystemTime(at(3, 7));
    const d = await startDay();
    const s = await startWorkout(d.id, "A", "STANDARD");
    await logSet(d.id, s.id, "machine-chest-press", 1, 100, 10);
    vi.setSystemTime(at(3, 7, 40));
    await completeWorkout(d.id, s.id, "STANDARD", "COMPLETED", 45);
    await endDay(d.id);
    await legPress(5, 200, LP.repRangeHigh);
    setProgressionRule("leg-press", { sessionsAtTop: 2 });
    expect(await getProgressionSuggestion("A", "STANDARD", "leg-press", at(7, 7))).toMatchObject({ recommendation: "INCREASE", ownRule: { twoInARow: true } });
  });

  it("one rule per lift: a template id and its library id share it; reset puts it back on the default", () => {
    setProgressionRule("leg-press", { stepLbs: 5 });
    expect(getProgressionRule("lib-leg-press")).toEqual({ stepLbs: 5 });
    expect(progressionRuleFor("leg-press")).toEqual({ stepLbs: 5 });
    setProgressionRule("leg-press", null);
    expect(getProgressionRule("leg-press")).toBeNull();
    expect(JSON.parse(localStorage.getItem(PROGRESSION_RULE_KEY)!)).toEqual({});
  });

  it("refuses a step outside 0.5 to 50 lb in half pounds; a bad stored entry reads as none", () => {
    expect(() => setProgressionRule("leg-press", { stepLbs: 0.3 })).toThrow(/PROGRESSION_STEP_INVALID/);
    expect(() => setProgressionRule("leg-press", { stepLbs: 51 })).toThrow(/PROGRESSION_STEP_INVALID/);
    localStorage.setItem(PROGRESSION_RULE_KEY, JSON.stringify({ "lib-leg-press": { stepLbs: "big", sessionsAtTop: 3 } }));
    expect(getProgressionRule("leg-press")).toBeNull();
    localStorage.setItem(PROGRESSION_RULE_KEY, "not json");
    expect(getProgressionRule("leg-press")).toBeNull();
  });

  it("reads in words", () => {
    expect(describeProgressionRule(null, 10, 8, 12)).toBe("Up 10 lb after one session at the top of 8-12");
    expect(describeProgressionRule({ stepLbs: 2.5, sessionsAtTop: 2 }, 10, 8, 12)).toBe("Up 2.5 lb after two sessions in a row at the top of 8-12");
  });

  it("travels in the backup's settings and comes back", () => {
    setProgressionRule("leg-press", { stepLbs: 5, sessionsAtTop: 2 });
    const block = readTravellingSettings();
    localStorage.clear();
    expect(getProgressionRule("leg-press")).toBeNull();
    applySettingsBlock(block);
    expect(getProgressionRule("leg-press")).toEqual({ stepLbs: 5, sessionsAtTop: 2 });
  });

  it("the strength guardrail uses the same rule: his waiting HOLD is never a deload it leaves out", () => {
    const rx = { ...LP };
    const DAY = 86_400_000;
    const t0 = new Date(2026, 8, 1, 8).getTime();
    const session = (i: number): WorkoutSession => ({ id: `w${i}`, beyondDayId: "d", templateId: "A", sessionType: "STANDARD", status: "COMPLETED",
      startedAt: new Date(t0 + i * 3 * DAY).toISOString(), endedAt: new Date(t0 + i * 3 * DAY + 3_600_000).toISOString() } as WorkoutSession);
    const sessions = [0, 1, 2, 3, 4, 5].map(session);
    // The top once, four sessions in range, then the top again: a tie, not a record, so the lift is in a steady stall.
    const reps = [LP.repRangeHigh, 10, 10, 10, 10, LP.repRangeHigh];
    const sets: PerformedSet[] = sessions.flatMap((s, i) => Array.from({ length: LP.sets }, (_, n) => ({
      id: `${s.id}-${n}`, beyondDayId: "d", sessionId: s.id, exerciseId: "leg-press", setNumber: n + 1, weight: 200, reps: reps[i]!, skipped: false,
      recordedAt: new Date(Date.parse(s.startedAt) + (n + 1) * 60_000).toISOString(),
    })));
    const next = session(6);
    const row = { t: Date.parse(next.endedAt!), topWeight: 200, record: false, session: next, estimatedMax: 0 } as never;
    // Today's rule: INCREASE after the session at the top, so the next session counts.
    expect(comparableLiftSessions(rx, [row], [...sessions, next], sets, new Set())).toHaveLength(1);
    // A plain HOLD in this stall would be a DELOAD the guardrail leaves out (in range last time):
    const inRange = sets.map((x) => (x.sessionId === "w5" ? { ...x, reps: 10 } : x));
    expect(comparableLiftSessions(rx, [row], [...sessions, next], inRange, new Set())).toHaveLength(0);
    // His "two in a row": a waiting HOLD, never a DELOAD, so it still counts.
    expect(comparableLiftSessions(rx, [row], [...sessions, next], sets, new Set(), { sessionsAtTop: 2 })).toHaveLength(1);
  });
});
