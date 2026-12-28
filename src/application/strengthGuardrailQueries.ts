import { roughWeekSessionIds } from "./roughWeekQueries";
import type { NutritionTargets, WorkoutSession } from "../domain/common/types";
import type { ExercisePrescription, PerformedSet } from "../domain/workout/types";
import { lightWeekSessionIds } from "./trainingBlockState";
import { resolveTemplateExercises } from "./customTemplateQueries";
import { getWorkoutPlan } from "./workoutChanges";
import type { WeighIn } from "./bodyTrendQueries";
import { readWeightTrendPreference, TREND_ALPHA } from "./weightTrend";
import { fasterThanPace, sevenDayTrendRate } from "./weeklyPace";
import { buildExerciseHistories } from "../engine/stall";
import { estimatedMax } from "../engine/strengthReview";
import { finishedLivedDays } from "../engine/livedDaySeries";
import { progressionRuleFor } from "./progressionRule";
import { trainingNumbersOf } from "./yourNumbers";
import { comparableLiftSessions, DEFAULT_STRENGTH_GUARDRAIL, isComparableLiftVariant, strengthGuardrail, type MainLiftSession } from "../engine/strengthGuardrail";

export { DEFAULT_STRENGTH_GUARDRAIL };
export type { StrengthGuardrail } from "../engine/strengthGuardrail";

/** The same first-exercise rule used in the block review, across routines actually trained. */
async function getMainLiftPrescriptions(routineIds: readonly string[]): Promise<ExercisePrescription[]> {
  const entries = await Promise.all([...new Set(routineIds)].map((id) => resolveTemplateExercises(id, "STANDARD")));
  return [...new Map(entries.flatMap((exercises) => exercises[0] ? [[exercises[0].exerciseId, exercises[0]] as const] : [])).values()];
}

/** The prescription in force in this historical workout, including a light week's planned sets. */
async function getGuardrailSessionPrescription(session: WorkoutSession, exerciseId: string): Promise<ExercisePrescription | undefined> {
  return (await getWorkoutPlan(session)).today.find((exercise) => exercise.exerciseId === exerciseId);
}

export async function getStrengthGuardrail(now: Date, history: readonly WeighIn[], targets: NutritionTargets, sessions: readonly WorkoutSession[], sets: readonly PerformedSet[]) {
  const settings = targets.plateau ?? DEFAULT_STRENGTH_GUARDRAIL;
  if (!settings.strengthGuardrailOn) return null;
  const week = finishedLivedDays(now, 0, 7);
  const to = week.to.getTime();
  // GRAYSON-BODY-DATA-001 L17a: the same 7-day rate YOU / Weight shows, from one function.
  const rate = sevenDayTrendRate(history, TREND_ALPHA[readWeightTrendPreference().windowDays], now);
  if (!rate) return null;
  const { from, points } = rate;
  const start = { trendLbs: rate.startLbs }, end = { trendLbs: rate.endLbs, recordedAt: points.at(-1)!.recordedAt };
  if (!fasterThanPace(rate, targets.weightChangeTargetPercentPerWeek ?? 1)) return null;
  const previousSessions = sessions.filter((row) => Date.parse(row.endedAt ?? row.startedAt) < to);
  // GRAYSON-COMEBACK-001 Part B (L12): a lift dipping inside a rough week he planned isn't a cut signal.
  const rough = await roughWeekSessionIds(previousSessions);
  const finished = previousSessions.filter((row) => (row.status === "COMPLETED" || row.status === "PARTIAL") && !rough.has(row.id));
  const [prescriptions, light] = await Promise.all([
    getMainLiftPrescriptions(finished.filter((row) => row.sessionType === "STANDARD" && !row.programmeContext?.form).map((row) => row.templateId).filter(Boolean)),
    lightWeekSessionIds(),
  ]);
  const ids = new Set(prescriptions.map((row) => row.exerciseId));
  const byId = new Map(finished.map((row) => [row.id, row]));
  const lifts = new Map<string, MainLiftSession[]>();
  const liftSets = sets.filter((row) => ids.has(row.exerciseId));
  buildExerciseHistories(finished.map((row) => ({ sessionId: row.id, startedAt: row.startedAt })), liftSets, (id, session, row, counted) => {
    const list = lifts.get(id) ?? [];
    const top = [...counted].sort((a, b) => b.weight - a.weight || b.reps - a.reps)[0]!;
    if (top.weight > 0 && top.reps <= 30) list.push({ ...row, session: byId.get(session)!, estimatedMax: estimatedMax(top.weight, top.reps) });
    lifts.set(id, list);
  });
  const numbers = trainingNumbersOf();
  const comparable = await Promise.all(prescriptions.map(async (lift) => {
    const exerciseSets = liftSets.filter((set) => set.exerciseId === lift.exerciseId);
    const history: MainLiftSession[] = [];
    for (const row of [...lifts.get(lift.exerciseId) ?? []].reverse()) {
      if (!isComparableLiftVariant(row.session)) continue;
      if (!history.length && row.t < from) break;
      const prescription = await getGuardrailSessionPrescription(row.session, lift.exerciseId);
      if (!prescription || comparableLiftSessions(prescription, [row], previousSessions, exerciseSets, light, progressionRuleFor(lift.exerciseId), numbers).length) history.unshift(row);
      if (history.length > settings.fallingSessions) break;
    }
    return { name: lift.name, history };
  }));
  return strengthGuardrail({
    settings, pace: targets.weightChangeTargetPercentPerWeek, startWeight: start.trendLbs, endWeight: end.trendLbs,
    daysOfTrend: (Date.parse(end.recordedAt) - Date.parse(points[0]!.recordedAt)) / 86_400_000, from,
    lifts: comparable,
  });
}
