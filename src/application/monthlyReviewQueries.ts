import { getDaySummaries } from "./dayLedgerQueries";
import { getCountedBodyweightSources } from "./bodyTrendQueries";
import { getMeasurements } from "./measurementQueries";
import { getProgressPhotos } from "./progressPhotoQueries";
import { getWeeklyReviewRecords } from "./weeklyReviewQueries";
import { projectReviewRows } from "../engine/reviewOverview";
import {
  isMonthlyReviewWeek, measurementChanges, monthlyWindow, MONTHLY_WINDOW_DAYS, photoComparisons, shortFoodDays, weeksUntilMonthly, windowWeightChange,
} from "../engine/monthlyReview";
import { getAnsweredDayIds } from "./foodDayMark";
import { MEASUREMENT_SITES, PHOTO_POSES } from "../domain/body/types";
import type { ReviewWeek, WeeklyReviewRecord } from "../domain/review/types";

/** Local calendar date (YYYY-MM-DD), the unit measurements and photos are dated in. */
function calendarDate(at: Date): string {
  return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`;
}

/** The first week anyone saved a review for: the monthly count starts there. */
export function firstReviewedWeekStart(records: readonly WeeklyReviewRecord[]): string | null {
  return records.reduce<string | null>((first, record) => (first === null || record.weekStart < first ? record.weekStart : first), null);
}

/** A cheap read for the TODAY line and the review header: is this week the monthly one? */
export async function getMonthlyCadence(week: ReviewWeek) {
  const first = firstReviewedWeekStart(await getWeeklyReviewRecords());
  return { monthly: isMonthlyReviewWeek(week, first), weeksUntil: weeksUntilMonthly(week, first) };
}

/**
 * REVIEW-001 monthly review: body composition over the 28 lived days ending
 * with the reviewed week. Read only, from the existing BODY queries; facts and
 * differences only, missing stays missing. Not a monthly week → no body read.
 */
export async function getMonthlyReview(week: ReviewWeek) {
  const cadence = await getMonthlyCadence(week);
  if (!cadence.monthly) return { ...cadence, body: null };
  const window = monthlyWindow(week);
  const from = Date.parse(window.start), to = Date.parse(window.end);
  const fromDate = calendarDate(new Date(window.start));
  const toDate = calendarDate(new Date(to - 86_400_000));

  const summaries = await getDaySummaries();
  const inWindow = summaries.filter((day) => day.endedAt !== undefined && Date.parse(day.livedDayStart) >= from && Date.parse(day.livedDayStart) < to);
  const included = new Set(inWindow.map((day) => day.beyondDayId));
  const weights = (await getCountedBodyweightSources()).flatMap((row) => row.beyondDayId && included.has(row.beyondDayId)
    ? [{ dayId: row.beyondDayId, lbs: row.weightLbs, at: row.recordedAt, rootId: row.rootEventId }] : []);
  const rows = projectReviewRows(summaries, weights, new Date(window.start), MONTHLY_WINDOW_DAYS);
  const [measurements, photos, answered] = await Promise.all([getMeasurements(), getProgressPhotos(), getAnsweredDayIds()]);
  // GRAYSON-MISSION-REVIEW-001 slice A: days that look short, suggested for "Not fully logged" (never marked by itself).
  const shortDays = shortFoodDays(inWindow.flatMap((d) => d.kcal !== undefined ? [{ beyondDayId: d.beyondDayId, livedDayStart: d.livedDayStart, kcal: d.kcal }] : []), answered);

  return {
    ...cadence,
    body: {
      window, fromDate, toDate,
      weight: windowWeightChange(rows, window),
      measurements: measurementChanges(measurements, fromDate, toDate, MEASUREMENT_SITES),
      photos: photoComparisons(photos, fromDate, toDate, PHOTO_POSES),
      shortDays,
    },
  };
}
export type MonthlyReview = Awaited<ReturnType<typeof getMonthlyReview>>;
