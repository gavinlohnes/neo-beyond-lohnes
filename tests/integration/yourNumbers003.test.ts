import { afterEach, describe, expect, it } from "vitest";
import { readYourNumbers, setYourNumber } from "../../src/application/yourNumbers";
import { isValidYourNumber, weeksOrDays, YOUR_NUMBER_DEFAULTS, yourNumberWords } from "../../src/domain/yourNumbers";
import { parseYourNumbersStore } from "../../src/persistence/yourNumbersValidation";
import { LANDING_MINUTES, PREFLIGHT_MINUTES } from "../../src/application/shiftChange";
import { AFTER_SHIFT_MINUTES, shiftPointAt } from "../../src/application/logTimes";
import { DRIVE_MINUTES } from "../../src/application/alertness";
import { LATE_TRAINING_HOURS, TRAIN_WINDOW_MIN_MINUTES } from "../../src/application/shiftSleepPlan";
import { OUTDATED_DAYS } from "../../src/application/learningLifecycle";
import { stance } from "../../src/application/deltaFacts";
import type { LifecycleItem } from "../../src/application/learningLifecycle";
import { describeState } from "../../src/ui/components/LearningAnswer";

/** GRAYSON-YOUR-NUMBERS-001 part 3 (build order row 12, the brief's slice B): Shift and timing, and learning. Invented data. */
afterEach(() => localStorage.clear());

describe("part 3 registry", () => {
  it("the defaults are today's constants", () => {
    expect(YOUR_NUMBER_DEFAULTS).toMatchObject({
      preflightMinutes: PREFLIGHT_MINUTES, landingMinutes: LANDING_MINUTES, afterShiftLogMinutes: AFTER_SHIFT_MINUTES,
      driveMinutes: DRIVE_MINUTES, trainWindowMinMinutes: TRAIN_WINDOW_MIN_MINUTES, lateTrainingHours: LATE_TRAINING_HOURS,
      learningOutdatedDays: OUTDATED_DAYS,
    });
    expect([PREFLIGHT_MINUTES, LANDING_MINUTES, AFTER_SHIFT_MINUTES, DRIVE_MINUTES, TRAIN_WINDOW_MIN_MINUTES, LATE_TRAINING_HOURS, OUTDATED_DAYS]).toEqual([90, 45, 60, 60, 45, 3, 56]);
  });
  it("reads in his words, and refuses what is out of range or off the step", () => {
    expect(yourNumberWords("landingMinutes", 45)).toBe("45 min");
    expect(yourNumberWords("preflightMinutes", 90)).toBe("1 h 30 min");
    expect(yourNumberWords("lateTrainingHours", 1)).toBe("1 hour");
    expect(yourNumberWords("learningOutdatedDays", 56)).toBe("8 weeks");
    expect(weeksOrDays(7)).toBe("1 week");
    expect(weeksOrDays(10)).toBe("10 days");
    expect(isValidYourNumber("learningOutdatedDays", 60)).toBe(false);
    expect(isValidYourNumber("learningOutdatedDays", 63)).toBe(true);
    expect(isValidYourNumber("driveMinutes", 5)).toBe(false);
    expect(parseYourNumbersStore({ values: { driveMinutes: 35, landingMinutes: 50 } }).values).toEqual({ driveMinutes: 35 });
  });
});

describe("the readers follow his numbers", () => {
  const shift = { start: new Date(2026, 11, 26, 18), end: new Date(2026, 11, 27, 6) };
  it("AFTER SHIFT is his own length after the end", () => {
    expect(shiftPointAt("AFTER", shift)).toEqual(new Date(2026, 11, 27, 7));
    setYourNumber("afterShiftLogMinutes", 90);
    expect(readYourNumbers().afterShiftLogMinutes).toBe(90);
    expect(shiftPointAt("AFTER", shift)).toEqual(new Date(2026, 11, 27, 7, 30));
    expect(shiftPointAt("AFTER", shift, 60)).toEqual(new Date(2026, 11, 27, 7));
  });
  it("Delta's out-of-date line names his weeks", () => {
    const item = { state: "OUTDATED", by: "EVIDENCE", verdict: null } as unknown as LifecycleItem;
    expect(stance(item)).toBe(" He confirmed this earlier; no fresh evidence for 8 weeks, so it may be out of date.");
    setYourNumber("learningOutdatedDays", 84);
    expect(stance(item)).toBe(" He confirmed this earlier; no fresh evidence for 12 weeks, so it may be out of date.");
  });
  it("the learning's own line names his weeks too", () => {
    const item = { state: "OUTDATED", by: "EVIDENCE", verdict: null } as unknown as LifecycleItem;
    expect(describeState(item)).toBe("Probably out of date: you kept this, but there's been no fresh evidence for 8 weeks.");
    setYourNumber("learningOutdatedDays", 84);
    expect(describeState(item)).toBe("Probably out of date: you kept this, but there's been no fresh evidence for 12 weeks.");
    setYourNumber("learningOutdatedDays", 35);
    expect(describeState(item)).toBe("Probably out of date: you kept this, but there's been no fresh evidence for 5 weeks.");
  });
});
