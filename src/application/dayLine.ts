import { formatLocalDate } from "../engine/scheduledContext";
import { mostRecentBoundaryAtOrBefore, nextRolloverBoundaryAfter } from "../engine/dayRollover";
import { WEEK_PLAN_EMPTY, WEEK_PLAN_REST } from "../domain/workout/trainingProgramme";
import { getEatingWindowView, getRecentMarks } from "./eatingWindow";
import { getLiftWorkoutTime } from "./eatingPlanQueries";
import { getShotPlan, getShots, plannedShotTimes } from "./shotLogQueries";
import { readTimedRecords, type TimedRecord } from "./dailyChecks";
import { getSchedulePattern } from "./queries";

/**
 * GRAYSON-DAILY-CHECKS-001 L16g (idea 4, idea 13): one day line. ROUTE's lived day gains read-only points for the
 * caffeine cut-off, the eating window opening and closing, planned and finished workouts, and a shot day. Each point
 * says whether it is planned or recorded. Nothing is stored: like ROUTE, the points are derived on read. L7's night
 * timeline is to read this same list, so the day's blocks have one source.
 *
 * The same reads give Google Calendar's eating windows and workouts (titles only) when he turns that choice on.
 */
export type DayLineKind = "CAFFEINE" | "WINDOW_OPENS" | "WINDOW_CLOSES" | "WORKOUT" | "SHOT_DAY";

export interface DayLinePoint {
  kind: DayLineKind;
  at: string;
  label: string;
  why: string;
  /** True for his own record (a mark, a finished workout, a logged shot); false for a plan. */
  recorded: boolean;
  passed: boolean;
}

export interface DayLineInput {
  dayStart: Date;
  dayEnd: Date;
  now: Date;
  /** The caffeine cut-off for the next shift, from the sleep plan; null when there is none. */
  caffeine: { at: string; hours: number } | null;
  /** Today's window as TODAY plans it, and his marks; null when the Eating Window is off or has no window today. */
  window: {
    plannedOpen: string; plannedClose: string; hours: number;
    marks: readonly { boundary: "CLOSED" | "OPENED"; at: number }[];
    /** Skipped or paused today: no window points, one plain note. */
    off: "SKIPPED" | "PAUSED" | null;
  } | null;
  /** TRAIN's planned workout and when, from the week plan and the sleep plan's training window. */
  plannedWorkout: { at: string; name: string } | null;
  /** Finished workouts of this lived day (TRAIN, runs, the watch). */
  done: readonly TimedRecord[];
  /** Logged shots' times, and the planned shot times, from the shot log. */
  shots: { logged: readonly string[]; planned: readonly number[] };
}

const clock = (at: number) => new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** Pure: the day line's points inside the lived day, oldest first, and plain notes for what isn't shown. */
export function buildDayLine(input: DayLineInput): { points: DayLinePoint[]; notes: string[] } {
  const from = input.dayStart.getTime(), to = input.dayEnd.getTime(), now = input.now.getTime();
  const inDay = (at: number) => Number.isFinite(at) && at >= from && at < to;
  const points: Omit<DayLinePoint, "passed">[] = [];
  const notes: string[] = [];

  if (input.caffeine && inDay(Date.parse(input.caffeine.at))) {
    points.push({ kind: "CAFFEINE", at: input.caffeine.at, label: "CAFFEINE CUT-OFF", recorded: false,
      why: `Planned: ${input.caffeine.hours} h before your planned sleep, from your sleep plan.` });
  }

  const w = input.window;
  if (w?.off) notes.push(w.off === "SKIPPED" ? "Eating window skipped today, so the line has no window." : "Eating window paused, so the line has no window.");
  else if (w) {
    const marks = w.marks.filter((m) => inDay(m.at)).sort((a, b) => a.at - b.at);
    const opened = marks.filter((m) => m.boundary === "OPENED").at(-1) ?? null;
    const openAt = opened ? opened.at : Date.parse(w.plannedOpen);
    const closed = marks.find((m) => m.boundary === "CLOSED" && m.at >= openAt) ?? null;
    const closeAt = closed ? closed.at : opened ? opened.at + w.hours * 3_600_000 : Date.parse(w.plannedClose);
    if (inDay(openAt)) {
      // A close after the day rolls belongs to the next lived day's line; the opening says when it comes.
      const later = Number.isFinite(closeAt) && closeAt >= to ? ` Closes at ${clock(closeAt)}, after the day rolls.` : "";
      points.push({ kind: "WINDOW_OPENS", at: new Date(openAt).toISOString(), label: "WINDOW OPENS", recorded: !!opened,
        why: `${opened ? `Recorded: you marked it open at ${clock(openAt)}.` : "Planned, from your Eating Window."}${later}` });
    }
    if (inDay(closeAt)) {
      points.push({ kind: "WINDOW_CLOSES", at: new Date(closeAt).toISOString(), label: "WINDOW CLOSES", recorded: !!closed,
        why: closed ? `Recorded: you marked it closed at ${clock(closeAt)}.`
          : opened ? `Planned: ${w.hours} h after you opened it.` : "Planned, from your Eating Window." });
    }
  }

  const done = input.done.filter((d) => inDay(Date.parse(d.at)));
  for (const d of done) {
    points.push({ kind: "WORKOUT", at: new Date(Date.parse(d.at)).toISOString(), label: d.record.label.split(",")[0]!.toUpperCase(), recorded: true,
      why: `Recorded: ${d.record.source === "WATCH" ? "from your watch" : "from TRAIN"}, ${d.record.label}.` });
  }
  const planned = input.plannedWorkout;
  if (planned && inDay(Date.parse(planned.at)) && !done.some((d) => d.record.kind === "LIFT")) {
    points.push({ kind: "WORKOUT", at: planned.at, label: planned.name.toUpperCase(), recorded: false,
      why: "Planned: TRAIN's week plan, at the start of your training window." });
  }

  const logged = input.shots.logged.map((t) => Date.parse(t)).filter(inDay).sort((a, b) => a - b)[0];
  const plannedShot = input.shots.planned.filter(inDay).sort((a, b) => a - b)[0];
  if (logged !== undefined) points.push({ kind: "SHOT_DAY", at: new Date(logged).toISOString(), label: "SHOT DAY", recorded: true, why: "Recorded in the shot log." });
  else if (plannedShot !== undefined) points.push({ kind: "SHOT_DAY", at: new Date(plannedShot).toISOString(), label: "SHOT DAY", recorded: false, why: "Planned in the shot log." });

  return {
    points: points.sort((a, b) => a.at.localeCompare(b.at)).map((p) => ({ ...p, passed: Date.parse(p.at) <= now })),
    notes,
  };
}

/** The day line for the lived day that starts at `dayStart`. Each source that can't be read is left out, not guessed. */
export async function getDayLine(dayStart: Date, dayEnd: Date, now: Date = new Date()): Promise<{ points: DayLinePoint[]; notes: string[] }> {
  const date = formatLocalDate(dayStart);
  const [sleepPlan, view, marks, lift, records, shots, shotPlan, shotLogOn] = await Promise.all([
    import("./shiftSleepPlan").then(({ getShiftSleepPlan }) => getShiftSleepPlan(now)).catch(() => null),
    getEatingWindowView(now).catch(() => null),
    getRecentMarks(dayStart).catch(() => []),
    getLiftWorkoutTime(now, dayStart).catch(() => null),
    readTimedRecords(new Set([date])).catch(() => new Map<string, TimedRecord[]>()),
    getShots().catch(() => []),
    plannedShotTimes(now, 2).catch(() => []),
    // L16h (L16g review N1): with the shot log off, ROUTE shows no shot day, logged or planned.
    getShotPlan().then((plan) => plan.on, () => false),
  ]);
  const today = view && view.date === date ? view : null;
  return buildDayLine({
    dayStart, dayEnd, now,
    caffeine: sleepPlan ? { at: sleepPlan.caffeineAt, hours: sleepPlan.caffeine.hours } : null,
    window: today ? {
      plannedOpen: today.plan.opensAtIso, plannedClose: today.plan.closesAtIso, hours: today.plan.hours, marks,
      off: today.state.kind === "SKIPPED" ? "SKIPPED" : today.state.kind === "PAUSED" ? "PAUSED" : null,
    } : null,
    plannedWorkout: lift?.at ? { at: lift.at.toISOString(), name: lift.name } : null,
    done: records.get(date) ?? [],
    shots: shotLogOn ? { logged: shots.map((s) => s.takenAt), planned: shotPlan } : { logged: [], planned: [] },
  });
}

// ---- Google Calendar (L16g part 2): eating windows and workouts, titles only ----------------------------------------

/** One event for his BEYOND calendar. Only a title and times: never protein, weight, notes, a shot or health detail. */
export interface DayLineEvent { id: string; summary: string; start: Record<string, string>; end: Record<string, string> }

/** How many lived days ahead the calendar carries eating windows, and how many back it carries finished workouts. */
export const CALENDAR_WINDOW_DAYS = 14;
export const CALENDAR_DONE_DAYS = 7;

export interface DayLineCalendarInput {
  windows: readonly { opens: Date; closes: Date }[];
  /** Planned workouts from TRAIN's week plan, by lived date ("YYYY-MM-DD"). */
  planned: readonly { date: string; name: string }[];
  done: readonly TimedRecord[];
  timeZone: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
const localDateTime = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
const compact = (d: Date) => localDateTime(d).replace(/[-:T]/g, "").slice(0, 12);
const nextDate = (ymd: string) => { const [y, m, d] = ymd.split("-").map(Number); return formatLocalDate(new Date(y!, m! - 1, d! + 1)); };

/** Pure: the events the next sync writes. Titles stay plain: "Eating window", "Workout B", "Run". */
export function dayLineCalendarEvents(input: DayLineCalendarInput): DayLineEvent[] {
  const timed = (start: Date, end: Date) => ({ start: { dateTime: localDateTime(start), timeZone: input.timeZone }, end: { dateTime: localDateTime(end), timeZone: input.timeZone } });
  const out: DayLineEvent[] = [];
  for (const w of input.windows) out.push({ id: `dayline-window-${compact(w.opens)}`, summary: "Eating window", ...timed(w.opens, w.closes) });
  for (const p of input.planned) out.push({ id: `dayline-plan-${p.date.replace(/-/g, "")}`, summary: p.name, start: { date: p.date }, end: { date: nextDate(p.date) } });
  for (const d of input.done) {
    const start = new Date(d.at);
    if (!Number.isFinite(start.getTime())) continue;
    const ended = d.end ? new Date(d.end) : null;
    const end = ended && ended.getTime() > start.getTime() ? ended : new Date(start.getTime() + 30 * 60_000);
    out.push({ id: `dayline-done-${compact(start)}-${d.record.kind.toLowerCase()}`, summary: d.record.label.split(",")[0]!, ...timed(start, end) });
  }
  return out;
}

/** The eating windows (next CALENDAR_WINDOW_DAYS), planned workouts (this week and next) and finished workouts (last CALENDAR_DONE_DAYS). */
export async function getDayLineCalendarEvents(now: Date = new Date()): Promise<DayLineEvent[]> {
  const today = mostRecentBoundaryAtOrBefore(now);
  const todayKey = formatLocalDate(today);
  const doneDates = new Set(Array.from({ length: CALENDAR_DONE_DAYS + 1 }, (_, i) => formatLocalDate(new Date(today.getFullYear(), today.getMonth(), today.getDate() - i, 16, 30))));
  const pattern = await getSchedulePattern();
  const [days, weekPlan, records, view] = await Promise.all([
    import("./bridgePlan").then(({ plannedWindowDays }) => plannedWindowDays(now, pattern, CALENDAR_WINDOW_DAYS)),
    import("./weekPlan").then(({ getWeekPlanView }) => getWeekPlanView(now)),
    readTimedRecords(doneDates),
    getEatingWindowView(now).catch(() => null),
  ]);
  const planned = weekPlan.plan ? weekPlan.weeks.flatMap((w) => w.days)
    .filter((d) => d.date >= todayKey && d.value !== WEEK_PLAN_REST && d.value !== WEEK_PLAN_EMPTY && !(records.get(d.date) ?? []).some((r) => r.record.kind === "LIFT"))
    .map((d) => ({ date: d.date, name: d.name })) : [];
  return dayLineCalendarEvents({
    // The Eating Window off (no planned days) puts no window on the calendar, today's included.
    windows: days ? calendarWindows(days, view && view.date === todayKey ? view : null, today, now) : [],
    planned, done: [...records.values()].flat(),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  });
}

/**
 * L16h (L16g review N3): the windows the calendar carries. Today's is the one TODAY shows: MOVE TODAY, WIDEN or an
 * early OPENED mark move it, and a skipped or paused day has none. Today's stays after it closes (the calendar keeps
 * the day); a window from an earlier day stays only while it is still open.
 */
export function calendarWindows(
  days: readonly { livedStart: Date; opens: Date; closes: Date }[],
  todayView: { state: { kind: string }; plan: { opensAtIso: string; closesAtIso: string } } | null,
  todayStart: Date, now: Date,
): { opens: Date; closes: Date }[] {
  const isToday = (d: { livedStart: Date }) => d.livedStart.getTime() === todayStart.getTime();
  const out = days.filter((d) => isToday(d) ? !todayView : d.livedStart.getTime() > todayStart.getTime() || d.closes.getTime() > now.getTime())
    .map((d) => ({ opens: d.opens, closes: d.closes }));
  if (todayView && todayView.state.kind !== "SKIPPED" && todayView.state.kind !== "PAUSED") {
    const opens = new Date(todayView.plan.opensAtIso), closes = new Date(todayView.plan.closesAtIso);
    if (Number.isFinite(opens.getTime()) && closes.getTime() > opens.getTime()) out.push({ opens, closes });
  }
  return out.sort((a, b) => a.opens.getTime() - b.opens.getTime());
}

/**
 * L16h (L16g review N2, N3): whether the sync still manages this day line event, so it goes when no longer wanted:
 * a window or planned workout from today's lived day on, and a finished workout inside the last CALENDAR_DONE_DAYS
 * (corrected or removed there, it goes). Older ones stay on his calendar as the record of those days.
 */
export function dayLineManaged(beyondId: string, now: Date): boolean {
  const todayStart = mostRecentBoundaryAtOrBefore(now);
  const at = (digits: string | undefined) => {
    if (!digits) return null;
    const [y, mo, d, h, mi] = [digits.slice(0, 4), digits.slice(4, 6), digits.slice(6, 8), digits.slice(8, 10) || "0", digits.slice(10, 12) || "0"].map(Number);
    const out = new Date(y!, mo! - 1, d!, h!, mi!);
    // L16i (L16h review N3): out-of-range digits (month 13, Feb 30, 25:00) don't roll over into another day: they don't
    // parse, and an unparsed BEYOND day-line id is managed, so the sync removes it once it isn't wanted.
    const exact = out.getFullYear() === y && out.getMonth() === mo! - 1 && out.getDate() === d && out.getHours() === h && out.getMinutes() === mi;
    return Number.isFinite(out.getTime()) && exact ? out : null;
  };
  const win = /^dayline-window-(\d{12})$/.exec(beyondId);
  if (win) { const t = at(win[1]); return !t || t.getTime() >= todayStart.getTime(); }
  const plan = /^dayline-plan-(\d{8})$/.exec(beyondId);
  if (plan) return plan[1]! >= formatLocalDate(todayStart).replace(/-/g, "");
  const done = /^dayline-done-(\d{12})-/.exec(beyondId);
  if (done) {
    const from = new Date(todayStart.getFullYear(), todayStart.getMonth(), todayStart.getDate() - CALENDAR_DONE_DAYS, 16, 30);
    const t = at(done[1]);
    return !t || t.getTime() >= from.getTime();
  }
  return true;
}

/** The lived day around `now`, 16:30 to 16:30. */
export function livedDayAround(now: Date): { start: Date; end: Date } {
  const start = mostRecentBoundaryAtOrBefore(now);
  return { start, end: nextRolloverBoundaryAfter(start) };
}
