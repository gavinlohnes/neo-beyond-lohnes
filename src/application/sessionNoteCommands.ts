import { db } from "../persistence/db";
import { newId } from "./commands";
import { logIntentEvent } from "./intentCommands";
import { writeAtomically } from "./atomicWrite";
import { FIELD_NOTES_REF_MAX, SESSION_NOTE_MAX, SESSION_PHOTOS_MAX, cleanNoteMarks, cleanSessionDate, cleanWords, type NoteMarks, type SessionNote, type SessionNotePhoto } from "../domain/inside";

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

/** INSIDE-011: the marks as his form sets them. A mark he keeps keeps the time it was first set. */
export interface NoteMarksInput { fieldNotes?: { book: string; pages: string } | null; bringUp?: boolean; aboutUs?: boolean; talk?: boolean }
export interface SessionNoteInput { sessionOn: string; text: string; photos?: Omit<SessionNotePhoto, "id">[] | SessionNotePhoto[]; marks?: NoteMarksInput; words?: unknown }

function marksFrom(input: NoteMarksInput | undefined, kept: NoteMarks | undefined, now: string): NoteMarks {
  const was = kept ?? {};
  return cleanNoteMarks({
    ...(input?.fieldNotes ? { fieldNotes: { book: input.fieldNotes.book.slice(0, FIELD_NOTES_REF_MAX), pages: input.fieldNotes.pages.slice(0, FIELD_NOTES_REF_MAX) } } : {}),
    // A mark SESSION DONE cleared stays as a record (its UNDO needs it); ticking it again starts a new one.
    ...(input?.bringUp ? { bringUp: was.bringUp && !was.bringUp.clearedAt ? was.bringUp : { at: now } } : was.bringUp?.clearedAt ? { bringUp: was.bringUp } : {}),
    ...(input?.aboutUs ? { aboutUs: was.aboutUs ?? { at: now } } : {}),
    ...(input?.talk ? { talk: was.talk ?? { at: now } } : {}),
  });
}

/** New note, or an edit to one he already has. Needs a date, and a line, a photo, a word or a Field Notes page. */
export async function saveSessionNote(input: SessionNoteInput, id?: string): Promise<SessionNote> {
  const sessionOn = cleanSessionDate(input.sessionOn);
  if (!sessionOn) throw fail("SESSION_NOTE_INVALID", "Pick the note's date.");
  const text = (input.text ?? "").trim().slice(0, SESSION_NOTE_MAX);
  const photos: SessionNotePhoto[] = (input.photos ?? []).slice(0, SESSION_PHOTOS_MAX)
    .filter((p) => p.image instanceof Blob && p.image.size > 0)
    .map((p) => ({ id: "id" in p && typeof p.id === "string" ? p.id : newId(), image: p.image, width: p.width, height: p.height }));
  const words = cleanWords(input.words);
  const keepMarks = input.marks === undefined, keepWords = input.words === undefined;
  return write(async () => {
    const now = new Date().toISOString();
    const existing = id ? await db.sessionNotes.get(id) : undefined;
    if (id && !existing) throw fail("SESSION_NOTE_NOT_FOUND", "That note is gone.");
    // A caller that sends no marks (or no words) leaves the ones the note already has.
    const marks = keepMarks ? cleanNoteMarks(existing?.marks) : marksFrom(input.marks, existing?.marks, now);
    const keptWords = keepWords ? cleanWords(existing?.words) : words;
    if (!text && photos.length === 0 && keptWords.length === 0 && !marks.fieldNotes) throw fail("SESSION_NOTE_EMPTY", "Write something, pick a word, add a Field Notes page or a photo first.");
    const base = existing ?? { id: newId(), createdAt: now, schemaVersion: 1 as const };
    const { marks: _m, words: _w, ...rest } = { ...base, sessionOn, text, photos, updatedAt: now } as SessionNote;
    const note: SessionNote = { ...rest, ...(Object.keys(marks).length ? { marks } : {}), ...(keptWords.length ? { words: keptWords } : {}) };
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

/** INSIDE-011: TALKED folds a topic away (doneAt); UNDO, or PUT BACK, opens it again. Nothing counts topics. */
export async function setTopicTalked(id: string, talked: boolean): Promise<void> {
  await write(async () => {
    const note = await db.sessionNotes.get(id);
    if (!note?.marks?.talk) throw fail("SESSION_NOTE_NOT_FOUND", "That topic is gone.");
    const { doneAt: _was, ...open } = note.marks.talk;
    const talk = talked ? { ...open, doneAt: note.marks.talk.doneAt ?? new Date().toISOString() } : open;
    await db.sessionNotes.put({ ...note, marks: { ...note.marks, talk } });
    await log("INSIDE_NOTE_SAVED", id);
  });
}

/** INSIDE-011: ADD TOPIC makes a note that holds only his words and the TO TALK ABOUT mark, dated today. */
export async function addTalkTopic(words: string, today: string): Promise<SessionNote> {
  if (!words.trim()) throw fail("SESSION_NOTE_EMPTY", "Write the topic first.");
  return saveSessionNote({ sessionOn: today, text: words, marks: { talk: true } });
}
