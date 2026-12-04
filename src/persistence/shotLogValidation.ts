import { z } from "zod";
import {
  defaultShotPlan,
  SHOT_UNITS,
  type FoodNoiseSetPayload,
  type ShotLogCorrectedPayload,
  type ShotLoggedPayload,
  type ShotLogRestoredPayload,
  type ShotLogVoidedPayload,
  type ShotPlan,
  type ShotPlanSetPayload,
  type ShotSymptomsSetPayload,
} from "../domain/body/shotLog";

/**
 * GRAYSON-SHOT-LOG-001 L15a: every shot-log payload, checked on write and on read. Reads never throw: a malformed event
 * is skipped, and a malformed plan reads as the defaults (Shot log off), like keyMomentAlertsValidation.ts. The events
 * ride in the events table, which the native backup, Drive backup and restore already carry; no Dexie version.
 */
const id = z.string().min(1).max(80);
const iso = z.string().refine((v) => Number.isFinite(Date.parse(v)), "use an ISO time");
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "use HH:MM");
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD");
export const doseSchema = z.number().finite().gt(0, "a dose is more than 0").lte(1000, "a dose is 1000 or less");
export const ratingSchema = z.number().int().min(0).max(10).nullable();
const unit = z.enum(SHOT_UNITS);
const note = z.string().trim().max(280).optional();
const name = z.string().trim().min(1).max(40);

const site = z.object({ id, name, hidden: z.boolean() }).strict();
const listOf = (item: typeof site) =>
  z.array(item).min(1).max(24).refine((list) => new Set(list.map((s) => s.id)).size === list.length, "ids must be unique");

export const shotPlanSchema = z
  .object({
    on: z.boolean(),
    name,
    unit,
    usualWeekday: z.number().int().min(0).max(6),
    time: clock,
    reminderOn: z.boolean(),
    sites: listOf(site),
    symptoms: listOf(site),
    foodNoiseOn: z.boolean(),
    shortestGapHours: z.number().int().min(1).max(24 * 14),
    deltaReads: z.boolean().nullable(),
    tableShots: z.number().int().min(2).max(12),
    nextShotOn: ymd.optional(),
    nextShotTime: clock.optional(),
    nextShotAfter: id.optional(),
  })
  .strict();

export const shotLoggedSchema = z.object({ commandId: id, takenAt: iso, dose: doseSchema, unit, siteId: id, note }).strict();
export const shotLogCorrectedSchema = z
  .object({ commandId: id, rootEventId: id, supersedesEventId: id, takenAt: iso, dose: doseSchema, unit, siteId: id, note })
  .strict();
export const shotLogVoidedSchema = z.object({ commandId: id, rootEventId: id }).strict();
export const shotLogRestoredSchema = z.object({ commandId: id, voidEventId: id }).strict();
export const shotSymptomsSetSchema = z.object({ commandId: id, livedDayStart: iso, ratings: z.record(id, ratingSchema) }).strict();
export const foodNoiseSetSchema = z.object({ commandId: id, livedDayStart: iso, rating: ratingSchema }).strict();
/** `via` (L15b): the change came from MOVE THIS WEEK'S SHOT ("Shot moved") or its UNDO ("Shot move undone"). */
export const shotPlanSetSchema = z.object({ commandId: id, plan: shotPlanSchema, via: z.enum(["MOVE", "MOVE_UNDONE"]).optional() }).strict();

/** What a shot entry form gives: dose, unit, site, time and an optional note. */
export const shotInputSchema = z.object({ takenAt: iso, dose: doseSchema, unit, siteId: id, note }).strict();
export type ShotInput = z.infer<typeof shotInputSchema>;

function safe<T>(schema: z.ZodType<T>, raw: unknown): T | null {
  const result = schema.safeParse(raw);
  return result.success ? result.data : null;
}

export const parseShotLogged = (raw: unknown) => safe(shotLoggedSchema, raw) as ShotLoggedPayload | null;
export const parseShotLogCorrected = (raw: unknown) => safe(shotLogCorrectedSchema, raw) as ShotLogCorrectedPayload | null;
export const parseShotLogVoided = (raw: unknown) => safe(shotLogVoidedSchema, raw) as ShotLogVoidedPayload | null;
export const parseShotLogRestored = (raw: unknown) => safe(shotLogRestoredSchema, raw) as ShotLogRestoredPayload | null;
export const parseShotSymptomsSet = (raw: unknown) => safe(shotSymptomsSetSchema, raw) as ShotSymptomsSetPayload | null;
export const parseFoodNoiseSet = (raw: unknown) => safe(foodNoiseSetSchema, raw) as FoodNoiseSetPayload | null;
export const parseShotPlanSet = (raw: unknown) => safe(shotPlanSetSchema, raw) as ShotPlanSetPayload | null;

/** Never throws: anything malformed reads as the defaults (Shot log off). */
export function parseShotPlan(raw: unknown): ShotPlan {
  return (safe(shotPlanSchema, raw) as ShotPlan | null) ?? defaultShotPlan();
}
