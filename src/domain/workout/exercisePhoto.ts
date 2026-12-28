import { TEMPLATE_TO_LIBRARY_ID } from "./exerciseHowTo";

/**
 * GRAYSON-EXERCISE-PHOTO-001 (Gavin, 2026-12-25: yes to his own photos and the new photo table): one photo of his own
 * per exercise (his seat, pin or grip), shown in the exercise's HOW TO. The image is re-encoded before it is stored
 * (application/photoEncoding.ts: no location or other metadata, 1600 px long edge). It stays on his phone and in his
 * own backups, and goes to no other service. No history event, like his exercise notes and how-to edits.
 */
export interface ExercisePhoto {
  /** The exercise's key (photoKeyFor): a library id, or an open exercise's own id. One photo per key. */
  id: string;
  image: Blob;
  width: number;
  height: number;
  byteSize: number;
  addedAt: string;
}

/** A photo added during a workout on a template id (leg-press) shows from the library (lib-leg-press) too. */
export const photoKeyFor = (exerciseId: string): string => TEMPLATE_TO_LIBRARY_ID[exerciseId] ?? exerciseId;
