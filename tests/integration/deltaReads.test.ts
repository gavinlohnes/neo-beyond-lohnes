import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { db } from "../../src/persistence/db";
import { startDay, submitCheckIn, logWater } from "../../src/application/commands";
import { runReadTool } from "../../src/application/alfred/alfredActions";
import { recordMemory } from "../../src/application/memory";
import { saveQuitHabit, logUrge } from "../../src/application/quitCommands";
import { createDecisionJournalEntry } from "../../src/application/journalCommands";
import { readOperatorContext, readPersonalSources } from "../../src/application/operatorContext";
import { buildAlfredContext } from "../../src/application/alfred/alfredContext";
import { getDays, searchRecords } from "../../src/application/alfred/alfredSearch";
import { DELTA_READS, findRow, keptOut, mayRead, mayToolRead, stateOf, type DeltaReadRow } from "../../src/domain/deltaReads";
import { DELTA_READS_KEY, getDeltaReads, setDeltaRead } from "../../src/application/deltaReadsSettings";
import { TRAVELLING_SETTINGS } from "../../src/persistence/settingsTransfer";
import * as queries from "../../src/application/queries";

/** GRAYSON-DELTA-READS-001 slice A + sensitive addendum. Invented placeholder data only. */
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 10, 1, 17)); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

async function seed() {
  const day = await startDay();
  await submitCheckIn(day.id, { energy: 3, stress: 3, mood: 3, soreness: 1, alcoholUrge: 1 });
  await saveQuitHabit({ name: "Placeholder habit" });
  await logUrge(day.id, "OTHER");
  await createDecisionJournalEntry({ title: "Placeholder decision", decision: "Pick placeholder" });
  await recordMemory({ dayId: day.id, factId: "c1", kind: "CONSTRAINT", statement: "Placeholder statement.", expectedPreviousId: null, action: "CREATED" });
  return day;
}
const conversation = async (includePersonal: boolean) => (await readOperatorContext({ purpose: "conversation", includePersonal })).text;

describe("the registry", () => {
  it("names every read in operatorContext.ts with a registered row", () => {
    const source = readFileSync("src/application/operatorContext.ts", "utf8");
    const calls = [...source.matchAll(/await read\(\s*(\[[^\]]*\]|"[^"]*")/g)].map((m) => m[1]!);
    expect(calls.length).toBeGreaterThanOrEqual(25);
    for (const call of calls) for (const id of call.match(/"([^"]+)"/g)!.map((q) => q.slice(1, -1))) expect(findRow(id), id).toBeDefined();
    // No read without an id: every `read(` is one of the calls above.
    expect((source.match(/await read\(/g) ?? []).length).toBe(calls.length);
  });
  it("has unique ids, offers each default, and no sensitive row without Never as its default", () => {
    expect(new Set(DELTA_READS.map((r) => r.id)).size).toBe(DELTA_READS.length);
    for (const r of DELTA_READS) {
      expect(r.states, r.id).toContain(r.default);
      if (r.sensitive) { expect(r.default, r.id).toBe("NEVER"); expect(r.states, r.id).not.toContain("ALWAYS"); }
    }
    // Addendum rule 1 and 5: nothing that exists today is sensitive, and no sensitive row ships yet.
    expect(DELTA_READS.filter((r) => r.sensitive)).toEqual([]);
  });
  it("a sensitive row: Never by default, never Always, never in automatic runs, tools only with personal on", () => {
    const row: DeltaReadRow = { id: "placeholder", label: "Placeholder", sends: "x", group: "Check-ins", default: "NEVER", sensitive: true, states: ["PERSONAL", "NEVER"] };
    expect(stateOf(row, {})).toBe("NEVER");
    expect(stateOf(row, { placeholder: "ALWAYS" })).toBe("NEVER");
    const open = { placeholder: "PERSONAL" as const };
    expect(mayRead(row, { purpose: "automatic", includePersonal: true, stored: open })).toBe(false);
    expect(mayRead(row, { purpose: "conversation", includePersonal: false, stored: open })).toBe(false);
    expect(mayRead(row, { purpose: "conversation", includePersonal: true, stored: open })).toBe(true);
    expect(mayToolRead(row, false, open)).toBe(false);
    expect(mayToolRead(row, true, open)).toBe(true);
    expect(mayToolRead(row, true, {})).toBe(false);
  });
});

describe("his choices", () => {
  it("stores only changed rows, returns the old state for UNDO, refuses states a row doesn't offer, and travels", () => {
    expect(getDeltaReads()).toEqual({});
    // EVOLUTION pick B3: Check-ins default to "When I include personal".
    expect(setDeltaRead("check_in", "NEVER")).toBe("PERSONAL");
    expect(getDeltaReads()).toEqual({ check_in: "NEVER" });
    expect(setDeltaRead("check_in", "PERSONAL")).toBe("NEVER");
    expect(localStorage.getItem(DELTA_READS_KEY)).toBeNull();
    expect(() => setDeltaRead("shot_log", "ALWAYS")).toThrow("DELTA_READ_STATE_NOT_OFFERED");
    expect(() => setDeltaRead("nope", "NEVER")).toThrow("DELTA_READ_UNKNOWN");
    localStorage.setItem(DELTA_READS_KEY, JSON.stringify({ rows: { check_in: "SOMETIMES", quit: "NEVER", shot_log: "ALWAYS" } }));
    expect(getDeltaReads()).toEqual({ quit: "NEVER" });
    localStorage.setItem(DELTA_READS_KEY, "{broken");
    expect(getDeltaReads()).toEqual({});
    expect(TRAVELLING_SETTINGS[DELTA_READS_KEY]).toBe("What Delta may read");
  });
});

describe("what Delta gets", () => {
  it("Never: the read isn't made, the catalog says he kept it out, and tools can't reach it either", async () => {
    const day = await seed();
    const spy = vi.spyOn(queries, "getLatestCheckIn");
    // EVOLUTION pick B3: by default the check-in reaches Delta only with personal on, never in automatic runs.
    expect(await conversation(false)).not.toContain("CHECK-IN TODAY");
    expect(await buildAlfredContext()).not.toContain("CHECK-IN TODAY");
    expect(await conversation(true)).toContain("CHECK-IN TODAY");
    expect(spy).toHaveBeenCalled(); spy.mockClear();
    setDeltaRead("check_in", "NEVER");
    const context = await readOperatorContext({ purpose: "conversation", includePersonal: true });
    expect(spy).not.toHaveBeenCalled();
    expect(context.text).not.toContain("CHECK-IN TODAY");
    expect(context.text).toContain("KEPT OUT BY HIM: Check-ins.");
    expect(context.coverage.find((c) => c.category === "Check-in")).toMatchObject({ state: "excluded", reason: "OWNER" });
    expect(context.text).toContain("Check-in: excluded by him (0/0)");
    expect(await buildAlfredContext()).not.toContain("CHECK-IN TODAY");
    expect(await searchRecords("STATE_CHECKED_IN", 30, true)).toContain("No records match");
    const days = await getDays("2026-11-01", "2026-11-01", true);
    expect(days).toContain("check-in not shared");
    expect((await conversation(false))).toContain("check-in not shared");
    expect(day.id).toBeTruthy();
  });

  it("When I include personal: only with the Delta sheet's personal switch on, never in automatic runs", async () => {
    await seed();
    setDeltaRead("quit", "PERSONAL");
    expect(await conversation(false)).not.toContain("QUIT TRACKER");
    expect(await conversation(false)).toContain("quit tracker not shared");
    expect(await conversation(true)).toContain("QUIT TRACKER (Placeholder habit)");
    expect(await buildAlfredContext()).not.toContain("QUIT TRACKER");
    expect(await conversation(false)).not.toContain("KEPT OUT BY HIM");
    expect(await searchRecords("URGE_LOGGED", 30, false)).toContain("No records match");
    expect(await searchRecords("URGE_LOGGED", 30, true)).toContain("URGE_LOGGED");
  });

  it("addendum rule 6: journal entries reach search today; the Decision journal row now gates them", async () => {
    await seed();
    expect(await searchRecords("Placeholder decision", 30, false)).toContain("DECISION_JOURNAL_CREATED");
    setDeltaRead("decision_journal", "PERSONAL");
    expect(await searchRecords("Placeholder decision", 30, false)).toContain("No records match");
    expect(await searchRecords("Placeholder decision", 30, true)).toContain("DECISION_JOURNAL_CREATED");
    setDeltaRead("decision_journal", "NEVER");
    expect(await searchRecords("Placeholder decision", 30, true)).toContain("No records match");
  });

  it("Never on his statements keeps them out of the personal opt-in and its preview", async () => {
    await seed();
    expect(await conversation(true)).toContain("Placeholder statement.");
    setDeltaRead("statements", "NEVER");
    expect(await conversation(true)).not.toContain("Placeholder statement.");
    expect(await readPersonalSources()).toEqual([]);
    expect(keptOut(getDeltaReads()).map((r) => r.id)).toEqual(["statements"]);
  });

  it("local inspection still reads rows that are only personal, and nothing writes", async () => {
    await seed();
    setDeltaRead("quit", "PERSONAL");
    const before = await Promise.all(db.tables.map(async (t) => [t.name, await t.toArray()]));
    expect((await readOperatorContext({ purpose: "local", includePersonal: true })).text).toContain("QUIT TRACKER");
    expect(await Promise.all(db.tables.map(async (t) => [t.name, await t.toArray()]))).toEqual(before);
  });

  it("Never on Food: day lines, day reads and the entries tool keep food out too", async () => {
    const day = await seed();
    await logWater(day.id, 12);
    expect(await runReadTool("day_entries", {}, true)).toContain("WATER");
    setDeltaRead("food", "NEVER");
    expect(await runReadTool("day_entries", {}, true)).toContain("He keeps food out");
    const days = await getDays("2026-11-01", "2026-11-01", true);
    expect(days).toContain("food not shared"); expect(days).not.toContain("water 12 oz");
    const text = await conversation(true);
    expect(text).toContain("food not shared"); expect(text).not.toContain("FOOD TODAY");
    expect(await searchRecords("WATER_LOGGED", 30, true)).toContain("No records match");
  });

  it("Shot log kept out is never named to Delta (its own brief: nothing about shots when off)", async () => {
    await seed();
    setDeltaRead("shot_log", "NEVER");
    expect(await conversation(true)).not.toMatch(/shot/i);
    expect(await buildAlfredContext()).not.toMatch(/shot/i);
    expect(keptOut(getDeltaReads())).toEqual([]);
  });
});
