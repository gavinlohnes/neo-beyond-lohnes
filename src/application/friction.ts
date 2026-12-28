import { FRICTION_LIST_MAX, FRICTION_WORDS_MAX, type FrictionNote } from "../domain/friction";
import { newId } from "./commands";

/** GRAYSON-FRICTION-001: his friction list, on this phone; it travels in the backup's settings block like his other lists. */
export const FRICTION_KEY = "beyond.friction.v1";
/** Fired after every change, so an open list reads again. */
export const FRICTION_CHANGED = "beyond:friction-changed";

const isNote = (value: unknown): value is FrictionNote => {
  const n = value as FrictionNote;
  return !!n && typeof n.id === "string" && typeof n.at === "string" && !Number.isNaN(Date.parse(n.at))
    && typeof n.screen === "string" && typeof n.words === "string" && n.words.trim().length > 0;
};

/** Newest first. A damaged value reads as an empty list rather than breaking a screen. */
export function getFrictionNotes(): FrictionNote[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(FRICTION_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(isNote).sort((a, b) => b.at.localeCompare(a.at)) : [];
  } catch { return []; }
}

function write(notes: FrictionNote[]): void {
  localStorage.setItem(FRICTION_KEY, JSON.stringify(notes));
  window.dispatchEvent(new Event(FRICTION_CHANGED));
}

export function addFrictionNote(words: string, screen: string, now = new Date()): FrictionNote {
  const text = words.trim().replace(/\s+/g, " ");
  if (!text) throw new Error("Write a few words first.");
  if (text.length > FRICTION_WORDS_MAX) throw new Error(`Keep it to ${FRICTION_WORDS_MAX} characters.`);
  const notes = getFrictionNotes();
  if (notes.length >= FRICTION_LIST_MAX) throw new Error(`Your friction list is full (${FRICTION_LIST_MAX}). Copy it, then remove what's been sent.`);
  const note: FrictionNote = { id: newId(), at: now.toISOString(), screen: screen.slice(0, 60) || "BEYOND", words: text };
  write([note, ...notes]);
  return note;
}

/** Removes one note and returns it, so UNDO can put it back as it was. */
export function removeFrictionNote(id: string): FrictionNote | null {
  const notes = getFrictionNotes();
  const gone = notes.find((n) => n.id === id) ?? null;
  if (gone) write(notes.filter((n) => n.id !== id));
  return gone;
}

export function restoreFrictionNote(note: FrictionNote): void {
  const notes = getFrictionNotes();
  if (notes.some((n) => n.id === note.id)) return;
  write([...notes, note]);
}
