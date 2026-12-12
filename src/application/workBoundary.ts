import { livedDayShiftWindow } from "../engine/scheduledContext";
import type { BeyondDay, SchedulePattern } from "../domain/common/types";
import { getActiveDay, getSchedulePattern, getWorkMarks } from "./queries";

/**
 * GRAYSON-WORK-BOUNDARY-001 (campaign item C2.6): while he is on shift, capture and the journal show one quiet
 * note, "Keep case details out of BEYOND.", once per run of shifts. No blocking, no scanning of what he types,
 * nothing stored in his records: the note's "seen" mark is a device preference.
 */
export interface ShiftNow { start: string; end: string }

/** A shift started by hand with no schedule window reads as this long. */
export const UNSCHEDULED_SHIFT_HOURS = 12;
/** Shifts this close together are one run: the next night's shift doesn't repeat the note. */
export const RUN_GAP_HOURS = 24;
const HOUR = 3_600_000;

/**
 * Pure. The shift he is on now, or null. An END WORK mark ends it. A STARTED WORK mark starts it early. Past the
 * scheduled end without an END WORK mark is not on shift (a forgotten tap can't hold it open all morning).
 */
export function shiftNow(input: { day: Pick<BeyondDay, "startedAt" | "workContext">; pattern: SchedulePattern; startedAt?: string | undefined; endedAt?: string | undefined; now: Date }): ShiftNow | null {
  if (input.endedAt || input.day.workContext === "OFF") return null;
  const t = input.now.getTime();
  const scheduled = livedDayShiftWindow(new Date(input.day.startedAt), input.pattern);
  if (scheduled) {
    const start = input.startedAt ? Math.min(Date.parse(input.startedAt), scheduled.start.getTime()) : scheduled.start.getTime();
    return t >= start && t < scheduled.end.getTime() ? { start: new Date(start).toISOString(), end: scheduled.end.toISOString() } : null;
  }
  if (!input.startedAt) return null;
  const start = Date.parse(input.startedAt), end = start + UNSCHEDULED_SHIFT_HOURS * HOUR;
  return t >= start && t < end ? { start: input.startedAt, end: new Date(end).toISOString() } : null;
}

/** Pure. Show the note unless he already saw it on a shift that ended within RUN_GAP_HOURS of this one starting. */
export function boundaryNoteDue(lastSeenShiftEnd: string | null, shift: ShiftNow): boolean {
  if (!lastSeenShiftEnd) return true;
  const gap = Date.parse(shift.start) - Date.parse(lastSeenShiftEnd);
  return !(gap <= RUN_GAP_HOURS * HOUR && Date.parse(lastSeenShiftEnd) <= Date.parse(shift.end));
}

export async function getShiftNow(now = new Date()): Promise<ShiftNow | null> {
  const day = await getActiveDay();
  if (!day) return null;
  const [pattern, marks] = await Promise.all([getSchedulePattern(), getWorkMarks(day.id)]);
  return shiftNow({ day, pattern, startedAt: marks.started?.occurredAt, endedAt: marks.ended?.occurredAt, now });
}
