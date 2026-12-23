import type { HabitAnswer } from "../domain/habits";
import type { BeyondDay, SchedulePattern } from "../domain/common/types";
import { getHabitToday } from "./habitQueries";
import { getBriskToday, getMeasuredSnapshot, type MeasuredSnapshot } from "./measuredQueries";
import { getPaceHistories, type PaceHistories } from "./pace";
import { getSchedulePattern } from "./queries";
import { getQuitSummary, type QuitSummary } from "./quitQueries";

/**
 * BODY-DASH-001: what DATA's dashboard reads beyond the logs BODY already holds, each from its existing query: Garmin's
 * measurements and your usual (GARMIN-003/004/005), your water pace history (SUIT-ALIVE S5), today's habits and the
 * quit tracker, and the saved schedule for the day's shift. Read only. A part that can't be read is null, never a guess.
 */
export interface BodyDashboardExtras {
  measured: MeasuredSnapshot | null;
  pace: PaceHistories | null;
  /** `week` only for a TIMES_A_WEEK habit (HABIT-QUOTA-001); it leaves the list once its weekly target is met. */
  habits: { name: string; done: boolean; answer?: HabitAnswer; week?: { done: number; target: number } }[] | null;
  quit: QuitSummary | null;
  schedule: SchedulePattern | null;
  /** GRAYSON-BRISK-001: brisk minutes so far this lived day, or null before Health Bridge counts any. */
  brisk?: number | null;
}

export async function getBodyDashboardExtras(day: BeyondDay | null, now: Date = new Date(), options: { brisk?: boolean } = {}): Promise<BodyDashboardExtras> {
  const [measured, pace, workspace, quit, schedule, brisk] = await Promise.all([
    getMeasuredSnapshot(now.getTime()).catch(() => null),
    day ? getPaceHistories(day, now).catch(() => null) : Promise.resolve(null),
    getHabitToday(now).catch(() => null),
    getQuitSummary(day?.id, now).catch(() => undefined),
    getSchedulePattern().catch(() => null),
    // Only YOU's health block shows brisk minutes; FUEL's dashboards skip the read.
    options.brisk === false ? Promise.resolve(null) : getBriskToday(now.getTime()).catch(() => null),
  ]);
  return {
    measured, pace, schedule, quit: quit ?? null, brisk,
    habits: workspace ? workspace.filter((h) => h.applies).map((h) => ({ name: h.habit.name, done: h.done, answer: h.answer, ...(h.week ? { week: h.week } : {}) })) : null,
  };
}
