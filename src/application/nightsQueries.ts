/**
 * GRAYSON-SHIFT-TIMELINE-001 slice C (Gavin, 2026-12-28: "It would be neat if it saved them everyday too. So we can
 * look at it and get another way to review data and see patterns."): YOU › NIGHTS. Every work night of the last 8
 * weeks as recorded (in, out, how he named it, the sleep after), and one pattern line across them. Reads only: the
 * marks, tags and sleep are the records the shift, the 06:00 debrief and Garmin already keep. Facts, never a score,
 * a streak or a cause.
 */
import type { NightTag } from "../domain/nightTag";
import { livedDayShiftWindow } from "../engine/scheduledContext";
import { getSchedulePattern, getWorkMarks } from "./queries";
import { getNightTag } from "./nightDebrief";
import { getWholePicture } from "./wholePictureQueries";
import { LATE_MINUTES } from "./nightNotices";

const MINUTE = 60_000;
/** A pattern needs at least this many marked nights. */
export const NIGHTS_PATTERN_FLOOR = 4;

export interface NightRow {
  dayId: string;
  /** The lived day's start (ISO). */
  start: string;
  /** Place in its run of work nights: 1 = first night. */
  position: number;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  /** When work started and ended, as marked (tapped or by schedule), ISO. */
  inAt: string | null;
  outAt: string | null;
  inBySchedule: boolean;
  /** The schedule wrote the end at its own time: it says nothing about when he got out. */
  outBySchedule: boolean;
  tag: NightTag | null;
  sleepHours: number | undefined;
}

/** Minutes out after the scheduled end (negative: before it); null when he didn't mark it himself. */
export function outBy(n: Pick<NightRow, "outAt" | "scheduledEnd" | "outBySchedule">): number | null {
  if (!n.outAt || !n.scheduledEnd || n.outBySchedule) return null;
  return Math.round((Date.parse(n.outAt) - Date.parse(n.scheduledEnd)) / MINUTE);
}

const clock = (ms: number) => new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/**
 * Pure: one line across the nights he marked. "Out on time 18 of 24 nights you marked · usually out 06:10 · 4 of the 6
 * late ones you called busy." Null below the floor.
 */
export function nightsPattern(nights: readonly NightRow[]): string | null {
  const marked = nights.map((n) => ({ n, by: outBy(n) })).filter((x): x is { n: NightRow; by: number } => x.by !== null);
  if (marked.length < NIGHTS_PATTERN_FLOOR) return null;
  const late = marked.filter((x) => x.by > LATE_MINUTES);
  const parts = [`Out on time ${marked.length - late.length} of ${marked.length} nights you marked`];
  // His usual time out: the median minutes past the scheduled end, put on a 06:00 end's clock only when every night
  // ends at the same time; otherwise as minutes after the end.
  const sorted = marked.map((x) => x.by).sort((a, b) => a - b);
  const median = sorted[Math.floor((sorted.length - 1) / 2)]!;
  const ends = new Set(marked.map((x) => clock(Date.parse(x.n.scheduledEnd!))));
  if (ends.size === 1) {
    const anyEnd = Date.parse(marked[0]!.n.scheduledEnd!);
    parts.push(`usually out ${clock(anyEnd + median * MINUTE)}`);
  } else parts.push(median === 0 ? "usually out at the scheduled end" : median > 0 ? `usually out ${median} min after the scheduled end` : `usually out ${-median} min before the scheduled end`);
  const busyLate = late.filter((x) => x.n.tag === "BUSY").length;
  if (late.length >= 2 && busyLate > 0) parts.push(`${busyLate} of the ${late.length} late ones you called busy`);
  return `${parts.join(" · ")}.`;
}

/** The newest weeks first: nights grouped by the Monday of their week. */
export function byWeek(nights: readonly NightRow[]): { monday: string; nights: NightRow[] }[] {
  const out = new Map<string, NightRow[]>();
  for (const n of [...nights].sort((a, b) => b.start.localeCompare(a.start))) {
    const d = new Date(n.start);
    const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
    const key = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, "0")}-${String(monday.getDate()).padStart(2, "0")}`;
    out.set(key, [...(out.get(key) ?? []), n]);
  }
  return [...out].map(([monday, list]) => ({ monday, nights: list }));
}

export interface NightsView { nights: NightRow[]; line: string | null; summary: { worked: number; busy: number; tagged: number } }

/** Read only: every finished work night in the last 8 weeks (the Whole Picture's 56 days), newest first. */
export async function getNights(now = new Date()): Promise<NightsView> {
  const [{ rows }, pattern] = await Promise.all([getWholePicture(now), getSchedulePattern()]);
  // Place in its run, counted along the rows (the window's first run may have started before it: counted from there).
  const positions = new Map<string, number>();
  let run = 0;
  for (const r of rows) { run = r.context === "WORK" ? run + 1 : 0; if (r.context === "WORK") positions.set(r.start, run); }
  const work = rows.filter((r) => r.context === "WORK" && r.dayIds.length > 0);
  const nights = await Promise.all(work.map(async (r): Promise<NightRow> => {
    // A lived day can hold more than one recorded day: the latest one with a mark (or tag) speaks for the night.
    const reads = await Promise.all(r.dayIds.map(async (id) => ({ id, marks: await getWorkMarks(id), tag: (await getNightTag(id)).tag })));
    const latest = [...reads].reverse();
    const started = latest.find((x) => x.marks.started)?.marks.started;
    const ended = latest.find((x) => x.marks.ended)?.marks.ended;
    const tagged = latest.find((x) => x.tag);
    const shift = livedDayShiftWindow(new Date(r.start), pattern);
    return {
      dayId: tagged?.id ?? r.dayIds.at(-1)!, start: r.start, position: positions.get(r.start) ?? 1,
      scheduledStart: shift ? shift.start.toISOString() : null, scheduledEnd: shift ? shift.end.toISOString() : null,
      inAt: started?.occurredAt ?? null, inBySchedule: !!started && !!started.bySchedule && !started.retimed,
      outAt: ended?.occurredAt ?? null, outBySchedule: !!ended && !!ended.bySchedule && !ended.retimed,
      tag: tagged?.tag ?? null, sleepHours: r.sleepHours,
    };
  }));
  nights.sort((a, b) => b.start.localeCompare(a.start));
  return {
    nights, line: nightsPattern(nights),
    summary: { worked: nights.length, busy: nights.filter((n) => n.tag === "BUSY").length, tagged: nights.filter((n) => n.tag).length },
  };
}

