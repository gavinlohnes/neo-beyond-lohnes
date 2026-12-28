import { describe, expect, it } from "vitest";
import { dateTime24 } from "../../src/domain/time/clock24";

/** P-TIME A5: a moment on the one 24-hour clock, for the "read at" and "saved at" lines that used toLocaleString. */
describe("dateTime24", () => {
  const now = new Date(2026, 11, 25, 22, 0);
  it("reads weekday, month, day and a 24-hour time, with no AM or PM", () => {
    expect(dateTime24(new Date(2026, 11, 12, 19, 42), now)).toBe("Sat, Dec 12, 19:42");
    expect(dateTime24(new Date(2026, 11, 26, 0, 5), now)).toBe("Sat, Dec 26, 00:05");
  });
  it("adds the year only when it isn't this year, and says so when the time can't be read", () => {
    expect(dateTime24(new Date(2025, 0, 3, 6, 30), now)).toBe("Fri, Jan 3 2025, 06:30");
    expect(dateTime24("not a date", now)).toBe("unknown time");
  });
});
