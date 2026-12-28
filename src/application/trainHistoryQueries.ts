import { plausibleWorkoutMinutes } from "../domain/workout/workoutTime";
import { newestStandingFix, projectSetFixes, type SetFixEntry } from "../domain/workout/setFixes";
import { newestStandingSessionFix, type SessionFixProjection } from "../domain/workout/sessionFixes";
import { countsTowardBest, isWorkingSet } from "../domain/workout/types";
import { estimatedOneRepMax } from "../engine/blockReview";
import { db } from "../persistence/db";
import type { BeyondDay, WorkoutSession } from "../domain/common/types";
import type { PerformedSet, SetKind, WorkoutTemplateId } from "../domain/workout/types";
import { getPerformedSets, getSetFixEvents, getUndoneSetIds } from "./trainQueries";
import { byLoggedOrder, getAllRecords, type PersonalRecord } from "./personalRecordQueries";
import { getExerciseNames } from "./exerciseLibraryQueries";
import { getEffectiveWorkoutSession, getEffectiveWorkoutSessions, getSessionFixes } from "./effectiveSessions";

/**
 * ULTIMATE-FOUNDATION-002 (Training Record, owner-approved 2026-10-17):
 * read-only views of TRAIN's own history — the session list, one session's
 * record, and a lift's recent sessions. Nothing is stored and nothing here
 * reaches the Engine; every figure is derived from performedSets and
 * SET_UNDONE events on each read, so an undo disappears on the next read.
 */

/**
 * The one volume rule: weight × reps over non-skipped sets. Callers pass
 * sets with undone sets already removed (getPerformedSets does this).
 * Substitutes count — they are work performed, even though RECORDS and the
 * strength curve treat them as a different lift.
 */
export function workoutVolumeLbs(sets: readonly Pick<PerformedSet, "weight" | "reps" | "skipped" | "setKind">[]): number {
  return sets.filter((s) => isWorkingSet(s)).reduce((sum, s) => sum + s.weight * s.reps, 0);
}

type StrengthSessionType = "STANDARD" | "REDUCED";
type HistoryStatus = "COMPLETED" | "PARTIAL" | "ABANDONED";

export interface TrainingHistoryEntry {
  id: string;
  beyondDayId: string;
  templateId: WorkoutTemplateId;
  sessionType: StrengthSessionType;
  /** The real status — ABANDONED is never shown as finished. */
  status: HistoryStatus;
  startedAt: string;
  /** null when endedAt is missing; never derived from "now". */
  durationMinutes: number | null;
  displayDurationMinutes?: number | null;
  workingSetCount: number;
  skippedSetCount: number;
  volumeLbs: number;
  recordCount: number;
  programmeForm?: "HOME" | "SHORT";
  /** GRAYSON-OLD-RECORDS-001 L9b: its end (null when missing), so EDIT WORKOUT can show it. */
  endedAt?: string;
  /** GRAYSON-OLD-RECORDS-001 L9b: its start, end or lived day was changed (and still stands). */
  moved?: boolean;
  /** GRAYSON-OLD-RECORDS-001 L9b: the newest standing whole-workout fix, which UNDO cancels. */
  newestSessionFixEventId?: string;
  /** GRAYSON-OLD-RECORDS-001 L9c: logged after the fact. */
  loggedLater?: boolean;
  /** The lived day it belongs to (after any move), so History labels it by his night; absent when the day can't be read. */
  livedDay?: LivedDay;
}

/** What History needs of a lived day to label a workout by it. */
export type LivedDay = Pick<BeyondDay, "startedAt" | "workContext">;

/** The lived days behind these day ids; a day that can't be read is left out, and History falls back to the calendar date. */
async function getLivedDays(dayIds: Iterable<string>): Promise<Map<string, LivedDay>> {
  const ids = [...new Set(dayIds)];
  if (ids.length === 0) return new Map();
  const days = await db.beyondDays.bulkGet(ids);
  return new Map(days.flatMap((d) => (d ? [[d.id, { startedAt: d.startedAt, workContext: d.workContext }] as const] : [])));
}

function isHistorySession(s: WorkoutSession): s is WorkoutSession & { sessionType: StrengthSessionType; status: HistoryStatus } {
  // The same rule as getRecentStrengthSessions: strength sessions only, ACTIVE excluded.
  return (s.sessionType === "STANDARD" || s.sessionType === "REDUCED") && s.status !== "ACTIVE";
}

async function countedSetsBySession(): Promise<Map<string, PerformedSet[]>> {
  const [sets, undone] = await Promise.all([db.performedSets.toArray(), getUndoneSetIds()]);
  const bySession = new Map<string, PerformedSet[]>();
  for (const set of sets as unknown as PerformedSet[]) {
    if (undone.has(set.id)) continue;
    const list = bySession.get(set.sessionId) ?? [];
    list.push(set);
    bySession.set(set.sessionId, list);
  }
  return bySession;
}

/** GRAYSON-OLD-RECORDS-001 L9c: workouts logged after the fact (each has one WORKOUT_BACKLOGGED fact). */
export async function getBackloggedSessionIds(): Promise<Set<string>> {
  const events = await db.events.where("type").equals("WORKOUT_BACKLOGGED").toArray();
  return new Set(events.flatMap((e) => { const id = (e.payload as { sessionId?: unknown } | null)?.sessionId; return typeof id === "string" ? [id] : []; }));
}

function toEntry(session: WorkoutSession & { sessionType: StrengthSessionType; status: HistoryStatus }, sets: readonly PerformedSet[], recordCount: number, fixes?: SessionFixProjection, backlogged?: ReadonlySet<string>, livedDays?: ReadonlyMap<string, LivedDay>): TrainingHistoryEntry {
  const livedDay = livedDays?.get(session.beyondDayId);
  const newestFix = fixes ? newestStandingSessionFix(fixes, session.id) : null;
  const workingSetCount = sets.filter(isWorkingSet).length;
  return {
    id: session.id,
    beyondDayId: session.beyondDayId,
    templateId: session.templateId as WorkoutTemplateId,
    sessionType: session.sessionType,
    status: session.status,
    startedAt: session.startedAt,
    durationMinutes: session.endedAt
      ? Math.max(0, Math.round((Date.parse(session.endedAt) - Date.parse(session.startedAt)) / 60_000))
      : null,
    displayDurationMinutes: plausibleWorkoutMinutes(session.startedAt, session.endedAt, workingSetCount),
    workingSetCount,
    skippedSetCount: sets.filter((s) => s.skipped).length,
    volumeLbs: workoutVolumeLbs(sets),
    recordCount,
    ...(session.programmeContext?.form ? { programmeForm: session.programmeContext.form } : {}),
    ...(session.endedAt ? { endedAt: session.endedAt } : {}),
    ...(fixes?.moved.has(session.id) ? { moved: true } : {}),
    ...(newestFix ? { newestSessionFixEventId: newestFix.eventId } : {}),
    ...(backlogged?.has(session.id) ? { loggedLater: true } : {}),
    ...(livedDay ? { livedDay } : {}),
  };
}

/** Every strength session that is no longer in progress, newest first. */
export async function getTrainingHistory(): Promise<TrainingHistoryEntry[]> {
  return (await getHistoryWithSets()).history;
}

export async function getHistoryWithSets() {
  const [sessions, setsBySession, records, fixes, backlogged] = await Promise.all([getEffectiveWorkoutSessions(), countedSetsBySession(), getAllRecords(), getSessionFixes(), getBackloggedSessionIds()]);
  const recordCounts = new Map<string, number>();
  for (const r of records) recordCounts.set(r.sessionId, (recordCounts.get(r.sessionId) ?? 0) + 1);
  const history = sessions.filter(isHistorySession);
  const livedDays = await getLivedDays(history.map((s) => s.beyondDayId));
  const entries = history
    .sort((a, b) => (b.endedAt ?? b.startedAt).localeCompare(a.endedAt ?? a.startedAt))
    .map((s) => toEntry(s, setsBySession.get(s.id) ?? [], recordCounts.get(s.id) ?? 0, fixes, backlogged, livedDays));
  return { history: entries, setsBySession };
}

/** The latest saved strength workout for exactly this routine. */
export async function getLastRoutineSession(templateId: WorkoutTemplateId): Promise<WorkoutSessionRecord | null> {
  const sessions = (await getEffectiveWorkoutSessions()).filter((session) => session.templateId === templateId);
  const latest = sessions
    .filter((session) => isHistorySession(session) && (session.status === "COMPLETED" || session.status === "PARTIAL"))
    .sort((a, b) => (b.endedAt ?? b.startedAt).localeCompare(a.endedAt ?? a.startedAt))[0];
  return latest ? getWorkoutSessionRecord(latest.id) : null;
}

export interface SessionRecordSet {
  id: string;
  setNumber: number;
  weight: number;
  reps: number;
  skipped: boolean;
  substitutedName?: string;
  record?: PersonalRecord;
  setKind?: PerformedSet["setKind"];
  repsInReserve?: number;
  /** GRAYSON-SET-TYPES-001: a timed set's hold. */
  durationSec?: number;
  /** GRAYSON-TRAIN-EDIT-001: this set's fixes, oldest first (corrections, an add, a removal put back). */
  fixes?: SetFixEntry[];
  /** GRAYSON-TRAIN-EDIT-001: the newest standing fix, which Undo / Put it back cancels. */
  newestFixEventId?: string;
}

/** GRAYSON-TRAIN-EDIT-001: a removed set, still stored, offered back with "Put it back". */
export interface SessionRecordRemovedSet {
  id: string;
  setNumber: number;
  weight: number;
  reps: number;
  skipped: boolean;
  setKind?: PerformedSet["setKind"];
  removalEventId: string;
  removedAt: string;
}

export interface SessionRecordExercise {
  exerciseId: string;
  name: string;
  sets: SessionRecordSet[];
  /** GRAYSON-TRAIN-EDIT-001: removed sets of this exercise. */
  removed?: SessionRecordRemovedSet[];
}

export interface WorkoutSessionRecord {
  entry: TrainingHistoryEntry;
  /** In the order each exercise was first logged; sets within it in logged order. */
  exercises: SessionRecordExercise[];
}

/** One history session's sets, records and volume; null when it isn't a history session. */
export async function getWorkoutSessionRecord(sessionId: string): Promise<WorkoutSessionRecord | null> {
  const session = await getEffectiveWorkoutSession(sessionId);
  if (!session || !isHistorySession(session)) return null;
  const [performed, records, names, fixEvents, rawRows, sessionFixes] = await Promise.all([
    getPerformedSets(sessionId), getAllRecords(), getExerciseNames(), getSetFixEvents(),
    db.performedSets.where("sessionId").equals(sessionId).toArray(), getSessionFixes(),
  ]);
  const sets = [...performed].sort(byLoggedOrder);
  const fixes = projectSetFixes(fixEvents);
  const fixesFor = (id: string) => {
    const list = fixes.historyByRoot.get(fixes.rootOf.get(id) ?? id);
    if (!list?.length) return {};
    const newest = newestStandingFix(fixes, id);
    return { fixes: list, ...(newest ? { newestFixEventId: newest.eventId } : {}) };
  };
  const recordBySet = new Map(records.filter((r) => r.sessionId === sessionId).map((r) => [r.setId, r.record]));

  const exercises = new Map<string, SessionRecordExercise>();
  for (const set of sets) {
    const exercise = exercises.get(set.exerciseId) ?? { exerciseId: set.exerciseId, name: names[set.exerciseId] ?? set.exerciseId, sets: [] };
    const record = recordBySet.get(set.id);
    exercise.sets.push({
      id: set.id,
      setNumber: set.setNumber,
      weight: set.weight,
      reps: set.reps,
      skipped: set.skipped,
      ...(set.setKind ? { setKind: set.setKind } : {}),
      ...(set.durationSec !== undefined ? { durationSec: set.durationSec } : {}),
      ...(set.repsInReserve !== undefined ? { repsInReserve: set.repsInReserve } : {}),
      ...(set.substitutedName ? { substitutedName: set.substitutedName } : {}),
      ...(record ? { record } : {}),
      ...fixesFor(set.id),
    });
    exercises.set(set.exerciseId, exercise);
  }
  for (const raw of rawRows as unknown as PerformedSet[]) {
    const removal = fixes.removed.get(raw.id);
    if (!removal || newestStandingFix(fixes, raw.id)?.eventId !== removal.eventId) continue;
    const exercise = exercises.get(raw.exerciseId) ?? { exerciseId: raw.exerciseId, name: names[raw.exerciseId] ?? raw.exerciseId, sets: [] };
    exercise.removed = [...(exercise.removed ?? []), {
      id: raw.id, setNumber: raw.setNumber, weight: raw.weight, reps: raw.reps, skipped: raw.skipped,
      ...(raw.setKind ? { setKind: raw.setKind } : {}), removalEventId: removal.eventId, removedAt: removal.at,
    }];
    exercises.set(raw.exerciseId, exercise);
  }

  return { entry: toEntry(session, sets, recordBySet.size, sessionFixes, await getBackloggedSessionIds(), await getLivedDays([session.beyondDayId])), exercises: [...exercises.values()] };
}

export interface LiftSession {
  sessionId: string;
  startedAt: string;
  templateId: WorkoutTemplateId;
  sessionType: string;
  /** Working sets of this lift, by set number. `setKind` lets the recent estimate skip drop sets (LIFT-PROGRESS-001). */
  sets: { weight: number; reps: number; setKind?: SetKind }[];
}

/**
 * A lift's most recent finished sessions, newest first: finished sessions
 * only, working sets (drop sets included; warm-ups, skipped and zero-rep
 * sets left out), and no substitutes (a different lift in the same slot).
 * The in-progress session is never included.
 */
export async function getLiftRecentSessions(exerciseId: string, limit = 3): Promise<LiftSession[]> {
  const [sessions, undone, sets] = await Promise.all([
    getEffectiveWorkoutSessions(),
    getUndoneSetIds(),
    db.performedSets.where("exerciseId").equals(exerciseId).toArray(),
  ]);
  const counted = (sets as unknown as PerformedSet[]).filter((s) => !undone.has(s.id) && isWorkingSet(s) && s.reps > 0 && !s.substitutedName);
  const result: LiftSession[] = [];
  const finished = sessions
    .filter((s) => s.status === "COMPLETED" || s.status === "PARTIAL")
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  for (const session of finished) {
    const mine = counted.filter((s) => s.sessionId === session.id).sort((a, b) => a.setNumber - b.setNumber);
    if (mine.length === 0) continue;
    result.push({
      sessionId: session.id,
      startedAt: session.startedAt,
      templateId: session.templateId as WorkoutTemplateId,
      sessionType: session.sessionType,
      sets: mine.map((s) => ({ weight: s.weight, reps: s.reps, ...(s.setKind ? { setKind: s.setKind } : {}) })),
    });
    if (result.length >= limit) break;
  }
  return result;
}

export interface EstimatedMaxPoint {
  sessionId: string;
  /** The session's start, ISO. */
  at: string;
  /** The session's best estimated one-rep max (Epley, 1 to 12 reps), in lb. */
  value: number;
  weight: number;
  reps: number;
  /** A personal record was set on this lift in that session (the RECORDS rule). */
  pr: boolean;
}

/**
 * GRAYSON-LIFT-PROGRESS-001: a lift's estimated max per finished session, oldest first, from counted sets only (the
 * RECORDS rule: no warm-up, drop, skipped, undone, substituted or timed set) of 1 to 12 reps, over the same sessions
 * as the strength curve, plus his best ever (the latest session wins a tie). Read only.
 */
export async function getLiftEstimatedMax(exerciseId: string): Promise<{ points: EstimatedMaxPoint[]; best: EstimatedMaxPoint | null }> {
  const [sessions, undone, sets, records] = await Promise.all([
    getEffectiveWorkoutSessions(),
    getUndoneSetIds(),
    db.performedSets.where("exerciseId").equals(exerciseId).toArray(),
    getAllRecords(),
  ]);
  const prSessions = new Set(records.filter((r) => r.exerciseId === exerciseId).map((r) => r.sessionId));
  const counted = (sets as unknown as PerformedSet[]).filter(
    (s) => !undone.has(s.id) && countsTowardBest(s) && !s.substitutedName && s.reps > 0 && s.durationSec === undefined,
  );
  const finished = sessions
    .filter((s) => s.status === "COMPLETED" || s.status === "PARTIAL")
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const points: EstimatedMaxPoint[] = [];
  let best: EstimatedMaxPoint | null = null;
  for (const session of finished) {
    let top: EstimatedMaxPoint | null = null;
    for (const set of counted) {
      if (set.sessionId !== session.id) continue;
      const value = estimatedOneRepMax(set.weight, set.reps);
      if (value !== null && (!top || value > top.value)) {
        top = { sessionId: session.id, at: session.startedAt, value, weight: set.weight, reps: set.reps, pr: prSessions.has(session.id) };
      }
    }
    if (!top) continue;
    points.push(top);
    if (!best || top.value >= best.value) best = top;
  }
  return { points, best };
}

export interface RepRecord {
  /** The rep count this row is for (1 to 15), one he has logged exactly. */
  reps: number;
  /** The heaviest weight he lifted for this many reps or more. */
  weight: number;
  /** The reps of the set that holds it (this many or more). */
  setReps: number;
  /** The workout's start, ISO. */
  at: string;
}

/**
 * GRAYSON-REP-RECORDS-001: his best weight at each rep count. One row for each rep count from 1 to 15 that he has
 * logged in a counted set (the RECORDS rule: no warm-up, drop, skipped, undone, substituted or timed set; finished
 * sessions only), holding the heaviest weight lifted for that many reps or more; the later set wins a tie. Dated by
 * the workout's current start. Read only.
 */
export async function getLiftRepRecords(exerciseId: string): Promise<RepRecord[]> {
  const [sessions, undone, sets] = await Promise.all([
    getEffectiveWorkoutSessions(),
    getUndoneSetIds(),
    db.performedSets.where("exerciseId").equals(exerciseId).toArray(),
  ]);
  const startOf = new Map(
    sessions.filter((s) => s.status === "COMPLETED" || s.status === "PARTIAL").map((s) => [s.id, s.startedAt] as const),
  );
  const counted = (sets as unknown as PerformedSet[])
    .filter((s) => startOf.has(s.sessionId) && !undone.has(s.id) && countsTowardBest(s) && !s.substitutedName
      && s.durationSec === undefined && Number.isInteger(s.reps) && s.reps >= 1 && s.reps <= 15)
    .map((s) => ({ weight: s.weight, reps: s.reps, at: startOf.get(s.sessionId)!, order: s.recordedAt ?? "" }))
    .sort((a, b) => a.at.localeCompare(b.at) || a.order.localeCompare(b.order));
  const logged = [...new Set(counted.map((s) => s.reps))].sort((a, b) => a - b);
  const rows: RepRecord[] = [];
  for (const reps of logged) {
    let best: RepRecord | null = null;
    for (const set of counted) {
      if (set.reps < reps) continue;
      if (!best || set.weight >= best.weight) best = { reps, weight: set.weight, setReps: set.reps, at: set.at };
    }
    if (best) rows.push(best);
  }
  return rows;
}

export interface WorkoutRecap {
  warmups: number;
  effortRecorded: number;
  previousStartedAt: string | null;
  previousStatus: string | null;
  matchedLifts: number;
  changedLifts: number;
  currentSets: number;
  previousSets: number;
  currentVolume: number;
  previousVolume: number;
}

/** Compare actual matching lifts in the same template and session variant. No coaching inference. */
export async function getWorkoutRecap(sessionId: string): Promise<WorkoutRecap | null> {
  const session = await getEffectiveWorkoutSession(sessionId);
  if (!session || (session.status !== "COMPLETED" && session.status !== "PARTIAL") || !["STANDARD", "REDUCED"].includes(session.sessionType)) return null;
  const [sessions, current] = await Promise.all([getEffectiveWorkoutSessions(), getPerformedSets(sessionId)]);
  const previous = sessions.filter((s) => s.id !== sessionId && s.templateId === session.templateId && s.sessionType === session.sessionType &&
    (s.status === "COMPLETED" || s.status === "PARTIAL") && s.startedAt < session.startedAt)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
  const prior = previous ? await getPerformedSets(previous.id) : [];
  const key = (s: PerformedSet) => JSON.stringify([s.exerciseId, s.substitutedName?.trim().toLocaleLowerCase() ?? ""]);
  const currentKeys = new Set(current.filter(isWorkingSet).map(key));
  const priorKeys = new Set(prior.filter(isWorkingSet).map(key));
  const matching = new Set([...currentKeys].filter((k) => priorKeys.has(k)));
  const currentMatched = current.filter((s) => isWorkingSet(s) && matching.has(key(s)));
  const priorMatched = prior.filter((s) => isWorkingSet(s) && matching.has(key(s)));
  return {
    warmups: current.filter((s) => !s.skipped && s.setKind === "WARMUP").length,
    effortRecorded: current.filter((s) => isWorkingSet(s) && s.repsInReserve !== undefined).length,
    previousStartedAt: previous?.startedAt ?? null, previousStatus: previous?.status ?? null,
    matchedLifts: matching.size, changedLifts: new Set([...currentKeys, ...priorKeys].filter((k) => !matching.has(k))).size,
    currentSets: currentMatched.length, previousSets: priorMatched.length,
    currentVolume: workoutVolumeLbs(currentMatched), previousVolume: workoutVolumeLbs(priorMatched),
  };
}

export interface RemovedWorkout {
  id: string;
  templateId: WorkoutTemplateId;
  sessionType: WorkoutSession["sessionType"];
  startedAt: string;
  /** The WORKOUT_REMOVED event, which PUT IT BACK undoes. */
  removalEventId: string;
  /** The lived day it would come back to (after any move), so the list labels it by his night; absent when the day can't be read. */
  livedDay?: LivedDay;
}

/**
 * GRAYSON-OLD-RECORDS-001 L9b: workouts whose removal still stands, newest removal first, so History can put one
 * back after its 8-second UNDO has gone. Reads the stored rows on purpose: every other reader leaves these out.
 */
export async function getRemovedWorkouts(): Promise<RemovedWorkout[]> {
  const fixes = await getSessionFixes();
  if (fixes.removedSessionIds.size === 0) return [];
  // FP-T6: a past workout taken back by its own UNDO (the removal is caused by its log) was never logged to him,
  // so it isn't offered back.
  const loggedEventIds = new Set((await db.events.where("type").equals("WORKOUT_BACKLOGGED").primaryKeys()) as string[]);
  const removalIds = [...fixes.removedSessionIds].flatMap((id) => { const fix = newestStandingSessionFix(fixes, id); return fix?.kind === "REMOVED" ? [fix.eventId] : []; });
  const undoneLogs = new Set((await db.events.bulkGet(removalIds)).flatMap((e) => (e?.causationId && loggedEventIds.has(e.causationId) ? [(e.payload as { sessionId: string }).sessionId] : [])));
  const rows = (await db.workoutSessions.bulkGet([...fixes.removedSessionIds].filter((id) => !undoneLogs.has(id)))).filter((s): s is WorkoutSession => s !== undefined);
  // A workout moved before it was removed comes back to the moved night and time, so the list names those.
  // (The projection drops a move while a removal stands, so read the newest standing move from the session's history.)
  const lastMove = (id: string) => (fixes.historyBySession.get(id) ?? []).filter((f) => f.kind === "RETIMED" && !f.undone && f.after).sort((a, b) => a.seq - b.seq).at(-1)?.after;
  const placed = rows.map((s) => ({ s, at: lastMove(s.id) ?? { beyondDayId: s.beyondDayId, startedAt: s.startedAt } }));
  const livedDays = await getLivedDays(placed.map(({ at }) => at.beyondDayId));
  return placed.flatMap(({ s, at }) => {
    const fix = newestStandingSessionFix(fixes, s.id);
    const livedDay = livedDays.get(at.beyondDayId);
    return fix?.kind === "REMOVED"
      ? [{ id: s.id, templateId: s.templateId as WorkoutTemplateId, sessionType: s.sessionType, startedAt: at.startedAt, removalEventId: fix.eventId, seq: fix.seq, ...(livedDay ? { livedDay } : {}) }]
      : [];
  }).sort((a, b) => b.seq - a.seq).map(({ seq: _seq, ...rest }) => rest);
}
