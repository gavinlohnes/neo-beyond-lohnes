import { db } from "../persistence/db";
import { getCustomTemplates, resolveTemplateExercises } from "./customTemplateQueries";
import { getTrainingProgramme } from "./trainingProgramme";
import { getSequenceNextTemplateId } from "./trainingProgrammeQueries";
import { getEffectiveWorkoutSessions, shiftMovedSets } from "./effectiveSessions";
import { getUndoneSetIds, suggestTemplateForNextWorkout } from "./trainQueries";
import { getBodyweightExerciseIds } from "./routineEditQueries";
import { isWorkingSet, WORKOUT_TEMPLATE_ORDER, type PerformedSet, type WorkoutTemplateId } from "../domain/workout/types";
import type { BeyondDay, WorkoutSession } from "../domain/common/types";

/**
 * GRAYSON-OLD-RECORDS-001 L9c: what LOG A PAST WORKOUT opens with. Reads only; logPastWorkout (trainCommands.ts) writes.
 */
export const PAST_WORKOUT_DAYS_BACK = 30;

export interface PastWorkoutChoices {
  /** A, B and C, then his own routines, newest first. */
  routines: { templateId: WorkoutTemplateId }[];
  /** Lived days on record from the last 30 days, newest first. */
  days: Pick<BeyondDay, "id" | "startedAt" | "createdAt" | "workContext">[];
  /**
   * GRAYSON-POLISH-001 FP-T2: where the form starts. His next routine as TRAIN offers it (a workout he didn't log is
   * still his next), else A; and his usual start and end ("HH:MM"), else 18:00 to 19:00.
   */
  start: { templateId: WorkoutTemplateId; startHHMM: string; endHHMM: string };
}

/** How far back his usual training hour is read from, and how many of his newest workouts count. */
const USUAL_DAYS_BACK = 60;
const USUAL_NEWEST = 20;
const pad = (n: number) => String(n).padStart(2, "0");
const hhmm = (minutes: number) => { const m = ((Math.round(minutes) % 1440) + 1440) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; };

/**
 * FP-T2: his usual training hour, from his newest finished workouts in the last 60 days. The start is the half hour he
 * starts at most often (the newest wins a tie); the end adds his middle length, rounded to 5 minutes, from 15 minutes to
 * 3 hours. With none, 18:00 to 19:00, as the form always started.
 */
export function usualWorkoutTimes(sessions: readonly Pick<WorkoutSession, "status" | "startedAt" | "endedAt">[], now = new Date()): { startHHMM: string; endHHMM: string } {
  const since = now.getTime() - USUAL_DAYS_BACK * 24 * 60 * 60 * 1000;
  const done = sessions
    .filter((x) => (x.status === "COMPLETED" || x.status === "PARTIAL") && x.endedAt && Date.parse(x.startedAt) >= since && Date.parse(x.startedAt) <= now.getTime())
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .slice(0, USUAL_NEWEST);
  if (done.length === 0) return { startHHMM: "18:00", endHHMM: "19:00" };
  const counts = new Map<number, number>();
  for (const x of done) {
    const d = new Date(x.startedAt);
    const slot = (Math.round((d.getHours() * 60 + d.getMinutes()) / 30) * 30) % 1440;
    counts.set(slot, (counts.get(slot) ?? 0) + 1);
  }
  // Map keeps first-seen order, newest first, so the newest slot wins a tie.
  const start = [...counts.entries()].reduce((best, entry) => (entry[1] > best[1] ? entry : best))[0];
  const lengths = done.map((x) => (Date.parse(x.endedAt!) - Date.parse(x.startedAt)) / 60000).sort((a, b) => a - b);
  const middle = lengths[Math.floor((lengths.length - 1) / 2)]!;
  const length = Math.min(180, Math.max(15, Math.round(middle / 5) * 5));
  return { startHHMM: hhmm(start), endHHMM: hhmm(start + length) };
}

export async function getPastWorkoutChoices(now = new Date()): Promise<PastWorkoutChoices> {
  const since = now.getTime() - PAST_WORKOUT_DAYS_BACK * 24 * 60 * 60 * 1000;
  const [custom, days, sessions, revision] = await Promise.all([getCustomTemplates(), db.beyondDays.toArray(), getEffectiveWorkoutSessions(), getTrainingProgramme()]);
  const routines: { templateId: WorkoutTemplateId }[] = [...WORKOUT_TEMPLATE_ORDER.map((templateId) => ({ templateId })), ...custom.map((t) => ({ templateId: t.id }))];
  // The same next TRAIN offers: his A, B, C sequence's, else the A, B, C turn.
  const next = revision.programme?.mode === "SEQUENCE" ? await getSequenceNextTemplateId(revision) : await suggestTemplateForNextWorkout();
  const templateId = next && routines.some((r) => r.templateId === next) ? next : "A";
  return {
    routines,
    start: { templateId, ...usualWorkoutTimes(sessions, now) },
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
  /** FP-T4: true when the numbers are last time's (the form shows them as grey hints, not typed values). */
  lastTime: boolean;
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
    return { exerciseId: ex.exerciseId, name: ex.name, timed, lastTime: prior !== undefined, sets: Array.from({ length: Math.max(1, ex.sets) }, () => ({ ...set })) };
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
