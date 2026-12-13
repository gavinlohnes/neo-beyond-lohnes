import { z } from "zod";
import { WORKOUT_NOTE_MAX, type WorkoutNoteSetPayload } from "../domain/workout/workoutNotes";

/** GRAYSON-WORKOUT-NOTES-001 (L14): a WORKOUT_NOTE_SET payload as stored. Never throws; a malformed save is skipped on read. */
export const workoutNoteSetPayloadSchema = z.object({
  commandId: z.string().min(1),
  sessionId: z.string().min(1),
  exerciseId: z.string().min(1).nullable(),
  text: z.string().max(WORKOUT_NOTE_MAX).refine((t) => t === t.trim(), "Stored trimmed."),
  undoesEventId: z.string().min(1).optional(),
});

export function parseWorkoutNoteSetPayload(raw: unknown): WorkoutNoteSetPayload | null {
  const result = workoutNoteSetPayloadSchema.safeParse(raw);
  return result.success ? (result.data as WorkoutNoteSetPayload) : null;
}
