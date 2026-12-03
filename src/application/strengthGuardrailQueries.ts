import type { NutritionTargets, WorkoutSession } from "../domain/common/types";
import type { PerformedSet } from "../domain/workout/types";
import { getMainLiftPrescriptions, lightWeekSessionIds } from "./trainingBlock";
import type { WeighIn } from "./bodyTrendQueries";
import { readWeightTrendPreference, smoothWeights, TREND_ALPHA } from "./weightTrend";
import { buildExerciseHistories } from "../engine/stall";
import { estimatedMax } from "../engine/strengthReview";
import { finishedLivedDays } from "../engine/livedDaySeries";
import { comparableLiftSessions, DEFAULT_STRENGTH_GUARDRAIL, strengthGuardrail, type MainLiftSession } from "../engine/strengthGuardrail";

export { DEFAULT_STRENGTH_GUARDRAIL };
export type { StrengthGuardrail } from "../engine/strengthGuardrail";

export async function getStrengthGuardrail(now: Date, history: readonly WeighIn[], targets: NutritionTargets, sessions: readonly WorkoutSession[], sets: readonly PerformedSet[]) {
  const settings = targets.plateau ?? DEFAULT_STRENGTH_GUARDRAIL;
  if (!settings.strengthGuardrailOn) return null;
  const week = finishedLivedDays(now, 0, 7);
  const from = week.from.getTime(), to = week.to.getTime();
  const points = smoothWeights(history.filter((row) => Date.parse(row.recordedAt) < to), { alpha: TREND_ALPHA[readWeightTrendPreference().windowDays] });
  const start = points.filter((row) => Date.parse(row.recordedAt) <= from).at(-1);
  const end = points.at(-1);
  if (!start || !end || Date.parse(end.recordedAt) <= from || from - Date.parse(start.recordedAt) > 7 * 86_400_000) return null;
  if (start.trendLbs - end.trendLbs <= start.trendLbs * (targets.weightChangeTargetPercentPerWeek ?? 1) / 100) return null;
  const finished = sessions.filter((row) => Date.parse(row.endedAt ?? row.startedAt) < to);
  const [prescriptions, light] = await Promise.all([
    getMainLiftPrescriptions(finished.filter((row) => row.sessionType === "STANDARD" && !row.programmeContext?.form).map((row) => row.templateId).filter(Boolean)),
    lightWeekSessionIds(),
  ]);
  const ids = new Set(prescriptions.map((row) => row.exerciseId));
  const byId = new Map(finished.map((row) => [row.id, row]));
  const lifts = new Map<string, MainLiftSession[]>();
  buildExerciseHistories(finished.map((row) => ({ sessionId: row.id, startedAt: row.startedAt })), sets.filter((row) => ids.has(row.exerciseId)), (id, session, row, counted, all) => {
    const list = lifts.get(id) ?? [];
    const top = [...counted].sort((a, b) => b.weight - a.weight || b.reps - a.reps)[0]!;
    if (top.weight > 0 && top.reps <= 30) list.push({ ...row, session: byId.get(session)!, sets: all, estimatedMax: estimatedMax(top.weight, top.reps) });
    lifts.set(id, list);
  });
  return strengthGuardrail({
    settings, pace: targets.weightChangeTargetPercentPerWeek, startWeight: start.trendLbs, endWeight: end.trendLbs,
    daysOfTrend: (Date.parse(end.recordedAt) - Date.parse(points[0]!.recordedAt)) / 86_400_000, from,
    lifts: prescriptions.map((row) => ({ name: row.name, history: comparableLiftSessions(row, lifts.get(row.exerciseId) ?? [], light) })),
  });
}
