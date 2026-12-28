import { z } from "zod";

export const WORKOUT_IMPORT_FORMAT = "BEYOND_HEALTH_CONNECT_WORKOUTS";
export const GARMIN_WORKOUT_KINDS = ["RUN", "WALK", "STRENGTH", "OTHER"] as const;
const garmin = z.literal("com.garmin.android.apps.connectmobile");
const instant = z.string().regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/)
  .refine((value) => Number.isFinite(Date.parse(value)));
const offset = z.number().int().min(-64800).max(64800).nullable();

const workout = z.object({
  id: z.string().min(1).max(200),
  dataOriginPackage: garmin,
  lastModifiedTime: instant,
  exerciseType: z.number().int().nonnegative(),
  kind: z.enum(GARMIN_WORKOUT_KINDS),
  title: z.string().max(500).nullable(),
  startTime: instant,
  endTime: instant,
  startZoneOffsetSeconds: offset,
  endZoneOffsetSeconds: offset,
  distanceMeters: z.number().finite().positive().max(1_000_000).nullable(),
  averageSpeedMetersPerSecond: z.number().finite().positive().max(30).nullable(),
  heartRateAvgBpm: z.number().int().min(20).max(300).nullable(),
  heartRateMaxBpm: z.number().int().min(20).max(300).nullable(),
  elevationGainedMeters: z.number().finite().min(0).max(20_000).nullable(),
  activeCaloriesKcal: z.number().int().nonnegative().nullable(),
});
export type GarminWorkout = z.infer<typeof workout>;
export type GarminWorkoutKind = GarminWorkout["kind"];

const snapshot = z.object({
  format: z.literal(WORKOUT_IMPORT_FORMAT),
  schemaVersion: z.literal(1),
  producer: z.object({ name: z.literal("BEYOND Health Bridge"), version: z.string().min(1).max(80) }),
  source: garmin,
  exportedAt: instant,
  window: z.object({ startTime: instant, endTime: instant }),
  workouts: z.array(workout).max(2000),
});

export function parseWorkoutSnapshot(input: unknown) {
  const data = snapshot.parse(input);
  const start = Date.parse(data.window.startTime);
  const end = Date.parse(data.window.endTime);
  const ids = new Set<string>();
  if (start >= end || end > Date.parse(data.exportedAt) || end - start > 366 * 86400000) {
    throw new Error("The Garmin workout export has an invalid time window.");
  }
  for (const row of data.workouts) {
    const from = Date.parse(row.startTime);
    const to = Date.parse(row.endTime);
    if (ids.has(row.id) || from < start || to > end || from >= to) {
      throw new Error("The Garmin workout export contains a duplicate or invalid session.");
    }
    ids.add(row.id);
  }
  return data;
}

export interface ExternalWorkout extends GarminWorkout {
  exportedAt: string;
  edit?: { kind?: GarminWorkoutKind; hidden?: boolean; removed?: boolean; unlinked?: boolean };
  counted?: boolean;
}

export interface WorkoutInterval { id: string; startedAt: string; endedAt?: string }

export function matchGarminWorkouts(
  workouts: readonly ExternalWorkout[],
  runs: readonly WorkoutInterval[],
  strength: readonly WorkoutInterval[],
  settings: { overlap: "half" | "any" },
  /** TDP-3: his cardio sessions. Garmin's other kinds, and a walk (an incline walk is one), can be one of these. */
  cardio: readonly WorkoutInterval[] = [],
): Map<string, string> {
  const candidates = workouts.flatMap((row) => {
    if (row.edit?.unlinked || row.edit?.hidden || row.edit?.removed) return [];
    const kind = row.edit?.kind ?? row.kind;
    const sessions = kind === "RUN" ? runs : kind === "STRENGTH" ? strength : cardio;
    const from = Date.parse(row.startTime);
    const to = Date.parse(row.endTime);
    return sessions.flatMap((session) => {
      const start = Date.parse(session.startedAt);
      const end = Date.parse(session.endedAt ?? "");
      const overlap = Math.min(to, end) - Math.max(from, start);
      const fraction = overlap / Math.min(to - from, end - start);
      return overlap > 0 && (settings.overlap === "any" || fraction >= 0.5)
        ? [{ workout: row.id, session: session.id, fraction, overlap }]
        : [];
    });
  });
  candidates.sort((a, b) => b.fraction - a.fraction || b.overlap - a.overlap ||
    a.workout.localeCompare(b.workout) || a.session.localeCompare(b.session));
  const matches = new Map<string, string>();
  const used = new Set<string>();
  for (const candidate of candidates) {
    if (matches.has(candidate.workout) || used.has(candidate.session)) continue;
    matches.set(candidate.workout, candidate.session);
    used.add(candidate.session);
  }
  return matches;
}
