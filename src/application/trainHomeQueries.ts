import type { BeyondDay, SchedulePattern } from "../domain/common/types";
import { FINE_PARTS, finePartOf } from "../domain/workout/fineMuscle";
import { getAllRecords, type RecordCard } from "./personalRecordQueries";
import { getActiveDay, getSchedulePattern } from "./queries";
import { getHistoryWithSets } from "./trainHistoryQueries";
import { mondayOf, trainingWeeks, weekKey, type TrainWeek } from "./trainHome";
import { groupForExercise } from "./exerciseByMuscle";
import { getCustomExercises } from "./exerciseLibraryQueries";
import { isWorkingSet } from "../domain/workout/types";
import type { MuscleGroup } from "../domain/workout/exerciseLibrary";
import { mostRecentBoundaryAtOrBefore } from "../engine/dayRollover";

/**
 * VISUAL-FOUNDATION-002: what TRAIN's first view reads beyond its workout: the lived day and saved schedule (for the
 * command bar), the last eight weeks of finished sessions, and the newest personal record. Each from its existing
 * query; read only. A part that can't be read is null, never a guess.
 */
export interface TrainHome {
  day: BeyondDay | null;
  schedule: SchedulePattern | null;
  muscles: Map<MuscleGroup, number> | null;
  /** GRAYSON-WEEKLY-SETS-001: working sets per muscle group, this lived week and last. */
  muscleSets: Map<MuscleGroup, MuscleWeekSets> | null;
  /** TRAIN audit item 1's finer groups: this week's working sets by part of Arms and Legs; sets with no part are left out. */
  muscleParts: Map<MuscleGroup, { part: string; sets: number }[]> | null;
  weeks: TrainWeek[] | null;
  /** True when any finished strength session with a working set exists, in any week. */
  anyTraining: boolean;
  newestRecord: RecordCard | null;
}

export async function getTrainHome(now: Date = new Date()): Promise<TrainHome> {
  const [day, schedule, data, records] = await Promise.all([
    getActiveDay().catch(() => null),
    getSchedulePattern().catch(() => null),
    getHistoryWithSets().catch(() => null),
    getAllRecords().catch(() => null),
  ]);
  const history = data?.history;
  const muscles = data ? await lastTrained(data, now).catch(() => null) : null;
  const muscleSets = data ? await weeklySetsByMuscle(data, now).catch(() => null) : null;
  let muscleParts: Map<MuscleGroup, { part: string; sets: number }[]> | null = null;
  try { muscleParts = data ? weeklySetsByPart(data, now) : null; } catch { muscleParts = null; }
  return {
    muscles,
    muscleSets,
    muscleParts,
    day: day ?? null,
    schedule,
    weeks: history ? trainingWeeks(history, now) : null,
    anyTraining: !!history?.some((e) => (e.status === "COMPLETED" || e.status === "PARTIAL") && e.workingSetCount > 0),
    newestRecord: records?.length ? records.reduce((a, b) => (b.recordedAt > a.recordedAt ? b : a)) : null,
  };
}


// Compare local dates, so a clock change doesn't turn one lived day into zero or two.
function dayNumber(at: Date) {
  const d = mostRecentBoundaryAtOrBefore(at);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
}

export async function lastTrained({ history, setsBySession }: Awaited<ReturnType<typeof getHistoryWithSets>>, now: Date) {
  const today = dayNumber(now);
  const latest = new Map<string, number>();
  for (const session of history) {
    if (session.status !== "COMPLETED" && session.status !== "PARTIAL") continue;
    const start = new Date(session.startedAt);
    if (!(start <= now)) continue;
    const days = today - dayNumber(start);
    for (const set of setsBySession.get(session.id) ?? []) {
      // A free-text swap doesn't identify the muscle actually trained.
      if (!isWorkingSet(set) || set.substitutedName) continue;
      latest.set(set.exerciseId, Math.min(days, latest.get(set.exerciseId) ?? Infinity));
    }
  }
  const result = new Map<MuscleGroup, number>();
  if (!latest.size) return result;
  const [customs, open] = await Promise.all([getCustomExercises({ includeArchived: true }), import("./openLibrary").then(({ getOpenMuscleGroups }) => getOpenMuscleGroups(latest.keys()))]);
  for (const [id, days] of latest) {
    const group = groupForExercise(id, customs, undefined, open);
    if (group) result.set(group, Math.min(days, result.get(group) ?? Infinity));
  }
  return result;
}

export interface MuscleWeekSets { thisWeek: number; lastWeek: number }

/** TRAIN audit item 1: this week's working sets (same rules as weeklySetsByMuscle) by part of Arms and Legs. */
export function weeklySetsByPart({ history, setsBySession }: Awaited<ReturnType<typeof getHistoryWithSets>>, now: Date): Map<MuscleGroup, { part: string; sets: number }[]> {
  const thisKey = weekKey(mondayOf(mostRecentBoundaryAtOrBefore(now)));
  const counts = new Map<string, number>();
  for (const session of history) {
    if (session.status !== "COMPLETED" && session.status !== "PARTIAL") continue;
    const start = new Date(session.startedAt);
    if (!(start <= now) || weekKey(mostRecentBoundaryAtOrBefore(start)) !== thisKey) continue;
    for (const set of setsBySession.get(session.id) ?? []) {
      if (!isWorkingSet(set) || set.substitutedName) continue;
      const part = finePartOf(set.exerciseId);
      if (part) counts.set(part, (counts.get(part) ?? 0) + 1);
    }
  }
  const result = new Map<MuscleGroup, { part: string; sets: number }[]>();
  for (const [group, parts] of Object.entries(FINE_PARTS) as [MuscleGroup, readonly string[]][]) {
    const rows = parts.map((part) => ({ part, sets: counts.get(part) ?? 0 })).filter((r) => r.sets > 0);
    // A split says something only when two or more parts were worked.
    if (rows.length >= 2) result.set(group, rows);
  }
  return result;
}

/**
 * GRAYSON-WEEKLY-SETS-001: working sets per muscle group, this week and last. Weeks run Monday to Sunday by lived day,
 * and each set counts in the week its workout started (as `trainingWeeks` counts the week bar). Finished sessions
 * only, none that starts after now; working sets as `isWorkingSet` counts them (drop, failure and timed sets count,
 * warm-ups and skipped sets don't); free-text substitutes are left out. Read only.
 */
export async function weeklySetsByMuscle({ history, setsBySession }: Awaited<ReturnType<typeof getHistoryWithSets>>, now: Date) {
  const thisMonday = mondayOf(mostRecentBoundaryAtOrBefore(now));
  const lastMonday = new Date(thisMonday);
  lastMonday.setDate(lastMonday.getDate() - 7);
  const thisKey = weekKey(thisMonday);
  const lastKey = weekKey(lastMonday);
  const byExercise = new Map<string, MuscleWeekSets>();
  for (const session of history) {
    if (session.status !== "COMPLETED" && session.status !== "PARTIAL") continue;
    const start = new Date(session.startedAt);
    if (!(start <= now)) continue;
    const key = weekKey(mostRecentBoundaryAtOrBefore(start));
    const slot = key === thisKey ? "thisWeek" : key === lastKey ? "lastWeek" : null;
    if (!slot) continue;
    for (const set of setsBySession.get(session.id) ?? []) {
      if (!isWorkingSet(set) || set.substitutedName) continue;
      const counts = byExercise.get(set.exerciseId) ?? { thisWeek: 0, lastWeek: 0 };
      counts[slot] += 1;
      byExercise.set(set.exerciseId, counts);
    }
  }
  const result = new Map<MuscleGroup, MuscleWeekSets>();
  if (!byExercise.size) return result;
  const [customs, open] = await Promise.all([getCustomExercises({ includeArchived: true }), import("./openLibrary").then(({ getOpenMuscleGroups }) => getOpenMuscleGroups(byExercise.keys()))]);
  for (const [id, counts] of byExercise) {
    const group = groupForExercise(id, customs, undefined, open);
    if (!group) continue;
    const total = result.get(group) ?? { thisWeek: 0, lastWeek: 0 };
    result.set(group, { thisWeek: total.thisWeek + counts.thisWeek, lastWeek: total.lastWeek + counts.lastWeek });
  }
  return result;
}
