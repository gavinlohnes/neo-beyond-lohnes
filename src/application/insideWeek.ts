import { INSIDE_ROWS, INSIDE_UNSURE_LABEL, type InsideEntry, type InsideRowId } from "../domain/inside";
import { getInsideEntries } from "./insideCommands";

const DAY_MS = 24 * 60 * 60 * 1000;

/** One INSIDE row over the week: the span of his own answers in the row's words, never a score, count or direction. */
export interface InsideWeekRow { id: InsideRowId; label: string; range: string }
/** A line he wrote: a note or a good moment, with the day it was written. */
export interface InsideWeekLine { id: string; kind: "note" | "good"; at: string; text: string }
export interface InsideWeek { rows: InsideWeekRow[]; words: string[]; lines: InsideWeekLine[]; empty: boolean }

/**
 * INSIDE round 2, pick 4 (Gavin, 2026-12-26): INSIDE THIS WEEK on the Weekly check-in. The last 7 days of what he
 * recorded, in his own words: each row's answers as a range of the row's own words ("Light to Moderate"), the feeling
 * words he picked, and the lines he wrote. No total, average, count, trend or arrow (INSIDE-001), and nothing here feeds
 * the Engine, the weekly summary or Delta: the Weekly check-in reads it only when he opens the section.
 */
export function summarizeInsideWeek(entries: readonly InsideEntry[], now: Date): InsideWeek {
  const end = now.getTime();
  const start = end - 7 * DAY_MS;
  const inWeek = entries
    .filter((e) => !e.voidedAt)
    .filter((e) => { const t = new Date(e.recordedAt).getTime(); return t > start && t <= end; })
    .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
  const rows: InsideWeekRow[] = [];
  for (const spec of INSIDE_ROWS) {
    const answers = inWeek.map((e) => e.ratings[spec.id]).filter((a) => a !== undefined);
    if (!answers.length) continue;
    const steps = answers.filter((a): a is 0 | 1 | 2 | 3 | 4 => a !== "UNSURE");
    if (!steps.length) { rows.push({ id: spec.id, label: spec.label, range: INSIDE_UNSURE_LABEL }); continue; }
    const low = spec.anchors[Math.min(...steps) as 0 | 1 | 2 | 3 | 4], high = spec.anchors[Math.max(...steps) as 0 | 1 | 2 | 3 | 4];
    const span = low === high ? low : `${low} to ${high}`;
    rows.push({ id: spec.id, label: spec.label, range: steps.length < answers.length ? `${span}, and not sure at times` : span });
  }
  const words: string[] = []; const seen = new Set<string>();
  for (const e of inWeek) for (const w of e.words ?? []) {
    if (seen.has(w.toLowerCase())) continue;
    seen.add(w.toLowerCase()); words.push(w);
  }
  const lines: InsideWeekLine[] = [];
  for (const e of inWeek) {
    if (e.note?.trim()) lines.push({ id: `${e.id}-note`, kind: "note", at: e.recordedAt, text: e.note.trim() });
    if (e.goodMoment?.trim()) lines.push({ id: `${e.id}-good`, kind: "good", at: e.recordedAt, text: e.goodMoment.trim() });
  }
  return { rows, words, lines, empty: !rows.length && !words.length && !lines.length };
}

/** The read the Weekly check-in makes when he opens INSIDE THIS WEEK. */
export async function getInsideWeek(now: Date = new Date()): Promise<InsideWeek> {
  return summarizeInsideWeek(await getInsideEntries(500), now);
}
