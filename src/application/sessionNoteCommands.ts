import { db } from "../persistence/db";
import { newId } from "./commands";
import { logIntentEvent } from "./intentCommands";
import { writeAtomically } from "./atomicWrite";
import { SESSION_NOTE_MAX, SESSION_PHOTOS_MAX, cleanSessionDate, type SessionNote, type SessionNotePhoto } from "../domain/inside";

/**
 * INSIDE-005: notes between sessions. Only his taps write them. Each change logs an event that holds the note's id
 * only (INSIDE_ prefix, so record search and the sleep draft skip it like every Inside event), so his words and photos
 * live in one place. Taking a note out keeps it (UNDO brings it back); nothing is deleted here.
 */
const fail = (code: string, words: string) => new Error(`${code}: ${words}`);
const write = <T>(fn: () => Promise<T>) => writeAtomically(["sessionNotes"], fn);
async function log(type: "INSIDE_NOTE_SAVED" | "INSIDE_NOTE_VOIDED" | "INSIDE_NOTE_VOID_UNDONE", noteId: string) {
  const commandId = newId();
  await logIntentEvent(type, { commandId, noteId }, "USER", commandId, {});
}

export interface SessionNoteInput { sessionOn: string; text: string; photos?: Omit<SessionNotePhoto, "id">[] | SessionNotePhoto[] }

/** New note, or an edit to one he already has. Needs a session date, and words or a photo. */
export async function saveSessionNote(input: SessionNoteInput, id?: string): Promise<SessionNote> {
  const sessionOn = cleanSessionDate(input.sessionOn);
  if (!sessionOn) throw fail("SESSION_NOTE_INVALID", "Pick the session's date.");
  const text = (input.text ?? "").trim().slice(0, SESSION_NOTE_MAX);
  const photos: SessionNotePhoto[] = (input.photos ?? []).slice(0, SESSION_PHOTOS_MAX)
    .filter((p) => p.image instanceof Blob && p.image.size > 0)
    .map((p) => ({ id: "id" in p && typeof p.id === "string" ? p.id : newId(), image: p.image, width: p.width, height: p.height }));
  if (!text && photos.length === 0) throw fail("SESSION_NOTE_EMPTY", "Write something or add a photo first.");
  return write(async () => {
    const now = new Date().toISOString();
    const existing = id ? await db.sessionNotes.get(id) : undefined;
    if (id && !existing) throw fail("SESSION_NOTE_NOT_FOUND", "That note is gone.");
    const note: SessionNote = existing
      ? { ...existing, sessionOn, text, photos, updatedAt: now }
      : { id: newId(), sessionOn, text, photos, createdAt: now, updatedAt: now, schemaVersion: 1 };
    await db.sessionNotes.put(note);
    await log("INSIDE_NOTE_SAVED", note.id);
    return note;
  });
}

export async function voidSessionNote(id: string): Promise<void> {
  await write(async () => {
    const note = await db.sessionNotes.get(id);
    if (!note) throw fail("SESSION_NOTE_NOT_FOUND", "That note is gone.");
    if (note.voidedAt) return;
    await db.sessionNotes.put({ ...note, voidedAt: new Date().toISOString() });
    await log("INSIDE_NOTE_VOIDED", id);
  });
}

export async function undoVoidSessionNote(id: string): Promise<void> {
  await write(async () => {
    const note = await db.sessionNotes.get(id);
    if (!note?.voidedAt) return;
    const { voidedAt: _gone, ...kept } = note;
    await db.sessionNotes.put(kept);
    await log("INSIDE_NOTE_VOID_UNDONE", id);
  });
}

/** His notes, newest session first (then the latest change). Taken-out notes are left out. */
export async function getSessionNotes(): Promise<SessionNote[]> {
  const notes = await db.sessionNotes.toArray();
  return notes.filter((n) => !n.voidedAt)
    .sort((a, b) => b.sessionOn.localeCompare(a.sessionOn) || b.updatedAt.localeCompare(a.updatedAt));
}
