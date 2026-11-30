import { deltaDateContext } from "../alfred/deltaDateContext";
import { getSavedMeals } from "../nutritionQueries";
import { getUnresolvedObligations } from "../intentQueries";
import { getProjects } from "../projectQueries";
import { getRoutines } from "../routineCommands";
import { getActiveWorkoutSession } from "../trainQueries";
import { getWorkoutPlan } from "../workoutChanges";
import { getActiveDay, getBodyweightEntries, getHydrationEntries, getSleepEntries, getWorkMarks, getSchedulePattern } from "../queries";
import type { HelperContext } from "./freeHelper";
import type { WorkoutTemplateId } from "../../domain/workout/types";
import { getLogTemplates } from "../snippetQueries";
import { getActiveHabits } from "../habitQueries";
import { getCollections } from "../collectionQueries";
import { recentEntries, snapshotOf } from "../alfred/fixEntries";

/**
 * The one read the free helper needs, shared by Alfred's sheet, search and drive home so the preview,
 * the send and the voice loop can never drift apart (review of #380). Read-only.
 */
export async function readHelperContext(now = new Date()): Promise<HelperContext> {
  const [meals, tasks, projects, routines, session, logTemplates, habits, collections] = await Promise.all([getSavedMeals(), getUnresolvedObligations(), getProjects(), getRoutines(), getActiveWorkoutSession(), getLogTemplates(), getActiveHabits(), getCollections()]);
  const day = await getActiveDay();
  const [water, sleep, weight] = day ? await Promise.all([getHydrationEntries(day.id), getSleepEntries(day.id), getBodyweightEntries(day.id)]) : [[], [], []];
  const w = water.at(-1), s = sleep.at(-1), b = weight.at(-1);
  // SHIFT-CORRECT-001: today's effective work marks, for "still working till 0600" or "got off at 06:00".
  const marks = day ? await getWorkMarks(day.id) : {};
  // ALFRED-FIX-001: the entries a plain "move / remove / was N kcal" can fix, newest last.
  const entries = await recentEntries().catch(() => []);
  // GRAYSON-WORKOUT-CHANGES-001: today's plan, with his adds, swaps and removals.
  const exercises = session ? (await getWorkoutPlan(session)).today : [];
  return {
    now, dates: deltaDateContext(now, day, await getSchedulePattern()), savedMeals: meals, openTasks: tasks,
    openProjects: projects.filter((p) => p.status === "ACTIVE" || p.status === "PAUSED"),
    routines: routines.filter((r) => r.status === "ACTIVE"),
    habits: habits.map(({ id, name }) => ({ id, name })),
    logTemplates,
    collections: collections.map((collection) => ({ id: collection.id, name: collection.name, firstFieldId: collection.fields[0]!.id, firstFieldLabel: collection.fields[0]!.label })),
    lastLogs: {
      ...(w ? { water: { id: w.headEventId, value: w.effectiveAmountOz } } : {}),
      ...(s ? { sleep: { id: s.headEventId, value: s.effectiveDurationMinutes } } : {}),
      ...(b ? { weight: { id: b.headEventId, value: b.effectiveWeightLbs } } : {}),
    },
    entries: entries.map((e) => ({ id: e.rootEventId, dayStartedAt: e.dayStartedAt, snapshot: snapshotOf(e) })),
    workMarks: day ? {
      dayId: day.id, dayStartedAt: day.startedAt, workDay: day.workContext === "WORK",
      ...(marks.started ? { started: { eventId: marks.started.eventId, at: marks.started.occurredAt } } : {}),
      ...(marks.ended ? { ended: { eventId: marks.ended.eventId, at: marks.ended.occurredAt } } : {}),
    } : null,
    workout: session ? { sessionId: session.id, exercises: exercises.map((e) => ({ id: e.exerciseId, name: e.name })) } : null,
  };
}
