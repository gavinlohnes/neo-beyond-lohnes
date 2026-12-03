import { db } from "../persistence/db";
import type { DomainEvent, WorkoutSession } from "../domain/common/types";
import type { PerformedSet } from "../domain/workout/types";
import {
  effectiveSession,
  effectiveSessions,
  effectiveSets,
  projectSessionFixes,
  SESSION_FIX_TYPES,
  type SessionFixProjection,
  workoutEventsAsCounted,
} from "../domain/workout/sessionFixes";

/**
 * GRAYSON-OLD-RECORDS-001 L9b: the one gateway every workout reader goes through, so a removed or moved workout shows
 * the same everywhere (history, PRs, progression, lift history, sets per muscle, the block review, weekly, Delta's
 * search). Re-exported from trainQueries.ts. It imports only the database and the domain, so any application module
 * can use it without an import cycle. Raw rows stay where a reader must see what was stored (the integrity checks,
 * the backup); the PR lists those.
 */
export async function getSessionFixEvents(): Promise<DomainEvent[]> {
  return db.events.where("type").anyOf([...SESSION_FIX_TYPES]).toArray();
}

export async function getSessionFixes(): Promise<SessionFixProjection> {
  return projectSessionFixes(await getSessionFixEvents());
}

/** Every workout, removed ones out, moved ones on their new day and times. */
export async function getEffectiveWorkoutSessions(): Promise<WorkoutSession[]> {
  const [sessions, fixes] = await Promise.all([db.workoutSessions.toArray(), getSessionFixes()]);
  return effectiveSessions(sessions, fixes);
}

/** One workout as readers see it; undefined when it's removed or missing. */
export async function getEffectiveWorkoutSession(sessionId: string): Promise<WorkoutSession | undefined> {
  const [session, fixes] = await Promise.all([db.workoutSessions.get(sessionId), getSessionFixes()]);
  return session ? effectiveSession(session, fixes) ?? undefined : undefined;
}

/** The workouts of one lived day, by their effective day: one moved here counts, one moved away or removed doesn't. */
export async function getEffectiveSessionsOnDay(beyondDayId: string): Promise<WorkoutSession[]> {
  const fixes = await getSessionFixes();
  const movedHere = [...fixes.moved].filter(([, to]) => to.beyondDayId === beyondDayId).map(([id]) => id);
  const [onDay, moved] = await Promise.all([
    db.workoutSessions.where("beyondDayId").equals(beyondDayId).toArray(),
    movedHere.length ? db.workoutSessions.bulkGet(movedHere) : Promise.resolve([]),
  ]);
  const found = [...onDay, ...moved].filter((s): s is WorkoutSession => s !== undefined);
  const byId = new Map(found.map((s) => [s.id, s]));
  return effectiveSessions([...byId.values()], fixes).filter((s) => s.beyondDayId === beyondDayId);
}

/** Set ids of removed workouts: getUndoneSetIds adds them, so every set reader drops them with no change of its own. */
export async function getRemovedSessionSetIds(fixes?: SessionFixProjection): Promise<Set<string>> {
  const projection = fixes ?? await getSessionFixes();
  if (projection.removedSessionIds.size === 0) return new Set();
  const rows = await db.performedSets.where("sessionId").anyOf([...projection.removedSessionIds]).primaryKeys();
  return new Set(rows as string[]);
}

/**
 * Sets read straight from the table, with a moved workout's sets on its new lived day and shifted by its new start
 * (order and spacing kept). Removed and undone sets are filtered separately, by getUndoneSetIds.
 */
export async function shiftMovedSets<S extends Pick<PerformedSet, "sessionId" | "beyondDayId" | "recordedAt">>(sets: readonly S[], fixes?: SessionFixProjection): Promise<S[]> {
  const projection = fixes ?? await getSessionFixes();
  if (projection.moved.size === 0) return [...sets];
  const moved = (await db.workoutSessions.bulkGet([...projection.moved.keys()])).filter((s): s is WorkoutSession => Boolean(s));
  return effectiveSets(sets, projection, moved);
}

/**
 * GRAYSON-REMOVED-COUNTS-001 (L9d): one lived day's events with its workout starts and ends as TODAY counts them: a
 * removed workout's out, a moved one's on its new day at its new times (workoutEventsAsCounted). Other events pass
 * through. With no standing fix the events come back unchanged.
 */
export async function getWorkoutEventsAsCounted(beyondDayId: string, dayEvents: readonly DomainEvent[]): Promise<DomainEvent[]> {
  const fixes = await getSessionFixes();
  if (fixes.removedSessionIds.size === 0 && fixes.moved.size === 0) return [...dayEvents];
  const movedHere = [...fixes.moved].filter(([, to]) => to.beyondDayId === beyondDayId).map(([id]) => id);
  const rows = movedHere.length ? (await db.workoutSessions.bulkGet(movedHere)).filter((s): s is WorkoutSession => Boolean(s)) : [];
  return workoutEventsAsCounted(beyondDayId, dayEvents, fixes, rows);
}
