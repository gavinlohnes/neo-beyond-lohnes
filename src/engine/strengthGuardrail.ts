import type { NutritionTargets, WorkoutSession } from "../domain/common/types";
import type { ExercisePrescription, PerformedSet } from "../domain/workout/types";
import { deloadStall, type ExerciseSession } from "./stall";
import { evaluateProgression } from "./progression";

export const DEFAULT_STRENGTH_GUARDRAIL = {
  strengthGuardrailOn: true, fallingSessions: 2, slowByPoints: 0.25, minimumPacePercent: 0.5,
} satisfies NonNullable<NutritionTargets["plateau"]>;

export type MainLiftSession = ExerciseSession & { session: WorkoutSession; sets: PerformedSet[]; estimatedMax: number };

export function comparableLiftSessions(prescription: ExercisePrescription, history: readonly MainLiftSession[], lightWeek: ReadonlySet<string>) {
  return history.filter(({ session, t }, index) => {
    if (session.sessionType !== "STANDARD" || session.programmeContext?.form === "HOME" || session.programmeContext?.form === "SHORT") return false;
    const prior = history.slice(0, index).filter((row) => !lightWeek.has(row.session.id));
    const previous = history[index - 1];
    const sameSlot = prior.filter((row) => row.session.templateId === session.templateId && row.session.sessionType === "STANDARD").at(-1);
    const verdict = evaluateProgression(prescription, sameSlot?.sets ?? previous?.sets ?? [], {
      daysSinceLastPerformed: previous ? Math.floor((t - previous.t) / 86_400_000) : undefined,
      stall: deloadStall(prior, new Date(t)),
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
