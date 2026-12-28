import { db } from "../persistence/db";
import { matchGarminWorkouts } from "../domain/health/workoutImport";
import { formatLocalDate } from "../engine/scheduledContext";
import { livedDayStartOf } from "./reflect";
import { getRunningHome } from "./runningQueries";
import { readGarminWorkoutSettings } from "./externalWorkouts";
import { getEffectiveWorkoutSessions } from "./effectiveSessions";

export async function getGarminTraining() {
  const settings = readGarminWorkoutSettings();
  const [rows, running, strength] = await Promise.all([
    db.externalWorkouts.toArray(), getRunningHome(), getEffectiveWorkoutSessions(),
  ]);
  const workouts = rows.filter((row) => !row.edit?.removed && settings.kinds.includes(row.edit?.kind ?? row.kind))
    .sort((a, b) => Date.parse(b.startTime) - Date.parse(a.startTime));
  const matches = matchGarminWorkouts(workouts, running.history, strength.filter((row) =>
    (row.sessionType === "STANDARD" || row.sessionType === "REDUCED") &&
    (row.status === "COMPLETED" || row.status === "PARTIAL")), settings, running.cardio.history);
  const garminRunsThisWeek = workouts.filter((row) => {
    if (row.edit?.hidden || matches.has(row.id) || (row.edit?.kind ?? row.kind) !== "RUN") return false;
    const date = formatLocalDate(livedDayStartOf(new Date(row.startTime)));
    return date >= running.week.from && date <= running.week.to;
  }).length;
  return { workouts, matches, settings, running: {
    ...running, week: { ...running.week, done: running.week.done + garminRunsThisWeek },
  } };

}
