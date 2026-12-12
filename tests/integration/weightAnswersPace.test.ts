import { afterEach, expect, it, vi } from "vitest";
import { endDay, logBodyweight, startDay } from "../../src/application/commands";
import { getBodyweightHistory } from "../../src/application/bodyTrendQueries";
import { getReviewOverview } from "../../src/application/reviewOverviewQueries";
import { getWeightAnswers } from "../../src/application/weightAnswerQueries";
import { readWeightTrendPreference, TREND_ALPHA } from "../../src/application/weightTrend";
import { lossPercent, sevenDayTrendRate, weeklyPaceLine } from "../../src/application/weeklyPace";

/** GRAYSON-BODY-DATA-001 L17a follow-up: Review → Weight details reads the same 7-day trend rate as YOU › Weight. */
afterEach(() => vi.useRealTimers());

async function weighDays(weights: readonly number[]) {
  vi.useFakeTimers({ toFake: ["Date"] });
  for (const [index, lbs] of weights.entries()) {
    const back = weights.length - index;
    vi.setSystemTime(new Date(2026, 9, 20 - back, 20));
    const day = await startDay();
    vi.setSystemTime(new Date(2026, 9, 20 - back, 20, 5));
    await logBodyweight(day.id, lbs);
    await endDay(day.id);
  }
  const now = new Date(2026, 9, 20, 20);
  vi.setSystemTime(now); await startDay();
  return now;
}

it("gives Review the trend's 7-day change, the same number YOU › Weight shows", async () => {
  const now = await weighDays([204, 203.6, 203.4, 203, 202.8, 202.2, 202, 201.6, 201.4, 201, 200.6, 200.4, 200, 199.8]);
  const rate = sevenDayTrendRate(await getBodyweightHistory(), TREND_ALPHA[readWeightTrendPreference().windowDays], now)!;
  expect(rate).not.toBeNull();
  const answers = await getWeightAnswers(await getReviewOverview(now));
  expect(answers.rate!.lbPerWeek).toBeCloseTo(rate.endLbs - rate.startLbs, 9);
  expect(answers.rate!.percentPerWeek).toBeCloseTo(-lossPercent(rate), 9);
  expect(answers.rate!.percentPerWeek).toBeLessThan(0);
  // Same percent at one decimal as the YOU › Weight line.
  expect(weeklyPaceLine(rate, null).text).toBe(`Last 7 days: down ${Math.abs(answers.rate!.percentPerWeek).toFixed(1)}% of body weight a week`);
});

it("is building up until the trend has run and a weigh-in falls in each of the last two weeks", async () => {
  const now = await weighDays([201, 200.5, 200]);
  expect(sevenDayTrendRate(await getBodyweightHistory(), TREND_ALPHA[readWeightTrendPreference().windowDays], now)).toBeNull();
  expect((await getWeightAnswers(await getReviewOverview(now))).rate).toBeUndefined();
});
