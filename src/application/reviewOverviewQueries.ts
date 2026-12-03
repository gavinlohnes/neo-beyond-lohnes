import { getDaySummaries } from "./dayLedgerQueries";
import { getCountedBodyweightSources } from "./bodyTrendQueries";
import { projectReviewOverview, reviewEligibleDays } from "../engine/reviewOverview";
import { getNutritionTargets } from "./nutritionTargetQueries";

/** Canonical corrections/voids first; no raw-log arithmetic, writes or Engine evaluation. */
export async function getReviewOverview(now = new Date()) {
  const [summaries, targets] = await Promise.all([getDaySummaries(), getNutritionTargets()]);
  const included = new Set(reviewEligibleDays(summaries, now).map((day) => day.beyondDayId));
  const weights = (await getCountedBodyweightSources()).flatMap((row) => row.beyondDayId && included.has(row.beyondDayId)
    ? [{ dayId: row.beyondDayId, lbs: row.weightLbs, at: row.recordedAt, rootId: row.rootEventId }] : []);
  return { ...projectReviewOverview(summaries, weights, now), strengthSessionsTargetPerWeek: targets.strengthSessionsTargetPerWeek };
}
