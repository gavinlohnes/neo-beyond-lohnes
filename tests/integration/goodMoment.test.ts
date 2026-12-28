import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { startDay } from "../../src/application/commands";
import { getInsideEntries, recordInside } from "../../src/application/insideCommands";
import { NOTE_MAX } from "../../src/domain/inside";
import { readOperatorContext } from "../../src/application/operatorContext";
import { buildAlfredContext } from "../../src/application/alfred/alfredContext";
import { searchRecords } from "../../src/application/alfred/alfredSearch";

/** INSIDE-004: one good moment at the Close, optional and private. Invented placeholder text only. */
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 10, 2, 6)); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

it("a good moment alone is enough to save a Close entry; blank is nothing; it is trimmed and bounded", async () => {
  const day = await startDay();
  expect(await recordInside("CLOSE", {}, day.id, { goodMoment: "   " })).toBeNull();
  const e = (await recordInside("CLOSE", {}, day.id, { goodMoment: "  Placeholder moment  " }))!;
  expect(e).toMatchObject({ moment: "CLOSE", ratings: {}, goodMoment: "Placeholder moment" });
  vi.setSystemTime(new Date(2026, 10, 2, 7));
  const long = (await recordInside("CLOSE", { enjoyment: 3 }, day.id, { goodMoment: "x".repeat(NOTE_MAX + 50) }))!;
  expect(long.goodMoment!.length).toBe(NOTE_MAX);
  expect((await getInsideEntries()).length).toBe(2);
  const payloads = (await db.events.where("type").equals("INSIDE_RECORDED").toArray()).map((ev) => JSON.stringify(ev.payload));
  expect(payloads.join(" ")).not.toMatch(/Placeholder|xxxx/);
});

it("Delta never sees the good moment", async () => {
  const day = await startDay();
  const before = [(await readOperatorContext({ purpose: "conversation", includePersonal: true })).text, await buildAlfredContext()];
  await recordInside("CLOSE", {}, day.id, { goodMoment: "Placeholdermoment line" });
  expect([(await readOperatorContext({ purpose: "conversation", includePersonal: true })).text, await buildAlfredContext()]).toEqual(before);
  expect(await searchRecords("Placeholdermoment", 30, true)).toContain("No records match");
});
