/**
 * GRAYSON-WHATS-NEW-001 (Gavin, 2026-12-28: "Add both"): what changed for him, in plain words. Builders add one entry
 * with each merge that changes what he sees or does; user-facing lines only, newest first. An entry's id only grows.
 */
export interface WhatsNewEntry {
  /** Grows with every entry; the card shows the entries above the last one he dismissed on this phone. */
  id: number;
  /** The day it merged in his time (Central), YYYY-MM-DD. */
  date: string;
  lines: readonly string[];
}

export const WHATS_NEW: readonly WhatsNewEntry[] = [
  {
    id: 8, date: "2026-12-28",
    lines: [
      "New alert, off until you turn it on: Shift ending, 15 minutes before the shift ends, to tap WORK ENDED or STAYING LATE.",
      "Turn it on in MORE › Key-moment alerts. On a full work night, Up for the shift is the one that waits.",
    ],
  },
  {
    id: 5, date: "2026-12-27",
    lines: [
      "Friction: hold +LOG and tap Friction to note what got in your way, in a few words. It stays on this phone and in your backup.",
      "YOU › Friction lists them, with COPY ALL to send to the builders and REMOVE with UNDO.",
    ],
  },
  {
    id: 4, date: "2026-12-27",
    lines: [
      "PLAN TONIGHT on TODAY: a draft of tonight from your shift, sleep and workout. Change anything, then ADD TO MY NIGHT.",
      "Nothing can be planned inside your sleep.",
    ],
  },
  {
    id: 3, date: "2026-12-27",
    lines: [
      "Mood is optional in the check-in. Leave it blank and nothing guesses it.",
      "Gentler wording on the check-in reminder, the daily note and the weekly interview.",
    ],
  },
  {
    id: 2, date: "2026-12-27",
    lines: ["Your shift starts and ends by your schedule when you forget to tap. FIX it if it was different."],
  },
  {
    id: 1, date: "2026-12-28",
    lines: ["What's new shows here after an update. CLOSE hides it until the next one."],
  },
];

/** The entries he hasn't dismissed: all above `seen`; with no usable marker (malformed or unreadable), only the newest. */
export function unseenWhatsNew(seen: number | null, entries: readonly WhatsNewEntry[] = WHATS_NEW): WhatsNewEntry[] {
  const sorted = [...entries].sort((a, b) => b.id - a.id);
  if (seen === null) return sorted.slice(0, 1);
  return sorted.filter((e) => e.id > seen);
}

export const newestWhatsNewId = (entries: readonly WhatsNewEntry[] = WHATS_NEW): number => Math.max(0, ...entries.map((e) => e.id));
