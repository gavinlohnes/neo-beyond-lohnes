import { useEffect, useState } from "react";
import { getGarminTraining } from "../../../application/garminTrainingQueries";
import type { ExternalWorkout } from "../../../domain/health/workoutImport";

/**
 * GRAYSON-TRAIN-LAYOUT-001: on the end card, Garmin's numbers for this workout in one line, marked GARMIN, only when
 * X5 has already matched a Garmin workout to it. When it hasn't arrived yet, nothing (no placeholder); it shows on
 * the workout in History once it does. Read only; Garmin calories stay descriptive, as X5 records them.
 */
export function TrainEndGarmin({ sessionId }: { sessionId: string }) {
  const [workout, setWorkout] = useState<ExternalWorkout | null>(null);
  useEffect(() => {
    let live = true;
    void getGarminTraining().then(({ workouts, matches }) => {
      if (live) setWorkout(workouts.find((w) => matches.get(w.id) === sessionId) ?? null);
    }).catch(() => {});
    return () => { live = false; };
  }, [sessionId]);
  if (!workout) return null;
  const parts = [
    workout.heartRateAvgBpm !== null ? `${workout.heartRateAvgBpm} bpm average` : null,
    workout.activeCaloriesKcal !== null ? `${workout.activeCaloriesKcal} kcal` : null,
  ].filter(Boolean);
  if (!parts.length) return null;
  return <p className="meta train-end__garmin" data-garmin-matched><span className="train-end__source">GARMIN</span> {parts.join(" · ")}</p>;
}
