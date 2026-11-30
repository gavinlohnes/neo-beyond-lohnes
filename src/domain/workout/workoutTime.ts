import { isTimed, targetSecOf, type ExercisePrescription } from "./types";

/** An editable routine's working time, rest between sets, and setup for each exercise. */
export function estimateWorkoutMinutes(
  exercises: readonly ExercisePrescription[],
  restSecondsFor: (exerciseId: string) => number,
): number | null {
  if (!exercises.length) return null;
  const seconds = exercises.reduce((total, exercise) => {
    const work = isTimed(exercise) ? targetSecOf(exercise) : 45;
    const rest = exercise.restSeconds ?? restSecondsFor(exercise.exerciseId);
    return total + exercise.sets * work + Math.max(0, exercise.sets - 1) * rest + 60;
  }, 0);
  return Math.max(5, Math.round(seconds / 300) * 5);
}

/** Display only. A fast entry can contain real sets without measuring a workout's length. */
export function plausibleWorkoutMinutes(
  startedAt: string,
  endedAt: string | undefined | null,
  workingSetCount: number,
): number | null {
  if (!endedAt) return null;
  const minutes = (Date.parse(endedAt) - Date.parse(startedAt)) / 60_000;
  return Number.isFinite(minutes) && minutes >= workingSetCount ? Math.round(minutes) : null;
}
