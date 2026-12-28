import { fieldNotesLine, type SessionNote } from "../domain/inside";

/**
 * INSIDE-011: find his notes by their words, their feeling words or a Field Notes book and page. Local only, newest
 * first, and only notes he hasn't taken out. Every word he types must appear somewhere in the note; case is ignored.
 */
export function searchNotes(notes: readonly SessionNote[], query: string): SessionNote[] {
  const terms = query.toLowerCase().split(/\s+/).map((t) => t.replace(/^p\.?(?=\d|$)/, "")).filter(Boolean);
  const live = notes.filter((n) => !n.voidedAt);
  const haystack = (n: SessionNote) => [n.text, ...(n.words ?? []), n.marks?.fieldNotes ? fieldNotesLine(n.marks.fieldNotes) : ""].join(" ").toLowerCase();
  return (terms.length ? live.filter((n) => { const h = haystack(n); return terms.every((t) => h.includes(t)); }) : [...live])
    .sort((a, b) => b.sessionOn.localeCompare(a.sessionOn) || b.updatedAt.localeCompare(a.updatedAt));
}
