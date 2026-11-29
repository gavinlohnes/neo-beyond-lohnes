import { WORKOUT_IMPORT_FORMAT, type GarminWorkout } from "../../src/domain/health/workoutImport";

const source = "com.garmin.android.apps.connectmobile";
export function garminRun(id: string, from: string, to: string, distanceMeters: number | null): GarminWorkout {
  return {
    id, dataOriginPackage: source, lastModifiedTime: to, exerciseType: 56, kind: "RUN", title: null,
    startTime: from, endTime: to, startZoneOffsetSeconds: null, endZoneOffsetSeconds: null,
    distanceMeters, averageSpeedMetersPerSecond: null, heartRateAvgBpm: 137, heartRateMaxBpm: 161,
    elevationGainedMeters: null, activeCaloriesKcal: 275,
  };
}

export function garminWorkoutSnapshot(workouts: GarminWorkout[], now = Date.now()) {
  return {
    format: WORKOUT_IMPORT_FORMAT, schemaVersion: 1, producer: { name: "BEYOND Health Bridge", version: "0.15.0" },
    source, exportedAt: new Date(now).toISOString(),
    window: { startTime: new Date(now - 90 * 86400000).toISOString(), endTime: new Date(now).toISOString() },
    workouts,
  };
}
