import { getBodyweightHistoryWithSources } from "./bodyTrendQueries";
import { getDaySummaries } from "./dayLedgerQueries";
import { getMealEntries } from "./nutritionQueries";
import { kindsOf } from "./eatingWindowReview";
import { groupLivedDays, livedDayBoundary } from "../engine/livedDaySeries";
import { dailySwing, isAfterMainSleep } from "../engine/weightAnswers";
import { waterExplanation, type WaterDay } from "../engine/waterExplainer";
import { mostRecentBoundaryAtOrBefore } from "../engine/dayRollover";

export { waterExplanation };

export async function getWeighInEvidence() {
  const [sources, summaries] = await Promise.all([getBodyweightHistoryWithSources(), getDaySummaries()]);
  const days = groupLivedDays(summaries);
  const summaryById = new Map(summaries.map((day) => [day.beyondDayId, day]));
  const boundaryOf = (row: typeof sources[number]) => summaryById.get(row.beyondDayId ?? "")?.livedDayStart ?? mostRecentBoundaryAtOrBefore(new Date(row.recordedAt)).toISOString();
  const rows = sources.map((row) => {
    const at = boundaryOf(row), before = livedDayBoundary(new Date(at), 1).toISOString();
    const day = days.get(at);
    const kind = kindsOf([{ context: days.get(before)?.kind ?? "UNKNOWN" }, { context: day?.kind ?? "UNKNOWN" }]).at(-1);
    const sleep = day?.records.flatMap((d) => d.sleep.primaryLogs?.map((log) => log.at) ?? []).sort()[0];
    return { ...row, afterSleep: isAfterMainSleep(row.recordedAt, sleep), kind };
  });
  const latest = sources.filter((row) => !row.excluded).at(-1);
  if (!latest) return { rows, swing: undefined, yesterday: {}, typical: [] as WaterDay[] };
  const at = new Date(boundaryOf(latest));
  const means = Array.from({ length: 28 }, (_, i) => {
    const day = livedDayBoundary(at, 28 - i).toISOString();
    const weights = sources.filter((row) => !row.excluded && boundaryOf(row) === day);
    return weights.length ? { weight: weights.reduce((sum, row) => sum + row.weightLbs, 0) / weights.length } : {};
  });
  const yesterdayAt = livedDayBoundary(at, 1).toISOString();
  const recent = [...days.values()].filter((day) => day.livedDayStart < yesterdayAt && day.records.some((row) => row.kcal !== undefined))
    .sort((a, b) => a.livedDayStart.localeCompare(b.livedDayStart)).slice(-28);
  async function readDay(day?: ReturnType<typeof days.get>): Promise<WaterDay> {
    if (!day) return {};
    const meals = (await Promise.all(day.records.map((row) => getMealEntries(row.beyondDayId)))).flat();
    const sodium = meals.flatMap((meal) => meal.sodiumMg === undefined ? [] : [meal.sodiumMg]);
    const sleep = day.records.flatMap((row) => row.sleep.primaryMinutes === undefined ? [] : [row.sleep.primaryMinutes]);
    return {
      ...(meals.length ? { carbs: meals.reduce((sum, meal) => sum + meal.effectiveCarbsG, 0) } : {}),
      ...(sodium.length ? { sodium: sodium.reduce((sum, mg) => sum + mg, 0) } : {}),
      ...(sleep.length ? { sleepMinutes: sleep.reduce((sum, minutes) => sum + minutes, 0) } : {}),
    };
  }
  const [yesterday, typical] = await Promise.all([readDay(days.get(yesterdayAt)), Promise.all(recent.map(readDay))]);
  return { rows, swing: dailySwing(means).median, yesterday, typical };
}
