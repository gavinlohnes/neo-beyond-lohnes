import { db } from "../persistence/db";
import { DEFAULT_SCHEDULE_PATTERN } from "../engine/scheduledContext";
import {
  shiftEndingSchema,
  keyMomentAlertSettingsSchema, lockScreenTimerOn, parseCustom, parseKeyMomentAlerts, windowCloseSchema, windowLeadOf, windowLeadSchema,
  WINDOW_CLOSE_MAX, WINDOW_CLOSE_MIN, WINDOW_LEAD_DEFAULT, sleepMarginSchema,
} from "../persistence/keyMomentAlertsValidation";
import type { KeyMomentAlertSettings } from "../domain/common/types";

/**
 * BRIDGE-NOTIFY-001 (Gavin, 2026-11-15: "per-kind off switches, quiet hours"): the owner's key-moment alert
 * settings. Configuration, not history, so like updateSchedulePattern there is no DomainEvent. They sit on the
 * schedulePatterns "current" row: native backups round-trip them, and no schema change is needed. Writing them
 * never touches the schedule's own fields or its updatedAt, so an unsaved (default) schedule stays unsaved.
 */
/** L16e: the eating window alert's lead time (30 when he hasn't chosen one). */
export { windowLeadOf, WINDOW_LEAD_DEFAULT };
/** L16f: the window-closing alert's range, and whether the lock screen timer is on. */
export { lockScreenTimerOn, WINDOW_CLOSE_MAX, WINDOW_CLOSE_MIN };
export { quietModeOf, sleepMarginOf, SLEEP_MARGIN_DEFAULT, SLEEP_MARGIN_MAX, type QuietMode } from "../persistence/keyMomentAlertsValidation";
/** L4b: each alert's own name, line and time, for the screen. */
export { CUSTOM_TEXT_MAX, CUSTOM_TIMING, CUSTOM_TITLE_MAX, customMinutesOf, customTextAllowed, taskClockOf } from "../persistence/keyMomentAlertsValidation";

export async function getKeyMomentAlerts(): Promise<KeyMomentAlertSettings> {
  return parseKeyMomentAlerts((await db.schedulePatterns.get("current"))?.keyMomentAlerts);
}

export async function setKeyMomentAlerts(input: KeyMomentAlertSettings): Promise<KeyMomentAlertSettings> {
  const { windowLeadMinutes, windowCloseMinutes, shiftEndingMinutes, lockScreenTimer, custom: customIn, quietMode, sleepMarginMinutes, ...rest } = input;
  const parsed = keyMomentAlertSettingsSchema.parse(rest);
  // L16e: the lead time is checked on its own; absent stays absent (the default).
  const lead = windowLeadMinutes === undefined ? undefined : windowLeadSchema.parse(windowLeadMinutes);
  // L16f: the closing alert's lead (absent is off) and the timer switch (only "off" is stored).
  const close = windowCloseMinutes === undefined ? undefined : windowCloseSchema.parse(windowCloseMinutes);
  const settings: KeyMomentAlertSettings = {
    off: [...new Set(parsed.off)], quietFrom: parsed.quietFrom, quietTo: parsed.quietTo,
    ...(lead !== undefined ? { windowLeadMinutes: lead } : {}),
    ...(close !== undefined ? { windowCloseMinutes: close } : {}),
    // GRAYSON-SHIFT-ENDING-ALERT-001: the heads-up before the shift ends (absent is off).
    ...(shiftEndingMinutes !== undefined ? { shiftEndingMinutes: shiftEndingSchema.parse(shiftEndingMinutes) } : {}),
    ...(lockScreenTimer === false ? { lockScreenTimer: false } : {}),
    // GRAYSON-ALERT-QUIET-001: Follow my sleep and its margin (absent is the default, 30).
    ...(quietMode === "SLEEP" ? { quietMode: "SLEEP" as const } : {}),
    ...(sleepMarginMinutes !== undefined ? { sleepMarginMinutes: sleepMarginSchema.parse(sleepMarginMinutes) } : {}),
  };
  // L4b: his names, lines and times; anything out of range is dropped (that field reads as BEYOND's default).
  const custom = parseCustom(customIn);
  if (custom) settings.custom = custom;
  await db.transaction("rw", db.schedulePatterns, async () => {
    const existing = await db.schedulePatterns.get("current");
    await db.schedulePatterns.put({ ...(existing ?? DEFAULT_SCHEDULE_PATTERN), keyMomentAlerts: settings });
  });
  return settings;
}
