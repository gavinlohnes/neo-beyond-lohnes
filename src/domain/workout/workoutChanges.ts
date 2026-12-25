// Domain layer must not import React, Dexie, or UI code.
import type { DomainEvent } from "../common/types";
import type { ExercisePrescription } from "./types";

/**
 * GRAYSON-WORKOUT-CHANGES-001 (Gavin, 2026-11-25): ADD EXERCISE, SWAP and REMOVE on the live workout, then one
 * question at the end: keep these changes for next time?
 *
 * Each change is a `WORKOUT_PLAN_CHANGED` event under the session's lived day (USER). Today's plan is the routine as
 * the workout started, with every change applied in order. Nothing changes the routine until he taps KEEP FOR NEXT
 * TIME, which saves through ROUTINE-EDIT-001's command.
 */
export type WorkoutPlanChange =
  | { kind: "ADD"; exercise: ExercisePrescription }
  /**
   * `keptSets`: sets of the old exercise already done today, which stay today (0: it leaves today's plan).
   * GRAYSON-SWAP-SCOPE-001 (L11): `scope` is his choice at the swap. TODAY: today only. ROUTINE: saved into the routine
   * at once (`saved`: each routine's ROUTINE_EDITED event). Absent (before L11): undecided, asked on the end card.
   */
  | { kind: "SWAP"; fromExerciseId: string; exercise: ExercisePrescription; keptSets: number; scope?: SwapScope; saved?: SwapSaved[] }
  | { kind: "REMOVE"; exerciseId: string; keptSets: number }
  /**
   * GRAYSON-SUPERSETS-001 (PR B): DO NEXT and DO LAST. Today's order only: the exercise (its whole superset group) goes
   * right after `afterExerciseId` (after that exercise's group), or first when null. An id no longer in today's plan is
   * ignored. The routine changes only on KEEP FOR NEXT TIME, by the order done.
   */
  | { kind: "MOVE"; exerciseId: string; afterExerciseId: string | null };

export type SwapScope = "TODAY" | "ROUTINE";
/** A routine FROM NOW ON saved into: its id, its name then (for History), and the ROUTINE_EDITED event UNDO reverses. */
export interface SwapSaved { templateId: string; name: string; eventId: string }

export interface WorkoutPlanChangedPayload {
  commandId: string;
  sessionId: string;
  change: WorkoutPlanChange;
}

export interface WorkoutPlanState {
  /** What today's workout prescribes now. */
  today: ExercisePrescription[];
  /** The routine with the same changes (exercises removed or swapped away are gone), in plan order. */
  routine: ExercisePrescription[];
  changes: number;
}

const byOrder = (a: DomainEvent, b: DomainEvent) => (a.seq ?? Number.MAX_SAFE_INTEGER) - (b.seq ?? Number.MAX_SAFE_INTEGER) || a.recordedAt.localeCompare(b.recordedAt);

export function sessionPlanChanges(events: readonly DomainEvent[], sessionId: string, parse: (payload: unknown) => WorkoutPlanChangedPayload | null): WorkoutPlanChange[] {
  return events
    .filter((event) => event.type === "WORKOUT_PLAN_CHANGED" && event.source === "USER")
    .sort(byOrder)
    .flatMap((event) => {
      const payload = parse(event.payload);
      return payload && payload.sessionId === sessionId ? [payload.change] : [];
    });
}

/**
 * Pure: today's plan and the routine KEEP would save. `todayBase` is the workout's prescription as it started (REDUCED
 * already sliced); `routineBase` is the full routine as it started. A swap takes the slot (in both); an exercise with
 * sets already done stays today at the sets done, and leaves the routine.
 */
export function projectWorkoutPlan(todayBase: readonly ExercisePrescription[], routineBase: readonly ExercisePrescription[], changes: readonly WorkoutPlanChange[]): WorkoutPlanState {
  // GRAYSON-SUPERSETS-001 (PR B): a flag a REDUCED cut left on today's last exercise pairs nothing, even after a move.
  let today = tidy(todayBase.map((ex) => ({ ...ex })));
  let routine = routineBase.map((ex) => ({ ...ex }));
  for (const change of changes) {
    if (change.kind === "MOVE") {
      today = moveGroup(tidy(today), change.exerciseId, change.afterExerciseId);
    } else if (change.kind === "ADD") {
      if (!today.some((ex) => ex.exerciseId === change.exercise.exerciseId)) today.push({ ...change.exercise });
      if (!routine.some((ex) => ex.exerciseId === change.exercise.exerciseId)) routine.push({ ...change.exercise });
    } else if (change.kind === "SWAP") {
      today = swapIn(today, change.fromExerciseId, change.exercise, change.keptSets);
      // The old exercise may already have left the routine (swapped once after a logged set, then again): the new one
      // still joins it (review of #732).
      routine = routine.some((ex) => ex.exerciseId === change.fromExerciseId)
        ? swapIn(routine, change.fromExerciseId, change.exercise, 0, true)
        : routine.some((ex) => ex.exerciseId === change.exercise.exerciseId) ? routine : [...routine, { ...change.exercise }];
    } else {
      // GRAYSON-SUPERSETS-001 (PR K): the exercise paired with the one removed loses its pair, so it never pairs with
      // whatever comes next instead. Today keeps the pair while the removed one stays for its sets done.
      if (change.keptSets === 0) today = unpairBefore(today, change.exerciseId);
      today = today.flatMap((ex) => (ex.exerciseId !== change.exerciseId ? [ex] : change.keptSets > 0 ? [{ ...ex, sets: change.keptSets, supersetWithNext: undefined }] : []));
      routine = unpairBefore(routine, change.exerciseId).filter((ex) => ex.exerciseId !== change.exerciseId);
    }
  }
  return { today: tidy(today), routine: tidy(routine), changes: changes.length };
}

function swapIn(list: ExercisePrescription[], fromId: string, exercise: ExercisePrescription, keptSets: number, routine = false): ExercisePrescription[] {
  const index = list.findIndex((ex) => ex.exerciseId === fromId);
  if (index < 0 || list.some((ex) => ex.exerciseId === exercise.exerciseId)) return list;
  const slot = list[index]!;
  // In the routine the new exercise keeps the slot's own sets and rest (a REDUCED day's two sets aren't the routine's).
  const incoming: ExercisePrescription = { ...exercise, ...(routine ? { sets: slot.sets } : {}),
    ...(slot.restSeconds !== undefined ? { restSeconds: slot.restSeconds } : {}), ...(slot.supersetWithNext ? { supersetWithNext: true } : {}) };
  const next = [...list];
  if (keptSets > 0) next.splice(index, 1, { ...slot, sets: keptSets, supersetWithNext: undefined }, incoming);
  else next.splice(index, 1, incoming);
  return next;
}

/** The exercise just before `exerciseId`, when it's paired with it, without its pair. */
function unpairBefore(list: ExercisePrescription[], exerciseId: string): ExercisePrescription[] {
  const index = list.findIndex((ex) => ex.exerciseId === exerciseId);
  if (index < 1 || !list[index - 1]!.supersetWithNext) return list;
  const next = [...list];
  next[index - 1] = { ...next[index - 1]!, supersetWithNext: undefined };
  return next;
}

/**
 * GRAYSON-SUPERSETS-001 (PR K): the list cut into superset groups (an exercise with `supersetWithNext` and the one after
 * it, chained for a circuit) and single exercises, in order.
 */
export function supersetGroups<T extends { supersetWithNext?: boolean | undefined }>(list: readonly T[]): T[][] {
  const groups: T[][] = [];
  let current: T[] = [];
  list.forEach((ex, i) => {
    current.push(ex);
    if (!(ex.supersetWithNext && i < list.length - 1)) { groups.push(current); current = []; }
  });
  return groups;
}

/**
 * GRAYSON-SUPERSETS-001 (PR B): the list with the group holding `exerciseId` moved to right after the group holding
 * `afterExerciseId` (first when null), so nothing lands inside a group. Unchanged when either id isn't in the list or
 * both are in the same group.
 */
export function moveGroup<T extends { exerciseId: string; supersetWithNext?: boolean | undefined }>(list: readonly T[], exerciseId: string, afterExerciseId: string | null): T[] {
  const groups = supersetGroups(list);
  const has = (id: string) => (group: T[]) => group.some((ex) => ex.exerciseId === id);
  const from = groups.findIndex(has(exerciseId));
  if (from < 0 || (afterExerciseId !== null && has(afterExerciseId)(groups[from]!))) return [...list];
  const rest = groups.filter((_, i) => i !== from);
  const after = afterExerciseId === null ? -1 : rest.findIndex(has(afterExerciseId));
  if (afterExerciseId !== null && after < 0) return [...list];
  rest.splice(after + 1, 0, groups[from]!);
  return rest.flat();
}

function tidy(list: ExercisePrescription[]): ExercisePrescription[] {
  return list.map((ex, i) => {
    const { supersetWithNext, ...rest } = ex;
    return supersetWithNext && i < list.length - 1 ? { ...rest, supersetWithNext: true } : rest;
  });
}

/**
 * The routine KEEP FOR NEXT TIME saves: the exercises done, in the order done (first working set), then the ones not
 * done, in plan order. Null when nothing differs from the routine as it started (no question at the end).
 * GRAYSON-SUPERSETS-001 (PR K): a superset group moves as one, in the routine's own order inside it, placed where its
 * first done exercise falls. So skipping a partner, or doing the two around a jump, never saves a pair he didn't make.
 */
export function routineToKeep(routineBase: readonly ExercisePrescription[], state: WorkoutPlanState, sets: readonly { exerciseId: string; recordedAt: string; seq?: number; skipped?: boolean; setKind?: string }[]): ExercisePrescription[] | null {
  // First working set per exercise, by time then event sequence (sets logged in the same millisecond keep their order).
  const first = new Map<string, number>();
  const ordered = sets.filter((set) => !set.skipped && set.setKind !== "WARMUP")
    .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt) || (a.seq ?? 0) - (b.seq ?? 0));
  ordered.forEach((set, i) => { if (!first.has(set.exerciseId)) first.set(set.exerciseId, i); });
  const groups = supersetGroups(state.routine);
  const firstOf = (group: ExercisePrescription[]) => Math.min(...group.map((ex) => first.get(ex.exerciseId) ?? Number.POSITIVE_INFINITY));
  const done = groups.filter((group) => Number.isFinite(firstOf(group))).sort((a, b) => firstOf(a) - firstOf(b));
  const kept = tidy([...done, ...groups.filter((group) => !Number.isFinite(firstOf(group)))].flat());
  if (kept.length === 0) return null;
  return JSON.stringify(kept) === JSON.stringify(tidy(routineBase.map((ex) => ({ ...ex })))) ? null : kept;
}

/** GRAYSON-SWAP-SCOPE-001: a routine with one exercise swapped in its slot, keeping the slot's sets, rest and superset. */
export function swapIntoRoutine(list: readonly ExercisePrescription[], fromExerciseId: string, exercise: ExercisePrescription): ExercisePrescription[] {
  return tidy(swapIn(list.map((ex) => ({ ...ex })), fromExerciseId, exercise, 0, true));
}

/**
 * GRAYSON-SWAP-SCOPE-001: the routine the end card's KEEP would save, counting only the changes he hasn't decided. A
 * swap chosen TODAY ONLY leaves the routine alone (its new exercise's sets stand in for the old one's place in the
 * order); a swap saved FROM NOW ON is already in the routine, so it's in the baseline too. A saved swap he has since
 * undone (`standing` false) counts as today only. Adds, removals, undecided swaps and order still ask. Null: nothing
 * to ask.
 */
export function routineStillToAsk(
  routineBase: readonly ExercisePrescription[],
  changes: readonly WorkoutPlanChange[],
  sets: readonly { exerciseId: string; recordedAt: string; seq?: number; skipped?: boolean; setKind?: string }[],
  standing: (saved: SwapSaved) => boolean,
): ExercisePrescription[] | null {
  // A today-only swap of an exercise that is only in the routine through an undecided change (added today, or swapped
  // in without a choice) isn't a decision about the routine: it carries on as undecided, so KEEP saves what he did, not
  // the move he swapped away (review of #812).
  const pending = new Set<string>();
  const undecidedToday = new Set<WorkoutPlanChange>();
  for (const c of changes) {
    if (c.kind === "ADD") pending.add(c.exercise.exerciseId);
    else if (c.kind === "REMOVE") pending.delete(c.exerciseId);
    else if (c.kind === "MOVE") continue; // today's order only: what KEEP saves follows the order done
    else if (c.scope === undefined || (c.scope === "TODAY" && pending.has(c.fromExerciseId))) {
      if (c.scope === "TODAY") undecidedToday.add(c);
      pending.delete(c.fromExerciseId);
      pending.add(c.exercise.exerciseId);
    }
  }
  const decided = (c: WorkoutPlanChange) => c.kind === "SWAP" && c.scope !== undefined && !undecidedToday.has(c);
  const savedNow = (c: WorkoutPlanChange) => c.kind === "SWAP" && c.scope === "ROUTINE" && (c.saved ?? []).some(standing);
  const forRoutine = changes.filter((c) => !decided(c) || savedNow(c));
  const baseline = projectWorkoutPlan(routineBase, routineBase, changes.filter(savedNow)).routine;
  const state = projectWorkoutPlan(routineBase, routineBase, forRoutine);
  // A today-only swap's new exercise takes the old one's place in the order done (in order, so a chain unwinds to the
  // first exercise).
  const alias = new Map<string, string>();
  for (const c of changes) {
    if (c.kind === "SWAP" && decided(c) && !savedNow(c)) alias.set(c.exercise.exerciseId, alias.get(c.fromExerciseId) ?? c.fromExerciseId);
  }
  const mapped = sets.map((s) => (alias.has(s.exerciseId) ? { ...s, exerciseId: alias.get(s.exerciseId)! } : s));
  return routineToKeep(baseline, state, mapped);
}

/** One swap suggestion: same muscle, with his last numbers when he has them. */
export interface SwapCandidate {
  exerciseId: string;
  name: string;
  muscleGroup: string;
  equipment: string;
  repRangeLow: number;
  repRangeHigh: number;
  incrementLbs: number;
  mine: boolean;
  measure?: "TIME" | undefined;
  targetSec?: number | undefined;
}
export interface SwapSuggestion extends SwapCandidate {
  last: { weight: number; reps: number; at: string } | null;
  /** GRAYSON-EASY-ON-001: the joints he marked that this move asks a lot of; absent or empty = none. */
  easyOn?: readonly string[] | undefined;
}

/**
 * Pure ranker: three moves for the same muscle group, not already in today's plan. Ranked by equipment he has logged
 * working sets with in the last 60 days, then by how recently he did the move itself, then his own before the
 * library, then name. GRAYSON-EASY-ON-001: with `easyOn` (a move's marked joints), moves that ask a lot of one come
 * after every other; without it the order is as before.
 */
export function rankSwapSuggestions(input: {
  muscleGroup: string;
  candidates: readonly SwapCandidate[];
  exclude: ReadonlySet<string>;
  recentEquipment: ReadonlySet<string>;
  lastByExercise: ReadonlyMap<string, { weight: number; reps: number; at: string }>;
  limit?: number;
  easyOn?: ((exerciseId: string) => readonly string[]) | undefined;
}): SwapSuggestion[] {
  const hits = (id: string) => input.easyOn?.(id) ?? [];
  return input.candidates
    .filter((c) => c.muscleGroup === input.muscleGroup && !input.exclude.has(c.exerciseId))
    .map((c) => {
      const easyOn = hits(c.exerciseId);
      return { ...c, last: input.lastByExercise.get(c.exerciseId) ?? null, ...(easyOn.length ? { easyOn } : {}) };
    })
    .sort((a, b) => Number((a.easyOn?.length ?? 0) > 0) - Number((b.easyOn?.length ?? 0) > 0)
      || Number(input.recentEquipment.has(b.equipment)) - Number(input.recentEquipment.has(a.equipment))
      || (b.last?.at ?? "").localeCompare(a.last?.at ?? "")
      || Number(b.mine) - Number(a.mine)
      || a.name.localeCompare(b.name))
    .slice(0, input.limit ?? 3);
}
