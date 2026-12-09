import { z } from "zod";
import { isCheckKey, NOTE_MAX, RECORD_KINDS, type CheckKey, type DailyChecksSettings } from "../domain/dailyChecks";

/**
 * GRAYSON-DAILY-CHECKS-001 (L16b): Daily checks' list lives on the schedulePatterns "current" row, which native backups
 * already carry (like the key-moment alerts and the eating window settings). Nothing checks a restored row's shape,
 * so the read path validates: anything malformed reads as "not set up", and he sets it up again in one tap. Unknown
 * keys in the list are dropped one by one rather than losing the whole list.
 */
const id = z.string().min(1).max(200);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const pausesSchema = z.array(z.object({ from: date, until: date.nullable(), setAt: z.string().refine((v) => Number.isFinite(Date.parse(v))) })
  .refine((p) => p.until === null || p.until >= p.from)).max(30).optional();
const key = z.string().max(210).refine(isCheckKey);
export const dailyChecksSettingsSchema = z.object({
  checks: z.array(z.string().max(210)).max(200),
  records: z.object(Object.fromEntries(RECORD_KINDS.map((k) => [k, id.optional()])) as Record<(typeof RECORD_KINDS)[number], z.ZodOptional<typeof id>>).strict(),
  notes: z.record(z.string().max(210), z.string().max(NOTE_MAX)),
  asked: z.array(id).max(500),
  drinkNoteSeen: z.boolean().optional(),
  pauses: z.unknown().optional(),
  setAt: z.string().refine((v) => Number.isFinite(Date.parse(v))),
});

/** Never throws: missing or malformed reads as null (not set up). */
export function parseDailyChecksSettings(raw: unknown): DailyChecksSettings | null {
  const r = dailyChecksSettingsSchema.safeParse(raw);
  if (!r.success) return null;
  const checks = [...new Set(r.data.checks.filter((k): k is CheckKey => key.safeParse(k).success))];
  const notes: DailyChecksSettings["notes"] = {};
  for (const [k, v] of Object.entries(r.data.notes)) if (isCheckKey(k) && v.trim()) notes[k] = v.trim();
  const records: DailyChecksSettings["records"] = {};
  for (const kind of RECORD_KINDS) { const v = r.data.records[kind]; if (v) records[kind] = v; }
  // L16d: malformed pauses are dropped on their own; the list still reads.
  const pauses = pausesSchema.safeParse(r.data.pauses);
  return { checks, records, notes, asked: [...new Set(r.data.asked)], ...(r.data.drinkNoteSeen ? { drinkNoteSeen: true } : {}),
    ...(pauses.success && pauses.data ? { pauses: pauses.data.map((p) => ({ ...p })) } : {}), setAt: r.data.setAt };
}
