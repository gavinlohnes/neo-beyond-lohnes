import { db } from "../persistence/db";
import { GARMIN_WORKOUT_KINDS, matchGarminWorkouts, parseWorkoutSnapshot, type ExternalWorkout } from "../domain/health/workoutImport";
import { formatLocalDate } from "../engine/scheduledContext";
import { livedDayStartOf } from "./reflect";
import { getRunningHome } from "./runningQueries";

const defaults = {
  historyDays: 90,
  kinds: [...GARMIN_WORKOUT_KINDS],
  overlap: "half" as "half" | "any",
  units: "mi" as "mi" | "km",
  weeks: 8,
  standard: true,
  sync: true,
};
export type GarminWorkoutSettings = typeof defaults;
export const GARMIN_WORKOUT_SETTINGS_KEY = "beyond:garminWorkouts";

export function readGarminWorkoutSettings(): GarminWorkoutSettings {
  try {
    const stored = JSON.parse(localStorage.getItem(GARMIN_WORKOUT_SETTINGS_KEY) ?? "{}");
    return {
      historyDays: [30, 90, 365].includes(stored.historyDays) ? stored.historyDays : defaults.historyDays,
      kinds: Array.isArray(stored.kinds) ? GARMIN_WORKOUT_KINDS.filter((kind) => stored.kinds.includes(kind)) : defaults.kinds,
      overlap: stored.overlap === "any" ? "any" : "half",
      units: stored.units === "km" ? "km" : "mi",
      weeks: Number.isInteger(stored.weeks) && stored.weeks >= 1 && stored.weeks <= 52 ? stored.weeks : defaults.weeks,
      standard: stored.standard !== false,
      sync: stored.sync !== false,
    };
  } catch { return defaults; }
}

export function saveGarminWorkoutSettings(settings: GarminWorkoutSettings | null) {
  if (settings) localStorage.setItem(GARMIN_WORKOUT_SETTINGS_KEY, JSON.stringify(settings));
  else localStorage.removeItem(GARMIN_WORKOUT_SETTINGS_KEY);
}

export async function importWorkoutSnapshot(input: unknown) {
  const data = parseWorkoutSnapshot(input);
  const settings = readGarminWorkoutSettings();
  return db.transaction("rw", db.externalWorkouts, async () => {
    const existing = await db.externalWorkouts.bulkGet(data.workouts.map((row) => row.id));
    const rows = data.workouts.flatMap((workout, index): ExternalWorkout[] => {
      const prior = existing[index];
      if (prior?.edit?.removed || !settings.kinds.includes(prior?.edit?.kind ?? workout.kind)) return [];
      if (prior && (Date.parse(prior.lastModifiedTime) > Date.parse(workout.lastModifiedTime) ||
        Date.parse(prior.exportedAt) >= Date.parse(data.exportedAt))) return [];
      return [{ ...workout, exportedAt: data.exportedAt,
        ...(prior?.edit ? { edit: prior.edit } : {}), ...(prior?.counted ? { counted: true } : {}) }];
    });
    await db.externalWorkouts.bulkPut(rows);
    return { count: rows.length, newestAt: rows.reduce<string | null>((latest, row) =>
      !latest || Date.parse(row.endTime) > Date.parse(latest) ? row.endTime : latest, null) };
  });
}

export async function editExternalWorkout(id: string, edit: NonNullable<ExternalWorkout["edit"]>) {
  return db.transaction("rw", db.externalWorkouts, async () => {
    const row = await db.externalWorkouts.get(id);
    if (!row) throw new Error("That Garmin workout is unavailable.");
    const next = { ...row.edit, ...edit };
    await db.externalWorkouts.update(id, { edit: next });
    return async () => {
      await db.transaction("rw", db.externalWorkouts, async () => {
        const current = await db.externalWorkouts.get(id);
        if (!current || JSON.stringify(current.edit) !== JSON.stringify(next)) throw new Error("That workout was edited again.");
        await db.externalWorkouts.update(id, { edit: row.edit ?? {} });
      });
    };
  });
}

export async function getGarminTraining() {
  const settings = readGarminWorkoutSettings();
  const [rows, running, strength] = await Promise.all([
    db.externalWorkouts.toArray(), getRunningHome(), db.workoutSessions.toArray(),
  ]);
  const workouts = rows.filter((row) => !row.edit?.removed && settings.kinds.includes(row.edit?.kind ?? row.kind))
    .sort((a, b) => Date.parse(b.startTime) - Date.parse(a.startTime));
  const matches = matchGarminWorkouts(workouts, running.history, strength.filter((row) =>
    (row.sessionType === "STANDARD" || row.sessionType === "REDUCED") &&
    (row.status === "COMPLETED" || row.status === "PARTIAL")), settings);
  const garminRunsThisWeek = workouts.filter((row) => {
    if (row.edit?.hidden || matches.has(row.id) || (row.edit?.kind ?? row.kind) !== "RUN") return false;
    const date = formatLocalDate(livedDayStartOf(new Date(row.startTime)));
    return date >= running.week.from && date <= running.week.to;
  }).length;
  return { workouts, matches, settings, running: {
    ...running, week: { ...running.week, done: running.week.done + garminRunsThisWeek },
  } };

}
