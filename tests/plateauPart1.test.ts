import { expect, it } from "vitest";
import { waterExplanation } from "../src/engine/waterExplainer";
import { comparableLiftSessions, DEFAULT_STRENGTH_GUARDRAIL, strengthGuardrail, type MainLiftSession } from "../src/engine/strengthGuardrail";
import { WORKOUT_TEMPLATES, type PerformedSet } from "../src/domain/workout/types";

it("explains only a jump over the band and uses the strongest recorded reason", () => {
  const typical = [100, 110, 120, 130].map((carbs) => ({ carbs, sodium: carbs * 10 }));
  expect(waterExplanation(3, 1, 2, { carbs: 180, sodium: 2000, sleepMinutes: 300 }, typical)).toMatch(/carbs were higher/);
  expect(waterExplanation(3, 1, 2, { sodium: 2000, sleepMinutes: 300 }, typical)).toMatch(/saltier/);
  expect(waterExplanation(3, 1, 2, { sleepMinutes: 300 }, [])).toMatch(/Short sleep/);
  expect(waterExplanation(2.1, undefined, 2, {}, [])).toMatch(/One weigh-in/);
  expect(waterExplanation(2, 1, 2, {}, [])).toBeNull();
});

const lift = (loads: number[]) => [{ name: "Bench", history: loads.map((estimatedMax, t) => ({ t, estimatedMax })) }];
const example = { settings: DEFAULT_STRENGTH_GUARDRAIL, pace: 0.8, startWeight: 200, endWeight: 196, daysOfTrend: 10, from: 2, lifts: lift([200, 190, 180]) };

it("requires fast loss and consecutive falling top sets, and proposes a bounded editable pace", () => {
  expect(strengthGuardrail(example)).toMatchObject({ fallingSessions: 2, suggestedPace: 0.55, earlyWater: true });
  expect(strengthGuardrail({ ...example, endWeight: 199 })).toBeNull();
  expect(strengthGuardrail({ ...example, lifts: lift([200, 190, 190]) })).toBeNull();
  expect(strengthGuardrail({ ...example, from: 3 })).toBeNull();
  expect(strengthGuardrail({ ...example, pace: 0.6 })).toMatchObject({ suggestedPace: 0.5 });
  expect(strengthGuardrail({ ...example, pace: undefined })).toMatchObject({ suggestedPace: 0.75 });
  expect(strengthGuardrail({ ...example, settings: { ...example.settings, strengthGuardrailOn: false } })).toBeNull();
});

const DAY = 86_400_000;
const chest = WORKOUT_TEMPLATES.A!.exercises[0]!;
function session(day: number, type = "STANDARD", form?: "HOME" | "SHORT", record = false): MainLiftSession & { sets: PerformedSet[] } {
  const id = `${day}-${type}-${form ?? ""}`;
  const at = new Date(day * DAY).toISOString();
  return {
    session: { id, templateId: "A", schemaVersion: 1, sessionType: type, startedAt: at, status: "COMPLETED", beyondDayId: "day", ...(form ? { programmeContext: { form, memberKey: "A", parentTemplateId: "A", programmeRevisionId: "revision" } } : {}) },
    t: day * DAY, topWeight: 100, record, estimatedMax: 130,
    sets: [{ id, sessionId: id, beyondDayId: "day", exerciseId: chest.exerciseId, weight: record ? 120 : 100, reps: 10, skipped: false, recordedAt: at, setNumber: 1 }],
  };
}

it("drops reduced, recovery, home, short, deload and re-entry while counting a light week", () => {
  const baseline = [session(1), session(2), session(3), session(4), session(5)];
  const deload = session(6);
  const reEntry = session(21);
  const history = [...baseline, deload, reEntry, session(22, "REDUCED"), session(23, "RECOVERY"), session(24, "STANDARD", "HOME"),
    session(25, "STANDARD", "SHORT", true), session(26)];
  const result = comparableLiftSessions(chest, history, history.map((row) => row.session), history.flatMap((row) => row.sets), new Set([history.at(-1)!.session.id]));
  expect(result.map((row) => row.session.id)).toEqual([...baseline.map((row) => row.session.id), history.at(-1)!.session.id]);
});

it("uses the last actual set time and does not infer progression for a new routine slot", () => {
  const before = session(1);
  before.sets[0]!.recordedAt = new Date(DAY + 3_600_000).toISOString();
  const current = session(15);
  const fresh = { ...session(32), session: { ...session(32).session, templateId: "B" } };
  expect(comparableLiftSessions(chest, [before, current, fresh], [before.session, current.session, fresh.session], [...before.sets, ...current.sets, ...fresh.sets], new Set()))
    .toEqual([before, current, fresh]);
});
