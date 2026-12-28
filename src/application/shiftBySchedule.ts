import { db } from "../persistence/db";
import type { WorkPeriodEndedPayload } from "../domain/common/types";
import { livedDayShiftWindow } from "../engine/scheduledContext";
import { effectiveWorkMarks } from "../engine/workMarks";
import { DAY_WRITE_TABLES, writeAtomically } from "./atomicWrite";
import { logEvent, newId } from "./commands";
import { getSchedulePattern } from "./queries";

/**
 * GRAYSON-SHIFT-TIMELINE-001 (Gavin, 2026-12-28: "I always forget to hit clock in and the end of my shift"; "Build the
 * shift timeline"; "I approve. Make it happen."). His shift runs itself: on a work day the shift is recorded as started at
 * the scheduled start and ended at the scheduled end, when nothing was tapped by then. A tap still records the real
 * time, and EDIT › on the work mark (SHIFT-CORRECT-001) fixes either. CHANGE keeps the odd night: a day set OFF records
 * nothing, and STAYING LATE holds the end until he taps WORK ENDED.
 *
 * What is written is an ordinary WORK_PERIOD_STARTED / WORK_PERIOD_ENDED with `bySchedule: true`, source SYSTEM, at the
 * scheduled time, so every reader (TODAY, the brief, post-shift, the sleep draft, the day ledger, Delta) reads it as it
 * reads a tapped mark. It never fires the IFTTT work webhooks: those mean "he just tapped it", and a mark settled when
 * the app opens hours later would send them late. A mark he removed or reopened is never written again by schedule.
 */

/**
 * STAYING LATE: a hold on the scheduled end of one lived day, kept on this phone. WORK ENDED clears it. A hold he forgot
 * lapses STAYING_LATE_HOLD_HOURS after the scheduled end; the end is then recorded at the scheduled time, and the next
 * open asks "Ended at 06:00?" so FIX can set the real time.
 */
export const STAYING_LATE_HOLD_HOURS = 4;
const STAYING_LATE_KEY = "beyond.shift.stayingLate";
export function readStayingLate(dayId: string): boolean {
  try { return localStorage.getItem(STAYING_LATE_KEY) === dayId; } catch { return false; }
}
export function setStayingLate(dayId: string, on: boolean): void {
  try { if (on) localStorage.setItem(STAYING_LATE_KEY, dayId); else if (readStayingLate(dayId)) localStorage.removeItem(STAYING_LATE_KEY); } catch { /* not kept */ }
}

export interface ShiftSettled { dayId: string; started: boolean; ended: boolean }

/**
 * Records what the schedule says has already happened on the active work day: the start once its time has passed, the end
 * once its time has passed (unless he is staying late). Idempotent: a second call writes nothing. Returns what it wrote.
 */
export async function settleShiftBySchedule(now: Date = new Date()): Promise<ShiftSettled | null> {
  const pattern = await getSchedulePattern();
  return writeAtomically(DAY_WRITE_TABLES, async () => {
    const day = await db.beyondDays.filter((d) => d.status === "ACTIVE").last();
    if (!day || day.workContext !== "WORK") return null;
    const window = livedDayShiftWindow(new Date(day.startedAt), pattern);
    if (!window) return null;
    const events = await db.events.where("beyondDayId").equals(day.id).toArray();
    const marks = effectiveWorkMarks(events);
    // A mark he removed or reopened (SHIFT-CORRECT-001) stays his call: the schedule never writes that kind again.
    const voidedKinds = new Set(events.filter((e) => e.type === "WORK_PERIOD_VOIDED").map((e) => (e.payload as { mark?: string }).mark));
    const t = now.getTime();
    let started = false, ended = false;
    const write = async (type: "WORK_PERIOD_STARTED" | "WORK_PERIOD_ENDED", at: Date) => {
      const commandId = newId();
      const payload: WorkPeriodEndedPayload = { commandId, bySchedule: true };
      await logEvent(day.id, type, payload, "SYSTEM", commandId, undefined, at.toISOString());
    };
    let hasStart = !!marks.started;
    if (!hasStart && !marks.ended && !voidedKinds.has("STARTED") && t >= window.start.getTime()) {
      await write("WORK_PERIOD_STARTED", window.start);
      started = true; hasStart = true;
    }
    if (hasStart && !marks.ended && !voidedKinds.has("ENDED") && t >= window.end.getTime() && !(readStayingLate(day.id) && t < window.end.getTime() + STAYING_LATE_HOLD_HOURS * 3_600_000)) {
      // A start tapped after the scheduled end (a late night) keeps its order: the end is never before the start.
      const startAt = marks.started ? Date.parse(marks.started.occurredAt) : window.start.getTime();
      if (startAt < window.end.getTime()) { await write("WORK_PERIOD_ENDED", window.end); ended = true; }
    }
    return started || ended ? { dayId: day.id, started, ended } : null;
  });
}

/** When the next scheduled edge of the active work day falls (to wake the app's timer), or null. */
export async function nextShiftEdge(now: Date = new Date()): Promise<Date | null> {
  const [day, pattern] = await Promise.all([db.beyondDays.filter((d) => d.status === "ACTIVE").last(), getSchedulePattern()]);
  if (!day || day.workContext !== "WORK") return null;
  const window = livedDayShiftWindow(new Date(day.startedAt), pattern);
  if (!window) return null;
  return [window.start, window.end].find((edge) => edge.getTime() > now.getTime()) ?? null;
}
