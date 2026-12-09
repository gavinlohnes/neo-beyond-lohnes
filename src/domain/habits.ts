export const HABIT_SCHEDULE_KINDS = ["ANY_DAY", "WEEKDAYS", "WORK_DAYS", "DAYS_OFF", "TIMES_A_WEEK"] as const;
export type HabitScheduleKind = (typeof HABIT_SCHEDULE_KINDS)[number];
/** HABIT-QUOTA-001: "N times a week" (Monday-start weeks of lived days). 7 a week is ANY_DAY. */
export const HABIT_PER_WEEK_MIN = 1;
export const HABIT_PER_WEEK_MAX = 6;
/** `perWeek` is set only for TIMES_A_WEEK; `weekdays` only for WEEKDAYS. */
export type HabitSchedule = { kind: HabitScheduleKind; weekdays?: number[]; perWeek?: number };
export type Habit = {
  id: string;
  name: string;
  /** The schedule in force from today's lived day on. */
  schedule: HabitSchedule;
  /**
   * GRAYSON-HABIT-EDIT-001 (L16a): every schedule the habit has had, oldest first, each from the lived day (YYYY-MM-DD)
   * it started. A schedule change never rewrites the past: an old day reads the schedule it had. Absent on a habit
   * never rescheduled, which reads its one schedule for every day, as before.
   */
  scheduleHistory?: { from: string; schedule: HabitSchedule }[];
  status: "ACTIVE" | "ARCHIVED";
  createdAt: string;
  updatedAt: string;
};

/** The lived day before any habit existed: the first entry of a history covers every earlier day. */
export const HABIT_SCHEDULE_ORIGIN = "0000-01-01";

/** L16a: the schedule a habit had on a lived day (YYYY-MM-DD). */
export function habitScheduleOn(habit: Habit, date: string): HabitSchedule {
  const history = habit.scheduleHistory;
  if (!history?.length) return habit.schedule;
  let schedule = history[0]!.schedule;
  for (const entry of history) if (entry.from <= date) schedule = entry.schedule;
  return schedule;
}

/** L16a: the habit as it stood on a lived day (its schedule then), for readers that take a whole habit. */
export function habitOn(habit: Habit, date: string): Habit {
  return habit.scheduleHistory?.length ? { ...habit, schedule: habitScheduleOn(habit, date) } : habit;
}

export function sameSchedule(a: HabitSchedule, b: HabitSchedule): boolean {
  return a.kind === b.kind && (a.perWeek ?? null) === (b.perWeek ?? null) && (a.weekdays ?? []).join(",") === (b.weekdays ?? []).join(",");
}

/**
 * L16a: the history after a change to `next` from lived day `from`. The first change keeps the old schedule for every
 * earlier day; a second change the same day replaces that day's entry; a change back to what the day before had
 * drops the entry.
 */
export function rescheduleHistory(habit: Habit, next: HabitSchedule, from: string): { from: string; schedule: HabitSchedule }[] {
  const history = habit.scheduleHistory?.length ? [...habit.scheduleHistory] : [{ from: HABIT_SCHEDULE_ORIGIN, schedule: habit.schedule }];
  while (history.length > 1 && history.at(-1)!.from >= from) history.pop();
  if (history.length === 1 && history[0]!.from >= from) return [{ from: HABIT_SCHEDULE_ORIGIN, schedule: next }];
  if (sameSchedule(history.at(-1)!.schedule, next)) return history;
  return [...history, { from, schedule: next }];
}

/** Explicit answers are additive. A legacy false meant undo, never an explicit negative answer. */
export const HABIT_ANSWERS = ["DONE", "NOT_DONE", "UNRECORDED"] as const;
export type HabitAnswer = (typeof HABIT_ANSWERS)[number];
export const HABIT_ANSWER_LABEL: Record<HabitAnswer, string> = {
  DONE: "Done", NOT_DONE: "Didn't do it", UNRECORDED: "Not recorded",
};

export function habitAnswerOf(payload: unknown): { habitId: string; answer: HabitAnswer } | null {
  if (!payload || typeof payload !== "object") return null;
  const p = payload as { habitId?: unknown; done?: unknown; answer?: unknown };
  if (typeof p.habitId !== "string" || typeof p.done !== "boolean") return null;
  if (p.answer === undefined) return { habitId: p.habitId, answer: p.done ? "DONE" : "UNRECORDED" };
  if (!HABIT_ANSWERS.includes(p.answer as HabitAnswer) || p.done !== (p.answer === "DONE")) return null;
  return { habitId: p.habitId, answer: p.answer as HabitAnswer };
}

/** Caller supplies the selected day's events; history is append-only and latest valid event wins. */
export function projectHabitAnswers(events: readonly { type: string; occurredAt: string; seq?: number; payload: unknown }[]): Map<string, HabitAnswer> {
  const answers = new Map<string, HabitAnswer>();
  for (const event of [...events].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || (a.seq ?? 0) - (b.seq ?? 0))) {
    if (event.type !== "HABIT_SET") continue;
    const p = habitAnswerOf(event.payload);
    if (p) answers.set(p.habitId, p.answer);
  }
  return answers;
}
