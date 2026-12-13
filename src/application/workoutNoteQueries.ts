import { db } from "../persistence/db";
import { parseWorkoutNoteSetPayload } from "../persistence/workoutNoteValidation";
import { getEffectiveWorkoutSessions } from "./effectiveSessions";
import { getExerciseNames } from "./exerciseLibraryQueries";
import { formatLocalDate } from "../engine/scheduledContext";
import { mostRecentBoundaryAtOrBefore } from "../engine/dayRollover";
import { projectWorkoutNotes, workoutNoteFor, type WorkoutNote, type WorkoutNoteSave } from "../domain/workout/workoutNotes";

/** GRAYSON-WORKOUT-NOTES-001 (L14): today's notes as they stand. A malformed stored save is skipped, never fatal. */
export async function getWorkoutNoteSaves(sessionId?: string): Promise<WorkoutNoteSave[]> {
  const events = await db.events.where("type").equals("WORKOUT_NOTE_SET").toArray();
  return events.flatMap((e) => {
    const payload = parseWorkoutNoteSetPayload(e.payload);
    if (!payload || (sessionId && payload.sessionId !== sessionId)) return [];
    return [{ eventId: e.id, seq: e.seq ?? 0, recordedAt: e.recordedAt, payload }];
  });
}

export interface SessionNotes {
  /** The note on the whole workout. */
  workout: WorkoutNote | null;
  /** Each exercise's note for that workout, by exercise id. */
  byExercise: Record<string, WorkoutNote>;
}

export async function getSessionNotes(sessionId: string): Promise<SessionNotes> {
  const notes = projectWorkoutNotes(await getWorkoutNoteSaves(sessionId));
  const byExercise: Record<string, WorkoutNote> = {};
  for (const n of notes) if (n.exerciseId) byExercise[n.exerciseId] = n;
  return { workout: notes.find((n) => n.exerciseId === null) ?? null, byExercise };
}

export async function getWorkoutNote(sessionId: string, exerciseId: string | null): Promise<WorkoutNote | null> {
  return workoutNoteFor(await getWorkoutNoteSaves(sessionId), sessionId, exerciseId);
}

/** History's list: the workout note of each workout that has one, by session id. */
export async function getWorkoutNotesBySession(): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const n of projectWorkoutNotes(await getWorkoutNoteSaves())) if (n.exerciseId === null) out[n.sessionId] = n.text;
  return out;
}

export interface DatedWorkoutNote extends WorkoutNote {
  /** The workout's lived day, YYYY-MM-DD. */
  date: string;
  startedAt: string;
  templateId: string;
}

/**
 * L8's block review fold ("Your notes this block"): every standing note on a workout whose lived day falls in
 * [from, through], oldest workout first, the workout's own note before its exercises'. Removed workouts are left out.
 */
export async function getWorkoutNotesBetween(from: string, through: string): Promise<DatedWorkoutNote[]> {
  const [sessions, saves] = await Promise.all([getEffectiveWorkoutSessions(), getWorkoutNoteSaves()]);
  const byId = new Map(sessions.map((s) => [s.id, s]));
  return projectWorkoutNotes(saves).flatMap((n) => {
    const s = byId.get(n.sessionId);
    if (!s) return [];
    const date = formatLocalDate(mostRecentBoundaryAtOrBefore(new Date(s.startedAt)));
    return date >= from && date <= through ? [{ ...n, date, startedAt: s.startedAt, templateId: s.templateId }] : [];
  }).sort((a, b) => a.startedAt.localeCompare(b.startedAt) || (a.exerciseId === null ? -1 : b.exerciseId === null ? 1 : 0));
}

/**
 * Delta's read when he asks about a workout: his notes for that workout in plain words, or "" when there are none.
 */
export async function describeWorkoutNotesForAsk(sessionId: string): Promise<string> {
  const notes = projectWorkoutNotes(await getWorkoutNoteSaves(sessionId));
  if (!notes.length) return "";
  const exerciseNames = await getExerciseNames().catch(() => ({} as Record<string, string>));
  const names = (id: string) => exerciseNames[id] ?? id;
  const lines = notes.sort((a, b) => (a.exerciseId === null ? -1 : b.exerciseId === null ? 1 : 0))
    .map((n) => (n.exerciseId === null ? `"${n.text}"` : `on ${names(n.exerciseId)}, "${n.text}"`));
  return `My notes from it: ${lines.join("; ")}.`;
}

/**
 * History's record lists the exercises he logged sets on. A note for today on an exercise he never logged a set on
 * (opened, noted "machine taken", moved on) would be lost there, so these are the exercises with a note, named.
 */
export async function getNotedExercises(sessionId: string): Promise<{ exerciseId: string; name: string }[]> {
  const { byExercise } = await getSessionNotes(sessionId);
  const ids = Object.keys(byExercise);
  if (!ids.length) return [];
  const exerciseNames = await getExerciseNames().catch(() => ({} as Record<string, string>));
  return ids.map((exerciseId) => ({ exerciseId, name: exerciseNames[exerciseId] ?? exerciseId }));
}
