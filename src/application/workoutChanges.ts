import { db } from "../persistence/db";
import { getMissingEquipment } from "./gymEquipment";
import { getEasyOnJoints } from "./easyOn";
import { easyOnHits } from "../domain/workout/jointLoad";
import { logEvent, newId } from "./commands";
import { WORKOUT_WRITE_TABLES, writeAtomically } from "./atomicWrite";
import { getSessionRoutinePoint, resolveTemplateExercises } from "./customTemplateQueries";
import { getCustomExercises } from "./exerciseLibraryQueries";
import { getRoutineExerciseChoices, type RoutineExerciseChoice } from "./routineEditQueries";
import { getUndoneSetIds } from "./trainQueries";
import { isLightSession } from "./trainingBlockState";
import { lightSets } from "../domain/workout/trainingBlock";
import { parseWorkoutPlanChangedPayload } from "../persistence/workoutTemplateValidation";
import { EXERCISE_LIBRARY } from "../domain/workout/exerciseLibrary";
import { TEMPLATE_TO_LIBRARY_ID } from "../domain/workout/exerciseHowTo";
import { countsTowardBest, isWorkingSet, WORKOUT_TEMPLATES, type ExercisePrescription, type PerformedSet, type WorkoutTemplateId } from "../domain/workout/types";
import type { WorkoutSession } from "../domain/common/types";
import { saveRoutineEdit, undoRoutineEdit, type RoutineEditResult } from "./routineEditCommands";
import { createCustomTemplate } from "./customTemplateCommands";
import { getCustomTemplates, getRoutineEditEntries } from "./customTemplateQueries";
import { hasRememberedRest, restSecondsFor } from "./restMemory";
import {
  projectWorkoutPlan,
  routineStillToAsk,
  swapIntoRoutine,
  type SwapSaved,
  type SwapScope,
  rankSwapSuggestions,
  sessionPlanChanges,
  supersetGroups,
  type SwapCandidate,
  type SwapSuggestion,
  type WorkoutPlanChange,
  type WorkoutPlanChangedPayload,
  type WorkoutPlanState,
} from "../domain/workout/workoutChanges";
import { getEffectiveWorkoutSession, shiftMovedSets } from "./effectiveSessions";

/**
 * GRAYSON-WORKOUT-CHANGES-001 (Gavin, 2026-11-25): add, swap and remove in a live workout. Today only: each change is a
 * WORKOUT_PLAN_CHANGED event under the session's lived day; the routine changes only on KEEP FOR NEXT TIME.
 */

const ADDED_SETS = 3;
const RECENT_EQUIPMENT_DAYS = 60;

async function planEvents() {
  return db.events.where("type").equals("WORKOUT_PLAN_CHANGED").toArray();
}

/**
 * GRAYSON-SUPERSETS-001 (PR A): each of today's exercises that stands in a routine slot through today's swaps, by its
 * id: the routine exercise whose slot it took (a chain of swaps unwinds to the first). Read-only.
 */
export function swapSlots(changes: readonly WorkoutPlanChange[]): Record<string, string> {
  const slotOf: Record<string, string> = {};
  for (const c of changes) if (c.kind === "SWAP") slotOf[c.exercise.exerciseId] = slotOf[c.fromExerciseId] ?? c.fromExerciseId;
  return slotOf;
}

/**
 * Today's plan for a strength workout, and the routine KEEP would save. RECOVERY has none. `slotOf` (PR A): today's
 * swapped-in exercises by the routine slot they took, so a superset counts only where the routine made it.
 */
export async function getWorkoutPlan(session: Pick<WorkoutSession, "id" | "startedAt" | "templateId" | "sessionType">): Promise<WorkoutPlanState & { routineBase: ExercisePrescription[]; slotOf: Record<string, string> }> {
  if (session.sessionType === "RECOVERY") return { today: [], routine: [], changes: 0, routineBase: [], slotOf: {} };
  // GRAYSON-ONE-OFF-001: an empty workout has no routine; today's plan is what he added.
  if (!session.templateId) return { ...projectWorkoutPlan([], [], sessionPlanChanges(await planEvents(), session.id, parseWorkoutPlanChangedPayload)), routineBase: [], slotOf: {} };
  const point = await getSessionRoutinePoint(session);
  const templateId = session.templateId as WorkoutTemplateId;
  const [routineBase, todayBase, events] = await Promise.all([
    resolveTemplateExercises(templateId, "STANDARD", point),
    resolveTemplateExercises(templateId, session.sessionType === "REDUCED" ? "REDUCED" : "STANDARD", point),
    planEvents(),
  ]);
  // GRAYSON-BLOCK-CYCLE-001: a light week's workout has fewer sets of the same exercises; the routine doesn't change.
  const light = await isLightSession(session);
  const today = light ? todayBase.map((ex) => ({ ...ex, sets: lightSets(ex.sets, light.lightFraction) })) : todayBase;
  const changes = sessionPlanChanges(events, session.id, parseWorkoutPlanChangedPayload);
  return { ...projectWorkoutPlan(today, routineBase, changes), routineBase, slotOf: swapSlots(changes) };
}

async function liveSets(sessionId: string): Promise<PerformedSet[]> {
  const [sets, undone] = await Promise.all([db.performedSets.where("sessionId").equals(sessionId).toArray(), getUndoneSetIds()]);
  return (sets as unknown as PerformedSet[]).filter((s) => !undone.has(s.id));
}

const fail = (code: string, words: string) => new Error(`${code}: ${words}`);

async function change(sessionId: string, build: (plan: WorkoutPlanState, sets: PerformedSet[], session: WorkoutSession) => WorkoutPlanChange | Promise<WorkoutPlanChange>): Promise<string> {
  return writeAtomically([...WORKOUT_WRITE_TABLES, "customWorkoutTemplates"], async () => {
    const session = await db.workoutSessions.get(sessionId);
    if (!session || session.status !== "ACTIVE") throw fail("WORKOUT_NOT_ACTIVE", "That workout has ended. Nothing changed.");
    if (session.sessionType === "RECOVERY") throw fail("WORKOUT_RECOVERY", "A recovery session has no exercises to change.");
    const plan = await getWorkoutPlan(session);
    const next = await build(plan, await liveSets(sessionId), session as unknown as WorkoutSession);
    const commandId = newId();
    const payload: WorkoutPlanChangedPayload = { commandId, sessionId, change: next };
    // Fail closed: a change its own reader would skip is never written (review of #812).
    if (!parseWorkoutPlanChangedPayload(payload)) throw fail("WORKOUT_CHANGE_INVALID", "That change couldn't be saved. Nothing changed.");
    return logEvent(session.beyondDayId, "WORKOUT_PLAN_CHANGED", payload, "USER", commandId);
  });
}

// GRAYSON-SET-TYPES-001: a drop set shares its parent's slot, so it never counts as a set done.
const doneSets = (sets: readonly PerformedSet[], exerciseId: string) => sets.filter((s) => s.exerciseId === exerciseId && isWorkingSet(s) && s.setKind !== "DROP").length;

/** A pick from ADD EXERCISE or SWAP, as a prescription: its own rep range and weight step, three sets. */
export function prescriptionFor(choice: Pick<RoutineExerciseChoice, "exerciseId" | "name" | "repRangeLow" | "repRangeHigh" | "incrementLbs"> & { measure?: string | undefined; targetSec?: number | undefined }, sets = ADDED_SETS): ExercisePrescription {
  return { exerciseId: choice.exerciseId, name: choice.name, sets, repRangeLow: choice.repRangeLow, repRangeHigh: choice.repRangeHigh, incrementLbs: choice.incrementLbs,
    // GRAYSON-SET-TYPES-001: a timed exercise stays timed.
    ...(choice.measure === "TIME" ? { measure: "TIME" as const, targetSec: choice.targetSec ?? 30 } : {}) };
}

export function addExerciseToSession(sessionId: string, choice: Parameters<typeof prescriptionFor>[0]): Promise<string> {
  return change(sessionId, (plan) => {
    if (plan.today.some((ex) => ex.exerciseId === choice.exerciseId)) throw fail("WORKOUT_CHANGE_DUPLICATE", `${choice.name} is already in this workout.`);
    return { kind: "ADD", exercise: prescriptionFor(choice) };
  });
}

/**
 * The swapped-in exercise logs under its own id, so its own history carries on. Sets already done stay.
 *
 * GRAYSON-SWAP-SCOPE-001 (L11): `scope` is his choice at the swap. TODAY: today only, and the end card doesn't ask
 * about it. ROUTINE (FROM NOW ON): the same transaction also saves the swap into this workout's routine, and into each
 * routine in `alsoIn` that has the old exercise, through ROUTINE-EDIT-001's command (slot, sets and rest kept; the
 * programme stays in step). If any routine save is refused, nothing is written. No scope (older callers): undecided.
 */
export function swapExerciseInSession(sessionId: string, fromExerciseId: string, choice: Parameters<typeof prescriptionFor>[0],
  options: { scope?: SwapScope; alsoIn?: readonly string[] } = {}): Promise<string> {
  return change(sessionId, async (plan, sets, session) => {
    const slot = plan.today.find((ex) => ex.exerciseId === fromExerciseId);
    if (!slot) throw fail("WORKOUT_CHANGE_GONE", "That exercise isn't in this workout any more. Nothing changed.");
    if (plan.today.some((ex) => ex.exerciseId === choice.exerciseId)) throw fail("WORKOUT_CHANGE_DUPLICATE", `${choice.name} is already in this workout.`);
    const kept = doneSets(sets, fromExerciseId);
    const exercise = prescriptionFor(choice, Math.max(1, slot.sets - kept));
    if (options.scope !== "ROUTINE") return { kind: "SWAP", fromExerciseId, exercise, keptSets: kept, ...(options.scope ? { scope: options.scope } : {}) };
    if (!session.templateId) throw fail("ROUTINE_SWAP_NO_ROUTINE", "This workout has no routine to save into. It's swapped for today.");
    const names = await routineNames();
    const saved: SwapSaved[] = [];
    for (const templateId of [session.templateId, ...(options.alsoIn ?? []).filter((id) => id !== session.templateId)]) {
      const current = await resolveTemplateExercises(templateId as WorkoutTemplateId, "STANDARD");
      const primary = templateId === session.templateId;
      const name = names.get(templateId) ?? "This routine";
      if (!current.some((ex) => ex.exerciseId === fromExerciseId)) {
        if (primary) throw fail("ROUTINE_SWAP_NOT_IN", `${slot.name} isn't in ${name} now, so there's nothing to swap there. Nothing changed.`);
        continue;
      }
      if (current.some((ex) => ex.exerciseId === choice.exerciseId)) {
        if (primary) throw fail("ROUTINE_SWAP_DUPLICATE", `${choice.name} is already in ${name}. Nothing changed.`);
        continue;
      }
      const result = await saveRoutineEdit(templateId, { exercises: swapIntoRoutine(current, fromExerciseId, exercise) });
      saved.push({ templateId, name, eventId: result.eventId });
    }
    return { kind: "SWAP", fromExerciseId, exercise, keptSets: kept, scope: "ROUTINE", saved };
  });
}

/** "Workout A" for A, B and C; his own routine's name otherwise (archived ones included, for older records). */
async function routineNames(): Promise<Map<string, string>> {
  const custom = await getCustomTemplates({ includeArchived: true });
  return new Map([...Object.keys(WORKOUT_TEMPLATES).map((id) => [id, `Workout ${id}`] as const), ...custom.map((t) => [t.id, t.name] as const)]);
}

export interface SwapScopeOptions {
  /** "Workout A": the routine FROM NOW ON saves into. */
  routineName: string | null;
  /** Null when FROM NOW ON can be offered; otherwise the one line saying why it's today only. */
  todayOnlyBecause: string | null;
  /** His other routines (A, B, C, his own, home twins) that also have this exercise, for "Also in Workout B." */
  alsoIn: { templateId: string; name: string }[];
}

/** What the SWAP sheet's TODAY ONLY · FROM NOW ON row can offer for this exercise. */
export async function getSwapScopeOptions(sessionId: string, exerciseId: string): Promise<SwapScopeOptions> {
  const session = await db.workoutSessions.get(sessionId);
  if (!session?.templateId) return { routineName: null, todayOnlyBecause: "This workout has no routine, so a swap is for today.", alsoIn: [] };
  const [names, custom] = await Promise.all([routineNames(), getCustomTemplates()]);
  const routineName = names.get(session.templateId) ?? "This routine";
  const has = async (templateId: string) => (await resolveTemplateExercises(templateId as WorkoutTemplateId, "STANDARD")).some((ex) => ex.exerciseId === exerciseId);
  if (!(await has(session.templateId))) return { routineName, todayOnlyBecause: `Not in ${routineName}'s routine, so this swap is for today.`, alsoIn: [] };
  const others = [...Object.keys(WORKOUT_TEMPLATES), ...custom.map((t) => t.id)].filter((id) => id !== session.templateId);
  const alsoIn = [];
  for (const templateId of others) if (await has(templateId)) alsoIn.push({ templateId, name: names.get(templateId) ?? "A routine" });
  return { routineName, todayOnlyBecause: null, alsoIn };
}

/** UNDO under a FROM NOW ON swap: every routine it saved goes back, in one transaction. Today's swap stays. */
export function undoSwapSaved(saved: readonly SwapSaved[]): Promise<void> {
  return writeAtomically(["customWorkoutTemplates", "workoutSessions", "performedSets"], async () => {
    for (const s of [...saved].reverse()) await undoRoutineEdit(s.eventId);
  });
}

/** The saved routines of a swap event (for the UNDO line), or [] when it was today only. */
export async function getSwapSaved(eventId: string): Promise<SwapSaved[]> {
  const event = await db.events.get(eventId);
  const payload = event ? parseWorkoutPlanChangedPayload(event.payload) : null;
  return payload?.change.kind === "SWAP" ? payload.change.saved ?? [] : [];
}

/** Its unlogged sets leave today's plan; sets already logged stay. */
export function removeExerciseFromSession(sessionId: string, exerciseId: string): Promise<string> {
  return change(sessionId, (plan, sets) => {
    if (!plan.today.some((ex) => ex.exerciseId === exerciseId)) throw fail("WORKOUT_CHANGE_GONE", "That exercise isn't in this workout any more. Nothing changed.");
    if (plan.today.length === 1 && doneSets(sets, exerciseId) === 0) throw fail("WORKOUT_CHANGE_LAST", "That's the only exercise left. Add another first, or end the workout.");
    return { kind: "REMOVE", exerciseId, keptSets: doneSets(sets, exerciseId) };
  });
}

/**
 * GRAYSON-SUPERSETS-001 (PR B): DO NEXT (right after the exercise he's on, after its superset group) and DO LAST (the
 * end). The whole superset group moves. Only an exercise (a group) with no sets done that he isn't on can move.
 * Returns the event and where it was, for UNDO (`back`: the exercise it came after, or null when it was first).
 */
export type MovePlace = "NEXT" | "LAST";
export async function moveExerciseInSession(sessionId: string, exerciseId: string, place: MovePlace, currentExerciseId: string): Promise<{ eventId: string; back: string | null }> {
  let back: string | null = null;
  const eventId = await change(sessionId, (plan, sets) => {
    const groups = supersetGroups(plan.today);
    const groupOf = (id: string) => groups.findIndex((g) => g.some((ex) => ex.exerciseId === id));
    const at = groupOf(exerciseId), on = groupOf(currentExerciseId);
    if (at < 0) throw fail("WORKOUT_CHANGE_GONE", "That exercise isn't in this workout any more. Nothing changed.");
    const group = groups[at]!;
    if (at === on) throw fail("WORKOUT_MOVE_CURRENT", "That's the exercise you're on. Nothing changed.");
    if (group.some((ex) => doneSets(sets, ex.exerciseId) > 0)) throw fail("WORKOUT_MOVE_DONE", "Sets are done there already, so it stays where it is.");
    const target = place === "NEXT" ? on : groups.length - 1;
    if (target < 0) throw fail("WORKOUT_CHANGE_GONE", "That exercise isn't in this workout any more. Nothing changed.");
    if (place === "NEXT" ? at === on + 1 : at === groups.length - 1) throw fail("WORKOUT_MOVE_NOTHING", place === "NEXT" ? "It's already next. Nothing changed." : "It's already last. Nothing changed.");
    back = at === 0 ? null : groups[at - 1]!.at(-1)!.exerciseId;
    return { kind: "MOVE", exerciseId, afterExerciseId: groups[target]!.at(-1)!.exerciseId };
  });
  return { eventId, back };
}

/** UNDO of DO NEXT or DO LAST: the opposite move, back after the exercise it came after (or first). */
export function moveExerciseBack(sessionId: string, exerciseId: string, back: string | null): Promise<string> {
  return change(sessionId, (plan) => {
    if (!plan.today.some((ex) => ex.exerciseId === exerciseId)) throw fail("WORKOUT_CHANGE_GONE", "That exercise isn't in this workout any more. Nothing changed.");
    return { kind: "MOVE", exerciseId, afterExerciseId: back !== null && plan.today.some((ex) => ex.exerciseId === back) ? back : null };
  });
}

// ---- Suggestions ---------------------------------------------------------------------------------------------

const libraryById = new Map(EXERCISE_LIBRARY.map((ex) => [ex.id, ex]));
const libraryFor = (exerciseId: string) => libraryById.get(TEMPLATE_TO_LIBRARY_ID[exerciseId] ?? exerciseId);

/** GRAYSON-GYM-EQUIPMENT-001: library moves using equipment his gym doesn't have drop out of SWAP's picks; his own never do. */
function atMyGym(candidates: readonly SwapCandidate[]): SwapCandidate[] {
  const missing = new Set<string>(getMissingEquipment());
  return missing.size ? candidates.filter((c) => c.mine || !missing.has(c.equipment)) : [...candidates];
}

/** GRAYSON-EASY-ON-001: the joints he marked, as the ranker's tag; his own exercises carry none. */
function easyOnFor(candidates: readonly SwapCandidate[]): ((exerciseId: string) => readonly string[]) | undefined {
  const marked = new Set<string>(getEasyOnJoints());
  if (!marked.size) return undefined;
  const mine = new Set(candidates.filter((c) => c.mine).map((c) => c.exerciseId));
  return (id) => (mine.has(id) ? [] : easyOnHits(id, marked));
}

/** Every move he could swap to: his own, A/B/C's own movements, then the library (no twins by name). */
async function swapCandidates(): Promise<SwapCandidate[]> {
  const [mine, choices] = await Promise.all([getCustomExercises(), getRoutineExerciseChoices()]);
  const own = new Map(mine.map((ex) => [ex.id, ex]));
  return choices.flatMap((c) => {
    const custom = own.get(c.exerciseId);
    const library = libraryFor(c.exerciseId);
    const muscleGroup = custom?.muscleGroup ?? library?.muscleGroup;
    const equipment = custom?.equipment ?? library?.equipment;
    return muscleGroup && equipment ? [{ exerciseId: c.exerciseId, name: c.name, muscleGroup, equipment, repRangeLow: c.repRangeLow, repRangeHigh: c.repRangeHigh, incrementLbs: c.incrementLbs, mine: c.mine, ...(c.measure ? { measure: c.measure, targetSec: c.targetSec } : {}) }] : [];
  });
}

/** His most recent working set per exercise (any routine), skipping retracted ones. */
async function lastByExercise(): Promise<Map<string, { weight: number; reps: number; at: string }>> {
  const [sets, undone] = await Promise.all([db.performedSets.toArray().then((rows) => shiftMovedSets(rows as unknown as PerformedSet[])), getUndoneSetIds()]);
  const last = new Map<string, { weight: number; reps: number; at: string }>();
  for (const s of sets) {
    if (undone.has(s.id) || !countsTowardBest(s) || s.substitutedName) continue;
    const seen = last.get(s.exerciseId);
    if (!seen || s.recordedAt > seen.at) last.set(s.exerciseId, { weight: s.weight, reps: s.reps, at: s.recordedAt });
  }
  return last;
}

export interface SwapOptions { muscleGroup: string | null; suggestions: SwapSuggestion[] }

/** Three moves for the same muscle group, ranked by equipment he's used in the last 60 days, each with his last numbers. */
export async function getSwapSuggestions(sessionId: string, exerciseId: string, now = new Date()): Promise<SwapOptions> {
  const session = await db.workoutSessions.get(sessionId);
  if (!session) return { muscleGroup: null, suggestions: [] };
  const [candidates, last, plan] = await Promise.all([swapCandidates(), lastByExercise(), getWorkoutPlan(session)]);
  const muscleGroup = candidates.find((c) => c.exerciseId === exerciseId)?.muscleGroup ?? libraryFor(exerciseId)?.muscleGroup ?? null;
  if (!muscleGroup) return { muscleGroup: null, suggestions: [] };
  const since = new Date(now.getTime() - RECENT_EQUIPMENT_DAYS * 86_400_000).toISOString();
  const equipmentOf = new Map(candidates.map((c) => [c.exerciseId, c.equipment]));
  const recentEquipment = new Set([...last].filter(([, l]) => l.at >= since).flatMap(([id]) => (equipmentOf.has(id) ? [equipmentOf.get(id)!] : [])));
  const inPlan = new Set(plan.today.map((ex) => ex.exerciseId));
  return { muscleGroup, suggestions: rankSwapSuggestions({ muscleGroup, candidates: atMyGym(candidates), exclude: inPlan, recentEquipment, lastByExercise: last, easyOn: easyOnFor(candidates) }) };
}

/** ADD EXERCISE: the three he did most recently (not already in today's plan), then everything, his own first. */
export async function getAddChoices(sessionId: string): Promise<{ recent: RoutineExerciseChoice[]; all: RoutineExerciseChoice[] }> {
  const session = await db.workoutSessions.get(sessionId);
  const [all, last, plan] = await Promise.all([getRoutineExerciseChoices(), lastByExercise(), session ? getWorkoutPlan(session) : null]);
  const inPlan = new Set(plan?.today.map((ex) => ex.exerciseId) ?? []);
  const open = all.filter((c) => !inPlan.has(c.exerciseId));
  const recent = open.filter((c) => last.has(c.exerciseId)).sort((a, b) => last.get(b.exerciseId)!.at.localeCompare(last.get(a.exerciseId)!.at)).slice(0, 3);
  return { recent, all: open };
}

/** "Last: 135 lb × 10" for a pick with history, any routine. */
export async function getLastNumbers(): Promise<Map<string, { weight: number; reps: number; at: string }>> {
  return lastByExercise();
}

// ---- The question at the end --------------------------------------------------------------------------------------

/**
 * What KEEP FOR NEXT TIME would save for a finished workout: the routine with today's adds, swaps and removals, in the
 * order done. Null when nothing differs (no question is asked).
 */
export async function getChangesToKeep(sessionId: string): Promise<ExercisePrescription[] | null> {
  const session = await getEffectiveWorkoutSession(sessionId);
  // A one-off has no routine to keep changes in; it offers SAVE AS ROUTINE instead.
  if (!session || session.sessionType === "RECOVERY" || !session.templateId) return null;
  // GRAYSON-SWAP-SCOPE-001: only the changes he didn't decide at the swap. A saved swap he has undone counts as today only.
  const [point, events, entries, sets] = await Promise.all([getSessionRoutinePoint(session), planEvents(), getRoutineEditEntries(), liveSets(sessionId)]);
  const routineBase = await resolveTemplateExercises(session.templateId as WorkoutTemplateId, "STANDARD", point);
  const undone = new Set(entries.flatMap((e) => (e.payload.undoesEventId ? [e.payload.undoesEventId] : [])));
  return routineStillToAsk(routineBase, sessionPlanChanges(events, sessionId, parseWorkoutPlanChangedPayload), sets, (s) => !undone.has(s.eventId));
}

/** KEEP FOR NEXT TIME: saves through ROUTINE-EDIT-001's command (UNDO there; the programme stays in step). */
export async function keepWorkoutChanges(sessionId: string): Promise<RoutineEditResult> {
  const session = await getEffectiveWorkoutSession(sessionId);
  if (!session || session.status === "ACTIVE") throw fail("WORKOUT_NOT_FINISHED", "Finish the workout first.");
  const exercises = await getChangesToKeep(sessionId);
  if (!exercises) throw fail("ROUTINE_NO_CHANGE", "Nothing changed.");
  return saveRoutineEdit(session.templateId!, { exercises });
}

// ---- GRAYSON-ONE-OFF-001: an empty workout saved as a routine -------------------------------------------------------

/** "Arms · Nov 25": the main muscle groups (by sets done, at most two), then the day it was done. */
export function oneOffRoutineName(groups: readonly string[], startedAt: string): string {
  const date = new Date(startedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return groups.length ? `${groups.slice(0, 2).join(" & ")} · ${date}` : `Workout · ${date}`;
}

export interface OneOffRoutineDraft { name: string; exercises: ExercisePrescription[] }

/**
 * What SAVE AS ROUTINE would save for a finished one-off: each exercise he did, in the order done, with the working
 * sets he did, its rep range, and his remembered rest. Null when nothing was logged.
 */
export async function getOneOffRoutineDraft(sessionId: string): Promise<OneOffRoutineDraft | null> {
  const session = await getEffectiveWorkoutSession(sessionId);
  if (!session || session.templateId || session.sessionType === "RECOVERY") return null;
  const [plan, sets, candidates] = await Promise.all([getWorkoutPlan(session), liveSets(sessionId), swapCandidates()]);
  const working = sets.filter((s) => isWorkingSet(s) && s.setKind !== "DROP" && !s.substitutedName)
    .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt) || (a.seq ?? 0) - (b.seq ?? 0));
  const order: string[] = [];
  const count = new Map<string, number>();
  for (const s of working) { if (!count.has(s.exerciseId)) order.push(s.exerciseId); count.set(s.exerciseId, (count.get(s.exerciseId) ?? 0) + 1); }
  const exercises = order.flatMap((id) => {
    const ex = plan.today.find((e) => e.exerciseId === id);
    if (!ex) return [];
    const rest = hasRememberedRest(id) ? restSecondsFor(id) : undefined;
    const { supersetWithNext: _s, restSeconds: _r, ...rest_ } = ex;
    return [{ ...rest_, sets: Math.min(10, count.get(id)!), ...(rest !== undefined ? { restSeconds: rest } : {}) }];
  });
  if (!exercises.length) return null;
  const groupSets = new Map<string, number>();
  for (const ex of exercises) {
    const group = candidates.find((c) => c.exerciseId === ex.exerciseId)?.muscleGroup;
    if (group) groupSets.set(group, (groupSets.get(group) ?? 0) + ex.sets);
  }
  const groups = [...groupSets].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([g]) => g);
  return { name: oneOffRoutineName(groups, session.startedAt), exercises };
}

/** SAVE AS ROUTINE: a new routine of his own (not added to his programme). UNDO archives it. */
export async function saveSessionAsRoutine(sessionId: string, name: string): Promise<{ templateId: string }> {
  const session = await getEffectiveWorkoutSession(sessionId);
  if (!session || session.status === "ACTIVE") throw fail("WORKOUT_NOT_FINISHED", "Finish the workout first.");
  if (session.templateId) throw fail("ONE_OFF_HAS_ROUTINE", "This workout already has a routine. Change it with EDIT instead.");
  const draft = await getOneOffRoutineDraft(sessionId);
  if (!draft) throw fail("ONE_OFF_EMPTY", "Nothing was logged, so there's nothing to save.");
  const template = await createCustomTemplate({ name: name.trim() || draft.name, exercises: draft.exercises });
  return { templateId: template.id };
}

/**
 * GRAYSON-BLOCK-CYCLE-001: the best same-muscle move for an exercise outside a workout (the block review's swap), by
 * the same ranker as SWAP. Null when the exercise has no muscle group on file or nothing else fits.
 */
export async function getSameMuscleMove(exerciseId: string, exclude: ReadonlySet<string>, now = new Date()): Promise<SwapSuggestion | null> {
  return (await getRoutineSwapOptions(exerciseId, exclude, now))[0] ?? null;
}

export async function getRoutineSwapOptions(exerciseId: string, exclude: ReadonlySet<string>, now = new Date()): Promise<SwapSuggestion[]> {
  const [candidates, last] = await Promise.all([swapCandidates(), lastByExercise()]);
  const muscleGroup = candidates.find((c) => c.exerciseId === exerciseId)?.muscleGroup ?? libraryFor(exerciseId)?.muscleGroup ?? null;
  if (!muscleGroup) return [];
  const since = new Date(now.getTime() - RECENT_EQUIPMENT_DAYS * 86_400_000).toISOString();
  const equipmentOf = new Map(candidates.map((c) => [c.exerciseId, c.equipment]));
  const recentEquipment = new Set([...last].filter(([, l]) => l.at >= since).flatMap(([id]) => (equipmentOf.has(id) ? [equipmentOf.get(id)!] : [])));
  return rankSwapSuggestions({ muscleGroup, candidates: atMyGym(candidates), exclude: new Set([...exclude, exerciseId]), recentEquipment, lastByExercise: last, easyOn: easyOnFor(candidates) });
}

/** The muscle group on file for an exercise (his own, A/B/C's via the library, or the library's). */
export async function muscleGroupOf(exerciseId: string): Promise<string | null> {
  const candidates = await swapCandidates();
  return candidates.find((c) => c.exerciseId === exerciseId)?.muscleGroup ?? libraryFor(exerciseId)?.muscleGroup ?? null;
}
