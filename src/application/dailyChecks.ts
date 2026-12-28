import { db } from "../persistence/db";
import { DEFAULT_SCHEDULE_PATTERN, formatLocalDate } from "../engine/scheduledContext";
import { parseDailyChecksSettings } from "../persistence/dailyChecksValidation";
import {
  DEFAULT_NOTES, EATING_CHECK, habitCheck, habitIdOf, NOTE_MAX, QUIT_CHECK, recordFromCardio, recordFromRun, recordFromSession, recordFromWatch,
  recordsByHabit, twoWeekQuestionDue, type CheckKey, type DailyChecksSettings, type DayRecord, type RecordKind,
} from "../domain/dailyChecks";
import { WORKOUT_TEMPLATES } from "../domain/workout/types";
import { matchGarminWorkouts } from "../domain/health/workoutImport";
import type { HabitAnswer, Habit, HabitSchedule } from "../domain/habits";
import { writeAtomically } from "./atomicWrite";
import { createHabit, setHabitAnswer, getHabitAnswer, type HabitInput } from "./habitCommands";
import { getActiveHabits, getHabitCalendar } from "./habitQueries";
import { getQuitHabit, getStandingCleanDayEvents } from "./quitQueries";
import { removeCleanDay, undoCleanDayRemove } from "./quitCommands";
import { getStandingDrinks } from "./drinkQueries";
import type { DrinkDetails } from "../domain/body/drinks";
import { getEatingWindowSettings, getEatingWindowView, livedDateOf, readMarks, pauseEatingWindow, resumeEatingWindow, undoPauseChange, type EatingWindowView, type PauseUndo } from "./eatingWindow";
import { currentPause, endPauses, isPausedOn, withPause, type PauseSpan } from "../domain/body/eatingPlan";
import { getEffectiveWorkoutSessions } from "./effectiveSessions";
import { getCustomTemplates } from "./customTemplateQueries";
import { getRunningHome } from "./runningQueries";
import { readGarminWorkoutSettings } from "./externalWorkouts";
import { livedDayStartOf } from "./reflect";

/**
 * GRAYSON-DAILY-CHECKS-001 (L16b): Daily checks (YOU › Daily checks). The list is a presentation preference on the
 * schedulePatterns "current" row: no new table, no Dexie version, carried by native backups. Answers go through the
 * existing habit answer and clean-day commands, so History, the Habits panel and the quit tracker read them unchanged.
 */

export async function getDailyChecksSettings(): Promise<DailyChecksSettings | null> {
  return parseDailyChecksSettings((await db.schedulePatterns.get("current"))?.dailyChecks);
}

/** UNDO for a list change: only while that change is still the latest one. */
export interface ChecksUndo { before: DailyChecksSettings | null; setAt: string }

async function changeSettings(change: (current: DailyChecksSettings) => DailyChecksSettings, extraTables: readonly string[] = [], extra?: () => Promise<void>): Promise<ChecksUndo> {
  return writeAtomically(["schedulePatterns", ...extraTables], async () => {
    const row = await db.schedulePatterns.get("current");
    const before = parseDailyChecksSettings(row?.dailyChecks);
    if (!before) throw new Error("Set up Daily checks first.");
    await extra?.();
    const setAt = laterStamp(before.setAt);
    await db.schedulePatterns.put({ ...(row ?? DEFAULT_SCHEDULE_PATTERN), dailyChecks: { ...change(before), setAt } });
    return { before, setAt };
  });
}

function laterStamp(previous: string): string {
  const at = Math.max(Date.now(), Date.parse(previous) + 1);
  return new Date(Number.isFinite(at) ? at : Date.now()).toISOString();
}

/** Puts the list back as it was. Returns false when it changed again since. */
export async function undoChecksChange(undo: ChecksUndo): Promise<boolean> {
  return writeAtomically(["schedulePatterns"], async () => {
    const row = await db.schedulePatterns.get("current");
    const current = parseDailyChecksSettings(row?.dailyChecks);
    if (current?.setAt !== undo.setAt) return false;
    const { dailyChecks: _drop, ...rest } = row ?? DEFAULT_SCHEDULE_PATTERN;
    await db.schedulePatterns.put(undo.before ? { ...rest, dailyChecks: undo.before } : rest);
    return true;
  });
}

/**
 * One tap on SET UP: his habits as they are, the quit tracker if he has one, the Eating Window if it's on, and two new
 * ordinary habits, Light exercise and Vigorous exercise, which he can rename or remove. Returns null if already set up.
 */
export async function setUpDailyChecks(): Promise<DailyChecksSettings | null> {
  return writeAtomically(["schedulePatterns", "habits", "quitHabits"], async () => {
    const row = await db.schedulePatterns.get("current");
    if (parseDailyChecksSettings(row?.dailyChecks)) return null;
    const [habits, quit, eating] = await Promise.all([getActiveHabits(), getQuitHabit(), getEatingWindowSettings()]);
    const light = await createHabit({ name: "Light exercise", kind: "ANY_DAY" });
    const vigorous = await createHabit({ name: "Vigorous exercise", kind: "ANY_DAY" });
    const settings: DailyChecksSettings = {
      checks: [
        ...(quit ? [QUIT_CHECK] : []), ...(eating?.enabled ? [EATING_CHECK] : []),
        habitCheck(light.id), habitCheck(vigorous.id), ...habits.map((h) => habitCheck(h.id)),
      ],
      records: { LIFT: vigorous.id, RUN: vigorous.id, WALK: light.id },
      notes: { [habitCheck(light.id)]: DEFAULT_NOTES.light, [habitCheck(vigorous.id)]: DEFAULT_NOTES.vigorous },
      asked: [],
      setAt: new Date().toISOString(),
    };
    await db.schedulePatterns.put({ ...(row ?? DEFAULT_SCHEDULE_PATTERN), dailyChecks: settings });
    return settings;
  });
}

/** ADD A CHECK: a new habit (through createHabit), added to the end of the list. */
export async function addCheck(input: HabitInput): Promise<{ habit: Habit; undo: ChecksUndo }> {
  let habit: Habit | null = null;
  const undo = await changeSettings((s) => ({ ...s, checks: [...s.checks, habitCheck(habit!.id)] }), ["habits"], async () => { habit = await createHabit(input); });
  return { habit: habit!, undo };
}

/**
 * UNDO of ADD A CHECK: the list as it was and the new habit gone, as if never added. If he answered it since, the habit
 * is put away instead (its answers stay). False when the list changed again since.
 */
export async function undoAddCheck(added: { habit: Habit; undo: ChecksUndo }): Promise<boolean> {
  return writeAtomically(["schedulePatterns", "habits"], async () => {
    if (!(await undoChecksChange(added.undo))) return false;
    const answered = await db.events.where("type").equals("HABIT_SET").filter((e) => (e.payload as { habitId?: unknown }).habitId === added.habit.id).count();
    const habit = await db.habits.get(added.habit.id);
    if (!habit) return true;
    if (answered) await db.habits.put({ ...habit, status: "ARCHIVED", updatedAt: laterStamp(habit.updatedAt) });
    else await db.habits.delete(added.habit.id);
    return true;
  });
}

/** Show an existing habit, the quit tracker or the Eating Window on the list. */
export function showCheck(key: CheckKey): Promise<ChecksUndo> {
  return changeSettings((s) => ({ ...s, checks: s.checks.includes(key) ? s.checks : [...s.checks, key] }));
}

/** Take a check off the list. The habit, and every answer, stays (YOU › Plan › Life › Habits). */
export function hideCheck(key: CheckKey): Promise<ChecksUndo> {
  return changeSettings((s) => ({ ...s, checks: s.checks.filter((k) => k !== key) }));
}

/**
 * Move a check up (-1) or down (+1) past the next check he can see. A put-away habit, or the Eating Window while it is
 * off, keeps its place on the stored list but is skipped, so every move changes what he sees.
 */
export async function moveCheck(key: CheckKey, by: -1 | 1): Promise<ChecksUndo> {
  const [habits, quit, eating] = await Promise.all([getActiveHabits(), getQuitHabit(), getEatingWindowSettings()]);
  const active = new Set(habits.map((h) => h.id));
  const visible = (k: CheckKey) => k === QUIT_CHECK ? !!quit : k === EATING_CHECK ? !!eating?.enabled : active.has(habitIdOf(k) ?? "");
  return changeSettings((s) => {
    const i = s.checks.indexOf(key);
    let j = i + by;
    while (j >= 0 && j < s.checks.length && !visible(s.checks[j]!)) j += by;
    if (i < 0 || j < 0 || j >= s.checks.length) throw new Error(`${by < 0 ? "Already at the top" : "Already at the bottom"}.`);
    const checks = [...s.checks];
    [checks[i], checks[j]] = [checks[j]!, checks[i]!];
    return { ...s, checks };
  });
}

/** His one-line "what this is". Empty puts back the default. */
export async function setCheckNote(key: CheckKey, text: string): Promise<ChecksUndo> {
  const note = text.trim().replace(/\s+/g, " ");
  if (note.length > NOTE_MAX) throw new Error(`Keep it to ${NOTE_MAX} characters.`);
  return changeSettings((s) => {
    const notes = { ...s.notes };
    if (note) notes[key] = note; else delete notes[key];
    return { ...s, notes };
  });
}

/** Which kind of workout record lights which check; null lights none. */
export function setRecordCheck(kind: RecordKind, habitId: string | null): Promise<ChecksUndo> {
  return changeSettings((s) => {
    const records = { ...s.records };
    if (habitId) records[kind] = habitId; else delete records[kind];
    return { ...s, records };
  });
}

/** The two-week question, KEEP: never asked again for this check. */
export function keepCheck(habitId: string): Promise<ChecksUndo> {
  return changeSettings((s) => ({ ...s, asked: [...new Set([...s.asked, habitId])] }));
}

/** The two-week question, TAKE OFF: puts the habit away (its history stays) and never asks again. */
export async function takeOffCheck(habitId: string): Promise<{ undo: ChecksUndo; habitBefore: Habit }> {
  let habitBefore: Habit | null = null;
  const undo = await changeSettings((s) => ({ ...s, asked: [...new Set([...s.asked, habitId])] }), ["habits"], async () => {
    const habit = await db.habits.get(habitId);
    if (!habit) throw new Error("HABIT_NOT_FOUND");
    habitBefore = habit;
    await db.habits.put({ ...habit, status: "ARCHIVED", updatedAt: laterStamp(habit.updatedAt) });
  });
  return { undo, habitBefore: habitBefore! };
}

/** UNDO of TAKE OFF: the habit and the list back, the question with them. */
export async function undoTakeOff(taken: { undo: ChecksUndo; habitBefore: Habit }): Promise<boolean> {
  return writeAtomically(["schedulePatterns", "habits"], async () => {
    const habit = await db.habits.get(taken.habitBefore.id);
    if (!habit || habit.status !== "ARCHIVED") return false;
    if (!(await undoChecksChange(taken.undo))) return false;
    await db.habits.put(taken.habitBefore);
    return true;
  });
}

/** One answer on a lived day. Returns what UNDO needs, or null when nothing changed. */
export interface AnswerUndo { habitId: string; dayId: string; prior: HabitAnswer; next: HabitAnswer }
export async function answerCheck(habitId: string, answer: HabitAnswer, dayId: string): Promise<AnswerUndo | null> {
  const prior = await getHabitAnswer(habitId, dayId);
  return await setHabitAnswer(habitId, answer, dayId) ? { habitId, dayId, prior, next: answer } : null;
}

/** UNDO of answers, all or nothing: if any answer changed since, nothing is undone. */
export async function undoAnswers(undos: readonly AnswerUndo[]): Promise<boolean> {
  return writeAtomically(["habits", "beyondDays"], async () => {
    for (const u of undos) if (await getHabitAnswer(u.habitId, u.dayId) !== u.next) return false;
    for (const u of [...undos].reverse()) await setHabitAnswer(u.habitId, u.prior, u.dayId);
    return true;
  });
}

/** CONFIRM ALL: saves Done for each check lit from records and still unanswered on that day. */
export async function confirmFromRecords(habitIds: readonly string[], dayId: string): Promise<AnswerUndo[]> {
  const out: AnswerUndo[] = [];
  for (const id of habitIds) {
    if (await getHabitAnswer(id, dayId) !== "UNRECORDED") continue;
    const undo = await answerCheck(id, "DONE", dayId);
    if (undo) out.push(undo);
  }
  return out;
}

/** Tapping the lit X again: removes that clean day (with UNDO through undoCleanDayRemove). */
export { removeCleanDay as clearNoAlcohol, undoCleanDayRemove as undoClearNoAlcohol };
/** L16c: the quit row's X ("No alcohol") and check ("Had a drink"), a day holding one or the other, each with one UNDO. */
export { markNoAlcohol, recordDrink, removeDrink, undoDrinkChange, type DrinkUndo } from "./drinkCommands";

/** L16c: the withdrawal note was read. Shown once; nothing he thinks about it is stored. */
export async function dismissDrinkNote(): Promise<void> {
  await changeSettings((current) => ({ ...current, drinkNoteSeen: true }));
}

/** L16d: UNDO of the checks' PAUSE or RESUME (and the eating window's, when the same tap paused it). */
export interface ChecksPauseUndo { checks: ChecksUndo; eating: PauseUndo | null }

/**
 * L16d (idea 12) · PAUSE on Daily checks: for today (1), 1 to 14 days, or until he resumes (null). The checks read
 * "Paused" and aren't counted to answer; the Eating Window, when it's on, pauses for the same days. One write.
 */
export async function pauseDailyChecks(days: number | null, now: Date = new Date()): Promise<ChecksPauseUndo> {
  return writeAtomically(["schedulePatterns"], async () => {
    const date = livedDateOf(now);
    const checks = await changeSettings((s) => ({ ...s, pauses: withPause(s.pauses, date, days, now.toISOString()) }));
    const eating = (await getEatingWindowSettings())?.enabled ? await pauseEatingWindow(days, now) : null;
    return { checks, eating };
  });
}
/** RESUME: today on, the checks (and the window, when it was paused) are back exactly as they were. */
export async function resumeDailyChecks(now: Date = new Date()): Promise<ChecksPauseUndo> {
  return writeAtomically(["schedulePatterns"], async () => {
    const date = livedDateOf(now);
    const checks = await changeSettings((s) => ({ ...s, pauses: endPauses(s.pauses, date) }));
    const eating = isPausedOn((await getEatingWindowSettings())?.pauses, date) ? await resumeEatingWindow(now) : null;
    return { checks, eating };
  });
}
/** UNDO of either; false (and nothing changed) when something moved on since. */
export async function undoChecksPause(undo: ChecksPauseUndo): Promise<boolean> {
  try {
    return await writeAtomically(["schedulePatterns"], async () => {
      if (!(await undoChecksChange(undo.checks))) throw new Error("STALE");
      if (undo.eating && !(await undoPauseChange(undo.eating))) throw new Error("STALE");
      return true;
    });
  } catch (e) {
    if (e instanceof Error && e.message === "STALE") return false;
    throw e;
  }
}

// ---------------------------------------------------------------- reading

export const CHECK_VIEW_DAYS = 84;

export interface CheckDay {
  date: string;
  dayId: string | null;
  answer: HabitAnswer;
  applies: boolean;
  /** Workout records on this day that light this check (never saved until he taps). */
  records: DayRecord[];
  /** Quit row only: the standing clean day on this date. */
  cleanEventId?: string;
  /** Quit row only (L16c): the standing drink record on this date. */
  drink?: { eventId: string; details: DrinkDetails };
  /** L16d: a paused day (it doesn't apply and reads "Paused"). */
  paused?: true;
}
export type CheckRow =
  | { key: CheckKey; kind: "HABIT"; habitId: string; name: string; note: string | null; schedule: HabitSchedule; days: CheckDay[] }
  | { key: CheckKey; kind: "QUIT"; name: string; note: string; days: CheckDay[] }
  | { key: CheckKey; kind: "EATING"; name: string; note: string; view: EatingWindowView | null;
      /** L16d: each recorded day's fast starts and ends, by day id (for fixing a past day). */
      marks: Record<string, { id: string; boundary: "CLOSED" | "OPENED"; at: string }[]> };

export interface DailyChecksView {
  settings: DailyChecksSettings | null;
  dates: { date: string; dayId: string | null }[];
  rows: CheckRow[];
  /** What can be put on the list: habits, the quit tracker, the Eating Window not shown now. */
  available: { key: CheckKey; name: string }[];
  /** Every active habit, for the record mapping choice. */
  habits: { id: string; name: string }[];
  twoWeek: { habitId: string; name: string } | null;
  /** L16d: the checks' pause covering today or later, if any. */
  pause: PauseSpan | null;
}

async function readRecords(dates: ReadonlySet<string>): Promise<Map<string, DayRecord[]>> {
  const timed = await readTimedRecords(dates);
  return new Map([...timed].map(([date, list]) => [date, list.map((t) => t.record)]));
}

/** L16g: a day's workout record with when it began and ended, for the day line and Google Calendar. */
export interface TimedRecord { record: DayRecord; at: string; end: string | null }

/** The workout records of these lived dates (YYYY-MM-DD), each with its start and end, oldest first per date. */
export async function readTimedRecords(dates: ReadonlySet<string>): Promise<Map<string, TimedRecord[]>> {
  const garmin = readGarminWorkoutSettings();
  const [sessions, days, custom, running, watch] = await Promise.all([
    getEffectiveWorkoutSessions(), db.beyondDays.toArray(), getCustomTemplates({ includeArchived: true }),
    getRunningHome(), db.externalWorkouts.toArray(),
  ]);
  const labels = new Map<string, string>(Object.keys(WORKOUT_TEMPLATES).map((id) => [id, id]));
  for (const t of custom) labels.set(t.id, t.name);
  const dayDate = new Map(days.map((d) => [d.id, formatLocalDate(livedDayStartOf(new Date(d.startedAt)))]));
  const out = new Map<string, TimedRecord[]>();
  const add = (date: string | undefined, record: DayRecord | null, at: string, end: string | undefined) => {
    if (!date || !record || !dates.has(date)) return;
    out.set(date, [...(out.get(date) ?? []), { record, at, end: end ?? null }].sort((a, b) => a.at.localeCompare(b.at)));
  };
  for (const s of sessions) add(dayDate.get(s.beyondDayId), recordFromSession(s, labels.get(s.templateId)), s.startedAt, s.endedAt);
  for (const r of running.history) add(r.dayDate, recordFromRun(r), r.startedAt, r.endedAt);
  for (const c of running.cardio.history) add(c.dayDate, recordFromCardio(c), c.startedAt, c.endedAt);
  // A watch workout already counted as a TRAIN lift, run or cardio session shows once, from TRAIN.
  const strength = sessions.filter((s) => (s.sessionType === "STANDARD" || s.sessionType === "REDUCED") && (s.status === "COMPLETED" || s.status === "PARTIAL"));
  const shown = watch.filter((w) => garmin.kinds.includes(w.edit?.kind ?? w.kind));
  const matched = matchGarminWorkouts(shown, running.history, strength, garmin, running.cardio.history);
  for (const w of shown) {
    if (matched.has(w.id)) continue;
    const start = new Date(w.startTime);
    if (!Number.isFinite(start.getTime())) continue;
    add(formatLocalDate(livedDayStartOf(start)), recordFromWatch(w), w.startTime, w.endTime);
  }
  return out;
}

export async function getDailyChecks(now: Date = new Date()): Promise<DailyChecksView> {
  const [settings, calendar, quit, cleanEvents, drinks, eatingSettings, allHabits] = await Promise.all([
    getDailyChecksSettings(), getHabitCalendar(now, CHECK_VIEW_DAYS), getQuitHabit(), getStandingCleanDayEvents(),
    getStandingDrinks(), getEatingWindowSettings(), getActiveHabits(),
  ]);
  const first = calendar.habits[0]?.history;
  const dates = first
    ? first.map((d) => ({ date: d.date, dayId: d.dayId }))
    : await datesWithoutHabits(now);
  const dateSet = new Set(dates.map((d) => d.date));
  const records = settings ? await readRecords(dateSet) : new Map<string, DayRecord[]>();
  const habitsById = new Map(calendar.habits.map((h) => [h.habit.id, h]));

  const cleanByDate = new Map<string, string>();
  const drinkByDate = new Map<string, NonNullable<CheckDay["drink"]>>();
  if (quit) {
    const days = await db.beyondDays.bulkGet([...new Set([...cleanEvents.flatMap((e) => e.beyondDayId ? [e.beyondDayId] : []), ...drinks.map((d) => d.dayId)])]);
    const dateOf = new Map(days.flatMap((d) => d ? [[d.id, formatLocalDate(livedDayStartOf(new Date(d.startedAt)))] as const] : []));
    for (const e of cleanEvents) { const date = e.beyondDayId ? dateOf.get(e.beyondDayId) : undefined; if (date && !cleanByDate.has(date)) cleanByDate.set(date, e.id); }
    for (const d of drinks) {
      const date = dateOf.get(d.dayId);
      if (date && !drinkByDate.has(date)) drinkByDate.set(date, { eventId: d.eventId, details: { ...(d.payload.drinks !== undefined ? { drinks: d.payload.drinks } : {}), ...(d.payload.at ? { at: d.payload.at } : {}) } });
    }
  }
  const eatingOn = !!eatingSettings?.enabled;
  const eatingView = settings?.checks.includes(EATING_CHECK) && eatingOn ? await getEatingWindowView(now).catch(() => null) : null;
  // L16d: a paused day doesn't apply and reads "Paused"; an answer already given stays.
  const pausedOn = (date: string) => isPausedOn(settings?.pauses, date);
  const pausing = (d: CheckDay): CheckDay => pausedOn(d.date) ? { ...d, applies: false, paused: true } : d;

  const rows: CheckRow[] = [];
  for (const key of settings?.checks ?? []) {
    const note = settings!.notes[key];
    const habitId = habitIdOf(key);
    if (habitId) {
      const h = habitsById.get(habitId);
      if (!h) continue; // put away or gone: not shown, kept on the list for BRING BACK
      const recordDays = dates.map((d) => recordsByHabit(records.get(d.date) ?? [], settings!.records).get(habitId) ?? []);
      rows.push({
        key, kind: "HABIT", habitId, name: h.habit.name, note: note ?? null, schedule: h.habit.schedule,
        days: h.history.map((d, i) => pausing({ date: d.date, dayId: d.dayId, answer: d.answer, applies: d.applies, records: recordDays[i] ?? [] })),
      });
    } else if (key === QUIT_CHECK && quit) {
      const since = formatLocalDate(livedDayStartOf(new Date(quit.createdAt)));
      rows.push({
        key, kind: "QUIT", name: quit.name, note: note ?? DEFAULT_NOTES.quit,
        days: dates.map((d) => {
          // L16c: the check is "Had a drink" (DONE), the X "No alcohol" (NOT_DONE). Neither recorded is Not recorded,
          // never "no alcohol". An older build could leave both on one day: the drink is the honest one to show.
          const drink = drinkByDate.get(d.date);
          const cleanEventId = drink ? undefined : cleanByDate.get(d.date);
          return pausing({ ...d, answer: drink ? "DONE" : cleanEventId ? "NOT_DONE" : "UNRECORDED", applies: d.date >= since, records: [], ...(cleanEventId ? { cleanEventId } : {}), ...(drink ? { drink } : {}) });
        }),
      });
    } else if (key === EATING_CHECK && eatingOn) {
      const marks: Record<string, { id: string; boundary: "CLOSED" | "OPENED"; at: string }[]> = {};
      const dayIds = new Set(dates.flatMap((d) => d.dayId ? [d.dayId] : []));
      const events = await db.events.where("type").anyOf(["EATING_WINDOW_MARKED", "EATING_WINDOW_MARK_VOIDED"]).toArray();
      for (const m of readMarks(events, null).marks.sort((a, b) => a.at.localeCompare(b.at) || (a.seq ?? 0) - (b.seq ?? 0))) {
        if (m.dayId && dayIds.has(m.dayId)) (marks[m.dayId] ??= []).push({ id: m.id, boundary: m.boundary, at: m.at });
      }
      rows.push({ key, kind: "EATING", name: "Eating Window", note: note ?? DEFAULT_NOTES.eating, view: eatingView, marks });
    }
  }

  const shown = new Set(settings?.checks ?? []);
  const available: DailyChecksView["available"] = [
    ...(quit && !shown.has(QUIT_CHECK) ? [{ key: QUIT_CHECK, name: quit.name }] : []),
    ...(eatingOn && !shown.has(EATING_CHECK) ? [{ key: EATING_CHECK, name: "Eating Window" }] : []),
    ...allHabits.filter((h) => !shown.has(habitCheck(h.id))).map((h) => ({ key: habitCheck(h.id), name: h.name })),
  ];

  let twoWeek: DailyChecksView["twoWeek"] = null;
  for (const row of rows) {
    if (row.kind !== "HABIT") continue;
    const habit = habitsById.get(row.habitId)!.habit;
    if (twoWeekQuestionDue({ habitId: row.habitId, createdDate: formatLocalDate(livedDayStartOf(new Date(habit.createdAt))), days: row.days, asked: settings!.asked })) {
      twoWeek = { habitId: row.habitId, name: row.name };
      break;
    }
  }
  const today = livedDateOf(now);
  return { settings, dates, rows, available, habits: allHabits.map((h) => ({ id: h.id, name: h.name })), twoWeek, pause: currentPause(settings?.pauses, today) };
}

/** With no habits the calendar has no rows; the dates still come from the same lived-day rule. */
async function datesWithoutHabits(now: Date) {
  const today = livedDayStartOf(now);
  const days = await db.beyondDays.toArray();
  return Array.from({ length: CHECK_VIEW_DAYS }, (_, i) => {
    const from = new Date(today); from.setDate(from.getDate() - (CHECK_VIEW_DAYS - 1 - i));
    const to = new Date(from); to.setDate(to.getDate() + 1);
    const record = days.filter((d) => new Date(d.startedAt) >= from && new Date(d.startedAt) < to && new Date(d.startedAt) <= now)
      .sort((a, b) => a.startedAt.localeCompare(b.startedAt)).at(-1);
    return { date: formatLocalDate(from), dayId: record?.id ?? null };
  });
}

/**
 * L16h: the checks still unanswered on the lived day his BEYOND day `dayId` belongs to (the night that is ending),
 * for TODAY's "Log the night" line. The date is the one whose day is `dayId`; failing that, the lived date of
 * `dayStartedAt`, so the answers land on the ending day even after 06:00 or the 16:30 rollover. Null with no
 * checks set up or that day out of view. The Eating Window row isn't counted: it isn't answered with a tap.
 */
export interface NightChecks { date: string; dayId: string; unanswered: number }
export async function getNightChecks(dayId: string, dayStartedAt: string, now: Date = new Date()): Promise<NightChecks | null> {
  const view = await getDailyChecks(now);
  if (!view.settings) return null;
  let index = view.dates.findIndex((d) => d.dayId === dayId);
  if (index < 0) {
    const date = formatLocalDate(livedDayStartOf(new Date(dayStartedAt)));
    index = view.dates.findIndex((d) => d.date === date && !!d.dayId);
  }
  if (index < 0) return null;
  const at = view.dates[index]!;
  const unanswered = view.rows.filter((r) => r.kind !== "EATING" && r.days[index]!.applies && r.days[index]!.answer === "UNRECORDED").length;
  return { date: at.date, dayId: at.dayId!, unanswered };
}
