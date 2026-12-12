import { describe, expect, it } from "vitest";
import { FASTER_WHY, fasterThanPace, lossPercent, NO_PACE, PACE_WHY, sevenDayTrendRate, weeklyPaceLine } from "../src/application/weeklyPace";
import { TREND_ALPHA } from "../src/application/weightTrend";

/** GRAYSON-BODY-DATA-001 L17a: the last 7 days' rate as a percent beside his pace. */
const rate = (startLbs: number, endLbs: number) => ({ startLbs, endLbs });

describe("L17a · the line (pure)", () => {
  it("losing faster than his pace: amber, one decimal", () => {
    expect(weeklyPaceLine(rate(200, 198.4), 0.75)).toEqual({ text: "Last 7 days: down 0.8% of body weight a week · your pace 0.75%", faster: true, noPace: false });
  });
  it("exactly his pace is not faster (the guardrail's test is strictly greater)", () => {
    const line = weeklyPaceLine(rate(200, 198.5), 0.75);
    expect(line.faster).toBe(false);
    expect(line.text).toBe("Last 7 days: down 0.75% of body weight a week · your pace 0.75%");
  });
  it("slower than his pace: neutral", () => {
    expect(weeklyPaceLine(rate(200, 199), 0.75)).toEqual({ text: "Last 7 days: down 0.5% of body weight a week · your pace 0.75%", faster: false, noPace: false });
  });
  it("gaining: neutral, says up", () => {
    expect(weeklyPaceLine(rate(200, 200.6), 0.75)).toEqual({ text: "Last 7 days: up 0.3% of body weight a week · your pace 0.75%", faster: false, noPace: false });
  });
  it("level: says level", () => {
    expect(weeklyPaceLine(rate(200, 199.95), 0.5).text).toBe("Last 7 days: level · your pace 0.5%");
  });
  it("no pace saved: the % alone, never amber", () => {
    expect(weeklyPaceLine(rate(200, 196), null)).toEqual({ text: "Last 7 days: down 2% of body weight a week", faster: false, noPace: true });
    expect(weeklyPaceLine(rate(200, 196), undefined).noPace).toBe(true);
  });
  it("a second decimal when one would hide which side of his pace it is", () => {
    // 0.82% against 0.8: one decimal reads 0.8 = 0.8 yet it is faster.
    expect(weeklyPaceLine(rate(200, 198.36), 0.8).text).toBe("Last 7 days: down 0.82% of body weight a week · your pace 0.8%");
    // 0.76% against 0.78: one decimal reads 0.8 > 0.78 yet it is slower.
    expect(weeklyPaceLine(rate(200, 198.48), 0.78)).toMatchObject({ text: "Last 7 days: down 0.76% of body weight a week · your pace 0.78%", faster: false });
  });
  it("a third decimal when two would still show equal numbers (L17b, L17a review fix)", () => {
    // 0.802% against 0.8: one and two decimals both read 0.8, yet it is faster and amber.
    expect(weeklyPaceLine(rate(200, 198.396), 0.8)).toMatchObject({ text: "Last 7 days: down 0.802% of body weight a week · your pace 0.8%", faster: true });
  });
  it("the guardrail's test and the percent agree", () => {
    expect(lossPercent(rate(200, 198))).toBe(1);
    expect(fasterThanPace(rate(200, 198), 0.99)).toBe(true);
    expect(fasterThanPace(rate(200, 198), 1)).toBe(false);
  });
  it("the words have no score, guilt or celebration", () => {
    for (const text of [FASTER_WHY, NO_PACE, PACE_WHY]) expect(text).not.toMatch(/great|well done|bad|fail|should|!|score|streak/i);
  });
});

describe("L17a · the 7-day rate", () => {
  // Daily weigh-ins at 08:00, 1 lb lighter every 5 days. Now is 20:00 on Dec 20, so the last 7 finished lived days end
  // at 16:30 Dec 20 and start at 16:30 Dec 13.
  const now = new Date(2026, 11, 20, 20);
  const history = Array.from({ length: 30 }, (_, i) => ({ recordedAt: new Date(2026, 10, 21 + i, 8).toISOString(), weightLbs: 200 - i / 5 }));

  it("reads the trend at the window's start and its last weigh-in before the end", () => {
    const r = sevenDayTrendRate(history, TREND_ALPHA[7], now)!;
    expect(r.from).toBe(new Date(2026, 11, 13, 16, 30).getTime());
    expect(r.startLbs).toBeGreaterThan(r.endLbs);
    // Today's 08:00 weigh-in (Dec 20) is inside the window; nothing after 16:30 Dec 20 counts.
    expect(r.points.at(-1)!.recordedAt).toBe(new Date(2026, 11, 20, 8).toISOString());
  });
  it("null with nothing before the window or nothing inside it", () => {
    expect(sevenDayTrendRate(history.filter((w) => Date.parse(w.recordedAt) > new Date(2026, 11, 13, 16, 30).getTime()), TREND_ALPHA[7], now)).toBeNull();
    expect(sevenDayTrendRate(history.filter((w) => Date.parse(w.recordedAt) < new Date(2026, 11, 13, 16, 30).getTime()), TREND_ALPHA[7], now)).toBeNull();
  });
  it("null when the last weigh-in before the window is more than a week before it", () => {
    const gap = history.filter((w) => { const t = Date.parse(w.recordedAt); return t < new Date(2026, 11, 5).getTime() || t > new Date(2026, 11, 14).getTime(); });
    expect(sevenDayTrendRate(gap, TREND_ALPHA[7], now)).toBeNull();
  });
});
