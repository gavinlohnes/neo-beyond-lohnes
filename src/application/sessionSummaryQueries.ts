import { db } from "../persistence/db";
import type { InsideEntry, SessionNote } from "../domain/inside";
import { isBringOpen } from "../domain/inside";

/** Local YYYY-MM-DD of an ISO time. */
export const localDayOf = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/**
 * INSIDE-006: everything the summary may draw on, read only when he opens it. Taken-out entries and notes are left
 * out. Tool uses come from his USED taps, named with the card's current name (put-away cards included).
 */
export async function readSummarySources(): Promise<{ entries: InsideEntry[]; notes: SessionNote[]; toolUses: { name: string; day: string }[]; lastSessionOn: string | null; hasBring: boolean }> {
  const [entries, notes, cards, uses, sessions] = await Promise.all([
    db.insideEntries.toArray(), db.sessionNotes.toArray(), db.toolCards.toArray(), db.events.where("type").equals("TOOL_USED").toArray(),
    db.insideSessions.toArray(),
  ]);
  // INSIDE-012: the latest session he recorded (taken-out ones aside), so the summary can start the day after it.
  const lastSessionOn = sessions.filter((s) => !s.voidedAt).map((s) => s.on).sort().at(-1) ?? null;
  const names = new Map(cards.map((c) => [c.id, c.name]));
  const toolUses = uses.flatMap((e) => {
    const cardId = (e.payload as { cardId?: unknown } | undefined)?.cardId;
    const name = typeof cardId === "string" ? names.get(cardId) : undefined;
    return name ? [{ name, day: localDayOf(e.occurredAt) }] : [];
  });
  // hasBring only decides whether that part starts ticked.
  return { entries: entries.filter((e) => !e.voidedAt), notes: notes.filter((n) => !n.voidedAt), toolUses, lastSessionOn, hasBring: notes.some(isBringOpen) };
}
