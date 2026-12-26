import { INSIDE_ROWS, answerWords, fieldNotesLine, type InsideEntry, type InsideRowId, type SessionNote } from "./inside";

/**
 * INSIDE-006 (same approval): a summary he builds for his own sessions. Every part is off until he ticks it, the
 * preview is exactly what he shares, and BEYOND never sends it anywhere or keeps a copy. Each item is listed on its
 * own date in his own words: no totals, averages, scores, trends or comparisons, and no line BEYOND wrote about him.
 */
export type SummaryPart = "rows" | "words" | "lines" | "goodMoments" | "notes" | "aboutUs" | "tools";
export const SUMMARY_PARTS: readonly { id: SummaryPart; label: string; freeText: boolean }[] = [
  { id: "rows", label: "Optional row answers", freeText: false },
  { id: "words", label: "Feeling words", freeText: false },
  { id: "lines", label: "Lines added with feeling words", freeText: true },
  { id: "goodMoments", label: "Good moments", freeText: true },
  { id: "notes", label: "Notes", freeText: true },
  // INSIDE-011: a note marked ABOUT US or TO TALK ABOUT stays out of the notes part unless this is ticked.
  { id: "aboutUs", label: "Notes marked about us", freeText: true },
  { id: "tools", label: "Tool cards you used", freeText: true },
];
export const SUMMARY_DEFAULT_DAYS = 14;

export interface SummaryInput {
  from: string;
  to: string;
  parts: ReadonlySet<SummaryPart>;
  entries: readonly InsideEntry[];
  notes: readonly SessionNote[];
  /** One row per USED tap: the card's name and the local day. */
  toolUses: readonly { name: string; day: string }[];
  /** Local YYYY-MM-DD of an ISO time; passed in so this stays pure. */
  dayOf: (iso: string) => string;
}

const words = (key: string) => { const [y, m, d] = key.split("-").map(Number) as [number, number, number]; return new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }); };
const MOMENT: Record<InsideEntry["moment"], string> = { START: "start of day", CLOSE: "looking back", ANYTIME: "anytime" };

/** Plain text, day by day, oldest first. Empty string when nothing he ticked falls in the dates. */
export function buildSessionSummary(input: SummaryInput): string {
  const { from, to, parts } = input;
  const inRange = (day: string) => day >= from && day <= to;
  const days = new Map<string, string[]>();
  const add = (day: string, line: string) => { if (!inRange(day)) return; const l = days.get(day) ?? []; l.push(line); days.set(day, l); };
  const entries = [...input.entries].filter((e) => !e.voidedAt).sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
  for (const e of entries) {
    const day = input.dayOf(e.recordedAt);
    if (parts.has("rows")) {
      const answers = (Object.keys(e.ratings) as InsideRowId[]).filter((id) => INSIDE_ROWS.some((r) => r.id === id))
        .map((id) => `${INSIDE_ROWS.find((r) => r.id === id)!.label}: ${answerWords(id, e.ratings[id]!)}`);
      if (answers.length) add(day, `- ${answers.join("; ")} (${MOMENT[e.moment]})`);
    }
    if (parts.has("words") && e.words?.length) add(day, `- Words: ${e.words.join(", ")}`);
    if (parts.has("lines") && e.note) add(day, `- Line: ${e.note}`);
    if (parts.has("goodMoments") && e.goodMoment) add(day, `- Good moment: ${e.goodMoment}`);
  }
  // INSIDE-011: notes he marked ABOUT US or TO TALK ABOUT go in only with "Notes marked about us"; the rest with "Notes".
  const notePart = (n: SessionNote): SummaryPart => (n.marks?.aboutUs || n.marks?.talk ? "aboutUs" : "notes");
  for (const n of [...input.notes].filter((x) => !x.voidedAt && parts.has(notePart(x))).sort((a, b) => a.sessionOn.localeCompare(b.sessionOn) || a.updatedAt.localeCompare(b.updatedAt))) {
    if (n.text) add(n.sessionOn, `- Note: ${n.text}`);
    if (n.marks?.fieldNotes) add(n.sessionOn, `- ${fieldNotesLine(n.marks.fieldNotes)}`);
    if (n.words?.length) add(n.sessionOn, `- Words with this note: ${n.words.join(", ")}`);
    if (n.photos.length) add(n.sessionOn, `- ${n.photos.length === 1 ? "A photo" : `${n.photos.length} photos`} with this note (not included here)`);
  }
  if (parts.has("tools")) {
    const byDay = new Map<string, string[]>();
    for (const u of input.toolUses) { const l = byDay.get(u.day) ?? []; if (!l.includes(u.name)) l.push(u.name); byDay.set(u.day, l); }
    for (const [day, names] of byDay) add(day, `- Used: ${names.join(", ")}`);
  }
  if (days.size === 0) return "";
  const withYear = (key: string) => `${words(key)}, ${key.slice(0, 4)}`;
  const out = [`${withYear(from)} to ${withYear(to)}`, ""];
  for (const day of [...days.keys()].sort()) out.push(words(day), ...days.get(day)!, "");
  return out.join("\n").trimEnd();
}
