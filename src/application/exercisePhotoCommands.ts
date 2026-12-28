import { db } from "../persistence/db";
import { EXERCISE_PHOTO_WRITE_TABLES, writeAtomically } from "./atomicWrite";
import { reencodePhoto } from "./photoEncoding";
import { photoKeyFor, type ExercisePhoto } from "../domain/workout/exercisePhoto";

/**
 * GRAYSON-EXERCISE-PHOTO-001: his own photo on an exercise. The image is re-encoded before anything is written, so the
 * original file and its metadata are never stored. One photo per exercise: adding again replaces it. Each change is
 * one write. No history event (the brief), like his exercise notes.
 */
export async function setExercisePhoto(exerciseId: string, file: Blob, now: Date = new Date()): Promise<ExercisePhoto> {
  if (file.type && !file.type.startsWith("image/")) throw new Error("PHOTO_NOT_IMAGE: That file isn't a picture. Choose a photo.");
  // Encoding awaits the browser's decoder, so it runs before the write opens.
  const { image, width, height } = await reencodePhoto(file);
  const photo: ExercisePhoto = { id: photoKeyFor(exerciseId), image, width, height, byteSize: image.size, addedAt: now.toISOString() };
  await writeAtomically(EXERCISE_PHOTO_WRITE_TABLES, () => db.exercisePhotos.put(photo));
  return photo;
}

/** REMOVE: deletes the photo and hands it back, so UNDO can put it back while the sheet holds it. */
export async function removeExercisePhoto(exerciseId: string): Promise<ExercisePhoto | null> {
  const key = photoKeyFor(exerciseId);
  return writeAtomically(EXERCISE_PHOTO_WRITE_TABLES, async () => {
    const photo = (await db.exercisePhotos.get(key)) ?? null;
    if (photo) await db.exercisePhotos.delete(key);
    return photo;
  });
}

/** UNDO a REMOVE: puts the same photo back, unless he has added a new one since. */
export async function undoRemoveExercisePhoto(photo: ExercisePhoto): Promise<boolean> {
  return writeAtomically(EXERCISE_PHOTO_WRITE_TABLES, async () => {
    if (await db.exercisePhotos.get(photo.id)) return false;
    await db.exercisePhotos.add(photo);
    return true;
  });
}
