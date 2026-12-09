import { z } from "zod";
import type { KeyMomentAlertSettings } from "../domain/common/types";

/**
 * BRIDGE-NOTIFY-001: the key-moment alert settings live on the schedulePatterns "current" row, which native
 * backups already carry. Like the schedule itself, nothing checks a restored row's shape, so the read path
 * validates and falls back to the defaults (every kind on, no quiet hours) on anything malformed.
 */
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "use HH:MM");
// GRAYSON-WINDOW-ALERT-001: WINDOW_OPEN joins, so its own switch can be turned off. GRAYSON-SHOT-LOG-001 L15a: SHOT_DAY
// the same way; a saved row from before it parses unchanged (the kind is simply on).
export const KEY_MOMENT_KINDS = ["BEFORE_SHIFT", "SHIFT_DONE", "TASK_DUE", "WAKE", "WINDOW_OPEN", "SHOT_DAY"] as const;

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

export const DEFAULT_KEY_MOMENT_ALERTS: KeyMomentAlertSettings = { off: [], quietFrom: null, quietTo: null };

/** Never throws: anything missing or malformed reads as the defaults. */
export function parseKeyMomentAlerts(raw: unknown): KeyMomentAlertSettings {
  const { windowLeadMinutes: leadRaw, ...rest } = raw && typeof raw === "object" ? raw as Record<string, unknown> : { windowLeadMinutes: undefined };
  const result = keyMomentAlertSettingsSchema.safeParse(raw && typeof raw === "object" ? rest : raw);
  const lead = windowLeadSchema.safeParse(leadRaw);
  const base = result.success ? { off: [...new Set(result.data.off)], quietFrom: result.data.quietFrom, quietTo: result.data.quietTo } : DEFAULT_KEY_MOMENT_ALERTS;
  return lead.success ? { ...base, windowLeadMinutes: lead.data } : base;
}
