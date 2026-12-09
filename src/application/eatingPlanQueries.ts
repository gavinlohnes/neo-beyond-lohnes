import type { SleepBlock, WindowKind } from "../domain/body/eatingPlan";
import { RUN_MEAN_FLOOR } from "./rotationProjection";
import { getTodayPlannedTemplate } from "./weekPlan";
import type { PictureRow } from "./wholePictureProjection";
import { WORKOUT_TEMPLATES } from "../domain/workout/types";

/**
 * GRAYSON-DAILY-CHECKS-001 L16d: the two facts the fasting plan reads from elsewhere. Read only.
 * - His planned sleep on each kind of lived day: the median Garmin-timed main sleep on his own days of that kind (the
 *   same records ROUTE and the shift sleep plan use), shown only with RUN_MEAN_FLOOR days behind it. A work night's
 *   block is the sleep after the shift; a recovery day is a day off right after work; a flip day uses his days off.
 * - A lift day's workout time: today's planned lift from TRAIN (a week plan routine, never a Rest day) at the start of
 *   the train window before the shift. Without either, the rule has nothing to place and the plan stays.
 */

const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = Math.floor(s.length / 2); return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };

/** Pure. Each kind's planned sleep from his own days, or null below the floor. */
export function sleepBlocksFrom(rows: readonly Pick<PictureRow, "context" | "sleepWindow">[]): Record<WindowKind, SleepBlock | null> {
  const byKind: Record<"WORK" | "RECOVERY" | "OFF", { start: number; end: number }[]> = { WORK: [], RECOVERY: [], OFF: [] };
  rows.forEach((row, i) => {
    const kind = row.context === "WORK" ? "WORK" : row.context === "OFF" ? (rows[i - 1]?.context === "WORK" ? "RECOVERY" : "OFF") : null;
    if (kind && row.sleepWindow) byKind[kind].push(row.sleepWindow);
  });
  const words = { WORK: "work nights", RECOVERY: "recovery days", OFF: "days off" } as const;
  const block = (k: keyof typeof byKind): SleepBlock | null => {
    const w = byKind[k];
    if (w.length < RUN_MEAN_FLOOR) return null;
    return { start: Math.round(median(w.map((x) => x.start))), end: Math.round(median(w.map((x) => x.end))), basis: `Your usual sleep on ${words[k]}, from ${w.length} Garmin-timed days.` };
  };
  const off = block("OFF");
  return { WORK: block("WORK"), RECOVERY: block("RECOVERY"), OFF: off, FLIP: off };
}

export async function getSleepBlocks(now: Date = new Date()): Promise<Record<WindowKind, SleepBlock | null>> {
  // Loaded when called: wholePictureQueries and shiftSleepPlan reach eatingWindow, which imports this module, so a
  // static import would close an import cycle (and a test mocking either one with importOriginal would never load).
  const picture = await import("./wholePictureQueries").then(({ getWholePicture }) => getWholePicture(now)).catch(() => null);
  if (!picture) return { WORK: null, RECOVERY: null, OFF: null, FLIP: null };
  return sleepBlocksFrom([...picture.rows].sort((a, b) => a.start.localeCompare(b.start)));
}

export type LiftTime = { at: Date; name: string } | { at: null; why: "NO_LIFT" | "NO_TIME" };

/** Today's lift and when, inside this lived day, or why there's none. */
export async function getLiftWorkoutTime(now: Date, livedStart: Date): Promise<LiftTime> {
  const planned = await getTodayPlannedTemplate(now).catch(() => null);
  if (!planned?.fromWeekPlan || planned.restDay) return { at: null, why: "NO_LIFT" };
  const plan = await import("./shiftSleepPlan").then(({ getShiftSleepPlan }) => getShiftSleepPlan(now)).catch(() => null);
  const start = plan?.trainWindow ? new Date(plan.trainWindow.start) : null;
  const end = livedStart.getTime() + 24 * 3_600_000;
  if (!start || start.getTime() < livedStart.getTime() || start.getTime() >= end) return { at: null, why: "NO_TIME" };
  const name = Object.hasOwn(WORKOUT_TEMPLATES, planned.templateId) ? `Workout ${planned.templateId}` : "your workout";
  return { at: start, name };
}
