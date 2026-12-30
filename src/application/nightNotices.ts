import type { NightTag } from "../domain/nightTag";
import type { ReviewRow } from "../engine/reviewOverview";
import type { SchedulePattern } from "../domain/common/types";
import { livedDayShiftWindow } from "../engine/scheduledContext";
import { getWorkPeriodEnded } from "./queries";
import { getNightTag } from "./nightDebrief";

/**
 * GRAYSON-NIGHT-NOTICES-001 (Night Loop piece 3; Gavin, 2026-12-28 "Build the Night Loop"): Delta notices, two or three
 * plain findings about the week's nights in the weekly review. Facts only: counts, times and averages from his own
 * records, each with how many nights it rests on. Never a score, a grade, a streak, "should" or a cause ("PATTERNS, NOT
 * CAUSES"). A notice needs at least two nights on each side it compares; with less there is nothing to say.
 */

/** One work night of the week, as recorded. */
export interface NightFacts {
  dayId: string;
  /** The schedule's end for that night (ISO), when the rotation has one. */
  scheduledEnd: string | null;
  /** When he marked work ended (or the schedule did), ISO. */
  endedAt: string | null;
  tag: NightTag | null;
  /** Main sleep on that lived day (after the shift), hours. */
  sleepHours: number | undefined;
  protein: number | undefined;
}

export const NOTICE_FLOOR = 2;
export const MAX_NOTICES = 3;
/** Out more than this many minutes after the scheduled end counts as after it. */
export const LATE_MINUTES = 5;
const MINUTE = 60_000;
const hhmm = (ms: number) => new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const nights = (n: number) => `${n} night${n === 1 ? "" : "s"}`;

/** Pure: up to three plain sentences about the week's nights. */
export function nightNotices(week: readonly NightFacts[]): string[] {
  const out: string[] = [];
  // 1. Sleep after the nights he called busy, beside the rest.
  const slept = week.filter((n) => n.sleepHours !== undefined);
  const busy = slept.filter((n) => n.tag === "BUSY"), rest = slept.filter((n) => n.tag !== "BUSY");
  if (busy.length >= NOTICE_FLOOR && rest.length >= NOTICE_FLOOR) {
    out.push(`Sleep after the ${nights(busy.length)} you called busy: ${mean(busy.map((n) => n.sleepHours!)).toFixed(1)} h on average; after the other ${nights(rest.length)}: ${mean(rest.map((n) => n.sleepHours!)).toFixed(1)} h.`);
  }
  // 2. Protein the same way.
  const fed = week.filter((n) => n.protein !== undefined);
  const busyFed = fed.filter((n) => n.tag === "BUSY"), restFed = fed.filter((n) => n.tag !== "BUSY");
  if (busyFed.length >= NOTICE_FLOOR && restFed.length >= NOTICE_FLOOR) {
    out.push(`Protein on the ${nights(busyFed.length)} you called busy: ${Math.round(mean(busyFed.map((n) => n.protein!)))} g on average; on the other ${nights(restFed.length)}: ${Math.round(mean(restFed.map((n) => n.protein!)))} g.`);
  }
  // 3. Out against the schedule.
  const ends = week.filter((n) => n.endedAt && n.scheduledEnd);
  if (ends.length >= NOTICE_FLOOR) {
    const past = ends.map((n) => ({ ended: Date.parse(n.endedAt!), by: Math.round((Date.parse(n.endedAt!) - Date.parse(n.scheduledEnd!)) / MINUTE) }));
    const after = past.filter((p) => p.by > LATE_MINUTES);
    if (after.length === 0) out.push(`Out by the scheduled end on all ${nights(ends.length)} you marked.`);
    else {
      // The night that ran longest past its own end (nights are on different dates, so not the latest instant).
      const most = after.reduce((a, b) => (b.by > a.by ? b : a));
      out.push(`Out after the scheduled end on ${after.length} of the ${nights(ends.length)} you marked, by ${most.by} min at most (out at ${hhmm(most.ended)}).`);
    }
  }
  // 4. How he named the nights, if he named any (only when there's room).
  const tagged = week.filter((n) => n.tag);
  if (tagged.length > 0) {
    const count = (t: NightTag) => tagged.filter((n) => n.tag === t).length;
    const words = ([["calm", count("CALM")], ["normal", count("NORMAL")], ["busy", count("BUSY")]] as const).filter(([, c]) => c > 0).map(([w, c]) => `${c} ${w}`);
    out.push(`You named ${tagged.length} of ${nights(week.length)}: ${words.join(", ")}.`);
  }
  return out.slice(0, MAX_NOTICES);
}

/** Read only: the week's work nights from the review rows, with the marks and tags he recorded. */
export async function getNightNotices(rows: readonly ReviewRow[], pattern: SchedulePattern): Promise<string[]> {
  return nightNotices(await getNightFacts(rows, pattern));
}

/** Read only: one NightFacts per WORK row that has a recorded day (the weekly review v2 reads these too). */
export async function getNightFacts(rows: readonly ReviewRow[], pattern: SchedulePattern): Promise<NightFacts[]> {
  const work = rows.filter((r) => r.context === "WORK" && r.dayIds.length > 0);
  return Promise.all(work.map(async (r): Promise<NightFacts> => {
    // A lived day can hold more than one recorded day: the latest one with a mark (or tag) speaks for the night.
    const reads = await Promise.all(r.dayIds.map(async (id) => ({ id, ended: await getWorkPeriodEnded(id), tag: (await getNightTag(id)).tag })));
    const ended = [...reads].reverse().find((x) => x.ended)?.ended;
    const tagged = [...reads].reverse().find((x) => x.tag);
    const dayId = tagged?.id ?? r.dayIds[r.dayIds.length - 1]!;
    const shift = livedDayShiftWindow(new Date(r.start), pattern);
    // Review of #1109: an end the schedule wrote at its own time (he didn't tap, and didn't move it) says nothing about
    // when he got out, so it isn't counted as one.
    const own = ended && !(ended.bySchedule && !ended.retimed) ? ended.occurredAt : null;
    return { dayId, scheduledEnd: shift ? shift.end.toISOString() : null, endedAt: own, tag: tagged?.tag ?? null, sleepHours: r.sleepHours, protein: r.protein };
  }));
}

/** Out more than LATE_MINUTES after the scheduled end. */
export function outLate(n: Pick<NightFacts, "endedAt" | "scheduledEnd">): boolean {
  return !!n.endedAt && !!n.scheduledEnd && Math.round((Date.parse(n.endedAt) - Date.parse(n.scheduledEnd)) / MINUTE) > LATE_MINUTES;
}
