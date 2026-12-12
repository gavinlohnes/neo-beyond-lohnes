import { getSleepEntries } from "./queries";
import { getNutritionTargets } from "./nutritionTargetQueries";
import { getBodyweightHistory, projectGoalDate } from "./bodyTrendQueries";
import { dailySwing, weighInTiming } from "../engine/weightAnswers";
import { readWeightTrendPreference, TREND_ALPHA } from "./weightTrend";
import { lossPercent, sevenDayTrendRate } from "./weeklyPace";
import type { ReviewOverview } from "../engine/reviewOverview";

/**
 * REVIEW-001 "Is my weight going down, and at what rate?": rate, usual swing,
 * weigh-in timing and the existing goal-date projection, for the hub's same
 * 28-day window. Read only; nothing here reaches the Engine.
 *
 * GRAYSON-BODY-DATA-001 L17a follow-up: the rate is the trend's change over the window's last 7 finished lived days, the same
 * `sevenDayTrendRate` YOU › Weight and the strength guardrail read, so no two screens show different weekly numbers.
 * The window ends at `overview.to`, so it is the same 7 days the hub's weekly comparison calls "latest".
 */
export async function getWeightAnswers(overview: ReviewOverview) {
  const weighed = overview.rows.filter((row) => row.weights.length > 0);
  const days = await Promise.all(weighed.map(async (row) => {
    const sleeps = (await Promise.all(row.dayIds.map(getSleepEntries))).flat().filter((entry) => entry.kind === "PRIMARY");
    const mainSleepLoggedAt = sleeps.map((entry) => entry.recordedAt).sort()[0];
    return { weighIns: row.weights.map((weight) => weight.at), mainSleepLoggedAt };
  }));
  const [targets, history] = await Promise.all([getNutritionTargets(), getBodyweightHistory()]);
  const trend = sevenDayTrendRate(history, TREND_ALPHA[readWeightTrendPreference().windowDays], new Date(overview.to));
  return {
    rate: trend ? { lbPerWeek: trend.endLbs - trend.startLbs, percentPerWeek: -lossPercent(trend) } : undefined,
    swing: dailySwing(overview.rows),
    timing: weighInTiming(days),
    goalWeightLbs: targets.goalWeightLbs,
    weightChangeTargetPercentPerWeek: targets.weightChangeTargetPercentPerWeek,
    goal: projectGoalDate(history, targets.goalWeightLbs),
  };
}
export type WeightAnswers = Awaited<ReturnType<typeof getWeightAnswers>>;
