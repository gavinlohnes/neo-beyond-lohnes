import { ESTIMATE_MAX_MINUTES, ESTIMATE_MIN_MINUTES } from "../domain/intent/estimate";
import { STEP_TEXT_MAX, STEPS_MAX } from "../domain/intent/homeSteps";
import { LEAD_DAYS_MAX, LEAD_DAYS_MIN } from "../domain/intent/leadDays";
import { z } from "zod";
import type { Mission, Obligation, Project } from "../domain/intent/types";

/**
 * Intent & Commitment Spine — Drop 01. Same shared-schema pattern as
 * schedulePatternValidation.ts: an *Input schema validates a command's
 * caller-supplied fields (throws via .parse() — a mistake here is the
 * user's own live edit, not a possibly-corrupted imported file, so it
 * should surface immediately); the full record schema validates what
 * comes back out of Dexie on every read (safeParse, never throws —
 * "invalid records must not silently become canonical truth" is
 * satisfied by simply excluding them from query results, not by
 * crashing or destructively deleting them).
 */

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
/** REMIND-AT-001: a 24-hour local clock time. */
export const CLOCK_HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

const missionStatusSchema = z.enum(["ACTIVE", "ARCHIVED"]);
const obligationStatusSchema = z.enum(["OPEN", "WAITING", "SATISFIED", "RELEASED"]);
const sourceSchema = z.enum(["USER", "ENGINE", "SYSTEM"]);

/** INTENT-002: `rrule` is always the full two-line `DTSTART:...\nRRULE:...` string produced by engine/recurrence.ts's buildRecurrenceRule — never hand-formatted or accepted as caller-supplied free text beyond this shape check. */
const recurrenceRuleSchema = z.object({
  rrule: z.string().min(1),
  /** GRAYSON-HOME-FROM-DONE-001. */
  from: z.literal("DONE").optional(),
});
/** A malformed stored `from` is dropped (back to the due date), never the whole job. */
const storedRecurrenceRuleSchema = recurrenceRuleSchema.extend({ from: recurrenceRuleSchema.shape.from.catch(undefined) });

const missionInputFields = {
  title: z.string().trim().min(1, "Mission title is required"),
  description: z.string().trim().min(1).optional(),
};

/** Input to createMission. id/status/source/seq/createdAt/updatedAt are assigned by the command, not the caller. */
export const missionInputSchema = z.object(missionInputFields);
export type MissionInput = z.infer<typeof missionInputSchema>;

/** Input to modifyMission — same fields, all optional, at least one required. */
export const missionModifyInputSchema = z
  .object({ title: missionInputFields.title.optional(), description: missionInputFields.description })
  .refine((v) => v.title !== undefined || v.description !== undefined, "At least one field must change");
export type MissionModifyInput = z.infer<typeof missionModifyInputSchema>;

export const missionSchema = z.object({
  id: z.string().min(1),
  title: missionInputFields.title,
  description: missionInputFields.description,
  status: missionStatusSchema,
  source: sourceSchema,
  seq: z.number().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/** Never throws. Returns null on any validation failure so callers can exclude the row rather than crash on it. */
export function parseMission(raw: unknown): Mission | null {
  const result = missionSchema.safeParse(raw);
  return result.success ? (result.data as Mission) : null;
}

const obligationInputFields = {
  title: z.string().trim().min(1, "Obligation title is required"),
  description: z.string().trim().min(1).optional(),
  missionId: z.string().min(1).optional(),
  dueAt: z.string().regex(DATE_ONLY, "dueAt must be YYYY-MM-DD").optional(),
  plannedAt: z.string().regex(DATE_ONLY, "plannedAt must be YYYY-MM-DD").optional(),
  recurrence: recurrenceRuleSchema.optional(),
  remindAt: z.string().regex(CLOCK_HHMM, "remindAt must be HH:MM").optional(),
  /** TIMEBOX-001: whole minutes, 1 minute to 8 hours. */
  estimateMinutes: z
    .number()
    .int("ESTIMATE_INVALID: an estimate is whole minutes")
    .min(ESTIMATE_MIN_MINUTES, "ESTIMATE_INVALID: an estimate is 1 minute to 8 hours")
    .max(ESTIMATE_MAX_MINUTES, "ESTIMATE_INVALID: an estimate is 1 minute to 8 hours")
    .optional(),
  /** GRAYSON-COMING-UP-001: Show it early, whole days 3 to 60. */
  leadDays: z
    .number()
    .int("LEAD_DAYS_INVALID: show it early takes whole days")
    .min(LEAD_DAYS_MIN, "LEAD_DAYS_INVALID: show it early takes 3 to 60 days")
    .max(LEAD_DAYS_MAX, "LEAD_DAYS_INVALID: show it early takes 3 to 60 days")
    .optional(),
  /** GRAYSON-HOME-STEPS-001: a home job's steps. */
  steps: z
    .array(z.object({
      id: z.string().min(1),
      text: z.string().trim().min(1, "STEP_EMPTY: a step needs words").max(STEP_TEXT_MAX, `A step is ${STEP_TEXT_MAX} characters at most`),
      done: z.literal(true).optional(),
    }))
    .max(STEPS_MAX, `A job takes ${STEPS_MAX} steps at most`)
    .refine((steps) => new Set(steps.map((s) => s.id)).size === steps.length, "STEP_ID_REPEATED: each step has its own id")
    .optional(),
};

/** Input to createObligation. PROJECTS-001: may name its Project at creation; later moves use setObligationProject. */
export const obligationInputSchema = z
  .object({ ...obligationInputFields, projectId: z.string().min(1).optional() })
  .refine((v) => !v.remindAt || !!v.dueAt, "REMIND_AT_NEEDS_DUE: a reminder time needs a due date");
export type ObligationInput = z.infer<typeof obligationInputSchema>;

/** Input to modifyObligation — same fields, all optional, at least one required. */
export const obligationModifyInputSchema = z
  .object({
    title: obligationInputFields.title.optional(),
    description: obligationInputFields.description,
    missionId: obligationInputFields.missionId,
    dueAt: obligationInputFields.dueAt,
    /** GRAYSON-CARRY-001: null clears the planned day (the task moves to No date); its due date is untouched. */
    plannedAt: obligationInputFields.plannedAt.or(z.null()).optional(),
    recurrence: obligationInputFields.recurrence,
    /** REMIND-AT-001: null removes the reminder time. */
    remindAt: obligationInputFields.remindAt.or(z.null()).optional(),
    /** TIMEBOX-001: null removes the estimate. */
    estimateMinutes: obligationInputFields.estimateMinutes.or(z.null()).optional(),
    /** GRAYSON-COMING-UP-001: null removes the lead time (back to the usual two days). */
    leadDays: obligationInputFields.leadDays.or(z.null()).optional(),
    /** GRAYSON-HOME-STEPS-001: null (or an empty list) removes the steps. */
    steps: obligationInputFields.steps.or(z.null()).optional(),
  })
  .refine((v) => Object.values(v).some((value) => value !== undefined), "At least one field must change");
export type ObligationModifyInput = z.infer<typeof obligationModifyInputSchema>;

export const obligationSchema = z.object({
  id: z.string().min(1),
  title: obligationInputFields.title,
  description: obligationInputFields.description,
  status: obligationStatusSchema,
  missionId: obligationInputFields.missionId,
  dueAt: obligationInputFields.dueAt,
  plannedAt: obligationInputFields.plannedAt,
  // REMIND-AT-001: a malformed time on a restored row is dropped, never the whole task.
  remindAt: obligationInputFields.remindAt.catch(undefined),
  // TIMEBOX-001: a malformed restored estimate is dropped, never the whole task (and never read as zero).
  estimateMinutes: obligationInputFields.estimateMinutes.catch(undefined),
  // GRAYSON-COMING-UP-001: a malformed restored lead time is dropped (the usual two days), never the whole task.
  leadDays: obligationInputFields.leadDays.catch(undefined),
  // GRAYSON-HOME-STEPS-001: malformed restored steps are dropped, never the whole job.
  steps: obligationInputFields.steps.catch(undefined),
  resolvedAt: z.string().optional(),
  resolutionNote: z.string().optional(),
  recurrence: storedRecurrenceRuleSchema.optional(),
  projectId: z.string().min(1).optional(),
  source: sourceSchema,
  seq: z.number().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/** Never throws. Returns null on any validation failure so callers can exclude the row rather than crash on it. */
export function parseObligation(raw: unknown): Obligation | null {
  const result = obligationSchema.safeParse(raw);
  return result.success ? (result.data as Obligation) : null;
}

/** PROJECTS-001. Same shared-schema pattern as Mission/Obligation above. */
const projectInputFields = {
  title: z.string().trim().min(1, "Project title is required"),
  finish: z.string().trim().min(1).optional(),
  missionId: z.string().min(1).optional(),
};
export const projectInputSchema = z.object(projectInputFields);
export type ProjectInput = z.infer<typeof projectInputSchema>;

export const projectModifyInputSchema = z
  .object({ title: projectInputFields.title.optional(), finish: projectInputFields.finish })
  .refine((v) => v.title !== undefined || v.finish !== undefined, "At least one field must change");
export type ProjectModifyInput = z.infer<typeof projectModifyInputSchema>;

export const projectSchema = z.object({
  id: z.string().min(1),
  title: projectInputFields.title,
  finish: projectInputFields.finish,
  status: z.enum(["ACTIVE", "PAUSED", "COMPLETED", "CLOSED"]),
  missionId: projectInputFields.missionId,
  nextObligationId: z.string().min(1).optional(),
  source: sourceSchema,
  seq: z.number().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/** Never throws. Returns null on any validation failure so callers can exclude the row rather than crash on it. */
export function parseProject(raw: unknown): Project | null {
  const result = projectSchema.safeParse(raw);
  return result.success ? (result.data as Project) : null;
}
