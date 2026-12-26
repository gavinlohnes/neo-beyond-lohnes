import { afterEach, describe, expect, it } from "vitest";
import { CHECK_INS_NEEDED, deriveDelta, WORKOUTS_NEEDED } from "../../src/application/delta";
import { getYourNumbersView, readYourNumbers, resetYourNumbers, setYourNumber } from "../../src/application/yourNumbers";
import { isValidYourNumber, YOUR_NUMBER_DEFAULTS, YOUR_NUMBERS } from "../../src/domain/yourNumbers";
import { parseYourNumbersStore, YOUR_NUMBERS_KEY } from "../../src/persistence/yourNumbersValidation";
import { applySettingsBlock, parseSettingsBlock, readTravellingSettings, TRAVELLING_SETTINGS } from "../../src/persistence/settingsTransfer";
import type { DaySummary } from "../../src/engine/dayLedger";
import type { StateCheckIn } from "../../src/domain/common/types";

/** GRAYSON-YOUR-NUMBERS-001 part 1 (build order row 6). Invented data. */
afterEach(() => localStorage.clear());
const NOW = new Date(2026, 11, 26, 12);
const checkIns = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, beyondDayId: `d${i}`, recordedAt: new Date(2026, 11, i + 1).toISOString(), energy: 3, mood: 3 }) as unknown as StateCheckIn);
const summaries = (workouts: number) => [{ beyondDayId: "d0", startedAt: NOW.toISOString(), livedDayStart: NOW.toISOString(), work: { declared: "OFF" }, sleep: {}, workouts: Array.from({ length: workouts }, (_, i) => ({ id: `w${i}` })) }] as unknown as DaySummary[];
const topic = (k: ReturnType<typeof deriveDelta>, id: string) => k.topics.find((t) => t.id === id)!;

describe("the registry", () => {
  it("defaults are the constants Delta used before, and every default is a value he could set", () => {
    expect(CHECK_INS_NEEDED).toBe(7);
    expect(WORKOUTS_NEEDED).toBe(3);
    // Part 2 (row 8) added Sleep and Training; Delta's two stay as they were.
    expect(YOUR_NUMBER_DEFAULTS).toMatchObject({ checkInsBeforeLearning: 7, workoutsBeforeLearning: 3 });
    for (const d of YOUR_NUMBERS) {
      expect(isValidYourNumber(d.id, d.default)).toBe(true);
      expect(d.min).toBeLessThan(d.max);
    }
  });
});

describe("the store", () => {
  it("drops unknown ids and out-of-range or off-step values back to the default, never clamped", () => {
    const s = parseYourNumbersStore({ values: { checkInsBeforeLearning: 40, workoutsBeforeLearning: 2.5, nope: 3 }, changes: [{ id: "nope", from: 1, to: 2, at: NOW.toISOString() }, { id: "workoutsBeforeLearning", from: 3, to: 5, at: "x" }] });
    expect(s).toEqual({ values: {}, changes: [] });
    localStorage.setItem(YOUR_NUMBERS_KEY, JSON.stringify({ values: { checkInsBeforeLearning: 1 } }));
    expect(readYourNumbers()).toEqual(YOUR_NUMBER_DEFAULTS);
    localStorage.setItem(YOUR_NUMBERS_KEY, "{not json");
    expect(readYourNumbers()).toEqual(YOUR_NUMBER_DEFAULTS);
  });

  it("only his overrides are saved, with his changes; the default clears his override", () => {
    expect(setYourNumber("checkInsBeforeLearning", 10, NOW)).toBe(true);
    expect(JSON.parse(localStorage.getItem(YOUR_NUMBERS_KEY)!).values).toEqual({ checkInsBeforeLearning: 10 });
    expect(getYourNumbersView().lastChange.checkInsBeforeLearning).toEqual({ id: "checkInsBeforeLearning", from: 7, to: 10, at: NOW.toISOString() });
    expect(setYourNumber("checkInsBeforeLearning", 31)).toBe(false);
    expect(setYourNumber("checkInsBeforeLearning", 7)).toBe(true);
    expect(JSON.parse(localStorage.getItem(YOUR_NUMBERS_KEY)!).values).toEqual({});
    expect(getYourNumbersView().changed.size).toBe(0);
  });

  it("keeps the last 20 changes", () => {
    for (let i = 0; i < 25; i++) setYourNumber("checkInsBeforeLearning", 8 + (i % 2), new Date(NOW.getTime() + i * 1000));
    expect(JSON.parse(localStorage.getItem(YOUR_NUMBERS_KEY)!).changes).toHaveLength(20);
  });

  it("RESET puts back the exact default, RESET ALL clears every override, and UNDO brings his back", () => {
    setYourNumber("checkInsBeforeLearning", 12);
    setYourNumber("workoutsBeforeLearning", 6);
    const undoOne = resetYourNumbers(["checkInsBeforeLearning"])!;
    expect(readYourNumbers()).toEqual({ ...YOUR_NUMBER_DEFAULTS, checkInsBeforeLearning: 7, workoutsBeforeLearning: 6 });
    expect(undoOne()).toBe(true);
    expect(readYourNumbers()).toEqual({ ...YOUR_NUMBER_DEFAULTS, checkInsBeforeLearning: 12, workoutsBeforeLearning: 6 });
    const undoAll = resetYourNumbers()!;
    expect(readYourNumbers()).toEqual(YOUR_NUMBER_DEFAULTS);
    expect(resetYourNumbers()).toBeNull();
    expect(undoAll()).toBe(true);
    expect(readYourNumbers()).toEqual({ ...YOUR_NUMBER_DEFAULTS, checkInsBeforeLearning: 12, workoutsBeforeLearning: 6 });
  });
});

describe("Delta follows his numbers", () => {
  it("today's result with no override, his with one", () => {
    const base = deriveDelta({ sleeps: [], summaries: summaries(3), notes: [], checkIns: checkIns(7), now: NOW });
    expect(topic(base, "check-ins")).toMatchObject({ state: "KNOWN", need: 7 });
    expect(topic(base, "training")).toMatchObject({ state: "KNOWN", need: 3 });
    const mine = deriveDelta({ sleeps: [], summaries: summaries(3), notes: [], checkIns: checkIns(7), now: NOW, checkInsNeeded: 10, workoutsNeeded: 5 });
    expect(topic(mine, "check-ins")).toMatchObject({ state: "LEARNING", have: 7, need: 10 });
    expect(topic(mine, "training")).toMatchObject({ state: "LEARNING", have: 3, need: 5 });
  });
});

describe("it travels", () => {
  it("in the backup's settings block and settings transfer", () => {
    expect(TRAVELLING_SETTINGS["beyond.yourNumbers.v1"]).toBe("Your numbers");
    setYourNumber("workoutsBeforeLearning", 8, NOW);
    const block = readTravellingSettings();
    localStorage.clear();
    applySettingsBlock(parseSettingsBlock(JSON.parse(JSON.stringify(block)))!);
    expect(readYourNumbers().workoutsBeforeLearning).toBe(8);
    expect(getYourNumbersView().lastChange.workoutsBeforeLearning?.from).toBe(3);
  });
});
