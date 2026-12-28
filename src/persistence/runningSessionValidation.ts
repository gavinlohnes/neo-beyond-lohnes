import { z } from "zod";
import type { RunningSession } from "../domain/common/types";
import type { RunningPlanVersion } from "../domain/workout/runningPlan";
import { validateRunningPlanVersion } from "../domain/workout/runningPlan";
import { CARDIO_IDS, CARDIO_NAME_MAX, CARDIO_PART_WORDS_MAX, cardioPlanProblem, type CardioPlan, type CardioSession, type TimedSession } from "../domain/workout/cardioSessions";

/**
 * GRAYSON-TRAIN-RUN-001: a hand-edited or damaged backup can hold a malformed running row or plan snapshot.
 * Readers use these to treat such data as unusable (skipped), never to crash TRAIN.
 */
const segmentSchema = z.object({
  kind: z.enum(["WARMUP", "RUN", "WALK", "COOLDOWN"]),
  seconds: z.number().int().min(1).max(24 * 60 * 60),
  // TDP-1: a pace word this version doesn't know reads as a plain run, never as a lost one.
  effort: z.enum(["EASY", "STEADY", "FAST", "TIMED"]).optional().catch(undefined),
});

const sessionShape = {
  id: z.string().min(1),
  beyondDayId: z.string().min(1),
  schemaVersion: z.literal(1),
  segments: z.array(segmentSchema).min(1),
  status: z.enum(["ACTIVE", "COMPLETED", "PARTIAL", "ABANDONED"]),
  startedAt: z.string().refine((v) => Number.isFinite(Date.parse(v))),
  endedAt: z.string().refine((v) => Number.isFinite(Date.parse(v))).optional(),
  pausedAt: z.string().refine((v) => Number.isFinite(Date.parse(v))).optional(),
  pausedMs: z.number().min(0),
  completedSeconds: z.number().min(0),
  endReason: z.enum(["FINISHED", "STOPPED", "PAIN"]).optional(),
};

const runningSessionSchema = z.object({
  ...sessionShape,
  kind: z.literal("PLAN_RUN"),
  planId: z.string().min(1),
  phase: z.enum(["FOUNDATION", "SPECIFIC"]),
  week: z.number().int().min(1),
  run: z.number().int().min(1),
});

// TDP-3: a cardio session, its parts with their words.
const cardioSegmentSchema = segmentSchema.omit({ effort: true }).extend({ words: z.string().min(1).max(CARDIO_PART_WORDS_MAX) });
const cardioSessionSchema = z.object({
  ...sessionShape,
  kind: z.literal("CARDIO"),
  cardioId: z.enum(CARDIO_IDS),
  name: z.string().min(1).max(CARDIO_NAME_MAX),
  segments: z.array(cardioSegmentSchema).min(1),
});

/** The row as a RunningSession, or null if it is malformed. */
export function parseRunningSession(row: unknown): RunningSession | null {
  const parsed = runningSessionSchema.safeParse(row);
  return parsed.success ? (parsed.data as RunningSession) : null;
}

export function parseCardioSession(row: unknown): CardioSession | null {
  const parsed = cardioSessionSchema.safeParse(row);
  return parsed.success ? (parsed.data as CardioSession) : null;
}
/** A run or a cardio session, or null. */
export const parseTimedSession = (row: unknown): TimedSession | null => parseRunningSession(row) ?? parseCardioSession(row);

const cardioPlanSchema = z.object({ id: z.enum(CARDIO_IDS), name: z.string(), segments: z.array(cardioSegmentSchema) });
/** His edited cardio sessions; one that can't be read or run is left out, so its starter shows. */
function parseCardioPlans(raw: unknown): CardioPlan[] {
  return (Array.isArray(raw) ? raw : []).flatMap((item) => {
    const parsed = cardioPlanSchema.safeParse(item);
    return parsed.success && cardioPlanProblem(parsed.data) === null ? [parsed.data as CardioPlan] : [];
  });
}

const planSchema = z.object({
  planId: z.string().min(1),
  phase: z.enum(["FOUNDATION", "SPECIFIC"]),
  weeks: z.array(z.array(z.array(segmentSchema))),
  runsPerWeek: z.number(),
  showOptional: z.boolean(),
  weekStartsOn: z.number(),
  cardio: z.unknown().optional(),
});

/** A stored plan snapshot, or null if it is malformed or would not run. */
export function parseRunningPlanVersion(raw: unknown): RunningPlanVersion | null {
  const parsed = planSchema.safeParse(raw);
  if (!parsed.success) return null;
  const { cardio: rawCardio, ...rest } = parsed.data;
  const cardio = parseCardioPlans(rawCardio);
  const plan = { ...rest, ...(cardio.length ? { cardio } : {}) } as RunningPlanVersion;
  return validateRunningPlanVersion(plan) === null ? plan : null;
}
