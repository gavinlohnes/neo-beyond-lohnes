import { describe, expect, it } from "vitest";
import {
  LEAN_MIN_SPAN_DAYS,
  leanMassLine,
  leanWaitingCount,
  leanReadout,
  navyBodyFatPercent,
  tapeDays,
  waistToHeight,
  waistToHeightSeries,
  type TapeEntry,
} from "../src/application/tapeEstimates";
import { smoothWeights } from "../src/application/weightTrend";
import type { WeighIn } from "../src/application/bodyTrendQueries";

/** GRAYSON-BODY-DATA-001 L17e: the pure tape readings. Synthetic numbers only. */
const tape = (site: string, inches: number, measuredOn: string): TapeEntry => ({ site, inches, measuredOn });
/** Daily weigh-ins at 08:00 local, falling `perDay` a day from `start`. */
function weighIns(first: string, days: number, start: number, perDay = 0): WeighIn[] {
  const [y, m, d] = first.split("-").map(Number) as [number, number, number];
  return Array.from({ length: days }, (_, i) => ({
    id: `w${i}`, recordedAt: new Date(y, m - 1, d + i, 8).toISOString(), weightLbs: Math.round((start - perDay * i) * 10) / 10,
  }) as unknown as WeighIn);
}

describe("waist-to-height", () => {
  it("is waist over height to two decimals, and needs both", () => {
    expect(waistToHeight(36.5, 70)).toBe(0.52);
    expect(waistToHeight(40, 72)).toBe(0.56);
    expect(waistToHeight(40, undefined)).toBeNull();
    expect(waistToHeight(0, 70)).toBeNull();
  });

  it("lists every waist date oldest first, the later logged tape of a day counting, and nothing without height", () => {
    const entries = [tape("WAIST", 42, "2026-12-01"), tape("NECK", 16, "2026-12-01"), tape("WAIST", 41, "2026-11-20"), tape("WAIST", 41.5, "2026-12-01")];
    expect(waistToHeightSeries(entries, 70)).toEqual([{ date: "2026-11-20", ratio: 0.59 }, { date: "2026-12-01", ratio: 0.59 }]);
    expect(waistToHeightSeries(entries, undefined)).toEqual([]);
  });
});

describe("the US Navy tape formula (men's form, inches)", () => {
  // 86.010 × log10(waist − neck) − 70.041 × log10(height) + 36.76, worked by hand and to four places.
  it.each([
    [40, 16, 70, 26.2395],
    [36, 15, 70, 21.2516],
    [44, 17, 72, 29.7822],
    [38, 16, 68, 23.871],
  ])("waist %s, neck %s, height %s → %s%%", (waist, neck, height, expected) => {
    expect(navyBodyFatPercent(waist, neck, height)).toBeCloseTo(expected, 3);
  });

  it("gives nothing without height, with a neck not smaller than the waist, or outside 0 to 100", () => {
    expect(navyBodyFatPercent(40, 16, undefined)).toBeNull();
    expect(navyBodyFatPercent(16, 16, 70)).toBeNull();
    expect(navyBodyFatPercent(15, 16, 70)).toBeNull();
    expect(navyBodyFatPercent(17, 16, 70)).toBeNull(); // log10(1) = 0 → below zero
  });
});

describe("waist-and-neck days", () => {
  it("pairs a waist and a neck on the same date only; the later logged of each counts", () => {
    const entries = [
      tape("WAIST", 40, "2026-12-01"), tape("NECK", 16, "2026-12-01"), tape("WAIST", 39.5, "2026-12-01"),
      tape("WAIST", 39, "2026-12-08"), tape("NECK", 16, "2026-12-09"), tape("CHEST", 44, "2026-12-08"),
    ];
    expect(tapeDays(entries)).toEqual([{ date: "2026-12-01", waistIn: 39.5, neckIn: 16 }]);
  });
});

describe("the steady lean-mass line", () => {
  const history = weighIns("2026-11-01", 40, 210, 0.2);
  const tapes = [
    tape("WAIST", 41, "2026-11-20"), tape("NECK", 16.5, "2026-11-20"),
    tape("WAIST", 40.5, "2026-11-27"), tape("NECK", 16.5, "2026-11-27"),
    tape("WAIST", 40, "2026-12-04"), tape("NECK", 16.5, "2026-12-04"),
  ];

  it("needs a height", () => {
    expect(leanMassLine(history, tapes, undefined, 0.1)).toEqual({ status: "NO_HEIGHT" });
  });

  it("waits for 3 waist-and-neck days spread over at least 2 weeks", () => {
    expect(leanMassLine(history, tapes.slice(0, 4), 70, 0.1)).toEqual({ status: "WAITING", tapeDays: 2, spanDays: 7 });
    // Three days but only 13 days apart.
    const close = [...tapes.slice(0, 4), tape("WAIST", 40, "2026-12-03"), tape("NECK", 16.5, "2026-12-03")];
    expect(LEAN_MIN_SPAN_DAYS).toBe(14);
    expect(leanMassLine(history, close, 70, 0.1)).toEqual({ status: "WAITING", tapeDays: 3, spanDays: 13 });
    // A day whose neck isn't smaller than its waist gives no estimate, so it doesn't count.
    const bad = [...tapes.slice(0, 4), tape("WAIST", 16, "2026-12-04"), tape("NECK", 16.5, "2026-12-04")];
    expect(leanMassLine(history, bad, 70, 0.1)).toEqual({ status: "WAITING", tapeDays: 2, spanDays: 7 });
  });

  it("smooths body fat on elapsed days with his alpha and multiplies that day's trend weight", () => {
    const alpha = 0.1;
    const line = leanMassLine(history, tapes, 70, alpha);
    if (line.status !== "READY") throw new Error(line.status);
    const raw = [navyBodyFatPercent(41, 16.5, 70)!, navyBodyFatPercent(40.5, 16.5, 70)!, navyBodyFatPercent(40, 16.5, 70)!];
    const k = 1 - Math.pow(1 - alpha, 7);
    const s1 = raw[0]!;
    const s2 = s1 + k * (raw[1]! - s1);
    const s3 = s2 + k * (raw[2]! - s2);
    const trendOn = (date: string) => smoothWeights(history, { alpha }).filter((p) => p.recordedAt.slice(0, 10) <= date || new Date(p.recordedAt).toLocaleDateString("en-CA") <= date).at(-1)!.trendLbs;
    expect(line.points.map((p) => p.date)).toEqual(["2026-11-20", "2026-11-27", "2026-12-04"]);
    expect(line.points.map((p) => p.bodyFatPercent)).toEqual([s1, s2, s3].map((v) => Math.round(v * 10) / 10));
    expect(line.latest.leanLbs).toBeCloseTo(trendOn("2026-12-04") * (1 - s3 / 100), 1);
    // The smoothed line moves less than the raw tape.
    expect(raw[0]! - raw[2]!).toBeGreaterThan(line.points[0]!.bodyFatPercent - line.points[2]!.bodyFatPercent);
  });

  it("a longer Smoothing window (smaller alpha) moves the body-fat line less", () => {
    const quick = leanMassLine(history, tapes, 70, 0.2);
    const slow = leanMassLine(history, tapes, 70, 0.07);
    if (quick.status !== "READY" || slow.status !== "READY") throw new Error("not ready");
    expect(slow.latest.bodyFatPercent).toBeGreaterThan(quick.latest.bodyFatPercent);
  });

  it("borrows the trend weight only from that day or up to a week before, never after", () => {
    // Weigh-ins stop on Nov 25: the Nov 27 tape borrows Nov 25's trend, Dec 4's is 9 days on and has none.
    const early = weighIns("2026-11-01", 25, 210, 0.2);
    const line = leanMassLine(early, tapes, 70, 0.1);
    if (line.status !== "READY") throw new Error(line.status);
    expect(line.points.map((p) => p.date)).toEqual(["2026-11-20", "2026-11-27"]);
    // With no trend near any tape day there is no line yet.
    expect(leanMassLine(weighIns("2026-10-01", 10, 210), tapes, 70, 0.1)).toEqual({ status: "NO_TREND" });
  });

  it("never borrows a weigh-in from after the tape day, even one a day later", () => {
    // Weigh-ins start on Nov 21, the day after the first tape: that tape has no trend before it, so no point.
    const late = weighIns("2026-11-21", 20, 210, 0.2);
    const line = leanMassLine(late, tapes, 70, 0.1);
    if (line.status !== "READY") throw new Error(line.status);
    expect(line.points.map((p) => p.date)).toEqual(["2026-11-27", "2026-12-04"]);
  });

  it("says how many tape days so far, and once there are three, how far apart against the two weeks", () => {
    expect(leanWaitingCount(0, 0)).toBeNull();
    expect(leanWaitingCount(2, 7)).toBe("2 of 3 so far.");
    expect(leanWaitingCount(3, 13)).toBe("3 so far, 13 days apart; the line needs 14.");
    expect(leanWaitingCount(4, 1)).toBe("4 so far, 1 day apart; the line needs 14.");
  });

  it("reads plainly and says estimate twice", () => {
    expect(leanReadout({ date: "2026-12-04", bodyFatPercent: 27.4, leanLbs: 148.4 })).toBe("Lean mass about 148 lb (estimate) · body fat about 27% (estimate)");
  });
});
