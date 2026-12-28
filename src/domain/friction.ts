/**
 * GRAYSON-FRICTION-001 (Gavin, 2026-12-28: "Add both"): what got in his way, in his words, with the screen and the time.
 * A list for the builders, kept on his phone: it is never an Engine input, never read by Delta, and nothing sends it.
 */
export interface FrictionNote {
  id: string;
  /** ISO time he saved it. */
  at: string;
  /** Where he was: "TODAY", "FUEL", "TRAIN", "YOU · Daily checks", and so on. */
  screen: string;
  words: string;
}

/** A few words, not an essay; and the whole list stays inside the backup's settings block (16 KB a value). */
export const FRICTION_WORDS_MAX = 240;
export const FRICTION_LIST_MAX = 40;

/** COPY ALL's text: one line a note, oldest first, so it pastes as a list. `notes` come newest first, as the list shows them. */
export function frictionListText(notes: readonly FrictionNote[], format: (at: string) => string): string {
  return [...notes].reverse().sort((a, b) => a.at.localeCompare(b.at)).map((n) => `- ${format(n.at)} · ${n.screen}: ${n.words}`).join("\n");
}
