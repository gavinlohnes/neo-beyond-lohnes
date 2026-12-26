import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { startDay } from "../../src/application/commands";
import { recordInside, voidInside } from "../../src/application/insideCommands";
import { saveSessionNote } from "../../src/application/sessionNoteCommands";
import { markToolUsed, saveToolCard } from "../../src/application/toolCardCommands";
import { localDayOf, readSummarySources } from "../../src/application/sessionSummaryQueries";
import { buildSessionSummary, SUMMARY_PARTS, type SummaryPart } from "../../src/domain/sessionSummary";
import { db } from "../../src/persistence/db";

/** INSIDE-006: the summary he builds. Invented placeholder words only. */
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });
const build = async (from: string, to: string, parts: SummaryPart[]) => buildSessionSummary({ from, to, parts: new Set(parts), ...(await readSummarySources()), dayOf: localDayOf });

async function seed() {
  vi.setSystemTime(new Date(2026, 10, 2, 17));
  const day = await startDay();
  await recordInside("CLOSE", { selfTalk: 3, enjoyment: "UNSURE" }, day.id, { goodMoment: "Placeholder moment" });
  vi.setSystemTime(new Date(2026, 10, 3, 9));
  await recordInside("ANYTIME", {}, day.id, { words: ["Word1", "Word2"], note: "Placeholder line" });
  const gone = (await recordInside("ANYTIME", {}, day.id, { words: ["Gone"] }))!;
  await voidInside(gone.id);
  const card = await saveToolCard({ kind: "LIST", name: "Card A", items: ["Line 1"] });
  await markToolUsed(card.id); await markToolUsed(card.id);
  await saveSessionNote({ sessionOn: "2026-11-04", text: "Placeholder session note", photos: [{ image: new Blob([new Uint8Array([1])], { type: "image/jpeg" }), width: 1, height: 1 }] });
  vi.setSystemTime(new Date(2026, 10, 20, 9));
  await recordInside("ANYTIME", {}, day.id, { words: ["Later"] });
}

it("every part starts off; only what he ticks goes in, day by day in his own words, with no totals", async () => {
  await seed();
  expect(await build("2026-11-01", "2026-11-14", [])).toBe("");
  const all = await build("2026-11-01", "2026-11-14", SUMMARY_PARTS.map((p) => p.id));
  expect(all).toBe([
    "Sun, Nov 1, 2026 to Sat, Nov 14, 2026", "",
    "Mon, Nov 2", "- Self-talk: Fair; Enjoyment: Not sure (looking back)", "- Good moment: Placeholder moment", "",
    "Tue, Nov 3", "- Words: Word1, Word2", "- Line: Placeholder line", "- Used: Card A", "",
    "Wed, Nov 4", "- Note: Placeholder session note", "- A photo with this note (not included here)",
  ].join("\n"));
  expect(all).not.toMatch(/Gone|Later|average|total|score|streak/i);
  const wordsOnly = await build("2026-11-01", "2026-11-14", ["words"]);
  expect(wordsOnly).toBe("Sun, Nov 1, 2026 to Sat, Nov 14, 2026\n\nTue, Nov 3\n- Words: Word1, Word2");
  expect(await build("2026-11-05", "2026-11-10", ["words", "notes"])).toBe("");
});

it("free-text parts are marked as such, and reading the sources writes nothing", async () => {
  expect(SUMMARY_PARTS.filter((p) => p.freeText).map((p) => p.id)).toEqual(["bring", "lines", "goodMoments", "notes", "aboutUs", "tools"]);
  await seed();
  const before = await db.events.count();
  await readSummarySources();
  expect(await db.events.count()).toBe(before);
});
