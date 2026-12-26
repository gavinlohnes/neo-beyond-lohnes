import { afterEach, describe, expect, it } from "vitest";
import { readYourNumbers, resetYourNumbers, setYourNumber, trainingNumbersOf } from "../../src/application/yourNumbers";
import { YOUR_NUMBER_DEFAULTS, yourNumberConflict, yourNumberWords } from "../../src/domain/yourNumbers";
import { parseYourNumbersStore, YOUR_NUMBERS_KEY } from "../../src/persistence/yourNumbersValidation";
import { applySettingsBlock, parseSettingsBlock, readTravellingSettings } from "../../src/persistence/settingsTransfer";
import { AMBER_HARD_SESSIONS_AT_LEAST, AMBER_SLEEP_UNDER_MINUTES, deriveSystemStatus, HARD_SESSIONS_WINDOW_DAYS, RED_SLEEP_UNDER_MINUTES } from "../../src/application/systemStatus";
import { DELOAD_FRACTION, evaluateProgression, RE_ENTRY_DAYS, RE_ENTRY_FRACTION } from "../../src/engine/progression";
import { deloadStall, STALL_SESSIONS, type ExerciseSession } from "../../src/engine/stall";
import { SHORT_SLEEP_NIGHTS } from "../../src/engine/sleepStreak";
import { SHORT_SLEEP_MINUTES } from "../../src/engine/findings";
import { DEFAULT_REST_SECONDS, restSecondsFor } from "../../src/application/restMemory";
import { TRAIN_RULE, trainRule } from "../../src/application/coachCards";
import { describeProgressionAdvisory } from "../../src/ui/screens/train/trainCopy";
import type { ExercisePrescription, PerformedSet } from "../../src/domain/workout/types";
import { shortNightsIn } from "../../src/application/orientation";
import { say } from "../../src/application/deltaVoice";
import { describeRedraftReason } from "../../src/application/workRunRedraft";
import { buildBlockReview, type BlockReviewInput } from "../../src/engine/blockReview";
import { DEFAULT_BLOCK_SETTINGS } from "../../src/domain/workout/trainingBlock";
import { suggestSessionVariant } from "../../src/engine/trainSuggestion";
import { describeTraceLabel } from "../../src/ui/screens/today/recommendationCopy";
import { describeVariantSuggestion } from "../../src/ui/screens/train/trainCopy";

/** GRAYSON-YOUR-NUMBERS-001 part 2 (build order row 8): Sleep and Training. Invented data. */
afterEach(() => localStorage.clear());
const LEG_PRESS: ExercisePrescription = { exerciseId: "leg-press", name: "Leg Press", sets: 3, repRangeLow: 8, repRangeHigh: 12, incrementLbs: 10 };
const now = new Date(2026, 11, 26, 9);
const DAY = 86_400_000;
const sets = (entries: [number, number][]): PerformedSet[] => entries.map(([weight, reps], i) => ({
  id: `s${i}`, beyondDayId: "d", sessionId: "x", exerciseId: "leg-press", setNumber: i + 1, weight, reps, skipped: false,
  recordedAt: new Date(2026, 11, 25, 7, i).toISOString(),
}));
const TOP = sets([[270, 12], [270, 12], [270, 12]]);
const MID = sets([[270, 10], [270, 10], [270, 10]]);
const run = (tops: number[]): ExerciseSession[] => tops.map((topWeight, i) => ({ t: now.getTime() - (tops.length - i) * 3 * DAY, topWeight, record: false }));

describe("the defaults are today's constants", () => {
  it("every Engine and status constant reads from the registry, at the value it had", () => {
    expect([SHORT_SLEEP_NIGHTS, SHORT_SLEEP_MINUTES, STALL_SESSIONS, RE_ENTRY_DAYS, RE_ENTRY_FRACTION, DELOAD_FRACTION, DEFAULT_REST_SECONDS])
      .toEqual([2, 360, 4, 14, 0.9, 0.9, 90]);
    expect([RED_SLEEP_UNDER_MINUTES, AMBER_SLEEP_UNDER_MINUTES, HARD_SESSIONS_WINDOW_DAYS, AMBER_HARD_SESSIONS_AT_LEAST]).toEqual([240, 360, 4, 3]);
    expect(YOUR_NUMBER_DEFAULTS).toMatchObject({ shortSleepNights: 2, sleepFindingUnder: 360, statusAmberSleepUnder: 360, statusRedSleepUnder: 240,
      hardSessionsForAmber: 3, hardSessionsWindowDays: 4, stallSessions: 4, deloadPercent: 90, reEntryDays: 14, reEntryPercent: 90, startingRestSeconds: 90 });
  });

  it("with no number of his, the TRAIN rule words are exactly today's", () => {
    expect(TRAIN_RULE.RE_ENTRY).toBe("Re-entry: 14 or more days since this lift, so about 90% of the last load.");
    expect(TRAIN_RULE.DELOAD).toBe("Deload: 4 sessions in a row without a record, so about 90% of the stalled load, once.");
    expect(trainRule(readYourNumbers())).toEqual(TRAIN_RULE);
  });
});

describe("the status line", () => {
  const sleep = (minutes: number) => ({ mainSleepMinutes: minutes, checkIn: null, hardSessions: 0 });
  it("with amber at 5 h, a 5 h 30 m night isn't amber; at the default it is", () => {
    expect(deriveSystemStatus(sleep(330)).level).toBe("AMBER");
    expect(deriveSystemStatus(sleep(330), { amberSleepUnder: 300 }).level).toBe("GREEN");
    expect(deriveSystemStatus(sleep(270), { redSleepUnder: 285, amberSleepUnder: 300 }).level).toBe("RED");
  });
  it("hard sessions: his count and window", () => {
    expect(deriveSystemStatus({ mainSleepMinutes: 480, checkIn: null, hardSessions: 3 }).level).toBe("AMBER");
    const mine = deriveSystemStatus({ mainSleepMinutes: 480, checkIn: null, hardSessions: 3 }, { hardSessionsForAmber: 4, hardSessionsWindowDays: 6 });
    expect(mine).toEqual({ level: "GREEN", facts: [{ kind: "SLEEP", minutes: 480 }, { kind: "LOAD", sessions: 3, days: 6 }] });
  });
});

describe("training", () => {
  it("stall: four stalled sessions are no Deload at 5; five are", () => {
    expect(deloadStall(run([260, 270, 270, 270, 270]), now)).toEqual({ sessions: 4, topWeights: [270, 270, 270, 270] });
    expect(deloadStall(run([260, 270, 270, 270, 270]), now, 5)).toBeUndefined();
    const five = deloadStall(run([260, 270, 270, 270, 270, 270]), now, 5)!;
    expect(five.sessions).toBe(5);
    expect(evaluateProgression(LEG_PRESS, MID, { stall: five, numbers: { deloadFraction: 0.8 } })).toMatchObject({
      recommendation: "DELOAD", suggestedNextWeight: 210, reason: expect.stringContaining("about 80% of 270lb"),
    });
  });

  it("re-entry: his days and share; without them, the same result as before", () => {
    expect(evaluateProgression(LEG_PRESS, TOP, { daysSinceLastPerformed: 14, numbers: {} }))
      .toEqual(evaluateProgression(LEG_PRESS, TOP, { daysSinceLastPerformed: 14 }));
    expect(evaluateProgression(LEG_PRESS, TOP, { daysSinceLastPerformed: 14, numbers: { reEntryDays: 21 } }).recommendation).toBe("INCREASE");
    expect(evaluateProgression(LEG_PRESS, TOP, { daysSinceLastPerformed: 8, numbers: { reEntryDays: 7, reEntryFraction: 0.75 } })).toMatchObject({
      recommendation: "RE_ENTRY", suggestedNextWeight: 200, reason: "8 days since your last Leg Press — suggests 200lb (about 75% of 270lb) to start back.",
    });
  });

  it("the why says his number, and TRAIN's line says his share", () => {
    setYourNumber("stallSessions", 5);
    setYourNumber("deloadPercent", 85);
    expect(trainRule(readYourNumbers()).DELOAD).toBe("Deload: 5 sessions in a row without a record, your number, so about 85% (your number) of the stalled load, once.");
    expect(trainingNumbersOf()).toEqual({ stallSessions: 5, reEntryDays: 14, reEntryFraction: 0.9, deloadFraction: 0.85 });
    expect(describeProgressionAdvisory({ recommendation: "DELOAD", reason: "", lastWeight: 270, suggestedNextWeight: 220, stallTopWeights: [270, 270, 270, 270, 270] }))
      .toContain("last 5 sessions — suggests one lighter session at 220lb (about 85% of 270lb)");
  });

  it("starting rest: his number until an exercise has its own", () => {
    expect(restSecondsFor("leg-press")).toBe(90);
    setYourNumber("startingRestSeconds", 120);
    expect(restSecondsFor("leg-press")).toBe(120);
    expect(restSecondsFor(null)).toBe(120);
  });
});

describe("the red/amber pair", () => {
  it("red stays below amber: the setter refuses, the stepper says why", () => {
    expect(setYourNumber("statusRedSleepUnder", 360)).toBe(false);
    expect(yourNumberConflict("statusRedSleepUnder", 360, readYourNumbers())).toBe("Red stays below amber (6 h).");
    expect(setYourNumber("statusAmberSleepUnder", 300)).toBe(true);
    expect(yourNumberConflict("statusAmberSleepUnder", 240, readYourNumbers())).toBe("Amber stays above red (4 h).");
    expect(yourNumberWords("statusAmberSleepUnder", 345)).toBe("5 h 45 min");
  });

  it("a stored pair out of order falls back so the order holds; every reset keeps it", () => {
    expect(parseYourNumbersStore({ values: { statusRedSleepUnder: 345, statusAmberSleepUnder: 300 } }).values).toEqual({ statusAmberSleepUnder: 300 });
    expect(parseYourNumbersStore({ values: { statusRedSleepUnder: 345, statusAmberSleepUnder: 255 } }).values).toEqual({ statusAmberSleepUnder: 255 });
    setYourNumber("statusAmberSleepUnder", 480);
    setYourNumber("statusRedSleepUnder", 345);
    resetYourNumbers(["statusAmberSleepUnder"]);
    const v = readYourNumbers();
    expect(v.statusRedSleepUnder).toBeLessThan(v.statusAmberSleepUnder);
  });

  it("the numbers travel with settings transfer", () => {
    setYourNumber("stallSessions", 6);
    setYourNumber("statusAmberSleepUnder", 300);
    const block = parseSettingsBlock(JSON.parse(JSON.stringify(readTravellingSettings())))!;
    localStorage.clear();
    applySettingsBlock(block);
    expect(readYourNumbers()).toMatchObject({ stallSessions: 6, statusAmberSleepUnder: 300 });
    expect(JSON.parse(localStorage.getItem(YOUR_NUMBERS_KEY)!).values).toEqual({ stallSessions: 6, statusAmberSleepUnder: 300 });
  });
});

describe("the words follow his numbers", () => {
  it("short nights: three in a row, in every line that names the count", () => {
    expect(describeTraceLabel("shortSleepStreak")).toBe("Two short main sleeps");
    setYourNumber("shortSleepNights", 3);
    expect(describeTraceLabel("shortSleepStreak")).toBe("Three short main sleeps");
    expect(shortNightsIn("Capacity is good. Your last three main sleeps were below your usual range, so…")).toBe(3);
    expect(shortNightsIn("Capacity is good. Your last two main sleeps were below your usual range, so…")).toBe(2);
    expect(shortNightsIn("Capacity is good and there is planned work for today.")).toBe(0);
    expect(say("PLAIN", "DRAFT_RECOVER", { night: "", n: 3 })).toMatch(/^Three short sleeps\./);
    expect(say("PLAIN", "DRAFT_RECOVER", { night: "" })).toMatch(/^Two short sleeps\./);
    expect(describeRedraftReason({ kind: "SHORT_SLEEP", evidence: JSON.stringify([1, 2, 3]), firstIssuedAt: "" }))
      .toBe("Three short main sleeps in a row were counted in BEYOND's guidance after this note was saved.");
    expect(suggestSessionVariant("GREEN", true, 3).reason).toBe("GREEN capacity; your last three main sleeps were below your usual range.");
    expect(suggestSessionVariant("GREEN", true).reason).toBe("GREEN capacity; your last two main sleeps were below your usual range.");
    expect(describeVariantSuggestion(suggestSessionVariant("GREEN", true, 3))).toContain("your last three main sleeps were below");
  });

  it("stall count in the block review; hard-session days on the status line", () => {
    const base: BlockReviewInput = {
      settings: DEFAULT_BLOCK_SETTINGS, focus: [], sessions: { done: 12, planned: 15, skippedByWeekday: {}, weeksRun: 5 },
      mainLifts: [], weight: null, focusSets: [],
      stalls: [{ routineId: "r", routineName: "Workout A", exerciseId: "leg-press", name: "Leg Press", swapTo: null }],
    };
    const stallLine = (r: ReturnType<typeof buildBlockReview>) => r.lines.find((l) => l.kind === "STALLS")!.text;
    expect(stallLine(buildBlockReview(base))).toBe("Stalls: Leg Press (4 sessions without a record).");
    expect(stallLine(buildBlockReview({ ...base, stallSessions: 6 }))).toBe("Stalls: Leg Press (6 sessions without a record).");
    expect(buildBlockReview({ ...base, stallSessions: 6 }).suggestions[0]!.why).toContain("6 sessions without a record");
  });
});
