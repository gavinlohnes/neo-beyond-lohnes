import { describe, expect, it } from "vitest";
import { boundaryNoteDue, shiftNow } from "../src/application/workBoundary";
import { DEFAULT_SCHEDULE_PATTERN } from "../src/engine/scheduledContext";

/** GRAYSON-WORK-BOUNDARY-001 (C2.6). Runs under TZ=UTC and TZ=America/Chicago; times are local. */
const everyDay = { ...DEFAULT_SCHEDULE_PATTERN, weeks: [{ workdays: [0, 1, 2, 3, 4, 5, 6] }] };
const noDays = { ...DEFAULT_SCHEDULE_PATTERN, weeks: [{ workdays: [] as number[] }] };
const day = (workContext: "WORK" | "OFF" | "UNKNOWN" = "WORK") => ({ startedAt: new Date(2026, 9, 16, 16, 30).toISOString(), workContext });
const at = (d: number, h: number, m = 0) => new Date(2026, 9, d, h, m);
const iso = (d: number, h: number, m = 0) => at(d, h, m).toISOString();

describe("shiftNow (pure)", () => {
  it("the scheduled 18:00–06:00 shift: on from its start to its end, not before or after", () => {
    expect(shiftNow({ day: day(), pattern: everyDay, now: at(16, 17, 59) })).toBeNull();
    expect(shiftNow({ day: day(), pattern: everyDay, now: at(16, 18) })).toEqual({ start: iso(16, 18), end: iso(17, 6) });
    expect(shiftNow({ day: day(), pattern: everyDay, now: at(17, 5, 59) })).not.toBeNull();
    // Past the scheduled end with no END WORK tap: not on shift.
    expect(shiftNow({ day: day(), pattern: everyDay, now: at(17, 6) })).toBeNull();
  });

  it("STARTED WORK early starts it; END WORK ends it; a day off never is", () => {
    expect(shiftNow({ day: day(), pattern: everyDay, startedAt: iso(16, 17, 30), now: at(16, 17, 40) })).toEqual({ start: iso(16, 17, 30), end: iso(17, 6) });
    expect(shiftNow({ day: day(), pattern: everyDay, startedAt: iso(16, 18), endedAt: iso(17, 4), now: at(17, 4, 30) })).toBeNull();
    expect(shiftNow({ day: day("OFF"), pattern: everyDay, now: at(16, 20) })).toBeNull();
  });

  it("no shift in the schedule: only a STARTED WORK tap, for 12 hours", () => {
    expect(shiftNow({ day: day("WORK"), pattern: noDays, now: at(16, 20) })).toBeNull();
    expect(shiftNow({ day: day("WORK"), pattern: noDays, startedAt: iso(16, 19), now: at(16, 20) })).toEqual({ start: iso(16, 19), end: iso(17, 7) });
    expect(shiftNow({ day: day("WORK"), pattern: noDays, startedAt: iso(16, 19), now: at(17, 7) })).toBeNull();
  });
});

describe("boundaryNoteDue (pure): once per run of shifts", () => {
  const tonight = { start: iso(16, 18), end: iso(17, 6) };
  it("never seen: due; seen this shift: not due", () => {
    expect(boundaryNoteDue(null, tonight)).toBe(true);
    expect(boundaryNoteDue(tonight.end, tonight)).toBe(false);
  });
  it("seen on last night's shift: the run goes on; seen before days off: due again", () => {
    expect(boundaryNoteDue(iso(16, 6), tonight)).toBe(false);
    expect(boundaryNoteDue(iso(15, 17, 59), tonight)).toBe(true);
    expect(boundaryNoteDue(iso(13, 6), tonight)).toBe(true);
  });
});
