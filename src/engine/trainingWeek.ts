import type { WeekPlanAlso, WeekPlanTrainingProgramme } from "../domain/workout/trainingProgramme";

/** TDP-2: lifts and runs on one training week. Pure: no reads, no clock. */

/** What else is on a day beside its lift: its one-day change first, then its week. */
export function resolveWeekPlanAlso(plan: Pick<WeekPlanTrainingProgramme, "also" | "alsoOverrides">, date: string, weekday: number, weekIndex: number): { also: WeekPlanAlso; source: "OVERRIDE" | "WEEK" } {
  const override = plan.alsoOverrides?.[date];
  if (override !== undefined) return { also: override, source: "OVERRIDE" };
  const weeks = plan.also ?? [];
  return { also: weeks[weekIndex % Math.max(1, weeks.length)]?.[String(weekday)] ?? "NONE", source: "WEEK" };
}

export interface RunLayoutDay {
  /** A lift is planned. */
  lift: boolean;
  /** That lift trains legs. */
  legs: boolean;
  work: boolean;
  /** Off today, with a run of shifts starting tomorrow: no run is ever put here. */
  beforeShift: boolean;
}

/** Bigger is worse. A lift day is the last resort; the rest only choose between equally good days. */
const COST = { lift: 100, sameDayLegs: 20, work: 10, nextToRun: 5, nextToLegs: 1 } as const;

/**
 * Which days of each week get a run, for a first look he can change: days off from lifting first, off shift before
 * work days, spread out, away from leg days. Never the night before a run of shifts, even when that means fewer runs
 * than he asked for. `days` is his whole cycle in order (seven a week); the last day sits next to the first.
 */
export function layRunDays(days: readonly RunLayoutDay[], runsPerWeek: number): number[] {
  const chosen = new Set<number>();
  const at = (i: number) => (i + days.length) % days.length;
  // Twice round: the second time each week also sees the week after it, so Sunday and Monday don't both get one.
  for (let step = 0; step < 2 * days.length; step += 7) {
    const start = step % days.length;
    for (let i = start; i < start + 7; i++) chosen.delete(i);
    const open = Array.from({ length: 7 }, (_, i) => start + i).filter((i) => i < days.length && !days[i]!.beforeShift);
    const want = Math.min(runsPerWeek, open.length);
    let best: { picks: number[]; cost: number } | null = null;
    for (const picks of combinations(open, want)) {
      const on = (i: number) => picks.includes(at(i)) || chosen.has(at(i));
      const cost = picks.reduce((sum, i) => {
        const d = days[i]!;
        return sum + (d.lift ? COST.lift : 0) + (d.legs ? COST.sameDayLegs : 0) + (d.work ? COST.work : 0)
          + [i - 1, i + 1].reduce((n, j) => n + (on(j) ? COST.nextToRun : 0) + (days[at(j)]!.legs ? COST.nextToLegs : 0), 0);
      }, 0);
      if (!best || cost < best.cost) best = { picks, cost };
    }
    for (const i of best?.picks ?? []) chosen.add(i);
  }
  return [...chosen].sort((a, b) => a - b);
}

/** Every way to take `count` of `items`, earliest first. At most 35 for a week. */
function combinations(items: readonly number[], count: number): number[][] {
  if (count === 0) return [[]];
  return items.flatMap((item, i) => combinations(items.slice(i + 1), count - 1).map((rest) => [item, ...rest]));
}

/** The first interval run on, just before or just after a leg day, from `from` on, unless he kept that one. */
export function findBackToBack(days: readonly { date: string; legs: boolean; intervals: boolean }[], from: string, kept: readonly string[]): { runDate: string; legsDate: string } | null {
  for (const [i, day] of days.entries()) {
    if (!day.intervals || day.date < from || kept.includes(day.date)) continue;
    const legs = [day, days[i - 1], days[i + 1]].find((d) => d?.legs);
    if (legs) return { runDate: day.date, legsDate: legs.date };
  }
  return null;
}
