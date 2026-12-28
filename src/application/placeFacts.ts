import { db } from "../persistence/db";
import { writeAtomically } from "./atomicWrite";
import { getMemoryFacts, recordMemory } from "./memory";
import { convertLegacyMemory, declineLegacyMemory } from "./alfred/alfredMemory";
import type { AlfredMemory } from "../domain/alfred/types";
import { MEMORY_MAX } from "../domain/memory";

/**
 * GRAYSON-HOME-PEOPLE-EDIT-001: EDIT and REMOVE on the facts Home and People show, each with UNDO. A fact is a
 * personal memory (ONE-MEMORY): EDIT rewords it (CORRECTED, topic kept), REMOVE stops it (IRRELEVANT, so it leaves
 * Delta's context but stays restorable), UNDO puts it back (RESTORED, or the old words). An old Delta entry not yet
 * reviewed converts first, then changes, in one write; nothing is deleted.
 */
export interface PlaceFactUndo { factId: string; revision: string; kind: "EDIT" | "REMOVE"; previousText?: string | undefined }

const WRITE_TABLES = ["alfredMemories", "beyondDays"];

function checkWords(text: string): string {
  const words = text.trim();
  if (!words) throw new Error("FACT_EMPTY: write the fact, 1 to 280 characters.");
  if (words.length > MEMORY_MAX) throw new Error(`FACT_TOO_LONG: keep it to ${MEMORY_MAX} characters.`);
  return words;
}

async function currentFact(factId: string) {
  const fact = (await getMemoryFacts()).find((f) => f.factId === factId);
  if (!fact || fact.kind !== "PERSONAL_FACT") throw new Error("FACT_NOT_FOUND: that fact is unavailable. Nothing changed.");
  return fact;
}

/** EDIT: new words, same topic. Returns what UNDO needs. */
export async function editPlaceFact(memory: AlfredMemory, text: string): Promise<PlaceFactUndo> {
  const words = checkWords(text);
  return writeAtomically(WRITE_TABLES, async () => {
    const ref = memory.reference;
    if (ref?.source === "PERSONAL_FACT") {
      const fact = await currentFact(ref.id);
      if (fact.id !== ref.revision) throw new Error("Memory changed elsewhere. Reopen this page before changing it.");
      const saved = await recordMemory({ factId: fact.factId, expectedPreviousId: fact.id, action: "CORRECTED", statement: words, topic: fact.topic });
      return { factId: saved.factId, revision: saved.id, kind: "EDIT", previousText: fact.statement };
    }
    // An old entry: converting it with the new words is the change (its original words stay as evidence).
    const row = await db.alfredMemories.get(memory.id);
    if (!row) throw new Error("FACT_NOT_FOUND: that fact is unavailable. Nothing changed.");
    const saved = await convertLegacyMemory(row, words, row.topic);
    return { factId: saved.factId, revision: saved.id, kind: "EDIT", previousText: row.text.trim().length <= MEMORY_MAX ? row.text.trim() : undefined };
  });
}

/** REMOVE: the fact stops (IRRELEVANT); it stays restorable under Memory's Stopped, and UNDO here. */
export async function removePlaceFact(memory: AlfredMemory): Promise<PlaceFactUndo> {
  return writeAtomically(WRITE_TABLES, async () => {
    const ref = memory.reference;
    if (ref?.source === "PERSONAL_FACT") {
      const fact = await currentFact(ref.id);
      if (fact.id !== ref.revision) throw new Error("Memory changed elsewhere. Reopen this page before changing it.");
      const saved = await recordMemory({ factId: fact.factId, expectedPreviousId: fact.id, action: "IRRELEVANT" });
      return { factId: saved.factId, revision: saved.id, kind: "REMOVE" };
    }
    const row = await db.alfredMemories.get(memory.id);
    if (!row) throw new Error("FACT_NOT_FOUND: that fact is unavailable. Nothing changed.");
    const saved = await declineLegacyMemory(row);
    return { factId: saved.factId, revision: saved.id, kind: "REMOVE" };
  });
}

/** UNDO: a removed fact is restored; an edited one goes back to its old words. Refused if it changed again since. */
export async function undoPlaceFact(undo: PlaceFactUndo): Promise<void> {
  await writeAtomically(WRITE_TABLES, async () => {
    const fact = await currentFact(undo.factId);
    if (fact.id !== undo.revision) throw new Error("It changed again since, so nothing was undone.");
    if (undo.kind === "REMOVE") { await recordMemory({ factId: fact.factId, expectedPreviousId: fact.id, action: "RESTORED" }); return; }
    if (!undo.previousText) throw new Error("The old words are too long to put back. Edit the fact instead.");
    await recordMemory({ factId: fact.factId, expectedPreviousId: fact.id, action: "CORRECTED", statement: undo.previousText, topic: fact.topic });
  });
}
