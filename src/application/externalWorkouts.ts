import { clearGarminWorkoutSync, GARMIN_WORKOUT_SYNC_KEY } from "../persistence/settingsTransfer";
import { db } from "../persistence/db";
import { GARMIN_WORKOUT_KINDS, parseWorkoutSnapshot, type ExternalWorkout } from "../domain/health/workoutImport";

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

const syncScope = (settings: GarminWorkoutSettings) => JSON.stringify([
  settings.historyDays, [...settings.kinds].sort(), settings.sync,
]);

export function garminWorkoutSyncSince(settings: GarminWorkoutSettings): string | null {
  try {
    const record = JSON.parse(localStorage.getItem(GARMIN_WORKOUT_SYNC_KEY) ?? "null");
    return record?.scope === syncScope(settings) && Number.isFinite(Date.parse(record.at)) ? record.at : null;
  } catch { return null; }
}

export function recordGarminWorkoutSync(settings: GarminWorkoutSettings, at: string) {
  const previous = garminWorkoutSyncSince(settings);
  if (previous && Date.parse(previous) >= Date.parse(at)) return;
  try { localStorage.setItem(GARMIN_WORKOUT_SYNC_KEY, JSON.stringify({ scope: syncScope(settings), at })); } catch { /* next sync may backfill */ }
}

export function saveGarminWorkoutSettings(settings: GarminWorkoutSettings | null) {
  const previous = readGarminWorkoutSettings();
  if (settings) localStorage.setItem(GARMIN_WORKOUT_SETTINGS_KEY, JSON.stringify(settings));
  else localStorage.removeItem(GARMIN_WORKOUT_SETTINGS_KEY);
  if (syncScope(previous) !== syncScope(readGarminWorkoutSettings())) clearGarminWorkoutSync();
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
        Date.parse(prior.exportedAt) >= Date.parse(data.exportedAt) ||
        Object.entries(workout).every(([key, value]) => prior[key as keyof typeof workout] === value))) return [];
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
