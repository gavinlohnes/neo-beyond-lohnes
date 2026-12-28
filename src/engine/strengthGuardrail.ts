import type { NutritionTargets, WorkoutSession } from "../domain/common/types";
import { isWorkingSet, type ExercisePrescription, type PerformedSet } from "../domain/workout/types";
import { buildExerciseHistories, deloadStall, type ExerciseSession } from "./stall";
import { evaluateProgression, type ProgressionRule, type TrainingNumbers } from "./progression";

export const DEFAULT_STRENGTH_GUARDRAIL = {
  strengthGuardrailOn: true, fallingSessions: 2, slowByPoints: 0.25, minimumPacePercent: 0.5,
} satisfies NonNullable<NutritionTargets["plateau"]>;

export type MainLiftSession = ExerciseSession & { session: WorkoutSession; estimatedMax: number };

export function isComparableLiftVariant(session: WorkoutSession): boolean {
  return session.sessionType === "STANDARD" && session.programmeContext?.form !== "HOME" && session.programmeContext?.form !== "SHORT";
}

const ended = (session: WorkoutSession) => Date.parse(session.endedAt ?? session.startedAt);

export function comparableLiftSessions(
  prescription: ExercisePrescription, history: readonly MainLiftSession[], sessions: readonly WorkoutSession[],
  exerciseSets: readonly PerformedSet[], lightWeek: ReadonlySet<string>,
  /** GRAYSON-PROGRESSION-RULE-001: his rule for this lift, so the guardrail leaves out the same sessions TRAIN eased. */
  rule?: ProgressionRule,
  /** GRAYSON-YOUR-NUMBERS-001: his stall, re-entry and deload numbers, so this leaves out the same sessions TRAIN eased. */
  numbers?: Partial<TrainingNumbers> & { stallSessions?: number | undefined },
) {
  const usable = exerciseSets.filter((set) => set.setKind !== "WARMUP" && set.setKind !== "DROP");
  const bySession = new Map<string, PerformedSet[]>();
  for (const set of usable) {
    const sets = bySession.get(set.sessionId) ?? [];
    sets.push(set);
    bySession.set(set.sessionId, sets);
  }
  const ordered = [...sessions].filter((session) => session.status !== "ACTIVE").sort((a, b) => ended(a) - ended(b));
  const stallSessions = ordered.filter((session) => (session.status === "COMPLETED" || session.status === "PARTIAL") && !lightWeek.has(session.id));
  return history.filter(({ session, t }) => {
    if (!isComparableLiftVariant(session)) return false;
    const before = (row: WorkoutSession) => row.id !== session.id && ended(row) <= t;
    if (ordered.some((row) => before(row) && row.templateId === session.templateId && row.programmeContext?.form === "HOME")) return true;
    const matching = ordered.filter((row) => before(row) && row.templateId === session.templateId &&
      row.sessionType === "STANDARD" && !lightWeek.has(row.id) && bySession.has(row.id));
    const previous = matching.at(-1);
    const olderStill = matching.at(-2);
    if (!previous) return true; // The same slot has no history, so TRAIN would give NO_HISTORY.
    const prior = ordered.filter(before);
    const priorIds = new Set(prior.map((row) => row.id));
    const lastSet = exerciseSets.reduce<number | undefined>((latest, set) => {
      if (!priorIds.has(set.sessionId) || !isWorkingSet(set)) return latest;
      const at = Date.parse(set.recordedAt);
      return at <= t && (latest === undefined || at > latest) ? at : latest;
    }, undefined);
    const stallHistory = buildExerciseHistories(stallSessions.filter(before).map((row) => ({ sessionId: row.id, startedAt: row.startedAt })), usable)
      .get(prescription.exerciseId) ?? [];
    const verdict = evaluateProgression(prescription, bySession.get(previous.id)!, {
      daysSinceLastPerformed: lastSet === undefined ? undefined : Math.floor((t - lastSet) / 86_400_000),
      stall: deloadStall(stallHistory, new Date(t), numbers?.stallSessions),
      rule,
      numbers,
      priorSessionSets: rule?.sessionsAtTop === 2 && olderStill ? bySession.get(olderStill.id) : undefined,
    }).recommendation;
    return verdict !== "DELOAD" && verdict !== "RE_ENTRY";
  });
}

export interface StrengthGuardrail {
  lift: string;
  fallingSessions: number;
  lossLbs: number;
  plannedLbs: number;
  suggestedPace: number;
  currentPace: number | undefined;
  earlyWater: boolean;
}

export function strengthGuardrail({ settings, pace, startWeight, endWeight, daysOfTrend, from, lifts }: {
  settings: NonNullable<NutritionTargets["plateau"]>;
  pace: number | undefined;
  startWeight: number;
  endWeight: number;
  daysOfTrend: number;
  from: number;
  lifts: readonly { name: string; history: readonly Pick<MainLiftSession, "estimatedMax" | "t">[] }[];
}): StrengthGuardrail | null {
  if (!settings.strengthGuardrailOn) return null;
  const lossLbs = startWeight - endWeight;
  const plannedLbs = startWeight * (pace ?? 1) / 100;
  if (lossLbs <= plannedLbs) return null;
  const lift = lifts.find(({ history }) => {
    const recent = history.slice(-settings.fallingSessions - 1);
    return recent.length === settings.fallingSessions + 1 && recent.at(-1)!.t >= from &&
      recent.slice(1).every((row, index) => row.estimatedMax < recent[index]!.estimatedMax);
  });
  if (!lift) return null;
  const suggestedPace = pace === undefined ? 0.75
    : Math.min(pace, Math.max(settings.minimumPacePercent, Math.round((pace - settings.slowByPoints) * 100) / 100));
  return { lift: lift.name, fallingSessions: settings.fallingSessions, lossLbs, plannedLbs, suggestedPace, currentPace: pace, earlyWater: daysOfTrend < 14 };
}
