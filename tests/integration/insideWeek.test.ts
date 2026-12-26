import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { startDay } from "../../src/application/commands";
import { recordInside, voidInside } from "../../src/application/insideCommands";
import { getInsideWeek, summarizeInsideWeek } from "../../src/application/insideWeek";
import { getWeeklySummary } from "../../src/application/weeklyQueries";
import type { InsideEntry } from "../../src/domain/inside";

/** INSIDE round 2, pick 4: INSIDE THIS WEEK. Invented placeholder words and lines only. */
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); });
afterEach(() => { vi.useRealTimers(); });

const entry = (id: string, recordedAt: string, extra: Partial<InsideEntry>): InsideEntry =>
  ({ id, beyondDayId: "d", recordedAt, moment: "ANYTIME", schemaVersion: 1, ratings: {}, ...extra });

it("shows each row as a range of its own words, his words once each, and his lines, from the last 7 days only", () => {
  const now = new Date("2026-12-20T12:00:00Z");
  const week = summarizeInsideWeek([
    entry("old", "2026-12-10T12:00:00Z", { ratings: { anxiety: 4 }, words: ["placeholder-old"], note: "too old" }),
    entry("a", "2026-12-14T12:00:00Z", { ratings: { anxiety: 1, selfTalk: "UNSURE" }, words: ["Alpha", "beta"] }),
    entry("b", "2026-12-16T12:00:00Z", { ratings: { anxiety: 2, enjoyment: 2 }, words: ["alpha", "Gamma"], note: " a test line " }),
    entry("c", "2026-12-18T12:00:00Z", { ratings: { anxiety: "UNSURE", enjoyment: 2 }, goodMoment: "a test moment" }),
    entry("v", "2026-12-19T12:00:00Z", { ratings: { anxiety: 4 }, words: ["voided"], voidedAt: "2026-12-19T13:00:00Z" }),
  ], now);
  expect(week.rows).toEqual([
    { id: "anxiety", label: "Anxiety", range: "Light to Moderate, and not sure at times" },
    { id: "selfTalk", label: "Self-talk", range: "Not sure" },
    { id: "enjoyment", label: "Enjoyment", range: "Some" },
  ]);
  expect(week.words).toEqual(["Alpha", "beta", "Gamma"]);
  expect(week.lines.map((l) => [l.kind, l.text])).toEqual([["note", "a test line"], ["good", "a test moment"]]);
  expect(week.empty).toBe(false);
  // No number, score, count or direction in anything shown.
  expect(JSON.stringify([week.rows, week.words])).not.toMatch(/\d|score|average|trend|up|down|↑|↓/i);
});

it("reads the saved entries, skips taken-out ones, and keeps his words out of the weekly summary", async () => {
  vi.setSystemTime(new Date(2026, 11, 18, 20));
  await startDay();
  await recordInside("ANYTIME", {}, undefined, { words: ["placeholder"], note: "invented line" });
  const gone = (await recordInside("START", { anxiety: 3 }))!;
  await voidInside(gone.id);
  const week = await getInsideWeek(new Date(2026, 11, 19, 6));
  expect(week.words).toEqual(["placeholder"]);
  expect(week.rows).toEqual([]);
  expect(week.lines.map((l) => l.text)).toEqual(["invented line"]);
  expect(JSON.stringify(await getWeeklySummary(new Date(2026, 11, 19, 6)))).not.toContain("invented line");
});

it("says there's nothing when the week has no INSIDE entries", () => {
  expect(summarizeInsideWeek([], new Date("2026-12-20T12:00:00Z")).empty).toBe(true);
});
