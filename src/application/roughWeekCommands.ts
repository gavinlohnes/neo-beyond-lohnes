import { newId } from "./commands";
import { logIntentEvent } from "./intentCommands";
import { writeAtomically } from "./atomicWrite";
import { getRoughWeekState, livedToday, roughAreaOf } from "./roughWeekQueries";
import { syncBlockPushes } from "./trainingBlock";
import { getWorkoutPlan, removeExerciseFromSession } from "./workoutChanges";
import { db } from "../persistence/db";
import { lastCoveredDay, overlaps, validateRoughWeek, type RoughWeek, type RoughWeekAction, type RoughWeekSetPayload } from "../domain/workout/roughWeek";

/**
 * GRAYSON-COMEBACK-001 Part B (L12): every change to a rough week is his, and each has UNDO. SAVE and CHANGE write the
 * whole plan; END IT NOW writes ROUGH_WEEK_ENDED; REMOVE writes the plan marked removed; UNDO writes the plan as it was
 * before the event it undoes. A rough week that pushes the block end keeps the block in step in the same write.
 */

const fail = (code: string, words: string) => new Error(`${code}: ${words}`);

/** What UNDO needs: the event a change wrote. */
export interface RoughWeekUndo { eventId: string; blockEventId: string | null }

async function writeSet(roughWeek: RoughWeek, action: RoughWeekAction, undoesEventId?: string): Promise<RoughWeekUndo> {
  const problem = validateRoughWeek(roughWeek);
  if (problem && !roughWeek.removed) throw fail("ROUGH_WEEK_INVALID", problem);
  const commandId = newId();
  const payload: RoughWeekSetPayload = { commandId, action, roughWeek, ...(undoesEventId ? { undoesEventId } : {}) };
  const eventId = await logIntentEvent("ROUGH_WEEK_SET", payload, "USER", commandId, {}, undoesEventId);
  return { eventId, blockEventId: await syncBlockPushes() };
}

async function checkFits(roughWeek: RoughWeek) {
  const { byId } = await getRoughWeekState();
  const other = [...byId.values()].find(({ roughWeek: existing }) => !existing.removed && overlaps(existing, roughWeek));
  if (other) throw fail("ROUGH_WEEK_OVERLAP", "Another rough week already covers some of those days. Change that one instead.");
}

/** SAVE on the sheet: a new rough week, from today or a later day. */
export function saveRoughWeek(roughWeek: RoughWeek, now = new Date()): Promise<RoughWeekUndo> {
  return writeAtomically([], async () => {
    if (roughWeek.startDate < livedToday(now)) throw fail("ROUGH_WEEK_PAST", "A rough week starts today or later.");
    const { byId } = await getRoughWeekState();
    if (byId.has(roughWeek.id)) throw fail("ROUGH_WEEK_EXISTS", "That rough week is already saved. Change it instead.");
    await checkFits(roughWeek);
    return writeSet({ ...roughWeek, endedOn: undefined, removed: undefined }, "SAVE");
  });
}

/** CHANGE (while it runs, or a past one from TRAIN history): the whole plan again. */
export function changeRoughWeek(roughWeek: RoughWeek): Promise<RoughWeekUndo> {
  return writeAtomically([], async () => {
    const { byId } = await getRoughWeekState();
    const current = byId.get(roughWeek.id)?.roughWeek;
    if (!current || current.removed) throw fail("ROUGH_WEEK_NONE", "That rough week isn't there any more.");
    // His end stays unless the new dates move past it.
    const next: RoughWeek = { ...roughWeek, removed: undefined, endedOn: current.endedOn && current.endedOn <= roughWeek.endDate && current.endedOn > roughWeek.startDate ? current.endedOn : undefined };
    await checkFits(next);
    return writeSet(next, "CHANGE");
  });
}

/** END IT NOW: today and later are no longer covered; the come-back starts today. */
export function endRoughWeekNow(id: string, now = new Date()): Promise<RoughWeekUndo> {
  return writeAtomically([], async () => {
    const { byId } = await getRoughWeekState();
    const current = byId.get(id)?.roughWeek;
    const today = livedToday(now);
    const last = current ? lastCoveredDay(current) : null;
    if (!current || !last || last < today) throw fail("ROUGH_WEEK_NONE", "There's no rough week running.");
    const commandId = newId();
    const eventId = await logIntentEvent("ROUGH_WEEK_ENDED", { commandId, id, endedOn: today }, "USER", commandId, {});
    return { eventId, blockEventId: await syncBlockPushes() };
  });
}

/** Remove a rough week (TRAIN history); UNDO puts it back. */
export function removeRoughWeek(id: string): Promise<RoughWeekUndo> {
  return writeAtomically([], async () => {
    const { byId } = await getRoughWeekState();
    const current = byId.get(id)?.roughWeek;
    if (!current || current.removed) throw fail("ROUGH_WEEK_NONE", "That rough week isn't there any more.");
    return writeSet({ ...current, removed: true }, "REMOVE");
  });
}

/** UNDO a save, change, end or removal: the plan as it was before that event (a first save undone is removed). */
export function undoRoughWeek(undo: RoughWeekUndo): Promise<RoughWeekUndo> {
  return writeAtomically([], async () => {
    const { history, byId } = await getRoughWeekState();
    const index = history.findIndex((row) => row.eventId === undo.eventId);
    const row = history[index];
    if (!row) throw fail("ROUGH_WEEK_UNDO_STALE", "That change isn't there any more.");
    const id = row.type === "SET" ? row.payload.roughWeek.id : row.payload.id;
    if (byId.get(id)?.eventId !== undo.eventId) throw fail("ROUGH_WEEK_UNDO_STALE", "This rough week has changed since. Change it directly instead.");
    const before = new Map([...replayBefore(history, index)]).get(id);
    return writeSet(before ?? { ...(row.type === "SET" ? row.payload.roughWeek : byId.get(id)!.roughWeek), removed: true }, "UNDO", undo.eventId);
  });
}

function replayBefore(history: Awaited<ReturnType<typeof getRoughWeekState>>["history"], index: number): Map<string, RoughWeek> {
  const state = new Map<string, RoughWeek>();
  for (const row of history.slice(0, index)) {
    if (row.type === "SET") state.set(row.payload.roughWeek.id, row.payload.roughWeek);
    else { const current = state.get(row.payload.id); if (current) state.set(row.payload.id, { ...current, endedOn: row.payload.endedOn }); }
  }
  return state;
}

/**
 * AROUND IT: on a covered day, the workout he starts leaves out the sore area's exercises (each a plain "Removed from
 * today's workout" he can add back); everything else stays at full weight. Returns the names left out.
 */
export async function leaveOutSoreArea(sessionId: string, areas: readonly string[]): Promise<string[]> {
  const session = await db.workoutSessions.get(sessionId);
  if (!session || !areas.length) return [];
  const plan = await getWorkoutPlan(session);
  const out: string[] = [];
  for (const exercise of plan.today) {
    const group = await roughAreaOf(exercise.exerciseId);
    if (group && areas.includes(group) && plan.today.length - out.length > 1) {
      await removeExerciseFromSession(sessionId, exercise.exerciseId);
      out.push(exercise.name);
    }
  }
  return out;
}
