import { RRule } from "rrule";
import { INTENT_WRITE_TABLES, writeAtomically } from "./atomicWrite";
import { createObligation, modifyObligation, releaseObligation, reopenReleasedObligation } from "./intentCommands";
import { getObligation, getObligations } from "./intentQueries";
import { isClockTime } from "./bridgePlan";
import { getMemories, rememberFact } from "./alfred/alfredMemory";
import { formatLocalDate } from "../engine/scheduledContext";
import type { AlfredMemory } from "../domain/alfred/types";
import type { Obligation } from "../domain/intent/types";
import { isValidLeadDays } from "../domain/intent/leadDays";

/**
 * HOME-001 (owner go 2026-10-31, "Go home"): keep the house running with records BEYOND already has.
 * A home item is a HOME fact Alfred keeps (filter size, model number, who to call) and, if it
 * repeats, an ordinary repeating commitment titled "Home: …", saved together on the operator's
 * confirm. The visible "Home: " title is how the Home view finds them again, also after a repeat
 * creates the next one. No new store, no nagging, nothing marked overdue beyond its own date.
 */

export const HOME_PREFIX = "Home: ";
export const REPEAT_UNITS = ["WEEKS", "MONTHS", "YEARS"] as const;
export type RepeatUnit = (typeof REPEAT_UNITS)[number];
export interface HomeItemInput {
  item: string;
  details?: string | undefined;
  repeat?: { every: number; unit: RepeatUnit; firstDue: string } | undefined;
  /** GRAYSON-C3.4a: HH:MM on the due day (REMIND-AT-001's remindAt). Only with a repeat; an omitted time uses the existing 16:00 default. */
  remindAt?: string | undefined;
  /**
   * GRAYSON-SEASON-PACKS-001: false keeps the details as the reminder's words only, with no HOME fact. Defaults to
   * true, so a job typed by hand still keeps its details as something BEYOND knows about the house.
   */
  keepFact?: boolean | undefined;
  /** GRAYSON-COMING-UP-001: Show it early, whole days 3 to 60. Only with a repeat; missing means the usual two days. */
  leadDays?: number | undefined;
}

/**
 * A real calendar date in YYYY-MM-DD. Review of #360: Date.parse rolls "2027-02-30" over to
 * March 2, so the date must read back unchanged, not just look right.
 */
export function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
const UNIT_WORD: Record<RepeatUnit, [string, string]> = { WEEKS: ["week", "weeks"], MONTHS: ["month", "months"], YEARS: ["year", "years"] };
export const describeRepeat = (every: number, unit: RepeatUnit) => `every ${every === 1 ? UNIT_WORD[unit][0] : `${every} ${UNIT_WORD[unit][1]}`}`;

/** An anchored rule (DTSTART on the first due date), the same form buildRecurrenceRule writes. */
export function repeatRule(every: number, unit: RepeatUnit, firstDue: string): string {
  const freq = unit === "WEEKS" ? RRule.WEEKLY : unit === "MONTHS" ? RRule.MONTHLY : RRule.YEARLY;
  return new RRule({ freq, interval: every, dtstart: new Date(`${firstDue}T00:00:00Z`) }).toString();
}

function validate(input: HomeItemInput) {
  const item = input.item.trim(), details = input.details?.trim() || undefined;
  if (!item) throw new Error("ITEM_REQUIRED: say what this is.");
  if (item.length > 80) throw new Error("ITEM_TOO_LONG: keep the name short.");
  if (!details && !input.repeat) throw new Error("NOTHING_TO_KEEP: add details, a repeat, or both.");
  if (input.keepFact === false && !input.repeat) throw new Error("NOTHING_TO_KEEP: without a fact, a job needs a repeat.");
  const r = input.repeat;
  if (r && (!Number.isInteger(r.every) || r.every < 1 || r.every > 60)) throw new Error("INVALID_REPEAT: repeat every 1 to 60.");
  if (r && !isRealDate(r.firstDue)) throw new Error("INVALID_DATE: give a real next due date.");
  const remindAt = input.remindAt?.trim() || undefined;
  if (remindAt && !r) throw new Error("REMIND_AT_NEEDS_REPEAT: an alert time goes with a repeating job.");
  if (remindAt && !isClockTime(remindAt)) throw new Error("INVALID_TIME: give the alert time as HH:MM.");
  const leadDays = input.leadDays ?? undefined;
  if (leadDays !== undefined && !r) throw new Error("LEAD_NEEDS_REPEAT: showing early goes with a repeating job.");
  if (leadDays !== undefined && !isValidLeadDays(leadDays)) throw new Error("INVALID_LEAD: show it early takes 3 to 60 days.");
  return { item, details, repeat: r, remindAt, keepFact: input.keepFact !== false, leadDays };
}

const HOME_WRITE_TABLES = ["alfredMemories", "beyondDays", ...INTENT_WRITE_TABLES];

/** The fact (if any) and the repeating reminder (if any), together or not at all. */
export async function addHomeItem(input: HomeItemInput): Promise<{ memory: AlfredMemory | null; reminder: Obligation | null }> {
  const valid = validate(input);
  // Keep the callback async and awaiting: Dexie follows native await only inside it, and a plain
  // `() => writeHomeItem(valid)` commits the transaction early (PrematureCommitError).
  return writeAtomically(HOME_WRITE_TABLES, async () => await writeHomeItem(valid));
}

/**
 * GRAYSON-SEASON-PACKS-001: several home jobs on one confirm, all or none. Every job is checked before anything
 * is written, so one bad job saves nothing.
 */
export async function addHomeItems(inputs: readonly HomeItemInput[]): Promise<{ memory: AlfredMemory | null; reminder: Obligation | null }[]> {
  if (inputs.length === 0) throw new Error("NOTHING_TO_KEEP: tick at least one job.");
  const valid = inputs.map(validate);
  return writeAtomically(HOME_WRITE_TABLES, async () => {
    const saved = [];
    for (const one of valid) saved.push(await writeHomeItem(one));
    return saved;
  });
}

async function writeHomeItem({ item, details, repeat, remindAt, keepFact, leadDays }: ReturnType<typeof validate>) {
  const memory = details && keepFact ? await rememberFact(`${item}: ${details}`, "HOME", "HOME") : null;
  const reminder = repeat ? await createObligation({
    title: `${HOME_PREFIX}${item}`,
    dueAt: repeat.firstDue,
    ...(remindAt ? { remindAt } : {}),
    ...(leadDays !== undefined ? { leadDays } : {}),
    recurrence: { rrule: repeatRule(repeat.every, repeat.unit, repeat.firstDue) },
    ...(details ? { description: details } : {}),
  }) : null;
  return { memory, reminder };
}

/** GRAYSON-HOME-LASTDONE-001: one past done of a home job, on his local date, with the note he left. */
export interface HomeDone { on: string; note?: string }
export const HOME_HISTORY_MAX = 10;

/**
 * Pure. The dones of one home job: SATISFIED "Home: " obligations with exactly this title, newest first, at most 10.
 * Occurrences carry no series id, so the exact title is the join (a renamed job starts a fresh history). RELEASED
 * ("not a task") instances are not dones.
 */
export function homeHistory(all: readonly Obligation[], title: string): HomeDone[] {
  return all
    .filter((o) => o.status === "SATISFIED" && o.title === title && o.title.startsWith(HOME_PREFIX) && o.resolvedAt)
    .sort((a, b) => b.resolvedAt!.localeCompare(a.resolvedAt!) || b.id.localeCompare(a.id))
    .slice(0, HOME_HISTORY_MAX)
    .map((o) => ({ on: formatLocalDate(new Date(o.resolvedAt!)), ...(o.resolutionNote?.trim() ? { note: o.resolutionNote.trim() } : {}) }));
}

export interface HomeView {
  /**
   * Open "Home: " commitments, soonest first, with whole days until each (negative: still open after its date).
   * GRAYSON-HOME-LASTDONE-001: with its last done and its dones (newest first, up to 10).
   */
  due: { reminder: Obligation; daysAway: number | null; lastDone?: HomeDone; history: HomeDone[]; doneCount: number }[];
  /** What the operator asked Alfred to keep about the home, newest first. */
  facts: AlfredMemory[];
}

export async function getHomeView(now = new Date()): Promise<HomeView> {
  const today = formatLocalDate(now);
  // One obligations read for the whole view: the open jobs and their past dones both come from it.
  const [all, memories] = await Promise.all([getObligations(), getMemories()]);
  const tasks = all.filter((o) => o.status === "OPEN" || o.status === "WAITING");
  const days = (date: string) => Math.round((Date.parse(`${date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
  const doneCount = (title: string) => all.filter((o) => o.status === "SATISFIED" && o.title === title && o.resolvedAt).length;
  return {
    due: tasks.filter((t) => t.title.startsWith(HOME_PREFIX))
      .map((t) => { const history = homeHistory(all, t.title); return { reminder: t, daysAway: t.dueAt ? days(t.dueAt) : null, ...(history[0] ? { lastDone: history[0] } : {}), history, doneCount: doneCount(t.title) }; })
      .sort((a, b) => (a.reminder.dueAt ?? "9999").localeCompare(b.reminder.dueAt ?? "9999")),
    facts: memories.filter((m) => m.topic === "HOME").reverse(),
  };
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

/** GRAYSON-COMING-UP-001: `leadDays` null takes Show it early off; left out keeps what the job has. */
export interface HomeJobEdit { item: string; details?: string | undefined; every: number; unit: RepeatUnit; nextDue: string; remindAt?: string | undefined; leadDays?: number | null | undefined }
/** What EDIT changed, so UNDO can put the job back exactly. */
export interface HomeJobUndo { obligationId: string; afterUpdatedAt: string; before: { title: string; description?: string; dueAt?: string; remindAt?: string; rrule?: string; leadDays?: number } }

async function openHomeJob(obligationId: string) {
  const job = await getObligation(obligationId);
  if (!job || !job.title.startsWith(HOME_PREFIX)) throw new Error("HOME_JOB_NOT_FOUND: that home job could not be found.");
  if (job.status !== "OPEN" && job.status !== "WAITING") throw new Error("HOME_JOB_RESOLVED: that home job is already done or removed.");
  return job;
}

/**
 * GRAYSON-HOME-PEOPLE-EDIT-001: EDIT a home job. Changes the open reminder itself (never adds a second), through
 * modifyObligation: the "Home: " title, its details, the next due date, the alert time, and the repeat rebuilt from
 * the new repeat and next due date. Past done ones stay as they were; the next one is made from the new rule.
 */
export async function editHomeItem(obligationId: string, input: HomeJobEdit): Promise<HomeJobUndo> {
  const valid = validate({ item: input.item, details: input.details, repeat: { every: input.every, unit: input.unit, firstDue: input.nextDue }, remindAt: input.remindAt,
    ...(typeof input.leadDays === "number" ? { leadDays: input.leadDays } : {}) });
  const job = await openHomeJob(obligationId);
  // modifyObligation can't clear a description, so emptied details would silently keep the old ones.
  if (!valid.details && job.description) throw new Error("DETAILS_CANNOT_BE_EMPTIED: details can be changed here, not emptied. Nothing changed.");
  const before: HomeJobUndo["before"] = { title: job.title, ...(job.description ? { description: job.description } : {}),
    ...(job.dueAt ? { dueAt: job.dueAt } : {}), ...(job.remindAt ? { remindAt: job.remindAt } : {}), ...(job.recurrence ? { rrule: job.recurrence.rrule } : {}),
    ...(job.leadDays !== undefined ? { leadDays: job.leadDays } : {}) };
  const after = await modifyObligation(obligationId, {
    title: `${HOME_PREFIX}${valid.item}`,
    ...(valid.details ? { description: valid.details } : {}),
    dueAt: valid.repeat!.firstDue,
    recurrence: { rrule: repeatRule(valid.repeat!.every, valid.repeat!.unit, valid.repeat!.firstDue) },
    remindAt: valid.remindAt ?? null,
    ...(input.leadDays !== undefined ? { leadDays: valid.leadDays ?? null } : {}),
  });
  return { obligationId, afterUpdatedAt: after.updatedAt, before };
}

/** UNDO after EDIT: the job as it was before the change. */
export async function undoHomeItemEdit(undo: HomeJobUndo): Promise<void> {
  const job = await openHomeJob(undo.obligationId);
  if (job.updatedAt !== undo.afterUpdatedAt) throw new Error("CHANGED_SINCE: it changed again since, so nothing was undone.");
  const b = undo.before;
  await modifyObligation(undo.obligationId, {
    title: b.title, ...(b.description ? { description: b.description } : {}), ...(b.dueAt ? { dueAt: b.dueAt } : {}),
    ...(b.rrule ? { recurrence: { rrule: b.rrule } } : {}), remindAt: b.remindAt ?? null, leadDays: b.leadDays ?? null,
  });
}

/** GRAYSON-HOME-PEOPLE-EDIT-001: REMOVE a home job. A release ("Removed in Home"), so no next one is made; UNDO reopens it. */
export async function removeHomeItem(obligationId: string): Promise<void> {
  await openHomeJob(obligationId);
  await releaseObligation(obligationId, "Removed in Home");
}

/** UNDO after REMOVE: the job is back with its date and repeat. */
export async function undoHomeItemRemove(obligationId: string): Promise<void> {
  await reopenReleasedObligation(obligationId);
}
