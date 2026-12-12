import { finishedLivedDays } from "../engine/livedDaySeries";
import type { WeighIn } from "./bodyTrendQueries";
import { smoothWeights, type TrendPoint } from "./weightTrend";

/**
 * GRAYSON-BODY-DATA-001 L17a: the trend's change over the last 7 finished lived days. It's the one rate L6a's strength
 * guardrail reads too (`strengthGuardrailQueries.ts` calls this), so YOU / Weight and the guardrail never disagree.
 * Null when there is no trend point at or before the window's start within a week of it, or none inside the window.
 */
export interface SevenDayTrendRate {
  /** Trend weight at the window's start and at its last weigh-in. */
  startLbs: number;
  endLbs: number;
  /** Every smoothed point up to the window's end (the guardrail reads how long the trend has run). */
  points: TrendPoint[];
  /** The window's start, ms. */
  from: number;
}

export function sevenDayTrendRate(history: readonly WeighIn[], alpha: number, now: Date): SevenDayTrendRate | null {
  const week = finishedLivedDays(now, 0, 7);
  const from = week.from.getTime(), to = week.to.getTime();
  const points = smoothWeights(history.filter((row) => Date.parse(row.recordedAt) < to), { alpha });
  const start = points.filter((row) => Date.parse(row.recordedAt) <= from).at(-1);
  const end = points.at(-1);
  if (!start || !end || Date.parse(end.recordedAt) <= from || from - Date.parse(start.recordedAt) > 7 * 86_400_000) return null;
  return { startLbs: start.trendLbs, endLbs: end.trendLbs, points, from };
}

/** Loss as a percent of the start weight; negative is a gain. */
export function lossPercent(rate: Pick<SevenDayTrendRate, "startLbs" | "endLbs">): number {
  return (rate.startLbs - rate.endLbs) / rate.startLbs * 100;
}

/** The guardrail's own test: losing faster than his saved pace. */
export function fasterThanPace(rate: Pick<SevenDayTrendRate, "startLbs" | "endLbs">, pacePercent: number): boolean {
  return rate.startLbs - rate.endLbs > rate.startLbs * pacePercent / 100;
}

export interface WeeklyPaceLine {
  text: string;
  /** Amber, with FASTER_WHY under it. */
  faster: boolean;
  /** No pace saved: NO_PACE under it. */
  noPace: boolean;
}

export const FASTER_WHY = "Faster than your pace. Losing faster is the main way a cut costs muscle.";
export const NO_PACE = "No pace set. Set one in YOU › Settings › Targets.";
export const PACE_WHY = "Your trend's change over the last 7 days, as a share of your weight. Your pace is the one you set at the block review.";

const trim = (n: number, places: number) => String(Number(n.toFixed(places)));

/**
 * Pure: "Last 7 days: down 0.8% of body weight a week · your pace 0.75%". One decimal, or more (up to three) where fewer
 * would hide which side of his pace it falls on: 0.82 against 0.8 reads 0.82, and 0.802 against 0.8 reads 0.802. A loss
 * under 0.0005 points past his pace can still round to equal numbers; that line is amber by the guardrail's own test.
 */
export function weeklyPaceLine(rate: Pick<SevenDayTrendRate, "startLbs" | "endLbs">, pacePercent: number | null | undefined): WeeklyPaceLine {
  const loss = lossPercent(rate);
  const pace = pacePercent ?? null;
  const faster = pace !== null && fasterThanPace(rate, pace);
  let shown = trim(Math.abs(loss), 1);
  for (let places = 2; places <= 3 && pace !== null && loss > 0 && (Number(shown) > pace) !== faster; places++) shown = trim(Math.abs(loss), places);
  const change = Number(shown) === 0 ? "level" : `${loss > 0 ? "down" : "up"} ${shown}% of body weight a week`;
  return {
    text: `Last 7 days: ${change}${pace !== null ? ` · your pace ${trim(pace, 2)}%` : ""}`,
    faster,
    noPace: pace === null,
  };
}
