import { db } from "../persistence/db";
import type { NutritionTargets } from "../domain/common/types";
import type { ExternalSleepRevision } from "../domain/health/sleepImport";
import { recentPeriods, restingByPeriod, sleepByPeriod, stepsByPeriod, type PeriodValue } from "../domain/health/measuredSeries";
import { UNUSUAL_SPECS } from "../domain/health/unusual";
import type { DaySummary } from "../engine/dayLedger";
import type { ExpenditureReadout } from "../engine/expenditure";
import { finishedLivedDays, groupLivedDays, inLivedDayWindow, livedDayBoundary } from "../engine/livedDaySeries";
import { firstFix, plateauSettings, stallState, type PlateauFix, type PlateauSettings, type PlateauWeekInput, type StallState } from "../engine/plateau";
import { formatLocalDate } from "../engine/scheduledContext";
import { MAIN_SLEEP_MIN_MINUTES } from "../engine/sleepRhythm";
import { getBodyweightHistoryWithSources, type WeighIn } from "./bodyTrendQueries";
import { roughWeekDates } from "./roughWeekQueries";
import { HOLD_BAND_LBS, type CalorieProposal } from "./targetProposal";
import { weeklyLogging } from "./weeklyLogging";
import { sevenDayTrendRate } from "./weeklyPace";
import { readWeightTrendPreference, TREND_ALPHA } from "./weightTrend";

/**
 * GRAYSON-PLATEAU-001 L6b: what the Weekly check-in's THIS WEEK shows, and the fact Delta's weekly review reads. It
 * gathers each finished week (the check-in's last 7 finished lived days, then the 7 before, and so on) and the
 * measured Garmin series, then lets `engine/plateau.ts` decide. Read-only: nothing here writes.
 */
export interface PlateauCheck {
  state: StallState;
  fix: PlateauFix;
  settings: PlateauSettings;
}

export interface PlateauInputs {
  now: Date;
  history: readonly WeighIn[];
  targets: Pick<NutritionTargets, "plateau" | "weightChangeTargetPercentPerWeek" | "goalWeightLbs">;
  daySummaries: readonly DaySummary[];
  partial: ReadonlySet<string>;
  answered: ReadonlySet<string>;
  expenditure: ExpenditureReadout;
  proposal: CalorieProposal;
  guardrail: boolean;
  protein: { avgGrams?: number | undefined; targetGrams?: number | undefined };
}

const measured = (values: readonly PeriodValue[]) => values.flatMap((p) => !p.partial && p.value !== null ? [p.value] : []);

/** The logging check with his "Logged days needed" setting: enough logged days and fewer than 2 short days. */
export function loggingPasses(log: ReturnType<typeof weeklyLogging>, needed: number): boolean {
  return log.logged >= needed && new Set(log.short.map((day) => day.livedDayStart)).size < 2;
}

export async function projectPlateau(input: PlateauInputs): Promise<PlateauCheck> {
  const settings = plateauSettings(input.targets.plateau);
  // The stall rule is about losing: with a goal to hold or gain, it stays out of the way and the proposal shows as before.
  const direction = input.proposal.kind === "WAITING" ? undefined : input.proposal.direction;
  const goal = input.targets.goalWeightLbs, latest = input.history.at(-1)?.weightLbs;
  const losing = goal !== undefined && (direction !== undefined ? direction === "LOSE" : latest === undefined || latest - goal >= HOLD_BAND_LBS);
  const pace = losing ? input.targets.weightChangeTargetPercentPerWeek : undefined;
  const alpha = TREND_ALPHA[readWeightTrendPreference().windowDays];
  const livedDays = [...groupLivedDays(input.daySummaries).values()];
  // COMEBACK-001 section 8: a rough week covering any lived day of a week keeps that week out of the stall count.
  const roughOn = await roughWeekDates();

  const weeks: PlateauWeekInput[] = [];
  for (let k = 0; k < settings.stallWeeks; k++) {
    const window = finishedLivedDays(input.now, 7 * k, 7);
    const rate = sevenDayTrendRate(input.history, alpha, window.to);
    weeks.push({
      trend: rate && { startLbs: rate.startLbs, endLbs: rate.endLbs },
      workNights: livedDays.filter((day) => day.kind === "WORK" && inLivedDayWindow(day.livedDayStart, window)).length,
      loggingOk: loggingPasses(weeklyLogging(input.daySummaries, input.partial, input.answered, window.to), settings.loggedDaysNeeded),
      rough: Array.from({ length: 7 }, (_, d) => livedDayBoundary(window.from, -d)).some((start) => roughOn(formatLocalDate(start)) !== null),
    });
  }
  const maintenance = input.expenditure.kind === "ESTIMATE" ? (input.expenditure.lowKcal + input.expenditure.highKcal) / 2 : undefined;
  const state = stallState(weeks, pace, maintenance, settings);
  const proposal = input.proposal;
  const applies = proposal.kind === "PROPOSAL";
  const cuts = applies && (proposal.currentKcal === undefined ? proposal.direction === "LOSE" : proposal.kcal < proposal.currentKcal);

  // Garmin and the "doesn't count" marks are read only when a stall needs them.
  const empty = { excluded: 0, resting: { week: [], before: [] }, steps: { recent: [], before: [] }, sleep: [] as number[] };
  const extra = state.kind === "STALL" && !input.guardrail ? await stallEvidence(finishedLivedDays(input.now, 0, 7)) : empty;
  const fix = firstFix({
    state, settings, guardrail: input.guardrail, // Section 9 takes the place of the proposal's own "set how fast" wait.
    paceWanted: losing && input.proposal.kind === "WAITING" && input.proposal.reason === "NO_RATE", loggingOk: weeks[0]?.loggingOk ?? false, excludedWeighIns: extra.excluded,
    protein: input.protein, proposal: { applies, cuts }, resting: extra.resting, steps: extra.steps, sleepMinutes: extra.sleep,
  });
  return { state, fix, settings };
}

async function stallEvidence(week: { from: Date; to: Date }) {
  const from = week.from.getTime(), to = week.to.getTime();
  const [sources, days, hours, restingRows, pointers] = await Promise.all([
    getBodyweightHistoryWithSources(), db.beyondDays.toArray(), db.externalActivityHours.toArray(),
    db.externalRestingHeartRates.toArray(), db.externalSleepRecords.toArray(),
  ]);
  const revisions = await db.externalSleepRevisions.bulkGet(pointers.map((p) => p.revisionId));
  const sleeps = revisions.flatMap((r: ExternalSleepRevision | undefined) => (r ? [r.evidence] : []));
  const excluded = sources.filter((row) => row.excluded && Date.parse(row.recordedAt) >= from && Date.parse(row.recordedAt) < to).length;
  // Periods are lived days; the last one ends where the finished week ends, so `to - 1` is inside it.
  const weekPeriods = recentPeriods(days, to - 1, 7 + UNUSUAL_SPECS.resting.baselinePeriods);
  const resting = restingByPeriod(weekPeriods, restingRows, to);
  const stepPeriods = recentPeriods(days, to - 1, 42);
  const steps = stepsByPeriod(stepPeriods, hours, to);
  const sleep = sleepByPeriod(stepPeriods.slice(-14), sleeps, to);
  return {
    excluded,
    resting: { week: measured(resting.slice(-7)), before: measured(resting.slice(0, -7)) },
    steps: { recent: measured(steps.slice(-14)), before: measured(steps.slice(0, -14)) },
    sleep: measured(sleep).filter((minutes) => minutes >= MAIN_SLEEP_MIN_MINUTES),
  };
}
