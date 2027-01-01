/**
 * GRAYSON-HEADS-UP-001 (DN-4): the records the 16:30 heads-up reads, gathered for the pure `headsUp`. Reads only;
 * nothing written, no model call, no alert. GOT IT is a device preference (like the LOG hold hint), not a record.
 */
import { livedDayShiftWindow, scheduledWorkContextForLivedDay, formatLocalDate } from "../engine/scheduledContext";
import { mostRecentBoundaryAtOrBefore } from "../engine/dayRollover";
import { NIGHT_PLAN_DEFAULTS } from "../domain/nightPlan";
import { getSchedulePattern } from "./queries";
import { getWeekAhead } from "./weekAheadQueries";
import { getDaySummaries } from "./dayLedgerQueries";
import { deriveSleepDebt } from "./sleepDebt";
import { getShiftSleepPlan } from "./shiftSleepPlan";
import { getCurrentlyEligibleUnresolvedObligations } from "./intentQueries";
import { getWeekPlanView } from "./weekPlan";
import { getSessionMinutesEstimate } from "./trainQueries";
import type { WorkoutTemplateId } from "../domain/workout/types";
import { WEEK_PLAN_EMPTY, WEEK_PLAN_REST } from "../domain/workout/trainingProgramme";
import { headsUp, HEADS_UP_DAYS, type HeadsUp, type HeadsUpDay, type HeadsUpWorkout } from "./headsUp";

const MINUTE = 60_000;
const KEY = "beyond.headsUp.closed";

/** The lived day that starts on this calendar date (16:30 unless he moved his day boundary). */
export function livedDayStartOn(date: string): number {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return mostRecentBoundaryAtOrBefore(new Date(y, m - 1, d, 23, 59)).getTime();
}

const noon = (now: Date, k: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + k, 12);

export function closedHeadsUps(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(KEY) ?? "[]") as string[]); } catch { return new Set(); }
}
/** GOT IT: that item stays closed on this phone; the newest 50 are kept. */
export function closeHeadsUp(key: string): void {
  try { localStorage.setItem(KEY, JSON.stringify([...closedHeadsUps(), key].filter((k, i, all) => all.indexOf(k) === i).slice(-50))); } catch { /* it just shows again */ }
}

export async function getHeadsUp(now = new Date()): Promise<HeadsUp | null> {
  const [pattern, ahead, summaries, plan, open, week] = await Promise.all([
    getSchedulePattern(), getWeekAhead(now), getDaySummaries(), getShiftSleepPlan(now).catch(() => null),
    getCurrentlyEligibleUnresolvedObligations(), getWeekPlanView(now).catch(() => null),
  ]);
  // Today's lived day: before 16:30 it is still yesterday's date.
  const todayStart = mostRecentBoundaryAtOrBefore(now);
  const today = formatLocalDate(todayStart);
  const offset = today === formatLocalDate(now) ? 0 : -1;
  const sleepWindows = plan?.windows.filter((w) => w.kind === "SLEEP") ?? [];
  const days: HeadsUpDay[] = [];
  for (let k = offset - 1; k <= offset + HEADS_UP_DAYS; k++) {
    const date = formatLocalDate(noon(now, k));
    const start = livedDayStartOn(date);
    const known = ahead.days.find((d) => d.date === date);
    const work = known ? known.basis !== "UNKNOWN" && known.work === "WORK" : scheduledWorkContextForLivedDay(new Date(start), pattern) === "WORK";
    const w = work ? livedDayShiftWindow(new Date(start), pattern) : null;
    const shift = w ? { start: w.start.getTime(), end: w.end.getTime() } : null;
    let sleep: HeadsUpDay["sleep"] = null;
    if (shift) {
      const usual = sleepWindows.find((s) => Date.parse(s.start) >= shift.end && Date.parse(s.start) - shift.end <= 8 * 60 * MINUTE);
      sleep = usual ? { start: Date.parse(usual.start), end: Date.parse(usual.end) }
        : { start: shift.end + NIGHT_PLAN_DEFAULTS.sleepAfterShiftMinutes * MINUTE, end: shift.end + (NIGHT_PLAN_DEFAULTS.sleepAfterShiftMinutes + NIGHT_PLAN_DEFAULTS.sleepMinutes) * MINUTE };
    }
    days.push({ date, work: shift !== null, shift, sleep, travelMinutes: NIGHT_PLAN_DEFAULTS.travelMinutes, getReadyMinutes: NIGHT_PLAN_DEFAULTS.getReadyMinutes });
  }
  // His last two nights with a main sleep, against his usual for that kind of day.
  const sleeps = deriveSleepDebt(summaries, now).perDay.slice(0, 2).map((d) => ({ livedDayStart: d.livedDayStart, sleptMinutes: d.sleptMinutes, usualMinutes: d.targetMinutes }));
  const items = open.filter((o) => o.dueAt).map((o) => ({ id: o.id, title: o.title.startsWith("Home: ") ? o.title.slice(6) : o.title, dueAt: o.dueAt!, remindAt: o.remindAt }));
  const workouts: HeadsUpWorkout[] = [];
  for (const d of week?.weeks.flatMap((x) => x.days) ?? []) {
    if (d.past || !d.name || !days.some((x) => x.date === d.date && x.work)) continue;
    if (d.value === WEEK_PLAN_REST || d.value === WEEK_PLAN_EMPTY) continue;
    const minutes = (await getSessionMinutesEstimate(d.value as WorkoutTemplateId, "STANDARD").catch(() => undefined)) ?? NIGHT_PLAN_DEFAULTS.workoutMinutes;
    workouts.push({ date: d.date, name: d.name, minutes });
  }
  return headsUp({ now: now.getTime(), sleeps, days, items, workouts }, closedHeadsUps(), livedDayStartOn);
}
