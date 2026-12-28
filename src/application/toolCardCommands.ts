import { db } from "../persistence/db";
import { newId } from "./commands";
import { logIntentEvent } from "./intentCommands";
import { writeAtomically } from "./atomicWrite";
import { cleanToolCard, type ToolCard, type ToolCardInput } from "../domain/inside";

/**
 * INSIDE-002: his own tool cards. Only his taps write them (Delta has no tool or card that can). Each change also logs
 * an event that holds the card's id only, so the words live in one place and a card's history stays countable without
 * copying them. Putting a card away keeps it (UNDO brings it back); nothing is deleted here.
 */
const fail = (code: string, words: string) => new Error(`${code}: ${words}`);
const write = <T>(fn: () => Promise<T>) => writeAtomically(["toolCards"], fn);
async function log(type: "TOOL_CARD_SAVED" | "TOOL_CARD_ARCHIVED" | "TOOL_CARD_RESTORED" | "TOOL_USED", cardId: string) {
  const commandId = newId();
  await logIntentEvent(type, { commandId, cardId }, "USER", commandId, {});
}

/** New card, or an edit to one he already has. */
export async function saveToolCard(input: ToolCardInput, id?: string): Promise<ToolCard> {
  const clean = cleanToolCard(input);
  if (!clean.ok) throw fail("TOOL_CARD_INVALID", clean.reason);
  return write(async () => {
    const now = new Date().toISOString();
    const existing = id ? await db.toolCards.get(id) : undefined;
    if (id && !existing) throw fail("TOOL_CARD_NOT_FOUND", "That card is gone.");
    const card: ToolCard = existing
      ? { ...existing, kind: clean.value.kind, name: clean.value.name, items: clean.value.items, updatedAt: now, ...(clean.value.when ? { when: clean.value.when } : {}) }
      : { id: newId(), kind: clean.value.kind, name: clean.value.name, items: clean.value.items, pinned: false, createdAt: now, updatedAt: now, ...(clean.value.when ? { when: clean.value.when } : {}) };
    if (existing && !clean.value.when) delete card.when;
    await db.toolCards.put(card);
    await log("TOOL_CARD_SAVED", card.id);
    return card;
  });
}

export async function setToolCardPinned(id: string, pinned: boolean): Promise<void> {
  await write(async () => {
    const card = await db.toolCards.get(id);
    if (!card) throw fail("TOOL_CARD_NOT_FOUND", "That card is gone.");
    await db.toolCards.put({ ...card, pinned, updatedAt: new Date().toISOString() });
    await log("TOOL_CARD_SAVED", id);
  });
}

export async function archiveToolCard(id: string): Promise<void> {
  await write(async () => {
    const card = await db.toolCards.get(id);
    if (!card) throw fail("TOOL_CARD_NOT_FOUND", "That card is gone.");
    if (card.archivedAt) return;
    await db.toolCards.put({ ...card, archivedAt: new Date().toISOString() });
    await log("TOOL_CARD_ARCHIVED", id);
  });
}

export async function restoreToolCard(id: string): Promise<void> {
  await write(async () => {
    const card = await db.toolCards.get(id);
    if (!card?.archivedAt) return;
    const { archivedAt: _gone, ...kept } = card;
    await db.toolCards.put(kept);
    await log("TOOL_CARD_RESTORED", id);
  });
}

/** One tap, USED. Only the time is kept: no rating, no count shown to him. */
export async function markToolUsed(id: string): Promise<string> {
  return write(async () => {
    const card = await db.toolCards.get(id);
    if (!card) throw fail("TOOL_CARD_NOT_FOUND", "That card is gone.");
    const at = new Date().toISOString();
    await db.toolCards.put({ ...card, lastUsedAt: at });
    await log("TOOL_USED", id);
    return at;
  });
}

/** His cards: pinned first, then the most recently changed. Put-away cards only when asked. */
export async function getToolCards(includeArchived = false): Promise<ToolCard[]> {
  const cards = await db.toolCards.toArray();
  return cards.filter((c) => includeArchived ? !!c.archivedAt : !c.archivedAt)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
}
