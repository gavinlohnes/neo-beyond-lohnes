import { z } from "zod";
import type { KeyMomentAlertSettings, KeyMomentCustom, KeyMomentKind } from "../domain/common/types";

/**
 * BRIDGE-NOTIFY-001: the key-moment alert settings live on the schedulePatterns "current" row, which native
 * backups already carry. Like the schedule itself, nothing checks a restored row's shape, so the read path
 * validates and falls back to the defaults (every kind on, no quiet hours) on anything malformed.
 */
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "use HH:MM");
// GRAYSON-WINDOW-ALERT-001: WINDOW_OPEN joins, so its own switch can be turned off. GRAYSON-SHOT-LOG-001 L15a: SHOT_DAY
// the same way; a saved row from before it parses unchanged (the kind is simply on). GRAYSON-SHIFT-PLAN-001: CAFFEINE_CUTOFF too.
// GRAYSON-ALERT-KINDS-001: COMING_UP the same way (on unless he turns it off).
export const KEY_MOMENT_KINDS = ["BEFORE_SHIFT", "SHIFT_DONE", "TASK_DUE", "WAKE", "WINDOW_OPEN", "SHOT_DAY", "CAFFEINE_CUTOFF", "COMING_UP"] as const;

export const keyMomentAlertSettingsSchema = z
  .object({
    off: z.array(z.enum(KEY_MOMENT_KINDS)).max(KEY_MOMENT_KINDS.length),
    quietFrom: clock.nullable(),
    quietTo: clock.nullable(),
  })
  .refine((s) => (s.quietFrom === null) === (s.quietTo === null), { message: "quiet hours need both a start and an end", path: ["quietTo"] })
  .refine((s) => s.quietFrom === null || s.quietFrom !== s.quietTo, { message: "quiet hours can't start and end at the same time", path: ["quietTo"] });

/** L16e: the eating window alert's lead time. A bad value drops alone (it reads as the default); the rest still parses. */
export const WINDOW_LEAD_MAX = 120;
export const WINDOW_LEAD_DEFAULT = 30;
export const windowLeadSchema = z.number().int().min(0).max(WINDOW_LEAD_MAX);
export const windowLeadOf = (s: Pick<KeyMomentAlertSettings, "windowLeadMinutes">): number => s.windowLeadMinutes ?? WINDOW_LEAD_DEFAULT;

/** L16f: the window-closing alert's lead time. Absent is off; a bad value drops alone (it reads as off). */
export const WINDOW_CLOSE_MIN = 15;
export const WINDOW_CLOSE_MAX = 120;
export const windowCloseSchema = z.number().int().min(WINDOW_CLOSE_MIN).max(WINDOW_CLOSE_MAX);
/** GRAYSON-SHIFT-ENDING-ALERT-001: the heads-up before the shift ends. Absent is off; a bad value drops alone (it reads as off). */
export const SHIFT_ENDING_MIN = 5;
export const SHIFT_ENDING_MAX = 60;
export const shiftEndingSchema = z.number().int().min(SHIFT_ENDING_MIN).max(SHIFT_ENDING_MAX);
/** GRAYSON-ALERT-QUIET-001: Follow my sleep's margin each side, and which quiet hours he chose. */
export const SLEEP_MARGIN_MAX = 90;
export const SLEEP_MARGIN_DEFAULT = 30;
export const sleepMarginSchema = z.number().int().min(0).max(SLEEP_MARGIN_MAX);
export const sleepMarginOf = (s: Pick<KeyMomentAlertSettings, "sleepMarginMinutes">): number => s.sleepMarginMinutes ?? SLEEP_MARGIN_DEFAULT;
export type QuietMode = "OFF" | "SET" | "SLEEP";
export const quietModeOf = (s: Pick<KeyMomentAlertSettings, "quietMode" | "quietFrom" | "quietTo">): QuietMode =>
  s.quietMode === "SLEEP" ? "SLEEP" : s.quietFrom !== null && s.quietTo !== null ? "SET" : "OFF";

/** L16f: the lock screen timer is on unless he turned it off. */
export const lockScreenTimerOn = (s: Pick<KeyMomentAlertSettings, "lockScreenTimer">): boolean => s.lockScreenTimer !== false;

export const DEFAULT_KEY_MOMENT_ALERTS: KeyMomentAlertSettings = { off: [], quietFrom: null, quietTo: null };

/**
 * GRAYSON-SHIFT-PLAN-001 Part C (L4b): what each alert's own time means, and its range. "before-start": minutes before
 * the shift starts (0 to 8 h); "after-end": after it ends (0 to 60); "before": before the moment BEYOND works out (the
 * caffeine cutoff, 0 to 60); "clock": a time of day (a task with no reminder time). No timing: the time is set
 * elsewhere (the eating window's lead times below, Shot log's own time). All in 5-minute steps.
 */
export type CustomTiming = { kind: "before-start" | "after-end" | "before"; min: number; max: number; default: number } | { kind: "clock"; default: string } | null;
export const CUSTOM_TIMING: Record<KeyMomentKind, CustomTiming> = {
  WAKE: { kind: "before-start", min: 0, max: 480, default: 180 },
  BEFORE_SHIFT: { kind: "before-start", min: 0, max: 480, default: 30 },
  SHIFT_DONE: { kind: "after-end", min: 0, max: 60, default: 0 },
  CAFFEINE_CUTOFF: { kind: "before", min: 0, max: 60, default: 0 },
  TASK_DUE: { kind: "clock", default: "16:00" },
  WINDOW_OPEN: null,
  WINDOW_CLOSE: null,
  // GRAYSON-SHIFT-ENDING-ALERT-001: its time is its own switch (shiftEndingMinutes), like the window closing.
  SHIFT_ENDING: null,
  SHOT_DAY: null,
  // GRAYSON-ALERT-KINDS-001: it comes at his task alert time (Task due's clock), so it has no time of its own.
  COMING_UP: null,
};
export const CUSTOM_TITLE_MAX = 40;
export const CUSTOM_TEXT_MAX = 120;
/** A task alert's line is the task's own name, so only its title is his. GRAYSON-ALERT-KINDS-001: the same for Coming up. */
export const customTextAllowed = (kind: KeyMomentKind): boolean => kind !== "TASK_DUE" && kind !== "COMING_UP";
const ALL_KINDS: readonly KeyMomentKind[] = [...KEY_MOMENT_KINDS, "WINDOW_CLOSE", "SHIFT_ENDING"];

/** One alert's custom entry, field by field: a bad field drops alone (it reads as the default). Null when nothing is left. */
export function parseCustomEntry(kind: KeyMomentKind, raw: unknown): KeyMomentCustom | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const out: KeyMomentCustom = {};
  if (typeof r.title === "string") { const t = r.title.trim(); if (t.length >= 1 && t.length <= CUSTOM_TITLE_MAX) out.title = t; }
  if (customTextAllowed(kind) && typeof r.text === "string") { const t = r.text.trim(); if (t.length >= 1 && t.length <= CUSTOM_TEXT_MAX) out.text = t; }
  const timing = CUSTOM_TIMING[kind];
  if (timing && timing.kind !== "clock" && typeof r.minutes === "number" && Number.isInteger(r.minutes) && r.minutes % 5 === 0 && r.minutes >= timing.min && r.minutes <= timing.max) out.minutes = r.minutes;
  if (timing?.kind === "clock" && typeof r.clock === "string" && clock.safeParse(r.clock).success) out.clock = r.clock;
  return Object.keys(out).length ? out : null;
}

/** Every alert's custom entry; unknown kinds and empty entries drop. Null when nothing is left. */
export function parseCustom(raw: unknown): KeyMomentAlertSettings["custom"] | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out: NonNullable<KeyMomentAlertSettings["custom"]> = {};
  for (const kind of ALL_KINDS) {
    const entry = parseCustomEntry(kind, (raw as Record<string, unknown>)[kind]);
    if (entry) out[kind] = entry;
  }
  return Object.keys(out).length ? out : null;
}

/** L4b: an alert's minutes (its own, else BEYOND's default), for a kind with a minutes timing. */
export function customMinutesOf(s: Pick<KeyMomentAlertSettings, "custom">, kind: KeyMomentKind): number {
  const timing = CUSTOM_TIMING[kind];
  const fallback = timing && timing.kind !== "clock" ? timing.default : 0;
  return s.custom?.[kind]?.minutes ?? fallback;
}
/** L4b: the task alert's default clock (his, else 16:00). */
export const taskClockOf = (s: Pick<KeyMomentAlertSettings, "custom">): string => s.custom?.TASK_DUE?.clock ?? "16:00";

/** Never throws: anything missing or malformed reads as the defaults. */
export function parseKeyMomentAlerts(raw: unknown): KeyMomentAlertSettings {
  const obj = raw && typeof raw === "object" ? raw as Record<string, unknown> : null;
  const { windowLeadMinutes: leadRaw, windowCloseMinutes: closeRaw, shiftEndingMinutes: endingRaw, lockScreenTimer: timerRaw, custom: customRaw, quietMode: modeRaw, sleepMarginMinutes: marginRaw, ...rest } = obj ?? {};
  const result = keyMomentAlertSettingsSchema.safeParse(obj ? rest : raw);
  const lead = windowLeadSchema.safeParse(leadRaw);
  const close = windowCloseSchema.safeParse(closeRaw);
  const base: KeyMomentAlertSettings = result.success ? { off: [...new Set(result.data.off)], quietFrom: result.data.quietFrom, quietTo: result.data.quietTo } : { ...DEFAULT_KEY_MOMENT_ALERTS };
  if (lead.success) base.windowLeadMinutes = lead.data;
  if (close.success) base.windowCloseMinutes = close.data;
  const ending = shiftEndingSchema.safeParse(endingRaw);
  if (ending.success) base.shiftEndingMinutes = ending.data;
  if (timerRaw === false) base.lockScreenTimer = false;
  // ALERT-QUIET-001: each drops alone when malformed (an older row has neither and reads as it was).
  if (modeRaw === "SLEEP") base.quietMode = "SLEEP";
  const margin = sleepMarginSchema.safeParse(marginRaw);
  if (margin.success) base.sleepMarginMinutes = margin.data;
  const custom = parseCustom(customRaw);
  if (custom) base.custom = custom;
  return base;
}
