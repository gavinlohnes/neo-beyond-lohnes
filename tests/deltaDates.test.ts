import { expect, it } from "vitest";
import { describeDeltaNow, resolveDeltaDate } from "../src/domain/deltaDates";
import { PERSONA } from "../src/application/alfred/alfredClient";
import { interpret, type HelperContext } from "../src/application/helper/freeHelper";

const chicago = "America/Chicago";
const night = { now: new Date("2026-12-01T08:00:00Z"), livedDayStart: "2026-11-30T22:30:00Z", workNight: true, timeZone: chicago };

it("uses the local lived night and keeps tonight on the next shift date", () => {
  expect(resolveDeltaDate("today", night)).toBe("2026-11-30");
  expect(resolveDeltaDate("tomorrow", night)).toBe("2026-12-01");
  expect(resolveDeltaDate("tonight", night)).toBe("2026-12-01");
  const calendar = { ...night, nextCalendarDay: true };
  expect(resolveDeltaDate("today", calendar)).toBe("2026-12-01");
  expect(resolveDeltaDate("tomorrow", calendar)).toBe("2026-12-02");
  expect(describeDeltaNow(night)).toContain("NOW: Tue 2026-12-01 02:00 (America/Chicago).");
  expect(describeDeltaNow(night)).toContain("Next 7 days: Tue 2026-12-01, Wed 2026-12-02");
  expect(resolveDeltaDate("this Tuesday", night)).toBe("2026-12-01");
  expect(resolveDeltaDate("next Tuesday", night)).toBe("2026-12-08");
});

it("handles next occurrences, DST and year rollover", () => {
  const sunday = { now: new Date("2026-11-30T02:02:00Z"), timeZone: chicago };
  expect(resolveDeltaDate("tomorrow", sunday)).toBe("2026-11-30");
  expect(resolveDeltaDate("08:45", sunday)).toBe("2026-11-30");
  const monday = { ...sunday, now: new Date("2026-11-30T12:30:00Z") };
  expect(resolveDeltaDate("08:45", monday)).toBe("2026-11-30");
  expect(resolveDeltaDate("Monday", monday)).toBe("2026-12-07");
  expect(resolveDeltaDate("this Monday", monday)).toBe("2026-12-07");
  expect(resolveDeltaDate("next Monday", monday)).toBe("2026-12-14");
  expect(resolveDeltaDate("in 2 days", { ...sunday, now: new Date("2026-03-08T05:55:00Z") })).toBe("2026-03-09");
  expect(resolveDeltaDate("the day after tomorrow", { ...sunday, now: new Date("2026-12-31T18:00:00Z") })).toBe("2027-01-02");
});

it("keeps the appointment's place and resolves the next time without Claude", () => {
  const now = new Date(2026, 10, 29, 20, 2);
  const ctx: HelperContext = { now, savedMeals: [], openTasks: [], openProjects: [], routines: [] };
  const result = interpret("Add Sleep Doctor appointment for 0845 in Peoria to my calendar", ctx);
  expect(result.unknown).toEqual([]);
  expect(result.cards).toMatchObject([{ kind: "add_reminder", title: "Sleep Doctor appointment", due_date: "2026-11-30", when_note: "08:45", note: "Peoria" }]);
});

it("asks a closing question only if an answer is needed", () => {
  expect(PERSONA).toContain("Do not end a reply with a question unless his answer is needed to continue.");
});
