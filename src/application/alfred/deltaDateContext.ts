import type { BeyondDay, SchedulePattern } from "../../domain/common/types";
import type { DeltaDateContext } from "../../domain/deltaDates";
import { isOperatorSavedSchedule, livedDayShiftWindow } from "../../engine/scheduledContext";
import { getActiveDay, getSchedulePattern } from "../queries";

const KEY = "beyond.deltaCalendarTomorrow";

export function usesCalendarTomorrow(): boolean {
  try { return localStorage.getItem(KEY) === "1"; } catch { return false; }
}

export function setCalendarTomorrow(calendar: boolean): void {
  try { localStorage.setItem(KEY, calendar ? "1" : "0"); } catch { /* preference unavailable */ }
}

export function deltaDateContext(now: Date, day: BeyondDay | null | undefined, schedule: SchedulePattern | null): DeltaDateContext {
  const window = day && schedule && isOperatorSavedSchedule(schedule) ? livedDayShiftWindow(new Date(day.startedAt), schedule) : null;
  return {
    now,
    livedDayStart: day?.startedAt,
    workNight: !!day && day.workContext !== "OFF" && (window ? window.start <= now && now < window.end : day.workContext === "WORK"),
    nextCalendarDay: usesCalendarTomorrow(),
  };
}

export async function readDeltaDateContext(now = new Date()): Promise<DeltaDateContext> {
  const [day, schedule] = await Promise.all([getActiveDay(), getSchedulePattern()]);
  return deltaDateContext(now, day, schedule);
}
