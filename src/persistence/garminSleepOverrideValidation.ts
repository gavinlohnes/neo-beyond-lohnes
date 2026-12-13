import { z } from "zod";
import { GARMIN_SLEEP_OVERRIDE_MODES, ownTimesProblem, type GarminSleepOverridePayload } from "../domain/health/sleepImport";

/** GRAYSON-SLEEP-WRONG-001: GARMIN_SLEEP_OVERRIDE_SET as stored. Never throws; a malformed one is skipped on read. */
const instant = z.string().refine((s) => Number.isFinite(Date.parse(s)));

export const garminSleepOverridePayloadSchema = z.object({
  commandId: z.string().min(1),
  recordKey: z.string().min(1),
  sourceVersion: z.string().min(1),
  nightStartTime: instant.optional(),
  mode: z.enum(GARMIN_SLEEP_OVERRIDE_MODES),
  own: z.object({ startTime: instant, endTime: instant, asleepMinutes: z.number().int().min(0) }).optional(),
  undoesEventId: z.string().min(1).optional(),
}).refine((p) => (p.mode === "OWN_TIMES") === (p.own !== undefined), "Own times come with OWN_TIMES only.")
  .refine((p) => !p.own || ownTimesProblem(p.own) === null, "Own times out of range.");

export function parseGarminSleepOverridePayload(raw: unknown): GarminSleepOverridePayload | null {
  const result = garminSleepOverridePayloadSchema.safeParse(raw);
  return result.success ? result.data : null;
}
