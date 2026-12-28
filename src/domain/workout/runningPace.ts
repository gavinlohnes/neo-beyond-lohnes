/**
 * TDP-1: the pace words beside a fast part, from his own numbers only. His 1.5-mile target sets it when he has one;
 * otherwise his quickest recent Garmin run does. Words, never a score, and nothing at all when there's no number.
 */
const METERS_PER_MILE = 1609.344;
const GARMIN_DAYS = 60;
/** A watch average outside this isn't a run's pace (a car, a paused clock). */
const PACE_MIN_SECONDS = 4 * 60;
const PACE_MAX_SECONDS = 25 * 60;

export interface PaceWorkout {
  kind: string; startTime: string; endTime: string; distanceMeters: number | null; averageSpeedMetersPerSecond: number | null;
  edit?: { kind?: string; hidden?: boolean; removed?: boolean };
}
export type RunningPace = { secondsPerMile: number; from: "TARGET" | "GARMIN" };

/** 482 → "8:00": to the nearest five seconds, as "about" says. */
export function formatPace(secondsPerMile: number): string {
  const s = Math.round(secondsPerMile / 5) * 5;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** The average pace of one Garmin run of a mile or more, or null when the watch gave no usable distance or speed. */
function paceOf(row: PaceWorkout): number | null {
  if (row.distanceMeters === null || row.distanceMeters < METERS_PER_MILE) return null;
  const seconds = (Date.parse(row.endTime) - Date.parse(row.startTime)) / 1000;
  const speed = row.averageSpeedMetersPerSecond ?? row.distanceMeters / seconds;
  const pace = METERS_PER_MILE / speed;
  return pace >= PACE_MIN_SECONDS && pace <= PACE_MAX_SECONDS ? pace : null;
}

export function runningFastPace(targetSeconds: number | undefined, workouts: readonly PaceWorkout[], now: Date): RunningPace | null {
  if (targetSeconds !== undefined) return { secondsPerMile: targetSeconds / 1.5, from: "TARGET" };
  const since = now.getTime() - GARMIN_DAYS * 86_400_000;
  const paces = workouts.flatMap((row) => {
    const start = Date.parse(row.startTime);
    if (row.edit?.hidden || row.edit?.removed || (row.edit?.kind ?? row.kind) !== "RUN" || !(start >= since && start <= now.getTime())) return [];
    return paceOf(row) ?? [];
  });
  return paces.length ? { secondsPerMile: Math.min(...paces), from: "GARMIN" } : null;
}

/** "Fast is about 8:00 a mile, your 1.5-mile target's pace." */
export function describeFastPace(pace: RunningPace): string {
  const words = `Fast is about ${formatPace(pace.secondsPerMile)} a mile`;
  return pace.from === "TARGET" ? `${words}, your 1.5-mile target's pace.` : `${words} or a touch quicker, from your quickest recent Garmin run.`;
}
