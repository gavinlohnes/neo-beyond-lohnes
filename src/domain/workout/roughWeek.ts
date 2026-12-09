// Domain layer must not import React, Dexie, or UI code.

/**
 * GRAYSON-COMEBACK-001 Part B, row L12 (Gavin, 2026-12-02: "All four"). A rough week he plans ahead: why, which lived
 * days, how he keeps his lifts, and how he comes back. Nothing about it is a failure: it's a plan. A rough week cuts sets
 * and sessions, never the weight on the sets he does (Spiering et al., J Strength Cond Res 2021).
 *
 * Events: ROUGH_WEEK_SET (the whole plan, each save a full snapshot) and ROUGH_WEEK_ENDED (END IT NOW). UNDO writes a
 * ROUGH_WEEK_SET with the snapshot from before, pointing at the event it undoes. Replayed in order; the latest wins.
 */

export type RoughReason = "SICK" | "SORE" | "SLAMMED" | "AWAY" | "ROUGH";
export type RoughKeep = "REST" | "SHORT" | "HOME" | "AROUND";
export type RoughComeBack = "PICK_UP" | "EASE_BACK" | "REPEAT";

export const ROUGH_REASONS: readonly RoughReason[] = ["SICK", "SORE", "SLAMMED", "AWAY", "ROUGH"];
export const ROUGH_KEEPS: readonly RoughKeep[] = ["REST", "SHORT", "HOME", "AROUND"];
export const ROUGH_COME_BACKS: readonly RoughComeBack[] = ["PICK_UP", "EASE_BACK", "REPEAT"];
/** PICK DATES goes up to 14 lived days. */
export const ROUGH_MAX_DAYS = 14;
/** SHORT plans up to 2 short sessions in the period. */
export const ROUGH_SHORT_SESSIONS = 2;
export const ROUGH_DAY_CHIPS = [3, 5, 7] as const;

export interface RoughWeek {
  id: string;
  reason: RoughReason;
  /** SORE OR HURT: the muscle groups he picked on the body map (one or more). Empty for every other reason. */
  areas: string[];
  /** First and last lived day covered (YYYY-MM-DD, lived days 16:30 to 16:30), inclusive. */
  startDate: string;
  endDate: string;
  keep: RoughKeep;
  comeBack: RoughComeBack;
  /** PUSH THE BLOCK END BACK: the block's end and review move by the days it covers. */
  pushBlockEnd: boolean;
  /** END IT NOW: the lived day he ended it. That day and later are no longer covered. */
  endedOn?: string | undefined;
  /** Removed from TRAIN history (or a first save undone). */
  removed?: boolean | undefined;
}

export type RoughWeekAction = "SAVE" | "CHANGE" | "REMOVE" | "UNDO";

export interface RoughWeekSetPayload {
  commandId: string;
  action: RoughWeekAction;
  roughWeek: RoughWeek;
  undoesEventId?: string | undefined;
}

export interface RoughWeekEndedPayload {
  commandId: string;
  id: string;
  endedOn: string;
}

export interface RoughWeekDefaults { days: number; keep: RoughKeep; comeBack: RoughComeBack }

/** Sensible picks per reason, so SAVE is often the only tap after WHY. AWAY picks its dates; a week until he does. */
export const ROUGH_DEFAULTS: Record<RoughReason, RoughWeekDefaults & { pickDates: boolean }> = {
  SICK: { days: 5, keep: "REST", comeBack: "EASE_BACK", pickDates: false },
  SORE: { days: 7, keep: "AROUND", comeBack: "EASE_BACK", pickDates: false },
  SLAMMED: { days: 7, keep: "SHORT", comeBack: "PICK_UP", pickDates: false },
  AWAY: { days: 7, keep: "HOME", comeBack: "PICK_UP", pickDates: true },
  ROUGH: { days: 5, keep: "SHORT", comeBack: "PICK_UP", pickDates: false },
};

export const ROUGH_REASON_LABEL: Record<RoughReason, string> = { SICK: "SICK", SORE: "SORE OR HURT", SLAMMED: "SLAMMED", AWAY: "AWAY", ROUGH: "JUST ROUGH" };
export const ROUGH_KEEP_LABEL: Record<RoughKeep, string> = { REST: "REST", SHORT: "SHORT", HOME: "HOME", AROUND: "AROUND IT" };
export const ROUGH_COME_BACK_LABEL: Record<RoughComeBack, string> = { PICK_UP: "PICK UP WHERE I WAS", EASE_BACK: "EASE BACK", REPEAT: "REPEAT LAST WEEK" };

/** The reason in his line: "Rough week (sick)". JUST ROUGH needs no brackets. */
const REASON_WORDS: Record<RoughReason, string | null> = { SICK: "sick", SORE: "sore or hurt", SLAMMED: "slammed", AWAY: "away", ROUGH: null };
const KEEP_WORDS: Record<RoughKeep, string> = { REST: "Rest", SHORT: "Short forms", HOME: "Home workouts", AROUND: "Around the sore area" };
const COME_BACK_WORDS: Record<RoughComeBack, string> = { PICK_UP: "pick up where you were", EASE_BACK: "ease back", REPEAT: "repeat last week" };

/** Why each choice keeps his lifts: the line under a planned workout. Load is never cut. */
export const ROUGH_KEEP_WHY: Record<RoughKeep, string> = {
  REST: "Rest these days. A short break doesn't cost your strength.",
  SHORT: "Short form: two main lifts, same weight. That's enough to keep strength for a week.",
  HOME: "Home form, same effort. That's enough to keep strength for a week.",
  AROUND: "The sore area is left out; everything else at full weight.",
};

const DAY_MS = 86_400_000;
const parse = (date: string) => { const [y, m, d] = date.split("-").map(Number); return new Date(y!, m! - 1, d!, 12); };
const dayNumber = (date: string) => Math.round(Date.UTC(...(date.split("-").map(Number) as [number, number, number])) / DAY_MS);
const format = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** A lived date plus some days (calendar days: noon-anchored, so a DST change never skips or repeats one). */
export function addRoughDays(date: string, days: number): string {
  const d = parse(date);
  return format(new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, 12));
}

/** Days from one lived date to another (b - a). */
export function roughDaysBetween(a: string, b: string): number { return dayNumber(b) - dayNumber(a); }

/** The last lived day it covers: its end date, or the day before he ended it. Null when nothing is covered. */
export function lastCoveredDay(rw: RoughWeek): string | null {
  if (rw.removed) return null;
  const last = rw.endedOn && rw.endedOn <= rw.endDate ? addRoughDays(rw.endedOn, -1) : rw.endDate;
  return last < rw.startDate ? null : last;
}

/** How many lived days it covers (0 when ended before it started, or removed). */
export function coveredDays(rw: RoughWeek): number {
  const last = lastCoveredDay(rw);
  return last ? roughDaysBetween(rw.startDate, last) + 1 : 0;
}

export function coversDay(rw: RoughWeek, date: string): boolean {
  const last = lastCoveredDay(rw);
  return !!last && date >= rw.startDate && date <= last;
}

/** The rough week covering a lived day, if any. */
export function roughWeekOn(list: readonly RoughWeek[], date: string): RoughWeek | null {
  return list.find((rw) => coversDay(rw, date)) ?? null;
}

/** The first lived day after it: where PICK UP, EASE BACK or REPEAT LAST WEEK starts. */
export function comeBackDay(rw: RoughWeek): string | null {
  const last = lastCoveredDay(rw);
  return last ? addRoughDays(last, 1) : null;
}

/** A rough week as he'd first see it: today, with the reason's picks. */
export function defaultRoughWeek(id: string, reason: RoughReason, today: string): RoughWeek {
  const d = ROUGH_DEFAULTS[reason];
  return { id, reason, areas: [], startDate: today, endDate: addRoughDays(today, d.days - 1), keep: d.keep, comeBack: d.comeBack, pushBlockEnd: false };
}

/** Plain words, or null when it can be saved. */
export function validateRoughWeek(rw: RoughWeek): string | null {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (!iso.test(rw.startDate) || !iso.test(rw.endDate)) return "Pick the days it covers.";
  if (rw.endDate < rw.startDate) return "The last day comes on or after the first.";
  if (roughDaysBetween(rw.startDate, rw.endDate) + 1 > ROUGH_MAX_DAYS) return `A rough week covers up to ${ROUGH_MAX_DAYS} days.`;
  if (rw.reason === "SORE" && rw.areas.length === 0) return "Pick the sore area on the body map.";
  if (rw.keep === "AROUND" && rw.areas.length === 0) return "AROUND IT needs the sore area. Pick it on the body map, or choose another way to keep your lifts.";
  if (rw.reason !== "SORE" && rw.areas.length) return "Only SORE OR HURT has an area.";
  return null;
}

/** Two rough weeks can't cover the same day. */
export function overlaps(a: RoughWeek, b: RoughWeek): boolean {
  const aLast = lastCoveredDay(a), bLast = lastCoveredDay(b);
  return !!aLast && !!bLast && a.id !== b.id && a.startDate <= bLast && b.startDate <= aLast;
}

/** Replay the events, oldest first. A SET replaces the plan; ENDED sets its end. */
export function replayRoughWeeks(events: readonly ({ type: "SET"; eventId: string; payload: RoughWeekSetPayload } | { type: "ENDED"; eventId: string; payload: RoughWeekEndedPayload })[]): Map<string, { roughWeek: RoughWeek; eventId: string }> {
  const state = new Map<string, { roughWeek: RoughWeek; eventId: string }>();
  for (const e of events) {
    if (e.type === "SET") state.set(e.payload.roughWeek.id, { roughWeek: e.payload.roughWeek, eventId: e.eventId });
    else {
      const current = state.get(e.payload.id);
      if (current) state.set(e.payload.id, { roughWeek: { ...current.roughWeek, endedOn: e.payload.endedOn }, eventId: e.eventId });
    }
  }
  return state;
}

/** What TRAIN plans on a covered day. SHORT turns to rest once its 2 short sessions are done. */
export type RoughDayPlan = { keep: "REST" } | { keep: "SHORT" } | { keep: "HOME" } | { keep: "AROUND"; areas: string[] };

export function roughDayPlan(rw: RoughWeek, shortSessionsDone: number): RoughDayPlan {
  if (rw.keep === "SHORT") return shortSessionsDone >= ROUGH_SHORT_SESSIONS ? { keep: "REST" } : { keep: "SHORT" };
  if (rw.keep === "AROUND") return { keep: "AROUND", areas: rw.areas };
  return { keep: rw.keep };
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Thu" within the coming week, else "Dec 18". */
export function roughDayName(date: string, today: string): string {
  const d = parse(date);
  const ahead = roughDaysBetween(today, date);
  return ahead >= 0 && ahead < 7 ? WEEKDAYS[d.getDay()]! : `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

/** The one line on TRAIN's start screen while it runs: "Rough week (sick) until Thu. Rest, then ease back." */
export function roughWeekLine(rw: RoughWeek, today: string): string | null {
  const last = lastCoveredDay(rw);
  if (!last || last < today) return null;
  const why = REASON_WORDS[rw.reason];
  const starts = rw.startDate > today ? ` from ${roughDayName(rw.startDate, today)}` : "";
  return `Rough week${why ? ` (${why})` : ""}${starts} until ${roughDayName(last, today)}. ${KEEP_WORDS[rw.keep]}, then ${COME_BACK_WORDS[rw.comeBack]}.`;
}

/** Words a rough week never uses (brief: "Never"). */
export const ROUGH_NEVER_WORDS = [/missed/i, /behind/i, /streak/i, /back on track/i, /!/];
