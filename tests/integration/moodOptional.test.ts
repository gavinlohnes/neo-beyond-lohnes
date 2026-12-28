import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { applyAnyRestore } from "../../src/persistence/restore";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { assertCheckInAnswers, correctCheckIn } from "../../src/application/checkInCorrectionCommands";
import { getLatestCheckIn } from "../../src/application/queries";
import { deriveCapacity } from "../../src/engine/capacity";
import { draftCheckIn } from "../../src/engine/checkInDraft";
import { getRecordsExport } from "../../src/application/recordsExport";
import { readOperatorContext } from "../../src/application/operatorContext";
import { describeEvent } from "../../src/ui/screens/history/historyCopy";
import { describeChange } from "../../src/ui/screens/today/CheckInFix";
import { describeCheckInValues, isCheckInComplete } from "../../src/ui/screens/today/checkInFields";
import { explainRecommendation } from "../../src/ui/screens/today/recommendationCopy";
import { parseTool, REGISTRY } from "../../src/application/alfred/alfredTools";
import type { StateCheckIn } from "../../src/domain/common/types";

/** INSIDE-015 (owner pick 5b, Dec 25): mood is optional in the check-in. Invented data only. */
const NO_MOOD = { energy: 4, stress: 2, soreness: 1, alcoholUrge: 0 } as const;
const row = (values: Partial<StateCheckIn>): StateCheckIn => ({ id: "c", beyondDayId: "d", recordedAt: "2026-12-26T02:00:00.000Z", energy: 3, stress: 2, soreness: 1, alcoholUrge: 0, ...values } as StateCheckIn);

beforeEach(async () => {
  await db.open();
  await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
});
afterEach(() => { vi.useRealTimers(); });

describe("INSIDE-015 locked rule", () => {
  it("without mood, the two mood conditions don't apply and nothing else changes", () => {
    expect(deriveCapacity(row({}))).toEqual({ capacity: "GREEN", reasonCodes: ["no severe or constrained condition"] });
    expect(deriveCapacity(row({ energy: 2 }))).toEqual({ capacity: "YELLOW", reasonCodes: ["energy <= 2"] });
    expect(deriveCapacity(row({ stress: 5 }))).toEqual({ capacity: "RED", reasonCodes: ["stress == 5"] });
    // A given mood still counts exactly as before.
    expect(deriveCapacity(row({ mood: 1 }))).toEqual({ capacity: "RED", reasonCodes: ["mood == 1"] });
    expect(deriveCapacity(row({ mood: 2 }))).toEqual({ capacity: "YELLOW", reasonCodes: ["mood <= 2"] });
    expect(deriveCapacity(row({ mood: 4 })).capacity).toBe("GREEN");
  });

  it("answers check: mood may be left out, but a given mood must be 1 to 5", () => {
    expect(() => assertCheckInAnswers(NO_MOOD)).not.toThrow();
    expect(() => assertCheckInAnswers({ ...NO_MOOD, mood: 3 })).not.toThrow();
    expect(() => assertCheckInAnswers({ ...NO_MOOD, mood: 6 as 5 })).toThrow("Check-in mood must be 1–5.");
    expect(() => assertCheckInAnswers({ ...NO_MOOD, mood: 0 as 1 })).toThrow();
    expect(() => assertCheckInAnswers({ mood: 3, stress: 2, soreness: 1, alcoholUrge: 0 } as never)).toThrow("Check-in energy must be 1–5.");
  });

  it("SUBMIT needs the other four; the summary leaves out a mood not given", () => {
    expect(isCheckInComplete(NO_MOOD)).toBe(true);
    expect(isCheckInComplete({ energy: 4, stress: 2, mood: 3, soreness: 1 })).toBe(false);
    expect(describeCheckInValues(NO_MOOD)).toBe("Energy 4 · Stress 2 · Soreness 1 · Alcohol urge 0");
    expect(describeCheckInValues({ ...NO_MOOD, mood: 3 })).toBe("Energy 4 · Stress 2 · Mood 3 · Soreness 1 · Alcohol urge 0");
  });

  it("SAME AS LAST copies mood only if the last check-in had one", () => {
    const now = new Date("2026-12-26T04:00:00.000Z");
    expect(draftCheckIn(row({}), [], now)!.value).toEqual({ energy: 3, stress: 2, soreness: 1, alcoholUrge: 0 });
    expect("mood" in draftCheckIn(row({}), [], now)!.value).toBe(false);
    expect(draftCheckIn(row({ mood: 4 }), [], now)!.value.mood).toBe(4);
  });
});

describe("INSIDE-015 records and readers", () => {
  it("a check-in without mood saves with no mood, and TODAY's plan, History and the fix line show none", async () => {
    const day = await startDay();
    const { checkIn, recommendation } = await submitCheckIn(day.id, { ...NO_MOOD, energy: 2 });
    expect("mood" in checkIn).toBe(false);
    expect("mood" in (await getLatestCheckIn(day.id))!).toBe(false);
    expect(recommendation.kind).toBe("RECOVER");
    const why = explainRecommendation(recommendation, checkIn).join(" ");
    expect(why).toContain("energy");
    expect(why).not.toMatch(/mood/i);
    const event = (await db.events.where("type").equals("STATE_CHECKED_IN").toArray())[0]!;
    expect(describeEvent(event)).toBe("Check-in: energy 2, stress 2, soreness 1, urge 0.");
    expect(describeChange({ ...NO_MOOD }, { ...NO_MOOD, mood: 3 })).toBe("Mood 3");
    expect(describeChange({ ...NO_MOOD, mood: 3 }, { ...NO_MOOD })).toBe("Mood cleared");
  });

  it("a fix may leave mood out, and still refuses a mood out of range", async () => {
    const day = await startDay();
    const { checkIn } = await submitCheckIn(day.id, { ...NO_MOOD, mood: 2 });
    const fix = await correctCheckIn(checkIn.id, NO_MOOD);
    expect(fix.status).toBe("CORRECTED");
    expect("mood" in (await getLatestCheckIn(day.id))!).toBe(false);
    await expect(correctCheckIn((await getLatestCheckIn(day.id))!.id, { ...NO_MOOD, mood: 9 as 5 })).rejects.toThrow("Check-in mood must be 1–5.");
  });

  it("the records export leaves the mood cell empty; Delta's context says mood not given, never a number", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, NO_MOOD);
    const csv = await getRecordsExport("check-ins");
    const moodAt = csv.header.indexOf("mood");
    expect(csv.rows).toHaveLength(1);
    expect(csv.rows[0]![moodAt] ?? null).toBeNull();
    // Check-ins reach Delta only with personal on (EVOLUTION-002).
    const context = (await readOperatorContext({ purpose: "conversation", includePersonal: true })).text;
    expect(context).toMatch(/CHECK-IN TODAY: .* energy 4, stress 2, mood not given, soreness 1, alcohol urge 0\./);
  });

  it("Delta's check-in card takes no mood, refuses a bad one, and says nothing about it", () => {
    const card = parseTool("check_in", { energy: 3, stress: 2, soreness: 1, alcohol_urge: 0 });
    expect(card).toEqual({ kind: "check_in", energy: 3, stress: 2, soreness: 1, alcohol_urge: 0 });
    expect(REGISTRY.check_in.describe(card as never)).toBe("Check in · energy 3 · stress 2 · soreness 1 · urge 0");
    expect(parseTool("check_in", { energy: 3, stress: 2, mood: 7, soreness: 1, alcohol_urge: 0 })).toBeNull();
    expect(parseTool("check_in", { energy: 3, stress: 2, mood: 4, soreness: 1, alcohol_urge: 0 })).toMatchObject({ mood: 4 });
  });

  it("an old backup with moods restores unchanged", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, { ...NO_MOOD, mood: 3 });
    const file = new File([await db.export({ prettyJson: true })], "native-backup.json", { type: "application/json" });
    await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
    await applyAnyRestore(file);
    expect((await getLatestCheckIn(day.id))?.mood).toBe(3);
  });
});
