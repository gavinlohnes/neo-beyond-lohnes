import { RRule } from "rrule";
import { INTENT_WRITE_TABLES, writeAtomically } from "./atomicWrite";
import { createObligation, modifyObligation, releaseObligation, reopenReleasedObligation } from "./intentCommands";
import { getObligation, getUnresolvedObligations } from "./intentQueries";
import { rememberFact, getMemories } from "./alfred/alfredMemory";
import { formatLocalDate } from "../engine/scheduledContext";
import type { AlfredMemory } from "../domain/alfred/types";
import type { Obligation } from "../domain/intent/types";
import { isValidLeadDays } from "../domain/intent/leadDays";

/**
 * RELATIONSHIPS-001 (owner go 2026-10-31, "Go relationships"): remember the people who matter with
 * the records BEYOND already has. A person's date is a PERSON fact Alfred keeps plus an ordinary
 * yearly-repeating commitment, saved together on the operator's confirm. No contact store, no
 * inferred relationships, no reminders beyond the commitment's own due date.
 */

export const OCCASIONS = ["Birthday", "Anniversary", "Other"] as const;
export type Occasion = (typeof OCCASIONS)[number];
/**
 * GRAYSON-COMING-UP-001: `leadDays` is Show it early, whole days 3 to 60 (the People form starts at 2 weeks). On EDIT,
 * null takes it off and left out keeps what the date has.
 */
export interface PersonDateInput { person: string; occasion: string; month: number; day: number; note?: string | undefined; leadDays?: number | null | undefined }

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS_IN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const pad = (n: number) => String(n).padStart(2, "0");

export function describeMonthDay(month: number, day: number): string { return `${MONTHS[month - 1]} ${day}`; }

/** The next calendar date (YYYY-MM-DD) on or after `today` for this month/day. Feb 29 waits for a leap year. */
export function nextAnnualDate(month: number, day: number, today: string): string {
  const year = Number(today.slice(0, 4));
  for (let y = year; y < year + 9; y++) {
    const candidate = `${y}-${pad(month)}-${pad(day)}`;
    const real = new Date(`${candidate}T12:00:00Z`);
    if (real.getUTCMonth() + 1 === month && real.getUTCDate() === day && candidate >= today) return candidate;
  }
  throw new Error("INVALID_DATE: that date never comes round.");
}

/** A yearly rule anchored on its first date, the same DTSTART form buildRecurrenceRule writes. */
export function yearlyRule(anchor: string): string {
  return new RRule({ freq: RRule.YEARLY, interval: 1, dtstart: new Date(`${anchor}T00:00:00Z`) }).toString();
}

/**
 * Alfred's repeat rules arrive as bare RRULE text. Unanchored, rrule.js counts from whatever moment
 * it happens to be parsed, so "every week" drifts to the day it's ticked done. Anchor it on the
 * due date (or today), and refuse a rule rrule.js can't read rather than store it.
 */
export function anchorRule(raw: string, anchor: string): string {
  const body = raw.trim().replace(/^RRULE:/i, "");
  if (/DTSTART/i.test(body)) { RRule.fromString(body); return body; }
  const anchored = `DTSTART:${anchor.replace(/-/g, "")}T000000Z\nRRULE:${body}`;
  // Review of #355: syntax alone isn't enough ("INTERVAL=abc" parses); it must produce a real date.
  const rule = RRule.fromString(anchored);
  if (!(Number.isInteger(rule.options.interval) && rule.options.interval > 0) || !rule.after(new Date(`${anchor}T00:00:00Z`), true)) throw new Error("INVALID_REPEAT");
  return anchored;
}

function validate(input: PersonDateInput) {
  const person = input.person.trim(), occasion = input.occasion.trim();
  if (!person) throw new Error("PERSON_REQUIRED: say who this is.");
  if (!occasion) throw new Error("OCCASION_REQUIRED: say what the date is.");
  if (!Number.isInteger(input.month) || input.month < 1 || input.month > 12) throw new Error("INVALID_DATE: month must be 1 to 12.");
  if (!Number.isInteger(input.day) || input.day < 1 || input.day > DAYS_IN[input.month - 1]!) throw new Error("INVALID_DATE: that day isn't in that month.");
  const leadDays = typeof input.leadDays === "number" ? input.leadDays : undefined;
  if (leadDays !== undefined && !isValidLeadDays(leadDays)) throw new Error("INVALID_LEAD: show it early takes 3 to 60 days.");
  return { person, occasion, note: input.note?.trim() || undefined, leadDays };
}

/** One fact and one yearly commitment, together or not at all. */
export async function addPersonDate(input: PersonDateInput, now = new Date()): Promise<{ memory: AlfredMemory; reminder: Obligation }> {
  const { person, occasion, note, leadDays } = validate(input);
  const due = nextAnnualDate(input.month, input.day, formatLocalDate(now));
  return writeAtomically(["alfredMemories", "beyondDays", ...INTENT_WRITE_TABLES], async () => {
    const memory = await rememberFact(`${person}: ${occasion.toLowerCase()} ${describeMonthDay(input.month, input.day)}${note ? `. ${note}` : ""}`, "PERSON", "PEOPLE");
    const reminder = await createObligation({
      title: `${person}'s ${occasion.toLowerCase()}`,
      dueAt: due,
      recurrence: { rrule: yearlyRule(due) },
      ...(note ? { description: note } : {}),
      ...(leadDays !== undefined ? { leadDays } : {}),
    });
    return { memory, reminder };
  });
}

export interface PeopleView {
  /** Unresolved yearly commitments, soonest first, with whole days until each. */
  upcoming: { reminder: Obligation; daysAway: number }[];
  /** What the operator asked Alfred to keep about people, newest first. */
  facts: AlfredMemory[];
}

// HOME-001 (review of #355): yearly "Home: " jobs belong to Home, not People.
const isYearly = (o: Obligation) => /FREQ=YEARLY/i.test(o.recurrence?.rrule ?? "") && !o.title.startsWith("Home: ");

export async function getPeopleView(now = new Date()): Promise<PeopleView> {
  const today = formatLocalDate(now);
  const [tasks, memories] = await Promise.all([getUnresolvedObligations(), getMemories()]);
  const days = (date: string) => Math.round((Date.parse(`${date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
  return {
    upcoming: tasks.filter((t) => isYearly(t) && t.dueAt).map((t) => ({ reminder: t, daysAway: days(t.dueAt!) }))
      .sort((a, b) => a.reminder.dueAt!.localeCompare(b.reminder.dueAt!)),
    facts: memories.filter((m) => m.topic === "PERSON").reverse(),
  };
}

/**
 * GRAYSON-HOME-PEOPLE-EDIT-001: what a person's date reads back as, for the EDIT form: "Sam's birthday" on its due
 * date, with its note. Null when the title isn't one People writes ("Name's occasion") or there's no due date.
 */
export function personDateOf(reminder: Obligation): (PersonDateInput & { note?: string }) | null {
  const at = reminder.title.lastIndexOf("'s ");
  if (at <= 0 || !reminder.dueAt || !isPlainYearly(reminder.recurrence?.rrule)) return null;
  const person = reminder.title.slice(0, at).trim(), said = reminder.title.slice(at + 3).trim();
  if (!person || !said) return null;
  const occasion = OCCASIONS.find((o) => o.toLowerCase() === said.toLowerCase()) ?? (said.charAt(0).toUpperCase() + said.slice(1));
  return { person, occasion, month: Number(reminder.dueAt.slice(5, 7)), day: Number(reminder.dueAt.slice(8, 10)), ...(reminder.description ? { note: reminder.description } : {}),
    ...(reminder.leadDays !== undefined ? { leadDays: reminder.leadDays } : {}) };
}

/** Only every year, no other parts: the rule People writes, so EDIT can rebuild it without simplifying another one. */
function isPlainYearly(rrule: string | undefined): boolean {
  if (!rrule) return false;
  try {
    const o = RRule.fromString(rrule).origOptions;
    return o.freq === RRule.YEARLY && (o.interval ?? 1) === 1 && o.count === undefined && o.until === undefined && o.byweekday === undefined && o.bysetpos === undefined;
  } catch { return false; }
}

/** What EDIT changed, so UNDO can put the date back exactly. */
export interface PersonDateUndo { obligationId: string; afterUpdatedAt: string; before: { title: string; description?: string; dueAt?: string; rrule?: string; leadDays?: number } }

async function openPersonDate(obligationId: string) {
  const date = await getObligation(obligationId);
  if (!date || !isYearly(date)) throw new Error("PERSON_DATE_NOT_FOUND: that date could not be found.");
  if (date.status !== "OPEN" && date.status !== "WAITING") throw new Error("PERSON_DATE_RESOLVED: that date is already done or removed.");
  return date;
}

/**
 * GRAYSON-HOME-PEOPLE-EDIT-001: EDIT a person's yearly date. Changes the open reminder itself (never adds a second):
 * the title, the note, the next date and its yearly rule. Renaming the person changes this date only.
 */
export async function editPersonDate(obligationId: string, input: PersonDateInput, now = new Date()): Promise<PersonDateUndo> {
  const { person, occasion, note, leadDays } = validate(input);
  const due = nextAnnualDate(input.month, input.day, formatLocalDate(now));
  const date = await openPersonDate(obligationId);
  if (!personDateOf(date)) throw new Error("PERSON_DATE_NOT_EDITABLE: this date's repeat isn't a plain yearly one, so it can't be edited here. Nothing changed.");
  if (!note && date.description) throw new Error("NOTE_CANNOT_BE_EMPTIED: the note can be changed here, not emptied. Nothing changed.");
  const before: PersonDateUndo["before"] = { title: date.title, ...(date.description ? { description: date.description } : {}),
    ...(date.dueAt ? { dueAt: date.dueAt } : {}), ...(date.recurrence ? { rrule: date.recurrence.rrule } : {}),
    ...(date.leadDays !== undefined ? { leadDays: date.leadDays } : {}) };
  const after = await modifyObligation(obligationId, { title: `${person}'s ${occasion.toLowerCase()}`, dueAt: due, recurrence: { rrule: yearlyRule(due) }, ...(note ? { description: note } : {}),
    ...(input.leadDays !== undefined ? { leadDays: leadDays ?? null } : {}) });
  return { obligationId, afterUpdatedAt: after.updatedAt, before };
}

/** UNDO after EDIT: the date as it was. */
export async function undoPersonDateEdit(undo: PersonDateUndo): Promise<void> {
  const date = await openPersonDate(undo.obligationId);
  if (date.updatedAt !== undo.afterUpdatedAt) throw new Error("CHANGED_SINCE: it changed again since, so nothing was undone.");
  const b = undo.before;
  await modifyObligation(undo.obligationId, { title: b.title, ...(b.description ? { description: b.description } : {}), ...(b.dueAt ? { dueAt: b.dueAt } : {}), ...(b.rrule ? { recurrence: { rrule: b.rrule } } : {}), leadDays: b.leadDays ?? null });
}

/** GRAYSON-HOME-PEOPLE-EDIT-001: REMOVE a person's date. A release ("Removed in People"), so no next one is made. */
export async function removePersonDate(obligationId: string): Promise<void> {
  await openPersonDate(obligationId);
  await releaseObligation(obligationId, "Removed in People");
}

/** UNDO after REMOVE: the date is back with its day and yearly repeat. */
export async function undoPersonDateRemove(obligationId: string): Promise<void> {
  await reopenReleasedObligation(obligationId);
}
