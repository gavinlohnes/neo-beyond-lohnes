import { db } from "../persistence/db";
import { parseQuitHabit } from "../persistence/quitHabitValidation";
import { byTimeThenSeq } from "./queries";
import { activeVoidedIds } from "../domain/logVoids";
import type { DomainEvent, QuitHabit, UrgeLoggedPayload, UrgeTrigger, UrgeUndonePayload } from "../domain/common/types";

/** GRAYSON-QUIT-BREATHE-001: a breathing run shorter than this keeps nothing. */
export const BREATHING_MIN_SECONDS = 30;

/** GRAYSON-QUIT-BREATHE-001: the breathing notes that still count (a removed one is out until LOG_VOID_UNDONE). */
export async function getStandingBreathingEvents(): Promise<DomainEvent[]> {
  const events = (await db.events.where("type").anyOf(["URGE_BREATHING_DONE", "URGE_BREATHING_VOIDED", "LOG_VOID_UNDONE"]).toArray()) as DomainEvent[];
  const removed = activeVoidedIds(events, "URGE_BREATHING_VOIDED");
  return events.filter((e) => e.type === "URGE_BREATHING_DONE" && !removed.has(e.id));
}

/** Monday 00:00, device local time, of the week holding `now` (habits count Monday to Sunday too). */
export function weekStartOf(now: Date): Date {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start;
}

/** Drop 6: the habit settings row, or undefined when none is set up (or the stored row is malformed). */
export async function getQuitHabit(): Promise<QuitHabit | undefined> {
  const raw = await db.quitHabits.get("current");
  return raw ? (parseQuitHabit(raw) ?? undefined) : undefined;
}

/**
 * GRAYSON-HABIT-EDIT-001 (L16a): the clean days that still count. A removed one (CLEAN_DAY_VOIDED) leaves every count,
 * milestone and money saved until LOG_VOID_UNDONE puts it back. Every reader of clean days goes through here.
 */
export async function getStandingCleanDayEvents(): Promise<DomainEvent[]> {
  const events = (await db.events.where("type").anyOf(["CLEAN_DAY_LOGGED", "CLEAN_DAY_VOIDED", "LOG_VOID_UNDONE"]).toArray()) as DomainEvent[];
  const removed = activeVoidedIds(events, "CLEAN_DAY_VOIDED");
  return events.filter((e) => e.type === "CLEAN_DAY_LOGGED" && !removed.has(e.id));
}

export interface UrgeEntry {
  eventId: string;
  trigger: UrgeTrigger;
  recordedAt: string;
}

export interface QuitSummary {
  habit: QuitHabit;
  cleanToday: boolean;
  /** L16a: today's standing clean day, for REMOVE. */
  cleanTodayEventId?: string;
  /** L16a: the standing clean days of the last 28 days, newest first, each removable. */
  recentCleanDays: { eventId: string; startedAt: string }[];
  cleanThisMonth: number;
  cleanTotal: number;
  /** Undefined when no daily cost is set. */
  savedThisMonthUsd?: number;
  savedTotalUsd?: number;
  urgesToday: UrgeEntry[];
  /** GRAYSON-QUIT-BREATHE-001: breathing notes this week (Monday to Sunday), counted, never judged. */
  breathingThisWeek: number;
}

/**
 * Drop 6: everything the tracker shows, derived from events. "This month"
 * is the calendar month (device local time) of each clean day's BeyondDay
 * start, so a night shift that crosses midnight counts once, on the day it
 * began. Counts only ever go up within a month — there is no streak to
 * reset, and a day nobody marked simply isn't counted.
 */
export async function getQuitSummary(activeDayId: string | undefined, now: Date = new Date()): Promise<QuitSummary | undefined> {
  const habit = await getQuitHabit();
  if (!habit) return undefined;

  const cleanEvents = await getStandingCleanDayEvents();
  const cleanDayIds = [...new Set(cleanEvents.flatMap((e) => (e.beyondDayId ? [e.beyondDayId] : [])))];
  const days = await db.beyondDays.bulkGet(cleanDayIds);
  const inThisMonth = (iso: string) => {
    const d = new Date(iso);
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  };
  const cleanThisMonth = days.filter((d) => d && inThisMonth(d.startedAt)).length;
  const cleanTotal = cleanDayIds.length;
  const since = now.getTime() - 28 * 24 * 60 * 60 * 1000;
  const startOf = new Map(days.flatMap((d) => (d ? [[d.id, d.startedAt] as const] : [])));
  const recentCleanDays = cleanEvents
    .flatMap((e) => { const at = e.beyondDayId ? startOf.get(e.beyondDayId) : undefined; return at && Date.parse(at) >= since ? [{ eventId: e.id, dayId: e.beyondDayId!, startedAt: at }] : []; })
    .filter((d, i, all) => all.findIndex((o) => o.dayId === d.dayId) === i)
    .map(({ eventId, startedAt }) => ({ eventId, startedAt }))
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));

  let urgesToday: UrgeEntry[] = [];
  if (activeDayId) {
    const dayEvents = await db.events.where("beyondDayId").equals(activeDayId).toArray();
    const undone = new Set(
      dayEvents.filter((e) => e.type === "URGE_UNDONE").map((e) => (e.payload as UrgeUndonePayload).urgeEventId),
    );
    urgesToday = dayEvents
      .filter((e) => e.type === "URGE_LOGGED" && !undone.has(e.id))
      // Same tie-break as every other event list: two urges in the same millisecond keep logged order.
      .sort((a, b) => byTimeThenSeq(a.recordedAt, a.seq, b.recordedAt, b.seq))
      .map((e) => ({ eventId: e.id, trigger: (e.payload as UrgeLoggedPayload).trigger, recordedAt: e.recordedAt }));
  }

  const weekFrom = weekStartOf(now).getTime();
  const breathingThisWeek = (await getStandingBreathingEvents()).filter((e) => { const at = Date.parse(e.occurredAt); return at >= weekFrom && at <= now.getTime(); }).length;

  const cleanTodayEventId = activeDayId === undefined ? undefined : cleanEvents.find((e) => e.beyondDayId === activeDayId)?.id;
  const cost = habit.dailyCostUsd;
  return {
    habit,
    cleanToday: activeDayId !== undefined && cleanDayIds.includes(activeDayId),
    ...(cleanTodayEventId ? { cleanTodayEventId } : {}),
    cleanThisMonth,
    cleanTotal,
    recentCleanDays,
    ...(cost !== undefined ? { savedThisMonthUsd: cost * cleanThisMonth, savedTotalUsd: cost * cleanTotal } : {}),
    urgesToday,
    breathingThisWeek,
  };
}
