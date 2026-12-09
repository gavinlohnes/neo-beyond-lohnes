import { z } from "zod";
import { isDrinkCount, type DrinkLoggedPayload } from "../domain/body/drinks";

/**
 * GRAYSON-DAILY-CHECKS-001 (L16c): a drink record as stored. Backups restore events as they were written, so every
 * reader parses: a malformed record is left out of every count (shown as Not recorded, never as "no alcohol").
 */
export const drinkLoggedPayloadSchema = z.object({
  commandId: z.string().min(1).max(200),
  drinks: z.number().refine(isDrinkCount).optional(),
  at: z.string().max(40).refine((v) => Number.isFinite(Date.parse(v))).optional(),
});

/** Never throws: null when the payload isn't a drink record. */
export function parseDrinkPayload(raw: unknown): DrinkLoggedPayload | null {
  const r = drinkLoggedPayloadSchema.safeParse(raw);
  if (!r.success) return null;
  return { commandId: r.data.commandId, ...(r.data.drinks !== undefined ? { drinks: r.data.drinks } : {}), ...(r.data.at ? { at: r.data.at } : {}) };
}
