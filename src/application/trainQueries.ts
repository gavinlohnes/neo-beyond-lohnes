import { plausibleWorkoutMinutes } from "../domain/workout/workoutTime";
import { projectSetFixes, SET_RETRACTION_TYPES } from "../domain/workout/setFixes";
import { countsTowardBest, isWorkingSet } from "../domain/workout/types";
/**
 * Leverage Implementation 001 (deterministic ordering hardening,
 * 2026-08-22): every timestamp sort in this file was audited against
 * application/queries.ts's byTimeThenSeq (the shared same-instant
 * tie-break). All were deliberately LEFT UNCHANGED: WorkoutSession
 * (domain/common/types.ts) and PerformedSet (domain/workout/types.ts)
 * carry no `seq` field — unlike StateCheckIn/Recommendation/DomainEvent,
 * which do — and adding one to either type would be a schema-adjacent
 * change outside this checkpoint's explicit scope (no schema changes,
 * no TRAIN progression redesign). getRecentSubstitutions's sort (below)
 * already has its own domain-correct tie-break (setNumber) for exactly
 * this collision case, which is arguably more meaningful here than an
 * arbitrary global insertion-order seq would be. See the Leverage
 * Implementation 001 completion report for the full disposition of
 * every audited site in this codebase.
 */
import { db } from "../persistence/db";
import { estimateSessionMinutes } from "../engine/timeFit";
import { doesSessionAdvanceRotation, suggestNextTemplate } from "../engine/trainSuggestion";
import { evaluateProgression, type ProgressionSuggestion } from "../engine/progression";
import { trainingNumbersOf } from "./yourNumbers";
import { progressionRuleFor } from "./progressionRule";
import { buildExerciseHistories, deloadStall } from "../engine/stall";
import { WORKOUT_TEMPLATE_ORDER } from "../domain/workout/types";
import type {
  ExercisePrescription,
  PerformedSet,
  SessionType,
  WorkoutSessionStatus,
  WorkoutTemplateId,
} from "../domain/workout/types";
import type { DomainEvent, ExerciseCueSetPayload, SetUndonePayload, WorkoutSession } from "../domain/common/types";
import { getCustomTemplates, resolvePrescription, resolveTemplateExercises } from "./customTemplateQueries";
import { lightWeekSessionIds } from "./trainingBlockState";
import { getEaseBack, roughAreaOf } from "./roughWeekQueries";
import { byTimeThenSeq } from "./queries";
import { getEffectiveSessionsOnDay, getEffectiveWorkoutSessions, getRemovedSessionSetIds, shiftMovedSets } from "./effectiveSessions";

// GRAYSON-OLD-RECORDS-001 L9b: the session gateway lives in effectiveSessions.ts (no import cycle); re-exported here.
export { getEffectiveSessionsOnDay, getEffectiveWorkoutSession, getEffectiveWorkoutSessions, getSessionFixes, shiftMovedSets } from "./effectiveSessions";

/**
 * For resuming an in-progress session across refresh/reopen. Only one
 * session should ever be ACTIVE at a time in normal use, but sorted by
 * startedAt rather than relying on Dexie's .last() (which orders by
 * primary key, not time) for defense in depth if that invariant is ever
 * violated.
 */
export async function getActiveWorkoutSession(beyondDayId?: string): Promise<WorkoutSession | undefined> {
  const sessions = beyondDayId
    ? await db.workoutSessions.where("beyondDayId").equals(beyondDayId).toArray()
    : await db.workoutSessions.toArray();
  return sessions
    .filter((s) => s.status === "ACTIVE")
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
    .at(-1);
}

/**
 * Workout selection (A/B/C) is Engine-suggested from the last
 * rotation-advancing session, across all history (not scoped to today) —
 * rotation "does not reset by calendar week" and persists across
 * BeyondDays.
 */
export async function suggestTemplateForNextWorkout(): Promise<WorkoutTemplateId> {
  return suggestNextTemplate(await getLastAdvancingTemplate());
}

/** Sessions that advanced the rotation, oldest first. OWNER-GO-001: an empty completion doesn't count. */
async function advancingSessions(): Promise<WorkoutSession[]> {
  const [sessions, sets, undone] = await Promise.all([getEffectiveWorkoutSessions(), db.performedSets.toArray(), getUndoneSetIds()]);
  const working = new Map<string, number>();
  for (const set of sets as unknown as PerformedSet[]) if (isWorkingSet(set) && !undone.has(set.id)) working.set(set.sessionId, (working.get(set.sessionId) ?? 0) + 1);
  return (sessions as WorkoutSession[])
    // GRAYSON-ONE-OFF-001: an empty one-off workout (no routine) never moves the A, B, C turn.
    .filter((s) => !(s.sessionType !== "RECOVERY" && !s.templateId))
    .filter((s) => doesSessionAdvanceRotation(s.sessionType as SessionType, s.status as WorkoutSessionStatus, working.get(s.id) ?? 0))
    .sort((a, b) => (a.endedAt ?? a.startedAt).localeCompare(b.endedAt ?? b.startedAt));
}

/**
 * Phase 6 (TRAIN redesign), item 2: purely for explaining WHY a template
 * is suggested — which prior session's rotation-advancing result the
 * current suggestion is actually based on, or null if nothing has ever
 * advanced yet (so the UI can say "first in rotation" instead of
 * inventing a false "after C"). Does not change
 * suggestTemplateForNextWorkout's own behavior, shape, or the extensive
 * existing test coverage asserting its bare WorkoutTemplateId return —
 * this is a separate, additive query reusing the same filter.
 */
export async function getLastAdvancingTemplate(): Promise<WorkoutTemplateId | null> {
  const last = (await advancingSessions()).at(-1);
  return last ? (last.templateId as WorkoutTemplateId) : null;
}

/**
 * Priority 1 (fast exercise substitution): the most recent distinct
 * free-text substitutions actually used for this exerciseId across all
 * history, most recent first — lets the UI offer a one-tap re-select of
 * something the user has genuinely typed before instead of retyping it.
 * Reuses substitutedName exactly as already stored (PerformedSet); does
 * not invent any exercise-equivalence list or new substitution data.
 */
export async function getRecentSubstitutions(exerciseId: string, limit = 3): Promise<string[]> {
  // GRAYSON-OLD-RECORDS-001 L9b: a removed workout's sets (and undone ones) leave; a moved one's sets carry its new times.
  const undone = await getUndoneSetIds();
  const sets = await shiftMovedSets(((await db.performedSets.where("exerciseId").equals(exerciseId).toArray()) as unknown as PerformedSet[]).filter((s) => !undone.has(s.id)));
  // Tiebreak on setNumber when recordedAt collides (millisecond resolution,
  // same session logged in quick succession) — a higher setNumber within
  // the same burst is still the more recent action.
  const withSubs = sets
    .filter((s): s is PerformedSet & { substitutedName: string } => !!s.substitutedName && s.setKind !== "WARMUP")
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt) || b.setNumber - a.setNumber);

  const seen = new Set<string>();
  const result: string[] = [];
  for (const s of withSubs) {
    if (seen.has(s.substitutedName)) continue;
    seen.add(s.substitutedName);
    result.push(s.substitutedName);
    if (result.length >= limit) break;
  }
  return result;
}

/**
 * TRAIN-WAVE-A (Set Commit Choreography, 2026-09-02): the performedSetIds
 * a SET_UNDONE event has retracted, across the whole events table —
 * `events` carries no sessionId index (undo is a rare, session-scoped
 * action, not worth a new index for this corpus size), so this is an
 * indexed-by-type scan rather than the beyondDayId-scoped scan most other
 * queries in this codebase use. See SetUndonePayload's doc comment for
 * why the raw performedSets row itself is never touched.
 */
export async function getUndoneSetIds(): Promise<Set<string>> {
  // GRAYSON-TRAIN-EDIT-001: every retracted set — the live last-set undo as before, plus rows a standing set fix
  // replaced or removed and rows a cancelled fix created. Same one filter, so every reader sees fixed sets.
  // GRAYSON-OLD-RECORDS-001 L9b: and every set of a removed workout, so each set reader drops it with no change.
  const [events, removed] = await Promise.all([getSetFixEvents(), getRemovedSessionSetIds()]);
  const retracted = projectSetFixes(events).retractedSetIds;
  for (const id of removed) retracted.add(id);
  return retracted;
}

/** GRAYSON-TRAIN-EDIT-001: the events projectSetFixes reads (SET_UNDONE and the four fix types). */
export async function getSetFixEvents(): Promise<DomainEvent[]> {
  return db.events.where("type").anyOf([...SET_RETRACTION_TYPES]).toArray();
}

export async function getPerformedSets(sessionId: string): Promise<PerformedSet[]> {
  const [sets, undoneIds] = await Promise.all([
    db.performedSets.where("sessionId").equals(sessionId).toArray(),
    getUndoneSetIds(),
  ]);
  // GRAYSON-OLD-RECORDS-001 L9b: a moved workout's sets on its new day and times.
  return shiftMovedSets((sets as unknown as PerformedSet[]).filter((s) => !undoneIds.has(s.id)));
}

export async function hasLoggedAnySet(sessionId: string): Promise<boolean> {
  const sets = await getPerformedSets(sessionId);
  return sets.some((s) => s.setKind !== "WARMUP");
}

/**
 * Advisory-only progression suggestion (Decision Register TRAIN, locked)
 * for one exercise within a specific (templateId, sessionType) context —
 * scoped this way because the same exercise can have a different
 * prescribed set count depending on which template it appears in (e.g.
 * Triceps Pressdown is 2 sets in A but 3 sets in C), so history from one
 * context should never be compared against another's requirements.
 * RECOVERY is excluded at the type level — it never generates strength
 * progression, per the Canonical Spec.
 */
export async function getProgressionSuggestion(
  templateId: WorkoutTemplateId,
  sessionType: "STANDARD" | "REDUCED",
  exerciseId: string,
  now: Date = new Date(),
  /**
   * GRAYSON-WORKOUT-CHANGES-001: the live workout's own prescription for this exercise (an added or swapped-in one,
   * or the routine as the workout started), instead of the routine as it is now.
   */
  livePrescription?: ExercisePrescription,
): Promise<ProgressionSuggestion> {
  const prescription = livePrescription ?? await resolvePrescription(templateId, sessionType, exerciseId);
  if (!prescription) {
    return { recommendation: "NO_HISTORY", reason: "Unknown exercise for this template/variant." };
  }

  const allSessions = await getEffectiveWorkoutSessions();
  if (allSessions.some((session) => session.templateId === templateId && session.programmeContext?.form === "HOME")) {
    return { recommendation: "NO_HISTORY", reason: "HOME uses bodyweight work; loaded progression, re-entry and deload do not apply." };
  }
  // GRAYSON-BLOCK-CYCLE-001: a light week's sessions (fewer sets by plan) never count as a miss or a stall.
  const light = await lightWeekSessionIds();
  const sessions = allSessions
    .filter((s) => s.templateId === templateId && s.sessionType === sessionType && s.status !== "ACTIVE" && !light.has(s.id))
    .sort((a, b) => (a.endedAt ?? a.startedAt).localeCompare(b.endedAt ?? b.startedAt));
  // PERF-001: this exercise's live sets, read once and grouped by session, instead of two reads per past session.
  // The newest session that has any still wins, with its sets in the same index order getPerformedSets returns.
  const [exerciseSets, undoneIds] = await Promise.all([
    db.performedSets.where("exerciseId").equals(exerciseId).toArray() as unknown as Promise<PerformedSet[]>,
    getUndoneSetIds(),
  ]);
  const bySession = new Map<string, PerformedSet[]>();
  // GRAYSON-SET-TYPES-001: drop sets aren't progression evidence.
  for (const set of exerciseSets) if (!undoneIds.has(set.id) && set.setKind !== "WARMUP" && set.setKind !== "DROP") bySession.set(set.sessionId, [...(bySession.get(set.sessionId) ?? []), set]);

  // GRAYSON-PROGRESSION-RULE-001: his rule for this lift, read here so every caller (TRAIN, TODAY's coach cards, the
  // advisory) gives the same advice with no signature changed.
  const rule = progressionRuleFor(exerciseId);
  for (let i = sessions.length - 1; i >= 0; i--) {
    const sets = bySession.get(sessions[i]!.id) ?? [];
    if (sets.length > 0) {
      // "Two sessions in a row": the next older session in this same list that has sets for this lift.
      let priorSessionSets: PerformedSet[] | undefined;
      if (rule?.sessionsAtTop === 2) {
        for (let j = i - 1; j >= 0 && !priorSessionSets; j--) {
          const older = bySession.get(sessions[j]!.id) ?? [];
          if (older.length > 0) priorSessionSets = older;
        }
      }
      // DELOAD (4.0-b slice 1): the lift's stall across every finished session, any template or variant, judged
      // for records with the stall finding's own rule (engine/stall.ts).
      const finished = allSessions
        .filter((s) => (s.status === "COMPLETED" || s.status === "PARTIAL") && !light.has(s.id))
        .map((s) => ({ sessionId: s.id, startedAt: s.startedAt }));
      const history = buildExerciseHistories(finished, [...bySession.values()].flat()).get(exerciseId) ?? [];
      // GRAYSON-COMEBACK-001 Part B (L12): EASE BACK after a rough week uses RE_ENTRY's lighter loads on the first
      // session back, even under 14 days (for SORE OR HURT, only the sore area's exercises).
      const days = await getDaysSinceExerciseLastPerformed(exerciseId, now);
      const ease = await getEaseBack(now);
      const eases = ease === "ALL" || (Array.isArray(ease) && ease.includes((await roughAreaOf(exerciseId)) ?? ""));
      // GRAYSON-YOUR-NUMBERS-001: his stall, re-entry and deload numbers.
      const numbers = trainingNumbersOf();
      const suggestion = evaluateProgression(prescription, sets, {
        daysSinceLastPerformed: eases ? Math.max(numbers.reEntryDays, days ?? numbers.reEntryDays) : days,
        stall: deloadStall(history, now, numbers.stallSessions),
        rule,
        priorSessionSets,
        numbers,
      });
      // The reason says why it's lighter: the rough week, not a 14-day gap it didn't have.
      if (eases && suggestion.recommendation === "RE_ENTRY" && (days === undefined || days < numbers.reEntryDays) && suggestion.suggestedNextWeight !== undefined && suggestion.lastWeight !== undefined) {
        return { ...suggestion, reason: `Easing back after your rough week — suggests ${suggestion.suggestedNextWeight}lb (about ${Math.round(numbers.reEntryFraction * 100)}% of ${suggestion.lastWeight}lb) to start back.`, ...(days !== undefined ? { daysSinceLastPerformed: days } : {}) };
      }
      return suggestion;
    }
  }
  return { recommendation: "NO_HISTORY", reason: "No prior performance recorded for this exercise in this context yet." };
}

/**
 * RE-ENTRY (2026-10-03): whole days (24 h each) since this exercise was
 * last actually performed — in any template or variant, so a layoff is
 * about the lift rather than the slot. Skipped and undone sets don't
 * count, and neither does a session still in progress (its own sets are
 * being judged against this). Undefined when it has never been performed.
 */
export async function getDaysSinceExerciseLastPerformed(exerciseId: string, now: Date = new Date()): Promise<number | undefined> {
  const [sets, undoneIds, activeSessionIds] = await Promise.all([
    db.performedSets.where("exerciseId").equals(exerciseId).toArray().then((rows) => shiftMovedSets(rows as unknown as PerformedSet[])),
    getUndoneSetIds(),
    db.workoutSessions
      .filter((s) => s.status === "ACTIVE")
      .primaryKeys()
      .then((ids) => new Set(ids as string[])),
  ]);
  const last = sets
    .filter((s) => isWorkingSet(s) && !undoneIds.has(s.id) && !activeSessionIds.has(s.sessionId))
    .reduce<string | undefined>((latest, s) => (latest === undefined || s.recordedAt > latest ? s.recordedAt : latest), undefined);
  if (last === undefined) return undefined;
  return Math.floor((now.getTime() - new Date(last).getTime()) / (24 * 60 * 60 * 1000));
}

/**
 * Intelligence Spine — I3 (second-producer generalization proof,
 * 2026-08-23). TRAIN-domain-owned current-state fetch: the progression
 * suggestion for every exercise in the static, already-locked STANDARD
 * catalog (WORKOUT_TEMPLATES) — unfiltered (INCREASE/HOLD/REDUCE/
 * NO_HISTORY all included; deciding which are advisory-worthy is
 * engine/advisory.ts's job, not this domain's). Mirrors
 * intentQueries.ts's getCurrentlyEligibleUnresolvedObligations: the
 * consuming Intelligence layer receives already-correct current-state
 * input from the domain that owns it, rather than re-deriving "which
 * session counts as current" itself — getProgressionSuggestion already
 * excludes ACTIVE (in-progress) sessions when picking the most recent
 * evidence, reused here unchanged.
 *
 * Deliberately scoped to STANDARD only for this first slice — REDUCED
 * reuses the same first-two exerciseIds per template with a different set
 * count, and would only produce near-duplicate signal for the same
 * exercise; a genuinely separate REDUCED-context sweep is a future
 * extension, not required to prove the architecture generalizes.
 *
 * TRAIN-003 (Performance Brief) addition: each entry now also carries the
 * templateId it was evaluated under — purely additive (existing consumer
 * advisoryQueries.ts destructures only {prescription, suggestion} and is
 * unaffected). The same exerciseId can appear under more than one
 * template (e.g. Triceps Pressdown in both A and C) with a different
 * prescription/history each time; without templateId a caller aggregating
 * these entries (e.g. TRAIN-003's own PROGRESSION disclosure) could not
 * tell those two contexts apart, which is exactly the "collapsing
 * progression contexts across templates" this codebase's own doctrine
 * forbids.
 *
 * TRAIN-CREATE-002: extended to also cover the operator's own active
 * custom templates, alongside the fixed built-in three — purely an
 * informational display extension (same unfiltered/all-recommendations
 * shape as before), not a rotation or priority change. Each custom
 * template's exercises are resolved via resolveTemplateExercises rather
 * than indexing WORKOUT_TEMPLATES directly, so this loop never touches
 * the locked built-in dictionary any differently than before.
 */
export async function getCurrentProgressionSuggestions(): Promise<
  { templateId: WorkoutTemplateId; prescription: ExercisePrescription; suggestion: ProgressionSuggestion }[]
> {
  const results: { templateId: WorkoutTemplateId; prescription: ExercisePrescription; suggestion: ProgressionSuggestion }[] = [];
  const customTemplates = await getCustomTemplates();
  const templateIds: WorkoutTemplateId[] = [...WORKOUT_TEMPLATE_ORDER, ...customTemplates.map((t) => t.id)];
  for (const templateId of templateIds) {
    const exercises = await resolveTemplateExercises(templateId, "STANDARD");
    for (const prescription of exercises) {
      const suggestion = await getProgressionSuggestion(templateId, "STANDARD", prescription.exerciseId);
      results.push({ templateId, prescription, suggestion });
    }
  }
  return results;
}

export interface LastStrengthSessionSummary {
  templateId: WorkoutTemplateId;
  sessionType: "STANDARD" | "REDUCED";
  status: "COMPLETED" | "PARTIAL";
  workingSetCount: number;
  durationMinutes: number | null;
  /** VISUAL-FOUNDATION-002: when it started, so TRAIN's LAST SESSION panel can date it. */
  startedAt?: string;
}

/**
 * TRAIN-003 (Performance Brief): the most recent strength session with a
 * genuinely known outcome — STANDARD/REDUCED only (RECOVERY carries no
 * strength-performance meaning and must not contaminate this summary),
 * and only COMPLETED/PARTIAL (an ACTIVE session isn't finished history
 * yet, and ABANDONED has no honest COMPLETED/PARTIAL state to report —
 * it is deliberately excluded here rather than reworded to look like
 * one; see getRecentStrengthSessions for where it's still shown, always
 * under its own real status). workingSetCount counts only non-skipped
 * sets, matching every other "sets logged" count in this codebase (e.g.
 * TrainScreen's own handleCompleteWorkout setsLogged). durationMinutes
 * is null whenever endedAt is missing rather than derived from "now" —
 * an ended session's duration is a fixed historical fact, not something
 * that should visibly grow the way an ACTIVE session's would.
 */
export async function getLastStrengthSession(): Promise<LastStrengthSessionSummary | null> {
  const sessions = (await getEffectiveWorkoutSessions())
    .filter(
      (
        s,
      ): s is WorkoutSession & { sessionType: "STANDARD" | "REDUCED"; status: "COMPLETED" | "PARTIAL" } =>
        (s.sessionType === "STANDARD" || s.sessionType === "REDUCED") &&
        (s.status === "COMPLETED" || s.status === "PARTIAL"),
    )
    .sort((a, b) => (a.endedAt ?? a.startedAt).localeCompare(b.endedAt ?? b.startedAt));
  // REAL-DATA-001: a session finished with no sets logged isn't training; LAST shows the newest one
  // that has at least one working set (the owner's real record read "0 working sets · 0 min").
  let last: (typeof sessions)[number] | undefined;
  let sets: Awaited<ReturnType<typeof getPerformedSets>> = [];
  for (const candidate of [...sessions].reverse()) {
    const candidateSets = await getPerformedSets(candidate.id);
    if (candidateSets.some((s) => isWorkingSet(s))) { last = candidate; sets = candidateSets; break; }
  }
  if (!last) return null;

  const workingSetCount = sets.filter((s) => isWorkingSet(s)).length;
  const durationMinutes = plausibleWorkoutMinutes(last.startedAt, last.endedAt, workingSetCount);

  return {
    templateId: last.templateId as WorkoutTemplateId,
    sessionType: last.sessionType,
    status: last.status,
    workingSetCount,
    durationMinutes,
    startedAt: last.startedAt,
  };
}

export interface RecentStrengthSessionEntry {
  id: string;
  templateId: WorkoutTemplateId;
  sessionType: "STANDARD" | "REDUCED";
  status: "COMPLETED" | "PARTIAL" | "ABANDONED";
}

/**
 * TRAIN-003 (Performance Brief): a small, factual recent strength-training
 * sequence — STANDARD/REDUCED only (RECOVERY excluded, same reasoning as
 * getLastStrengthSession), ACTIVE excluded (an in-progress session is not
 * completed history), most-recent-first. Unlike getLastStrengthSession,
 * ABANDONED sessions ARE included here — but always carry their real
 * status, never reworded to look like a completed one.
 */
export async function getRecentStrengthSessions(limit = 5): Promise<RecentStrengthSessionEntry[]> {
  const sessions = (await getEffectiveWorkoutSessions())
    .filter(
      (
        s,
      ): s is WorkoutSession & {
        sessionType: "STANDARD" | "REDUCED";
        status: "COMPLETED" | "PARTIAL" | "ABANDONED";
      } => (s.sessionType === "STANDARD" || s.sessionType === "REDUCED") && s.status !== "ACTIVE",
    )
    .sort((a, b) => (b.endedAt ?? b.startedAt).localeCompare(a.endedAt ?? a.startedAt));
  return sessions.slice(0, limit).map((s) => ({
    id: s.id,
    templateId: s.templateId as WorkoutTemplateId,
    sessionType: s.sessionType,
    status: s.status,
  }));
}

export interface LastSetInfo {
  weight: number;
  reps: number;
  recordedAt?: string;
}

/**
 * Phase 6 (TRAIN redesign), item 4: the most recently performed
 * (non-skipped) values for this exercise in this exact (templateId,
 * sessionType) context — used only to pre-fill/suggest a NEW set's
 * inputs, never to write anything. Same "most recent matching session"
 * walk as getProgressionSuggestion, but returns the actual weight/reps
 * rather than an advisory recommendation — progression's lastWeight
 * alone doesn't carry reps, and pre-filling needs both.
 */
export async function getLastPerformedSetForExercise(
  templateId: WorkoutTemplateId,
  sessionType: "STANDARD" | "REDUCED",
  exerciseId: string,
): Promise<LastSetInfo | undefined> {
  const allSessions = await getEffectiveWorkoutSessions();
  if (allSessions.some((session) => session.templateId === templateId && session.programmeContext?.form === "HOME")) return undefined;
  const sessions = allSessions
    .filter((s) => s.templateId === templateId && s.sessionType === sessionType && s.status !== "ACTIVE")
    .sort((a, b) => (a.endedAt ?? a.startedAt).localeCompare(b.endedAt ?? b.startedAt));

  for (let i = sessions.length - 1; i >= 0; i--) {
    const sets = (await getPerformedSets(sessions[i]!.id))
      .filter((s) => s.exerciseId === exerciseId && countsTowardBest(s))
      .sort((a, b) => a.setNumber - b.setNumber);
    if (sets.length > 0) {
      const first = sets[0]!;
      return { weight: first.weight, reps: first.reps, recordedAt: first.recordedAt };
    }
  }
  return undefined;
}

/**
 * TIME-FIT (Drop 2, Shift Clock): the usual length of this template +
 * variant from finished sessions — engine/timeFit.ts decides, including
 * that there's no estimate before enough sessions exist. Display only.
 */
export async function getSessionMinutesEstimate(templateId: WorkoutTemplateId, sessionType: string): Promise<number | undefined> {
  const sessions = await getEffectiveWorkoutSessions();
  return estimateSessionMinutes(sessions, templateId, sessionType);
}

/**
 * GYM-002: each lift's current cue (the latest EXERCISE_CUE_SET for it, by
 * logged order); a lift whose latest cue is empty has none.
 */
export async function getExerciseCues(): Promise<Map<string, string>> {
  const events = await db.events.where("type").equals("EXERCISE_CUE_SET").toArray();
  events.sort((a, b) => byTimeThenSeq(a.recordedAt, a.seq, b.recordedAt, b.seq));
  const cues = new Map<string, string>();
  for (const event of events) {
    const { exerciseId, cue } = event.payload as ExerciseCueSetPayload;
    if (cue) cues.set(exerciseId, cue);
    else cues.delete(exerciseId);
  }
  return cues;
}

/** CLEANUP-003 (walk-through finding 10): whether a workout was finished (COMPLETED or PARTIAL) on this day. */
export async function hasFinishedWorkoutOnDay(beyondDayId: string): Promise<boolean> {
  const sessions = await getEffectiveSessionsOnDay(beyondDayId);
  return sessions.some((s) => s.status === "COMPLETED" || s.status === "PARTIAL");
}
