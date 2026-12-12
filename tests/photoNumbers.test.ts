import { describe, expect, it } from "vitest";
import { NO_WAIST, NO_WEIGH_IN, photoDifference, photoNumbers, photoNumbersText } from "../src/application/photoNumbers";
import { smoothWeights, TREND_ALPHA } from "../src/application/weightTrend";
import type { WeighIn } from "../src/application/bodyTrendQueries";

/** GRAYSON-BODY-DATA-001 L17c: that day's trend weight and waist under each compared photo. */
const alpha = TREND_ALPHA[10];
const at = (day: number, hour = 9) => new Date(2026, 10, day, hour).toISOString();
const ymd = (day: number) => `2026-11-${String(day).padStart(2, "0")}`;
/** Nov 1 to Nov 30, one weigh-in a day, losing 0.2 lb a day from 210. */
const history: WeighIn[] = Array.from({ length: 30 }, (_, i) => ({ recordedAt: at(i + 1), weightLbs: Math.round((210 - i * 0.2) * 10) / 10 }));
const trendOn = (day: number) => smoothWeights(history, { alpha }).find((p) => p.recordedAt === at(day))!.trendLbs;

describe("photoNumbers", () => {
  it("reads the trend on the photo's day, or the last one in the 7 days before", () => {
    expect(photoNumbers(ymd(20), history, [], alpha).trendLbs).toBe(trendOn(20));
    // Dec 4: the last weigh-in was Nov 30, four days before.
    expect(photoNumbers("2026-12-04", history, [], alpha).trendLbs).toBe(trendOn(30));
    // Dec 8: eight days after the last weigh-in, too far.
    expect(photoNumbers("2026-12-08", history, [], alpha).trendLbs).toBeUndefined();
    // Never a trend from after the photo.
    expect(photoNumbers("2026-10-31", history, [], alpha).trendLbs).toBeUndefined();
    // Before the trend is ready (5 weigh-ins over a week): nothing.
    expect(photoNumbers(ymd(3), history.slice(0, 3), [], alpha).trendLbs).toBeUndefined();
  });

  it("takes the nearest waist within 7 days either side; on a tie the earlier day", () => {
    const waists = [{ inches: 42, measuredOn: ymd(5) }, { inches: 41.5, measuredOn: ymd(15) }, { inches: 41, measuredOn: ymd(25) }];
    expect(photoNumbers(ymd(13), history, waists, alpha).waistIn).toBe(41.5);
    expect(photoNumbers(ymd(20), history, waists, alpha).waistIn).toBe(41.5); // 5 days either side: the earlier
    expect(photoNumbers(ymd(21), history, waists, alpha).waistIn).toBe(41);
    expect(photoNumbers("2026-12-02", history, waists, alpha).waistIn).toBe(41); // 7 days after
    expect(photoNumbers("2026-12-03", history, waists, alpha).waistIn).toBeUndefined(); // 8 days: too far
    // Two tapes on one day: the later logged.
    expect(photoNumbers(ymd(25), history, [...waists, { inches: 40.8, measuredOn: ymd(25) }], alpha).waistIn).toBe(40.8);
    // A back-filled tape arrives after a later day's in log order: the tie still goes to the earlier day.
    const backFilled = [{ inches: 41, measuredOn: ymd(25) }, { inches: 41.5, measuredOn: ymd(15) }];
    expect(photoNumbers(ymd(20), history, backFilled, alpha).waistIn).toBe(41.5);
  });

  it("words each caption plainly, saying what's missing, never guessing", () => {
    expect(photoNumbersText({ trendLbs: 203.44, waistIn: 41 })).toBe("trend 203.4 lb · waist 41.0 in");
    expect(photoNumbersText({ waistIn: 41 })).toBe(`${NO_WEIGH_IN} · waist 41.0 in`);
    expect(photoNumbersText({ trendLbs: 203.4 })).toBe(`trend 203.4 lb · ${NO_WAIST}`);
    expect(NO_WEIGH_IN).toBe("no weigh-in near this day");
    expect(NO_WAIST).toBe("no waist near this day");
  });

  it("gives one neutral line of differences, second minus first, only where both have it", () => {
    expect(photoDifference({ trendLbs: 211.5, waistIn: 43 }, { trendLbs: 203.4, waistIn: 41 })).toBe("−8.1 lb trend · −2.0 in waist");
    expect(photoDifference({ trendLbs: 200, waistIn: 40 }, { trendLbs: 201.2, waistIn: 40 })).toBe("+1.2 lb trend · 0.0 in waist");
    expect(photoDifference({ trendLbs: 200 }, { trendLbs: 199, waistIn: 40 })).toBe("−1.0 lb trend");
    expect(photoDifference({ waistIn: 40 }, { trendLbs: 199 })).toBeNull();
    // From the numbers as the captions show them: 43.0 and 41.3 differ by 1.7, and a sliver never reads "−0.0".
    expect(photoDifference({ waistIn: 43 }, { waistIn: 41.25 })).toBe("−1.7 in waist");
    expect(photoDifference({ trendLbs: 200.02 }, { trendLbs: 199.98 })).toBe("0.0 lb trend");
    // 40.05 is stored just under the half and its caption reads 40.0: the difference to 41.0 is 1.0, as shown.
    expect(photoNumbersText({ waistIn: 40.05 })).toContain("waist 40.0 in");
    expect(photoDifference({ waistIn: 40.05 }, { waistIn: 41 })).toBe("+1.0 in waist");
    expect(photoDifference({ trendLbs: 211.5 }, { trendLbs: 203.4 })).not.toMatch(/great|better|worse|progress|!/i);
  });
});
