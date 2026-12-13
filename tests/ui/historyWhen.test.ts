import { describe, expect, it } from "vitest";
import { describeLivedDay, describeWorkoutWhen } from "../../src/ui/screens/train/trainCopy";

/**
 * TRAIN History labels a workout by the night it belongs to, with its clock time beside it (Gavin, 2026-12-13, "Go
 * with that"). His days run 1800 to 0600, so a workout after midnight belongs to the night before by the calendar.
 * December 2026: the 12th is a Saturday, the 13th a Sunday, the 14th a Monday.
 */
const at = (month: number, day: number, hour: number, minute = 0, year = 2026) => new Date(year, month, day, hour, minute).toISOString();
const NOW = new Date(2026, 11, 14, 12);

describe("describeWorkoutWhen", () => {
  it("labels an after-midnight workout by its work night, not the next calendar day, with the 24-hour time", () => {
    const sundayNight = { startedAt: at(11, 13, 16, 30), workContext: "WORK" as const };
    expect(describeWorkoutWhen({ startedAt: at(11, 14, 2, 10), livedDay: sundayNight }, NOW)).toBe("Work night Sun, Dec 13 · 02:10");
  });

  it("labels a night off by the day off it belongs to", () => {
    const saturdayOff = { startedAt: at(11, 12, 16, 30), workContext: "OFF" as const };
    expect(describeWorkoutWhen({ startedAt: at(11, 13, 1, 30), livedDay: saturdayOff }, NOW)).toBe("Day off Sat, Dec 12 · 01:30");
  });

  it("uses the day's own date with no word when the day's work is unknown", () => {
    const unknown = { startedAt: at(11, 13, 16, 30), workContext: "UNKNOWN" as const };
    expect(describeWorkoutWhen({ startedAt: at(11, 13, 19, 5), livedDay: unknown }, NOW)).toBe("Sun, Dec 13 · 19:05");
  });

  it("falls back to the calendar date when there is no lived day to read", () => {
    expect(describeWorkoutWhen({ startedAt: at(11, 14, 2, 10) }, NOW)).toBe("Mon, Dec 14 · 02:10");
  });

  it("shows the year only when the night isn't in this year", () => {
    const lastYear = { startedAt: at(11, 30, 16, 30, 2025), workContext: "WORK" as const };
    expect(describeWorkoutWhen({ startedAt: at(0, 0, 1, 15, 2026), livedDay: lastYear }, NOW)).toBe("Work night Tue, Dec 30, 2025 · 01:15");
  });

  it("keeps describeLivedDay's wording for the sheets that use it", () => {
    expect(describeLivedDay({ startedAt: at(11, 13, 16, 30), workContext: "WORK" })).toBe("work night Sun, Dec 13");
  });
});
