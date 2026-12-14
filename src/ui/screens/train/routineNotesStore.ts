/**
 * GRAYSON-WORKOUT-NOTES-001 (L14): his one-line note on a whole routine ("Do B on days off, it's the long one."), shown
 * under the routine's name on the start screen and at the top of the live workout. A preference like exercise notes:
 * `beyond.routineNotes.v1` holds `{ [routineId]: { text, updatedAt } }`, validated on read, travelling with his
 * settings as "Routine notes". One per routine: A, B, C, his own routines and the home twins each keep their own.
 */
export const ROUTINE_NOTES_KEY = "beyond.routineNotes.v1";
export const ROUTINE_NOTE_MAX = 140;

interface StoredNote { text: string; updatedAt: string }

const valid = (v: unknown): v is StoredNote => {
  const n = v as Partial<StoredNote> | null;
  return !!n && typeof n.text === "string" && n.text.trim() !== "" && n.text.length <= ROUTINE_NOTE_MAX && typeof n.updatedAt === "string";
};

function readAll(): Record<string, StoredNote> {
  let raw: unknown;
  try { raw = JSON.parse(localStorage.getItem(ROUTINE_NOTES_KEY) ?? "null"); } catch { return {}; }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const notes: Record<string, StoredNote> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (k && valid(v)) notes[k] = v;
  return notes;
}

/** The note on a routine, or null. Anything bad in storage reads as no note. */
export function readRoutineNote(routineId: string | null | undefined): string | null {
  if (!routineId) return null;
  return readAll()[routineId]?.text ?? null;
}

export function checkRoutineNote(text: string): string {
  const trimmed = text.trim();
  if (trimmed.length > ROUTINE_NOTE_MAX) throw new Error(`NOTE_TOO_LONG: keep it to ${ROUTINE_NOTE_MAX} characters.`);
  return trimmed;
}

/** Saves (or, when blank, clears) a routine's note. Returns the text it replaced, for UNDO. */
export function writeRoutineNote(routineId: string, text: string, now: Date = new Date()): string | null {
  const trimmed = checkRoutineNote(text);
  const notes = readAll();
  const before = notes[routineId]?.text ?? null;
  if (trimmed) notes[routineId] = { text: trimmed, updatedAt: now.toISOString() };
  else delete notes[routineId];
  try { localStorage.setItem(ROUTINE_NOTES_KEY, JSON.stringify(notes)); } catch { throw new Error("NOTE_NOT_SAVED: this phone's storage is blocked. Nothing changed."); }
  return before;
}
