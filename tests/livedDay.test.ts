import { describe, expect, it } from "vitest";
import { describeLivedDay, livedDayDate } from "../src/ui/livedDay";

/** P-TIME A3 (his pick, 2026-12-13): one day label on night shift, the night's own date. */
describe("P-TIME · livedDayDate", () => {
  it("names the night that started at 16:30, even after midnight", () => {
    expect(livedDayDate(new Date(2026, 11, 12, 18, 0))).toBe("Sat, Dec 12");
    expect(livedDayDate(new Date(2026, 11, 13, 2, 10))).toBe("Sat, Dec 12");
    expect(livedDayDate(new Date(2026, 11, 13, 16, 29).toISOString())).toBe("Sat, Dec 12");
    expect(livedDayDate(new Date(2026, 11, 13, 16, 30))).toBe("Sun, Dec 13");
  });

  it("reads like TRAIN's label for a day that opened after midnight, but on its night", () => {
    expect(describeLivedDay({ startedAt: new Date(2026, 11, 13, 1, 30).toISOString(), workContext: "WORK" })).toBe("work night Sat, Dec 12");
    expect(describeLivedDay({ startedAt: new Date(2026, 11, 12, 17, 0).toISOString(), workContext: "OFF" })).toBe("day off Sat, Dec 12");
    expect(describeLivedDay({ startedAt: new Date(2026, 11, 14, 17, 0).toISOString(), workContext: "UNKNOWN" as never })).toBe("Mon, Dec 14");
  });
});
