import { db } from "../persistence/db";
import type { DaySummary } from "../engine/dayLedger";
import type { Period } from "../domain/health/activityImport";
import type { PerformedSet } from "../domain/workout/types";
import { restingByPeriod } from "../domain/health/measuredSeries";
import { formatLocalDate } from "../engine/scheduledContext";
import { mostRecentBoundaryAtOrBefore } from "../engine/dayRollover";
import { livedDayBoundary } from "../engine/livedDaySeries";
import { projectReviewRows } from "../engine/reviewOverview";
import { estimatedOneRepMax } from "../engine/blockReview";
import { getDaySummaries } from "./dayLedgerQueries";
import { getCountedBodyweightSources } from "./bodyTrendQueries";
import { getUndoneSetIds } from "./trainQueries";
import { getDailyChecks, type CheckRow } from "./dailyChecks";
import { getShotPlan, getShots } from "./shotLogQueries";
import { diffVerdict, meanDiffInterval, type DiffVerdict } from "./tryExperiment";

/**
 * GRAYSON-DAILY-CHECKS-001 (L16i): patterns, not streaks. Under the 4w and 12w counts on Daily checks, and in a fold
 * of L8's block review, at most three "moved together" lines: one check against sleep, protein, resting heart rate,
 * weight or lifts, each in plain words with its counts and "(could be chance)". Like is compared with like: work days
 * with work days and days off with days off; a day whose kind isn't known sits on neither side. A side is the days he
 * answered: ✓ against ×. Not recorded is never "no", a paused day is left out, and nothing pre-lit from records counts
 * until he saved it. A line needs MIN_PATTERN_DAYS a side with the measure recorded, and the Welch 95% interval of Try
 * and What moves (tryExperiment.ts) to show a clear direction beyond the measure's "about the same" band.
 *
 * The shot line (idea 13): protein on days 1 to 3 after a shot against other days, from his own logs only, when the
 * shot log is on and holds MIN_SHOTS shots in the span. No reason is given and no medical or meal-timing claim made.
 *
 * Read only: nothing here is saved, and nothing feeds Delta, TODAY, a suggestion or the Engine.
 */

export const MIN_PATTERN_DAYS = 8;
export const MAX_PATTERN_LINES = 3;
export const MIN_SHOTS = 4;
/** Days 1 to 3 after the shot's lived day. */
export const AFTER_SHOT_DAYS = 3;

export type PatternMeasure = "SLEEP" | "PROTEIN" | "RESTING" | "WEIGHT" | "LIFTS";
const MEASURES: readonly PatternMeasure[] = ["SLEEP", "PROTEIN", "RESTING", "WEIGHT", "LIFTS"];
/** What counts as "about the same": 15 min of sleep, 10 g of protein, 2 bpm, 0.3 lb, 2% on a lift. */
export const PATTERN_BAND: Record<PatternMeasure, number> = { SLEEP: 15, PROTEIN: 10, RESTING: 2, WEIGHT: 0.3, LIFTS: 2 };

/** One finished lived day's numbers. Missing is missing, never zero. */
export interface PatternDay {
  /** YYYY-MM-DD of the lived day's 16:30 start, as Daily checks dates it. */
  date: string;
  context: "WORK" | "OFF" | "UNKNOWN";
  sleepMinutes?: number;
  protein?: number;
  resting?: number;
  /** Weight the next lived day minus this one's, lb (both recorded). */
  weightChange?: number;
  /** His lifts that day against his usual for each lift in the span, % (lift days only). */
  lifts?: number;
}

/** One check's saved answers by date: ✓ (with) or × (without). Unanswered and paused days are absent. */
export interface PatternCheck { key: string; kind: "HABIT" | "QUIT"; name: string; answers: ReadonlyMap<string, boolean> }

export interface PatternLine {
  id: string;
  text: string;
  measure: PatternMeasure;
  verdict: DiffVerdict;
  nWith: number;
  nWithout: number;
  diff: number;
  lo: number;
  hi: number;
}

export interface CheckPatterns {
  /** At most three, most certain first. */
  lines: PatternLine[];
  /** The 12w view and the block review: the shot line, when the shot log backs it. */
  shot: PatternLine | null;
}

const valueOf = (day: PatternDay, measure: PatternMeasure): number | undefined =>
  measure === "SLEEP" ? day.sleepMinutes : measure === "PROTEIN" ? day.protein : measure === "RESTING" ? day.resting
    : measure === "WEIGHT" ? day.weightChange : day.lifts;

const round = (n: number, step = 1) => Math.round(n / step) * step;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "your sleep that day ran 25 minutes longer" for a measure and a signed difference (with − without). */
export function measureWords(measure: PatternMeasure, diff: number): string {
  const up = diff > 0, size = Math.abs(diff);
  switch (measure) {
    case "SLEEP": return `your sleep that day ran ${plural(Math.max(1, round(size)), "minute")} ${up ? "longer" : "shorter"}`;
    case "PROTEIN": return `your protein that day ran ${Math.max(1, round(size))} g ${up ? "higher" : "lower"}`;
    case "RESTING": return `your resting heart rate that day ran ${Math.max(1, round(size))} bpm ${up ? "higher" : "lower"}`;
    case "WEIGHT": return `your weight by the next day ran ${Math.max(0.1, round(size, 0.1)).toFixed(1)} lb ${up ? "higher" : "lower"}`;
    case "LIFTS": return `your lifts that day, against your usual for each, ran ${Math.max(1, round(size))}% ${up ? "stronger" : "lighter"}`;
  }
}

const kindDays = (context: "WORK" | "OFF", n: number) => context === "WORK" ? (n === 1 ? "work day" : "work days") : (n === 1 ? "day off" : "days off");

/** Pure: the line's words. "On 12 work days with Vigorous exercise, … than on 30 work days without (could be chance)." */
export function patternText(check: Pick<PatternCheck, "kind" | "name">, context: "WORK" | "OFF", measure: PatternMeasure, nWith: number, nWithout: number, diff: number): string {
  const withWords = check.kind === "QUIT" ? "when you had a drink" : `with ${check.name}`;
  const withoutWords = check.kind === "QUIT" ? "with no alcohol" : "without";
  return `On ${nWith} ${kindDays(context, nWith)} ${withWords}, ${measureWords(measure, diff)} than on ${nWithout} ${kindDays(context, nWithout)} ${withoutWords} (could be chance).`;
}

/** Pure: every check against every measure, work days and days off apart; at most MAX_PATTERN_LINES clear ones. */
export function patternLines(days: readonly PatternDay[], checks: readonly PatternCheck[]): PatternLine[] {
  const lines: (PatternLine & { width: number })[] = [];
  for (const check of checks) {
    for (const context of ["WORK", "OFF"] as const) {
      for (const measure of MEASURES) {
        const withValues: number[] = [], withoutValues: number[] = [];
        for (const day of days) {
          if (day.context !== context) continue;
          const side = check.answers.get(day.date), value = valueOf(day, measure);
          if (side === undefined || value === undefined || !Number.isFinite(value)) continue;
          (side ? withValues : withoutValues).push(value);
        }
        if (withValues.length < MIN_PATTERN_DAYS || withoutValues.length < MIN_PATTERN_DAYS) continue;
        const interval = meanDiffInterval(withValues, withoutValues);
        if (!interval) continue;
        const verdict = diffVerdict(interval.diff, interval.lo, interval.hi, PATTERN_BAND[measure]);
        if (verdict !== "up" && verdict !== "down") continue;
        lines.push({
          id: `${check.key}|${context}|${measure}`,
          text: patternText(check, context, measure, interval.nA, interval.nB, interval.diff),
          measure, verdict, nWith: interval.nA, nWithout: interval.nB, diff: interval.diff, lo: interval.lo, hi: interval.hi,
          width: (interval.hi - interval.lo) / PATTERN_BAND[measure],
        });
      }
    }
  }
  // Most certain first: the narrowest interval for its measure's band; then the most days.
  return lines.sort((a, b) => a.width - b.width || (b.nWith + b.nWithout) - (a.nWith + a.nWithout) || a.id.localeCompare(b.id))
    .slice(0, MAX_PATTERN_LINES).map(({ width: _width, ...line }) => line);
}

const addDays = (date: string, n: number) => {
  const [y, m, d] = date.split("-").map(Number);
  return formatLocalDate(new Date(y!, m! - 1, d! + n, 12));
};

/**
 * Pure: protein on days 1 to 3 after a shot against the other days of the span (shot days themselves on neither side).
 * Null under MIN_SHOTS shots in the span, under MIN_PATTERN_DAYS a side, or when it can't tell. "About the same" shows.
 */
export function shotProteinLine(days: readonly PatternDay[], shotDates: readonly string[]): PatternLine | null {
  const inSpan = new Set(days.map((d) => d.date));
  const shots = [...new Set(shotDates)].filter((d) => inSpan.has(d));
  if (shots.length < MIN_SHOTS) return null;
  const shotDay = new Set(shots), after = new Set<string>();
  for (const s of shots) for (let i = 1; i <= AFTER_SHOT_DAYS; i++) after.add(addDays(s, i));
  const withValues: number[] = [], withoutValues: number[] = [];
  for (const day of days) {
    if (day.protein === undefined || !Number.isFinite(day.protein)) continue;
    if (after.has(day.date)) withValues.push(day.protein);
    else if (!shotDay.has(day.date)) withoutValues.push(day.protein);
  }
  if (withValues.length < MIN_PATTERN_DAYS || withoutValues.length < MIN_PATTERN_DAYS) return null;
  const interval = meanDiffInterval(withValues, withoutValues);
  if (!interval) return null;
  const verdict = diffVerdict(interval.diff, interval.lo, interval.hi, PATTERN_BAND.PROTEIN);
  if (verdict === "unsure") return null;
  const lead = `On ${plural(interval.nA, "day")} in the three days after a shot, your protein`;
  const tail = `on ${plural(interval.nB, "other day")} (could be chance).`;
  const text = verdict === "same"
    ? `${lead} ran about the same as ${tail}`
    : `${lead} ran ${Math.max(1, round(Math.abs(interval.diff)))} g ${interval.diff > 0 ? "higher" : "lower"} than ${tail}`;
  return { id: "shot|PROTEIN", text, measure: "PROTEIN", verdict, nWith: interval.nA, nWithout: interval.nB, diff: interval.diff, lo: interval.lo, hi: interval.hi };
}

/** Pure: Daily checks' rows as saved answers by date, from `from` to `to`. Paused, unanswered and pre-lit days are out. */
export function checksFromRows(rows: readonly CheckRow[], from: string, to: string): PatternCheck[] {
  const out: PatternCheck[] = [];
  for (const row of rows) {
    if (row.kind === "EATING") continue;
    const answers = new Map<string, boolean>();
    for (const day of row.days) {
      if (day.date < from || day.date > to || day.paused) continue;
      if (day.answer === "DONE") answers.set(day.date, true);
      else if (day.answer === "NOT_DONE") answers.set(day.date, false);
    }
    out.push({ key: row.key, kind: row.kind, name: row.name, answers });
  }
  return out;
}

interface SummaryLike { beyondDayId: string; workouts: DaySummary["workouts"] }

/**
 * Pure: each lift day's lifts against his usual for each lift in the span (the median of that lift's best estimated
 * max per workout), as a mean %. A lift done in only one workout of the span has no usual and is left out.
 */
export function liftsByDate(sets: readonly PerformedSet[], undone: ReadonlySet<string>, summaries: readonly SummaryLike[], dateOfDay: ReadonlyMap<string, string>): Map<string, number> {
  const sessionDate = new Map<string, string>();
  for (const day of summaries) {
    const date = dateOfDay.get(day.beyondDayId);
    if (!date) continue;
    for (const w of day.workouts) {
      if ((w.status === "COMPLETED" || w.status === "PARTIAL") && (w.sessionType === "STANDARD" || w.sessionType === "REDUCED")) sessionDate.set(w.sessionId, date);
    }
  }
  const best = new Map<string, { exerciseId: string; date: string; max: number }>();
  for (const set of sets) {
    const date = sessionDate.get(set.sessionId);
    if (!date || undone.has(set.id) || set.skipped || set.setKind === "WARMUP" || set.setKind === "DROP" || set.substitutedName) continue;
    const max = estimatedOneRepMax(set.weight, set.reps);
    if (max === null) continue;
    const key = `${set.sessionId}:${set.exerciseId}`, prior = best.get(key);
    if (!prior || max > prior.max) best.set(key, { exerciseId: set.exerciseId, date, max });
  }
  const byLift = new Map<string, number[]>();
  for (const b of best.values()) byLift.set(b.exerciseId, [...(byLift.get(b.exerciseId) ?? []), b.max]);
  const usual = new Map<string, number>();
  for (const [id, maxes] of byLift) {
    if (maxes.length < 2) continue;
    const sorted = [...maxes].sort((a, b) => a - b), mid = Math.floor(sorted.length / 2);
    usual.set(id, sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2);
  }
  const byDate = new Map<string, number[]>();
  for (const b of best.values()) {
    const u = usual.get(b.exerciseId);
    if (!u) continue;
    byDate.set(b.date, [...(byDate.get(b.date) ?? []), (b.max / u - 1) * 100]);
  }
  return new Map([...byDate].map(([date, values]) => [date, values.reduce((a, b) => a + b, 0) / values.length]));
}

/** The lived day (16:30 start) of a YYYY-MM-DD date. */
function dayStartOf(date: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  return mostRecentBoundaryAtOrBefore(new Date(y!, m! - 1, d!, 20));
}

/** Read only: the finished lived days from `from` to `to` (YYYY-MM-DD) with their numbers. */
export async function getPatternDays(from: string, to: string, now: Date = new Date()): Promise<PatternDay[]> {
  const start = dayStartOf(from), current = mostRecentBoundaryAtOrBefore(now);
  let count = 0;
  for (let at = start; formatLocalDate(at) <= to && at.getTime() < current.getTime() && count < 400; at = livedDayBoundary(at, -1)) count += 1;
  if (count === 0) return [];
  const [summaries, weighIns, resting, sets, undone] = await Promise.all([
    getDaySummaries(), getCountedBodyweightSources(), db.externalRestingHeartRates.toArray(),
    db.performedSets.toArray(), getUndoneSetIds(),
  ]);
  const weights = weighIns.flatMap((w) => w.beyondDayId ? [{ dayId: w.beyondDayId, lbs: w.weightLbs, at: w.recordedAt, rootId: w.rootEventId }] : []);
  // One more row than the span: the next day's weight for the last day's change.
  const rows = projectReviewRows(summaries, weights, start, count + 1);
  const periods: Period[] = rows.map((row) => ({ from: Date.parse(row.start), to: livedDayBoundary(new Date(row.start), -1).getTime(), dayId: row.dayIds[0] ?? null }));
  const restingValues = restingByPeriod(periods, resting, now.getTime());
  const dateOfDay = new Map(rows.flatMap((row) => row.dayIds.map((id) => [id, formatLocalDate(new Date(row.start))] as const)));
  const lifts = liftsByDate(sets as unknown as PerformedSet[], undone, summaries.filter((s) => dateOfDay.has(s.beyondDayId)), dateOfDay);
  return rows.slice(0, count).map((row, i): PatternDay => {
    const date = formatLocalDate(new Date(row.start));
    const next = rows[i + 1];
    const day: PatternDay = { date, context: row.context };
    if (row.sleepHours !== undefined && Number.isFinite(row.sleepHours)) day.sleepMinutes = row.sleepHours * 60;
    if (row.protein !== undefined && Number.isFinite(row.protein)) day.protein = row.protein;
    const r = restingValues[i]?.value;
    if (r !== undefined && r !== null && Number.isFinite(r)) day.resting = r;
    if (row.weight !== undefined && next?.weight !== undefined) day.weightChange = next.weight - row.weight;
    const l = lifts.get(date);
    if (l !== undefined) day.lifts = l;
    return day;
  });
}

/** Read only: the lines for his checks from `from` to `to`; the shot line only when `withShot` (12w, block review). */
export async function getPatternsBetween(from: string, to: string, options: { withShot: boolean; now?: Date }): Promise<CheckPatterns> {
  const now = options.now ?? new Date();
  const [view, days, shotLogOn, shots] = await Promise.all([
    getDailyChecks(now), getPatternDays(from, to, now),
    options.withShot ? getShotPlan().then((p) => p.on, () => false) : Promise.resolve(false),
    options.withShot ? getShots().catch(() => []) : Promise.resolve([]),
  ]);
  if (days.length === 0) return { lines: [], shot: null };
  const checks = checksFromRows(view.rows, from, to);
  const shotDates = shots.map((s) => formatLocalDate(mostRecentBoundaryAtOrBefore(new Date(s.takenAt))));
  return { lines: patternLines(days, checks), shot: shotLogOn ? shotProteinLine(days, shotDates) : null };
}

/** Read only: Daily checks' 4w or 12w view: the last 28 or 84 finished lived days. The shot line is the 12w view's. */
export function getCheckPatterns(weeks: 4 | 12, now: Date = new Date()): Promise<CheckPatterns> {
  const current = mostRecentBoundaryAtOrBefore(now);
  const from = formatLocalDate(livedDayBoundary(current, weeks * 7));
  const to = formatLocalDate(livedDayBoundary(current, 1));
  return getPatternsBetween(from, to, { withShot: weeks === 12, now });
}
