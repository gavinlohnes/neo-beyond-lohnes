import { RRule } from "rrule";
import { mostRecentBoundaryAtOrBefore } from "../engine/dayRollover";
import { formatLocalDate } from "../engine/scheduledContext";
import type { RecurrenceRule } from "../domain/intent/types";

/**
 * The plain repeats Home writes (every N weeks, months or years), and GRAYSON-HOME-FROM-DONE-001's other way to count:
 * from the day he did the job instead of its due date. Pure; no reads, no writes.
 */
export const REPEAT_UNITS = ["WEEKS", "MONTHS", "YEARS"] as const;
export type RepeatUnit = (typeof REPEAT_UNITS)[number];
export type CountsFrom = "DUE" | "DONE";

const UNIT_WORD: Record<RepeatUnit, [string, string]> = { WEEKS: ["week", "weeks"], MONTHS: ["month", "months"], YEARS: ["year", "years"] };
const describeLength = (every: number, unit: RepeatUnit) => `${every} ${UNIT_WORD[unit][every === 1 ? 0 : 1]}`;
export const describeRepeat = (every: number, unit: RepeatUnit) => `every ${every === 1 ? UNIT_WORD[unit][0] : describeLength(every, unit)}`;

/** An anchored rule (DTSTART on the first due date), the same form buildRecurrenceRule writes. */
export function repeatRule(every: number, unit: RepeatUnit, firstDue: string): string {
  const freq = unit === "WEEKS" ? RRule.WEEKLY : unit === "MONTHS" ? RRule.MONTHLY : RRule.YEARLY;
  return new RRule({ freq, interval: every, dtstart: new Date(`${firstDue}T00:00:00Z`) }).toString();
}

/**
 * GRAYSON-HOME-PEOPLE-EDIT-001: the repeat a home job's rule says, for the EDIT form. Null when the rule isn't one the
 * existing helpers write (every N weeks, months or years), so the form can't rebuild it and EDIT says so instead.
 */
export function repeatOf(rrule: string | undefined): { every: number; unit: RepeatUnit } | null {
  if (!rrule) return null;
  try {
    const o = RRule.fromString(rrule).origOptions;
    const unit: RepeatUnit | null = o.freq === RRule.WEEKLY ? "WEEKS" : o.freq === RRule.MONTHLY ? "MONTHS" : o.freq === RRule.YEARLY ? "YEARS" : null;
    const every = o.interval ?? 1;
    const extra = o.byweekday !== undefined || o.bymonthday !== undefined || o.bymonth !== undefined || o.count !== undefined || o.until !== undefined || o.bysetpos !== undefined;
    return unit && !extra && Number.isInteger(every) && every >= 1 && every <= 60 ? { every, unit } : null;
  } catch {
    return null;
  }
}

/** The day a done belongs to: his lived day (16:30 to 16:30), named by the date it starts on. */
export const doneDay = (at: Date): string => formatLocalDate(mostRecentBoundaryAtOrBefore(at));

/** A date plus the repeat's length. A month too short for the day number takes its last day (Jan 31 + 1 month: Feb 28). */
function addLength(from: string, every: number, unit: RepeatUnit): string {
  const [year, month, day] = from.split("-").map(Number) as [number, number, number];
  if (unit === "WEEKS") return new Date(Date.UTC(year, month - 1, day + 7 * every)).toISOString().slice(0, 10);
  const months = month - 1 + every * (unit === "YEARS" ? 12 : 1);
  const lastDay = new Date(Date.UTC(year, months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, months, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

/**
 * The next one of a repeat that counts from when he does it: its due date, and the same repeat anchored there. Null when
 * the repeat counts from its due date, or isn't a plain one (then it keeps counting from the due date, as before).
 */
export function nextFromDone(recurrence: RecurrenceRule | undefined, doneAt: Date): { dueAt: string; recurrence: RecurrenceRule } | null {
  if (recurrence?.from !== "DONE") return null;
  const repeat = repeatOf(recurrence.rrule);
  if (!repeat) return null;
  const dueAt = addLength(doneDay(doneAt), repeat.every, repeat.unit);
  return { dueAt, recurrence: { rrule: repeatRule(repeat.every, repeat.unit, dueAt), from: "DONE" } };
}

/**
 * GRAYSON-HOME-REST-001: where a job lands when he rests it until `until`: its first repeat date on or after that day, or
 * the day itself for a job that counts from when he does it. Null when the repeat has an end (a count or a last date),
 * which a rest can't keep yet, or isn't a rule that can be read.
 */
export function restDate(recurrence: RecurrenceRule, until: string): string | null {
  try {
    const rule = RRule.fromString(recurrence.rrule);
    if (rule.origOptions.count != null || rule.origOptions.until != null) return null;
    if (recurrence.from === "DONE" && repeatOf(recurrence.rrule)) return until;
    return rule.after(new Date(`${until}T00:00:00Z`), true)?.toISOString().slice(0, 10) ?? null;
  } catch {
    return null;
  }
}

const monthDay = (date: string, year: boolean) => new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", ...(year ? { year: "numeric" } : {}) });

/** "Next one: Apr 24, 3 months from today." for the DONE confirm. Before 16:30 it names the day he's still in. */
export function describeNextFromDone(recurrence: RecurrenceRule | undefined, now: Date): string | null {
  const next = nextFromDone(recurrence, now);
  const repeat = repeatOf(recurrence?.rrule);
  if (!next || !repeat) return null;
  const on = doneDay(now);
  const from = on === formatLocalDate(now) ? "today" : `${monthDay(on, false)}, your day until 16:30`;
  return `Next one: ${monthDay(next.dueAt, next.dueAt.slice(0, 4) !== on.slice(0, 4))}, ${describeLength(repeat.every, repeat.unit)} from ${from}.`;
}

export const FROM_DONE_WORDS = "from when you do it";
