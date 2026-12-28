/**
 * GRAYSON-DAILY-CHECKS-001 (L16b): Daily checks, pure rules. The list is his: which checks show and in what order, the
 * one-line "what this is" on each, which kind of workout record lights which check, and which checks he has already
 * been asked the two-week question about. Everything here is presentation and reading; answers stay habit answers
 * (HABIT_SET) and clean days (CLEAN_DAY_LOGGED). Nothing is saved from a record until he taps.
 */
import type { HabitAnswer } from "./habits";

/** A check is one of his habits, the quit tracker, or the Eating Window. Stored as a key. */
export type CheckKey = `habit:${string}` | "quit" | "eating";
export const QUIT_CHECK: CheckKey = "quit";
export const EATING_CHECK: CheckKey = "eating";
export const habitCheck = (habitId: string): CheckKey => `habit:${habitId}`;
export const habitIdOf = (key: string): string | null => key.startsWith("habit:") && key.length > 6 ? key.slice(6) : null;
export const isCheckKey = (key: string): key is CheckKey => key === QUIT_CHECK || key === EATING_CHECK || habitIdOf(key) !== null;

/** Kinds of workout record a check can be lit from. A walk is light; a lift or a run is vigorous (his to change). */
export const RECORD_KINDS = ["LIFT", "RUN", "WALK", "STRETCH", "OTHER"] as const;
export type RecordKind = (typeof RECORD_KINDS)[number];
export const RECORD_KIND_LABEL: Record<RecordKind, string> = {
  LIFT: "A lift", RUN: "A run", WALK: "A walk", STRETCH: "A stretch session", OTHER: "Cardio or another workout",
};

export interface DailyChecksSettings {
  /** The checks that show, in his order. */
  checks: CheckKey[];
  /** Which habit each kind of record lights; a kind left out lights nothing. */
  records: Partial<Record<RecordKind, string>>;
  /** His own one-line "what this is", by check key. */
  notes: Partial<Record<CheckKey, string>>;
  /** Habit ids already asked the two-week question (KEEP or TAKE OFF): never asked again. */
  asked: string[];
  /** L16c: the one-time withdrawal note on the quit row was read. */
  drinkNoteSeen?: boolean;
  /**
   * L16d: paused lived days (by start date, oldest first; `until` null until he resumes). A paused day reads "Paused"
   * and isn't counted to answer; answers already given stay.
   */
  pauses?: { from: string; until: string | null; setAt: string }[];
  setAt: string;
}

export const NOTE_MAX = 120;
export const DEFAULT_NOTES: Record<"quit" | "eating" | "light" | "vigorous", string> = {
  quit: "A day with no alcohol, only when you log it.",
  eating: "Your eating window from FUEL.",
  light: "A walk or easy movement.",
  vigorous: "A lift, a run or a hard effort.",
};

/** One workout on a lived day, as Daily checks reads it. */
export interface DayRecord { kind: RecordKind; source: "TRAIN" | "WATCH"; label: string }

/** The words on the row: "From your watch: Run, 32 min" or "From TRAIN: Workout B". */
export function recordLine(record: DayRecord): string {
  return `${record.source === "WATCH" ? "From your watch" : "From TRAIN"}: ${record.label}`;
}

const minutes = (startIso: string, endIso: string | undefined): number | null => {
  if (!endIso) return null;
  const ms = Date.parse(endIso) - Date.parse(startIso);
  return Number.isFinite(ms) && ms > 0 ? Math.max(1, Math.round(ms / 60000)) : null;
};

/** A finished TRAIN session. A planned, active or unreadable one is no record. */
export function recordFromSession(session: { sessionType: string; status: string; startedAt: string; endedAt?: string; templateId: string }, templateLabel: string | undefined): DayRecord | null {
  if (session.status !== "COMPLETED" && session.status !== "PARTIAL") return null;
  if (!Number.isFinite(Date.parse(session.startedAt))) return null;
  if (session.sessionType === "RECOVERY") return { kind: "STRETCH", source: "TRAIN", label: "Stretch" };
  if (session.sessionType !== "STANDARD" && session.sessionType !== "REDUCED") return null;
  const name = templateLabel ?? session.templateId;
  return { kind: "LIFT", source: "TRAIN", label: name.length <= 2 ? `Workout ${name}` : name };
}

/** A finished in-app run. */
export function recordFromRun(run: { status: string; startedAt: string; endedAt?: string; completedSeconds: number }): DayRecord | null {
  if (run.status === "ACTIVE" || !Number.isFinite(Date.parse(run.startedAt)) || !(run.completedSeconds > 0)) return null;
  return { kind: "RUN", source: "TRAIN", label: `Run, ${Math.max(1, Math.round(run.completedSeconds / 60))} min` };
}

/** TDP-3: a finished cardio session. The incline walk is a walk; the rest are what Garmin calls other workouts. */
export function recordFromCardio(session: { status: string; startedAt: string; completedSeconds: number; cardioId: string; name: string }): DayRecord | null {
  const run = recordFromRun(session);
  return run && { kind: session.cardioId === "incline-walk" ? "WALK" : "OTHER", source: "TRAIN", label: `${session.name}, ${Math.max(1, Math.round(session.completedSeconds / 60))} min` };
}

const WATCH_LABEL = { RUN: "Run", WALK: "Walk", STRENGTH: "Strength", OTHER: "Workout" } as const;
const WATCH_KIND: Record<keyof typeof WATCH_LABEL, RecordKind> = { RUN: "RUN", WALK: "WALK", STRENGTH: "LIFT", OTHER: "OTHER" };

/** A Garmin workout from Health Bridge, by his corrected kind. Hidden, removed or unreadable rows are no record. */
export function recordFromWatch(row: { kind: string; startTime: string; endTime: string; edit?: { kind?: string; hidden?: boolean; removed?: boolean } }): DayRecord | null {
  if (row.edit?.hidden || row.edit?.removed) return null;
  const kind = (row.edit?.kind ?? row.kind) as keyof typeof WATCH_LABEL;
  if (!(kind in WATCH_LABEL)) return null;
  const mins = minutes(row.startTime, row.endTime);
  if (mins === null) return null;
  return { kind: WATCH_KIND[kind], source: "WATCH", label: `${WATCH_LABEL[kind]}, ${mins} min` };
}

/** The records of one day that light each habit check, by his mapping. */
export function recordsByHabit(records: readonly DayRecord[], mapping: DailyChecksSettings["records"]): Map<string, DayRecord[]> {
  const out = new Map<string, DayRecord[]>();
  for (const record of records) {
    const habitId = mapping[record.kind];
    if (!habitId) continue;
    out.set(habitId, [...(out.get(habitId) ?? []), record]);
  }
  return out;
}

/** The neutral mark on a week square. Never a colour alone; never a score. */
export type DayMark = "YES" | "NO" | "RECORDS" | "NOT_TODAY" | "UNKNOWN";
export function dayMark(answer: HabitAnswer, applies: boolean, fromRecords: boolean): DayMark {
  if (answer === "DONE") return "YES";
  if (answer === "NOT_DONE") return "NO";
  if (fromRecords) return "RECORDS";
  return applies ? "UNKNOWN" : "NOT_TODAY";
}
export const DAY_MARK_LABEL: Record<DayMark, string> = {
  YES: "Done", NO: "Didn't do it", RECORDS: "From your records, not saved", NOT_TODAY: "Not scheduled", UNKNOWN: "Not recorded",
};

/** 4w and 12w: per block of 7 lived days, recorded yes / recorded no / unknown. No run, no streak. */
export interface WeekCount { from: string; yes: number; no: number; unknown: number }
export function weekCounts(days: readonly { date: string; answer: HabitAnswer; applies: boolean }[], weeks: number): WeekCount[] {
  const recent = days.slice(-weeks * 7);
  const out: WeekCount[] = [];
  for (let end = recent.length; end > 0; end -= 7) {
    const block = recent.slice(Math.max(0, end - 7), end);
    out.unshift({
      from: block[0]!.date,
      yes: block.filter((d) => d.answer === "DONE").length,
      no: block.filter((d) => d.answer === "NOT_DONE").length,
      unknown: block.filter((d) => d.applies && d.answer === "UNRECORDED").length,
    });
  }
  return out;
}

export const TWO_WEEK_DAYS = 14;
/**
 * The two-week question: the check applied on each of the last 14 lived days, existed on all of them, and none was
 * answered. Asked once per check, ever.
 */
export function twoWeekQuestionDue(input: { habitId: string; createdDate: string; days: readonly { date: string; answer: HabitAnswer; applies: boolean }[]; asked: readonly string[] }): boolean {
  if (input.asked.includes(input.habitId)) return false;
  const last = input.days.slice(-TWO_WEEK_DAYS);
  if (last.length < TWO_WEEK_DAYS || last[0]!.date < input.createdDate) return false;
  return last.every((d) => d.applies && d.answer === "UNRECORDED");
}

/** The line at the top: "2 to answer today", or nothing. */
export function toAnswerLine(count: number): string | null {
  return count > 0 ? `${count} to answer today` : null;
}
