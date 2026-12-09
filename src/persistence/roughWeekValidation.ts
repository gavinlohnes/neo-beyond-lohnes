import { z } from "zod";
import { ROUGH_COME_BACKS, ROUGH_KEEPS, ROUGH_MAX_DAYS, ROUGH_REASONS, type RoughWeekEndedPayload, type RoughWeekSetPayload } from "../domain/workout/roughWeek";

/** GRAYSON-COMEBACK-001 Part B (L12): ROUGH_WEEK_SET and ROUGH_WEEK_ENDED as stored. Never throws; a malformed one is skipped on read. */
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const roughWeekSchema = z.object({
  id: z.string().min(1),
  reason: z.enum(ROUGH_REASONS as [string, ...string[]]),
  areas: z.array(z.string().min(1).max(40)).max(8),
  startDate: date,
  endDate: date,
  keep: z.enum(ROUGH_KEEPS as [string, ...string[]]),
  comeBack: z.enum(ROUGH_COME_BACKS as [string, ...string[]]),
  pushBlockEnd: z.boolean(),
  endedOn: date.optional(),
  removed: z.boolean().optional(),
}).refine((rw) => rw.endDate >= rw.startDate, "The last day comes on or after the first.")
  .refine((rw) => {
    const [a, b] = [rw.startDate, rw.endDate].map((d) => { const [y, m, day] = d.split("-").map(Number); return Date.UTC(y!, m! - 1, day!); });
    return (b! - a!) / 86_400_000 + 1 <= ROUGH_MAX_DAYS;
  }, `A rough week covers up to ${ROUGH_MAX_DAYS} days.`);

export const roughWeekSetPayloadSchema = z.object({
  commandId: z.string().min(1),
  action: z.enum(["SAVE", "CHANGE", "REMOVE", "UNDO"]),
  roughWeek: roughWeekSchema,
  undoesEventId: z.string().min(1).optional(),
});

export const roughWeekEndedPayloadSchema = z.object({
  commandId: z.string().min(1),
  id: z.string().min(1),
  endedOn: date,
});

export function parseRoughWeekSetPayload(raw: unknown): RoughWeekSetPayload | null {
  const result = roughWeekSetPayloadSchema.safeParse(raw);
  return result.success ? (result.data as RoughWeekSetPayload) : null;
}

export function parseRoughWeekEndedPayload(raw: unknown): RoughWeekEndedPayload | null {
  const result = roughWeekEndedPayloadSchema.safeParse(raw);
  return result.success ? (result.data as RoughWeekEndedPayload) : null;
}
