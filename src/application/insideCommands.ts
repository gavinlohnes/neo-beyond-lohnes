import { db } from "../persistence/db";
import { newId, logEvent } from "./commands";
import { writeAtomically } from "./atomicWrite";
import { getActiveDay } from "./queries";
import { NOTE_MAX, cleanRatings, cleanWords, type InsideEntry, type InsideMoment, type InsideRatings } from "../domain/inside";

/**
 * INSIDE-001: his own self-report rows, only ever written by his tap (Delta can never create or change one). Each save
 * is a new row in insideEntries plus an event that holds the row's id only. Taking an entry out marks the row voided
 * (append-only, with UNDO); nothing is rewritten.
 */
export const INSIDE_WRITE_TABLES = ["insideEntries", "beyondDays"] as const;
const fail = (code: string, words: string) => new Error(`${code}: ${words}`);

/** Saves what he answered; nothing when he answered nothing. Returns the new entry, or null. */
export async function recordInside(moment: InsideMoment, ratings: InsideRatings, beyondDayId?: string, extra: { words?: unknown; note?: string; goodMoment?: string } = {}): Promise<InsideEntry | null> {
  const clean = cleanRatings(ratings);
  const words = cleanWords(extra.words);
  const note = (extra.note ?? "").trim().slice(0, NOTE_MAX);
  const goodMoment = (extra.goodMoment ?? "").trim().slice(0, NOTE_MAX);
  if (Object.keys(clean).length === 0 && words.length === 0 && !note && !goodMoment) return null;
  return writeAtomically(INSIDE_WRITE_TABLES, async () => {
    const dayId = beyondDayId ?? (await getActiveDay())?.id;
    if (!dayId) throw fail("INSIDE_NO_DAY", "Start the day first.");
    if (!(await db.beyondDays.get(dayId))) throw fail("INSIDE_NO_DAY", "That day isn't in BEYOND.");
    const entry: InsideEntry = { id: newId(), beyondDayId: dayId, recordedAt: new Date().toISOString(), moment, schemaVersion: 1, ratings: clean,
      ...(words.length ? { words } : {}), ...(note ? { note } : {}), ...(goodMoment ? { goodMoment } : {}) };
    await db.insideEntries.add(entry);
    const commandId = newId();
    await logEvent(dayId, "INSIDE_RECORDED", { commandId, entryId: entry.id }, "USER", commandId);
    return entry;
  });
}

/** Takes an entry out of every view. UNDO puts it back. */
export async function voidInside(entryId: string): Promise<void> {
  await writeAtomically(INSIDE_WRITE_TABLES, async () => {
    const entry = await db.insideEntries.get(entryId);
    if (!entry) throw fail("INSIDE_NOT_FOUND", "That entry is already gone.");
    if (entry.voidedAt) return;
    await db.insideEntries.update(entryId, { voidedAt: new Date().toISOString() });
    const commandId = newId();
    await logEvent(entry.beyondDayId, "INSIDE_VOIDED", { commandId, entryId }, "USER", commandId);
  });
}

export async function undoVoidInside(entryId: string): Promise<void> {
  await writeAtomically(INSIDE_WRITE_TABLES, async () => {
    const entry = await db.insideEntries.get(entryId);
    if (!entry?.voidedAt) return;
    const { voidedAt: _gone, ...kept } = entry;
    await db.insideEntries.put(kept);
    const commandId = newId();
    await logEvent(entry.beyondDayId, "INSIDE_VOID_UNDONE", { commandId, entryId }, "USER", commandId);
  });
}

/** Entries he hasn't taken out, newest first. */
export async function getInsideEntries(limit = 60): Promise<InsideEntry[]> {
  const rows = await db.insideEntries.orderBy("recordedAt").reverse().toArray();
  return rows.filter((e) => !e.voidedAt).slice(0, limit);
}

/** INSIDE-003: his most recent distinct words, newest first, for the picker's first row. */
export async function getRecentWords(limit = 6): Promise<string[]> {
  const out: string[] = []; const seen = new Set<string>();
  for (const e of await getInsideEntries(60)) for (const w of e.words ?? []) {
    if (seen.has(w.toLowerCase())) continue;
    seen.add(w.toLowerCase()); out.push(w);
    if (out.length >= limit) return out;
  }
  return out;
}

/**
 * INSIDE-003 review: the day an Anytime entry belongs to. The active lived day, else the latest one (so naming a feeling
 * after ending the day never starts the next day early); null only before any day exists.
 */
export async function insideDayId(): Promise<string | null> {
  const active = await getActiveDay();
  if (active) return active.id;
  const latest = await db.beyondDays.orderBy("startedAt").last();
  return latest?.id ?? null;
}
