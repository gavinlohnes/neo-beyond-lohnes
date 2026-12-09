import { db } from "../persistence/db";
import { HABIT_ANSWERS, HABIT_PER_WEEK_MAX, HABIT_PER_WEEK_MIN, HABIT_SCHEDULE_KINDS, projectHabitAnswers, rescheduleHistory, sameSchedule, type Habit, type HabitSchedule, type HabitScheduleKind, type HabitAnswer } from "../domain/habits";
import { formatLocalDate } from "../engine/scheduledContext";
import { mostRecentBoundaryAtOrBefore } from "../engine/dayRollover";
import { writeAtomically } from "./atomicWrite";
import { ensureActiveDay, logEvent, newId } from "./commands";

function cleanName(value: string) {
  const name = value.trim().replace(/\s+/g, " ");
  if (!name || name.length > 80) throw new Error("Name the habit in 1 to 80 characters.");
  return name;
}

export type HabitInput = { name: string; kind: HabitScheduleKind; weekdays?: number[]; perWeek?: number };

/** Shared by Add a habit and EDIT (GRAYSON-HABIT-EDIT-001): the same rules for a name and a schedule. */
function cleanSchedule(input: HabitInput): HabitSchedule {
  if (!HABIT_SCHEDULE_KINDS.includes(input.kind)) throw new Error("Choose when the habit applies.");
  const weekdays = [...new Set(input.weekdays ?? [])].filter((day) => Number.isInteger(day) && day >= 0 && day <= 6).sort();
  if (input.kind === "WEEKDAYS" && !weekdays.length) throw new Error("Choose at least one day.");
  const perWeek = input.perWeek;
  if (input.kind === "TIMES_A_WEEK" && (perWeek === undefined || !Number.isInteger(perWeek) || perWeek < HABIT_PER_WEEK_MIN || perWeek > HABIT_PER_WEEK_MAX)) {
    throw new Error(`Choose ${HABIT_PER_WEEK_MIN} to ${HABIT_PER_WEEK_MAX} times a week.`);
  }
  return { kind: input.kind, ...(input.kind === "WEEKDAYS" ? { weekdays } : {}), ...(input.kind === "TIMES_A_WEEK" ? { perWeek: perWeek! } : {}) };
}

export async function createHabit(input: HabitInput): Promise<Habit> {
  const now = new Date().toISOString();
  const schedule = cleanSchedule(input);
  const habit: Habit = { id: newId(), name: cleanName(input.name), schedule, status: "ACTIVE", createdAt: now, updatedAt: now };
  await db.habits.add(habit);
  return habit;
}

/** What EDIT's UNDO needs: the row as it was, and the stamp of the edit (so a later change is never undone). */
export interface HabitEditUndo { before: Habit; editedAt: string }

/**
 * GRAYSON-HABIT-EDIT-001 (L16a): rename a habit and change its schedule. The id stays, so every answer stays with it.
 * A schedule change takes effect from today's lived day; earlier days keep the schedule they had (scheduleHistory).
 * Returns null when nothing changed.
 */
export async function updateHabit(id: string, input: HabitInput, now: Date = new Date()): Promise<HabitEditUndo | null> {
  const name = cleanName(input.name);
  const schedule = cleanSchedule(input);
  const today = formatLocalDate(mostRecentBoundaryAtOrBefore(now));
  return writeAtomically(["habits"], async () => {
    const before = await db.habits.get(id);
    if (!before) throw new Error("HABIT_NOT_FOUND");
    const rescheduled = !sameSchedule(before.schedule, schedule);
    if (!rescheduled && before.name === name) return null;
    const editedAt = laterStamp(before.updatedAt, now);
    const next: Habit = {
      ...before, name, schedule, updatedAt: editedAt,
      ...(rescheduled ? { scheduleHistory: rescheduleHistory(before, schedule, today) } : {}),
    };
    await db.habits.put(next);
    return { before, editedAt };
  });
}

/** EDIT's UNDO: the row as it was, only while the edit is still the latest change. Returns false when it wasn't. */
export async function undoHabitEdit(undo: HabitEditUndo): Promise<boolean> {
  return writeAtomically(["habits"], async () => {
    const current = await db.habits.get(undo.before.id);
    if (!current || current.updatedAt !== undo.editedAt) return false;
    await db.habits.put(undo.before);
    return true;
  });
}

/** A stamp strictly after the row's last one, so an UNDO can tell this edit from any later change. */
function laterStamp(previous: string, now: Date): string {
  const at = Math.max(now.getTime(), Date.parse(previous) + 1);
  return new Date(Number.isFinite(at) ? at : now.getTime()).toISOString();
}

export async function setHabitArchived(id: string, archived: boolean) {
  const habit = await db.habits.get(id);
  if (!habit) throw new Error("HABIT_NOT_FOUND");
  await db.habits.update(id, { status: archived ? "ARCHIVED" : "ACTIVE", updatedAt: new Date().toISOString() });
}

/** Append a real-time answer/correction to the explicitly selected existing lived day. */
export async function setHabitAnswer(habitId: string, answer: HabitAnswer, dayId?: string): Promise<boolean> {
  if (!HABIT_ANSWERS.includes(answer)) throw new Error("INVALID_HABIT_ANSWER");
  // Preserve canonical lazy-day lifecycle outside this transaction (including its post-commit automation).
  // Recheck the habit inside the answer transaction so a concurrent archive cannot pass the write guard.
  const existing = await db.habits.get(habitId);
  if (!existing || existing.status !== "ACTIVE") throw new Error("HABIT_NOT_FOUND");
  const selectedDay = dayId ?? (await ensureActiveDay()).id;
  return writeAtomically(["habits", "beyondDays"], async () => {
    const habit = await db.habits.get(habitId);
    if (!habit || habit.status !== "ACTIVE") throw new Error("HABIT_NOT_FOUND");
    const day = await db.beyondDays.get(selectedDay);
    if (!day) throw new Error("DAY_NOT_FOUND");
    if (Date.parse(day.startedAt) > Date.now()) throw new Error("FUTURE_DAY");
    const events = await db.events.where("beyondDayId").equals(day.id).toArray();
    const current = projectHabitAnswers(events).get(habitId) ?? "UNRECORDED";
    if (current === answer) return false;
    const correlationId = newId();
    await logEvent(day.id, "HABIT_SET", { commandId: correlationId, habitId, done: answer === "DONE", answer }, "USER", correlationId);
    return true;
  });
}

/** Compatibility gateway: existing callers retain their mark/undo meaning. */
export function setHabitDone(habitId: string, done: boolean, dayId?: string): Promise<boolean> {
  return setHabitAnswer(habitId, done ? "DONE" : "UNRECORDED", dayId);
}

/** ALFRED-ACT-001: one habit's effective answer on a lived day (UNRECORDED when none). */
export async function getHabitAnswer(habitId: string, dayId: string): Promise<HabitAnswer> {
  const events = await db.events.where("beyondDayId").equals(dayId).toArray();
  return projectHabitAnswers(events).get(habitId) ?? "UNRECORDED";
}

/**
 * ALFRED-ACT-001: UNDO of a tick Alfred or the free helper made at once. Puts back the answer the habit had before
 * (an appended HABIT_SET, exactly as un-ticking does), and only while the tick is still the effective answer, so a
 * later change by hand is never overwritten.
 */
export async function undoHabitDone(habitId: string, dayId: string, prior: HabitAnswer): Promise<boolean> {
  if (prior === "DONE" || !HABIT_ANSWERS.includes(prior)) return false;
  return writeAtomically(["habits", "beyondDays"], async () => {
    if (await getHabitAnswer(habitId, dayId) !== "DONE") return false;
    const correlationId = newId();
    await logEvent(dayId, "HABIT_SET", { commandId: correlationId, habitId, done: false, answer: prior }, "USER", correlationId);
    return true;
  });
}

export async function getHabitDone(dayId: string): Promise<Set<string>> {
  const events = await db.events.where("beyondDayId").equals(dayId).toArray();
  return new Set([...projectHabitAnswers(events)].filter(([, answer]) => answer === "DONE").map(([id]) => id));
}
