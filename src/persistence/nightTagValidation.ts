import { z } from "zod";
import { NIGHT_TAGS, type NightTagSetPayload } from "../domain/nightTag";

/** GRAYSON-NIGHT-DEBRIEF-001: NIGHT_TAG_SET as stored. Never throws; a malformed one is skipped on read. */
const schema = z.object({
  commandId: z.string().min(1),
  tag: z.enum(NIGHT_TAGS).nullable(),
  undoesEventId: z.string().min(1).optional(),
});

export function parseNightTagSetPayload(raw: unknown): NightTagSetPayload | null {
  const result = schema.safeParse(raw);
  return result.success ? (result.data as NightTagSetPayload) : null;
}
