import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { startDay } from "../../src/application/commands";
import { archiveToolCard, getToolCards, markToolUsed, restoreToolCard, saveToolCard, setToolCardPinned } from "../../src/application/toolCardCommands";
import { readOperatorContext } from "../../src/application/operatorContext";
import { buildAlfredContext } from "../../src/application/alfred/alfredContext";
import { searchRecords } from "../../src/application/alfred/alfredSearch";
import { exportNativeBackup, applyRestore } from "../../src/persistence/backup";
import { applyAnyRestore } from "../../src/persistence/restore";

/** INSIDE-002: his own tool cards. Invented placeholder words only. */
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 10, 1, 17)); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

it("ships empty, saves and edits only what he typed, pins, puts away with UNDO, and keeps only the time of USED", async () => {
  expect(await getToolCards()).toEqual([]);
  await expect(saveToolCard({ kind: "STEPS", name: "  ", items: ["x"] })).rejects.toThrow("Give the card a name.");
  await expect(saveToolCard({ kind: "STEPS", name: "Card A", items: [" ", ""] })).rejects.toThrow("Write at least one line.");
  const a = await saveToolCard({ kind: "STEPS", name: " Card A ", when: "", items: ["Step one", "", " Step two "] });
  expect(a).toMatchObject({ name: "Card A", items: ["Step one", "Step two"], pinned: false });
  expect(a.when).toBeUndefined();
  vi.setSystemTime(new Date(2026, 10, 1, 18));
  const b = await saveToolCard({ kind: "LIST", name: "Card B", when: "Placeholder moment", items: ["Line 1"] });
  expect((await getToolCards()).map((c) => c.name)).toEqual(["Card B", "Card A"]);
  await setToolCardPinned(a.id, true);
  expect((await getToolCards()).map((c) => c.name)).toEqual(["Card A", "Card B"]);
  const edited = await saveToolCard({ kind: "PROMPTS", name: "Card B2", items: ["Question 1?"] }, b.id);
  expect(edited).toMatchObject({ id: b.id, kind: "PROMPTS", name: "Card B2", items: ["Question 1?"], createdAt: b.createdAt });
  expect(edited.when).toBeUndefined();
  await archiveToolCard(a.id);
  expect((await getToolCards()).map((c) => c.id)).toEqual([b.id]);
  expect((await getToolCards(true)).map((c) => c.id)).toEqual([a.id]);
  await restoreToolCard(a.id);
  expect(await getToolCards()).toHaveLength(2);
  const at = await markToolUsed(a.id);
  expect((await db.toolCards.get(a.id))?.lastUsedAt).toBe(at);
  const events = await db.events.where("type").anyOf(["TOOL_CARD_SAVED", "TOOL_CARD_ARCHIVED", "TOOL_CARD_RESTORED", "TOOL_USED"]).toArray();
  expect(events.length).toBe(7);
  for (const e of events) expect(JSON.stringify(e.payload)).not.toMatch(/Card|Step|Line|Question|Placeholder/);
});

it("Delta never reads them: context, automatic brief and search are unchanged", async () => {
  await startDay();
  const before = [(await readOperatorContext({ purpose: "conversation", includePersonal: true })).text, await buildAlfredContext()];
  const card = await saveToolCard({ kind: "LIST", name: "Placeholder card", items: ["Placeholder line"] });
  await markToolUsed(card.id);
  expect([(await readOperatorContext({ purpose: "conversation", includePersonal: true })).text, await buildAlfredContext()]).toEqual(before);
  expect(await searchRecords("Placeholder", 30, true)).toContain("No records match");
  expect(await searchRecords("TOOL_USED", 30, true)).toContain("No records match");
});

it("travels in the phone's own backup, and a legacy restore clears them (replace-only)", async () => {
  await saveToolCard({ kind: "LIST", name: "Card A", items: ["Line 1"] });
  const blob = await exportNativeBackup(false);
  await db.toolCards.clear();
  await applyRestore(new File([await blob.text()], "backup.json", { type: "application/json" }));
  expect((await getToolCards()).map((c) => c.name)).toEqual(["Card A"]);
  const legacy = { format: "BEYOND_BACKUP", formatVersion: 1, exportedAt: "2026-10-19T00:00:00Z", appVersion: "synthetic", dataSchemaVersion: 3,
    payload: { meta: [], beyondDays: [], events: [], recommendations: [], outcomes: [], workoutSessions: [], performedSets: [] } };
  await applyAnyRestore(new File([JSON.stringify(legacy)], "synthetic-legacy.json"));
  expect(await db.toolCards.count()).toBe(0);
});
