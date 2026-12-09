import type { DomainEvent, WorkoutRemovedPayload, WorkoutRetimedPayload, WorkoutSession, WorkoutTimes } from "../common/types";

/**
 * GRAYSON-OLD-RECORDS-001 L9b (Gavin, 2026-11-30 "Do both"): the one projection of whole-workout fixes. Pure: events in,
 * removed sessions and each moved session's effective lived day, start and end out, with each session's fix history.
 * No workoutSessions or performedSets row is ever edited; every reader applies this on read (trainQueries.ts's
 * getEffectiveWorkoutSessions, and the Day Ledger), the way set fixes are applied through getUndoneSetIds.
 *
 * - WORKOUT_REMOVED takes a finished session out of every reader, its sets with it.
 * - WORKOUT_RETIMED gives it a new lived day, start and end; its sets shift by the same offset, keeping their order and
 *   spacing.
 * - WORKOUT_FIX_UNDONE cancels one fix (only ever the newest standing one on its session).
 */
export const SESSION_FIX_TYPES = ["WORKOUT_REMOVED", "WORKOUT_RETIMED", "WORKOUT_FIX_UNDONE"] as const satisfies readonly DomainEvent["type"][];

export type SessionFixKind = "REMOVED" | "RETIMED";

export interface SessionFixEntry {
  eventId: string;
  kind: SessionFixKind;
  sessionId: string;
  at: string;
  seq: number;
  /** RETIMED only. */
  before?: WorkoutTimes;
  after?: WorkoutTimes;
  undone: boolean;
}

export interface SessionFixProjection {
  /** Sessions whose removal still stands. */
  removedSessionIds: Set<string>;
  /** Each moved session's effective times (its newest standing RETIMED). */
  moved: Map<string, WorkoutTimes>;
  /** Each session's fixes, oldest first. */
  historyBySession: Map<string, SessionFixEntry[]>;
}

const order = (a: DomainEvent, b: DomainEvent) => (a.seq ?? 0) - (b.seq ?? 0) || a.recordedAt.localeCompare(b.recordedAt);
const fields = (e: DomainEvent) => (e.payload && typeof e.payload === "object" ? e.payload : {}) as Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" && v.length > 0 ? v : undefined);
function times(v: unknown): WorkoutTimes | undefined {
  if (!v || typeof v !== "object") return undefined;
  const t = v as Record<string, unknown>;
  const beyondDayId = str(t.beyondDayId), startedAt = str(t.startedAt), endedAt = str(t.endedAt);
  if (!beyondDayId || !startedAt || !endedAt || !Number.isFinite(Date.parse(startedAt)) || !Number.isFinite(Date.parse(endedAt))) return undefined;
  return { beyondDayId, startedAt, endedAt };
}

export function projectSessionFixes(events: readonly DomainEvent[]): SessionFixProjection {
  const relevant = events.filter((e) => (SESSION_FIX_TYPES as readonly string[]).includes(e.type)).sort(order);
  const cancelled = new Set<string>();
  for (const e of relevant) if (e.type === "WORKOUT_FIX_UNDONE") { const id = str(fields(e).fixEventId); if (id) cancelled.add(id); }

  const removedSessionIds = new Set<string>();
  const moved = new Map<string, WorkoutTimes>();
  const historyBySession = new Map<string, SessionFixEntry[]>();
  for (const e of relevant) {
    if (e.type === "WORKOUT_FIX_UNDONE") continue;
    const p = fields(e);
    const sessionId = str((p as Partial<WorkoutRemovedPayload>).sessionId);
    if (!sessionId) continue;
    const undone = cancelled.has(e.id);
    const base = { eventId: e.id, sessionId, at: e.occurredAt, seq: e.seq ?? 0, undone };
    let entry: SessionFixEntry;
    if (e.type === "WORKOUT_REMOVED") {
      entry = { ...base, kind: "REMOVED" };
      if (!undone) removedSessionIds.add(sessionId);
    } else {
      const r = p as Partial<WorkoutRetimedPayload>;
      const before = times(r.before), after = times(r.after);
      if (!before || !after) continue;
      entry = { ...base, kind: "RETIMED", before, after };
      if (!undone) moved.set(sessionId, after);
    }
    historyBySession.set(sessionId, [...(historyBySession.get(sessionId) ?? []), entry]);
  }
  // A standing removal wins over a move (both can stand: moved, then removed).
  for (const id of removedSessionIds) moved.delete(id);
  return { removedSessionIds, moved, historyBySession };
}

/** The newest standing fix on a session: the only one UNDO may cancel. */
export function newestStandingSessionFix(projection: SessionFixProjection, sessionId: string): SessionFixEntry | null {
  return [...(projection.historyBySession.get(sessionId) ?? [])].filter((f) => !f.undone).sort((a, b) => a.seq - b.seq).at(-1) ?? null;
}

/** The fix this event id names, or null. */
export function findSessionFix(projection: SessionFixProjection, fixEventId: string): SessionFixEntry | null {
  for (const list of projection.historyBySession.values()) {
    const entry = list.find((f) => f.eventId === fixEventId);
    if (entry) return entry;
  }
  return null;
}

/** A session as every reader should see it: null when removed, its new day and times when moved, else itself. */
export function effectiveSession<T extends WorkoutSession>(session: T, projection: SessionFixProjection): T | null {
  if (projection.removedSessionIds.has(session.id)) return null;
  const to = projection.moved.get(session.id);
  return to ? { ...session, beyondDayId: to.beyondDayId, startedAt: to.startedAt, endedAt: to.endedAt } : session;
}

export function effectiveSessions<T extends WorkoutSession>(sessions: readonly T[], projection: SessionFixProjection): T[] {
  return sessions.flatMap((s) => { const e = effectiveSession(s, projection); return e ? [e] : []; });
}

/**
 * A set of a moved session, as every reader should see it: its session's new lived day, and its time shifted by the
 * same offset as the session's start, so order and spacing stay. Sets of other sessions are returned as they are.
 * `rawStartBySession` is each moved session's stored start.
 */
export function effectiveSet<S extends { sessionId: string; beyondDayId: string; recordedAt: string }>(
  set: S, projection: SessionFixProjection, rawStartBySession: ReadonlyMap<string, string>,
): S {
  const to = projection.moved.get(set.sessionId);
  const rawStart = rawStartBySession.get(set.sessionId);
  if (!to || !rawStart) return set;
  const offset = Date.parse(to.startedAt) - Date.parse(rawStart);
  return { ...set, beyondDayId: to.beyondDayId, recordedAt: new Date(Date.parse(set.recordedAt) + offset).toISOString() };
}

export function effectiveSets<S extends { sessionId: string; beyondDayId: string; recordedAt: string }>(
  sets: readonly S[], projection: SessionFixProjection, sessions: readonly WorkoutSession[],
): S[] {
  if (projection.moved.size === 0) return [...sets];
  const rawStart = new Map(sessions.filter((s) => projection.moved.has(s.id)).map((s) => [s.id, s.startedAt]));
  return sets.map((s) => effectiveSet(s, projection, rawStart));
}

/**
 * GRAYSON-REMOVED-COUNTS-001 (L9d): the workout start and end events of one lived day as TODAY's two checks count them
 * (planned work resolved, an accepted recommendation followed), by the same projection every workout reader uses.
 * - No standing fix: the day's events, unchanged.
 * - A removed workout's WORKOUT_STARTED, WORKOUT_COMPLETED and WORKOUT_ABANDONED are dropped.
 * - A moved workout's stored ones are dropped; if it now lives on this day, a start and an end are put back at its
 *   effective times, with its stored session type and status. They carry no seq (nothing to compare it with) and an id
 *   that starts with MOVED_WORKOUT_EVENT_PREFIX, so a caller can apply its own rule to an exact tie.
 * `movedRows` are the stored rows of the sessions moved onto this day (others are ignored).
 */
export const MOVED_WORKOUT_EVENT_PREFIX = "moved-workout:";
const COUNTED_WORKOUT_TYPES: readonly string[] = ["WORKOUT_STARTED", "WORKOUT_COMPLETED", "WORKOUT_ABANDONED"];

export function isMovedWorkoutEvent(event: Pick<DomainEvent, "id">): boolean {
  return event.id.startsWith(MOVED_WORKOUT_EVENT_PREFIX);
}

export function workoutEventsAsCounted(
  beyondDayId: string,
  dayEvents: readonly DomainEvent[],
  projection: SessionFixProjection,
  movedRows: readonly WorkoutSession[],
): DomainEvent[] {
  if (projection.removedSessionIds.size === 0 && projection.moved.size === 0) return [...dayEvents];
  const fixed = (sessionId: string | undefined) => !!sessionId && (projection.removedSessionIds.has(sessionId) || projection.moved.has(sessionId));
  const kept = dayEvents.filter((e) => !(COUNTED_WORKOUT_TYPES.includes(e.type) && fixed(str(fields(e).sessionId))));
  const added: DomainEvent[] = [];
  for (const row of movedRows) {
    const to = projection.moved.get(row.id);
    if (!to || to.beyondDayId !== beyondDayId) continue;
    const base = { beyondDayId, recordedAt: to.startedAt, source: "USER" as const, correlationId: row.id };
    added.push({ ...base, id: `${MOVED_WORKOUT_EVENT_PREFIX}${row.id}:start`, type: "WORKOUT_STARTED", occurredAt: to.startedAt,
      payload: { sessionId: row.id, templateId: row.templateId, sessionType: row.sessionType } });
    added.push({ ...base, id: `${MOVED_WORKOUT_EVENT_PREFIX}${row.id}:end`, type: row.status === "ABANDONED" ? "WORKOUT_ABANDONED" : "WORKOUT_COMPLETED",
      occurredAt: to.endedAt, recordedAt: to.endedAt, payload: { sessionId: row.id, status: row.status, sessionType: row.sessionType } });
  }
  return [...kept, ...added].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
}
