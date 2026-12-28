import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { startDay } from "../../src/application/commands";
import { getRecentWords, recordInside } from "../../src/application/insideCommands";
import { getWordFamilies, resetWordFamilies, setWordFamilies, INSIDE_WORDS_KEY } from "../../src/application/insideSettings";
import { STARTER_WORDS, cleanWordFamilies, cleanWords } from "../../src/domain/inside";
import { readOperatorContext } from "../../src/application/operatorContext";
import { buildAlfredContext } from "../../src/application/alfred/alfredContext";
import { searchRecords } from "../../src/application/alfred/alfredSearch";
import { TRAVELLING_SETTINGS } from "../../src/persistence/settingsTransfer";

/** INSIDE-003: feeling words. Invented placeholder words in tests that edit the list. */
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 10, 1, 17)); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

it("saves up to three distinct words and one line as an anytime entry; words alone are enough", async () => {
  const day = await startDay();
  expect(await recordInside("ANYTIME", {}, day.id, { words: [], note: "  " })).toBeNull();
  const e = (await recordInside("ANYTIME", {}, day.id, { words: [" Word1 ", "word1", "Word2", "Word3", "Word4"], note: " Line " }))!;
  expect(e).toMatchObject({ moment: "ANYTIME", ratings: {}, words: ["Word1", "Word2", "Word3"], note: "Line" });
  expect(JSON.stringify((await db.events.where("type").equals("INSIDE_RECORDED").toArray())[0]!.payload)).not.toMatch(/Word|Line/);
  vi.setSystemTime(new Date(2026, 10, 1, 18));
  await recordInside("ANYTIME", {}, day.id, { words: ["Word4", "Word2"] });
  expect(await getRecentWords()).toEqual(["Word4", "Word2", "Word1", "Word3"]);
});

it("the word list starts as the starter list, takes his edits, refuses an unusable one, resets, and travels", () => {
  expect(getWordFamilies()).toEqual(STARTER_WORDS);
  expect(STARTER_WORDS.length).toBe(8);
  expect(setWordFamilies([{ name: " Kind A ", words: [" one ", "One", "", "two"] }, { name: "", words: ["x"] }])).toBe(true);
  expect(getWordFamilies()).toEqual([{ name: "Kind A", words: ["one", "two"] }]);
  expect(setWordFamilies([{ name: "Kind B", words: [] }])).toBe(false);
  expect(getWordFamilies()).toEqual([{ name: "Kind A", words: ["one", "two"] }]);
  localStorage.setItem(INSIDE_WORDS_KEY, "{broken");
  expect(getWordFamilies()).toEqual(STARTER_WORDS);
  resetWordFamilies();
  expect(localStorage.getItem(INSIDE_WORDS_KEY)).toBeNull();
  expect(TRAVELLING_SETTINGS[INSIDE_WORDS_KEY]).toBe("Feeling words");
  expect(cleanWordFamilies("nope")).toBeNull();
  expect(cleanWords(["a", 3, "b", "A", "c", "d"])).toEqual(["a", "b", "c"]);
});

it("Delta never sees his words or line", async () => {
  const day = await startDay();
  const before = [(await readOperatorContext({ purpose: "conversation", includePersonal: true })).text, await buildAlfredContext()];
  await recordInside("ANYTIME", {}, day.id, { words: ["Placeholderword"], note: "Placeholder line" });
  expect([(await readOperatorContext({ purpose: "conversation", includePersonal: true })).text, await buildAlfredContext()]).toEqual(before);
  expect(await searchRecords("Placeholderword", 30, true)).toContain("No records match");
});

it("an Anytime entry joins the active day, else the latest one, and starts no day", async () => {
  const { insideDayId } = await import("../../src/application/insideCommands");
  const { endDay } = await import("../../src/application/commands");
  expect(await insideDayId()).toBeNull();
  const day = await startDay();
  expect(await insideDayId()).toBe(day.id);
  await endDay(day.id);
  const before = await db.beyondDays.count();
  expect(await insideDayId()).toBe(day.id);
  expect(await db.beyondDays.count()).toBe(before);
});
