import { z } from "zod";
import { DEFAULT_BLOCK_SETTINGS, type BlockReviewSavedPayload, type TrainingBlockSetPayload } from "../domain/workout/trainingBlock";

/** GRAYSON-BLOCK-CYCLE-001: a TRAINING_BLOCK_SET payload as stored. Never throws; a malformed one is skipped on read. */
const blockSchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  weeks: z.number().int().min(4).max(6),
  focus: z.array(z.string().min(1).max(40)).max(3),
  lightLastWeek: z.boolean(),
  normalWeeks: z.array(z.number().int().min(1).max(6)).optional(),
  endedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  weightDrops: z.record(z.string().min(1), z.number().min(1).max(50)).optional(),
  pendingDrops: z.record(z.string().min(1), z.number().min(1).max(50)).optional(),
  // GRAYSON-COMEBACK-001 Part B (L12): rough weeks that pushed the block end back.
  pushed: z.array(z.object({ from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) })).max(20).optional(),
});
const settingsSchema = z.object({
  noiseBandPercent: z.number().min(1).max(5).default(DEFAULT_BLOCK_SETTINGS.noiseBandPercent),
  liftsDownForPace: z.number().int().min(1).default(DEFAULT_BLOCK_SETTINGS.liftsDownForPace),
  shortSleepHours: z.number().min(5).max(8).default(DEFAULT_BLOCK_SETTINGS.shortSleepHours),
  askJoint: z.boolean().default(DEFAULT_BLOCK_SETTINGS.askJoint),
  askDislike: z.boolean().default(DEFAULT_BLOCK_SETTINGS.askDislike),
  sessionsShare: z.number().gt(0).max(1),
  weightDropPercent: z.number().min(1).max(50),
  lightFraction: z.number().gt(0).lt(1),
  focusRanges: z.record(z.string().min(1), z.tuple([z.number().int().min(0).max(40), z.number().int().min(0).max(40)])),
});
export const trainingBlockSetPayloadSchema = z.object({
  commandId: z.string().min(1),
  block: blockSchema.nullable(),
  settings: settingsSchema,
  reason: z.enum(["START", "CHANGE", "END", "NORMAL_WEEK", "SETTINGS", "UNDO", "NEXT", "ROUGH_WEEK"]),
  undoesEventId: z.string().min(1).optional(),
});

export function parseTrainingBlockSetPayload(raw: unknown): TrainingBlockSetPayload | null {
  const result = trainingBlockSetPayloadSchema.safeParse(raw);
  return result.success ? (result.data as TrainingBlockSetPayload) : null;
}

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const id = z.string().min(1);
const appliedSchema = z.union([
  z.object({ kind: z.literal("ROUTINE"), eventId: id }),
  z.object({ kind: z.literal("BLOCK"), eventId: id, exerciseId: id, blockStartDate: dateKey.optional(), field: z.enum(["weightDrops", "pendingDrops"]).optional() }),
  z.object({ kind: z.literal("WEEK"), changes: z.array(z.object({ revisionId: id, previousId: id.nullable() })).min(1) }),
  z.object({ kind: z.literal("PACE"), targetsEventId: id, previous: z.number().nullable() }),
]);
export const blockReviewSavedSchema = z.object({
  commandId: id,
  blockStartDate: dateKey,
  through: dateKey,
  exerciseNames: z.record(id, id),
  answers: z.object({ joint: z.array(id).optional(), dislike: z.array(id).optional() }),
  lines: z.array(z.object({ kind: z.enum(["SESSIONS", "LIFTS", "STALLS", "WEIGHT", "SLEEP", "FOCUS", "ROUGH"]), text: id })).max(7),
  closing: id.optional(),
  decisions: z.array(z.object({
    suggestionId: id,
    kind: z.enum(["JOINT", "DISLIKE", "PACE", "SWAP", "DROP", "FEWER_DAYS", "ADD_SET"]),
    text: id,
    why: id,
    decision: z.enum(["ACCEPTED", "EDITED", "KEPT"]),
    applied: appliedSchema.optional(),
  })),
  note: z.string().max(1000).optional(),
  removed: z.boolean().optional(),
  undoesEventId: id.optional(),
});

export function parseBlockReviewSaved(raw: unknown): BlockReviewSavedPayload | null {
  const result = blockReviewSavedSchema.safeParse(raw);
  return result.success ? result.data : null;
}
