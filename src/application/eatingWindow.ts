import { db } from "../persistence/db";
import { DEFAULT_SCHEDULE_PATTERN, formatLocalDate } from "../engine/scheduledContext";
import { mostRecentBoundaryAtOrBefore } from "../engine/dayRollover";
import { EATING_HOURS_MAX, EATING_HOURS_MIN, eatingWindowSettingsSchema, parseDayAdjusted, parseEatingWindowSettings } from "../persistence/eatingWindowValidation";
import type { DomainEvent, EatingWindowDayAdjustedPayload, EatingWindowDayKind, EatingWindowMarkVoidedPayload, EatingWindowMarkedPayload, EatingWindowSettings } from "../domain/common/types";
import {
  WINDOW_KINDS, WINDOW_KIND_LABEL, currentPause, endPauses, hoursFor, isAllowedItem, isPausedOn, liftWindow, opensFor, pauseLine, sleepClash,
  sleepClashLine, toLivedMinutes, overlapsSleep, withPause, withPauseRange, type PauseSpan, type SleepBlock, type WindowKind,
} from "../domain/body/eatingPlan";
import { timeInLivedDay } from "../domain/body/drinks";
import { DAY_WRITE_TABLES, writeAtomically } from "./atomicWrite";
import { ensureActiveDay, logEvent, newId, placeInDay } from "./commands";
import { getLiftWorkoutTime, getSleepBlocks } from "./eatingPlanQueries";
import { getMealEntries } from "./nutritionQueries";
import { logWindow } from "./logTimes";
import { getFoodDiary } from "./foodDiaryQueries";
import { getActiveDay } from "./queries";
import { getTodayPicture } from "./todayPicture";

export { EATING_HOURS_MAX, EATING_HOURS_MIN };

/**
 * GRAYSON C4.8a · Eating Window foundation (design GRAYSON-BEHAVIOR-FASTING-DESIGN-001, #601; build approved by Gavin
 * 2026-11-23: "Approve C4.8a"). A neutral, shift-aware time-restricted-eating programme: off until he turns it on,
 * one planned opening time per kind of lived day, and a window length he picks. He marks when he stops and starts
 * eating; nothing is inferred from meals in this slice. Completing a fast is never "success", there is no ladder of
 * levels, and the context lines are labelled as typical, never measured in him. It reads no targets and changes no
 * advice, targets or Engine input.
 */

/** The presets, named by fasting:eating hours. The duration is the name; none is a level above another. */
export const EATING_PRESETS: readonly { label: string; eatingHours: number }[] = [
  { label: "12:12", eatingHours: 12 }, { label: "14:10", eatingHours: 10 }, { label: "16:8", eatingHours: 8 }, { label: "18:6", eatingHours: 6 },
];
export const DEFAULT_EATING_HOURS = 10; // 14:10, the design's suggested first trial
export const DEFAULT_OPENS_AT: Record<EatingWindowDayKind, string> = { WORK: "14:00", RECOVERY: "14:00", OFF: "10:00" };
export const presetLabel = (eatingHours: number) => `${24 - eatingHours}:${eatingHours}`;

/** The safety check (design §5.8). Any "yes" routes to a clinician before an active plan; answers are never stored. */
export const SAFETY_QUESTIONS: readonly string[] = [
  "Do you have diabetes, or take medicine that lowers blood sugar?",
  "Do you take a medicine that has to be taken with food?",
  "Have you ever had an eating disorder or disordered eating?",
  "Have you had fainting spells or low blood sugar?",
];

/** Typical transitions by elapsed fasting time (design §5.6). Always labelled; never "unlocked" or a level. */
export const TYPICAL_LABEL = "Typical, not measured in you.";
export function typicalContext(elapsedMinutes: number): string {
  const h = elapsedMinutes / 60;
  if (h < 4) return "Digestion and absorption may still be active; meal size and makeup matter.";
  if (h < 12) return "You're generally moving toward a post-absorptive period. Exact timing varies.";
  if (h < 18) return "Use of stored energy and fat burning may be increasing. This is not a measurement.";
  return "This is a longer daily fast. BEYOND can't tell ketosis or extra benefit from time alone.";
}

export interface EatingMark { id: string; dayId: string | undefined; boundary: "CLOSED" | "OPENED"; at: string; seq?: number | undefined }
export type EatingWindowState =
  | { kind: "SKIPPED"; skipId: string }
  | { kind: "PAUSED"; line: string }
  | { kind: "FASTING"; since: string; elapsedMinutes: number; opensAt: string | null; context: string; markId: string }
  | { kind: "OPEN"; since: string; leftMinutes: number; closesAt: string; markId: string }
  | { kind: "PLANNED"; opensAt: string; closesAt: string };

const clock = (d: Date) => d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** Pure. The planned opening on a lived day: "HH:MM" at or after its 16:30 start falls on its first date, else its second. */
export function plannedOpening(livedStart: Date, hhmm: string): Date {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  const first = new Date(livedStart.getFullYear(), livedStart.getMonth(), livedStart.getDate(), h, m);
  return first.getTime() >= livedStart.getTime() ? first : new Date(livedStart.getFullYear(), livedStart.getMonth(), livedStart.getDate() + 1, h, m);
}

/** Pure. Which planned window a day kind gets. */
export const dayKindFor = (state: string | null | undefined): EatingWindowDayKind | null =>
  state === "WORK_RUN" ? "WORK" : state === "RECOVERY" ? "RECOVERY" : state === "FREE" || state === "FLIP" ? "OFF" : null;
/** L16d: the window's own kinds, where a flip day is its own (its time falls back to the day off's until he sets one). */
export const windowKindFor = (state: string | null | undefined): WindowKind | null =>
  state === "FLIP" ? "FLIP" : dayKindFor(state);

/**
 * Pure. The card's state from his settings, today's kind, his own marks (newest wins, voids applied) and a skip.
 * Without a mark yet it shows the plan; after CLOSED it's a fast in progress; after OPENED the window is open.
 */
export function deriveEatingWindow(input: {
  now: Date; settings: EatingWindowSettings; kind: WindowKind | null; dayStartedAt: string;
  marks: readonly EatingMark[]; skipId: string | null;
  /** L16d: today's window when it isn't the plan's (MOVE TODAY or a lift day). */
  plan?: { open: Date; hours: number } | undefined;
  /** L16d: today is paused (the line says until when). */
  paused?: string | null | undefined;
}): EatingWindowState | null {
  const { now, settings } = input;
  if (!settings.enabled || !input.kind) return null;
  if (input.paused) return { kind: "PAUSED", line: input.paused };
  if (input.skipId) return { kind: "SKIPPED", skipId: input.skipId };
  const livedStart = mostRecentBoundaryAtOrBefore(new Date(input.dayStartedAt));
  const opening = input.plan?.open ?? plannedOpening(livedStart, opensFor(settings, input.kind));
  const hours = (input.plan?.hours ?? hoursFor(settings, input.kind)) * 60 * 60_000;
  // Newest wins; two marks in the same instant fall back to record order.
  const last = [...input.marks].sort((a, b) => a.at.localeCompare(b.at) || (a.seq ?? 0) - (b.seq ?? 0)).at(-1);
  if (last?.boundary === "CLOSED") {
    const elapsed = Math.max(0, Math.round((now.getTime() - Date.parse(last.at)) / 60_000));
    const next = opening.getTime() > Date.parse(last.at) ? opening : null;
    return { kind: "FASTING", since: last.at, elapsedMinutes: elapsed, opensAt: next ? clock(next) : null, context: typicalContext(elapsed), markId: last.id };
  }
  if (last?.boundary === "OPENED" && now.getTime() - Date.parse(last.at) < 24 * 3_600_000) {
    const closes = new Date(Date.parse(last.at) + hours);
    return { kind: "OPEN", since: last.at, leftMinutes: Math.max(0, Math.round((closes.getTime() - now.getTime()) / 60_000)), closesAt: clock(closes), markId: last.id };
  }
  return { kind: "PLANNED", opensAt: clock(opening), closesAt: clock(new Date(opening.getTime() + hours)) };
}

/** Pure. His marks and today's skip from the raw events, with voids applied. */
export function readMarks(events: readonly DomainEvent[], dayId: string | null): { marks: EatingMark[]; skipId: string | null } {
  const voided = voidedIds(events);
  const marks = events.filter((e) => e.type === "EATING_WINDOW_MARKED" && !voided.has(e.id))
    .map((e) => ({ id: e.id, dayId: e.beyondDayId, boundary: (e.payload as EatingWindowMarkedPayload).boundary, at: e.occurredAt, seq: e.seq }));
  const skip = dayId ? events.filter((e) => e.type === "EATING_WINDOW_DAY_SKIPPED" && e.beyondDayId === dayId && !voided.has(e.id)).at(-1) : undefined;
  return { marks, skipId: skip?.id ?? null };
}
const voidedIds = (events: readonly DomainEvent[]) =>
  new Set(events.filter((e) => e.type === "EATING_WINDOW_MARK_VOIDED").map((e) => (e.payload as EatingWindowMarkVoidedPayload).voidsEventId));

/** L16d: one lived day's adjustments, merged in record order (later fields win). Unreadable ones are ignored. */
export interface DayAdjustment { opensAt?: string; eatingHours?: number; liftOff?: boolean; ids: string[] }
export function readDayAdjustment(events: readonly DomainEvent[], dayId: string): DayAdjustment | null {
  const voided = voidedIds(events);
  const own = events.filter((e) => e.type === "EATING_WINDOW_DAY_ADJUSTED" && e.beyondDayId === dayId && !voided.has(e.id))
    .sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0) || a.recordedAt.localeCompare(b.recordedAt));
  const out: DayAdjustment = { ids: [] };
  for (const e of own) {
    const p = parseDayAdjusted(e.payload);
    if (!p) continue;
    out.ids.push(e.id);
    if (p.opensAt !== undefined) { out.opensAt = p.opensAt; if (p.eatingHours !== undefined) out.eatingHours = p.eatingHours; else delete out.eatingHours; }
    if (p.liftOff !== undefined) out.liftOff = p.liftOff;
  }
  return out.ids.length ? out : null;
}

/** L16d: where today's window comes from. */
export interface DayPlan {
  open: Date; hours: number; source: "PLAN" | "MOVED" | "LIFT";
  /** The card's lift-day line, when the rule is on and today has a lift (or can't be placed). */
  liftLine: string | null;
  /** True when the rule is on and placed today's window (so "Not today" can turn it off). */
  liftApplied: boolean;
}

/**
 * Pure. Today's window: MOVE TODAY wins; otherwise a lift day (rule on, not turned off today) opens around the workout
 * unless that would open or close inside his planned sleep; otherwise the plan for this kind of day.
 */
export function planForDay(input: {
  livedStart: Date; settings: EatingWindowSettings; kind: WindowKind; adjustment: DayAdjustment | null;
  lift: { at: Date; name: string } | null; sleep: SleepBlock | null;
}): DayPlan {
  const { livedStart, settings, kind, adjustment } = input;
  const hours = hoursFor(settings, kind);
  const plan: DayPlan = { open: plannedOpening(livedStart, opensFor(settings, kind)), hours, source: "PLAN", liftLine: null, liftApplied: false };
  if (adjustment?.opensAt) return { ...plan, open: plannedOpening(livedStart, adjustment.opensAt), hours: adjustment.eatingHours ?? hours, source: "MOVED" };
  if (!settings.liftDay?.on || !input.lift) return plan;
  if (adjustment?.liftOff) return { ...plan, liftLine: "Lift day rule off for today." };
  const w = liftWindow(settings.liftDay, input.lift.at, hours)!;
  const minute = (d: Date) => Math.round((d.getTime() - livedStart.getTime()) / 60_000);
  if (input.sleep && overlapsSleep(minute(w.open), minute(w.close), input.sleep)) {
    return { ...plan, liftLine: `Lift day: a window from ${clock(w.open)} would run over your planned sleep, so today keeps the plan.` };
  }
  return { open: w.open, hours: (w.close.getTime() - w.open.getTime()) / 3_600_000, source: "LIFT", liftLine: `Lift day: opens ${clock(w.open)}.`, liftApplied: true };
}

// ---- Settings (configuration on the "current" schedule row; no DomainEvent, like the caffeine cut-off) ----

export async function getEatingWindowSettings(): Promise<EatingWindowSettings | null> {
  return parseEatingWindowSettings((await db.schedulePatterns.get("current"))?.eatingWindowSettings);
}

/** L16d: each kind whose window would open or close inside his planned sleep, with the nearest opening that fits. */
export function sleepClashes(settings: Pick<EatingWindowSettings, "opensAt" | "eatingHours" | "hoursByKind">, blocks: Record<WindowKind, SleepBlock | null>):
  { kind: WindowKind; line: string; fit: string | null }[] {
  return WINDOW_KINDS.flatMap((kind) => {
    const c = sleepClash(opensFor(settings, kind), hoursFor(settings, kind), blocks[kind]);
    return c ? [{ kind, line: sleepClashLine(kind, c), fit: c.fit }] : [];
  });
}

/**
 * Saves his settings. Turning it on needs a completed safety check (`safetyCheckedAt`). Never touches the schedule.
 * L16d: while it's on, a plan whose window opens or closes inside his planned sleep is refused with the fix
 * (SLEEP_CLASH). Turning it off never checks, so he can always switch it off.
 */
export async function saveEatingWindowSettings(next: Omit<EatingWindowSettings, "setAt">, now = new Date()): Promise<EatingWindowSettings> {
  const settings = eatingWindowSettingsSchema.parse({ ...next, setAt: now.toISOString() }) as EatingWindowSettings;
  if (settings.enabled) {
    const clashes = sleepClashes(settings, await getSleepBlocks(now));
    if (clashes.length) throw new Error(`SLEEP_CLASH: ${clashes.map((c) => c.line).join(" ")}`);
  }
  return writeSettings(settings);
}
async function writeSettings(settings: EatingWindowSettings): Promise<EatingWindowSettings> {
  return db.transaction("rw", db.schedulePatterns, async () => {
    const existing = await db.schedulePatterns.get("current");
    // Pauses are written only by PAUSE and RESUME: a save that doesn't name them keeps the stored ones as they are now.
    const stored = parseEatingWindowSettings(existing?.eatingWindowSettings)?.pauses;
    const out = "pauses" in settings || !stored ? settings : { ...settings, pauses: stored };
    await db.schedulePatterns.put({ ...(existing ?? DEFAULT_SCHEDULE_PATTERN), eatingWindowSettings: out });
    return out;
  });
}

// ---- L16d: pause and resume (the plan is kept exactly) ----

/** The lived day's date (the local date its 16:30 start falls on). */
export const livedDateOf = (now: Date): string => formatLocalDate(mostRecentBoundaryAtOrBefore(now));

/** Undo of a pause or resume: the pause spans as they were. */
export interface PauseUndo { before: PauseSpan[] | undefined; after: PauseSpan[] }
async function setPauses(make: (pauses: PauseSpan[] | undefined) => PauseSpan[]): Promise<PauseUndo> {
  return db.transaction("rw", db.schedulePatterns, async () => {
    const row = await db.schedulePatterns.get("current");
    const settings = parseEatingWindowSettings(row?.eatingWindowSettings);
    if (!settings) throw new Error("EATING_WINDOW_NOT_SET_UP: set up the eating window first.");
    const after = make(settings.pauses);
    const next: EatingWindowSettings = { ...settings, pauses: after };
    await db.schedulePatterns.put({ ...(row ?? DEFAULT_SCHEDULE_PATTERN), eatingWindowSettings: next });
    return { before: settings.pauses, after };
  });
}
/** PAUSE for today (1), 1 to 14 days, or until he resumes (null). No timer, no window alerts, not in the review. */
export const pauseEatingWindow = (days: number | null, now = new Date()): Promise<PauseUndo> =>
  setPauses((p) => withPause(p, livedDateOf(now), days, now.toISOString()));
/** RESUME: from today the plan is back exactly as it was. */
export const resumeEatingWindow = (now = new Date()): Promise<PauseUndo> => setPauses((p) => endPauses(p, livedDateOf(now)));
/** A set span (a rough week's days, on his yes). */
export const pauseEatingWindowDays = (from: string, until: string, now = new Date()): Promise<PauseUndo> =>
  setPauses((p) => withPauseRange(p, from, until, now.toISOString()));
/** UNDO of PAUSE or RESUME; false when the pauses changed since. */
export async function undoPauseChange(undo: PauseUndo): Promise<boolean> {
  return db.transaction("rw", db.schedulePatterns, async () => {
    const row = await db.schedulePatterns.get("current");
    const settings = parseEatingWindowSettings(row?.eatingWindowSettings);
    if (!settings || JSON.stringify(settings.pauses ?? []) !== JSON.stringify(undo.after)) return false;
    const { pauses: _drop, ...rest } = settings;
    await db.schedulePatterns.put({ ...(row ?? DEFAULT_SCHEDULE_PATTERN), eatingWindowSettings: undo.before ? { ...rest, pauses: undo.before } : rest });
    return true;
  });
}

// ---- His marks (day-scoped events on the active lived day) ----

/**
 * CLOSED: he's stopped eating (a fast starts). OPENED: he's started eating. Returns the event id for UNDO.
 * C4.8b: `at` places the mark at a logged meal's time (his tap on "END FAST AT 02:10" or "FAST FROM 21:40"), inside
 * today's lived day and never ahead of now.
 */
export async function markEatingWindow(boundary: "CLOSED" | "OPENED", at?: string, now: Date = new Date()): Promise<string> {
  const day = await ensureActiveDay();
  let occurredAt: string | undefined;
  if (at !== undefined) {
    occurredAt = await placeInDay(day.id, at);
    if (Date.parse(occurredAt) > now.getTime()) throw new Error("EATING_MARK_AHEAD: a fast can't start or end later than now.");
  }
  const commandId = newId();
  const payload: EatingWindowMarkedPayload = { commandId, boundary };
  return logEvent(day.id, "EATING_WINDOW_MARKED", payload, "USER", commandId, undefined, occurredAt);
}

/** L16d · a past (or today's) lived day's fast start or end, as he sets it. */
export interface PastMarkUndo { dayId: string; addedId: string; replaced: { boundary: "CLOSED" | "OPENED"; at: string } | null; voidId: string | null }

/**
 * L16d (idea 7): add or fix a fast start (CLOSED) or end (OPENED) on any recorded lived day, at "HH:MM" placed in that
 * lived day and never ahead of now. Fixing voids the mark it replaces in the same write, so UNDO puts the day back.
 */
export async function setDayMark(dayId: string, boundary: "CLOSED" | "OPENED", hhmm: string, replaces: string | null, now: Date = new Date()): Promise<PastMarkUndo> {
  const day = await db.beyondDays.get(dayId);
  if (!day) throw new Error("DAY_NOT_FOUND: that day has no record.");
  const at = timeInLivedDay(formatLocalDate(mostRecentBoundaryAtOrBefore(new Date(day.startedAt))), hhmm);
  if (!at) throw new Error("EATING_MARK_TIME: use a time like 20:30.");
  const occurredAt = await placeInDay(dayId, at.toISOString());
  if (Date.parse(occurredAt) > now.getTime()) throw new Error("EATING_MARK_AHEAD: a fast can't start or end later than now.");
  return writeAtomically(DAY_WRITE_TABLES, async () => {
    let replaced: PastMarkUndo["replaced"] = null, voidId: string | null = null;
    if (replaces) {
      const old = await db.events.get(replaces);
      if (!old || old.type !== "EATING_WINDOW_MARKED" || old.beyondDayId !== dayId) throw new Error("EATING_WINDOW_NOT_FOUND");
      const events = await db.events.where("type").equals("EATING_WINDOW_MARK_VOIDED").toArray();
      if (voidedIds(events).has(replaces)) throw new Error("EATING_WINDOW_NOT_FOUND: that time was already changed.");
      replaced = { boundary: (old.payload as EatingWindowMarkedPayload).boundary, at: old.occurredAt };
      const vc = newId();
      voidId = await logEvent(dayId, "EATING_WINDOW_MARK_VOIDED", { commandId: vc, voidsEventId: replaces } satisfies EatingWindowMarkVoidedPayload, "USER", vc, replaces);
    }
    const commandId = newId();
    const addedId = await logEvent(dayId, "EATING_WINDOW_MARKED", { commandId, boundary } satisfies EatingWindowMarkedPayload, "USER", commandId, undefined, occurredAt);
    return { dayId, addedId, replaced, voidId };
  });
}
/** UNDO of setDayMark: the new time is voided and a replaced one is put back at its own time. */
export async function undoDayMark(undo: PastMarkUndo): Promise<void> {
  await writeAtomically(DAY_WRITE_TABLES, async () => {
    const vc = newId();
    await logEvent(undo.dayId, "EATING_WINDOW_MARK_VOIDED", { commandId: vc, voidsEventId: undo.addedId } satisfies EatingWindowMarkVoidedPayload, "USER", vc, undo.addedId);
    if (undo.replaced) {
      const commandId = newId();
      await logEvent(undo.dayId, "EATING_WINDOW_MARKED", { commandId, boundary: undo.replaced.boundary } satisfies EatingWindowMarkedPayload, "USER", commandId, undefined, undo.replaced.at);
    }
  });
}

/**
 * L16f: his eating window marks (not voided, unless asked) from `since` on, as times in ms with their boundary. Health
 * Bridge gets them with the plan, so a lock screen tap BEYOND already has (or had, and he undid) is dropped from the
 * phone's own list.
 */
export async function getRecentMarks(since: Date, options: { includeVoided?: boolean } = {}): Promise<{ boundary: "CLOSED" | "OPENED"; at: number }[]> {
  const events = await db.events.where("type").anyOf(["EATING_WINDOW_MARKED", "EATING_WINDOW_MARK_VOIDED"]).toArray();
  // #827 review B1: the phone also needs the marks he undid, or it would keep showing an undone tap.
  const marks = options.includeVoided
    ? events.filter((e) => e.type === "EATING_WINDOW_MARKED").map((e) => ({ boundary: (e.payload as EatingWindowMarkedPayload).boundary, at: e.occurredAt }))
    : readMarks(events, null).marks;
  return marks.map((m) => ({ boundary: m.boundary, at: Date.parse(m.at) })).filter((m) => m.at >= since.getTime());
}

/** L16d: one lived day's fast starts and ends, oldest first (for the day picker). */
export async function getDayMarks(dayId: string): Promise<EatingMark[]> {
  const events = await db.events.where("type").anyOf(["EATING_WINDOW_MARKED", "EATING_WINDOW_MARK_VOIDED"]).toArray();
  return readMarks(events, dayId).marks.filter((m) => m.dayId === dayId).sort((a, b) => a.at.localeCompare(b.at) || (a.seq ?? 0) - (b.seq ?? 0));
}

export async function skipEatingWindowToday(): Promise<string> {
  const day = await ensureActiveDay();
  const commandId = newId();
  return logEvent(day.id, "EATING_WINDOW_DAY_SKIPPED", { commandId }, "USER", commandId);
}

/**
 * L16d · MOVE TODAY: only today's window opens at `opensAt` (the plan isn't touched). Refused inside his planned sleep
 * for today's kind (SLEEP_CLASH, with the time that fits). Returns the event id for UNDO.
 */
export async function moveToday(opensAt: string, now: Date = new Date()): Promise<string> {
  const view = await getEatingWindowView(now);
  if (!view) throw new Error("EATING_WINDOW_OFF: the eating window isn't on today.");
  if (view.state.kind === "PAUSED") throw new Error("EATING_WINDOW_PAUSED: the eating window is paused today.");
  // A lift day's length, or the length an earlier move today carried, stays with the new opening.
  const carried = view.plan.source === "LIFT" || (view.plan.source === "MOVED" && view.plan.hours !== hoursFor(view.settings, view.kind));
  const hours = carried ? Math.min(EATING_HOURS_MAX, Math.max(EATING_HOURS_MIN, Math.round(view.plan.hours))) : undefined;
  const blocks = await getSleepBlocks(now);
  const clash = sleepClash(opensAt, hours ?? hoursFor(view.settings, view.kind), blocks[view.kind]);
  if (clash) throw new Error(`SLEEP_CLASH: ${sleepClashLine(view.kind, clash)}`);
  return adjustToday({ opensAt, ...(hours !== undefined ? { eatingHours: hours } : {}) });
}
/**
 * L16e · WIDEN TODAY (+1 h or +2 h): today only, through the same one-day adjustment MOVE TODAY writes. Before the
 * window opens it opens earlier by `extra` hours (never earlier than now) and runs `extra` hours longer; once open (or
 * once the planned opening has passed) only its length grows. Never narrows. Null when it can't: past 16 hours.
 * Pure.
 */
export function widenChange(input: { open: Date; hours: number; extra: 1 | 2; now: Date; opened: boolean }): { opensAt: string; eatingHours: number } | null {
  const eatingHours = Math.round(input.hours) + input.extra;
  if (eatingHours > EATING_HOURS_MAX) return null;
  const before = !input.opened && input.now.getTime() < input.open.getTime();
  const open = before ? new Date(Math.max(input.open.getTime() - input.extra * 3_600_000, input.now.getTime())) : input.open;
  return { opensAt: clock(open), eatingHours };
}
/** L16e: WIDEN TODAY. Refused inside his planned sleep (SLEEP_CLASH) or past 16 hours. Returns the event id for UNDO. */
export async function widenToday(extra: 1 | 2, now: Date = new Date()): Promise<string> {
  const view = await getEatingWindowView(now);
  if (!view) throw new Error("EATING_WINDOW_OFF: the eating window isn't on today.");
  if (view.state.kind === "PAUSED" || view.state.kind === "SKIPPED") throw new Error("EATING_WINDOW_OFF: there's no window today to widen.");
  const change = widenChange({ open: new Date(view.plan.opensAtIso), hours: view.plan.hours, extra, now, opened: view.state.kind === "OPEN" });
  if (!change) throw new Error(`WIDEN_TOO_LONG: a window can be at most ${EATING_HOURS_MAX} hours.`);
  const clash = sleepClash(change.opensAt, change.eatingHours, (await getSleepBlocks(now))[view.kind]);
  if (clash) throw new Error(`SLEEP_CLASH: ${sleepClashLine(view.kind, clash)}`);
  return adjustToday(change);
}
/** L16d: the lift-day rule off for today only. */
export const liftOffToday = (): Promise<string> => adjustToday({ liftOff: true });
async function adjustToday(change: Omit<EatingWindowDayAdjustedPayload, "commandId">): Promise<string> {
  const day = await ensureActiveDay();
  const commandId = newId();
  const payload: EatingWindowDayAdjustedPayload = { commandId, ...change };
  if (!parseDayAdjusted(payload)) throw new Error("EATING_ADJUST_INVALID: that change can't be saved.");
  return logEvent(day.id, "EATING_WINDOW_DAY_ADJUSTED", payload, "USER", commandId);
}
/** Undo of SAVE AS MY PLAN: the plan as it was, and as the save left it. */
export interface PlanUndo { before: EatingWindowSettings; after: EatingWindowSettings }
/** L16d · SAVE AS MY PLAN: today's moved opening becomes the plan for this kind of day. */
export async function saveMoveAsPlan(kind: WindowKind, opensAt: string, now: Date = new Date()): Promise<PlanUndo> {
  const settings = await getEatingWindowSettings();
  if (!settings) throw new Error("EATING_WINDOW_NOT_SET_UP: set up the eating window first.");
  const { setAt: _setAt, pauses: _pauses, ...rest } = settings;
  const after = await saveEatingWindowSettings({ ...rest, opensAt: { ...rest.opensAt, [kind]: opensAt } }, now);
  return { before: settings, after };
}
/** UNDO of SAVE AS MY PLAN; false (nothing changed) when the plan changed again since. Pauses are left as they are. */
export async function undoPlanChange(undo: PlanUndo): Promise<boolean> {
  return db.transaction("rw", db.schedulePatterns, async () => {
    const row = await db.schedulePatterns.get("current");
    const current = parseEatingWindowSettings(row?.eatingWindowSettings);
    const plain = (x: EatingWindowSettings) => { const { pauses: _p, ...r } = x; return JSON.stringify(r); };
    if (!current || plain(current) !== plain(undo.after)) return false;
    const { pauses: _old, ...before } = undo.before;
    await db.schedulePatterns.put({ ...(row ?? DEFAULT_SCHEDULE_PATTERN), eatingWindowSettings: { ...before, ...(current.pauses ? { pauses: current.pauses } : {}) } });
    return true;
  });
}

/** UNDO of a mark, a skip or a one-day adjustment: an additive void; the original stays in history. */
export async function voidEatingWindowEvent(eventId: string): Promise<void> {
  const original = await db.events.get(eventId);
  if (!original?.beyondDayId || (original.type !== "EATING_WINDOW_MARKED" && original.type !== "EATING_WINDOW_DAY_SKIPPED" && original.type !== "EATING_WINDOW_DAY_ADJUSTED")) throw new Error("EATING_WINDOW_NOT_FOUND");
  const commandId = newId();
  const payload: EatingWindowMarkVoidedPayload = { commandId, voidsEventId: eventId };
  await logEvent(original.beyondDayId, "EATING_WINDOW_MARK_VOIDED", payload, "USER", commandId, eventId);
}

/**
 * GRAYSON C4.8b (Gavin, 2026-11-23: "7 + 8 as C4.8b"): the window reacts to what he logs, as an offer only.
 * - FASTING and a meal is logged after the fast began: "END FAST AT <meal time>?".
 * - OPEN with an hour or less left (or past), or no marks today and the planned window is over: "FAST FROM <last
 *   meal>?", from the last meal logged in the window.
 * A meal never moves a boundary by itself (design §5.4: a meal may suggest, never prove). He can dismiss an offer.
 */
export type MealPrompt = { kind: "END_AT" | "START_FROM"; at: string; name: string; mealId: string };
export const LAST_MEAL_OFFER_MINUTES = 60;
export interface LoggedMeal { at: string; name: string; rootEventId: string }

/** Pure. The one offer, if any. `plannedClose` is the planned end of today's window (for the PLANNED case). */
export function deriveMealPrompt(state: EatingWindowState, meals: readonly LoggedMeal[], now: Date, plannedClose: Date | null, dismissed: ReadonlySet<string>,
  placeable?: { start: Date; end: Date }): MealPrompt | null {
  const t = (m: LoggedMeal) => Date.parse(m.at);
  // Only a time the mark can take: not ahead of now and, when given, inside today's lived day (where marks are placed),
  // so the card never offers a boundary its button would be refused.
  const fits = (m: LoggedMeal) => t(m) <= now.getTime() && (!placeable || (t(m) >= placeable.start.getTime() && t(m) < placeable.end.getTime()));
  const sorted = [...meals].filter(fits).sort((a, b) => t(a) - t(b));
  const offer = (kind: MealPrompt["kind"], m: LoggedMeal | undefined): MealPrompt | null =>
    m && !dismissed.has(`${kind}:${m.rootEventId}`) ? { kind, at: m.at, name: m.name, mealId: m.rootEventId } : null;
  if (state.kind === "FASTING") return offer("END_AT", sorted.find((m) => t(m) > Date.parse(state.since)));
  if (state.kind === "OPEN" && state.leftMinutes <= LAST_MEAL_OFFER_MINUTES) return offer("START_FROM", sorted.filter((m) => t(m) >= Date.parse(state.since)).at(-1));
  if (state.kind === "PLANNED" && plannedClose && now.getTime() >= plannedClose.getTime()) return offer("START_FROM", sorted.at(-1));
  return null;
}

/** C4.8b · 8: protein against the window, as plain facts. Null without a target. */
export interface WindowFuel { proteinG: number; targetG: number; leftG: number }
export const windowFuelLine = (fuel: WindowFuel, state: EatingWindowState): string | null =>
  state.kind !== "OPEN" ? null
    : fuel.leftG <= 0 ? `Protein ${fuel.proteinG} / ${fuel.targetG} g. Target met.`
    : `Protein ${fuel.proteinG} / ${fuel.targetG} g · ${fuel.leftG} g left${state.leftMinutes > 0 ? ` with ${Math.floor(state.leftMinutes / 60)}:${String(state.leftMinutes % 60).padStart(2, "0")} of window` : " and the planned window is up"}.`;

/** Read only. What TODAY's card shows, or null when it's off, not set up, or today's kind is unknown. */
export async function getEatingWindowView(now: Date = new Date(), dismissed: ReadonlySet<string> = new Set()): Promise<EatingWindowView | null> {
  const settings = await getEatingWindowSettings();
  if (!settings?.enabled) return null;
  const day = await getActiveDay();
  if (!day) return null;
  const [picture, events] = await Promise.all([
    getTodayPicture(now).catch(() => null),
    db.events.where("type").anyOf(["EATING_WINDOW_MARKED", "EATING_WINDOW_DAY_SKIPPED", "EATING_WINDOW_MARK_VOIDED", "EATING_WINDOW_DAY_ADJUSTED"]).toArray(),
  ]);
  const { marks, skipId } = readMarks(events, day.id);
  const kind = windowKindFor(picture?.now?.state);
  if (!kind) return null;
  const livedStart = mostRecentBoundaryAtOrBefore(new Date(day.startedAt));
  const date = formatLocalDate(livedStart);
  const pause = isPausedOn(settings.pauses, date) ? currentPause(settings.pauses, date) : null;
  const adjustment = readDayAdjustment(events, day.id);
  // The lift-day rule reads TRAIN's plan and his sleep only while it's on.
  const [lift, blocks] = settings.liftDay?.on && !adjustment?.opensAt
    ? await Promise.all([getLiftWorkoutTime(now, livedStart).catch(() => null), getSleepBlocks(now)])
    : [null, null];
  const plan = planForDay({ livedStart, settings, kind, adjustment, lift: lift?.at ? lift : null, sleep: blocks?.[kind] ?? null });
  const state = deriveEatingWindow({ now, settings, kind, dayStartedAt: day.startedAt, marks, skipId, plan, paused: pause ? pauseLine(pause, date) : null });
  if (!state) return null;
  // The fast may have begun on yesterday's day, so its meals are read from that day too.
  const mealDays = new Set([day.id]);
  if (state.kind === "FASTING") { const from = marks.find((m) => m.id === state.markId)?.dayId; if (from) mealDays.add(from); }
  const [meals, diary] = await Promise.all([
    Promise.all([...mealDays].map((id) => getMealEntries(id).catch(() => []))).then((all) => all.flat()),
    getFoodDiary(day.id).catch(() => null),
  ]);
  const plannedClose = new Date(plan.open.getTime() + plan.hours * 3_600_000);
  // L16d (idea 9): what he allows never offers END FAST, and never counts as a last meal.
  const counted = meals.filter((m) => !isAllowedItem(m.name, settings.breaksFast));
  const prompt = deriveMealPrompt(state, counted.map((m) => ({ at: m.at, name: m.name, rootEventId: m.rootEventId })), now, plannedClose, dismissed,
    logWindow(day.startedAt, day.createdAt));
  const target = diary?.proteinTargetG;
  const fuel = diary && target !== undefined
    ? { proteinG: Math.round(diary.proteinG), targetG: Math.round(target), leftG: Math.max(0, Math.round(target - diary.proteinG)) } : null;
  return {
    settings, state, prompt, fuel, kind, date, dayId: day.id,
    plan: { opensAt: clock(plan.open), opensAtIso: plan.open.toISOString(), closesAt: clock(plannedClose), closesAtIso: plannedClose.toISOString(), hours: plan.hours, source: plan.source,
      liftLine: plan.liftLine, liftApplied: plan.liftApplied, adjustmentIds: adjustment?.ids ?? [] },
    pause,
  };
}
export interface EatingWindowView {
  settings: EatingWindowSettings; state: EatingWindowState; prompt: MealPrompt | null; fuel: WindowFuel | null;
  /** L16d: today's kind (a flip day is its own), its lived date and record. */
  kind: WindowKind; date: string; dayId: string;
  /** L16d: today's window and where it comes from. */
  plan: { opensAt: string; opensAtIso: string; closesAt: string; closesAtIso: string; hours: number; source: DayPlan["source"]; liftLine: string | null; liftApplied: boolean; adjustmentIds: string[] };
  /** L16d: the pause covering today, if any. */
  pause: PauseSpan | null;
}
export { WINDOW_KIND_LABEL, toLivedMinutes };
