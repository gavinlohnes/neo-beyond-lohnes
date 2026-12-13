import type { WeighIn } from "./bodyTrendQueries";
import { calendarDaysBetween as daysBetween, localDate, smoothWeights } from "./weightTrend";

/**
 * GRAYSON-BODY-DATA-001 L17e (Gavin, 2026-12-09, "All five"): readings from his own tape and his height, entered once in
 * L17d. Pure: no database, no clock. Read only: nothing here changes targets, protein, calories, the block review or
 * Delta, and nothing here warns. Every number it gives is labelled an estimate where it shows.
 *
 * - Waist-to-height: his waist over his height, two decimals. No cutoff, no range, no verdict.
 * - Body fat: the US Navy circumference formula, men's form (Hodgdon and Beckett, 1984; public), in inches, from a day
 *   with both a waist and a neck tape. openScale uses the same public formula; none of its code is copied.
 * - Lean mass: the body-fat estimates smoothed with the weight trend's own elapsed-time method and Smoothing setting
 *   (alpha), then that day's trend weight × (1 − smoothed body fat). Shows after 3 waist-and-neck days over 2 weeks.
 */

export const LEAN_MIN_TAPE_DAYS = 3;
export const LEAN_MIN_SPAN_DAYS = 14;
/** A tape day borrows the trend weight from that day or up to a week before it, never after. */
export const LEAN_TREND_LOOKBACK_DAYS = 7;

export interface TapeEntry { site: string; inches: number; measuredOn: string }
export interface TapeDay { date: string; waistIn: number; neckIn: number }
export interface RatioPoint { date: string; ratio: number }
export interface LeanPoint { date: string; bodyFatPercent: number; leanLbs: number }
export type LeanMassLine =
  | { status: "NO_HEIGHT" }
  | { status: "WAITING"; tapeDays: number; spanDays: number }
  | { status: "NO_TREND" }
  | { status: "READY"; points: LeanPoint[]; latest: LeanPoint };

const round2 = (n: number) => Math.round(n * 100) / 100;
const round1 = (n: number) => Math.round(n * 10) / 10;

const usableHeight = (height: number | undefined): height is number => height !== undefined && Number.isFinite(height) && height > 0;

/** Waist over height to two decimals, or null without both. */
export function waistToHeight(waistIn: number, heightIn: number | undefined): number | null {
  if (!usableHeight(heightIn) || !(Number.isFinite(waistIn) && waistIn > 0)) return null;
  return round2(waistIn / heightIn);
}

/**
 * The US Navy circumference estimate, men's form, in inches:
 * 86.010 × log10(waist − neck) − 70.041 × log10(height) + 36.76. Null when the tape can't give one (no height, the neck
 * not smaller than the waist, or a result outside 0 to 100).
 */
export function navyBodyFatPercent(waistIn: number, neckIn: number, heightIn: number | undefined): number | null {
  if (!usableHeight(heightIn) || !(waistIn > neckIn) || !(neckIn > 0)) return null;
  const percent = 86.010 * Math.log10(waistIn - neckIn) - 70.041 * Math.log10(heightIn) + 36.76;
  return Number.isFinite(percent) && percent > 0 && percent < 100 ? percent : null;
}

/** The last tape per site per date, in the order the entries are given (record order); dates ascending. */
function lastBySiteAndDate(entries: readonly TapeEntry[], site: string): Map<string, number> {
  const byDate = new Map<string, number>();
  for (const entry of entries) if (entry.site === site) byDate.set(entry.measuredOn, entry.inches);
  return new Map([...byDate].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/** Dates with both a waist and a neck tape, oldest first; two tapes of one site on a day, the later logged counts. */
export function tapeDays(entries: readonly TapeEntry[]): TapeDay[] {
  const waists = lastBySiteAndDate(entries, "WAIST");
  const necks = lastBySiteAndDate(entries, "NECK");
  return [...waists].filter(([date]) => necks.has(date)).map(([date, waistIn]) => ({ date, waistIn, neckIn: necks.get(date)! }));
}

/** Waist-to-height for every waist date, oldest first (the later logged tape of a day counts). */
export function waistToHeightSeries(entries: readonly TapeEntry[], heightIn: number | undefined): RatioPoint[] {
  if (!usableHeight(heightIn)) return [];
  return [...lastBySiteAndDate(entries, "WAIST")].map(([date, waist]) => ({ date, ratio: waistToHeight(waist, heightIn)! }));
}

/**
 * The steady lean-mass line. Body-fat estimates are smoothed on elapsed days with `alpha` (the weight trend's Smoothing
 * setting): after a gap of g days the new estimate counts 1 − (1 − alpha)^g. Each point's lean mass uses the trend weight
 * from that day or up to a week before it.
 */
export function leanMassLine(history: readonly WeighIn[], entries: readonly TapeEntry[], heightIn: number | undefined, alpha: number): LeanMassLine {
  if (!usableHeight(heightIn)) return { status: "NO_HEIGHT" };
  const estimates = tapeDays(entries)
    .map((day) => ({ date: day.date, percent: navyBodyFatPercent(day.waistIn, day.neckIn, heightIn) }))
    .filter((day): day is { date: string; percent: number } => day.percent !== null);
  if (estimates.length < LEAN_MIN_TAPE_DAYS || daysBetween(estimates[0]!.date, estimates.at(-1)!.date) < LEAN_MIN_SPAN_DAYS) {
    const spanDays = estimates.length ? daysBetween(estimates[0]!.date, estimates.at(-1)!.date) : 0;
    return { status: "WAITING", tapeDays: estimates.length, spanDays };
  }
  const trend = smoothWeights(history, { alpha }).map((p) => ({ date: localDate(p.recordedAt), lbs: p.trendLbs }));
  let smoothed = estimates[0]!.percent;
  const points: LeanPoint[] = [];
  estimates.forEach((day, index) => {
    if (index > 0) {
      const gap = Math.max(0, daysBetween(estimates[index - 1]!.date, day.date));
      smoothed += (1 - Math.pow(1 - alpha, gap)) * (day.percent - smoothed);
    }
    const weight = [...trend].reverse().find((p) => p.date <= day.date && daysBetween(p.date, day.date) <= LEAN_TREND_LOOKBACK_DAYS);
    if (weight) points.push({ date: day.date, bodyFatPercent: round1(smoothed), leanLbs: round1(weight.lbs * (1 - smoothed / 100)) });
  });
  return points.length ? { status: "READY", points, latest: points.at(-1)! } : { status: "NO_TREND" };
}

export const LEAN_WAITING = `Lean-mass line shows after ${LEAN_MIN_TAPE_DAYS} waist-and-neck tapes over 2 weeks.`;
export const LEAN_NO_HEIGHT = "Add your height in YOU › Settings › Targets to see the lean-mass line.";
export const LEAN_NO_TREND = "Lean-mass line shows once your weight trend reaches your tape days.";
export const RATIO_NO_HEIGHT = "Add your height in YOU › Settings › Targets to see waist-to-height.";
/** Under the waiting line: how many tape days so far, or, with enough days, how far apart they are. */
export function leanWaitingCount(tapeDays: number, spanDays: number): string | null {
  if (tapeDays <= 0) return null;
  if (tapeDays < LEAN_MIN_TAPE_DAYS) return `${tapeDays} of ${LEAN_MIN_TAPE_DAYS} so far.`;
  return `${tapeDays} so far, ${spanDays} ${spanDays === 1 ? "day" : "days"} apart; the line needs ${LEAN_MIN_SPAN_DAYS}.`;
}

export const LEAN_HOW = [
  "Body fat comes from the US Navy tape formula (Hodgdon and Beckett, 1984): 86.010 × log10(waist − neck) − 70.041 × log10(height) + 36.76, in inches, from a day you taped both waist and neck.",
  "It uses your own tape and the height you entered. The estimates are smoothed the same way as your trend weight, with the same Smoothing window, and lean mass is that day's trend weight less the smoothed body fat.",
  "Tape estimates can be off by about 3 to 4 points, so the line's direction matters more than its number.",
] as const;

/** "Lean mass about 148 lb (estimate) · body fat about 27% (estimate)". */
export function leanReadout(point: LeanPoint): string {
  return `Lean mass about ${Math.round(point.leanLbs)} lb (estimate) · body fat about ${Math.round(point.bodyFatPercent)}% (estimate)`;
}
