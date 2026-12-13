/**
 * GRAYSON-WORKOUT-NOTES-001 (L14; Gavin, 2026-12-02 "All four"): a note for today only, on one exercise or on the
 * whole workout ("Shoulder tight, went lighter"). History, not a preference: each save is one WORKOUT_NOTE_SET event
 * under the workout's own lived day, carried by the backup like every event. Pure: events in, notes out.
 *
 * - The newest event per target (a workout, or one exercise in it) wins; empty text clears the note.
 * - UNDO writes a new event with the text from before (and `undoesEventId`), so the record only ever grows.
 * - Nothing here counts notes or asks for one.
 */
export const WORKOUT_NOTE_MAX = 140;

export interface WorkoutNoteSetPayload {
  commandId: string;
  sessionId: string;
  /** null: the note is on the whole workout. */
  exerciseId: string | null;
  /** Trimmed; empty clears the note. */
  text: string;
  /** UNDO: the save this one takes back. */
  undoesEventId?: string;
}

/** One stored save, already validated. */
export interface WorkoutNoteSave {
  eventId: string;
  seq: number;
  recordedAt: string;
  payload: WorkoutNoteSetPayload;
}

/** A note as it stands now. */
export interface WorkoutNote {
  sessionId: string;
  exerciseId: string | null;
  text: string;
  /** The save that set it: UNDO takes this one back. */
  eventId: string;
  at: string;
}

export const workoutNoteTarget = (sessionId: string, exerciseId: string | null): string => `${sessionId}\u0000${exerciseId ?? ""}`;

const order = (a: WorkoutNoteSave, b: WorkoutNoteSave) => a.seq - b.seq || a.recordedAt.localeCompare(b.recordedAt);

/** Saves per target, oldest first. */
export function workoutNoteSavesByTarget(saves: readonly WorkoutNoteSave[]): Map<string, WorkoutNoteSave[]> {
  const byTarget = new Map<string, WorkoutNoteSave[]>();
  for (const save of [...saves].sort(order)) {
    const key = workoutNoteTarget(save.payload.sessionId, save.payload.exerciseId);
    byTarget.set(key, [...(byTarget.get(key) ?? []), save]);
  }
  return byTarget;
}

/** Every note that stands now (a cleared one is left out). */
export function projectWorkoutNotes(saves: readonly WorkoutNoteSave[]): WorkoutNote[] {
  const notes: WorkoutNote[] = [];
  for (const list of workoutNoteSavesByTarget(saves).values()) {
    const last = list.at(-1)!;
    if (!last.payload.text) continue;
    notes.push({ sessionId: last.payload.sessionId, exerciseId: last.payload.exerciseId, text: last.payload.text, eventId: last.eventId, at: last.recordedAt });
  }
  return notes;
}

/** The note on one target now, or null. */
export function workoutNoteFor(saves: readonly WorkoutNoteSave[], sessionId: string, exerciseId: string | null): WorkoutNote | null {
  return projectWorkoutNotes(saves.filter((s) => s.payload.sessionId === sessionId && s.payload.exerciseId === exerciseId))[0] ?? null;
}

/** Trims and checks a note; throws when it's too long. */
export function checkWorkoutNote(text: string): string {
  const trimmed = text.trim();
  if (trimmed.length > WORKOUT_NOTE_MAX) throw new Error(`NOTE_TOO_LONG: keep it to ${WORKOUT_NOTE_MAX} characters.`);
  return trimmed;
}

/**
 * What UNDO of one save writes back: the text that stood before it. Only the newest save on its target can be taken
 * back, so an older UNDO can never wipe a newer note.
 */
export function workoutNoteUndo(saves: readonly WorkoutNoteSave[], eventId: string):
  { ok: true; sessionId: string; exerciseId: string | null; text: string } | { ok: false; reason: "NOT_FOUND" | "STALE" } {
  const save = saves.find((s) => s.eventId === eventId);
  if (!save) return { ok: false, reason: "NOT_FOUND" };
  const list = workoutNoteSavesByTarget(saves).get(workoutNoteTarget(save.payload.sessionId, save.payload.exerciseId)) ?? [];
  const index = list.findIndex((s) => s.eventId === eventId);
  if (index !== list.length - 1) return { ok: false, reason: "STALE" };
  return { ok: true, sessionId: save.payload.sessionId, exerciseId: save.payload.exerciseId, text: list[index - 1]?.payload.text ?? "" };
}
