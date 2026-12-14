import { db } from "../persistence/db";
import { writeAtomically } from "./atomicWrite";
import { logEvent } from "./commands";
import { getEffectiveWorkoutSession } from "./effectiveSessions";
import { getWorkoutNoteSaves } from "./workoutNoteQueries";
import { checkWorkoutNote, workoutNoteFor, workoutNoteUndo, type WorkoutNoteSetPayload } from "../domain/workout/workoutNotes";

/**
 * GRAYSON-WORKOUT-NOTES-001 (L14): JUST TODAY on an exercise, ADD A NOTE on the end card, and the same notes in History.
 * Each save is one WORKOUT_NOTE_SET under the workout's own lived day. Never touches the pinned EVERY TIME note.
 */
const newId = () => crypto.randomUUID();
const fail = (code: string, words: string) => new Error(`${code}: ${words}`);

export interface WorkoutNoteSaved {
  /** The save just written: UNDO takes it back. */
  eventId: string;
  text: string;
}

/** Saves (or, when blank, clears) today's note. Returns null when nothing changed, and writes nothing then. */
export async function setWorkoutNote(sessionId: string, exerciseId: string | null, text: string): Promise<WorkoutNoteSaved | null> {
  const trimmed = checkWorkoutNote(text);
  return writeAtomically(["workoutSessions"], async () => {
    const session = await db.workoutSessions.get(sessionId);
    if (!session) throw fail("WORKOUT_NOT_FOUND", "That workout isn't saved any more.");
    if (!await getEffectiveWorkoutSession(sessionId)) throw fail("WORKOUT_REMOVED", "That workout was removed. Put it back first.");
    const current = workoutNoteFor(await getWorkoutNoteSaves(sessionId), sessionId, exerciseId);
    if ((current?.text ?? "") === trimmed) return null;
    const commandId = newId();
    const payload: WorkoutNoteSetPayload = { commandId, sessionId, exerciseId, text: trimmed };
    const eventId = await logEvent(session.beyondDayId, "WORKOUT_NOTE_SET", payload, "USER", commandId);
    return { eventId, text: trimmed };
  });
}

/** UNDO: puts back the text from before one save. Only the newest save on that note can be taken back. */
export async function undoWorkoutNote(eventId: string): Promise<void> {
  await writeAtomically(["workoutSessions"], async () => {
    const result = workoutNoteUndo(await getWorkoutNoteSaves(), eventId);
    if (!result.ok) {
      throw result.reason === "STALE"
        ? fail("NOTE_CHANGED_SINCE", "That note has changed since. Change it directly instead.")
        : fail("NOTE_NOT_FOUND", "There's nothing to undo.");
    }
    const session = await db.workoutSessions.get(result.sessionId);
    if (!session) throw fail("WORKOUT_NOT_FOUND", "That workout isn't saved any more.");
    if (!await getEffectiveWorkoutSession(result.sessionId)) throw fail("WORKOUT_REMOVED", "That workout was removed. Put it back first.");
    const commandId = newId();
    const payload: WorkoutNoteSetPayload = { commandId, sessionId: result.sessionId, exerciseId: result.exerciseId, text: result.text, undoesEventId: eventId };
    await logEvent(session.beyondDayId, "WORKOUT_NOTE_SET", payload, "USER", commandId, eventId);
  });
}
