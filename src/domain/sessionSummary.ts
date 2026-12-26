import { INSIDE_ROWS, answerWords, fieldNotesLine, isBringOpen, type InsideEntry, type InsideRowId, type SessionNote } from "./inside";

/**
 * INSIDE-006 (same approval): a summary he builds for his own sessions. Every part is off until he ticks it, the
 * preview is exactly what he shares, and BEYOND never sends it anywhere or keeps a copy. Each item is listed on its
 * own date in his own words: no totals, averages, scores, trends or comparisons, and no line BEYOND wrote about him.
 */
export type SummaryPart = "bring" | "rows" | "words" | "lines" | "goodMoments" | "notes" | "aboutUs" | "tools";
export const SUMMARY_PARTS: readonly { id: SummaryPart; label: string; freeText: boolean }[] = [
  // INSIDE-012: the notes still on his BRING TO SESSION list, whatever their date. Ticked to start when there are any.
  { id: "bring", label: "Notes you marked to bring", freeText: true },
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
/** A note's own lines: his words, its Field Notes page, its words, and that photos exist (never the photos). */
function noteLines(n: SessionNote): string[] {
  return [
    n.text ? `- Note: ${n.text}` : "",
    n.marks?.fieldNotes ? `- ${fieldNotesLine(n.marks.fieldNotes)}` : "",
    n.words?.length ? `- Words with this note: ${n.words.join(", ")}` : "",
    n.photos.length ? `- ${n.photos.length === 1 ? "A photo" : `${n.photos.length} photos`} with this note (not included here)` : "",
  ].filter(Boolean);
}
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
  const byDate = (a: SessionNote, b: SessionNote) => a.sessionOn.localeCompare(b.sessionOn) || a.updatedAt.localeCompare(b.updatedAt);
  // INSIDE-012: notes still marked to bring go in their own block (an about-us note only with that part ticked too).
  const bring = parts.has("bring") ? [...input.notes].filter((n) => isBringOpen(n) && (notePart(n) === "notes" || parts.has("aboutUs"))).sort(byDate) : [];
  const brought = new Set(bring.map((n) => n.id));
  for (const n of [...input.notes].filter((x) => !x.voidedAt && !brought.has(x.id) && parts.has(notePart(x))).sort(byDate)) {
    for (const line of noteLines(n)) add(n.sessionOn, line);
  }
  if (parts.has("tools")) {
    const byDay = new Map<string, string[]>();
    for (const u of input.toolUses) { const l = byDay.get(u.day) ?? []; if (!l.includes(u.name)) l.push(u.name); byDay.set(u.day, l); }
    for (const [day, names] of byDay) add(day, `- Used: ${names.join(", ")}`);
  }
  if (days.size === 0 && bring.length === 0) return "";
  const withYear = (key: string) => `${words(key)}, ${key.slice(0, 4)}`;
  const out = [`${withYear(from)} to ${withYear(to)}`, ""];
  if (bring.length) {
    out.push("Marked to bring");
    for (const n of bring) out.push(withYear(n.sessionOn), ...noteLines(n));
    out.push("");
  }
  for (const day of [...days.keys()].sort()) out.push(words(day), ...days.get(day)!, "");
  return out.join("\n").trimEnd();
}
