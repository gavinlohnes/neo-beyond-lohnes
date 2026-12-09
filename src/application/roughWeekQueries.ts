import { db } from "../persistence/db";
import { parseRoughWeekEndedPayload, parseRoughWeekSetPayload } from "../persistence/roughWeekValidation";
import { mostRecentBoundaryAtOrBefore } from "../engine/dayRollover";
import { formatLocalDate } from "../engine/scheduledContext";
import {
  addRoughDays,
  comeBackDay,
  coversDay,
  lastCoveredDay,
  replayRoughWeeks,
  roughDayPlan,
  roughWeekLine,
  ROUGH_KEEP_WHY,
  type RoughDayPlan,
  type RoughWeek,
  type RoughWeekEndedPayload,
  type RoughWeekSetPayload,
} from "../domain/workout/roughWeek";
import type { WorkoutSession } from "../domain/common/types";
import { getEffectiveWorkoutSessions } from "./effectiveSessions";
import { groupForExercise } from "./exerciseByMuscle";
import { getCustomExercises } from "./exerciseLibraryQueries";

/**
 * GRAYSON-COMEBACK-001 Part B (L12): reads only. Kept free of trainQueries and trainingBlock so the progression read,
 * the guardrail and the block review can all use it without an import cycle.
 */

export type RoughWeekHistoryRow =
  | { type: "SET"; eventId: string; payload: RoughWeekSetPayload }
  | { type: "ENDED"; eventId: string; payload: RoughWeekEndedPayload };

export interface RoughWeekState {
  /** Every rough week as it stands now (removed ones included), with the event that made it so. */
  byId: Map<string, { roughWeek: RoughWeek; eventId: string }>;
  history: RoughWeekHistoryRow[];
  latestEventId: string | null;
}

export const livedToday = (now: Date) => formatLocalDate(mostRecentBoundaryAtOrBefore(now));
const livedDateOf = (iso: string) => formatLocalDate(mostRecentBoundaryAtOrBefore(new Date(iso)));

export async function getRoughWeekState(): Promise<RoughWeekState> {
  const events = (await db.events.where("type").anyOf(["ROUGH_WEEK_SET", "ROUGH_WEEK_ENDED"]).toArray())
    .filter((e) => e.source === "USER")
    .sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0) || a.recordedAt.localeCompare(b.recordedAt));
  const history = events.flatMap((e): RoughWeekHistoryRow[] => {
    if (e.type === "ROUGH_WEEK_SET") { const payload = parseRoughWeekSetPayload(e.payload); return payload ? [{ type: "SET", eventId: e.id, payload }] : []; }
    const payload = parseRoughWeekEndedPayload(e.payload);
    return payload ? [{ type: "ENDED", eventId: e.id, payload }] : [];
  });
  return { byId: replayRoughWeeks(history), history, latestEventId: history.at(-1)?.eventId ?? null };
}

/** His rough weeks (not removed), newest first. */
export async function listRoughWeeks(): Promise<{ roughWeek: RoughWeek; eventId: string }[]> {
  const { byId } = await getRoughWeekState();
  return [...byId.values()].filter(({ roughWeek }) => !roughWeek.removed)
    .sort((a, b) => b.roughWeek.startDate.localeCompare(a.roughWeek.startDate));
}

/** Is a lived day inside any rough week? */
export async function roughWeekDates(): Promise<(date: string) => RoughWeek | null> {
  const list = (await listRoughWeeks()).map(({ roughWeek }) => roughWeek);
  return (date) => list.find((rw) => coversDay(rw, date)) ?? null;
}

/** Sessions started on a covered lived day (L6a's guardrail and L8's lift comparison leave them out). */
export async function roughWeekSessionIds(sessions?: readonly Pick<WorkoutSession, "id" | "startedAt">[]): Promise<Set<string>> {
  const on = await roughWeekDates();
  const rows = sessions ?? await getEffectiveWorkoutSessions();
  return new Set(rows.filter((s) => on(livedDateOf(s.startedAt))).map((s) => s.id));
}

const strength = (s: WorkoutSession) => s.sessionType !== "RECOVERY" && (s.status === "COMPLETED" || s.status === "PARTIAL");

export interface RoughWeekToday {
  roughWeek: RoughWeek;
  eventId: string;
  /** "Rough week (sick) until Thu. Rest, then ease back." Shown from SAVE until its last day. */
  line: string;
  /** Today's plan when today is covered; null on a day before it starts. */
  plan: RoughDayPlan | null;
  /** The line under a planned workout: why this keeps his lifts. */
  why: string | null;
}

/** The rough week TRAIN shows today: the one covering today, else the next one he has planned. */
export async function getRoughWeekToday(now = new Date()): Promise<RoughWeekToday | null> {
  const today = livedToday(now);
  const rows = (await listRoughWeeks()).filter(({ roughWeek }) => { const last = lastCoveredDay(roughWeek); return !!last && last >= today; })
    .sort((a, b) => a.roughWeek.startDate.localeCompare(b.roughWeek.startDate));
  const row = rows[0];
  if (!row) return null;
  const line = roughWeekLine(row.roughWeek, today);
  if (!line) return null;
  if (!coversDay(row.roughWeek, today)) return { ...row, line, plan: null, why: null };
  // SHORT plans up to 2 short sessions in the period; a session finished today still counts toward them.
  const sessions = await getEffectiveWorkoutSessions();
  const short = sessions.filter((s) => strength(s) && coversDay(row.roughWeek, livedDateOf(s.startedAt))).length;
  const doneToday = sessions.some((s) => strength(s) && livedDateOf(s.startedAt) === today);
  const plan = roughDayPlan(row.roughWeek, doneToday ? Math.max(0, short - 1) : short);
  return { ...row, line, plan, why: ROUGH_KEEP_WHY[plan.keep] };
}

/** The rough week whose come-back is due: its come-back day has come and no strength session has finished since. */
export async function getComeBackDue(now = new Date()): Promise<{ roughWeek: RoughWeek; since: string; sessionsSince: WorkoutSession[] } | null> {
  const today = livedToday(now);
  const sessions = await getEffectiveWorkoutSessions();
  const due = (await listRoughWeeks()).map(({ roughWeek }) => ({ roughWeek, since: comeBackDay(roughWeek) }))
    .filter((row): row is { roughWeek: RoughWeek; since: string } => !!row.since && row.since <= today)
    .sort((a, b) => b.since.localeCompare(a.since))[0];
  if (!due) return null;
  const sessionsSince = sessions.filter((s) => strength(s) && livedDateOf(s.startedAt) >= due.since)
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  return { ...due, sessionsSince };
}

/**
 * EASE BACK: the first session back uses RE_ENTRY's lighter loads even under 14 days. Null when nothing eases;
 * "ALL", or only the sore area's muscle groups for SORE OR HURT.
 */
export async function getEaseBack(now = new Date()): Promise<"ALL" | string[] | null> {
  const due = await getComeBackDue(now);
  if (!due || due.roughWeek.comeBack !== "EASE_BACK" || due.sessionsSince.length) return null;
  return due.roughWeek.reason === "SORE" && due.roughWeek.areas.length ? due.roughWeek.areas : "ALL";
}

/**
 * REPEAT LAST WEEK: the routines of the last full week before it (the 7 lived days before it started), in the order
 * he did them, then on. Null once they're done, or for any other come-back.
 */
export async function getRepeatTemplate(now = new Date()): Promise<string | null> {
  const due = await getComeBackDue(now);
  if (!due || due.roughWeek.comeBack !== "REPEAT") return null;
  const from = addRoughDays(due.roughWeek.startDate, -7), to = addRoughDays(due.roughWeek.startDate, -1);
  const week = (await getEffectiveWorkoutSessions())
    .filter((s) => strength(s) && s.templateId && livedDateOf(s.startedAt) >= from && livedDateOf(s.startedAt) <= to)
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  return week[due.sessionsSince.length]?.templateId ?? null;
}

/** For Delta: his rough weeks, plain. Empty when there's none from the last 4 weeks on. */
export async function roughWeekFact(now = new Date()): Promise<string> {
  const today = livedToday(now);
  const recent = (await listRoughWeeks()).filter(({ roughWeek }) => { const last = lastCoveredDay(roughWeek); return !!last && last >= addRoughDays(today, -28); });
  if (!recent.length) return "";
  const rows = recent.map(({ roughWeek: rw }) => ({ reason: rw.reason, areas: rw.areas, from: rw.startDate, through: lastCoveredDay(rw), keep: rw.keep, comeBack: rw.comeBack, pushBlockEnd: rw.pushBlockEnd }));
  return `ROUGH WEEKS (planned by him; don't push training on covered days): ${JSON.stringify(rows)}`;
}

/** The body-map muscle group an exercise counts for (his own, an open-set one's, or the library's). */
export async function roughAreaOf(exerciseId: string): Promise<string | null> {
  // The open set loads only through a dynamic import, so the first screen does not grow with it (openLibraryBundle test).
  const [customs, open] = await Promise.all([getCustomExercises(),
    import("./openLibrary").then(({ getOpenMuscleGroups }) => getOpenMuscleGroups([exerciseId]))]);
  return groupForExercise(exerciseId, customs, undefined, open);
}

/**
 * Delta's ROUGH WEEK card (L12): what he said, held in memory on this phone until TRAIN opens the sheet with it. It
 * never saves anything and never travels; the sheet's SAVE is the only write.
 */
export interface RoughWeekDraft { reason: RoughWeek["reason"]; days?: number | undefined; areas?: string[] | undefined }
let pendingDraft: RoughWeekDraft | null = null;
const draftListeners = new Set<() => void>();
export function offerRoughWeekDraft(draft: RoughWeekDraft): void { pendingDraft = draft; draftListeners.forEach((l) => l()); }
/** TRAIN listens while it is the open tab, so Delta's card opens the sheet even when TRAIN is already showing. */
export function onRoughWeekDraft(listener: () => void): () => void { draftListeners.add(listener); return () => { draftListeners.delete(listener); }; }
export function takeRoughWeekDraft(): RoughWeekDraft | null { const draft = pendingDraft; pendingDraft = null; return draft; }
