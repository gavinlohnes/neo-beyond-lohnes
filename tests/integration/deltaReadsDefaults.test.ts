import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { startDay, logWater, recordRecommendation, submitCheckIn } from "../../src/application/commands";
import { createObligation } from "../../src/application/intentCommands";
import { createRoutine } from "../../src/application/routineCommands";
import { recordMemory } from "../../src/application/memory";
import { saveQuitHabit, logUrge } from "../../src/application/quitCommands";
import { createDecisionJournalEntry } from "../../src/application/journalCommands";
import { readOperatorContext } from "../../src/application/operatorContext";
import { buildAlfredContext } from "../../src/application/alfred/alfredContext";
import { getDays, searchRecords } from "../../src/application/alfred/alfredSearch";

/**
 * GRAYSON-DELTA-READS-001 slice A guard: with nothing saved on What Delta reads, everything Delta gets is
 * byte-for-byte what master built before the registry existed. The snapshot was written by this same file run on
 * master 41890c9 (before any slice A change). Invented placeholder data only.
 */
let n = 0;
beforeEach(() => {
  n = 0;
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 10, 1, 17));
  vi.spyOn(globalThis.crypto, "randomUUID").mockImplementation(() => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}` as `${string}-${string}-${string}-${string}-${string}`);
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

async function seed() {
  const day = await startDay();
  const { recommendation } = await submitCheckIn(day.id, { energy: 3, stress: 3, mood: 3, soreness: 1, alcoholUrge: 1 });
  await recordRecommendation(day.id, recommendation);
  await logWater(day.id, 12);
  await createObligation({ title: "Placeholder task" });
  await createRoutine({ title: "Placeholder routine", moment: "BEFORE_SHIFT", steps: ["Step one"] });
  await recordMemory({ dayId: day.id, factId: "c1", kind: "CONSTRAINT", statement: "Placeholder statement.", expectedPreviousId: null, action: "CREATED" });
  await db.alfredMemories.add({ id: "legacy-1", text: "Placeholder remembered fact", topic: "OTHER", savedAt: new Date().toISOString() });
  await db.dailyNotes.put({ dayId: day.id, text: "Placeholder daily note.", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
  await saveQuitHabit({ name: "Placeholder habit" });
  await logUrge(day.id, "OTHER");
  await createDecisionJournalEntry({ title: "Placeholder decision", decision: "Pick placeholder" });
  return day;
}

it("with nothing saved, every context, search and day read is what master built", async () => {
  await seed();
  const out = {
    conversation: (await readOperatorContext({ purpose: "conversation", includePersonal: false })).text,
    personal: (await readOperatorContext({ purpose: "conversation", includePersonal: true })).text,
    local: (await readOperatorContext({ purpose: "local", includePersonal: true })).text,
    automatic: await buildAlfredContext(),
    searchOff: await searchRecords("placeholder", 30, false),
    searchOn: await searchRecords("placeholder", 30, true),
    days: await getDays("2026-11-01", "2026-11-01"),
  };
  await expect(JSON.stringify(out, null, 2)).toMatchFileSnapshot("./__snapshots__/deltaReadsDefaults.json");
});
