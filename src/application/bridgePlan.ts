import { getSchedulePattern } from "./queries";
import { getUnresolvedObligations } from "./intentQueries";
import { isValidLeadDays } from "../domain/intent/leadDays";
import { getKeyMomentAlerts } from "./keyMomentAlerts";
import { livedDayShiftWindow } from "../engine/scheduledContext";
import { getEatingWindowSettings, getEatingWindowView, getRecentMarks, plannedOpening, windowKindFor } from "./eatingWindow";
import { getSleepBlocks } from "./eatingPlanQueries";
import { hoursFor, isPausedOn, opensFor, overlapsSleep, type SleepBlock, type WindowKind } from "../domain/body/eatingPlan";
import { formatLocalDate as localDateOf } from "../engine/scheduledContext";
import { deriveLifeState, lifeStateInput } from "./lifeState";
import { getConfirmedKinds } from "./scheduleExceptions";
import { mostRecentBoundaryAtOrBefore } from "../engine/dayRollover";
import { getShotPlan, shotDayAlertTimes } from "./shotLogQueries";
import { atPlanTime, SHOT_DAY_ALERT_TEXT, SHOT_DAY_ALERT_TITLE } from "../domain/body/shotLog";
import type { KeyMomentAlertSettings, KeyMomentKind } from "../domain/common/types";
import { customMinutesOf, customTextAllowed, lockScreenTimerOn, quietModeOf, sleepMarginOf, taskClockOf, windowLeadOf } from "../persistence/keyMomentAlertsValidation";
import { opensLine } from "./proteinFloor";
import { handledTaps, TIMER_MARKS_MS } from "./bridgeMarks";
import { clock24 } from "../domain/time/clock24";
import { caffeineCutoffAt, getCaffeineCutoffInputs, usualSleepAfterShift } from "./shiftSleepPlan";

/**
 * BRIDGE-MOMENTS-001 (owner go 2026-10-31, ideas 12 and 13): what BEYOND hands Health Bridge, so the phone can
 * speak at the key moments and show Alfred's brief on the home screen without BEYOND open. Read only; the Bridge
 * keeps nothing else. Moments come from the saved schedule.
 *
 * BRIDGE-NOTIFY-001 (Gavin, 2026-11-15; BEYOND-4.0 decision 5): the same four kinds, now held to the notification
 * contract. Per kind off switches and quiet hours drop a moment; quiet on the clock drops one that falls inside a
 * shift; then at most MAX_PER_DAY a lived day survive, chosen by KIND_PRIORITY. The plan covers HORIZON_DAYS so the
 * Bridge's background check can keep re-arming it between visits (see Health Bridge MomentAlerts / GarminCheckWorker).
 */
export interface BridgeMoment { at: number; kind: KeyMomentKind; title: string; text: string; go: string }
/**
 * GRAYSON-DAILY-CHECKS-001 L16f: what the lock screen timer needs. Sent only while a fast or an open window is live
 * (his own marks, as TODAY shows them) and the timer is on. `until` is the planned opening (FASTING; may have passed)
 * or the close (OPEN). For his taps on the phone: `opens` are the planned openings ahead (a CLOSE WINDOW tap counts down
 * to the next one), `hoursMs` today's window length (an END FAST tap closes that long after), and `marks` the marks
 * BEYOND already holds from the last two days, so the phone drops a tap that has reached BEYOND.
 */
export interface BridgeTimer {
  state: "FASTING" | "OPEN"; since: number; until: number | null;
  opens: number[]; hoursMs: number; marks: { boundary: "CLOSED" | "OPENED"; at: number }[];
}
export interface BridgePlan { home: string; brief: string; moments: BridgeMoment[]; timer?: BridgeTimer }

const MIN = 60_000;
/**
 * Decision 5: a hard cap of notifications a day. A day is BEYOND's lived day (16:30 to 16:30), the day TODAY shows.
 * GRAYSON-SHIFT-PLAN-001 (Gavin, 2026-11-29: "Raise cap to 4"): 4, so a work night keeps WAKE, BEFORE_SHIFT,
 * SHIFT_DONE and the caffeine cutoff.
 */
export const MAX_PER_DAY = 4;
/** How far ahead the plan reaches: four weeks of the rotation, so alerts keep coming without another SYNC GARMIN. */
export const HORIZON_DAYS = 28;
/**
 * Which kinds win when a lived day has more than MAX_PER_DAY: highest first, then the earlier moment.
 * Before the shift is the one that must not be missed; the end of the shift opens Alfred's debrief and the days-off
 * handover; a task due is a real commitment but also sits on TODAY; the wake prompt only asks for a sleep log.
 * GRAYSON-WINDOW-ALERT-001: the eating window opening comes last, so it never pushes out an alert he already gets;
 * on a full day it waits (TODAY's Eating Window card and the logging nudge still cover it).
 * GRAYSON-SHOT-LOG-001 L15a: the weekly shot-day alert sits after the end of the shift and before a task due (his to
 * change once L4 makes the list editable). On a work day it outranks only the wake prompt, so it isn't dropped.
 * L16f: the window closing (off until he picks its lead time) comes after the opening, for the same reason.
 * GRAYSON-SHIFT-PLAN-001: the caffeine cutoff comes right after the end of the shift (the brief's order); with the cap
 * at 4 that only matters on a day with five or more.
 */
// GRAYSON-ALERT-KINDS-001: Coming up sits low, after the wake prompt, because TODAY and PLANS already show it.
export const KIND_PRIORITY: readonly KeyMomentKind[] = ["BEFORE_SHIFT", "SHIFT_DONE", "CAFFEINE_CUTOFF", "SHOT_DAY", "TASK_DUE", "WAKE", "COMING_UP", "WINDOW_OPEN", "WINDOW_CLOSE"];

function minutesOf(clock: string): number {
  const [h, m] = clock.split(":").map(Number) as [number, number];
  return h * 60 + m;
}

/** Inside the owner's quiet hours (start inclusive, end exclusive; a window may cross midnight). */
export function inQuietHours(at: number, settings: KeyMomentAlertSettings): boolean {
  if (settings.quietFrom === null || settings.quietTo === null) return false;
  const d = new Date(at), t = d.getHours() * 60 + d.getMinutes();
  const from = minutesOf(settings.quietFrom), to = minutesOf(settings.quietTo);
  return from < to ? t >= from && t < to : t >= from || t < to;
}

/**
 * GRAYSON-ALERT-QUIET-001: Follow my sleep. Whether a time falls in his usual sleep for its lived day's kind (with the
 * margin), or null when that lived day's kind has too few nights for a reading. Built from data, never from now.
 */
export type SleepQuiet = (at: number) => boolean | null;

/** Pure. A SleepQuiet from each lived day's sleep block (lived-day minutes from 16:30) and his margin. */
export function sleepQuietFrom(blockOf: (livedStart: Date) => SleepBlock | null, margin: number): SleepQuiet {
  return (at) => {
    const own = mostRecentBoundaryAtOrBefore(new Date(at));
    let covered = false, ownKnown = false;
    for (const k of [-1, 0, 1]) {
      const livedStart = new Date(own.getFullYear(), own.getMonth(), own.getDate() + k, own.getHours(), own.getMinutes());
      const block = blockOf(livedStart);
      if (k === 0) ownKnown = block !== null;
      if (!block) continue;
      const p = (at - livedStart.getTime()) / MIN;
      if (p >= block.start - margin && p < block.end + margin) covered = true;
    }
    return covered ? true : ownKnown ? false : null;
  };
}

/**
 * ALERT-QUIET-001: whether a moment is silenced by his quiet hours. Off: never. Set hours: the clock window, as before.
 * Follow my sleep: his sleep for that lived day; a day without a reading uses his set hours if he has them, otherwise
 * isn't quiet. The wake prompt is never silenced by his sleep (it's meant to wake him); set hours still silence it.
 */
export function isQuiet(at: number, kind: KeyMomentKind, settings: KeyMomentAlertSettings, sleep?: SleepQuiet | null): boolean {
  if (quietModeOf(settings) === "SLEEP") {
    const asleep = sleep ? sleep(at) : null;
    if (asleep !== null) return asleep && kind !== "WAKE";
  }
  return inQuietHours(at, settings);
}

/**
 * Applies the notification contract: kinds off, quiet hours, quiet on the clock, then the daily cap. Pure.
 * GRAYSON-SHIFT-PLAN-001 Part B: the caffeine cutoff alone is exempt from quiet on the clock (it nearly always falls
 * inside the shift; his Nov 24 pick: phone allowed on shift). His quiet hours still apply to it.
 */
export function applyAlertContract(
  moments: BridgeMoment[],
  settings: KeyMomentAlertSettings,
  shifts: { start: Date; end: Date }[] = [],
  sleep?: SleepQuiet | null,
): BridgeMoment[] {
  const onTheClock = (at: number) => shifts.some((s) => at > s.start.getTime() && at < s.end.getTime());
  const allowed = moments.filter((m) => !settings.off.includes(m.kind) && !isQuiet(m.at, m.kind, settings, sleep) && (m.kind === "CAFFEINE_CUTOFF" || !onTheClock(m.at)));
  const byDay = new Map<number, BridgeMoment[]>();
  for (const m of allowed) {
    const day = mostRecentBoundaryAtOrBefore(new Date(m.at)).getTime();
    byDay.set(day, [...(byDay.get(day) ?? []), m]);
  }
  const kept: BridgeMoment[] = [];
  for (const day of byDay.values()) {
    kept.push(...[...day].sort((a, b) => KIND_PRIORITY.indexOf(a.kind) - KIND_PRIORITY.indexOf(b.kind) || a.at - b.at).slice(0, MAX_PER_DAY));
  }
  return kept.sort((a, b) => a.at - b.at);
}

/** ALERT-QUIET-001: moments this close together come as one buzz. */
export const ONE_BUZZ_MINUTES = 15;
const BRIDGE_TEXT_MAX = 160;

/**
 * GRAYSON-ALERT-QUIET-001: one buzz at a time. Runs after the contract, so the cap has already counted every moment and
 * merging only ever means fewer buzzes. Moments within ONE_BUZZ_MINUTES of the first of a run come as one, at the
 * earliest time, with the highest-priority moment's title and tap; its line names the others ("Eat, water … · also:
 * Reminder, call the vet"). Pure.
 */
export function oneBuzzAtATime(kept: readonly BridgeMoment[]): BridgeMoment[] {
  return buzzRuns(kept).map(mergeRun);
}

/**
 * The runs one buzz at a time makes: each moment within ONE_BUZZ_MINUTES of its run's first. The wake prompt is never
 * folded in, so "Up for the shift?" always comes as itself (review note #1075). Pure.
 */
export function buzzRuns(kept: readonly BridgeMoment[]): BridgeMoment[][] {
  const runs: BridgeMoment[][] = [];
  let open: BridgeMoment[] | null = null;
  for (const m of [...kept].sort((a, b) => a.at - b.at)) {
    if (m.kind === "WAKE") { runs.push([m]); continue; }
    if (open && m.at - open[0]!.at <= ONE_BUZZ_MINUTES * MIN) open.push(m);
    else { open = [m]; runs.push(open); }
  }
  return runs.sort((a, b) => a[0]!.at - b[0]!.at);
}

/** Kinds whose line moves with small changes (a cutoff's clock, the protein to go): named by title alone in a merged line. */
const SHIFTING_TEXT: readonly KeyMomentKind[] = ["CAFFEINE_CUTOFF", "WINDOW_OPEN", "WINDOW_CLOSE"];

function mergeRun(run: BridgeMoment[]): BridgeMoment {
  if (run.length === 1) return run[0]!;
  const [head, ...others] = [...run].sort((a, b) => KIND_PRIORITY.indexOf(a.kind) - KIND_PRIORITY.indexOf(b.kind) || a.at - b.at);
  const named = others.sort((a, b) => a.at - b.at).map((o) => (SHIFTING_TEXT.includes(o.kind) ? o.title : `${o.title}, ${o.text}`));
  const text = `${head!.text} · also: ${named.join("; ")}`;
  return { ...head!, at: run[0]!.at, text: text.length > BRIDGE_TEXT_MAX ? `${text.slice(0, BRIDGE_TEXT_MAX - 1)}…` : text };
}

/** L4b: "30 minutes", "1 h", "1 h 30 min": the default BEFORE_SHIFT title follows his time. */
export function spanWords(min: number): string {
  const h = Math.floor(min / 60), m = min % 60;
  return h === 0 ? `${m} minutes` : m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** REMIND-AT-001: a 24-hour HH:MM clock time (the shape a reminder time is stored in). */
export const isClockTime = (v: string | undefined): v is string => !!v && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

interface PlanTask { id: string; title: string; dueAt?: string | undefined; remindAt?: string | undefined; leadDays?: number | undefined }

/**
 * REMIND-AT-001: the local instant of a task's alert: its reminder time on the due date, else 16:00 that day.
 * L4b: else his own default clock for task alerts; a task's own reminder time still wins.
 */
export function taskAlertAt(dueAt: string, remindAt?: string, fallback = "16:00"): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueAt)) return null;
  const [y, m, d] = dueAt.split("-").map(Number) as [number, number, number];
  const [h, min] = (isClockTime(remindAt) ? remindAt : isClockTime(fallback) ? fallback : "16:00").split(":").map(Number) as [number, number];
  return new Date(y, m - 1, d, h, min).getTime();
}

/**
 * #1017 review note 1: BEYOND's own name for an alert as the phone would get it with his times, so the screen's
 * placeholder and "Yours:" line say what arrives ("Shift in 1 h" when Before the shift is 1 h).
 */
export function defaultTitleOf(kind: KeyMomentKind, s: Pick<KeyMomentAlertSettings, "custom" | "windowLeadMinutes" | "windowCloseMinutes">): string {
  switch (kind) {
    case "WAKE": return "Up for the shift?";
    case "BEFORE_SHIFT": { const m = customMinutesOf(s, "BEFORE_SHIFT"); return m === 0 ? "Shift starting" : `Shift in ${spanWords(m)}`; }
    case "SHIFT_DONE": return "Shift's done";
    case "CAFFEINE_CUTOFF": return "Caffeine cutoff";
    case "SHOT_DAY": return SHOT_DAY_ALERT_TITLE;
    case "TASK_DUE": return "Due today (Reminder for a timed task)";
    case "WINDOW_OPEN": return windowLeadOf(s) > 0 ? "Eating window soon" : "Eating window open";
    case "WINDOW_CLOSE": return `Window closes in ${s.windowCloseMinutes ?? 30} minutes`;
    case "COMING_UP": return "Coming up";
  }
}

/**
 * GRAYSON-SHIFT-PLAN-001 Part C (L4b): his own name and line on a moment, where he set them. A task alert's line stays
 * the task's name. An empty name or line falls back to BEYOND's words.
 */
export function withHisWords(m: BridgeMoment, settings: Pick<KeyMomentAlertSettings, "custom">): BridgeMoment {
  const own = settings.custom?.[m.kind];
  if (!own) return m;
  // #1017 review note 3: an empty name or line (only from a restored or hand-edited row) means BEYOND's.
  return { ...m, ...(own.title ? { title: own.title } : {}), ...(own.text && customTextAllowed(m.kind) ? { text: own.text } : {}) };
}

/** Part B: the caffeine cutoff moment for one shift; the text names his usual sleep, or the shift's end without one. */
export function caffeineMoment(start: Date, end: Date, rhythm: Parameters<typeof caffeineCutoffAt>[1], hours: number): BridgeMoment {
  const at = caffeineCutoffAt(end, rhythm, hours);
  const sleep = usualSleepAfterShift(end, rhythm);
  const when = localDateOf(start) !== localDateOf(end) ? "tonight" : "today";
  return {
    at: at.getTime(), kind: "CAFFEINE_CUTOFF", title: "Caffeine cutoff",
    text: sleep ? `No more caffeine ${when}. You usually sleep at ${clock24(sleep)}.` : `No more caffeine ${when}, ${hours} h before the shift ends at ${clock24(end)}.`,
    go: "",
  };
}

/**
 * GRAYSON-ALERT-KINDS-001: COMING_UP. An item with his own lead time (COMING-UP-001) makes one moment on the day it
 * enters that lead time, at his task alert time (16:00 unless he changed Task due's). Items entering on the same day
 * share one moment, the soonest due named first. Items without a lead time, or whose day has passed, make none. The
 * tap opens TODAY, where the item reads "Coming up: due …". Pure.
 * Review note (#1056): where `fits` says that day has no room (four higher alerts on a mid-run work day, quiet hours,
 * on the clock), it moves to the next day with room, Coming up days first, then the due-soon days up to the day
 * before, so a full work day doesn't swallow it. `fits` is built from the schedule and the saved tasks alone, never from now,
 * so the chosen day holds across rebuilds and an alert neither vanishes before it fires nor comes twice.
 */
export function comingUpMoments(tasks: readonly PlanTask[], now: Date, clock = "16:00", fits: (at: number) => boolean = () => true): BridgeMoment[] {
  const byDay = new Map<number, { title: string; dueAt: string }[]>();
  for (const t of tasks) {
    if (!t.dueAt || !isValidLeadDays(t.leadDays) || !/^\d{4}-\d{2}-\d{2}$/.test(t.dueAt)) continue;
    const [y, m, d] = t.dueAt.split("-").map(Number) as [number, number, number];
    // Walk the lead time from its first day: the first day with room is his. `fits` must not depend on now, so every
    // rebuild picks the same day; a chosen day that has passed means it was sent. With no day free (rare: a whole lead
    // time of full days), it stays on its first day, where the cap may drop it.
    let at: number | null = null;
    // Coming up days first; only when none has room, the due-soon days, so a 3-day lead on a work day still arrives.
    for (let back = t.leadDays; back >= 1; back--) {
      const day = taskAlertAt(localDateOf(new Date(y, m - 1, d - back, 12)), undefined, clock);
      if (day !== null && fits(day)) { at = day; break; }
    }
    at ??= taskAlertAt(localDateOf(new Date(y, m - 1, d - t.leadDays, 12)), undefined, clock);
    if (at === null || at <= now.getTime() || at - now.getTime() >= (HORIZON_DAYS + 1) * 24 * 60 * MIN) continue;
    byDay.set(at, [...(byDay.get(at) ?? []), { title: t.title.startsWith("Home: ") ? t.title.slice(6) : t.title, dueAt: t.dueAt }]);
  }
  const on = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return [...byDay].map(([at, items]) => {
    const [first] = [...items].sort((a, b) => a.dueAt.localeCompare(b.dueAt));
    const named = `${first!.title.slice(0, 80)} on ${on(first!.dueAt)}`;
    return items.length === 1
      ? { at, kind: "COMING_UP" as const, title: "Coming up", text: `Coming up: ${named}.`, go: "" }
      : { at, kind: "COMING_UP" as const, title: `${items.length} things coming up`, text: `Soonest: ${named}.`, go: "" };
  });
}

/**
 * GRAYSON-ALERT-KINDS-001 (review note #1056): whether a moment of `kind` at a time would survive the contract given
 * the moments already planned: not in quiet hours, not on the clock, and under the cap after higher kinds. Pure.
 */
export function roomFor(kind: KeyMomentKind, planned: readonly BridgeMoment[], settings: KeyMomentAlertSettings, shifts: { start: Date; end: Date }[] = [], sleep?: SleepQuiet | null): (at: number) => boolean {
  const rank = KIND_PRIORITY.indexOf(kind);
  const higher = applyAlertContract(planned.filter((m) => KIND_PRIORITY.indexOf(m.kind) < rank), settings, shifts, sleep);
  return (at) => {
    if (isQuiet(at, kind, settings, sleep) || shifts.some((s) => at > s.start.getTime() && at < s.end.getTime())) return false;
    const day = mostRecentBoundaryAtOrBefore(new Date(at)).getTime();
    return higher.filter((m) => mostRecentBoundaryAtOrBefore(new Date(m.at)).getTime() === day).length < MAX_PER_DAY;
  };
}

/** Every candidate moment for the horizon (before the contract), with the shifts it was built from. */
/**
 * ALERT-QUIET-001: his sleep by lived day for Follow my sleep, or null when he hasn't chosen it. Each lived day's kind
 * is named the way the eating window names it (WORK after a shift, RECOVERY, OFF, FLIP), and its block is his usual
 * Garmin sleep on that kind of day (the eating plan's planned sleep), shown only with enough nights behind it.
 */
async function sleepQuietOf(settings: KeyMomentAlertSettings, pattern: Awaited<ReturnType<typeof getSchedulePattern>>, now: Date): Promise<SleepQuiet | null> {
  if (quietModeOf(settings) !== "SLEEP") return null;
  const { blockOf } = await sleepByLivedDay(pattern, now);
  return sleepQuietFrom((d) => blockOf(d).block, sleepMarginOf(settings));
}

/** ALERT-QUIET-001: each lived day's kind and his usual sleep on that kind of day (null below the floor). Cached. */
async function sleepByLivedDay(pattern: Awaited<ReturnType<typeof getSchedulePattern>>, now: Date) {
  const blocks = await getSleepBlocks(now).catch(() => null);
  const confirmed = await getConfirmedKinds().catch(() => new Map<string, "WORK" | "OFF">());
  const cache = new Map<number, { kind: WindowKind | null; block: SleepBlock | null }>();
  const blockOf = (livedStart: Date) => {
    const key = livedStart.getTime();
    if (!cache.has(key)) {
      const kind = windowKindFor(deriveLifeState(lifeStateInput(livedStart, pattern, null, null, undefined, confirmed))?.state) ?? null;
      cache.set(key, { kind, block: kind ? blocks?.[kind] ?? null : null });
    }
    return cache.get(key)!;
  };
  return { blocks, blockOf };
}

/** ALERT-QUIET-001: what Key-moment alerts says about Follow my sleep: each kind of day's quiet time, and the next one. */
export interface QuietView { lines: string[]; next: string | null }
const LIVED_START_MIN = 16 * 60 + 30;
const clockOfLivedMinute = (m: number) => { const t = (((LIVED_START_MIN + Math.round(m)) % 1440) + 1440) % 1440; return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; };

export async function getQuietView(now = new Date()): Promise<QuietView> {
  const [pattern, settings] = await Promise.all([getSchedulePattern(), getKeyMomentAlerts()]);
  const margin = sleepMarginOf(settings);
  const { blocks, blockOf } = await sleepByLivedDay(pattern, now);
  const set = settings.quietFrom !== null && settings.quietTo !== null;
  const labels = [["WORK", "After shifts"], ["RECOVERY", "First day off after a run"], ["OFF", "Days off"]] as const;
  const lines = labels.map(([kind, label]) => {
    const b = blocks?.[kind];
    if (b) return `${label}: ${clockOfLivedMinute(b.start - margin)} to ${clockOfLivedMinute(b.end + margin)}, from your sleep.`;
    return set ? `${label}: your set hours, until Garmin has more nights.` : `${label}: not quiet, until Garmin has more nights.`;
  });
  let next: string | null = null;
  const today = mostRecentBoundaryAtOrBefore(now);
  for (let d = 0; d <= 14 && !next; d++) {
    const livedStart = new Date(today.getFullYear(), today.getMonth(), today.getDate() + d, today.getHours(), today.getMinutes());
    const { kind, block } = blockOf(livedStart);
    if (!block) continue;
    const from = livedStart.getTime() + (block.start - margin) * MIN, to = livedStart.getTime() + (block.end + margin) * MIN;
    if (to <= now.getTime()) continue;
    const why = kind === "WORK" ? "after the shift" : "on a day off";
    const day = new Date(from).toLocaleDateString("en-US", { weekday: "long" });
    next = from <= now.getTime() ? `Quiet now, until ${clock24(new Date(to))}, ${why}.` : `Quiet next: ${day} ${clock24(new Date(from))} to ${clock24(new Date(to))}, ${why}.`;
  }
  return { lines, next };
}

async function planCandidates(now: Date, tasks: PlanTask[], since = now.getTime()) {
  const [pattern, settings] = await Promise.all([getSchedulePattern(), getKeyMomentAlerts()]);
  const sleep = await sleepQuietOf(settings, pattern, now);
  const cutoff = await getCaffeineCutoffInputs(now).catch(() => null);
  const shiftOf = (d: number) => livedDayShiftWindow(new Date(now.getFullYear(), now.getMonth(), now.getDate() + d - 1, 16, 30), pattern);
  const shifts = new Map<number, { start: Date; end: Date; lastOfRun: boolean }>();
  for (let d = 0; d <= HORIZON_DAYS; d++) {
    const shift = shiftOf(d);
    if (shift) shifts.set(shift.start.getTime(), { ...shift, lastOfRun: shiftOf(d + 1) === null });
  }
  const moments: BridgeMoment[] = [];
  // L4b: each shift alert at his own time, in the terms it already has (before the start, after the end, before the cutoff).
  const wake = customMinutesOf(settings, "WAKE"), before = customMinutesOf(settings, "BEFORE_SHIFT");
  const after = customMinutesOf(settings, "SHIFT_DONE"), early = customMinutesOf(settings, "CAFFEINE_CUTOFF");
  const shiftMoments = ({ start, end, lastOfRun }: { start: Date; end: Date; lastOfRun: boolean }): BridgeMoment[] => {
    const out: BridgeMoment[] = [
      { at: start.getTime() - wake * MIN, kind: "WAKE", title: "Up for the shift?", text: "Log your sleep; Delta's brief is on TODAY.", go: "" },
      { at: start.getTime() - before * MIN, kind: "BEFORE_SHIFT", title: before === 0 ? "Shift starting" : `Shift in ${spanWords(before)}`, text: "Eat, water, and mark STARTED WORK when you're in.", go: "" },
      // BRIDGE-NOTIFY-001: the day-off moment rides on the existing end-of-shift kind, at the end of a run.
      lastOfRun
        ? { at: end.getTime() + after * MIN, kind: "SHIFT_DONE", title: "Shift's done", text: "Last shift of the run; days off start now. Tap to debrief with Delta.", go: "?alfred=debrief" }
        : { at: end.getTime() + after * MIN, kind: "SHIFT_DONE", title: "Shift's done", text: "Tap to debrief with Delta: say how it went.", go: "?alfred=debrief" },
    ];
    // GRAYSON-SHIFT-PLAN-001 Part B: one buzz per work shift at the CAFFEINE card's own cutoff. Tap opens TODAY.
    // L4b: or up to 60 minutes before it, his choice; the cutoff itself stays set by his hours in ROUTE.
    if (cutoff) { const m = caffeineMoment(start, end, cutoff.rhythm, cutoff.hours); out.push({ ...m, at: m.at - early * MIN }); }
    return out;
  };
  for (const shift of [...shifts.values()].sort((a, b) => a.start.getTime() - b.start.getTime())) moments.push(...shiftMoments(shift));
  // BRIDGE-MOMENTS-002: open tasks due within the horizon reach the phone at 16:00 on their day, one moment a day.
  // REMIND-AT-001: a task with a reminder time alerts at that time instead, still as TASK_DUE (same switch, quiet hours,
  // priority and cap). Tasks at the same minute share one moment, so a moment's time and kind stay unique.
  // ALERT-KINDS-001: built for every open task first (Coming up's room reads them whatever now is), then planned.
  const due = new Map<number, { titles: string[]; timed: boolean }>();
  for (const t of tasks) {
    const at = t.dueAt ? taskAlertAt(t.dueAt, t.remindAt, taskClockOf(settings)) : null;
    if (at === null) continue;
    const slot = due.get(at) ?? { titles: [], timed: true };
    due.set(at, { titles: [...slot.titles, t.title], timed: slot.timed && !!t.remindAt });
  }
  const dueMoments: BridgeMoment[] = [...due].map(([at, { titles, timed }]) => {
    const text = titles.length === 1 ? titles[0]!.slice(0, 120) : `${titles[0]!.slice(0, 100)} + ${titles.length - 1} more`;
    return { at, kind: "TASK_DUE" as const, title: timed ? "Reminder" : "Due today", text, go: "" };
  });
  moments.push(...dueMoments.filter((m) => m.at > since && m.at - now.getTime() < (HORIZON_DAYS + 1) * 24 * 60 * MIN));
  moments.push(...await windowMoments(now, pattern, windowLeadOf(settings), settings.windowCloseMinutes));
  // GRAYSON-SHOT-LOG-001 L15a: his time on the next shot day while Shot log and its reminder are on; it moves on once
  // a shot is logged. The tap opens GRAYSON.
  for (const at of await shotDayAlertTimes(now, HORIZON_DAYS).catch(() => [])) {
    moments.push({ at, kind: "SHOT_DAY", title: SHOT_DAY_ALERT_TITLE, text: SHOT_DAY_ALERT_TEXT, go: "" });
  }
  // GRAYSON-ALERT-KINDS-001: Coming up goes on the first day of its lead time with room under the contract. The room
  // is read from that day's own shifts (from the pattern) and every open task's alert, never from now, so each
  // rebuild picks the same day (review note #1056). The shot day counts from his saved plan (his usual weekday at his
  // time, and a moved day), not from the next shot, which moves with now; a usual day he moved away from still counts,
  // which only ever moves Coming up a day later.
  const shotPlan = await getShotPlan().catch(() => null);
  const shotSlots = (day: Date): BridgeMoment[] => {
    if (!shotPlan?.on || !shotPlan.reminderOn) return [];
    const out: BridgeMoment[] = [];
    for (let k = -1; k <= 1; k++) {
      const d = new Date(day.getFullYear(), day.getMonth(), day.getDate() + k, 12), ymd = localDateOf(d);
      // A moved day and the usual weekday both count (a later shot can cancel the move, and the usual time returns).
      const times = new Set<string>();
      if (ymd === shotPlan.nextShotOn) times.add(shotPlan.nextShotTime ?? shotPlan.time);
      if (d.getDay() === shotPlan.usualWeekday) times.add(shotPlan.time);
      for (const time of times) out.push({ at: atPlanTime(ymd, time).getTime(), kind: "SHOT_DAY", title: "", text: "", go: "" });
    }
    return out;
  };
  const roomCache = new Map<number, boolean>();
  const fits = (at: number) => {
    const known = roomCache.get(at);
    if (known !== undefined) return known;
    const day = new Date(at), near = new Map<number, { start: Date; end: Date; lastOfRun: boolean }>();
    for (let k = -2; k <= 1; k++) {
      const shift = livedDayShiftWindow(new Date(day.getFullYear(), day.getMonth(), day.getDate() + k, 16, 30), pattern);
      if (shift) near.set(shift.start.getTime(), { ...shift, lastOfRun: false });
    }
    const around = dueMoments.filter((m) => Math.abs(m.at - at) < 2 * 24 * 60 * MIN);
    const room = roomFor("COMING_UP", [...[...near.values()].flatMap(shiftMoments), ...around, ...shotSlots(day)], settings, [...near.values()], sleep)(at);
    roomCache.set(at, room);
    return room;
  };
  // ALERT-QUIET-001: from `since`, so one that just went out in a merged buzz still counts in its run.
  moments.push(...comingUpMoments(tasks, new Date(since), taskClockOf(settings), fits));
  return { settings, sleep, shifts: [...shifts.values()], moments: moments.filter((m) => m.at > since).map((m) => withHisWords(m, settings)) };
}


/**
 * GRAYSON-WINDOW-ALERT-001 (Gavin, 2026-11-24: "I don't want it to be annoying and pester me"): with the Eating Window
 * on, one moment per lived day in the horizon at that day kind's opening, the kind named from the saved rotation and
 * his confirmed schedule changes the way TODAY names it (WORK_RUN → WORK, RECOVERY, FREE → OFF; L16d: FLIP → its own kind). A day whose
 * kind can't be named gets none. The tap opens Delta ready for the first meal. Planned ahead: a SKIP TODAY or an early
 * OPENED mark reaches the phone only at the next SYNC GARMIN, when the plan is rebuilt.
 */
async function windowMoments(now: Date, pattern: Awaited<ReturnType<typeof getSchedulePattern>>, lead = 0, closeLead?: number): Promise<BridgeMoment[]> {
  const days = await windowDays(now, pattern);
  if (!days) return [];
  // L16e: the protein still to go, for the heads-up. Today's is the target less what's logged so far; a later day's is
  // the whole target. No target, no protein part. Loaded when called (nutritionTargetQueries reaches a lot).
  const protein = lead > 0 ? await headsUpProtein(now).catch(() => null) : null;
  const todayStart = mostRecentBoundaryAtOrBefore(now).getTime();
  const out: BridgeMoment[] = [];
  for (const { livedStart, opens, closes, block } of days) {
    const minute = (d: Date) => Math.round((d.getTime() - livedStart.getTime()) / 60_000);
    // L16e (brief L16e): the alert comes `lead` minutes before the opening and says the protein to go; its tap opens
    // FUEL's meals that fit. Lead 0 is the alert at the opening, worded as before. A heads-up that would land in his
    // planned sleep comes at the opening instead (it never fires in his sleep). Quiet hours and the cap still apply.
    const early = new Date(opens.getTime() - lead * MIN);
    const asleep = !!block && overlapsSleep(minute(early), minute(early) + 1, block);
    if (lead > 0 && !asleep) {
      const left = protein === null ? null : livedStart.getTime() === todayStart ? protein.todayLeftG : protein.targetG;
      out.push({ at: early.getTime(), kind: "WINDOW_OPEN", title: "Eating window soon", text: opensLine(clock24(opens), left), go: "?go=meal" });
    } else {
      out.push({ at: opens.getTime(), kind: "WINDOW_OPEN", title: "Eating window open", text: `Your window is open until ${clock24(closes)}. Tap to tell Delta your first meal.`, go: "?alfred=meal" });
    }
  }
  if (closeLead !== undefined) out.push(...await closeMoments(now, days, closeLead));
  return out;
}

/** L16f: one lived day's planned window, for the alerts and the lock screen timer (L16g: and Google Calendar). */
export interface WindowDay { livedStart: Date; opens: Date; closes: Date; block: SleepBlock | null }

/**
 * The planned window of each lived day in the horizon, with the Eating Window on: the kind named from the saved
 * rotation and his confirmed schedule changes the way TODAY names it (WORK_RUN → WORK, RECOVERY, FREE → OFF; L16d:
 * FLIP → its own kind). A day whose kind can't be named, a paused day (L16d) and a window over his planned sleep get
 * none. Null when the Eating Window is off.
 */
export { windowDays as plannedWindowDays };
async function windowDays(now: Date, pattern: Awaited<ReturnType<typeof getSchedulePattern>>, horizon = HORIZON_DAYS): Promise<WindowDay[] | null> {
  const settings = await getEatingWindowSettings().catch(() => null);
  if (!settings?.enabled) return null;
  const confirmed = await getConfirmedKinds().catch(() => new Map<string, "WORK" | "OFF">());
  const blocks = await getSleepBlocks(now).catch(() => null);
  const out: WindowDay[] = [];
  for (let d = 0; d <= horizon; d++) {
    const livedStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d - 1, 16, 30);
    const kind = windowKindFor(deriveLifeState(lifeStateInput(livedStart, pattern, null, null, undefined, confirmed))?.state);
    if (!kind) continue;
    if (isPausedOn(settings.pauses, localDateOf(livedStart))) continue;
    const opens = plannedOpening(livedStart, opensFor(settings, kind));
    const closes = new Date(opens.getTime() + hoursFor(settings, kind) * 3_600_000);
    const block = blocks?.[kind] ?? null;
    const minute = (x: Date) => Math.round((x.getTime() - livedStart.getTime()) / 60_000);
    if (block && overlapsSleep(minute(opens), minute(closes), block)) continue;
    out.push({ livedStart, opens, closes, block });
  }
  return out;
}

/**
 * L16f (brief L16f, idea 2): "Window closes in 30 minutes", `lead` minutes before each planned close. Today's close is
 * the one TODAY shows: after an early OPENED mark it's that mark plus today's hours, and MOVE TODAY, WIDEN or a lift day
 * move it; today has none once he has marked the window closed, skipped or paused it. Never inside his planned sleep;
 * quiet hours and the cap apply as for every alert.
 */
async function closeMoments(now: Date, days: WindowDay[], lead: number): Promise<BridgeMoment[]> {
  const todayStart = mostRecentBoundaryAtOrBefore(now).getTime();
  const today = await todayClose(now).catch(() => undefined);
  const out: BridgeMoment[] = [];
  for (const { livedStart, closes: planned, block } of days) {
    const isToday = livedStart.getTime() === todayStart;
    const closes = isToday && today !== undefined ? today : planned;
    if (!closes) continue;
    const at = new Date(closes.getTime() - lead * MIN);
    const minute = (x: Date) => Math.round((x.getTime() - livedStart.getTime()) / 60_000);
    if (block && overlapsSleep(minute(at), minute(at) + 1, block)) continue;
    out.push({ at: at.getTime(), kind: "WINDOW_CLOSE", title: `Window closes in ${lead} minutes`, text: `Last bite by ${clock24(closes)}.`, go: "" });
  }
  return out;
}

/**
 * L16f: today's close as TODAY shows it, null when today has none (closed, skipped, paused), or undefined when TODAY
 * has no window today (then the plan stands).
 */
async function todayClose(now: Date): Promise<Date | null | undefined> {
  const view = await getEatingWindowView(now);
  if (!view || view.date !== localDateOf(mostRecentBoundaryAtOrBefore(now))) return undefined;
  const { state, plan } = view;
  const hours = plan.hours * 3_600_000;
  if (state.kind === "OPEN") return new Date(Date.parse(state.since) + hours);
  if (state.kind === "PLANNED") return new Date(plan.closesAtIso);
  if (state.kind === "FASTING") return Date.parse(state.since) < Date.parse(plan.opensAtIso) ? new Date(plan.closesAtIso) : null;
  return null;
}

export { TIMER_MARKS_MS };
/** L16f: how many planned openings the timer carries for a CLOSE WINDOW tap on the phone. */
const TIMER_OPENS = 3;

/**
 * L16f (brief L16f, idea 2): the lock screen timer's payload, or undefined when there's nothing live (no mark yet,
 * skipped, paused, the Eating Window off) or he turned the timer off. Read only.
 */
export async function bridgeTimer(now: Date, pattern: Awaited<ReturnType<typeof getSchedulePattern>>, on: boolean): Promise<BridgeTimer | undefined> {
  if (!on) return undefined;
  const view = await getEatingWindowView(now).catch(() => null);
  if (!view || (view.state.kind !== "FASTING" && view.state.kind !== "OPEN")) return undefined;
  const days = await windowDays(now, pattern).catch(() => null) ?? [];
  const todayOpen = Date.parse(view.plan.opensAtIso);
  const opens = [...new Set([todayOpen, ...days.map((d) => d.opens.getTime()).filter((t) => t > todayOpen)])].sort((a, b) => a - b);
  const hoursMs = Math.round(view.plan.hours * 3_600_000);
  const since = Date.parse(view.state.since);
  // #827 review B1: every mark of the last two days, undone ones too, and the lock screen taps this phone handled, so
  // the Bridge drops a tap BEYOND has seen even when its mark was undone or couldn't be saved.
  const from = now.getTime() - TIMER_MARKS_MS;
  const recorded = await getRecentMarks(new Date(from), { includeVoided: true }).catch(() => []);
  const marks = [...recorded, ...handledTaps(now).filter((t) => t.at >= from)]
    .filter((m, i, all) => all.findIndex((o) => o.boundary === m.boundary && o.at === m.at) === i);
  const until = view.state.kind === "OPEN" ? since + hoursMs : opens.find((t) => t > since) ?? null;
  return {
    state: view.state.kind, since, until,
    opens: opens.filter((t) => t > now.getTime()).slice(0, TIMER_OPENS), hoursMs, marks,
  };
}


/** L16e: the protein target, and what's left of it today. Null without a target. */
async function headsUpProtein(now: Date): Promise<{ targetG: number; todayLeftG: number } | null> {
  const [{ getEffectiveProteinTargetG }, { getActiveDay, getDayProteinTotalG }] = await Promise.all([import("./nutritionTargetQueries"), import("./queries")]);
  const target = await getEffectiveProteinTargetG();
  if (target === undefined) return null;
  // Only today's own record counts (review N1): yesterday's, still open after 16:30, isn't today's protein.
  const day = await getActiveDay();
  const today = mostRecentBoundaryAtOrBefore(now).getTime();
  const logged = day && mostRecentBoundaryAtOrBefore(new Date(day.startedAt)).getTime() === today ? await getDayProteinTotalG(day.id) : 0;
  return { targetG: Math.round(target), todayLeftG: Math.max(0, Math.round(target - logged)) };
}

export async function buildBridgePlan(home: string, brief: string, now = new Date()): Promise<BridgePlan> {
  // Review note #1075: the runs are made from the last ONE_BUZZ_MINUTES too, so a rebuild between a merged buzz and its
  // later member finds the run already sent, instead of that member coming back as a buzz of its own.
  const { settings, kept } = await keptAlerts(now, now.getTime() - ONE_BUZZ_MINUTES * MIN);
  const timer = await bridgeTimer(now, await getSchedulePattern(), lockScreenTimerOn(settings)).catch(() => undefined);
  return { home, brief: brief.slice(0, 400), moments: oneBuzzAtATime(kept).filter((m) => m.at > now.getTime()), ...(timer ? { timer } : {}) };
}

/** ALERT-QUIET-001: every alert the contract keeps, before one buzz at a time merges those that land together. */
export async function keptAlerts(now = new Date(), since = now.getTime()): Promise<{ settings: KeyMomentAlertSettings; kept: BridgeMoment[] }> {
  const tasks = await getUnresolvedObligations().catch(() => []);
  const { settings, sleep, shifts, moments } = await planCandidates(now, tasks, since);
  return { settings, kept: applyAlertContract(moments, settings, shifts, sleep) };
}

/**
 * REMIND-AT-001: whether a reminder time will actually reach the phone, said when it is set, never silently dropped.
 * Runs the same contract as the plan, with this task in it (replacing its saved copy when `obligationId` is given).
 * True as of now: a shift or an earlier task added later can still take the day's slot.
 */
export type ReminderAlert =
  | { state: "ALERTS"; at: number }
  | { state: "LATER"; at: number }
  | { state: "SILENT"; at: number | null; reason: "PAST" | "KIND_OFF" | "QUIET_HOURS" | "ON_THE_CLOCK" | "CAP_FULL" };

export async function reminderAlert(input: { dueAt: string; remindAt: string; title?: string; obligationId?: string }, now = new Date()): Promise<ReminderAlert> {
  const at = taskAlertAt(input.dueAt, input.remindAt, taskClockOf(await getKeyMomentAlerts()));
  if (at === null || at <= now.getTime()) return { state: "SILENT", at, reason: "PAST" };
  const saved = (await getUnresolvedObligations().catch(() => [])).filter((t) => t.id !== input.obligationId);
  const self: PlanTask = { id: input.obligationId ?? "new", title: input.title ?? "Reminder", dueAt: input.dueAt, remindAt: input.remindAt };
  const { settings, sleep, shifts, moments } = await planCandidates(now, [...saved, self]);
  if (settings.off.includes("TASK_DUE")) return { state: "SILENT", at, reason: "KIND_OFF" };
  if (isQuiet(at, "TASK_DUE", settings, sleep)) return { state: "SILENT", at, reason: "QUIET_HOURS" };
  const onTheClock = (t: number, list: { start: Date; end: Date }[]) => list.some((s) => t > s.start.getTime() && t < s.end.getTime());
  if (onTheClock(at, shifts)) return { state: "SILENT", at, reason: "ON_THE_CLOCK" };
  if (at - now.getTime() >= (HORIZON_DAYS + 1) * 24 * 60 * MIN) return { state: "LATER", at };
  const kept = applyAlertContract(moments, settings, shifts, sleep);
  return kept.some((m) => m.at === at && m.kind === "TASK_DUE") ? { state: "ALERTS", at } : { state: "SILENT", at, reason: "CAP_FULL" };
}

function clockOf(at: number): string {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
function dayOf(at: number): string {
  return new Date(at).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

/** REMIND-AT-001: the one line every place that sets a reminder time shows. */
export function describeReminderAlert(alert: ReminderAlert, settings?: KeyMomentAlertSettings): string {
  const when = alert.at === null ? "" : `${clockOf(alert.at)} on ${dayOf(alert.at)}`;
  switch (alert.state) {
    case "ALERTS": return `Alerts at ${when}. Your phone gets it at the next SYNC GARMIN.`;
    case "LATER": return `Set for ${when}. It's over four weeks away, so it reaches your phone at a SYNC GARMIN within four weeks of it; the ${MAX_PER_DAY}-a-day cap and quiet hours still apply.`;
    case "SILENT":
      switch (alert.reason) {
        case "PAST": return "Won't alert: that time has already passed.";
        case "KIND_OFF": return "Won't alert: task alerts are off (MORE → Work Schedule → KEY-MOMENT ALERTS).";
        case "QUIET_HOURS": return settings?.quietMode === "SLEEP"
          ? `Won't alert: ${clockOf(alert.at!)} is in your quiet hours, which follow your sleep.`
          : `Won't alert: ${clockOf(alert.at!)} is in your quiet hours${settings?.quietFrom && settings.quietTo ? ` (${settings.quietFrom} to ${settings.quietTo})` : ""}.`;
        case "ON_THE_CLOCK": return `Won't alert: ${clockOf(alert.at!)} falls during a shift of your standing rotation.`;
        case "CAP_FULL": {
          // The cap counts BEYOND's lived day (16:30 to 16:30), so name that day, not the calendar date.
          const from = mostRecentBoundaryAtOrBefore(new Date(alert.at!)).getTime();
          return `Won't alert: the day from ${clockOf(from)} ${dayOf(from)} already has ${MAX_PER_DAY} alerts that come first (shift alerts, the caffeine cutoff and shot day, then earlier tasks).`;
        }
      }
  }
}

/**
 * GRAYSON-SHIFT-PLAN-001 Part B: whether the next caffeine cutoff buzz will reach the phone, for the one line on ROUTE's
 * caffeine card. Runs the same contract as the plan (REMIND-AT-001's model). Null with no work shift ahead in the plan.
 */
export type CaffeineBuzz =
  | { state: "ALERTS"; at: number }
  | { state: "SILENT"; at: number; reason: "KIND_OFF" | "QUIET_HOURS" | "CAP_FULL" };

export async function caffeineBuzz(now = new Date()): Promise<CaffeineBuzz | null> {
  const next = await nextAlertOf("CAFFEINE_CUTOFF", now);
  // The cutoff is exempt from quiet on the clock, so ON_THE_CLOCK never comes back for it.
  return next && next.state !== "SILENT" ? next : next && next.reason !== "ON_THE_CLOCK" ? { ...next, reason: next.reason } : null;
}

/**
 * GRAYSON-SHIFT-PLAN-001 Part C (L4b): the next moment of one kind and whether it reaches the phone, for the "Next:" line
 * on each row of KEY-MOMENT ALERTS. Runs the same contract as the plan (REMIND-AT-001's model). Null with none ahead.
 */
export type NextAlert =
  | { state: "ALERTS"; at: number }
  | { state: "SILENT"; at: number; reason: "KIND_OFF" | "QUIET_HOURS" | "ON_THE_CLOCK" | "CAP_FULL" };

export async function nextAlertOf(kind: KeyMomentKind, now = new Date()): Promise<NextAlert | null> {
  const all = await nextAlerts(now);
  return all[kind] ?? null;
}

/** L4b: every kind's next alert from one plan build (the screen asks for all of them at once). */
export async function nextAlerts(now = new Date()): Promise<Partial<Record<KeyMomentKind, NextAlert>>> {
  const tasks = await getUnresolvedObligations().catch(() => []);
  const { settings, sleep, shifts, moments } = await planCandidates(now, tasks, now.getTime() - ONE_BUZZ_MINUTES * MIN);
  const kept = applyAlertContract(moments, settings, shifts, sleep);
  const onTheClock = (at: number) => shifts.some((s) => at > s.start.getTime() && at < s.end.getTime());
  // ALERT-QUIET-001: an alert folded into one buzz is said at that buzz's time, as the phone gets it.
  const buzzAt = new Map<string, number>();
  for (const run of buzzRuns(kept)) for (const m of run) buzzAt.set(`${m.at}|${m.kind}`, run[0]!.at);
  const out: Partial<Record<KeyMomentKind, NextAlert>> = {};
  for (const m of [...moments].sort((a, b) => a.at - b.at)) {
    if (out[m.kind] || m.at <= now.getTime()) continue;
    out[m.kind] = settings.off.includes(m.kind) ? { state: "SILENT", at: m.at, reason: "KIND_OFF" }
      : isQuiet(m.at, m.kind, settings, sleep) ? { state: "SILENT", at: m.at, reason: "QUIET_HOURS" }
      : m.kind !== "CAFFEINE_CUTOFF" && onTheClock(m.at) ? { state: "SILENT", at: m.at, reason: "ON_THE_CLOCK" }
      : kept.some((k) => k.at === m.at && k.kind === m.kind) ? { state: "ALERTS", at: (buzzAt.get(`${m.at}|${m.kind}`) ?? m.at) > now.getTime() ? buzzAt.get(`${m.at}|${m.kind}`)! : m.at }
      : { state: "SILENT", at: m.at, reason: "CAP_FULL" };
  }
  return out;
}

/** L4b: the row's line. Plain words; never a "you missed it" line. */
export function describeNextAlert(next: NextAlert | null | undefined): string {
  if (!next) return "Next: none in the next four weeks.";
  const when = `${new Date(next.at).toLocaleDateString("en-GB", { weekday: "short" })} ${clockOf(next.at)}`;
  if (next.state === "ALERTS") return `Next: ${when}.`;
  switch (next.reason) {
    case "KIND_OFF": return `Next: ${when}, but it's off.`;
    case "QUIET_HOURS": return `Next: ${when}, but that's in your quiet hours, so it won't come.`;
    case "ON_THE_CLOCK": return `Next: ${when}, but that's during a shift, so it won't come.`;
    case "CAP_FULL": return `Next: ${when}, but that day's ${MAX_PER_DAY} alerts are full, so it waits.`;
  }
}

/** Part B: the card's line. Plain words; never a "you missed it" line. */
export function describeCaffeineBuzz(buzz: CaffeineBuzz): string {
  const when = `${clockOf(buzz.at)} ${new Date(buzz.at).toLocaleDateString("en-GB", { weekday: "short" })}`;
  if (buzz.state === "ALERTS") return `Buzz: on, next at ${when} · reaches your phone at the next SYNC GARMIN.`;
  switch (buzz.reason) {
    case "KIND_OFF": return "Buzz: off (MORE → Work Schedule → KEY-MOMENT ALERTS).";
    case "QUIET_HOURS": return `Buzz: won't come, ${when} is in your quiet hours.`;
    case "CAP_FULL": return `Buzz: won't come at ${when}, the day's ${MAX_PER_DAY} alerts are full.`;
  }
}

/** REMIND-AT-001: the status line, ready for the screen. */
export async function reminderAlertLine(input: { dueAt: string; remindAt: string; title?: string; obligationId?: string }, now = new Date()): Promise<string> {
  const [alert, settings] = await Promise.all([reminderAlert(input, now), getKeyMomentAlerts()]);
  return describeReminderAlert(alert, settings);
}

/** The SYNC GARMIN link, carrying the plan to the Bridge. */
export function helperSyncUrl(plan?: BridgePlan): string {
  return `intent://sync${plan ? `?plan=${encodeURIComponent(JSON.stringify(plan))}` : ""}#Intent;scheme=beyond-bridge;package=app.beyond.healthbridge;end`;
}

/**
 * GRAYSON-PLAN-FRESH-001 (C7.2, Gavin 2026-11-24): phone alerts that stay current without a SYNC GARMIN. BEYOND
 * remembers what it last handed the Bridge, so it can tell when the plan on the phone is behind what's saved, and hand
 * the new one over on a tap he's already making (Chrome opens an app only from a tap).
 */
export const PLAN_SENT_KEY = "beyond.bridgePlan.sent.v1";
export const PLAN_SETTINGS_KEY = "beyond.bridgePlan.settings.v1";
/** The lived day the TODAY line was last tapped, so it shows at most once a lived day. Device state. */
export const PLAN_LINE_DAY_KEY = "beyond.bridgePlan.lineDay.v1";

/** FNV-1a, 32 bits, as hex: a fingerprint, not a secret. */
function fnv(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/**
 * L16e (review B1): the heads-up's protein figure moves with every weigh-in and protein log, so it isn't part of what
 * counts as a change; otherwise the "behind" line would come back almost daily. The figure the phone shows is the one
 * from the last hand-off.
 */
const PROTEIN_PART = / \d+ g protein to go\.$/;
const changeText = (m: Pick<BridgeMoment, "kind" | "text">) => (m.kind === "WINDOW_OPEN" ? m.text.replace(PROTEIN_PART, "") : m.text);

/**
 * GRAYSON-SHIFT-PLAN-001 (#980 review B2): the caffeine cutoff follows his usual sleep start, a 28-day mean of his Garmin
 * nights that drifts by minutes as nights come and go. Only a move past the hour counts as a change (his cutoff hours
 * moving it, or his sleep really shifting); the phone shows the time from the last hand-off, as with the protein figure.
 */
const HOUR = 60 * MIN;
const keyTime = (m: Pick<BridgeMoment, "at" | "kind">) => (m.kind === "CAFFEINE_CUTOFF" ? Math.floor(m.at / HOUR) * HOUR : m.at);
const keyText = (m: Pick<BridgeMoment, "kind" | "text">) => (m.kind === "CAFFEINE_CUTOFF" ? m.text.replace(/\d\d:\d\d/g, "") : changeText(m));

/** One moment's key: its time, then a fingerprint of its kind, title and text (the heads-up's protein figure left out). */
export function planMomentKey(m: Pick<BridgeMoment, "at" | "kind" | "title" | "text">): string {
  return `${keyTime(m)}|${fnv(`${m.kind}\u0000${m.title}\u0000${keyText(m)}`)}`;
}

/** The plan's fingerprint: its moments (time, kind, title, text) and the brief. The order of the moments doesn't count. */
export function planFingerprint(plan: Pick<BridgePlan, "brief" | "moments">): string {
  return fnv(`${plan.moments.map(planMomentKey).sort().join("\n")}\u0001${plan.brief}`);
}

/**
 * What BEYOND last handed the Bridge: the fingerprint and when (`{ hash, at }`), plus each moment's key and the brief's
 * fingerprint, so a moment that has since passed, or a new day coming into the four-week reach, isn't a change.
 */
export interface BridgePlanSent { hash: string; at: number; moments: string[]; brief: string; timer?: string }

/**
 * L16f: the lock screen timer's fingerprint: what it shows (fast or window, since, until), or "" for none. The planned
 * openings ahead and the marks list roll on by themselves, so they don't count. Kept apart from the plan's fingerprint:
 * a mark changes it every day, and that alone must never bring back "Phone alerts are behind your plan"
 * (see timerBehind).
 */
export function timerFingerprint(timer: BridgeTimer | undefined): string {
  return timer ? fnv(`${timer.state}|${timer.since}|${timer.until ?? ""}`) : "";
}

/** L16f: the phone's timer is behind this plan's (nothing sent yet counts as behind only when there's a timer). */
export function timerBehind(plan: BridgePlan, sent: BridgePlanSent | null): boolean {
  return (sent?.timer ?? "") !== timerFingerprint(plan.timer);
}

export function sentStateOf(plan: BridgePlan, at: number): BridgePlanSent {
  return { hash: planFingerprint(plan), at, moments: plan.moments.map(planMomentKey).sort(), brief: fnv(plan.brief), timer: timerFingerprint(plan.timer) };
}

export function readPlanSent(): BridgePlanSent | null {
  try {
    const v = JSON.parse(localStorage.getItem(PLAN_SENT_KEY) ?? "null") as Partial<BridgePlanSent> | null;
    if (!v || typeof v.hash !== "string" || typeof v.at !== "number" || !Number.isFinite(v.at)) return null;
    return {
      hash: v.hash, at: v.at, moments: Array.isArray(v.moments) ? v.moments.filter((k): k is string => typeof k === "string") : [], brief: typeof v.brief === "string" ? v.brief : "",
      ...(typeof v.timer === "string" ? { timer: v.timer } : {}),
    };
  } catch { return null; }
}

export function writePlanSent(plan: BridgePlan, at = Date.now()): void {
  try { localStorage.setItem(PLAN_SENT_KEY, JSON.stringify(sentStateOf(plan, at))); } catch { /* not remembered; the line may show again */ }
}

/**
 * Whether the phone's plan is behind this one. Only what both cover counts: moments after `now` and within the four
 * weeks the sent plan reached. With nothing sent yet the phone is behind.
 */
export function planBehind(plan: BridgePlan, sent: BridgePlanSent | null, now = Date.now()): boolean {
  if (!sent) return true;
  if (sent.hash === planFingerprint(plan)) return false;
  if (sent.brief !== fnv(plan.brief)) return true;
  const reach = sent.at + HORIZON_DAYS * 24 * 60 * MIN;
  // Both sides are filtered on the key's own time (a caffeine cutoff's is its hour), so the two match (#980 review F1).
  const inBoth = (k: string) => { const at = Number(k.slice(0, k.indexOf("|"))); return at > now && at <= reach; };
  const current = plan.moments.map(planMomentKey).filter(inBoth).sort();
  const before = sent.moments.filter(inBoth).sort();
  return current.length !== before.length || current.some((k, i) => k !== before[i]);
}

/** His two switches (KEY MOMENT ALERTS). Both default on. Carried by the backup. */
export interface BridgePlanSettings { updateOnSave: boolean; showBehind: boolean }
export const DEFAULT_BRIDGE_PLAN_SETTINGS: BridgePlanSettings = { updateOnSave: true, showBehind: true };

export function readBridgePlanSettings(): BridgePlanSettings {
  try {
    const v = JSON.parse(localStorage.getItem(PLAN_SETTINGS_KEY) ?? "null") as Partial<BridgePlanSettings> | null;
    if (!v || typeof v !== "object") return { ...DEFAULT_BRIDGE_PLAN_SETTINGS };
    return { updateOnSave: v.updateOnSave !== false, showBehind: v.showBehind !== false };
  } catch { return { ...DEFAULT_BRIDGE_PLAN_SETTINGS }; }
}

export function writeBridgePlanSettings(next: BridgePlanSettings): void {
  try { localStorage.setItem(PLAN_SETTINGS_KEY, JSON.stringify({ updateOnSave: next.updateOnSave, showBehind: next.showBehind })); } catch { /* not remembered */ }
}

/** The lived day (16:30 to 16:30) `at` belongs to, as YYYY-MM-DD of its start: 06:10 belongs to the night before. */
export function planLivedDay(at: Date): string {
  const s = mostRecentBoundaryAtOrBefore(at);
  return `${s.getFullYear()}-${String(s.getMonth() + 1).padStart(2, "0")}-${String(s.getDate()).padStart(2, "0")}`;
}

export function markPlanLineTapped(now = new Date()): void {
  try { localStorage.setItem(PLAN_LINE_DAY_KEY, planLivedDay(now)); } catch { /* not remembered */ }
}
export function readPlanLineDay(): string | null {
  try { return localStorage.getItem(PLAN_LINE_DAY_KEY); } catch { return null; }
}

/**
 * The "Phone alerts are behind your plan" line on TODAY is due: Android only, when he hasn't turned it off, the plan
 * changed since the last hand-off, he isn't inside a shift, and he hasn't already used it this lived day. Pure.
 */
export function phoneAlertsBehindDue(input: {
  android: boolean; on: boolean; behind: boolean; onShift: boolean; lineDay: string | null; now: Date;
}): boolean {
  return input.android && input.on && input.behind && !input.onShift && input.lineDay !== planLivedDay(input.now);
}

/** Whether `now` falls inside a shift of the saved rotation (the same "quiet on the clock" the alerts use). */
export async function onShiftNow(now = new Date()): Promise<boolean> {
  const pattern = await getSchedulePattern();
  const start = mostRecentBoundaryAtOrBefore(now);
  const prior = new Date(start.getFullYear(), start.getMonth(), start.getDate() - 1, start.getHours(), start.getMinutes());
  return [start, prior].some((d) => { const s = livedDayShiftWindow(d, pattern); return !!s && now.getTime() > s.start.getTime() && now.getTime() < s.end.getTime(); });
}

/**
 * The update link: the plan host on the Bridge's scheme. A Bridge too old to have the plan screen won't resolve it, so
 * Chrome goes to `fallback` instead (BEYOND's KEY MOMENT ALERTS, saying to update the Bridge).
 */
export function helperPlanUrl(plan: BridgePlan, fallback?: string): string {
  const back = fallback ? `S.browser_fallback_url=${encodeURIComponent(fallback)};` : "";
  return `intent://plan?plan=${encodeURIComponent(JSON.stringify(plan))}#Intent;scheme=beyond-bridge;package=app.beyond.healthbridge;${back}end`;
}
