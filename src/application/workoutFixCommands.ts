import { db } from "../persistence/db";
import { writeAtomically, WORKOUT_WRITE_TABLES } from "./atomicWrite";
import { logEvent } from "./commands";
import { logIntentEvent } from "./intentCommands";
import { getSessionFixes } from "./effectiveSessions";
import { getUndoneSetIds } from "./trainQueries";
import { getTrainingProgramme } from "./trainingProgramme";
import { getSequenceNextTemplateId } from "./trainingProgrammeQueries";
import { logWindow, resolveWhen } from "./logTimes";
import { effectiveSession, findSessionFix, newestStandingSessionFix } from "../domain/workout/sessionFixes";
import { trainingProgrammeSchema } from "../persistence/trainingProgrammeValidation";
import type { SequenceTrainingProgramme } from "../domain/workout/trainingProgramme";
import type { PerformedSet } from "../domain/workout/types";
import type {
  BeyondDay,
  WorkoutFixUndonePayload,
  WorkoutRemovedPayload,
  WorkoutRetimedPayload,
  WorkoutSession,
  WorkoutTimes,
} from "../domain/common/types";

/**
 * GRAYSON-OLD-RECORDS-001 L9b (Gavin, 2026-11-30 "Do both"; his rule, "I should be able to edit and tweak or correct
 * everything in this app"): remove a finished workout, or change its start, end and lived day, with UNDO. Append-only:
 * each is one event, no workoutSessions or performedSets row is edited or deleted, and every reader applies it through
 * effectiveSessions.ts. Only the newest standing fix on a workout can be undone, as with set fixes. Refusals are
 * "CODE: plain sentence".
 */
const newId = () => crypto.randomUUID();
const TABLES = [...WORKOUT_WRITE_TABLES, "customWorkoutTemplates", "beyondDays"] as const;
const FINISHED = new Set(["COMPLETED", "PARTIAL"]);
const fail = (code: string, words: string) => new Error(`${code}: ${words}`);

/** The stored row, checked: finished, and not removed. Returns it as readers see it too. */
async function loadFinished(sessionId: string): Promise<{ raw: WorkoutSession; current: WorkoutSession }> {
  const raw = await db.workoutSessions.get(sessionId);
  if (!raw) throw fail("WORKOUT_NOT_FOUND", "That workout isn't saved any more.");
  if (!FINISHED.has(raw.status)) throw fail("WORKOUT_NOT_FINISHED", "Only a finished workout can be changed. A live one keeps STOP WORKOUT.");
  const current = effectiveSession(raw, await getSessionFixes());
  if (!current) throw fail("WORKOUT_REMOVED", "That workout was removed. Undo the removal first.");
  return { raw, current };
}

export interface NextWorkoutPreview {
  /** The sequence's next member's template now, and after the removal; null when there's no A, B, C sequence. */
  now: string | null;
  after: string | null;
  /** Its letter as he knows it ("A", "B" or "C"), when the template is a member. */
  nowKey?: string;
  afterKey?: string;
}

/**
 * Before he confirms a removal: would his next A, B or C move? (A re-time never changes the order workouts were
 * finished in, so it never moves his place.)
 */
export async function previewWorkoutRemoval(sessionId: string): Promise<NextWorkoutPreview> {
  const revision = await getTrainingProgramme();
  if (revision.programme?.mode !== "SEQUENCE") return { now: null, after: null };
  const [now, after] = await Promise.all([
    getSequenceNextTemplateId(revision),
    getSequenceNextTemplateId(revision, { assumeRemoved: new Set([sessionId]) }),
  ]);
  const ids = revision.programme.members.map((m) => m.templateId);
  const key = (id: string | null) => { const i = id ? ids.indexOf(id) : -1; return i >= 0 ? "ABC"[i] : undefined; };
  const nowKey = key(now), afterKey = key(after);
  return { now, after, ...(nowKey ? { nowKey } : {}), ...(afterKey ? { afterKey } : {}) };
}

export interface WorkoutEditChoices {
  times: WorkoutTimes;
  /** Lived days within a week either side of the workout, oldest first, to move it to. */
  days: Pick<BeyondDay, "id" | "startedAt" | "createdAt" | "workContext">[];
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** What EDIT WORKOUT opens with: the workout's times as every reader sees them, and the days it may move to. */
export async function getWorkoutEditChoices(sessionId: string): Promise<WorkoutEditChoices> {
  const { current } = await loadFinished(sessionId);
  const anchor = Date.parse(current.startedAt);
  const days = (await db.beyondDays.toArray())
    .filter((d) => Math.abs(Date.parse(d.startedAt) - anchor) <= WEEK_MS || d.id === current.beyondDayId)
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
    .map(({ id, startedAt, createdAt, workContext }) => ({ id, startedAt, createdAt, workContext }));
  return { times: { beyondDayId: current.beyondDayId, startedAt: current.startedAt, endedAt: current.endedAt ?? current.startedAt }, days };
}

/**
 * Pure: the start and end a clock pair names inside one lived day. "02:00" on a day that began at 16:30 is the 02:00
 * after midnight; an end at or before the start is the next time that clock comes round.
 */
export function workoutTimesAt(day: Pick<BeyondDay, "id" | "startedAt" | "createdAt">, startHHMM: string, endHHMM: string): WorkoutTimes | null {
  const start = resolveWhen({ kind: "AT", hhmm: startHHMM }, day.startedAt, new Date(), day.createdAt);
  const [h, m] = endHHMM.split(":").map(Number);
  if (!start || !Number.isFinite(h) || !Number.isFinite(m)) return null;
  const end = new Date(start); end.setHours(h!, m!, 0, 0);
  if (end.getTime() <= Date.parse(start)) end.setDate(end.getDate() + 1);
  return { beyondDayId: day.id, startedAt: start, endedAt: end.toISOString() };
}

export interface WorkoutFixResult { fixEventId: string; keptNext: boolean }

/**
 * REMOVE WORKOUT. keepNext (the default the sheet offers when his next would move): a new programme revision starting
 * at the member that's next now, the way a routine edit keeps his place, written in the same transaction.
 */
export async function removeWorkout(sessionId: string, options: { keepNext?: boolean } = {}): Promise<WorkoutFixResult> {
  return writeAtomically(TABLES, async () => {
    const { raw } = await loadFinished(sessionId);
    let keptNextRevisionId: string | undefined;
    if (options.keepNext) {
      const revision = await getTrainingProgramme();
      if (revision.programme?.mode === "SEQUENCE") {
        const now = await getSequenceNextTemplateId(revision);
        const after = await getSequenceNextTemplateId(revision, { assumeRemoved: new Set([sessionId]) });
        if (now && after && now !== after) {
          const live = await db.workoutSessions.where("status").equals("ACTIVE").count();
          if (live) throw fail("WORKOUT_IN_PROGRESS", "Finish the workout you're in first; your programme can't change during it. Nothing changed.");
          const programme: SequenceTrainingProgramme = { ...revision.programme, startTemplateId: now };
          trainingProgrammeSchema.parse(programme);
          const commandId = newId();
          keptNextRevisionId = await logIntentEvent("TRAIN_PROGRAM_SET", { commandId, previousId: revision.id, programme }, "USER", commandId, {}, revision.id ?? undefined);
        }
      }
    }
    const commandId = newId();
    const payload: WorkoutRemovedPayload = { commandId, sessionId, ...(keptNextRevisionId ? { keptNextRevisionId } : {}) };
    const fixEventId = await logEvent(raw.beyondDayId, "WORKOUT_REMOVED", payload, "USER", commandId);
    return { fixEventId, keptNext: keptNextRevisionId !== undefined };
  });
}

/**
 * GRAYSON-POLISH-001 FP-T6: the UNDO right after LOG A PAST WORKOUT. It takes the workout out as REMOVE WORKOUT does,
 * with the removal caused by the log itself (causationId = its WORKOUT_BACKLOGGED event), so History doesn't list it
 * under Removed workouts with PUT IT BACK: to him it was never logged. His next workout goes back to what it was before
 * the log: a log that moved it loses its workout, so the sequence counts as before; a log that kept it (KEEP) already
 * named that member, so nothing more changes and no programme revision is written here. Only while the log is the
 * workout's newest fact: once it's been moved or changed, it's an ordinary workout and REMOVE WORKOUT applies.
 */
export async function undoLoggedPastWorkout(sessionId: string): Promise<void> {
  await writeAtomically(TABLES, async () => {
    const { raw } = await loadFinished(sessionId);
    const logged = (await db.events.where("type").equals("WORKOUT_BACKLOGGED").toArray())
      .find((e) => (e.payload as { sessionId?: unknown } | null)?.sessionId === sessionId);
    if (!logged) throw fail("WORKOUT_NOT_LOGGED_LATER", "That workout wasn't logged after the fact. Use REMOVE WORKOUT.");
    if (newestStandingSessionFix(await getSessionFixes(), sessionId)) throw fail("WORKOUT_FIX_STALE", "That workout has changed since. Undo the newest change first.");
    const commandId = newId();
    const payload: WorkoutRemovedPayload = { commandId, sessionId };
    await logEvent(raw.beyondDayId, "WORKOUT_REMOVED", payload, "USER", commandId, logged.id);
  });
}

/**
 * EDIT WORKOUT: a new start, end and lived day. The start must fall inside that lived day; the end after the start and
 * not in the future. Its sets move by the same offset as the start, keeping their order and spacing, so an end that
 * would cut off a set is refused.
 */
export async function retimeWorkout(sessionId: string, after: WorkoutTimes, now = new Date()): Promise<WorkoutFixResult> {
  const start = Date.parse(after.startedAt);
  const end = Date.parse(after.endedAt);
  if (!Number.isFinite(start) || !Number.isFinite(end)) throw fail("WORKOUT_TIME_INVALID", "Choose a real start and end.");
  if (end <= start) throw fail("WORKOUT_TIME_ORDER", "The end has to be after the start.");
  if (end > now.getTime()) throw fail("WORKOUT_TIME_FUTURE", "The end can't be in the future.");
  return writeAtomically(TABLES, async () => {
    const { raw, current } = await loadFinished(sessionId);
    const day = await db.beyondDays.get(after.beyondDayId);
    if (!day) throw fail("WORKOUT_DAY_MISSING", "That day isn't in your records.");
    const window = logWindow(day.startedAt, day.createdAt);
    if (start < window.start.getTime() || start >= window.end.getTime()) throw fail("WORKOUT_TIME_OUTSIDE_DAY", "The start has to fall inside the day you chose.");
    const offset = start - Date.parse(raw.startedAt);
    const undone = await getUndoneSetIds();
    const sets = ((await db.performedSets.where("sessionId").equals(sessionId).toArray()) as unknown as PerformedSet[]).filter((s) => !undone.has(s.id));
    const lastSet = Math.max(Number.NEGATIVE_INFINITY, ...sets.map((s) => Date.parse(s.recordedAt) + offset));
    if (Number.isFinite(lastSet) && lastSet > end) {
      throw fail("WORKOUT_CUTS_SETS", `Your last set was at ${new Date(lastSet).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}. Set the end at or after it.`);
    }
    const before: WorkoutTimes = { beyondDayId: current.beyondDayId, startedAt: current.startedAt, endedAt: current.endedAt ?? current.startedAt };
    const next: WorkoutTimes = { beyondDayId: after.beyondDayId, startedAt: new Date(start).toISOString(), endedAt: new Date(end).toISOString() };
    if (before.beyondDayId === next.beyondDayId && Date.parse(before.startedAt) === start && Date.parse(before.endedAt) === end) {
      throw fail("WORKOUT_NO_CHANGE", "Nothing changed.");
    }
    const commandId = newId();
    const payload: WorkoutRetimedPayload = { commandId, sessionId, before, after: next };
    const fixEventId = await logEvent(next.beyondDayId, "WORKOUT_RETIMED", payload, "USER", commandId);
    return { fixEventId, keptNext: false };
  });
}

/**
 * UNDO: cancels one whole-workout fix, only the newest standing one on that workout. A removal that kept his next
 * workout leaves that programme revision in place: it already names the member that was next before the removal, so
 * with the workout back he is exactly where he was.
 */
export async function undoWorkoutFix(fixEventId: string): Promise<void> {
  await writeAtomically(TABLES, async () => {
    const fixes = await getSessionFixes();
    const entry = findSessionFix(fixes, fixEventId);
    if (!entry) throw fail("WORKOUT_FIX_NOT_FOUND", "There's nothing to undo.");
    if (entry.undone) throw fail("WORKOUT_FIX_ALREADY_UNDONE", "That change is already undone.");
    if (newestStandingSessionFix(fixes, entry.sessionId)?.eventId !== fixEventId) throw fail("WORKOUT_FIX_STALE", "That workout has changed since. Undo the newest change first.");
    const event = await db.events.get(fixEventId);
    if (!event?.beyondDayId) throw fail("WORKOUT_FIX_NOT_FOUND", "There's nothing to undo.");
    const commandId = newId();
    const payload: WorkoutFixUndonePayload = { commandId, fixEventId };
    await logEvent(event.beyondDayId, "WORKOUT_FIX_UNDONE", payload, "USER", commandId, fixEventId);
  });
}
