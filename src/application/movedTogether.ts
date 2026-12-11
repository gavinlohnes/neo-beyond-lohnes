import type { Period } from "../domain/health/activityImport";
import { restingByPeriod } from "../domain/health/measuredSeries";
import { livedDayBoundary } from "../engine/livedDaySeries";
import { projectReviewRows } from "../engine/reviewOverview";
import { formatLocalDate } from "../engine/scheduledContext";
import { db } from "../persistence/db";
import { getCountedBodyweightSources } from "./bodyTrendQueries";
import { getDailyChecks, type CheckRow } from "./dailyChecks";
import { getDaySummaries } from "./dayLedgerQueries";
import { livedDateOf } from "./eatingWindow";
import { getShotPlan, getShots } from "./shotLogQueries";
import { diffVerdict, meanDiffInterval } from "./tryExperiment";

/**
 * GRAYSON-DAILY-CHECKS-001 (L16i): patterns, not streaks. On Daily checks' 4w and 12w views, and in a fold of L8's
 * block review: at most three "moved together" lines. Each pairs one check (DONE days against NOT DONE days; a day with
 * no answer sits on neither side, so unknown is never "no") with one of his own numbers that lived day: sleep, protein,
 * resting heart rate, weight, or whether he logged a TRAIN session. Like days are compared with like: work days with
 * work days, days off with days off. A line needs at least MOVED_MIN_DAYS on each side and the same Welch 95% interval
 * Try experiments and What moves use to point one way; the words always say it could be chance. Read only: nothing
 * here feeds Delta, TODAY, a recommendation, L8's suggestions or the Engine.
 *
 * After a shot (idea 13): one line on the 12w view and in the fold, only with MOVED_MIN_SHOTS or more shots logged in
 * the range and the shot log on: protein on lived days 1 to 3 after a shot against his other days, from his own logs.
 * Hidden when the two averages are under MOVED_SHOT_MIN_GAP_G apart. No reason, no medical or meal-timing claim.
 */

export const MOVED_MIN_DAYS = 8;
export const MOVED_MAX_LINES = 3;
export const MOVED_MIN_SHOTS = 4;
/** The after-a-shot line stays hidden when the two averages are closer than this (grams of protein). */
export const MOVED_SHOT_MIN_GAP_G = 10;

export type MovedMeasure = "SLEEP" | "PROTEIN" | "RESTING" | "WEIGHT" | "TRAINED";
const MEASURES: readonly MovedMeasure[] = ["SLEEP", "PROTEIN", "RESTING", "WEIGHT", "TRAINED"];
/** What counts as "about the same", per measure: below it a clear difference isn't worth a line. */
export const MOVED_BAND: Record<MovedMeasure, number> = { SLEEP: 15, PROTEIN: 10, RESTING: 2, WEIGHT: 1, TRAINED: 0.15 };

export type DayKind = "WORK" | "OFF" | "UNKNOWN";
/** One lived day's own numbers. Missing is missing, never zero. */
export interface MovedDay {
  date: string;
  kind: DayKind;
  sleepMinutes?: number | undefined;
  proteinG?: number | undefined;
  resting?: number | undefined;
  weightLb?: number | undefined;
  trained?: boolean | undefined;
}
/** One check: its answers by lived date. QUIT's DONE is "had a drink". */
export interface MovedCheck {
  key: string;
  name: string;
  kind: "HABIT" | "QUIT";
  answers: Readonly<Record<string, "DONE" | "NOT_DONE">>;
  /** Leave out TRAINED (a check his TRAIN sessions already answer, so the pair would only repeat itself). */
  skipTrained?: boolean;
}
export interface MovedLine { id: string; text: string; nWith: number; nWithout: number; diff: number }

const valueOf = (day: MovedDay, measure: MovedMeasure): number | undefined => {
  const v = measure === "SLEEP" ? day.sleepMinutes : measure === "PROTEIN" ? day.proteinG : measure === "RESTING" ? day.resting
    : measure === "WEIGHT" ? day.weightLb : day.trained === undefined ? undefined : day.trained ? 1 : 0;
  return v !== undefined && Number.isFinite(v) ? v : undefined;
};
const kindWords: Record<DayKind, string> = { WORK: "work days", OFF: "days off", UNKNOWN: "days" };
const round1 = (n: number) => Math.round(n * 10) / 10;

function lineText(check: MovedCheck, measure: MovedMeasure, kind: DayKind, nWith: number, nWithout: number, meanWith: number, meanWithout: number): string | null {
  const days = kindWords[kind];
  const withWords = check.kind === "QUIT" ? "with a drink" : `with ${check.name}`;
  const opening = `On ${nWith} ${days} ${withWords}`;
  const rest = `than on ${nWithout} ${days} without (could be chance).`;
  const diff = meanWith - meanWithout;
  if (measure === "TRAINED") {
    const a = Math.round(meanWith * 100), b = Math.round(meanWithout * 100);
    if (a === b) return null;
    return `${opening}, you logged a TRAIN session on ${a}% of them, against ${b}% on ${nWithout} ${days} without (could be chance).`;
  }
  if (measure === "SLEEP") {
    const m = Math.round(Math.abs(diff));
    return m === 0 ? null : `${opening}, your sleep that day ran ${m} ${m === 1 ? "minute" : "minutes"} ${diff > 0 ? "longer" : "shorter"} ${rest}`;
  }
  if (measure === "PROTEIN") {
    const g = Math.round(Math.abs(diff));
    return g === 0 ? null : `${opening}, you ate ${g} g ${diff > 0 ? "more" : "less"} protein ${rest}`;
  }
  if (measure === "RESTING") {
    const b = Math.round(Math.abs(diff));
    return b === 0 ? null : `${opening}, your resting heart rate ran ${b} bpm ${diff > 0 ? "higher" : "lower"} ${rest}`;
  }
  const lb = round1(Math.abs(diff));
  return lb === 0 ? null : `${opening}, your weight read ${lb} lb ${diff > 0 ? "higher" : "lower"} ${rest}`;
}

/**
 * Pure: the lines for these lived dates, at most MOVED_MAX_LINES, the most certain first, one per check and measure.
 * Only a comparison with MOVED_MIN_DAYS a side, inside one kind of day, whose interval points one way past the band.
 */
export function movedTogetherLines(checks: readonly MovedCheck[], days: readonly MovedDay[], dates: ReadonlySet<string>): MovedLine[] {
  const inRange = days.filter((d) => dates.has(d.date));
  const candidates: (MovedLine & { width: number; pair: string })[] = [];
  for (const check of checks) {
    for (const measure of MEASURES) {
      if (measure === "TRAINED" && check.skipTrained) continue;
      for (const kind of ["WORK", "OFF", "UNKNOWN"] as const) {
        const withValues: number[] = [], withoutValues: number[] = [];
        for (const day of inRange) {
          if (day.kind !== kind) continue;
          const answer = check.answers[day.date], value = valueOf(day, measure);
          if (!answer || value === undefined) continue;
          (answer === "DONE" ? withValues : withoutValues).push(value);
        }
        if (withValues.length < MOVED_MIN_DAYS || withoutValues.length < MOVED_MIN_DAYS) continue;
        const interval = meanDiffInterval(withValues, withoutValues);
        if (!interval) continue;
        const verdict = diffVerdict(interval.diff, interval.lo, interval.hi, MOVED_BAND[measure]);
        if (verdict !== "up" && verdict !== "down") continue;
        const text = lineText(check, measure, kind, interval.nA, interval.nB, interval.meanA, interval.meanB);
        if (!text) continue;
        candidates.push({
          id: `${check.key}|${measure}|${kind}`, pair: `${check.key}|${measure}`, text, nWith: interval.nA, nWithout: interval.nB,
          diff: interval.diff, width: (interval.hi - interval.lo) / MOVED_BAND[measure],
        });
      }
    }
  }
  candidates.sort((a, b) => a.width - b.width || a.id.localeCompare(b.id));
  const out: MovedLine[] = [];
  const pairs = new Set<string>();
  for (const c of candidates) {
    if (out.length >= MOVED_MAX_LINES) break;
    if (pairs.has(c.pair)) continue;
    pairs.add(c.pair);
    out.push({ id: c.id, text: c.text, nWith: c.nWith, nWithout: c.nWithout, diff: c.diff });
  }
  return out;
}

const addDays = (date: string, n: number) => { const [y, m, d] = date.split("-").map(Number); return formatLocalDate(new Date(y!, m! - 1, d! + n, 12)); };

/**
 * Pure: the after-a-shot line, or null. Needs MOVED_MIN_SHOTS shots on lived dates in range, and MOVED_MIN_DAYS days
 * with protein on each side, and MOVED_SHOT_MIN_GAP_G or more between the two averages. Days 1 to 3 after a shot's
 * lived day against his other days. His logs, no reason given.
 */
export function shotProteinLine(days: readonly MovedDay[], shotDates: readonly string[], dates: ReadonlySet<string>): MovedLine | null {
  const shots = [...new Set(shotDates)].filter((d) => dates.has(d));
  if (shots.length < MOVED_MIN_SHOTS) return null;
  const after = new Set(shots.flatMap((d) => [1, 2, 3].map((n) => addDays(d, n))));
  const a: number[] = [], b: number[] = [];
  for (const day of days) {
    if (!dates.has(day.date)) continue;
    const p = valueOf(day, "PROTEIN");
    if (p === undefined) continue;
    (after.has(day.date) ? a : b).push(p);
  }
  if (a.length < MOVED_MIN_DAYS || b.length < MOVED_MIN_DAYS) return null;
  const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
  const ma = Math.round(mean(a)), mb = Math.round(mean(b));
  if (Math.abs(ma - mb) < MOVED_SHOT_MIN_GAP_G) return null;
  return {
    id: "shot|PROTEIN", nWith: a.length, nWithout: b.length, diff: ma - mb,
    text: `On ${a.length} days 1 to 3 after a shot, you logged ${ma} g of protein on average, against ${mb} g on ${b.length} other days. From the shot log and your food logs (could be chance).`,
  };
}

// ---------------------------------------------------------------------------------------------------- reading

/** His checks as MovedChecks, from Daily checks' own rows (the Eating Window row isn't an answer). */
export function checksFromRows(rows: readonly CheckRow[], liftHabitId: string | null): MovedCheck[] {
  const out: MovedCheck[] = [];
  for (const row of rows) {
    if (row.kind === "EATING") continue;
    const answers: Record<string, "DONE" | "NOT_DONE"> = {};
    for (const d of row.days) if (d.answer === "DONE" || d.answer === "NOT_DONE") answers[d.date] = d.answer;
    out.push({
      key: row.key, name: row.name, kind: row.kind, answers,
      ...(row.kind === "HABIT" && row.habitId === liftHabitId ? { skipTrained: true } : {}),
    });
  }
  return out;
}

/** The lived days `from` to `through` ("YYYY-MM-DD", both included), each with its own numbers. */
async function movedDays(from: string, through: string, now: Date): Promise<MovedDay[]> {
  const [summaries, weights, resting] = await Promise.all([
    getDaySummaries(), getCountedBodyweightSources(), db.externalRestingHeartRates.toArray(),
  ]);
  const [y, m, d] = from.split("-").map(Number);
  const start = new Date(y!, m! - 1, d!, 16, 30);
  let count = 0;
  for (let at = from; at <= through && count < 400; at = addDays(at, 1)) count += 1;
  const rows = projectReviewRows(summaries, weights.flatMap((w) => w.beyondDayId ? [{ dayId: w.beyondDayId, lbs: w.weightLbs, at: w.recordedAt, rootId: w.rootEventId }] : []), start, count);
  const periods: Period[] = rows.map((row) => ({ from: Date.parse(row.start), to: livedDayBoundary(new Date(row.start), -1).getTime(), dayId: row.dayIds[0] ?? null }));
  const restingValues = restingByPeriod(periods, resting, now.getTime());
  return rows.map((row, i) => ({
    date: formatLocalDate(new Date(row.start)), kind: row.context,
    sleepMinutes: row.sleepHours !== undefined ? row.sleepHours * 60 : undefined,
    proteinG: row.protein, resting: restingValues[i]?.value ?? undefined, weightLb: row.weight,
    trained: row.dayIds.length ? row.sessions > 0 : undefined,
  }));
}

export interface MovedTogether { lines: MovedLine[]; shot: MovedLine | null }

/**
 * Read only: the lines for the finished lived days `from` to `through` (today, still under way, is left out). The shot
 * line only with `withShot` (the 12w view and the block review) and the shot log on.
 */
export async function getMovedTogether(from: string, through: string, options: { now?: Date; withShot?: boolean } = {}): Promise<MovedTogether> {
  const now = options.now ?? new Date();
  const today = livedDateOf(now);
  const last = through >= today ? addDays(today, -1) : through;
  if (last < from) return { lines: [], shot: null };
  const [view, days] = await Promise.all([getDailyChecks(now), movedDays(from, last, now)]);
  const dates = new Set(days.map((d) => d.date));
  const liftHabit = view.settings?.records.LIFT ?? null;
  const lines = movedTogetherLines(checksFromRows(view.rows, liftHabit), days, dates);
  let shot: MovedLine | null = null;
  if (options.withShot) {
    const [plan, shots] = await Promise.all([getShotPlan().catch(() => null), getShots().catch(() => [])]);
    if (plan?.on) shot = shotProteinLine(days, shots.map((s) => livedDateOf(new Date(s.takenAt))), dates);
  }
  return { lines, shot };
}
