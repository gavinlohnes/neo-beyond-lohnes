import type { BeyondDay, SchedulePattern } from "../domain/common/types";
import { getAllRecords, type RecordCard } from "./personalRecordQueries";
import { getActiveDay, getSchedulePattern } from "./queries";
import { getHistoryWithSets } from "./trainHistoryQueries";
import { trainingWeeks, type TrainWeek } from "./trainHome";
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
  return {
    muscles,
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
