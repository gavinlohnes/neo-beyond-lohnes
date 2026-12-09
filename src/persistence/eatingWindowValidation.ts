import { z } from "zod";
import type { EatingWindowDayAdjustedPayload, EatingWindowSettings } from "../domain/common/types";

/**
 * GRAYSON C4.8a: Eating Window settings live on the schedulePatterns "current" row (native backups carry it). Nothing
 * checks a restored row's shape, so the read path validates and treats anything malformed as "not set up".
 * L16d adds optional fields (flip-day opening, a length per kind, the lift-day rule, what breaks a fast, a pause). A
 * row saved before L16d reads exactly as it did; a malformed new field is dropped on its own and the plan still reads.
 */
export const EATING_HOURS_MIN = 6;
export const EATING_HOURS_MAX = 16;
export const LIFT_HOURS_MIN = 0;
export const LIFT_HOURS_MAX = 6;
/** Pause spans kept; the oldest go first when he sets more. */
export const PAUSES_MAX = 30;
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const iso = z.string().refine((v) => Number.isFinite(Date.parse(v)), "use an ISO time");
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const hours = z.number().int().min(EATING_HOURS_MIN).max(EATING_HOURS_MAX);
const liftHours = z.number().min(LIFT_HOURS_MIN).max(LIFT_HOURS_MAX).refine((n) => Number.isInteger(n * 2), "half hours");

const hoursByKindSchema = z.object({ WORK: hours, RECOVERY: hours, OFF: hours, FLIP: hours });
const liftDaySchema = z.object({ on: z.boolean(), beforeHours: liftHours, afterHours: liftHours });
const breaksFastSchema = z.object({ mode: z.enum(["PRACTICAL", "STRICT", "CUSTOM"]), allowed: z.array(z.string().trim().min(1).max(80)).max(30) });
const pauseSchema = z.object({ from: date, until: date.nullable(), setAt: iso }).refine((p) => p.until === null || p.until >= p.from, "until is on or after from");

export const eatingWindowSettingsSchema = z.object({
  enabled: z.boolean(),
  eatingHours: hours,
  opensAt: z.object({ WORK: hhmm, RECOVERY: hhmm, OFF: hhmm, FLIP: hhmm.optional() }),
  safetyCheckedAt: iso,
  setAt: iso,
  hoursByKind: hoursByKindSchema.optional(),
  liftDay: liftDaySchema.optional(),
  breaksFast: breaksFastSchema.optional(),
  pauses: z.array(pauseSchema).max(PAUSES_MAX).optional(),
});

const baseSchema = z.object({
  enabled: z.boolean(),
  eatingHours: hours,
  opensAt: z.object({ WORK: hhmm, RECOVERY: hhmm, OFF: hhmm }),
  safetyCheckedAt: iso,
  setAt: iso,
});

/** Never throws: a missing or malformed base reads as null (not set up); a malformed optional field is left out alone. */
export function parseEatingWindowSettings(raw: unknown): EatingWindowSettings | null {
  const r = baseSchema.safeParse(raw);
  if (!r.success) return null;
  const row = raw as Record<string, unknown>;
  const flip = hhmm.safeParse((row.opensAt as Record<string, unknown>).FLIP);
  const byKind = hoursByKindSchema.safeParse(row.hoursByKind);
  const lift = liftDaySchema.safeParse(row.liftDay);
  const breaks = breaksFastSchema.safeParse(row.breaksFast);
  const pauses = z.array(pauseSchema).max(PAUSES_MAX).safeParse(row.pauses);
  return {
    enabled: r.data.enabled, eatingHours: r.data.eatingHours,
    opensAt: { ...r.data.opensAt, ...(flip.success ? { FLIP: flip.data } : {}) },
    safetyCheckedAt: r.data.safetyCheckedAt, setAt: r.data.setAt,
    ...(byKind.success ? { hoursByKind: { ...byKind.data } } : {}),
    ...(lift.success ? { liftDay: { ...lift.data } } : {}),
    ...(breaks.success ? { breaksFast: { mode: breaks.data.mode, allowed: [...breaks.data.allowed] } } : {}),
    ...(pauses.success ? { pauses: pauses.data.map((p) => ({ ...p })) } : {}),
  };
}

/** L16d: a one-day adjustment's payload; null when malformed (then it's ignored, never guessed). */
const adjustedSchema = z.object({ commandId: z.string(), opensAt: hhmm.optional(), eatingHours: hours.optional(), liftOff: z.boolean().optional() })
  .refine((p) => p.opensAt !== undefined || p.eatingHours !== undefined || p.liftOff !== undefined, "changes something");
export function parseDayAdjusted(raw: unknown): EatingWindowDayAdjustedPayload | null {
  const r = adjustedSchema.safeParse(raw);
  if (!r.success) return null;
  return { commandId: r.data.commandId, ...(r.data.opensAt !== undefined ? { opensAt: r.data.opensAt } : {}),
    ...(r.data.eatingHours !== undefined ? { eatingHours: r.data.eatingHours } : {}), ...(r.data.liftOff !== undefined ? { liftOff: r.data.liftOff } : {}) };
}
