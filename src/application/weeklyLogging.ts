import { finishedLivedDays, groupLivedDays, inLivedDayWindow } from "../engine/livedDaySeries";
import { SHORT_DAY_SHARE, usualDayMedian } from "../engine/monthlyReview";

/** Review the last seven finished lived days against the operator's usual logging. */
export function weeklyLogging(summaries: Parameters<typeof groupLivedDays>[0], partial: ReadonlySet<string>, answered: ReadonlySet<string>, now: Date) {
  const week = finishedLivedDays(now, 0, 7);
  const month = finishedLivedDays(now, 0, 28);
  const eligible = [...groupLivedDays(summaries).values()].filter((day) => inLivedDayWindow(day.livedDayStart, month) &&
    day.records.some((row) => row.kcal !== undefined) && day.records.every((row) => !partial.has(row.beyondDayId)));
  const totals = eligible.map((day) => ({ livedDayStart: day.livedDayStart, kcal: day.records.reduce((sum, row) => sum + (row.kcal ?? 0), 0) }));
  const recorded = eligible.filter((day) => inLivedDayWindow(day.livedDayStart, week));
  const usual = usualDayMedian(totals);
  const short = usual === undefined ? [] : recorded.flatMap((day) => {
    const kcal = day.records.reduce((sum, row) => sum + (row.kcal ?? 0), 0);
    if (kcal >= usual * SHORT_DAY_SHARE) return [];
    return day.records.flatMap((row) => row.kcal !== undefined && !answered.has(row.beyondDayId)
      ? [{ beyondDayId: row.beyondDayId, livedDayStart: day.livedDayStart, kcal: row.kcal }] : []);
  }).sort((a, b) => a.livedDayStart.localeCompare(b.livedDayStart));
  return { logged: recorded.length, enough: recorded.length >= 5 && new Set(short.map((day) => day.livedDayStart)).size < 2, short };
}
