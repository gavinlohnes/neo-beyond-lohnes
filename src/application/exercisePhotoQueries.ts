import { db } from "../persistence/db";
import { photoKeyFor, type ExercisePhoto } from "../domain/workout/exercisePhoto";

/** GRAYSON-EXERCISE-PHOTO-001: his photo for this exercise, whichever way he opened it (template or library id). */
export async function getExercisePhoto(exerciseId: string): Promise<ExercisePhoto | null> {
  return (await db.exercisePhotos.get(photoKeyFor(exerciseId))) ?? null;
}
