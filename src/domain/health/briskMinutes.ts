import { BRISK_CADENCES, type ActivityHour, type Period } from "./activityImport";

/**
 * GRAYSON-BRISK-001 slice B: brisk minutes per lived day, from the minutes Health Bridge counted on the phone
 * (schema 3). Pure and display-only: nothing here feeds the Engine, a target or a recommendation. A day with no
 * counted hour is missing (null), never zero.
 */
export type BriskCadence = (typeof BRISK_CADENCES)[number];
/** Steps a minute; the research's "consistent and reasonable heuristic" for moderate intensity (brief, decision record). */
export const DEFAULT_BRISK_CADENCE: BriskCadence = 100;
export const DEFAULT_BRISK_GOAL = 10;
export const BRISK_GOAL_RANGE = { min: 5, max: 60 } as const;

export interface BriskSettings { cadence: BriskCadence; goal: number }
export const DEFAULT_BRISK_SETTINGS: BriskSettings = { cadence: DEFAULT_BRISK_CADENCE, goal: DEFAULT_BRISK_GOAL };

/** The hour's minutes at his cadence, or null when the hour wasn't counted (older file, or no short record). */
export function briskMinutesAt(hour: Pick<ActivityHour, "briskMinutesAt">, cadence: BriskCadence): number | null {
  return hour.briskMinutesAt?.[BRISK_CADENCES.indexOf(cadence)] ?? null;
}

export interface BriskPeriod extends Period {
  /** Brisk minutes at his cadence, or null when no hour in the period was counted. */
  minutes: number | null;
  /** The period is still running, so its minutes are "so far". */
  partial: boolean;
  /** Steps in hours whose step records the Bridge read (schema 3), and how many of them were too coarse to judge. */
  readSteps: number;
  tooCoarse: number;
}

/** Brisk minutes for each period, in the periods' order. */
export function briskByPeriod(periods: readonly Period[], hours: readonly ActivityHour[], now: number, cadence: BriskCadence): BriskPeriod[] {
  return periods.map((p) => {
    let minutes: number | null = null, readSteps = 0, tooCoarse = 0;
    for (const h of hours) {
      const t = Date.parse(h.startTime);
      if (t < p.from || t >= p.to) continue;
      const at = briskMinutesAt(h, cadence);
      if (at !== null) minutes = (minutes ?? 0) + at;
      if (h.stepsTooCoarse != null) { tooCoarse += h.stepsTooCoarse; readSteps += h.steps ?? 0; }
    }
    return { ...p, minutes, partial: now >= p.from && now < p.to, readSteps, tooCoarse };
  });
}

/** The share of the period's read steps too coarse to judge, as a whole percent; null with no read steps. */
export function coarsePercent(period: Pick<BriskPeriod, "readSteps" | "tooCoarse">): number | null {
  return period.readSteps > 0 ? Math.min(100, Math.round((100 * period.tooCoarse) / period.readSteps)) : null;
}

/**
 * The lived days in [from, to) for the weekly review: one period per calendar day, each starting at `from`'s local
 * clock time (16:30), so a week is always 7 days, also across a daylight saving change or a day he started late.
 * Each period names the BEYOND day that started nearest its edge (less than 12 hours away), or none. `to` must be a
 * local edge too (the review passes the week's end), or the last period is a short stub.
 */
export function periodsBetween(days: readonly { id: string; startedAt: string }[], from: number, to: number): Period[] {
  const edges: number[] = [];
  const start = new Date(from);
  for (let i = 0; edges.length < 400; i++) {
    const edge = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, start.getHours(), start.getMinutes(), start.getSeconds()).getTime();
    if (edge >= to) break;
    edges.push(edge);
  }
  const starts = days.map((d) => ({ id: d.id, at: Date.parse(d.startedAt) })).filter((d) => Number.isFinite(d.at));
  return edges.map((edge, i) => {
    const next = edges[i + 1] ?? to;
    let best: { id: string; gap: number } | null = null;
    for (const d of starts) {
      const gap = Math.abs(d.at - edge);
      if (gap < 12 * 3_600_000 && (best === null || gap < best.gap)) best = { id: d.id, gap };
    }
    return { dayId: best?.id ?? null, from: edge, to: Math.min(next, to) };
  });
}

export interface BriskGoalDays {
  /** Days that reached the goal, days with any counted hour, and all days in the span. */
  reached: number; measured: number; days: number;
}
export function briskGoalDays(periods: readonly BriskPeriod[], goal: number): BriskGoalDays {
  return {
    reached: periods.filter((p) => p.minutes !== null && p.minutes >= goal).length,
    measured: periods.filter((p) => p.minutes !== null).length,
    days: periods.length,
  };
}
