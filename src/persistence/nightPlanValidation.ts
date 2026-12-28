import { z } from "zod";
import { BLOCK_MAX_MINUTES, BLOCK_MIN_MINUTES, BLOCK_NAME_MAX, NIGHT_BLOCK_KINDS, NIGHT_PLAN_MAX_BLOCKS, type NightPlanSetPayload } from "../domain/nightPlan";

/** GRAYSON-NIGHTPLAN-001 L7a: NIGHT_PLAN_SET as stored. Never throws; a malformed one is skipped on read. */
const blockSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(NIGHT_BLOCK_KINDS),
  name: z.string().min(1).max(BLOCK_NAME_MAX),
  start: z.string().refine((s) => Number.isFinite(Date.parse(s))),
  minutes: z.number().int().min(BLOCK_MIN_MINUTES).max(BLOCK_MAX_MINUTES),
  fixed: z.boolean(),
  source: z.string().max(80),
  byHand: z.literal(true).optional(),
});

export const nightPlanSetPayloadSchema = z.object({
  commandId: z.string().min(1),
  action: z.enum(["COMMIT", "CHANGE", "CLEAR", "UNDO"]),
  plan: z.object({ beyondDayId: z.string().min(1), blocks: z.array(blockSchema).min(1).max(NIGHT_PLAN_MAX_BLOCKS), contextKey: z.string() }).nullable(),
  undoesEventId: z.string().min(1).optional(),
});

export function parseNightPlanSetPayload(raw: unknown): NightPlanSetPayload | null {
  const result = nightPlanSetPayloadSchema.safeParse(raw);
  return result.success ? (result.data as NightPlanSetPayload) : null;
}
