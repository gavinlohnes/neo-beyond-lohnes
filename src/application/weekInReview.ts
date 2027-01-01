import { WEEKLY_INTERVIEW_QUESTIONS } from "./weeklyInterview";
import { getNights } from "./nightsQueries";
import { getWeeklyDashboard, type WeeklyDashboard } from "./weeklyDashboardQueries";
import { getNightFacts, nightNotices, outLate, type NightFacts } from "./nightNotices";
import { getSchedulePattern } from "./queries";
import { getNutritionTargets } from "./nutritionTargetQueries";
import { readTimedRecords } from "./dailyChecks";
import { getWeekAhead } from "./weekAheadQueries";
import { formatLocalDate } from "../engine/scheduledContext";
import { reviewMean, type ReviewRow } from "../engine/reviewOverview";
import type { ReviewWeek } from "../domain/review/types";

/**
 * GRAYSON-WEEKLY-REVIEW-V2-001 (Gavin, 2026-12-28 "Build v2"): the one-screen WEEK IN REVIEW on YOU. Read only, from the
 * weekly dashboard's lived-day rows and what he recorded: plain facts and counts, never a grade, a score or "on track".
 * Missing stays missing.
 */

export interface WeekCell {
  /** The lived day's date (YYYY-MM-DD, the 16:30 start's date). */
  date: string;
  context: ReviewRow["context"];
  /** The last recorded BEYOND day for this lived day, to open it; null when nothing was recorded. */
  dayId: string | null;
  busy: boolean;
  sleepHours?: number | undefined;
  lifts: number;
  runs: number;
}

export interface GoalRow {
  goalLbs: number;
  /** GRAYSON-GOAL-RANGE-001: the low end of his range, when he set one; `goalLbs` is the high end. */
  lowLbs?: number | undefined;
  /** With a range: this week's weigh-ins inside it (low to goal, both ends counted). */
  inRange?: number | undefined;
  /** This week's average of his counted weigh-ins; undefined with none. */
  weekAvg?: number | undefined;
  lastWeekAvg?: number | undefined;
  /** Weigh-ins this week, and how many were above the goal. */
  weighIns: number;
  above: number;
  /** lastWeekAvg − weekAvg (positive is down), when both weeks have weigh-ins. */
  downBy?: number | undefined;
  /** 0.5–1% of the week's average a week, lb. */
  pace?: { low: number; high: number } | undefined;
}

export interface NightsRow { worked: number; busy: number; withEnd: number; onTime: number; latestOut?: string | undefined }

export interface Tile { now?: number | undefined; last?: number | undefined }

export interface WeekAheadRow { from: string; to: string; workNights: number; off: number; days: { date: string; work: "WORK" | "OFF" | null }[] }

export interface WeekInReview {
  week: ReviewWeek;
  /** GRAYSON-SHIFT-TIMELINE-001 slice C: the 8-week line from YOU › NIGHTS (this week only; null below its floor). */
  nightsPattern: string | null;
  weeksBack: number;
  hasEarlier: boolean;
  workNights: number;
  offDays: number;
  /** One plain-facts line under the header. */
  headline: string;
  cells: WeekCell[];
  goal: GoalRow | null;
  nights: NightsRow;
  tiles: { sleep: Tile; training: Tile; protein: Tile };
  notices: string[];
  /** The days ahead from now; only on the latest week. */
  ahead: WeekAheadRow | null;
  /** The weekly interview's open questions. */
  interviewQuestions: number;
}

/** Review of #1110 (5): counted from the interview itself. */
export const INTERVIEW_QUESTIONS = WEEKLY_INTERVIEW_QUESTIONS.length;
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const round1 = (n: number) => Math.round(n * 10) / 10;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function weekAverage(d: WeeklyDashboard): number | undefined {
  const lbs = d.rows.flatMap((r) => r.weights.map((w) => w.lbs));
  return lbs.length ? reviewMean(lbs) : undefined;
}

/** Pure: the GOAL row. */
export function goalRow(goalLbs: number | undefined, week: WeeklyDashboard, lastWeek: WeeklyDashboard | null, lowLbs?: number): GoalRow | null {
  if (goalLbs === undefined) return null;
  const lbs = week.rows.flatMap((r) => r.weights.map((w) => w.lbs));
  const weekAvg = weekAverage(week);
  const lastWeekAvg = lastWeek ? weekAverage(lastWeek) : undefined;
  return {
    goalLbs, weekAvg: weekAvg === undefined ? undefined : round1(weekAvg), lastWeekAvg: lastWeekAvg === undefined ? undefined : round1(lastWeekAvg),
    weighIns: lbs.length, above: lbs.filter((x) => x > goalLbs).length,
    ...(lowLbs !== undefined && lowLbs < goalLbs ? { lowLbs, inRange: lbs.filter((x) => x >= lowLbs && x <= goalLbs).length } : {}),
    downBy: weekAvg !== undefined && lastWeekAvg !== undefined ? round1(lastWeekAvg - weekAvg) : undefined,
    pace: weekAvg === undefined ? undefined : { low: round1(weekAvg * 0.005), high: round1(weekAvg * 0.01) },
  };
}

/** Pure: the NIGHTS row. */
export function nightsRow(facts: readonly NightFacts[]): NightsRow {
  const withEnd = facts.filter((n) => n.endedAt && n.scheduledEnd);
  // Latest out by clock time after the shift (nights are on different dates): minutes past the scheduled end.
  const latest = withEnd.reduce<NightFacts | null>((a, b) => {
    if (!a) return b;
    const by = (n: NightFacts) => Date.parse(n.endedAt!) - Date.parse(n.scheduledEnd!);
    return by(b) > by(a) ? b : a;
  }, null);
  return {
    worked: facts.length, busy: facts.filter((n) => n.tag === "BUSY").length,
    withEnd: withEnd.length, onTime: withEnd.filter((n) => !outLate(n)).length,
    latestOut: latest?.endedAt ? hhmm(latest.endedAt) : undefined,
  };
}

/** Pure: the line under the header, facts only. */
export function weekHeadlineLine(cells: readonly WeekCell[], sleepAvg: number | undefined): string {
  const lifts = cells.reduce((n, c) => n + c.lifts, 0), runs = cells.reduce((n, c) => n + c.runs, 0);
  const parts = [
    sleepAvg === undefined ? "No sleep recorded" : `Slept ${sleepAvg.toFixed(1)} h on average`,
    lifts + runs === 0 ? "no workouts recorded" : [lifts ? plural(lifts, "lift") : "", runs ? plural(runs, "run") : ""].filter(Boolean).join(", "),
  ];
  return `${parts.join(" · ")}.`;
}

/** Read only: the WEEK IN REVIEW for the week `weeksBack` closed weeks ago. */
export async function getWeekInReview(weeksBack: number, now: Date = new Date()): Promise<WeekInReview> {
  const [week, lastWeek, pattern, targets] = await Promise.all([
    getWeeklyDashboard(weeksBack, now),
    getWeeklyDashboard(weeksBack + 1, now).catch(() => null),
    getSchedulePattern(),
    getNutritionTargets(),
  ]);
  const dates = week.rows.map((r) => formatLocalDate(new Date(r.start)));
  const lastDates = lastWeek ? lastWeek.rows.map((r) => formatLocalDate(new Date(r.start))) : [];
  const [facts, records, ahead] = await Promise.all([
    getNightFacts(week.rows, pattern),
    readTimedRecords(new Set([...dates, ...lastDates])),
    week.weeksBack === 0 ? getWeekAhead(now).catch(() => null) : Promise.resolve(null),
  ]);
  // GRAYSON-SHIFT-TIMELINE-001 slice C: one pattern line across the last 8 weeks, on this week's review only.
  const pattern8 = week.weeksBack === 0 ? await getNights(now).then((n) => n.line, () => null) : null;
  const busyIds = new Set(facts.filter((f) => f.tag === "BUSY").map((f) => f.dayId));
  const cells: WeekCell[] = week.rows.map((r, i) => {
    const dayId = r.dayIds.at(-1) ?? null;
    const recs = records.get(dates[i]!) ?? [];
    return {
      // Review of #1110 (4): a tag on either half of a split lived day marks the cell.
      date: dates[i]!, context: r.context, dayId, busy: r.dayIds.some((id) => busyIds.has(id)), sleepHours: r.sleepHours,
      lifts: recs.filter((t) => t.record.kind === "LIFT").length, runs: recs.filter((t) => t.record.kind === "RUN").length,
    };
  });
  const workouts = (d: string) => (records.get(d) ?? []).filter((t) => t.record.kind === "LIFT" || t.record.kind === "RUN").length;
  const lastCells = lastWeek ? lastDates.reduce((n, d) => n + workouts(d), 0) : undefined;
  const workNights = week.rows.filter((r) => r.context === "WORK").length;
  const offDays = week.rows.filter((r) => r.context === "OFF").length;
  const sleepAvg = week.headline.sleep.mean;
  return {
    week: week.week, weeksBack: week.weeksBack, hasEarlier: week.hasEarlier, workNights, offDays,
    headline: weekHeadlineLine(cells, sleepAvg),
    cells,
    goal: goalRow(targets.goalWeightLbs, week, lastWeek, targets.goalWeightLowLbs),
    nights: nightsRow(facts),
    nightsPattern: pattern8,
    tiles: {
      sleep: { now: sleepAvg, last: lastWeek?.headline.sleep.mean },
      training: { now: cells.reduce((n, c) => n + c.lifts + c.runs, 0), last: lastCells },
      protein: { now: week.headline.protein.mean, last: lastWeek?.headline.protein.mean },
    },
    notices: nightNotices(facts),
    ahead: ahead ? {
      from: ahead.days[0]!.date, to: ahead.days.at(-1)!.date,
      workNights: ahead.days.filter((d) => d.basis !== "UNKNOWN" && d.work === "WORK").length,
      off: ahead.days.filter((d) => d.basis !== "UNKNOWN" && d.work === "OFF").length,
      days: ahead.days.map((d) => ({ date: d.date, work: d.basis === "UNKNOWN" ? null : d.work })),
    } : null,
    interviewQuestions: INTERVIEW_QUESTIONS,
  };
}
