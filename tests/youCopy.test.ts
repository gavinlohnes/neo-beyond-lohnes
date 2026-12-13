import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { clock24, describeNightOf, describeNightOfDay, describeNightStrip, livedDayStartFor } from "../src/ui/screens/body/youCopy";

/** YOU Layout A (Gavin, 2026-12-13): YOU names a moment by his night, with the clock time beside it. */
const at = (d: number, h: number, m = 0, mo = 11, y = 2026) => new Date(y, mo, d, h, m).toISOString();
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 11, 13, 22)); });
afterEach(() => { vi.useRealTimers(); });

it("puts an after-midnight moment on the night before, since his days run 16:30 to 16:30", () => {
  expect(new Date(livedDayStartFor(at(14, 2, 10))).getDate()).toBe(13);
  expect(new Date(livedDayStartFor(at(13, 16, 30))).getDate()).toBe(13);
  expect(new Date(livedDayStartFor(at(13, 16, 29))).getDate()).toBe(12);
  expect(clock24(at(14, 2, 10))).toBe("02:10");
});

it("names the night by what it was, and shows the year only when it isn't this year", () => {
  expect(describeNightOf(at(13, 16, 30), "WORK")).toBe("Work night Sun, Dec 13");
  expect(describeNightOf(at(12, 16, 30), "OFF")).toBe("Day off Sat, Dec 12");
  expect(describeNightOf(at(12, 16, 30), "RECOVERY")).toBe("Day off Sat, Dec 12");
  expect(describeNightOf(at(12, 16, 30), null)).toBe("Sat, Dec 12");
  expect(describeNightOf(at(2, 16, 30, 5, 2025), null)).toBe("Mon, Jun 2, 2025");
});

it("builds the strip from the day and its shift, and says plainly when there is no day", () => {
  const day = { startedAt: at(13, 16, 40), workContext: "WORK" as const };
  expect(describeNightOfDay(day)).toBe("Work night Sun, Dec 13");
  expect(describeNightStrip(day, { text: "night shift 18:00–06:00", basis: "recorded" })).toBe("Work night Sun, Dec 13 · Night shift 18:00–06:00");
  expect(describeNightStrip({ ...day, workContext: "OFF" }, { text: "day off", basis: "recorded" })).toBe("Day off Sun, Dec 13");
  expect(describeNightStrip({ ...day, workContext: "UNKNOWN" as const }, { text: "Night shift 18:00–06:00", basis: "schedule" })).toBe("Sun, Dec 13 · Night shift 18:00–06:00 (schedule)");
  expect(describeNightStrip(null, { text: "No day started", basis: null })).toBe("No day started");
});
