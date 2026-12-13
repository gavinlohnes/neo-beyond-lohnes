import { db } from "../persistence/db";
import { getCustomTemplates, resolveTemplateExercises } from "./customTemplateQueries";
import { getTrainingProgramme } from "./trainingProgramme";
import { getSequenceNextTemplateId } from "./trainingProgrammeQueries";
import { getEffectiveWorkoutSessions, shiftMovedSets } from "./effectiveSessions";
import { getUndoneSetIds } from "./trainQueries";
import { getBodyweightExerciseIds } from "./routineEditQueries";
import { isWorkingSet, WORKOUT_TEMPLATE_ORDER, type PerformedSet, type WorkoutTemplateId } from "../domain/workout/types";
import type { BeyondDay } from "../domain/common/types";

/**
 * GRAYSON-OLD-RECORDS-001 L9c: what LOG A PAST WORKOUT opens with. Reads only; logPastWorkout (trainCommands.ts) writes.
 */
export const PAST_WORKOUT_DAYS_BACK = 30;

export interface PastWorkoutChoices {
  /** A, B and C, then his own routines, newest first. */
  routines: { templateId: WorkoutTemplateId }[];
  /** Lived days on record from the last 30 days, newest first. */
  days: Pick<BeyondDay, "id" | "startedAt" | "createdAt" | "workContext">[];
}

export async function getPastWorkoutChoices(now = new Date()): Promise<PastWorkoutChoices> {
  const since = now.getTime() - PAST_WORKOUT_DAYS_BACK * 24 * 60 * 60 * 1000;
  const [custom, days] = await Promise.all([getCustomTemplates(), db.beyondDays.toArray()]);
  return {
    routines: [...WORKOUT_TEMPLATE_ORDER.map((templateId) => ({ templateId })), ...custom.map((t) => ({ templateId: t.id }))],
    days: days
      .filter((d) => Date.parse(d.startedAt) >= since && Date.parse(d.startedAt) <= now.getTime())
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .map(({ id, startedAt, createdAt, workContext }) => ({ id, startedAt, createdAt, workContext })),
  };
}

export interface PastWorkoutDraftExercise {
  exerciseId: string;
  name: string;
  timed: boolean;
  /** weight null: no last time to prefill from (a bodyweight exercise starts at 0, which is a bodyweight set). */
  sets: { weight: number | null; reps: number; durationSec?: number }[];
}

/**
 * A routine's exercises, each prefilled with last time's numbers (his newest working set of it, from any finished
 * workout), as many sets as the routine prescribes. With no last time, the weight is blank (null), or 0 for a bodyweight
 * exercise (0 is a bodyweight set), and reps the range's low.
 */
export async function getPastWorkoutDraft(templateId: WorkoutTemplateId): Promise<PastWorkoutDraftExercise[]> {
  const [exercises, last] = await Promise.all([resolveTemplateExercises(templateId, "STANDARD"), lastWorkingSets()]);
  const bodyweight = await getBodyweightExerciseIds(exercises.map((ex) => ex.exerciseId));
  return exercises.map((ex) => {
    const timed = ex.measure === "TIME";
    const prior = last.get(ex.exerciseId);
    const set = prior
      ? { weight: prior.weight, reps: prior.reps, ...(timed && prior.durationSec !== undefined ? { durationSec: prior.durationSec } : {}) }
      : { weight: bodyweight.has(ex.exerciseId) ? 0 : null, reps: timed ? 0 : ex.repRangeLow, ...(timed ? { durationSec: ex.targetSec ?? 30 } : {}) };
    return { exerciseId: ex.exerciseId, name: ex.name, timed, sets: Array.from({ length: Math.max(1, ex.sets) }, () => ({ ...set })) };
  });
}

/** His newest counted working set of each exercise, as every reader sees it. */
export async function lastWorkingSets(): Promise<Map<string, PerformedSet>> {
  const [sessions, undone, rows] = await Promise.all([getEffectiveWorkoutSessions(), getUndoneSetIds(), db.performedSets.toArray()]);
  const finished = new Set(sessions.filter((s) => s.status === "COMPLETED" || s.status === "PARTIAL").map((s) => s.id));
  const sets = (await shiftMovedSets((rows as unknown as PerformedSet[]).filter((s) => !undone.has(s.id) && finished.has(s.sessionId) && isWorkingSet(s) && !s.skipped)))
    .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
  const last = new Map<string, PerformedSet>();
  for (const set of sets) last.set(set.exerciseId, set);
  return last;
}

export interface PastWorkoutNextPreview {
  /** The sequence's next member now, and after this workout is saved; null with no A, B, C sequence. */
  now: string | null;
  after: string | null;
  nowKey?: string;
  afterKey?: string;
}

/**
 * Before SAVE: would logging this routine move his next A, B or C? A saved past workout counts as his newest finished
 * workout (the sequence follows the order workouts were saved), so a member moves his next to the member after it.
 */
export async function previewPastWorkoutNext(templateId: WorkoutTemplateId | ""): Promise<PastWorkoutNextPreview> {
  const revision = await getTrainingProgramme();
  if (revision.programme?.mode !== "SEQUENCE") return { now: null, after: null };
  const now = await getSequenceNextTemplateId(revision);
  const ids = revision.programme.members.map((m) => m.templateId);
  const index = templateId ? ids.indexOf(templateId) : -1;
  const after = now === null ? null : index >= 0 ? ids[(index + 1) % ids.length]! : now;
  const key = (id: string | null) => { const i = id ? ids.indexOf(id) : -1; return i >= 0 ? "ABC"[i] : undefined; };
  const nowKey = key(now), afterKey = key(after);
  return { now, after, ...(nowKey ? { nowKey } : {}), ...(afterKey ? { afterKey } : {}) };
}
